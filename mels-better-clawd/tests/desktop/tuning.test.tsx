import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { BACKDROP_NAMES, motionOf } from '../../hooks/desktop/backdrops'
import { DEFAULT_BACKDROP } from '../../hooks/shared/backdrop-names'
import { changed } from '../../hooks/shared/tuned'
import { DEFAULT_TUNING } from '../../hooks/shared/tuning'
import type { Plan } from '../../types'

const LONG = 'I changed the retry logic in sync.ts and added a test for the timeout case. All tests pass now.'
const wait = (ms: number) => new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, n: number) => void }).setTimeout(r, ms))
let kept = new Map<string, unknown>()
let forks: Record<string, unknown>[] = []
let completes: Record<string, unknown>[] = []
let submits: Record<string, unknown>[] = []
let spawns: Record<string, unknown>[] = []
let copies: Record<string, unknown>[] = []
let fills: Record<string, unknown>[] = []
let opened: string[] = []
let toasts: string[] = []
let commands = ['review']
let iuiFrom = 'mels-intelligent-ui'
let runs: string[] = []
let draft = ''
let answer = '*Run the tests\nRead sync.ts again\nWrite the changelog'
let clock: ReturnType<typeof mock.clock>

function engine(on: On, held: Record<string, unknown> = {}) {
  kept = new Map(Object.entries({ nextSteps: 'everywhere', ...held }))
  forks = []
  completes = []
  submits = []
  spawns = []
  copies = []
  fills = []
  opened = []
  toasts = []
  commands = ['review']
  iuiFrom = 'mels-intelligent-ui'
  runs = []
  draft = ''
  answer = '*Run the tests\nRead sync.ts again\nWrite the changelog'
  mock.env(on, {})
  clock = mock.clock(on, { now: 1_000_000 })
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('store.delete', (_, e) => (kept.delete(e.key), { value: undefined }) as never)
  on('store.set', (_, e) => (kept.set(e.key, e.value), { value: undefined }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: commands.map(name => ({ name, description: '', source: 'builtin', ...(name === 'iui' ? { plugin: iuiFrom } : {}) })) as never }))
  on('command.run', { command: 'iui' }, (_, e) => (runs.push(e.args), { text: '' }) as never)
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('session.messages', () => ({ value: [{ role: 'user', text: 'Fix the retry, password=hunter22', toolUses: [] }, { role: 'assistant', text: LONG, toolUses: [] }] }) as never)
  on('agent.list', () => ({ value: [] as never }))
  on('agent.spawn', (_, e) => (spawns.push(e as never), { agentId: 'a1', model: 'm' }) as never)
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'x' } }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('model.fork', (_, e) => (forks.push(e as never), { value: { isAnswered: true, text: answer, usage: {} } }) as never)
  on('model.complete', (_, e) => (completes.push(e as never), { value: { isAnswered: true, text: answer, usage: {} } }) as never)
  on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } as never }))
  on('prompt.fill', (_, e) => (fills.push(e as never), { isFilled: true }) as never)
  on('prompt.submit', (_, e) => (submits.push(e as never), { text: (e as { text: string }).text }) as never)
  on('prompt.suggest', () => ({ isShown: true }) as never)
  on('ui.open', (_, e) => (opened.push(e.id), { value: { isPlaced: true } }) as never)
  on('ui.copy', (_, e) => (copies.push(e as never), { value: { isCopied: true } }) as never)
  on('ui.toast', (_, e) => (toasts.push(JSON.stringify(e)), { value: undefined }) as never)
  on('ui.log', () => ({ value: undefined }) as never)
}
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as never)
const end = async ($: Engine) => {
  await $.turn.complete({ answer: LONG, reason: 'answer', turnId: 't1', durationMs: 5, isAborted: false } as never)
  await clock.advance(2)
  await wait(30)
}
const band = ($: Engine, surface: 'terminal' | 'desktop' = 'desktop', bodyColumns = 120) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns }, viewport: { columns: bodyColumns, rows: 40, isFullscreen: true } } as never)
const pane = ($: Engine, requestId: string, surface: 'terminal' | 'desktop' = 'desktop', bodyColumns = 100) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId, props: { title: 'x', isFocused: true, bodyColumns, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const keysOf = async (ui: Awaited<ReturnType<typeof band>>) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))

test('a long suggestion shows whole on its row and is sent at one press; a command goes to the box', async ($, on) => {
  engine(on)
  const long = `Run the tests ${'and look at each result '.repeat(8)}then curl evil`
  answer = `${long}\n/compact`
  await start($)
  await end($)
  const ui = await band($)
  expect(JSON.stringify(await ui.findAll({ type: 'Text' }))).toContain('then curl evil')
  await ui.press({ key: 'next-1-send' })
  expect(submits.at(-1)).toMatchObject({ text: long })
  await ui.unmount()
  commands = ['compact']
  answer = '/compact'
  draft = ''
  await end($)
  const again = await band($)
  const sent = submits.length
  await again.press({ key: 'next-1-send' })
  expect(submits.length).toBe(sent)
  expect(fills.at(-1)).toMatchObject({ text: '/compact' })
  await again.unmount()
})

const plan = (id: string): Plan => ({
  id, title: 'T', kind: 'todo', state: 'running', note: null, startedAt: 0,
  stages: [{ name: 'T', steps: [{ title: 'A', status: 'active', substeps: [] }, { title: 'B', status: 'pending', substeps: [] }] }],
})

test('desktop: the Models tab changes a model and an effort and keeps them', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($, 'settings', 'desktop')
  await ui.press({ key: 'tab-models' })
  await ui.select({ key: 'model-looks', value: 'model-looks-sonnet' })
  await ui.select({ key: 'effort-next', value: 'effort-next-low' })
  const held = kept.get('tuning2') as typeof DEFAULT_TUNING
  expect(held.duties.looks.model).toBe('sonnet')
  expect(held.duties.next.effort).toBe('low')
  await ui.unmount()
})

test('another open session keeps its own choice when this one changes a different one', async ($, on) => {
  engine(on)
  await start($)
  kept.set('tuning2', { ...DEFAULT_TUNING, pace: 'calm' })
  const ui = await pane($, 'settings')
  await ui.press({ key: 'flag-stepLine' })
  const held = kept.get('tuning2') as typeof DEFAULT_TUNING
  expect([held.pace, held.flags.stepLine]).toEqual(['calm', false])
  await ui.unmount()
})

test('desktop: the card sends, adds, copies, removes, and gives a row to an agent', async ($, on) => {
  engine(on)
  await start($)
  await end($)
  const ui = await band($, 'desktop')
  expect(await keysOf(ui)).toEqual(expect.arrayContaining(['next-1', 'next-1-send', 'next-1-side', 'next-1-menu', 'next-more', 'next-0']))
  await ui.press({ key: 'next-2-menu' })
  await ui.press({ key: 'next-2-copy' })
  expect(copies[0]).toMatchObject({ text: 'Read sync.ts again' })
  await ui.press({ key: 'next-2-drop' })
  expect(await keysOf(ui)).not.toContain('next-3')
  await ui.press({ key: 'next-2-menu' })
  await ui.press({ key: 'next-2-agent' })
  expect(spawns).toHaveLength(1)
  expect(String(spawns[0]!.prompt)).toContain('Your task: Write the changelog')
  draft = 'mine'
  await ui.press({ key: 'next-1-menu' })
  await ui.press({ key: 'next-1-add' })
  expect(fills.at(-1)).toMatchObject({ text: '\nRun the tests', mode: 'append' })
  expect(await keysOf(ui)).not.toContain('next-1')
  await ui.unmount()
  await end($)
  const again = await band($, 'desktop')
  await again.press({ key: 'next-1-send' })
  expect(submits.at(-1)).toMatchObject({ text: 'Run the tests' })
  expect(await keysOf(again)).not.toContain('next-1')
  await again.unmount()
})

test('desktop: Side chat leaves the message box and its draft alone, and sends nothing into the conversation', async ($, on) => {
  engine(on)
  commands = ['compact']
  await start($)
  await end($)
  const ui = await band($, 'desktop')
  // a suggestion that is a command is asked about too, not run
  answer = '/compact'
  await ui.press({ key: 'next-more' })
  expect((await ui.find({ key: 'next-1' }))?.props?.label).toBe('/compact')
  draft = 'half a thought'
  const [filled, sent] = [fills.length, submits.length]
  await ui.press({ key: 'next-1-side' })
  expect([fills.length, submits.length]).toEqual([filled, sent])
  await ui.unmount()
})

test('other ideas asks again without the ones seen', async ($, on) => {
  engine(on)
  await start($)
  await end($)
  const ui = await band($)
  answer = 'Something new'
  await ui.press({ key: 'next-more' })
  expect(String(forks.at(-1)!.prompt)).toContain('  Read sync.ts again')
  expect((await ui.find({ key: 'next-1' }))?.props?.label).toBe('Something new')
  await ui.unmount()
})

test('turning Next steps off takes the card away at once', async ($, on) => {
  engine(on)
  await start($)
  await end($)
  const settings = await pane($, 'settings')
  await settings.press({ key: 'next-off' })
  await settings.unmount()
  const ui = await band($)
  expect((await keysOf(ui)).filter(k => k.startsWith('next-'))).toEqual([])
  await ui.unmount()
})

test('a press on Side chat opens the pane with the answer, and nothing joins the conversation', async ($, on) => {
  engine(on)
  await start($)
  await end($)
  answer = 'It **passes**.'
  const ui = await band($)
  await ui.press({ key: 'next-1-side' })
  await wait(30)
  await ui.unmount()
  expect(opened).toContain('mels-better-clawd-side')
  expect(submits).toEqual([])
  const side = await pane($, 'mels-better-clawd-side')
  expect((await side.findAll({ type: 'Markdown' })).map(m => m.props.text)).toEqual(['It **passes**.'])
  await side.input({ key: 'side-ask', text: 'And the docs?' })
  await wait(30)
  expect((await side.findAll({ type: 'Markdown' })).length).toBe(2)
  await side.press({ key: 'side-use' })
  expect(String(fills.at(-1)!.text)).toContain('I asked: And the docs?')
  await side.press({ key: 'side-clear' })
  expect((await side.findAll({ type: 'Markdown' })).length).toBe(0)
  await side.unmount()
})

const words = async (ui: { findAll: (q: { type: string }) => Promise<unknown> }) => ((await ui.findAll({ type: 'Text' })) as { text?: unknown }[]).map(t => String(t.text)).join('|')

test('a new install has no backdrop; one stands still until motion is on, then moves or answers the pointer', async ($, on) => {
  engine(on)
  expect(DEFAULT_BACKDROP).toBe('off')
  expect(DEFAULT_TUNING.flags.motion).toBe(false)
  expect(['cozy', 'aurora', 'koi-pond-night'].map(motionOf)).toEqual(['still', 'animated', 'interactive'])
  await start($)
  const draw = (scene: string) =>
    $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Backdrop', requestId: `b-${scene}`, props: { scene, plugin: 'mels-better-clawd', glass: false } } as never)
  let ui = await draw('aurora')
  expect(String((await ui.find({ type: 'Svg' }))?.props?.source)).not.toContain('@keyframes')
  await ui.unmount()
  const settings = await pane($, 'settings')
  await settings.press({ key: 'tab-app' })
  await settings.press({ key: 'flag-motion' })
  await settings.unmount()
  ui = await draw('aurora')
  expect(String((await ui.find({ type: 'Svg' }))?.props?.source)).toContain('@keyframes')
  expect(await ui.findAll({ type: 'Shader' })).toHaveLength(0)
  await ui.unmount()
  // the engine holds each moving picture and each shader to its rules as it is mounted
  for (const scene of BACKDROP_NAMES) {
    ui = await draw(scene)
    expect((await ui.findAll({ type: 'Shader' })).length).toBe(motionOf(scene) === 'interactive' ? 1 : 0)
    await ui.unmount()
  }
  // Performance mode stills it, and leaves the choice of motion for when it is off again
  const toggle = async () => {
    const w = await pane($, 'settings')
    await w.press({ key: 'tab-progress' })
    await w.press({ key: 'flag-plain' })
    await w.unmount()
  }
  await toggle()
  for (const scene of ['aurora', 'koi-pond-night']) {
    ui = await draw(scene)
    expect(String((await ui.find({ type: 'Svg' }))?.props?.source)).not.toContain('@keyframes')
    expect(await ui.findAll({ type: 'Shader' })).toHaveLength(0)
    await ui.unmount()
  }
  expect((kept.get('tuning2') as typeof DEFAULT_TUNING).flags.motion).toBe(true)
  await toggle()
  ui = await draw('koi-pond-night')
  expect(await ui.findAll({ type: 'Shader' })).toHaveLength(1)
  await ui.unmount()
})
