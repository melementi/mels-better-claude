import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

type Test$ = Engine
type Row = Record<string, unknown>

const NOW = 1_000_000
const PANE = 'mels-better-clawd-agent'
let clock: ReturnType<typeof mock.clock>
let opened: { id: string; title?: string }[] = []
let rows: Row[] = []
let registered: string[] = []

const row = (id: string, more: Row = {}): Row => ({
  id, description: 'd', type: 'general-purpose', status: 'running', kind: 'local_agent', taskStatus: 'running',
  label: '', startTime: NOW, cwd: '/', tokenCount: 0, tokenSamples: [], ...more,
})

function engine(on: On) {
  opened = []
  rows = []
  registered = []
  mock.env(on, {})
  mock.store(on)
  clock = mock.clock(on, { now: NOW })
  on('command.register', (_, e) => {
    registered.push((e as { name: string }).name)
    return { value: { command: 'x' } }
  })
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: rows as never }))
  on('tool.call', () => ({ result: {} }) as never)
  on('turn.complete', () => ({ text: '' }))
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, title: e.title })
    return { value: { isPlaced: true } } as never
  })
  on('ui.log', () => ({ value: undefined }) as never)
}
const start = ($: Test$, surface: 'desktop' | 'mobile' = 'desktop') => $.session.start({ cwd: '/', surface, isInteractive: true })
const spawn = ($: Test$, input: Record<string, unknown> = {}) => $.agent.spawn({ prompt: 'p', description: 'Count files', subagentType: 'general-purpose', ...input } as never)
const tool = ($: Test$, agentId: string, name: string, id: string) => $.tool.call({ tool: name, agentId, tool_use_id: id } as never)
const usage = (i: number, o: number, cr = 0, cc = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: cr, cache_creation_input_tokens: cc, model: 'm' })
function answerSpawn(on: On, ids: string[], more: Record<string, unknown> = {}) {
  let i = 0
  on('agent.spawn', () => ({ agentId: ids[i++] ?? `x${i}`, model: 'm', ...more }) as never)
}

const bandProps = (bodyColumns = 100) => ({ hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns })
const paneProps = (bodyColumns = 80) => ({ title: 'x', isFocused: false, bodyColumns, placement: 'dock' })
const band = ($: Test$, surface: 'desktop' | 'mobile') =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: bandProps(), viewport: { columns: 100, rows: 40, isFullscreen: true } } as never)
const pane = ($: Test$, surface: 'desktop' | 'mobile') =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: PANE, props: paneProps() } as never)
// every text the pane draws, joined
async function paneText($: Test$, surface: 'desktop' | 'mobile' = 'desktop'): Promise<string> {
  const ui = await pane($, surface)
  const texts = await ui.findAll({ type: 'Text' })
  await ui.unmount()
  return texts.map(t => String(t.text ?? '')).join('\n')
}
const run = ($: Test$, command: string, args = '') => $.command.run({ command, args } as never) as Promise<{ text?: string }>

for (const surface of ['desktop', 'mobile'] as const) {
  test(`press opens pane for that agent (${surface})`, async ($, on) => {
    engine(on)
    answerSpawn(on, ['a1', 'a2'])
    await start($, surface)
    await spawn($, { description: 'First one' })
    await spawn($, { description: 'Second one' })
    const ui = await band($, surface)
    await ui.press({ key: 'agent-a1' })
    expect(opened.at(-1)).toEqual({ id: PANE, title: 'First one' })
    // another row retargets the same pane
    await ui.press({ key: 'agent-a2' })
    expect(opened.at(-1)).toEqual({ id: PANE, title: 'Second one' })
    await ui.unmount()
    expect(await paneText($, surface)).toContain('Second one')
  })
}

test('a team header opens its first teammate', async ($, on) => {
  engine(on)
  let i = 0
  on('agent.spawn', () => ({ agentId: `t${++i}`, model: 'm', teammateId: `m${i}@crew` }) as never)
  await start($)
  await spawn($, { name: 'm1' })
  await spawn($, { name: 'm2' })
  await clock.advance(2000)
  const ui = await band($, 'desktop')
  await ui.press({ key: 'team-open-crew' })
  expect(opened.at(-1)?.title).toBe('m1')
  await ui.unmount()
})

for (const surface of ['desktop', 'mobile'] as const) {
  test(`pane shows timeline and tokens (${surface})`, async ($, on) => {
    engine(on)
    answerSpawn(on, ['a1'])
    await start($, surface)
    await spawn($, { description: 'Count files', prompt: 'Count all the files in src and report' })
    await tool($, 'a1', 'Read', 'u1')
    await clock.advance(1500)
    await tool($, 'a1', 'Glob', 'u2')
    await $.turn.complete({ agentId: 'a1', answer: 'Found 12 files', reason: 'answer', usage: usage(1000, 500, 4000, 100) } as never)
    await run($, 'better-clawd-agent', '1')
    const text = await paneText($, surface)
    expect(text).toContain('Count files')
    expect(text).toMatch(/Read/)
    expect(text).toMatch(/Glob/)
    expect(text).toMatch(/2 steps/)
    expect(text).toMatch(/1\.5k/)
    // the cache is counted apart
    expect(text).toMatch(/cache 4\.1k/)
    expect(text).toContain('Found 12 files')
    expect(text).toMatch(/done/)
  })
}

test('the pane follows the agent live and stays open after it ends', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1'])
  await start($)
  await spawn($)
  await run($, 'better-clawd-agent', '1')
  // one drawing of the pane, kept: it is redrawn as the agent works
  const ui = await pane($, 'desktop')
  const shown = async () => (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('\n')
  expect(await shown()).toMatch(/0 steps/)
  await tool($, 'a1', 'Grep', 'u1')
  expect(await shown()).toMatch(/1 step\b/)
  expect(await shown()).toMatch(/running/)
  await $.turn.complete({ agentId: 'a1', answer: 'ok', reason: 'answer', usage: usage(1, 1) } as never)
  expect(await shown()).toMatch(/done/)
  await ui.unmount()
})

test('a teammate pane shows the messages', async ($, on) => {
  engine(on)
  on('agent.spawn', () => ({ agentId: 't1', model: 'm', teammateId: 'm1@crew' }) as never)
  await start($)
  await spawn($, { name: 'm1' })
  await $.tool.call({ tool: 'SendMessage', to: 'm1', message: 'please check the logs' } as never)
  await run($, 'better-clawd-agent', '1')
  const text = await paneText($)
  expect(text).toContain('please check the logs')
  expect(text).toMatch(/teammate/)
})

test('folded agent still opens', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1'])
  await start($)
  await spawn($, { description: 'Count files' })
  await tool($, 'a1', 'Read', 'u1')
  await $.turn.complete({ agentId: 'a1', answer: 'All done here', reason: 'answer', usage: usage(10, 5) } as never)
  // past FOLD_MS: the strip is folded away
  await clock.advance(9000)
  const ui = await band($, 'desktop')
  expect((await ui.findAll({ type: 'Svg' })).filter(f => /^agent /.test(String(f.props.alt)))).toHaveLength(0)
  await ui.unmount()
  const r = await run($, 'better-clawd-agent', '1')
  expect(r.text).toMatch(/Count files/)
  expect(opened.at(-1)?.title).toBe('Count files')
  const text = await paneText($)
  expect(text).toContain('All done here')
  expect(text).toMatch(/Read/)
})

test('remote agent shows no-detail line', async ($, on) => {
  engine(on)
  answerSpawn(on, ['r1'], { })
  await start($)
  await spawn($, { description: 'Remote job', workflow: true, tool_use_id: 'w1' })
  // never listed, no loop of its own: taken as a remote agent after a look is due
  await clock.advance(7000)
  await run($, 'better-clawd-agent', '1')
  expect(await paneText($)).toContain('No local detail for this agent.')
})

// two bars: the task list's bar and the agents of another; the number a row carries is the n /better-clawd-agent opens
test("a row's number is the n that /better-clawd-agent opens, with two bars (desktop)", async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1', 'a2', 'b1'])
  await start($)
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'First', status: 'in_progress', activeForm: 'Doing first' }] } as never)
  await spawn($, { description: 'Alpha' })
  await spawn($, { description: 'Beta' })
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'Second', status: 'in_progress', activeForm: 'Doing second' }] } as never)
  await spawn($, { description: 'Gamma' })
  const lines = String((await run($, 'better-clawd-agents')).text).split('\n').filter(Boolean)
  const ui = await band($, 'desktop')
  const drawn: { name: string; n: number }[] = []
  for (const f of await ui.findAll({ type: 'Svg' })) {
    const src = String(f.props.source)
    const m = /class="sn sg">(\d+)<\/text>/.exec(src)
    const alt = /^agent (\w+)/.exec(String(f.props.alt))
    if (m && alt) drawn.push({ name: alt[1] ?? '', n: Number(m[1]) })
  }
  await ui.unmount()
  expect(drawn.length).toBe(3)
  for (const d of drawn) {
    expect(lines[d.n - 1]).toMatch(new RegExp(`^${d.n}\\. ${d.name}\\b`))
    await run($, 'better-clawd-agent', String(d.n))
    expect(opened.at(-1)?.title).toBe(d.name)
  }
})

test('the desktop row Button covers the row and is never wider, or its blank label ends in an ellipsis over the row', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1'])
  await start($)
  await spawn($, { description: 'Alpha' })
  const ui = await band($, 'desktop')
  const svg = (await ui.findAll({ type: 'Svg' })).find(f => /^agent /.test(String(f.props.alt)))
  const btn = await ui.find({ key: 'agent-a1' })
  await ui.unmount()
  expect(svg && btn).toBeTruthy()
  const label = String(btn?.props.label ?? '')
  // a figure space is a digit wide (7.8 px at the Button's 14 px, up to 9 in a wide face), with 12 px of padding
  // the drawing's own width: the element asks for more, and the desktop cuts it at the band's edge
  const width = Number(/^<svg [^>]*?width="(\d+)"/.exec(String(svg?.props.source))?.[1])
  expect([...label].length * 9 + 12).toBeLessThanOrEqual(width)
  expect([...label].length * 7.8 + 12).toBeGreaterThan(width * 0.84)
})

test('the pane shows the last 12 calls and counts the earlier ones', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1'])
  await start($)
  await spawn($)
  for (let i = 0; i < 20; i++) await tool($, 'a1', `Tool${i}`, `u${i}`)
  await run($, 'better-clawd-agent', '1')
  const text = await paneText($)
  expect(text).toContain('… 8 earlier')
  expect(text).toContain('Tool19')
  expect(text).toContain('Tool8')
  expect(text).not.toContain('Tool7 ')
  expect(text).not.toMatch(/Tool7\b/)
})

test('once done the pane puts the answer before the timeline', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1'])
  await start($)
  await spawn($)
  await tool($, 'a1', 'Read', 'u1')
  await $.turn.complete({ agentId: 'a1', answer: 'Found 12 files', reason: 'answer', usage: usage(10, 5) } as never)
  await run($, 'better-clawd-agent', '1')
  const text = await paneText($)
  expect(text.indexOf('Found 12 files')).toBeGreaterThan(-1)
  expect(text.indexOf('Found 12 files')).toBeLessThan(text.indexOf('Timeline'))
})

test('a loop heard from a remote agent shows its detail in the pane', async ($, on) => {
  engine(on)
  answerSpawn(on, ['r1'])
  await start($)
  await spawn($, { workflow: { runId: 'w', agentIndex: 0 } })
  await clock.advance(10_000)
  await run($, 'better-clawd-agent', '1')
  expect(await paneText($)).toContain('No local detail')
  await tool($, 'r1', 'Grep', 'u1')
  const text = await paneText($)
  expect(text).not.toContain('No local detail')
  expect(text).toContain('Grep')
})
