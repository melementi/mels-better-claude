import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

type Test$ = Engine
type Surface = 'desktop'

let opened: { id: string; rows?: number }[] = []
let saved: Record<string, unknown> = {}

function engine(on: On, stored: Record<string, unknown> = {}) {
  opened = []
  saved = {}
  // the store, kept here so a test can read what the mod wrote
  saved = { ...stored }
  on('store.get', (_, e) => ({ value: saved[(e as { key: string }).key] }) as never)
  on('store.set', (_, e) => {
    saved[(e as { key: string }).key] = (e as { value: unknown }).value
    return { value: { isSet: true } } as never
  })
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, rows: (e as { rows?: number }).rows })
    return { value: { isPlaced: true } } as never
  })
}
const start = ($: Test$) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
const pane = ($: Test$, surface: Surface) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const texts = async (ui: Awaited<ReturnType<typeof pane>>) => (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
const keys = async (ui: Awaited<ReturnType<typeof pane>>) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))
const picked = async (ui: Awaited<ReturnType<typeof pane>>) =>
  (await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('next-') && b.props?.variant === 'primary').map(b => String(b.key))

test('desktop: Next steps segmented row, Off picked by default, and no Prompt buttons switch', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($, 'desktop')
  const all = await texts(ui)
  expect(all).toContain('Next steps')
  expect(all).not.toContain('Prompt buttons')
  expect(all).toContain('Prompts to send after an answer, one model call each')
  expect(await keys(ui)).toEqual(expect.arrayContaining(['next-off', 'next-terminal', 'next-apps', 'next-everywhere']))
  expect(await keys(ui)).not.toContain('promptButtons')
  expect(await picked(ui)).toEqual(['next-off'])
  await ui.unmount()
})

test('desktop: pressing a cell and a switch changes the flag, prefs and store', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($, 'desktop')
  await ui.press({ key: 'next-everywhere' })
  expect(await picked(ui)).toEqual(['next-everywhere'])
  expect(saved.nextSteps).toBe('everywhere')
  await ui.press({ key: 'next-off' })
  expect(saved.nextSteps).toBe('off')
  await ui.press({ key: 'sounds' })
  expect(saved.sounds).toBe(false)
  await ui.unmount()
  // a fresh session reads the choice back from the session's prefs
  await start($)
  const again = await pane($, 'desktop')
  expect(await picked(again)).toEqual(['next-off'])
  await again.unmount()
})

test('desktop: the window asks room for the extra rows', async ($, on) => {
  engine(on)
  await start($)
  const footer = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'SessionMode', props: { modes: [] }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  await footer.press({ key: 'settings' })
  const sizes = opened.filter(o => o.id === 'settings').map(o => o.rows)
  expect(sizes[0]).toBe(18)
})

test('a saved choice in the store is restored', async ($, on) => {
  engine(on, { nextSteps: 'everywhere', sounds: false })
  await start($)
  const ui = await pane($, 'desktop')
  expect(await picked(ui)).toEqual(['next-everywhere'])
  const alts = (await ui.findAll({ type: 'Svg' })).map(s => String(s.props.alt))
  expect(alts).toContain('Sounds: Off')
  await ui.unmount()
})

test('Next steps on the terminal alone reads as that', async ($, on) => {
  engine(on, { nextSteps: 'terminal' })
  await start($)
  const ui = await pane($, 'desktop')
  expect(await picked(ui)).toEqual(['next-terminal'])
  const alts = (await ui.findAll({ type: 'Svg' })).map(x => String(x.props.alt))
  expect(alts.filter(a => a.startsWith('Next steps: '))).toEqual(['Next steps: Off', 'Next steps: Terminal', 'Next steps: Desktop', 'Next steps: Everywhere'])
  // on the terminal alone it is off here: its card turns it on for both
  await ui.press({ key: 'tab-models' })
  await ui.press({ key: 'on-next' })
  expect(saved.nextSteps).toBe('everywhere')
  await ui.unmount()
})
