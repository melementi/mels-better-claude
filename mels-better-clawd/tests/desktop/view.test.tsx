import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { BACKDROP_NAMES, backdropNamed, backdropSvg } from '../../hooks/desktop/backdrops'
import { PRESETS, asView } from '../../hooks/shared/view'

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

test("desktop: the window's tabs change one profile and keep it", async ($, on) => {
  engine(on, { view: CHOSEN }, ['desktop'])
  await start($, 'desktop')
  const ui = await pane($, 'desktop')
  await ui.press({ key: 'tab-app' })
  await ui.press({ key: 'app-preset-balanced' })
  expect(saved.view).toEqual({ terminal: PRESETS.clean, app: PRESETS.balanced, backdrop: 'dither-dunes-night' })
  expect((await ui.findAll({ type: 'Button' })).map(b => String(b.key))).not.toContain('app-welcome')
  await ui.unmount()
})

test("a theme change turns a pane's page light or dark", async ($, on) => {
  engine(on, {}, ['desktop'])
  on('agent.spawn', () => ({ agentId: 'a1', model: 'claude-opus-5-6' }) as never)
  await start($, 'desktop')
  await $.agent.spawn({ prompt: 'p', description: 'Count files', subagentType: 'general-purpose' } as never)
  await $.command.run({ command: 'better-clawd-agent', args: '1' } as never)
  const wordColour = async () => {
    const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Pane', requestId: 'mels-better-clawd-agent', props: { title: 'x', isFocused: false, bodyColumns: 80, placement: 'dock' } } as never)
    const word = (await ui.findAll({ type: 'Text' })).find(t => String(t.text) === 'opus 5.6')
    await ui.unmount()
    return String(word?.props.color)
  }
  // opus's word on a dark page, then on a light one
  expect(await wordColour()).toBe('#9C85D8')
  await $.config.set({ key: 'theme', value: 'light' } as never)
  expect(await wordColour()).toBe('#6A4DB2')
  await $.config.set({ key: 'theme', value: 'dark' } as never)
  expect(await wordColour()).toBe('#9C85D8')
})

test('a store that kept the old Dunes default keeps its picture; an odd one shows none', () => {
  expect(asView({ backdrop: 'dunes' }).backdrop).toBe('dither-dunes-night')
  expect(asView({ backdrop: 'night-dunes' }).backdrop).toBe('dither-dunes-night')
  expect(asView({ backdrop: 'constructor' }).backdrop).toBe('off')
})

test('every backdrop is still, fits the desktop, and holds nothing the engine refuses', () => {
  expect(BACKDROP_NAMES).toHaveLength(39)
  for (const name of BACKDROP_NAMES) {
    const svg = backdropSvg(name)
    expect(svg).not.toMatch(/animation|@keyframes|transition|<animate|<image|data:|@import/)
    // the desktop writes a still scene out again and drops one past 131072 characters; a browser's own writing of each of
    // these was measured under 125000
    expect(svg.length).toBeLessThan(118_000)
  }
})

test('the backdrop is set at session start, drawn on the desktop, and chosen from the list', async ($, on) => {
  engine(on, { view: CHOSEN })
  const themes: unknown[] = []
  on('theme.set', (_, e) => {
    themes.push(e)
    return { value: { isDrawn: true, requestId: 'x' } } as never
  })
  on('theme.clear', () => {
    themes.push('clear')
    return { value: { isDrawn: false, reason: '' } } as never
  })
  await start($, 'desktop')
  expect(themes.length).toBe(1)
  expect(JSON.stringify(themes[0])).toContain('dither-dunes-night')
  // the engine holds a Backdrop's answer to its own rules, so each picture is mounted
  for (const name of BACKDROP_NAMES) {
    const drawn = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Backdrop', requestId: `b-${name}`, props: { scene: name, plugin: 'mels-better-clawd', glass: false } } as never)
    expect((await drawn.findAll({ type: 'Svg' })).map(x => String(x.props.alt))).toEqual([backdropNamed(name)?.about])
    await drawn.unmount()
  }
  const ui = await pane($, 'desktop')
  await ui.press({ key: 'tab-app' })
  await ui.press({ key: 'app-backdrop-open' })
  await ui.press({ key: 'backdrop-koi-pond-use' })
  expect((saved.view as { backdrop: string }).backdrop).toBe('koi-pond')
  expect(JSON.stringify(themes.at(-1))).toContain('"overrideColorScheme":"light"')
  await ui.press({ key: 'backdrop-aurora-use' })
  expect(JSON.stringify(themes.at(-1))).toContain('"overrideColorScheme":"dark"')
  expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.props.label).includes('In use')).map(b => String(b.key))).toEqual(['backdrop-aurora-use'])
  await ui.press({ key: 'backdrop-off-use' })
  expect((saved.view as { backdrop: string }).backdrop).toBe('off')
  expect(themes.at(-1)).toBe('clear')
  await ui.unmount()
})

test('a session with the backdrop off sets and clears no theme', async ($, on) => {
  engine(on, { view: { backdrop: 'off' } })
  let count = 0
  on('theme.set', () => (count++, { value: { isDrawn: true, requestId: 'x' } }) as never)
  on('theme.clear', () => (count++, { value: { isDrawn: false, reason: '' } }) as never)
  await start($, 'desktop')
  expect(count).toBe(0)
})

test('Clean hides calls in the terminal, the desktop shows them', async ($, on) => {
  engine(on, { view: CHOSEN })
  await start($, 'desktop')
  // the terminal's choice of Clean leaves the desktop's calls alone
  expect(await draw($, 'desktop', 'ToolUse', call())).toContain('core:ToolUse')
  // Clean picked for the desktop hides them there, by the same rules
  const ui = await pane($, 'desktop')
  await ui.press({ key: 'tab-app' })
  await ui.press({ key: 'app-preset-clean' })
  await ui.unmount()
  expect(await draw($, 'desktop', 'ToolUse', call())).toBe('')
  expect(await draw($, 'desktop', 'ToolUse', call({ isExpanded: true }))).toContain('core:ToolUse')
  expect(await draw($, 'desktop', 'ToolUse', call({ tool: 'AskUserQuestion' }))).toContain('core:ToolUse')
  expect(await draw($, 'desktop', 'ToolGroup', { calls: [], isActive: false, isExpanded: false })).toBe('')
})
