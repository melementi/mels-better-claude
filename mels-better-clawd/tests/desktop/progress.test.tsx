import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { fromUpdatePlan } from '../../hooks/shared/tasklist'
import type { AgentRun, Plan, StepStatus } from '../../types'

let clock: ReturnType<typeof mock.clock>
let model = 'claude-opus-5-6'
let blits: string[] = []
let writes = 0
let stored = new Map<string, unknown>()
let asks: Record<string, unknown>[] = []
let openAsks = 0
let mostOpen = 0
let reply: unknown = null
let running: Promise<void> | null = null
let stop = () => {}
// what the tool does while its call is open
let during: ((tool: string) => Promise<void>) | null = null

function engine(on: On, held: Record<string, unknown> = {}) {
  model = 'claude-opus-5-6'
  blits = []
  writes = 0
  asks = []
  openAsks = mostOpen = 0
  reply = { value: { isAnswered: true, text: '{"title":"Tidy up","now":"Reading the files","seconds":200}', usage: {} } }
  during = null
  running = null
  mock.env(on, {})
  clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.model', () => ({ value: model }))
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
  on('session.usage', () => ({ value: { context: { window: 1_000_000 } } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] as never }))
  on('theme.set', () => ({ value: { isDrawn: false, reason: '' } }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('audio.play', () => ({ value: undefined }) as never)
  on('ui.blit', (_, e) => {
    blits.push((e as unknown as { key: string }).key)
    return { value: {} } as never
  })
  const kept = new Map<string, unknown>(Object.entries(held))
  stored = kept
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('store.delete', (_, e) => {
    kept.delete(e.key)
    return { value: undefined } as never
  })
  on('store.set', (_, e) => {
    if (e.key.startsWith('plans:')) writes++
    kept.set(e.key, e.value)
    return { value: undefined } as never
  })
  // the kit runs a call through its permission check, then tool.run: the check is where a dialog would be up
  on('tool.check', async (_, e) => {
    await during?.(e.tool)
    return { decision: 'allow' } as never
  })
  on('tool.run', async () => {
    await running
    return { result: {} } as never
  })
  on('agent.spawn', (_, e) => ({ agentId: String((e as { prompt?: string }).prompt), model: 'claude-haiku-5-5' }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  on('model.complete', async (_, e) => {
    asks.push(e as unknown as Record<string, unknown>)
    mostOpen = Math.max(mostOpen, ++openAsks)
    await Promise.resolve()
    openAsks--
    return reply as never
  })
}
const todo = ($: Engine, ...items: string[]) =>
  $.tool.call({ tool: 'TodoWrite', todos: items.map((content, i) => ({ content, activeForm: content, status: i === 0 ? 'in_progress' : 'pending' })) } as never)
const band = ($: Engine, surface: 'terminal' | 'desktop') =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: { bodyColumns: 120, hasSurvey: false }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const pictures = async ($: Engine) => {
  const ui = await band($, 'desktop')
  const out = (await ui.findAll({ type: 'Svg' })).map(s => ({ alt: String(s.props.alt), source: String(s.props.source) }))
  await ui.unmount()
  return out
}
const track = async ($: Engine) => (await pictures($)).find(p => p.source.includes('id="pill"'))?.source ?? ''

// a session of this mod's own app, so that this mod runs it; the terminal is drawn all the same
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
const words = async ($: Engine) => {
  const ui = await band($, 'desktop')
  const out = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
  await ui.unmount()
  return out
}
const pct = async ($: Engine) => Number((/~[^<%]* (\d+)%/.exec(await track($)) ?? /(\d+)%/.exec(await words($)))?.[1])
const live = ($: Engine) => $.turn.start({ turnId: 't', prompt: 'x' } as never)

const MIN = 60_000
const plan = (steps: [string, StepStatus, number?][], more: Partial<Plan> = {}): Plan => ({
  id: 'session', title: 'T', kind: 'todo', state: 'running', note: null, startedAt: 0,
  stages: [{ name: 'T', steps: steps.map(([title, status, at]) => ({ title, status, substeps: [], ...(at === undefined ? {} : { doneAt: at, workedAt: at }) })) }],
  ...more,
})

const run = (id: string, more: Partial<AgentRun> = {}): AgentRun => ({ id, title: `Task ${id}`, state: 'running', tool: 'Read', startedAt: 0, endedAt: null, depth: 0, ...more })

const EACH = { tuning: { flags: { stepLooks: true } } }

test('Haiku looks once a list has stood, again when a step ends and now and then, with nothing of the conversation', async ($, on) => {
  engine(on, EACH)
  await start($)
  await live($)
  await todo($, 'Read it', 'Do the thing', 'Tell')
  await clock.advance(12_000)
  // one for the job and one for each step
  expect(asks.length).toBe(4)
  for (const a of asks) expect([a.model, a.from ?? null]).toEqual(['haiku', null])
  expect(asks.slice(1).map(a => (JSON.parse(String(a.prompt)) as { this: string }).this)).toEqual(['Read it', 'Do the thing', 'Tell'])
  // its title stands in place of the bar's own, the pill has the time left and the line under it what is worked on
  expect(await words($)).toContain('Tidy up')
  const shown = await pictures($)
  expect(shown.some(p => p.source.includes('id="pill"') && /~\dm \d+%/.test(p.source))).toBe(true)
  expect(shown.find(p => p.alt.startsWith('now: '))?.source).toContain('Reading the files')
  // a step that ends asks again of the job and of the step whose turn it is, and a long quiet stretch now and then of both
  await $.tool.call({ tool: 'TodoWrite', todos: ['Read it', 'Do the thing', 'Tell'].map((content, i) => ({ content, activeForm: content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })) } as never)
  await clock.advance(20_000)
  expect(asks.length).toBe(6)
  await clock.advance(30_000)
  expect(asks.length).toBe(6)
  // nothing is heard of the work meanwhile, so the next looks take their time
  await clock.advance(3 * MIN)
  expect(asks.length).toBeGreaterThan(6)
  expect(asks.length).toBeLessThan(10)
})

test('a failed call leaves the bar on the words of its steps and is not repeated at once', async ($, on) => {
  engine(on, EACH)
  reply = { value: { isAnswered: false, reason: 'api-error', status: 529 } }
  await start($)
  await live($)
  await todo($, 'Read it', 'Do the thing')
  await clock.advance(30_000)
  expect(asks.length).toBe(3)
  expect(await track($)).toMatch(/~\d+m \d+%/)
})

test('switched off, no call is made', async ($, on) => {
  engine(on, { timeGuess: false })
  await start($)
  await live($)
  await todo($, 'Read it', 'Do the thing')
  await clock.advance(20_000)
  expect(asks).toEqual([])
  expect(await track($)).toMatch(/~\d+m \d+%/)
})

test('the percent moves by itself while Claude works, and stands once the turn is over', async ($, on) => {
  engine(on)
  await start($)
  await live($)
  await todo($, 'Read it', 'Do the thing')
  const first = await pct($)
  await clock.advance(40_000)
  const later = await pct($)
  expect(later).toBeGreaterThan(first)
  await $.turn.complete({ turnId: 't', answer: 'Later.', reason: 'answer', usage: {} } as never)
  await clock.advance(7000)
  const stood = await pct($)
  await clock.advance(3 * MIN)
  expect(await pct($)).toBe(stood)
})

test('a finished bar that goes on leaves out the time it stood finished, and starts below its 100 %', async ($, on) => {
  const items = (last: string) => [{ content: 'Read', status: 'completed' }, { content: 'Tell', status: last }]
  const first = fromUpdatePlan(null, { intro: 'X', items: items('in_progress'), scope: 'first_task' } as never, 0)
  const done = fromUpdatePlan(first, { items: items('completed'), scope: 'continuation' } as never, 2 * MIN)
  const again = fromUpdatePlan(done, { items: items('in_progress'), scope: 'continuation' } as never, 62 * MIN)
  expect([done?.state, again?.state, again?.pausedMs]).toEqual(['done', 'running', 60 * MIN])
  engine(on)
  await start($)
  await live($)
  const send = (last: string) => $.tool.call({ tool: 'TodoWrite', todos: ['Read it', 'Do the thing'].map((content, i) => ({ content, activeForm: content, status: i === 0 ? 'completed' : last })) } as never)
  await send('in_progress')
  await clock.advance(10_000)
  await send('completed')
  await clock.advance(1000)
  await send('in_progress')
  expect(await pct($)).toBeLessThan(90)
})
