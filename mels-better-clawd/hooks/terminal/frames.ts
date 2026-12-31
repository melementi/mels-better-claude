import type { EngineInterface } from 'claude-code'
import { shownAgents, stripBudget, NO_NUMBERS } from '../shared/agent-view'
import { hasSection } from '../shared/shown'
import { trackCells, sectionCells, stripCells, isAnimated, isFast } from './cells'
import { live as session } from '../shared/live'
import { term } from './live'
import type { Band } from './live'
import type { Plan } from '../../types'

// The clock that sends the moving rows of a terminal band their next cells.

const FAST_MS = 33
const SLOW_MS = 500
let framesMs = 0
let isFrameBusy = false
let frames: { cancel: () => void } | null = null
const REFUSED_MAX = 6

// the 30 fps clock runs only while a terminal band has something moving; the second timer starts and stops it
export function syncFrames($: EngineInterface, now: number) {
  const isRested = term.refusedAt === null || now - term.refusedAt >= 1000
  const isWanted = term.band !== null && isRested && term.band.list.some(p => isAnimated(p, now))
  // over SSH every frame goes down the line: two a second carry the twinkle
  const ms = !session.isRemote && isWanted && term.band !== null && term.band.list.some(p => isFast(p, now)) ? FAST_MS : SLOW_MS
  if (frames && (!isWanted || framesMs !== ms)) {
    frames.cancel()
    frames = null
  }
  if (isWanted && !frames) {
    framesMs = ms
    frames = $.clock.every(ms, () => void animate($))
  }
}

// what each key of the band was last sent: a frame sends only cells that changed, so a bar with nothing moving in
// its cells (a fill still empty, or all under the pill) is not blitted the same 30 times a second. A refusal forgets
// it all, so the band is painted whole again once it takes frames
let sent: { band: Band; cells: Map<string, string> } | null = null

// the size goes along, so a band redrawn at another width answers with a deny naming both sizes
export function blitPlans($: EngineInterface, b: Band, list: readonly Plan[], now: number, isChangeOnly = false) {
  if (sent?.band !== b) sent = { band: b, cells: new Map() }
  const last = sent.cells
  const blit = (key: string, cells: string, rows: number, columns: number) => {
    if (isChangeOnly && last.get(key) === cells) return []
    last.set(key, cells)
    return [$.ui.blit({ requestId: b.requestId, key, cells, columns, rows }).catch(() => undefined)]
  }
  return Promise.all(
    list.flatMap(p => {
      const v = b.hasRows ? shownAgents(p, now, stripBudget(b.list.length)) : null
      const strips = v ? stripCells(v, NO_NUMBERS, b.S, now) : []
      const section = b.hasSections && hasSection(p) ? blit(`section-${p.id}`, sectionCells(p, b.S, now), 1, b.S) : []
      return [...blit(`track-${p.id}`, trackCells(p, b.W, now), 1, b.W), ...section, ...strips.flatMap(r => blit(`strip-${p.id}-${r.key}`, r.cells, 1, b.S))]
    }),
  )
}

// blits the engine keeps refusing (the band hidden or unmounted, redrawn at another size, or its tree refused) stop
// the frames: the 1 s timer tries one frame again a second later, and a redraw lays the band out anew at once. A
// band shown again without a redraw (folded and unfolded) so comes back within a second instead of staying still
function stopFrames(b: Band, now: number) {
  if (term.band !== b) return
  term.refusedAt = now
  term.refusedInRow = 0
  frames?.cancel()
  frames = null
}

async function animate($: EngineInterface) {
  const b = term.band
  if (!b || isFrameBusy) return
  isFrameBusy = true
  try {
    const now = await $.clock.now()
    // a redraw while the clock was read laid the band out anew: this frame belongs to the old one
    if (term.band !== b) return
    const live = b.list.filter(p => isAnimated(p, now))
    if (live.length === 0) return
    const answers = await blitPlans($, b, live, now, true)
    if (!answers.some(a => a?.deny)) {
      term.refusedInRow = 0
      term.refusedAt = null
    } else {
      sent = null
      if (++term.refusedInRow >= REFUSED_MAX) stopFrames(b, now)
    }
  } finally {
    isFrameBusy = false
  }
}
