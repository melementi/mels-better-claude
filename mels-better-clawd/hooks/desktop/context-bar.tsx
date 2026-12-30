import { atom, update, read } from 'claude-code'
import type { EngineInterface, RenderInput, Next, SessionPromptCache } from 'claude-code'
import { NAME } from '../name'
import { renderContextPane } from './context-pane'
import { readTuning } from '../shared/tuned'
import { ctxAgentRows, ctxBreakdown, ctxChip, ctxFigure } from './context'
import type { CtxReading, CtxAgentRow } from './context'
import { sudoFigure, readSudo } from '../shared/sudo'
import { cacheFigure } from '../shared/cache-figure'
import { live } from '../shared/live'
import { GEAR_TEXT } from './controls'
import { profileOf } from '../shared/view'
import { desk } from './live'
import type { Prefs, CacheFigure, CtxBreakdown, SudoState } from '../../types'

// The footer's row on the desktop, and what it reads for it: the context figure and the prompt cache.

// the settings window's choices as the session holds them (null until the session starts)
const prefs = atom({ plugin: 'mels-better-clawd', key: 'prefs' } as const, null as Prefs | null)
// the session's context as the engine last read it (hooks/desktop/context.ts draws it); null before a first read
const context = atom({ plugin: 'mels-better-clawd', key: 'context' } as const, null as CtxReading | null)
const cache = atom({ plugin: 'mels-better-clawd', key: 'cache' } as const, null as CacheFigure | null)
// the live agents' context rows as last read (the Context pane draws them); written only when one moved
const ctxAgents = atom({ plugin: 'mels-better-clawd', key: 'ctxAgents' } as const, [] as CtxAgentRow[])

// what /context tells, while the pane is open, and the lists of it that are open
const breakdown = atom({ plugin: 'mels-better-clawd', key: 'ctxBreakdown' } as const, null as CtxBreakdown | null)
const openLists = atom({ plugin: 'mels-better-clawd', key: 'ctxOpen' } as const, [] as string[])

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

// counts that come back once the pane is closed, or was asked to count again, are dropped
let counting = 0
// the local estimate shows at once; the exact counts, the token-count requests /context makes, take its place. No model
// answers any of it. Read when the pane opens and when asked to: a turn's own changes show in the session's line
async function countContext($: EngineInterface) {
  const mine = ++counting
  for (const detail of ['summary', 'full'] as const) {
    const u = await Promise.resolve()
      .then(() => $.session.usage({ breakdown: detail }))
      .catch(() => null)
    if (mine !== counting) return
    const b = u?.context?.breakdown
    if (b?.categories) await update($, breakdown, () => ctxBreakdown(b, detail === 'full'))
    else if (detail === 'full') await update($, breakdown, held => (held ? { ...held, state: 'failed' as const } : held))
  }
}

// at the session's start and end: a count still out belongs to the session, or the load of the mod, before
export async function settleCount($: EngineInterface) {
  counting++
  if ((await read($, breakdown))?.state === 'counting') await update($, breakdown, held => (held ? { ...held, state: 'failed' as const } : held))
}

async function openContextPane($: EngineInterface) {
  desk.isCtxPaneOpen = true
  desk.isLimitDue = true
  const opened = await $.ui.open({ id: CONTEXT_PANE, title: 'Context', focus: true, closeOnEscape: true })
  // not waited for: the pane is there already
  void countContext($).catch(() => {})
  return opened
}

// sudo on the desktop. The app cuts the footer's row at 24 digits' width whatever the window's, which the cache, the
// context and the ⚙ fill, so there sudo stands in the mod's status line: just left of them, with room of its own. It has
// no colours, so a grant that never ends by itself wears a sign. The app writes the mod's name before the text, so it is
// kept short: minutes alone, the last one until the end, and nothing at all while sudo is off
export function sudoShort(s: SudoState | null): string | undefined {
  if (s === null || s.kind === 'off') return undefined
  if (s.kind === 'standing') return `⚠\uFE0E ${sudoFigure(s)?.text}`
  const part = (unit: string) => Number(new RegExp(`(\\d+)${unit}`).exec(s.left)?.[1] ?? 0)
  return `sudo ${Math.max(1, part('h') * 60 + part('m'))}m`
}
// null: nothing said yet, so the first text goes out whatever it is and takes the place of one left by a reload
// a session begins with no status line, so the text belongs to the session it was said in
let sudoSaid: { text: string | undefined; session: string } | null = null
async function saySudo($: EngineInterface) {
  const text = (await profileOf($, 'app')).sudo ? sudoShort(await readSudo($)) : undefined
  const session = await $.session.id().catch(() => '')
  if (sudoSaid !== null && text === sudoSaid.text && session === sudoSaid.session) return
  sudoSaid = { text, session }
  $.ui.status(text)
}

// the footer's row on the desktop and mobile: the prompt cache, the context chip and the ⚙; on mobile sudo too
export async function drawDesktopFooter($: EngineInterface, e: RenderInput<'SessionMode'>, next: Next<'ui.render', RenderInput<'SessionMode'>>, open: () => Promise<unknown>) {
  await read($, prefs)
  const profile = await profileOf($, 'app')
  if (e.surface === 'desktop') desk.isFooterDrawn = true
  const root = profile.sudo && e.surface !== 'desktop' ? sudoFigure(await readSudo($)) : null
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
      {/* the desktop puts the row's Buttons before its text, so the cache figure is one too, or it would stand last */}
      {warm ? (
        <Button key="cache" plain label={warm.text} {...(warm.color ? {} : { dimColor: true })} onPress={() => openContextPane($)}>
          <Text color={warm.color} dimColor={warm.color === undefined}>{warm.text}</Text>
        </Button>
      ) : null}
      {ctx !== '' ? <Button key="context-figure" plain dimColor={ctxFigure(reading ?? {}).level === 'normal'} label={ctx} onPress={() => openContextPane($)} /> : null}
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
  if (desk.isFooterDrawn) await saySudo($).catch(() => {})
}

// the engine measured the session after a turn: its context reading is the latest (a plain read on the tick catches the long turns)
export async function measured($: EngineInterface, e: { promptCache?: SessionPromptCache; context: Parameters<typeof writeContext>[1] }) {
  desk.isLimitDue = true
  desk.cacheRead = e.promptCache
  if (desk.isCacheDrawn) await syncCache($, await $.clock.now()).catch(() => {})
  await writeContext($, e.context).catch(() => {})
}

// the context pane: the session's tokens, what /context tells of them, and each live agent's
export async function drawContextPane($: EngineInterface, e: RenderInput<'Pane'>, shade: () => Promise<'light' | 'dark'>) {
  // the first draw reads the list itself (a draw writes nothing): the tick keeps the atom from then on
  let rows = await read($, ctxAgents)
  if (!desk.isCtxPaneOpen) {
    desk.isCtxPaneOpen = true
    const list = await Promise.resolve().then(() => $.agent.list()).catch(() => null)
    if (list) rows = ctxAgentRows(list)
  }
  return renderContextPane($, e, {
    reading: await read($, context),
    rows,
    breakdown: await read($, breakdown),
    open: await read($, openLists),
    shade: await shade(),
    refresh: () => countContext($),
    toggle: key => update($, openLists, held => (held.includes(key) ? held.filter(k => k !== key) : [...held, key])),
  })
}

// called once the pane is gone: the write would have it drawn again, and a draw takes it for open
export async function paneClosed($: EngineInterface, id: string) {
  if (id !== CONTEXT_PANE) return
  desk.isCtxPaneOpen = false
  counting++
  if ((await read($, breakdown)) !== null) await update($, breakdown, () => null)
}
