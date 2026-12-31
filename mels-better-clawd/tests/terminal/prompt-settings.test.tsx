import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

type Test$ = Engine
type Surface = 'terminal' | 'desktop'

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
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, rows: (e as { rows?: number }).rows })
    return { value: { isPlaced: true } } as never
  })
}
const start = ($: Test$) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
const pane = ($: Test$, surface: Surface) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const texts = async (ui: Awaited<ReturnType<typeof pane>>) => (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
const keys = async (ui: Awaited<ReturnType<typeof pane>>) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))
const picked = async (ui: Awaited<ReturnType<typeof pane>>) =>
  (await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('next-') && b.props?.variant === 'primary').map(b => String(b.key))

for (const surface of ['terminal'] as Surface[]) {
  test(`${surface}: Next steps segmented row, Off picked by default; Prompt buttons switch on`, async ($, on) => {
    engine(on)
    await start($)
    const ui = await pane($, surface)
    const first = await texts(ui)
    expect(await keys(ui)).toContain('promptButtons')
    await ui.press({ key: 'tab-replies' })
    const all = await texts(ui)
    expect(all).toContain('Next steps')
    expect(first).toContain('Prompt buttons')
    expect(all).toContain('Prompts to send after an answer, one model call each')
    expect(first).toContain('Send and voice buttons beside the prompt')
    expect(await keys(ui)).toEqual(expect.arrayContaining(['next-off', 'next-terminal', 'next-everywhere']))
    expect(await picked(ui)).toEqual(['next-off'])
    await ui.unmount()
  })

  test(`${surface}: pressing a cell and the switch changes the flag, prefs and store`, async ($, on) => {
    engine(on)
    await start($)
    const ui = await pane($, surface)
    await ui.press({ key: 'tab-replies' })
    await ui.press({ key: 'next-everywhere' })
    expect(await picked(ui)).toEqual(['next-everywhere'])
    expect(saved.nextSteps).toBe('everywhere')
    await ui.press({ key: 'next-off' })
    expect(saved.nextSteps).toBe('off')
    await ui.press({ key: 'tab-progress' })
    await ui.press({ key: 'promptButtons' })
    expect(saved.promptButtons).toBe(false)
    await ui.unmount()
    // a fresh session reads the choice back from the session's prefs
    await start($)
    const again = await pane($, surface)
    if (!(await keys(again)).includes('next-off')) await again.press({ key: 'tab-replies' })
    expect(await picked(again)).toEqual(['next-off'])
    await again.unmount()
  })

  test(`${surface}: the window asks room for the extra rows`, async ($, on) => {
    engine(on)
    await start($)
    const footer = await $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'SessionMode', props: { modes: [] }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
    await footer.press({ key: 'settings' })
    const sizes = opened.filter(o => o.id === 'settings').map(o => o.rows)
    expect(sizes[0]).toBe(surface === 'desktop' ? 18 : 16)
  })
}
