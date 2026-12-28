import { atom, update, read } from 'claude-code'
import type { EngineInterface, RenderInput, Next, SessionPromptCache } from 'claude-code'
import { NAME } from '../name'
import { renderContextPane } from './context-pane'
import { readTuning } from '../shared/tuned'
import { ctxAgentRows, ctxChip, ctxFigure } from './context'
import type { CtxReading, CtxAgentRow } from './context'
import { sudoFigure, readSudo } from '../shared/sudo'
import { cacheFigure } from '../shared/cache-figure'
import { live } from '../shared/live'
import { speedLabel, GEAR_TEXT } from '../shared/speed-meter'
import { profileOf } from '../shared/view'
import { desk } from './live'
import type { Speed, Prefs, CacheFigure } from '../../types'

// The footer's row on the desktop, and what it reads for it: the context figure and the prompt cache.

const speed = atom({ plugin: 'mels-better-clawd', key: 'speed' } as const, { rate: null, isLive: false } as Speed)
// the settings window's choices as the session holds them (null until the session starts)
const prefs = atom({ plugin: 'mels-better-clawd', key: 'prefs' } as const, null as Prefs | null)
// the session's context as the engine last read it (hooks/desktop/context.ts draws it); null before a first read
const context = atom({ plugin: 'mels-better-clawd', key: 'context' } as const, null as CtxReading | null)
const cache = atom({ plugin: 'mels-better-clawd', key: 'cache' } as const, null as CacheFigure | null)
// the live agents' context rows as last read (the Context pane draws them); written only when one moved
const ctxAgents = atom({ plugin: 'mels-better-clawd', key: 'ctxAgents' } as const, [] as CtxAgentRow[])

export const CONTEXT_PANE = `${NAME}-context`

// the context bar's reading: written only when a figure moved, so a steady session redraws nothing
export async function writeContext($: EngineInterface, c: { tokens?: number; window?: number; percent?: number }) {
  const next: CtxReading = { tokens: c.tokens, window: c.window, percent: c.percent, limit: ctxLimit }
  const held = await read($, context)
  if (held && held.tokens === next.tokens && held.window === next.window && held.percent === next.percent && held.limit === next.limit) return
  await update($, context, () => next)
}

// the auto-compact window, which the plain read does not tell: the summary breakdown does (local estimates, no request, about 40 ms),
// so it is read only once a desktop draws the bar or the pane, then after a turn, on another model window and every LIMIT_MS (the
// person can change it at any time)
const LIMIT_MS = 15_000
// between turns the figures stand (session.measure tells of any change), so both reads come seldom
const CONTEXT_REST_MS = 30_000
const LIMIT_REST_MS = 60_000
let ctxLimit: number | undefined
let ctxLimitFor: number | undefined
let ctxLimitAt = 0
// somebody sees the figure: the footer's chip or the pane
const isCtxSeen = () => desk.isCtxDrawn || desk.isCtxPaneOpen
async function readLimit($: EngineInterface, window: number | undefined) {
  const now = await $.clock.now()
  if (!isCtxSeen() || !(desk.isLimitDue || window !== ctxLimitFor || now - ctxLimitAt >= (live.isTurnLive || desk.isCtxPaneOpen ? LIMIT_MS : LIMIT_REST_MS))) return
  // another model: the old limit may not hold for it
  if (window !== ctxLimitFor) ctxLimit = undefined
  desk.isLimitDue = false
  ctxLimitFor = window
  ctxLimitAt = now
  const u = await Promise.resolve()
    .then(() => $.session.usage({ breakdown: 'summary' }))
    .catch(() => null)
  const max = u?.context?.breakdown?.rawMaxTokens
  // a read that failed keeps the last limit
  if (typeof max === 'number' && max > 0) ctxLimit = max
}
// written only when its words change: once a minute, and every ten seconds in the last one
export async function syncCache($: EngineInterface, now: number) {
  const next = cacheFigure(desk.cacheRead, now)
  const held = await read($, cache)
  if (held?.text !== next?.text || held?.color !== next?.color) await update($, cache, () => next)
}

// the plain read (no breakdown): local, no model call; the latest read wins
export async function refreshContext($: EngineInterface) {
  const u = await Promise.resolve()
    .then(() => $.session.usage())
    .catch(() => null)
  if (u) desk.cacheRead = u.promptCache
  if (u?.context) {
    await readLimit($, u.context.window)
    await writeContext($, u.context)
  }
  // the agent list is read only while the Context pane is open (the footer bar needs none)
  if (!desk.isCtxPaneOpen) return
  const list = await Promise.resolve()
    .then(() => $.agent.list())
    .catch(() => null)
  if (!list) return
  const rows = ctxAgentRows(list)
  if (JSON.stringify(rows) !== JSON.stringify(await read($, ctxAgents))) await update($, ctxAgents, () => rows)
}

async function openContextPane($: EngineInterface) {
  desk.isCtxPaneOpen = true
  desk.isLimitDue = true
  return $.ui.open({ id: CONTEXT_PANE, title: 'Context', focus: true, closeOnEscape: true })
}

// the footer's row on the desktop and mobile: sudo, the context chip, the prompt cache, the speed and the ⚙
export async function drawDesktopFooter($: EngineInterface, e: RenderInput<'SessionMode'>, next: Next<'ui.render', RenderInput<'SessionMode'>>, open: () => Promise<unknown>) {
  const s = await read($, speed)
  await read($, prefs)
  const profile = await profileOf($, 'app')
  // first in the row, so on the desktop it stands left of the context figure
  const root = profile.sudo ? sudoFigure(await readSudo($)) : null
  const { Box, Button, Text } = $.ui.resolve(e)
  // other mods add their labels to modes beneath us; keep them
  const below = await next(e)
  // the context figure is the desktop's alone. The desktop draws this row as text and chips only: no picture, and a
  // blank Button laid over something shows as an empty chip, so the figure is the Button's own label
  const isCtxHere = e.surface === 'desktop' && live.isContextShown
  // switched off, neither figure is read any more; back on, it is read at once
  if (e.surface === 'desktop') {
    if (isCtxHere && !desk.isCtxDrawn) desk.isLimitDue = true
    desk.isCtxDrawn = isCtxHere
  }
  const reading = isCtxHere ? await read($, context) : null
  const ctx = isCtxHere ? ctxChip(reading ?? {}) : ''
  // the prompt cache, the desktop's alone too: the terminal has it in its status line
  const isCacheHere = e.surface === 'desktop' && (await readTuning($)).flags.cache
  if (e.surface === 'desktop') {
    if (isCacheHere && !desk.isCacheDrawn) desk.ctxReadAt = -Infinity
    desk.isCacheDrawn = isCacheHere
  }
  const warm = isCacheHere ? await read($, cache) : null
  // the ⚙ opens the settings window where a click reaches it: the desktop, the terminal in fullscreen
  const hasGear = e.surface === 'desktop' || e.viewport?.isFullscreen === true
  return (
    <Box flexDirection="row" alignItems="center" gap={1}>
      {root ? (
        <Text key="sudo" color={root.color} dimColor={root.color === undefined}>
          {root.text}
        </Text>
      ) : null}
      {ctx !== '' ? <Button key="context-figure" plain dimColor={ctxFigure(reading ?? {}).level === 'normal'} label={ctx} onPress={() => openContextPane($)} /> : null}
      {warm ? (
        <Text key="cache" color={warm.color} dimColor={warm.color === undefined}>
          {warm.text}
        </Text>
      ) : null}
      {live.isSpeedShown && profile.speed ? <Text dimColor={!s.isLive}>{speedLabel(s)}</Text> : null}
      {hasGear ? <Button key="settings" plain dimColor label={e.surface !== 'desktop' ? '⚙' : GEAR_TEXT} onPress={open} /> : null}
      {below}
    </Box>
  )
}

// the desktop's own part of the second timer: the context figure and the prompt cache
export async function desktopSecond($: EngineInterface) {
  // only a desktop draws it
  const at = await $.clock.now()
  if ((isCtxSeen() || desk.isCacheDrawn) && (live.isTurnLive || desk.isCtxPaneOpen || (desk.isLimitDue && isCtxSeen()) || at - desk.ctxReadAt >= CONTEXT_REST_MS)) {
    desk.ctxReadAt = at
    await refreshContext($).catch(() => {})
  }
  if (desk.isCacheDrawn) await syncCache($, at).catch(() => {})
}

// the engine measured the session after a turn: its context reading is the latest (a plain read on the tick catches the long turns)
export async function measured($: EngineInterface, e: { promptCache?: SessionPromptCache; context: Parameters<typeof writeContext>[1] }) {
  desk.isLimitDue = true
  desk.cacheRead = e.promptCache
  if (desk.isCacheDrawn) await syncCache($, await $.clock.now()).catch(() => {})
  await writeContext($, e.context).catch(() => {})
}

// the context pane: the session's tokens and each live agent's
export async function drawContextPane($: EngineInterface, e: RenderInput<'Pane'>, shade: () => Promise<'light' | 'dark'>) {
  // the first draw reads the list itself (a draw writes nothing): the tick keeps the atom from then on
  let rows = await read($, ctxAgents)
  if (!desk.isCtxPaneOpen) {
    desk.isCtxPaneOpen = true
    const list = await Promise.resolve().then(() => $.agent.list()).catch(() => null)
    if (list) rows = ctxAgentRows(list)
  }
  return renderContextPane($, e, await read($, context), rows, await shade())
}

export function paneClosed(id: string) {
  if (id === CONTEXT_PANE) desk.isCtxPaneOpen = false
}
