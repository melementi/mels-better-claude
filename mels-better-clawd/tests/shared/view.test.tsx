import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { DEFAULT_VIEW, PRESETS, asView, foldable, hidesResult, hidesUse, presetOf } from '../../hooks/shared/view'

import { NAME } from '../../hooks/name'

// each mod runs its own sessions, and has its own name.ts
const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'

// the display profile the mod's own screen reads
const PROFILE = SURFACE === 'terminal' ? 'terminal' : 'app'
type Surface = 'terminal' | 'desktop'
let saved: Record<string, unknown> = {}
let configured: { key: string; value: unknown }[] = []

function engine(on: On, stored: Record<string, unknown> = {}, surfaces: string[] = [SURFACE]) {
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
const start = ($: Engine, surface: Surface = SURFACE) => $.session.start({ cwd: '/', surface, isInteractive: true })
const draw = async ($: Engine, surface: Surface, component: string, props: Record<string, unknown>, requestId = 'r1') => {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface, component, requestId, props, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  const all = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
  await ui.unmount()
  return all
}
const call = (over: Record<string, unknown> = {}) => ({ tool_use_id: 't', tool: 'Bash', input: {}, isRunning: false, isErrored: false, isInterrupted: false, isExpanded: false, ...over })
const pane = ($: Engine, surface: Surface) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)

test('the pure rules', () => {
  const { clean, balanced, full } = PRESETS
  const row = { tool: 'Bash', isErrored: false }
  expect(hidesUse(clean, row)).toBe(true)
  expect(hidesUse(clean, { ...row, isExpanded: true })).toBe(false)
  expect(hidesUse(clean, { ...row, isInterrupted: true })).toBe(false)
  expect(hidesUse(clean, { ...row, tool: 'AskUserQuestion' })).toBe(false)
  expect(hidesUse(clean, { ...row, isErrored: true })).toBe(true)
  expect(hidesUse({ ...clean, failed: true }, { ...row, isErrored: true })).toBe(false)
  expect(hidesUse(balanced, row)).toBe(false)
  expect(hidesResult(balanced, row)).toBe(true)
  expect(hidesResult(balanced, { ...row, isErrored: true })).toBe(false)
  expect(hidesResult(full, row)).toBe(false)
  expect(presetOf(clean)).toBe('clean')
  expect(presetOf({ ...clean, bars: false })).toBe(null)
  // a session that goes on through an update holds the old profile, with a key that is gone
  expect(presetOf({ ...full, speed: true } as never)).toBe('full')
  expect(asView({ terminal: { tools: 'odd', bars: false, time: 'x' }, app: 3, backdrop: 'odd' })).toEqual({ terminal: { ...full, bars: false }, app: full, backdrop: 'off' })
  expect(asView(undefined)).toEqual(DEFAULT_VIEW)
})

test('notes fold only when the turn has an answer, and never the answer', () => {
  const drawn = new Map([['a', 'Looking.'], ['b', 'The result is 4.'], ['c', 'Done.']])
  expect(foldable(drawn, new Set(['Looking.']), 'The result is 4.')).toEqual(['a'])
  expect(foldable(drawn, new Set(['Looking.']), '')).toEqual([])
  expect(foldable(drawn, new Set(['Done.']), 'All set. Done.')).toEqual([])
})

test('nothing is added to the system prompt, whatever an older version kept as answer length', async ($, on) => {
  const old = { ...CHOSEN, terminal: { ...PRESETS.clean, answers: 'brief' } }
  expect(asView(old)).toEqual(CHOSEN)
  expect(presetOf(asView(old).terminal)).toBe('clean')
  engine(on, { view: old })
  await start($)
  const compose = async (surfaces: string[]) => (await $.prompt.compose({ model: 'm', promptModel: 'm', tools: [], outputStyle: null, surfaces, traits: [] } as never)).sections.map(s => s.id)
  expect(await compose(['terminal', 'mobile'])).toEqual(['lean_body'])
  expect(await compose(['desktop'])).toEqual(['lean_body'])
})

test('a new install hides nothing and sets no picture', async ($, on) => {
  engine(on)
  let themes = 0
  on('theme.set', () => (themes++, { value: { isDrawn: true, requestId: 'x' } }) as never)
  await start($)
  expect(await draw($, SURFACE, 'ToolUse', call())).toContain('core:ToolUse')
  expect(await draw($, SURFACE, 'ToolUse', call({ isErrored: true }))).toContain('core:ToolUse')
  expect(themes).toBe(0)
})

test('a group with a failed call shows while Failed calls is on', async ($, on) => {
  engine(on, { view: { ...CHOSEN, [PROFILE]: { ...PRESETS.clean, failed: true } } })
  await start($)
  const group = (isErrored: boolean) => draw($, SURFACE, 'ToolGroup', { calls: [{ ...call({ isErrored }) }], isActive: false, isExpanded: false })
  expect(await group(true)).toContain('core:ToolGroup')
  expect(await group(false)).toBe('')
  expect(await draw($, SURFACE, 'ToolGroup', { calls: [{ ...call({ isInterrupted: true }) }], isActive: false, isExpanded: false })).toContain('core:ToolGroup')
})

test('the Claude Code tab offers display settings alone, never a locked or a permission row', async ($, on) => {
  engine(on, { view: CHOSEN })
  await start($)
  const ui = await pane($, SURFACE)
  await ui.press({ key: 'tab-claude' })
  const keys = (await ui.findAll({ type: 'Button' })).map(b => String(b.key)).filter(k => k.startsWith('claude-'))
  // the desktop has a list for the first one
  const isList = SURFACE === 'desktop'
  expect(keys).toEqual([...(isList ? [] : ['claude-theme-next']), 'claude-reduceMotion'])
  if (isList) await ui.select({ key: 'claude-theme', value: 'claude-theme-light' })
  else await ui.press({ key: 'claude-theme-next' })
  await ui.press({ key: 'claude-reduceMotion' })
  expect(configured).toEqual([{ key: 'theme', value: 'light' }, { key: 'reduceMotion', value: true }])
  await ui.unmount()
})

test('/better-clawd-settings <tab> opens that tab', async ($, on) => {
  engine(on)
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  await start($)
  await $.command.run({ command: 'better-clawd-settings', args: SURFACE } as never)
  const ui = await pane($, SURFACE)
  expect((await ui.findAll({ type: 'Button' })).map(b => String(b.key))).toContain(`${PROFILE}-preset-full`)
  await ui.unmount()
})
