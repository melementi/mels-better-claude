// "Short replies" in the apps: a note beside the person's prompt, only once it is switched on
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import { DEFAULT_TUNING } from '../../hooks/shared/tuning'

let got: (readonly string[])[] = []
let kept = new Map<string, unknown>()
let id = 's1'
const flags = (change: object) => ({ tuning2: { ...DEFAULT_TUNING, flags: { ...DEFAULT_TUNING.flags, ...change } } })

function engine(on: On, held: Record<string, unknown>, surfaces: string[] = ['desktop']) {
  got = []
  id = 's1'
  kept = new Map(Object.entries(held))
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.set', (_, e) => (kept.set(e.key, e.value), { value: undefined }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: id }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: surfaces as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('prompt.submit', (_, e) => (got.push(e.context ?? []), { text: e.text }) as never)
}
const start = ($: Engine, surface: string | undefined = 'desktop') => $.session.start({ cwd: '/', surface, isInteractive: true } as never)
const ask = ($: Engine, more: object = {}) => $.prompt.submit({ text: 'Why?', origin: { kind: 'sdk' }, ...more } as never)
const notes = () => got.map(c => c.filter(n => n.includes('# Reply length')).length)

test('off in a new install: nothing goes with a prompt', async ($, on) => {
  engine(on, {})
  await start($)
  await ask($)
  expect(got).toEqual([[]])
})

test('on, the app\'s note goes with the first prompt and the eleventh, and again in a new session', async ($, on) => {
  engine(on, flags({ appShortReplies: true }))
  await start($)
  for (let i = 0; i < 11; i++) await ask($)
  expect(notes()).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
  expect(got[0]![0]).toContain('next-step box')
  id = 's2'
  await ask($)
  expect(notes().at(-1)).toBe(1)
})

test('what the person did not type, and a run no app shows, get no note', async ($, on) => {
  engine(on, flags({ appShortReplies: true }), [])
  await start($, undefined)
  await ask($)
  await ask($, { isMeta: true })
  expect(notes()).toEqual([0, 0])
})

test('an app that shows the session only after the first prompt gets the note with the next one', async ($, on) => {
  const surfaces: string[] = []
  engine(on, flags({ appShortReplies: true }), surfaces)
  await start($, undefined)
  await ask($)
  surfaces.push('desktop')
  await ask($)
  await ask($)
  expect(notes()).toEqual([0, 1, 0])
})

test('each screen has its own switch', async ($, on) => {
  engine(on, flags({ appShortReplies: false, shortReplies: true }))
  await start($)
  await ask($)
  await start($, 'terminal')
  await ask($)
  expect(notes()).toEqual([0, 1])
  expect(got[1]!.join()).not.toContain('next-step box')
})

test('the row stands on the Desktop tab and counts from the next message on', async ($, on) => {
  engine(on, {})
  await start($)
  await ask($)
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Pane', requestId: 'settings', props: { title: 'x', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  await ui.press({ key: 'tab-app' })
  await ui.press({ key: 'flag-appShortReplies' })
  await ui.unmount()
  await ask($)
  expect(notes()).toEqual([0, 1])
  expect(kept.get('tuning2')).toMatchObject({ flags: { appShortReplies: true, shortReplies: true } })
})
