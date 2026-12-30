import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

// The desktop mod's settings window has no terminal parts: no Terminal tab, no Pictures switch

let kept = new Map<string, unknown>()
let registered: { name: string; argumentHint?: string }[] = []

function engine(on: On, stored: Record<string, unknown> = {}) {
  kept = new Map(Object.entries(stored))
  registered = []
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.set', (_, e) => (kept.set(e.key, e.value), { value: undefined }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('command.register', (_, e) => (registered.push(e as never), { value: { command: 'x' } }))
  on('command.list', () => ({ value: [{ name: 'iui', description: '', source: 'builtin', plugin: 'mels-intelligent-ui@mel-mods' }] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
}
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as never)
const pane = ($: Engine) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Pane', requestId: 'settings', props: { title: 'x', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const keys = async (ui: Awaited<ReturnType<typeof pane>>) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))
const run = ($: Engine, args: string) => $.command.run({ command: 'better-clawd-settings', args } as never)

test('the window has no Terminal tab and no Pictures switch, and /better-clawd-settings terminal opens Progress', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($)
  expect((await keys(ui)).filter(k => k.startsWith('tab-'))).toEqual(['tab-progress', 'tab-models', 'tab-app', 'tab-claude'])
  await ui.press({ key: 'tab-app' })
  await run($, 'terminal')
  const after = await keys(ui)
  expect(after).toContain('flag-plain')
  expect((await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')).toContain('No animations: plain bars and agent rows, a still backdrop')
  expect(after.filter(k => k.startsWith('iui-') || k.startsWith('terminal-'))).toEqual([])
  await ui.unmount()
  expect(registered.find(c => c.name === 'better-clawd-settings')?.argumentHint).toBe('[progress|models|desktop|claude|backdrop]')
})

test('a desktop choice keeps the stored terminal profile for an older version', async ($, on) => {
  engine(on, { view: { terminal: { tools: 'hidden', tips: false }, app: { tools: 'full' } } })
  await start($)
  const ui = await pane($)
  await ui.press({ key: 'tab-app' })
  await ui.press({ key: 'app-preset-balanced' })
  await ui.unmount()
  const view = kept.get('view') as { terminal: { tools: string; tips: boolean }; app: { tools: string } }
  expect([view.terminal.tools, view.terminal.tips, view.app.tools]).toEqual(['hidden', false, 'compact'])
})
