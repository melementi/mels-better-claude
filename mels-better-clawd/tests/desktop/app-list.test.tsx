// "Hide the app's task list": the mod answers update_plan itself and the bar has the steps all the same
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import { DEFAULT_TUNING } from '../../hooks/shared/tuning'
import type { Plan } from '../../types'

const PLAN = 'mcp__ccd_turn__update_plan'
let heard: Record<string, unknown>[] = []
let bars: Plan[] = []
let kept = new Map<string, unknown>()

const hidden = (isOn: boolean) => ({ tuning2: { ...DEFAULT_TUNING, flags: { ...DEFAULT_TUNING.flags, hideAppList: isOn } } })

function engine(on: On, held: Record<string, unknown> = hidden(true)) {
  heard = []
  bars = []
  kept = new Map(Object.entries(held))
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('state.set', { plugin: 'mels-better-clawd', key: 'plans' }, (_, e, next) => ((bars = e.value as Plan[]), next(e)))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.set', (_, e) => (kept.set(e.key, e.value), { value: undefined }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  // the app: what reaches it, it draws; a status it does not know and an empty list it refuses
  on('tool.call', (_, e) => (heard.push(e as never), { result: [{ type: 'text', text: 'the app' }], ...(/doing|"items":\[\]/.test(JSON.stringify(e)) ? { isError: true } : {}) }) as never)
}
const start = ($: Engine, surface = 'desktop') => $.session.start({ cwd: '/', surface, isInteractive: true } as never)
const said = async ($: Engine, input: Record<string, unknown>) => ((await $.tool.call({ tool: PLAN, ...input } as never)) as { result: { text: string }[] }).result[0]!.text
const ITEMS = [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }]
const steps = () => bars.flatMap(p => p.stages.flatMap(s => s.steps.map(st => `${st.title} ${st.status}`)))

test('off, as in a new install, the app hears every call', async ($, on) => {
  engine(on, {})
  await start($)
  expect(await said($, { items: ITEMS })).toBe('the app')
  expect(await said($, { advance: true })).toBe('the app')
  expect(heard).toHaveLength(2)
  expect(steps()).toEqual(['One done', 'Two active'])
})

test('on, no call reaches the app, the bar moves and Claude hears what the app would say', async ($, on) => {
  engine(on)
  await start($)
  expect(await said($, { items: ITEMS, scope: 'first_task' })).toBe('Plan shown (2 steps).')
  expect(await said($, { advance: true })).toBe('Plan updated: step 2 of 2 is in progress.')
  expect(await said($, { done: [2] })).toBe('Plan updated: every step is done.')
  expect(heard).toEqual([])
  expect(steps()).toEqual(['One done', 'Two done'])
})

test('the box at the end of the turn is still the app\'s', async ($, on) => {
  engine(on)
  await start($)
  await said($, { items: ITEMS })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'Done.', ask: 'More?', actions: [{ label: 'Yes' }] } as never)
  expect(heard.map(e => e.tool)).toEqual(['mcp__ccd_turn__wrap_up'])
  expect(steps()).toEqual(['One done', 'Two done'])
})

test('a subagent\'s list, a call the app would refuse, and a session in a terminal are left to what is beneath', async ($, on) => {
  engine(on)
  await start($)
  expect(await said($, { items: ITEMS, agentId: 'a1' })).toBe('the app')
  expect(await said($, { items: ITEMS })).toBe('Plan shown (2 steps).')
  expect(await said($, { items: [{ content: 'One', status: 'doing' }] })).toBe('the app')
  expect(await said($, { items: [] })).toBe('the app')
  // the list before it goes on
  expect(await said($, { advance: true })).toBe('Plan updated: step 2 of 2 is in progress.')
  await start($, 'terminal')
  expect(await said($, { items: ITEMS })).toBe('the app')
})

test('a move that names no step changes nothing and says so', async ($, on) => {
  engine(on)
  await start($)
  await said($, { items: ITEMS })
  for (const move of [{ done: [9] }, { start: 0 }, { done: [] }, { start: 'two' }, { advance: true, done: [3] }]) {
    const ran = (await $.tool.call({ tool: PLAN, ...move } as never)) as { isError?: boolean; result: { text: string }[] }
    expect(ran.isError).toBe(true)
    expect(ran.result[0]!.text).toContain('from 1 to 2')
  }
  expect(steps()).toEqual(['One active', 'Two pending'])
  expect(await said($, { done: [1], start: 2 })).toBe('Plan updated: step 2 of 2 is in progress.')
  // a finished step is not taken up again by a move
  expect(await said($, { start: 1 })).toContain('finished already')
  expect(heard).toEqual([])
})

test('a list longer than the bar holds stays the app\'s', async ($, on) => {
  engine(on)
  await start($)
  const long = (n: number) => Array.from({ length: n }, (_, i) => ({ content: `Step ${i}`, status: 'pending' }))
  expect(await said($, { items: long(101) })).toBe('the app')
  expect(await said($, { items: long(100) })).toBe('Plan shown (100 steps).')
})

test('bars put away: a list for a bar there is stays the app\'s, a new bar brings them back and is the mod\'s', async ($, on) => {
  engine(on)
  await start($)
  await $.command.run({ command: 'better-clawd', args: '' } as never)
  expect(await said($, { items: ITEMS })).toBe('Plan shown (2 steps).')
  await $.command.run({ command: 'better-clawd', args: '' } as never)
  expect(await said($, { items: ITEMS, scope: 'continuation' })).toBe('the app')
  expect(await said($, { advance: true })).toBe('the app')
})

test('with the bars off nothing would show the steps, so the app does', async ($, on) => {
  engine(on, { ...hidden(true), view: { app: { bars: false } } })
  await start($)
  expect(await said($, { items: ITEMS })).toBe('the app')
})

test('a list stays where it began when the row is pressed in the middle', async ($, on) => {
  engine(on, {})
  await start($)
  await said($, { items: ITEMS })
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Pane', requestId: 'settings', props: { title: 'x', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  await ui.press({ key: 'flag-hideAppList' })
  // the app has this one on screen
  expect(await said($, { advance: true })).toBe('the app')
  expect(await said($, { items: ITEMS, scope: 'continuation' })).toBe('Plan shown (2 steps).')
  await ui.press({ key: 'flag-hideAppList' })
  // and not that one
  expect(await said($, { advance: true })).toBe('Plan updated: step 2 of 2 is in progress.')
  expect(await said($, { items: ITEMS })).toBe('the app')
  await ui.unmount()
})
