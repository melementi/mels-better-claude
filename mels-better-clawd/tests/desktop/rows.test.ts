import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { AgentDetail, AgentRun, Plan } from '../../types'

const NOW = 1_000_000
type Test$ = Engine
type Row = Record<string, unknown>

// the details and bars as the mod last wrote them: the kit keeps the state, a hook above it hears each write
let details: Record<string, AgentDetail> = {}
let bars: Plan[] = []
let rows: Row[] = []
let listCalls = 0
let clock: ReturnType<typeof mock.clock>
let answer: () => Record<string, unknown> = () => ({ result: {} })

// $.agent.list() as the engine would answer it
const row = (id: string, more: Row = {}): Row => ({
  id, description: 'd', type: 'general-purpose', status: 'running', kind: 'local_agent', taskStatus: 'running',
  label: '', startTime: NOW, cwd: '/', tokenCount: 0, tokenSamples: [], ...more,
})

function engine(on: On) {
  details = {}
  bars = []
  rows = []
  listCalls = 0
  answer = () => ({ result: {} })
  on('state.set', { plugin: 'mels-better-clawd', key: 'details' }, ($, e, next) => {
    // kept under its shape tag
    const v = e.value as { shape: string; value: Record<string, AgentDetail> }
    expect(v.shape).toBe('details-2')
    details = v.value
    return next(e)
  })
  on('state.set', { plugin: 'mels-better-clawd', key: 'plans' }, ($, e, next) => {
    bars = e.value as Plan[]
    return next(e)
  })
  mock.env(on, {})
  mock.store(on)
  clock = mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => {
    listCalls++
    return { value: rows as never }
  })
  on('tool.call', () => answer() as never)
  on('turn.complete', () => ({ text: '' }))
}
const start = ($: Test$) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
const spawn = ($: Test$, input: Record<string, unknown> = {}) =>
  $.agent.spawn({ prompt: 'p', description: 'Count files', subagentType: 'general-purpose', ...input } as never)
// the engine answers a spawn with the agent's id; the hook beneath is the engine
function answerSpawn(on: On, id: string, more: Record<string, unknown> = {}) {
  on('agent.spawn', () => ({ agentId: id, model: 'm', ...more }) as never)
}
const strip = (id: string) => bars.flatMap(p => p.agents ?? []).find(a => a.id === id)
const tool = ($: Test$, agentId: string, name: string, id: string) => $.tool.call({ tool: name, agentId, tool_use_id: id } as never)
const usage = (i: number, o: number, cr = 0, cc = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: cr, cache_creation_input_tokens: cc, model: 'm' })

const run = (more: Partial<AgentRun> = {}): AgentRun => ({ id: 'a', title: 'Count files', state: 'running', tool: 'Read', startedAt: 0, endedAt: null, depth: 0, steps: 4, tokens: 18_000, ...more })

const props = (bodyColumns: number) => ({ hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns })

// every agent row the band draws, as text, by its alt (an array child's key does not reach the tree the test reads)
async function bandRows($: Test$, cols: number): Promise<{ keys: string[]; text: string[]; src: string[] }> {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'AbovePrompt', props: props(cols) } as never)
  const found = (await ui.findAll({ type: 'Svg' })).filter(f => /^(agent |Team |\d+ more agent)/.test(String(f.props.alt)))
  const text = found.map(f => String(f.props.alt).replace(/^agent /, ''))
  const src = found.map(f => String(f.props.source))
  const keys = text.map(t => (t.startsWith('Team ') ? `team-${t.split(' ')[1]}` : /more agent/.test(t) ? '+' : 'agent'))
  await ui.unmount()
  return { keys, text, src }
}

async function agentsWith($: Test$, on: On, n: number, extra: Record<string, unknown> = {}) {
  let i = 0
  on('agent.spawn', () => ({ agentId: `a${++i}`, model: 'm', ...extra }) as never)
  await start($)
  for (let k = 1; k <= n; k++) await spawn($, { description: `Agent ${k}` })
}

test(`row shows name tool steps time tokens (desktop)`, async ($, on) => {
  engine(on)
  await agentsWith($, on, 1)
  await tool($, 'a1', 'Read', 'u1')
  await tool($, 'a1', 'Glob', 'u2')
  rows = [row('a1', { tokenCount: 18_000 })]
  await clock.advance(42_000)
  const r = await bandRows($, 120)
  expect(r.keys.length).toBe(1)
  expect(r.text[0]).toMatch(/Agent 1/)
  expect(r.text[0]).toMatch(/Glob · 2 steps · 4\ds · 18k/)
})

test(`a row waits with … before the first token count (desktop)`, async ($, on) => {
  engine(on)
  await agentsWith($, on, 1)
  const r = await bandRows($, 120)
  expect(r.text[0]).toMatch(/0 steps · \ds · …/)
})

test(`narrow band drops tokens then tool (desktop)`, async ($, on) => {
  engine(on)
  await agentsWith($, on, 1)
  await tool($, 'a1', 'Glob', 'u1')
  rows = [row('a1', { tokenCount: 18_000 })]
  await clock.advance(5000)
  // what the row draws is its drawing's source (the alt always says it all)
  const shown = async (cols: number) => (await bandRows($, cols)).src
  const wide = await shown(120)
  expect(wide[0]).toContain('18k')
  expect(wide[0]).toContain('Glob')
  // the narrowest picture has room for all of it beside so short a name, and no small bar
  const narrow = await shown(10)
  expect(narrow[0]).toContain('Glob')
  expect(narrow[0]).not.toContain('class="lk"')
  expect(wide[0]).toContain('class="lk"')
})

test(`12 agents show +N more (desktop)`, async ($, on) => {
  engine(on)
  await agentsWith($, on, 12)
  const r = await bandRows($, 100)
  // one bar of a single plan: 5 rows at most, the last "+N more agents"
  expect(r.keys.length).toBeLessThanOrEqual(5)
  expect(r.keys.at(-1)).toMatch(/^\+$/)
  expect(r.text.at(-1)).toMatch(/more agents/)
  const hidden = Number(/(\d+) more agents/.exec(r.text.at(-1) ?? '')?.[1])
  expect(hidden + r.keys.length - 1).toBe(12)
})

test(`team header counts (desktop)`, async ($, on) => {
  engine(on)
  let i = 0
  on('agent.spawn', () => ({ agentId: `t${++i}`, model: 'm', teammateId: `m${i}@crew` }) as never)
  await start($)
  for (let k = 1; k <= 3; k++) await spawn($, { name: `m${k}` })
  await $.turn.complete({ agentId: 't3', answer: 'ok', reason: 'answer', usage: usage(1, 1) } as never)
  await clock.advance(2000)
  const r = await bandRows($, 120)
  expect(r.keys.length).toBe(4)
  expect(r.keys[0]).toMatch(/team-crew$/)
  expect(r.text[0]).toMatch(/Team crew · 2 working · 1 idle/)
  expect(r.text[3]).toMatch(/idle/)
  expect(r.text[1]).not.toMatch(/idle/)
})

test('a resting teammate is grey and still, a working one pulses (desktop)', async ($, on) => {
  engine(on)
  let i = 0
  on('agent.spawn', () => ({ agentId: `t${++i}`, model: 'm', teammateId: `m${i}@crew` }) as never)
  await start($)
  for (let k = 1; k <= 2; k++) await spawn($, { name: `m${k}` })
  await $.turn.complete({ agentId: 't2', answer: 'ok', reason: 'answer', usage: usage(1, 1) } as never)
  await clock.advance(2000)
  const r = await bandRows($, 120)
  const [, working, resting] = r.src
  expect(working).toContain('class="sd"')
  expect(resting).toContain('#8A8A8A')
  expect(resting).not.toContain('class="sd"')
  expect(resting).not.toContain('fill-opacity=".32"')
})
