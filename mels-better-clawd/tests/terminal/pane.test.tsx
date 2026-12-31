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
  // the terminal draws agent rows only when its profile says so
  mock.store(on, { view: { terminal: { agents: true } } })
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
const start = ($: Test$, surface: 'terminal' | 'desktop' | 'mobile' = 'terminal') => $.session.start({ cwd: '/', surface, isInteractive: true })
const spawn = ($: Test$, input: Record<string, unknown> = {}) => $.agent.spawn({ prompt: 'p', description: 'Count files', subagentType: 'general-purpose', ...input } as never)
const tool = ($: Test$, agentId: string, name: string, id: string) => $.tool.call({ tool: name, agentId, tool_use_id: id } as never)
const usage = (i: number, o: number, cr = 0, cc = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: cr, cache_creation_input_tokens: cc, model: 'm' })
function answerSpawn(on: On, ids: string[], more: Record<string, unknown> = {}) {
  let i = 0
  on('agent.spawn', () => ({ agentId: ids[i++] ?? `x${i}`, model: 'm', ...more }) as never)
}

const bandProps = (bodyColumns = 100) => ({ hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns })
const paneProps = (bodyColumns = 80) => ({ title: 'x', isFocused: false, bodyColumns, placement: 'dock' })
// the terminal's clicks land only on the fullscreen layout: the main screen is mounted with isFullscreen false
const band = ($: Test$, surface: 'terminal' | 'desktop' | 'mobile', isFullscreen = true) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: bandProps(), viewport: { columns: 100, rows: 40, isFullscreen } } as never)
const pane = ($: Test$, surface: 'terminal' | 'desktop' | 'mobile') =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: PANE, props: paneProps() } as never)
// every text the pane draws, joined
async function paneText($: Test$, surface: 'terminal' | 'desktop' | 'mobile' = 'desktop'): Promise<string> {
  const ui = await pane($, surface)
  const texts = await ui.findAll({ type: 'Text' })
  await ui.unmount()
  return texts.map(t => String(t.text ?? '')).join('\n')
}
const run = ($: Test$, command: string, args = '') => $.command.run({ command, args } as never) as Promise<{ text?: string }>

for (const surface of ['terminal'] as const) {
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

for (const surface of ['terminal'] as const) {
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

// two bars: the task list's bar and the agents of another; the number a row carries is the n /better-clawd-agent opens
for (const surface of ['terminal'] as const) {
  test(`a row's number is the n that /better-clawd-agent opens, with two bars (${surface})`, async ($, on) => {
    engine(on)
    answerSpawn(on, ['a1', 'a2', 'b1'])
    await start($, surface)
    await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'First', status: 'in_progress', activeForm: 'Doing first' }] } as never)
    await spawn($, { description: 'Alpha' })
    await spawn($, { description: 'Beta' })
    await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'Second', status: 'in_progress', activeForm: 'Doing second' }] } as never)
    await spawn($, { description: 'Gamma' })
    const lines = String((await run($, 'better-clawd-agents')).text).split('\n').filter(Boolean)
    const ui = await band($, surface)
    const drawn: { name: string; n: number }[] = []
    if (surface === 'terminal') {
      // the number is the label of the Button in the row's gutter
      const names: Record<string, string> = { a1: 'Alpha', a2: 'Beta', b1: 'Gamma' }
      for (const b of await ui.findAll({ type: 'Button' })) {
        const id = /^agent-(\w+)$/.exec(String(b.key ?? ''))?.[1]
        if (id) drawn.push({ name: names[id] ?? '', n: Number(b.props.label) })
      }
    } else if (surface === 'desktop') {
      for (const f of await ui.findAll({ type: 'Svg' })) {
        const src = String(f.props.source)
        const m = /class="sn sg">(\d+)<\/text>/.exec(src)
        const alt = /^agent (\w+)/.exec(String(f.props.alt))
        if (m && alt) drawn.push({ name: alt[1] ?? '', n: Number(m[1]) })
      }
    }
    await ui.unmount()
    expect(drawn.length).toBe(3)
    for (const d of drawn) {
      expect(lines[d.n - 1]).toMatch(new RegExp(`^${d.n}\\. ${d.name}\\b`))
      await run($, 'better-clawd-agent', String(d.n))
      expect(opened.at(-1)?.title).toBe(d.name)
    }
  })
}

// the terminal's rows: no Button laid over the cells; the number is the press, in a gutter beside them
test('a terminal row has no Button over its cells and the number is the press', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1', 'a2'])
  await start($, 'terminal')
  await spawn($, { description: 'First one' })
  await spawn($, { description: 'Second one' })
  const ui = await band($, 'terminal')
  const buttons = (await ui.findAll({ type: 'Button' })).filter(b => /^agent-/.test(String(b.key ?? '')))
  expect(buttons.map(b => String(b.props.label))).toEqual(['1', '2'])
  // none is a blank label laid over the row
  expect(buttons.every(b => String(b.props.label).trim() !== '')).toBe(true)
  await ui.press({ key: 'agent-a2' })
  expect(opened.at(-1)?.title).toBe('Second one')
  await ui.unmount()
})

test('on the terminal main screen a row has no Button and its number is dim text', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1', 'a2'])
  await start($, 'terminal')
  await spawn($, { description: 'First one' })
  await spawn($, { description: 'Second one' })
  const ui = await band($, 'terminal', false)
  expect((await ui.findAll({ type: 'Button' })).filter(b => /^agent-/.test(String(b.key ?? '')))).toHaveLength(0)
  const texts = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? ''))
  expect(texts).toContain('1')
  expect(texts).toContain('2')
  await ui.unmount()
})
