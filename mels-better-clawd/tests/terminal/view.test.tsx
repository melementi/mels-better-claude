import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { PRESETS } from '../../hooks/shared/view'

type Surface = 'terminal' | 'desktop'
let saved: Record<string, unknown> = {}
let configured: { key: string; value: unknown }[] = []

function engine(on: On, stored: Record<string, unknown> = {}, surfaces: string[] = ['terminal']) {
  saved = { ...stored }
  configured = []
  on('store.get', (_, e) => ({ value: saved[(e as { key: string }).key] }) as never)
  on('store.set', (_, e) => {
    saved[(e as { key: string }).key] = (e as { value: unknown }).value
    return { value: { isSet: true } } as never
  })
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({
    value: [
      { key: 'theme', label: 'Theme', kind: 'choice', value: 'dark', options: ['auto', 'dark', 'light'], isLocked: false, provider: { kind: 'engine' } },
      { key: 'reduceMotion', label: 'Reduce motion', kind: 'boolean', value: false, isLocked: false, provider: { kind: 'engine' } },
      { key: 'recap', label: 'Session recap', kind: 'boolean', value: true, isLocked: true, provider: { kind: 'engine' } },
      { key: 'permissionMode', label: 'Default permission mode', kind: 'choice', value: 'auto', options: ['default', 'auto'], isLocked: false, provider: { kind: 'engine' } },
    ] as never,
  }))
  on('config.set', (_, e) => {
    configured.push({ key: e.key, value: e.value })
    return { value: e.value } as never
  })
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: surfaces as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('prompt.compose', () => ({ sections: [{ id: 'lean_body', text: 'core', scope: 'shared' }] }) as never)
  on('ui.render', (_, e) => ({ type: 'Text', props: {}, children: [`core:${e.component}`] }) as never)
}
// what a person who chose Clean for the terminal and a picture has in the store
const CHOSEN = { terminal: PRESETS.clean, app: PRESETS.full, backdrop: 'dither-dunes-night' }
const start = ($: Engine, surface: Surface = 'terminal') => $.session.start({ cwd: '/', surface, isInteractive: true })
const draw = async ($: Engine, surface: Surface, component: string, props: Record<string, unknown>, requestId = 'r1') => {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface, component, requestId, props, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  const all = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
  await ui.unmount()
  return all
}
const call = (over: Record<string, unknown> = {}) => ({ tool_use_id: 't', tool: 'Bash', input: {}, isRunning: false, isErrored: false, isInterrupted: false, isExpanded: false, ...over })
const pane = ($: Engine, surface: Surface) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)

test('Clean hides calls in the terminal, the desktop shows them', async ($, on) => {
  engine(on, { view: CHOSEN })
  await start($)
  expect(await draw($, 'terminal', 'ToolUse', call())).toBe('')
  expect(await draw($, 'terminal', 'ToolUse', call({ isExpanded: true }))).toContain('core:ToolUse')
  expect(await draw($, 'terminal', 'ToolUse', call({ tool: 'AskUserQuestion' }))).toContain('core:ToolUse')
  expect(await draw($, 'terminal', 'ToolGroup', { calls: [], isActive: false, isExpanded: false })).toBe('')
  expect(await draw($, 'terminal', 'TurnDuration', { word: 'Baked', durationMs: 3000 })).toBe('')
  expect(await draw($, 'desktop', 'ToolUse', call())).toContain('core:ToolUse')
})

for (const surface of ['terminal'] as Surface[]) {
  test(`${surface}: the window's tabs change one profile and keep it`, async ($, on) => {
    engine(on, { view: CHOSEN })
    await start($, surface)
    const ui = await pane($, surface)
    await ui.press({ key: 'tab-terminal' })
    await ui.press({ key: 'terminal-tools-compact' })
    await ui.press({ key: 'terminal-time' })
    expect(saved.view).toEqual({ terminal: { ...PRESETS.clean, tools: 'compact', time: true }, app: PRESETS.full, backdrop: 'dither-dunes-night' })
    await ui.press({ key: 'terminal-preset-clean' })
    expect(saved.view).toEqual(CHOSEN)
    // the apps' profile is the desktop mod's to change; this window keeps what is stored of it
    expect((await ui.findAll({ type: 'Button' })).map(b => String(b.key))).not.toContain('tab-app')
    await ui.unmount()
  })
}

test('a narrow terminal pane shortens the tabs and never cuts a title', async ($, on) => {
  engine(on)
  await start($)
  const mount = (bodyColumns: number) =>
    $.ui.mount({ plugin: 'mels-better-clawd', surface: 'terminal', component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  const labels = async (ui: Awaited<ReturnType<typeof mount>>) => (await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('tab-')).map(b => String(b.props.label))
  const NAMES = ['Progress', 'Models', 'Terminal', 'Replies', 'Claude Code']
  const wide = await mount(66)
  expect(await labels(wide)).toEqual(NAMES)
  // the key that opens a tab is drawn before its name, so it goes where the names just fit
  expect((await wide.find({ key: 'tab-replies' }))?.props.hotkey).toBe('4')
  await wide.unmount()
  // the pane beside a transcript in a terminal of 120 columns
  const dock = await mount(52)
  expect(await labels(dock)).toEqual(NAMES)
  expect((await dock.find({ key: 'tab-replies' }))?.props.hotkey).toBeUndefined()
  await dock.unmount()
  const narrow = await mount(39)
  expect(await labels(narrow)).toEqual(['Bars', 'AI', 'CLI', 'Replies', 'Claude'])
  await narrow.unmount()
})

test('the main screen, where nothing takes a click, says which keys work', async ($, on) => {
  engine(on)
  await start($)
  const says = async (isFullscreen: boolean) => {
    const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'terminal', component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns: 100, placement: 'inline' }, viewport: { columns: 104, rows: 40, isFullscreen } } as never)
    const all = (await ui.findAll({ type: 'Text' })).map(t => String(t.text))
    await ui.unmount()
    return all.includes('Tab next, Enter press, Esc close')
  }
  expect([await says(false), await says(true)]).toEqual([true, false])
})
