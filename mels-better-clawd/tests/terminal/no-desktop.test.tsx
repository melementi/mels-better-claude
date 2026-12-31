import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

// The settings window in a terminal has nothing of the desktop: no Desktop tab, Backdrop, Context bar, Prompt cache,
// You should know, or its model

let registered: { name: string; argumentHint?: string }[] = []

function engine(on: On) {
  registered = []
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  mock.store(on)
  on('command.register', (_, e) => (registered.push(e as never), { value: { command: 'x' } }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
}
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true } as never)
const pane = ($: Engine) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface: 'terminal', component: 'Pane', requestId: 'settings', props: { title: 'x', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const keys = async (ui: Awaited<ReturnType<typeof pane>>) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))

test('the window has no Desktop tab; /better-clawd-settings desktop and backdrop open Progress', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($)
  expect((await keys(ui)).filter(k => k.startsWith('tab-'))).toEqual(['tab-progress', 'tab-models', 'tab-terminal', 'tab-replies', 'tab-claude'])
  for (const args of ['desktop', 'backdrop', 'app']) {
    await ui.press({ key: 'tab-terminal' })
    await $.command.run({ command: 'better-clawd-settings', args } as never)
    const shown = await keys(ui)
    expect(shown).toContain('flag-plain')
    expect(shown.filter(k => k.startsWith('app-') || k.startsWith('backdrop-'))).toEqual([])
    // no Context bar, Prompt cache or You should know row
    expect(shown.filter(k => ['context', 'flag-cache', 'shouldKnow', 'flag-motion'].includes(k))).toEqual([])
  }
  // Performance mode's line names no backdrop, which a terminal does not have
  await $.command.run({ command: 'better-clawd-settings', args: 'progress' } as never)
  const words = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
  expect(words).toContain('No animations: plain bars and agent rows|')
  await ui.press({ key: 'tab-models' })
  const models = await keys(ui)
  expect(models.some(k => k.startsWith('model-looks-'))).toBe(true)
  expect(models.filter(k => k.startsWith('model-know-') || k.startsWith('effort-know-'))).toEqual([])
  await ui.unmount()
  expect(registered.find(c => c.name === 'better-clawd-settings')?.argumentHint).toBe('[progress|models|terminal|replies|claude]')
})
