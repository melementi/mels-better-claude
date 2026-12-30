import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { NAME } from '../../hooks/name'

// each mod runs its own sessions, and has its own name.ts
const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'

type Test$ = Engine
type Surface = 'terminal' | 'desktop'

let opened: { id: string; rows?: number }[] = []
let saved: Record<string, unknown> = {}

function engine(on: On, stored: Record<string, unknown> = {}) {
  opened = []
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
  on('session.surfaces', () => ({ value: [SURFACE] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, rows: (e as { rows?: number }).rows })
    return { value: { isPlaced: true } } as never
  })
}
const start = ($: Test$) => $.session.start({ cwd: '/', surface: SURFACE, isInteractive: true })
const pane = ($: Test$, surface: Surface) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns: 100, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const picked = async (ui: Awaited<ReturnType<typeof pane>>) =>
  (await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('next-') && b.props?.variant === 'primary').map(b => String(b.key))

test('older store without the fields: defaults apply', async ($, on) => {
  engine(on, { autoclose: true, sounds: true })
  await start($)
  const ui = await pane($, SURFACE)
  // next steps have a tab of their own in the terminal
  if (SURFACE === 'terminal') await ui.press({ key: 'tab-replies' })
  expect(await picked(ui)).toEqual(['next-off'])
  await ui.unmount()
})
