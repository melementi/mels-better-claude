import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

type Test$ = Engine
type Surface = 'terminal' | 'desktop' | 'mobile'
type Row = Record<string, unknown>

const PANE = 'mels-better-clawd-context'
let opened: { id: string; title?: string }[] = []
let logs: string[] = []
let usage: { tokens?: number; window: number; percent?: number } = { window: 200000 }
let usageCalls: unknown[] = []
let limit: number | undefined
let promptCache: unknown
let clock: ReturnType<typeof mock.clock>
let configRows: Row[] = []

function engine(on: On) {
  opened = []
  logs = []
  usageCalls = []
  limit = undefined
  promptCache = undefined
  configRows = []
  usage = { window: 200000 }
  mock.env(on, {})
  mock.store(on)
  clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: configRows as never }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] as never }))
  on('session.usage', (_, e) => {
    usageCalls.push(e)
    const isFull = JSON.stringify(e).includes('breakdown')
    return { value: { context: isFull && limit !== undefined ? { ...usage, breakdown: { rawMaxTokens: limit } } : usage, promptCache } } as never
  })
  on('session.measure', () => ({ changed: [] }) as never)
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, title: e.title })
    return { value: { isPlaced: true } } as never
  })
  on('ui.log', (_, e) => {
    logs.push(String((e as { message?: string }).message ?? JSON.stringify(e)))
    return { value: undefined } as never
  })
}
const start = ($: Test$, surface: Surface = 'terminal') => $.session.start({ cwd: '/', surface, isInteractive: true })
const measure = ($: Test$, context: { tokens?: number; window: number; percent?: number }) =>
  $.session.measure({ context, rateLimits: [] } as never)
const footer = ($: Test$, surface: Surface, isFullscreen = true) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'SessionMode', props: { modes: [] }, viewport: { columns: 120, rows: 40, isFullscreen } } as never)
async function texts(ui: Awaited<ReturnType<typeof footer>>) {
  const text = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? ''))
  const labels = (await ui.findAll({ type: 'Button' })).map(b => String(b.props?.label ?? ''))
  return [...text, ...labels]
}
// the Buttons a footer draws, by key and label
async function buttons(ui: Awaited<ReturnType<typeof footer>>) {
  return (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? b.props?.label ?? ''))
}
const widths = async (ui: Awaited<ReturnType<typeof footer>>) =>
  (await ui.findAll({ type: 'Svg' })).map(s => [s.props.width, s.props.height])
const chip = async (ui: Awaited<ReturnType<typeof footer>>) => (await ui.findAll({ type: 'Button' })).find(b => b.key === 'context-figure')

for (const [surface, isFullscreen] of [['terminal', true], ['terminal', false]] as const) {
  test(`${surface} (fullscreen ${isFullscreen}) draws nothing new`, async ($, on) => {
    engine(on)
    await start($, surface)
    await measure($, { tokens: 142000, window: 200000, percent: 71 })
    const ui = await footer($, surface, isFullscreen)
    expect((await texts(ui)).join('|')).not.toContain('%')
    expect((await texts(ui)).join('|')).not.toContain('142k')
    expect(await widths(ui)).toEqual([])
    expect((await buttons(ui)).join('|')).not.toMatch(/context/i)
  })
}

test('the terminal settings window has no Context bar row; the desktop one has', async ($, on) => {
  engine(on)
  await start($)
  const mount = (surface: Surface) =>
    $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId: 'settings', props: { title: 'Progress', isFocused: true, bodyColumns: 63, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  const term = await mount('terminal')
  expect((await term.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')).not.toContain('Context bar')
  expect((await term.findAll({ type: 'Button' })).map(b => String(b.key))).not.toContain('context')
  await term.unmount()
})

test('a terminal session never asks for the breakdown', async ($, on) => {
  engine(on)
  limit = 600_000
  await start($, 'terminal')
  await footer($, 'terminal')
  await clock.advance(40_000)
  for (const c of usageCalls) expect(JSON.stringify(c)).not.toContain('breakdown')
})

const cached = (minutes: number | null, ttl: '5m' | '1h' = '1h') => ({ isWarm: minutes !== null, ttl, ...(minutes === null ? {} : { expiresAt: 1_000_000 + minutes * 60_000 }) })

test('the desktop footer shows the prompt cache and counts it down; the terminal does not; its switch hides it', async ($, on) => {
  engine(on)
  await start($)
  const shown = async (surface: Surface) => {
    const ui = await footer($, surface)
    const hit = (await ui.findAll({ type: 'Text' })).find(t => /^[●○]/.test(String(t.text ?? '')))
    await ui.unmount()
    return hit ? `${String(hit.text)}|${String(hit.props.color ?? 'dim')}` : null
  }
  expect(await shown('terminal')).toBe(null)
  promptCache = cached(10.2)
  await $.session.measure({ context: { window: 200000 }, rateLimits: [], promptCache } as never)
  expect(await shown('terminal')).toBe(null)
})
