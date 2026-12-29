import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { deal } from '../hooks/desktop/settings-cards'
import { DESKTOP_TUNING } from '../hooks/desktop/defaults'
import { DEFAULT_TUNING, asTuning, roomFor, timeFor } from '../hooks/shared/tuning'

// The settings window: cards on every tab, lists on the tabs that nothing redraws while one is open

const CONFIG = [
  { key: 'theme', label: 'Theme', kind: 'choice', value: 'dark', options: ['dark', 'light', 'auto'], isLocked: false },
  { key: 'reduceMotion', label: 'Reduce motion', kind: 'boolean', value: false, isLocked: false },
  { key: 'notifChannel', label: 'Notifications', kind: 'choice', value: 'auto', options: ['auto', 'bell'], isLocked: false },
]
let kept = new Map<string, unknown>()
let configured: unknown[] = []
let config: unknown[] = CONFIG

function engine(on: On, held: Record<string, unknown> = {}) {
  kept = new Map(Object.entries(held))
  configured = []
  config = CONFIG
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.set', (_, e) => (kept.set(e.key, e.value), { value: undefined }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: [{ name: 'voice', description: '', source: 'builtin' }] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: config }) as never)
  on('config.set', (_, e) => (configured.push({ key: e.key, value: e.value }), { value: e.value }) as never)
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'x' } }) as never)
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
}
type Surface = 'desktop' | 'mobile' | 'vscode'
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as never)
const pane = ($: Engine, surface: Surface = 'desktop', bodyColumns = 84) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: 'settings', props: { title: 'x', isFocused: true, bodyColumns, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
type Ui = Awaited<ReturnType<typeof pane>>
const buttons = async (ui: Ui) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))
const lists = async (ui: Ui) => (await ui.findAll({ type: 'Select' })).map(b => String(b.key ?? ''))
const words = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? ''))
const heads = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).filter(t => t.props.bold).map(t => String(t.text))
const tuning = () => asTuning(kept.get('tuning'))

test('the Models tab: a card and two lists for each feature, the recommended choice named', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($)
  await ui.press({ key: 'tab-models' })
  expect(await heads(ui)).toEqual(['Bar titles and time estimates', 'You should know', 'Side chat', 'Next steps', 'Agents from Next steps'])
  expect(await lists(ui)).toEqual(['model-looks', 'effort-looks', 'pace', 'model-know', 'effort-know', 'model-chat', 'effort-chat', 'model-next', 'effort-next', 'model-agent'])
  const model = await ui.find({ key: 'model-looks' })
  expect(model?.props.value).toBe('model-looks-haiku')
  expect((model?.props.options as { label: string }[]).map(o => o.label)).toEqual(['Same as this chat', 'Haiku (recommended)', 'Sonnet', 'Opus', 'Fable'])
  expect(await words(ui)).toContain('Every feature uses the recommended model and effort')
  // what is recommended carries no warning
  expect((await words(ui)).filter(x => x.startsWith('On some models, another effort'))).toEqual([])
  expect((await buttons(ui)).filter(k => k.startsWith('use-'))).toEqual([])
  await ui.unmount()
})

test('a pick is kept, says what it costs, and Use it takes it back', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($)
  await ui.press({ key: 'tab-models' })
  await ui.select({ key: 'model-chat', value: 'model-chat-sonnet' })
  await ui.select({ key: 'effort-chat', value: 'effort-chat-high' })
  expect(tuning().duties.chat).toEqual({ model: 'sonnet', effort: 'high' })
  const said = await words(ui)
  expect(said).toContain('1 of 5 features differs from what is recommended')
  expect(said).toContain('Recommended: Same as this chat · Low')
  expect(said).toContain('Sonnet gets only the latest part of the conversation')
  await ui.press({ key: 'use-chat' })
  expect(tuning().duties.chat).toEqual({ model: 'session', effort: 'low' })
  expect(await buttons(ui)).not.toContain('use-chat')
  await ui.unmount()
})

test('Use recommended for all sets every model, effort and the pace, and no other choice', async ($, on) => {
  const flags = { ...DEFAULT_TUNING.flags, stepLooks: true, agentLooks: false }
  engine(on, { tuning: { ...DEFAULT_TUNING, flags, pace: 'often', nextCount: 5, duties: { ...DEFAULT_TUNING.duties, looks: { model: 'opus', effort: 'max' }, agent: { model: 'haiku', effort: 'auto' } } } })
  await start($)
  const ui = await pane($)
  await ui.press({ key: 'tab-models' })
  expect(await words(ui)).toContain('2 of 5 features differ from what is recommended')
  expect(await words(ui)).toContain('Recommended: Haiku · Low · Normal')
  await ui.press({ key: 'use-all' })
  expect(tuning()).toEqual({ ...DESKTOP_TUNING, flags, nextCount: 5 })
  await ui.unmount()
})

test('a feature that is off is turned on from its card', async ($, on) => {
  engine(on, { timeGuess: false, shouldKnow: false, tuning: { ...DEFAULT_TUNING, flags: { ...DEFAULT_TUNING.flags, sideChat: false, nextActions: false } } })
  await start($)
  const ui = await pane($)
  await ui.press({ key: 'tab-models' })
  const turn = async () => (await buttons(ui)).filter(k => k.startsWith('on-'))
  expect(await turn()).toEqual(['on-looks', 'on-know', 'on-chat', 'on-next'])
  expect(await words(ui)).toContain('Needs Next steps')
  for (const duty of ['looks', 'know', 'chat', 'next']) await ui.press({ key: `on-${duty}` })
  expect([kept.get('timeGuess'), kept.get('shouldKnow'), kept.get('nextSteps'), tuning().flags.sideChat]).toEqual([true, true, 'everywhere', true])
  // the card buttons were off all along: now it can be turned on itself
  expect(await turn()).toEqual(['on-agent'])
  await ui.press({ key: 'on-agent' })
  expect(await turn()).toEqual([])
  await ui.unmount()
})

test('You should know is turned on only where its switch can turn it off again', async ($, on) => {
  engine(on, { shouldKnow: false })
  await start($)
  for (const [surface, has] of [['desktop', true], ['mobile', false], ['vscode', false]] as const) {
    const ui = await pane($, surface)
    await ui.press({ key: 'tab-models' })
    expect((await buttons(ui)).includes('on-know')).toBe(has)
    await ui.unmount()
  }
})

test('a value Claude Code holds outside its own list is still shown', async ($, on) => {
  engine(on)
  config = [{ ...CONFIG[0], value: 'solarized' }]
  await start($)
  const ui = await pane($)
  await ui.press({ key: 'tab-claude' })
  const theme = await ui.find({ key: 'claude-theme' })
  expect(theme?.props.value).toBe('claude-theme-solarized')
  expect((theme?.props.options as unknown[]).length).toBe(4)
  await ui.unmount()
})

test('mobile keeps the buttons, as it may be sent an empty box for a list', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($, 'mobile', 40)
  await ui.press({ key: 'tab-models' })
  expect(await lists(ui)).toEqual([])
  await ui.press({ key: 'model-next-opus' })
  await ui.press({ key: 'pace-calm' })
  expect([tuning().duties.next.model, tuning().pace]).toEqual(['opus', 'calm'])
  await ui.press({ key: 'tab-claude' })
  expect(await lists(ui)).toEqual([])
  expect(await buttons(ui)).toContain('claude-theme-next')
  await ui.unmount()
})

test('the Claude Code tab: every value in a list, in cards, and a word where nothing is offered', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($)
  await ui.press({ key: 'tab-claude' })
  expect(await heads(ui)).toEqual(['Look', 'Notifications'])
  expect(((await ui.find({ key: 'claude-theme' }))?.props.options as { label: string }[]).map(o => o.label)).toEqual(['dark', 'light', 'auto'])
  // the word on what a press brings is for the button
  expect((await words(ui)).filter(x => x.startsWith('Press for'))).toEqual([])
  await ui.select({ key: 'claude-theme', value: 'claude-theme-auto' })
  expect(configured).toEqual([{ key: 'theme', value: 'auto' }])
  await ui.unmount()
  config = []
  const empty = await pane($)
  expect(await heads(empty)).toEqual([])
  expect(await words(empty)).toContain('This version of Claude Code offers none of its settings here')
  await empty.unmount()
})

test('no list on the tabs of switches, and no row outside a named card', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($)
  for (const [tab, titles] of [
    ['progress', ['Appearance', 'Footer', 'Agents', 'Finished bars', 'Chimes', 'Time estimates', 'Suggestions after an answer', 'Side chat and notes']],
    ['app', ['Preset', 'Conversation', 'Bars and footer', 'Backdrop']],
  ] as const) {
    await ui.press({ key: `tab-${tab}` })
    expect(await heads(ui)).toEqual([...titles])
    expect(await lists(ui)).toEqual([])
  }
  await ui.press({ key: 'app-backdrop-open' })
  expect(await buttons(ui)).toContain('backdrop-off-use')
  await ui.press({ key: 'backdrop-back' })
  expect(await buttons(ui)).toContain('app-preset-full')
  await ui.unmount()
})

test('a row that others wait for says so while it is off', async ($, on) => {
  engine(on, { sounds: false, autoclose: false })
  await start($)
  const ui = await pane($)
  const said = await words(ui)
  const TELLS = 'Turn it on to use the dim settings below'
  const told = (list: string[]) => list.filter(x => x === TELLS).length
  const dim = async () => (await ui.findAll({ type: 'Text' })).filter(t => t.props.dimColor).map(t => String(t.text))
  // sounds, auto-close and next steps, each once; the rows under them are dim
  expect(told(said)).toBe(3)
  expect(await dim()).toEqual(expect.arrayContaining(['Chime on a question', 'Chime on the finish', 'Stays for', 'How many', 'Suggest commands']))
  await ui.press({ key: 'sounds' })
  await ui.press({ key: 'flag-plain' })
  expect(told(await words(ui))).toBe(2)
  expect(await dim()).not.toContain('Chime on the finish')
  expect(await words(ui)).toContain('Waits while Performance mode is on')
  await ui.unmount()
})

test('a narrow pane: short tab names, and a wide track under its words', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($, 'mobile', 46)
  expect((await buttons(ui)).filter(k => k.startsWith('tab-')).length).toBe(4)
  expect(String((await ui.find({ key: 'tab-app' }))?.props.label).trim()).toBe('App')
  expect((await ui.find({ key: 'row-count' }))?.props.flexDirection).toBe('column')
  expect((await ui.find({ key: 'row-sounds' }))?.props.flexDirection).toBe('row')
  // more models than fit: on two tracks, every one there
  await ui.press({ key: 'tab-models' })
  expect(await ui.find({ key: 'cells-model-chat-1' })).toBeTruthy()
  await ui.press({ key: 'model-chat-fable' })
  expect(tuning().duties.chat.model).toBe('fable')
  await ui.unmount()
})

test('a row the layout does not know is still drawn', () => {
  const row = (key: string) => ({ key, title: key, about: '' })
  expect(deal([{ head: 'x', rows: [row('a'), row('new')] }], [{ key: 'one', title: 'One', rows: ['a', 'gone'] }]).map(c => [c.title, c.rows.map(r => r.key)])).toEqual([['One', ['a']], ['More', ['new']]])
})

test('a harder effort gets room to think and time for it; the usual looks stay as small as they were', () => {
  const at = (model: string, effort: string) => asTuning({ duties: { looks: { model, effort } } })
  expect([roomFor(DEFAULT_TUNING, 'looks', 400), timeFor(DEFAULT_TUNING, 'looks', 25_000)]).toEqual([400, 25_000])
  expect(roomFor(at('haiku', 'high'), 'looks', 400)).toBeGreaterThan(4000)
  expect(roomFor(at('opus', 'low'), 'looks', 400)).toBeGreaterThan(1000)
  expect(roomFor(at('haiku', 'max'), 'looks', 400)).toBeGreaterThan(roomFor(at('haiku', 'high'), 'looks', 400))
  expect(timeFor(at('haiku', 'max'), 'looks', 25_000)).toBe(75_000)
  expect(roomFor(at('opus', 'auto'), 'looks', 400)).toBe(roomFor(at('opus', 'high'), 'looks', 400))
  expect(roomFor(at('opus', 'max'), 'looks', 20_000)).toBe(32_000)
})
