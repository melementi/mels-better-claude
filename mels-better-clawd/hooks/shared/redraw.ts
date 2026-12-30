// the draws that nothing else would bring: a glide or a morph drawn once more as it ends, and whether a drawing shows
import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

const tick = atom({ plugin: 'mels-better-clawd', key: 'tick' } as const, 0)

// a bar that glided is drawn once more as the glide ends, standing: with nothing else to redraw it (a finished bar, the
// turn over) the desktop would keep the gliding picture, and play it again from the old place whenever it rebuilds it.
// One timer at a time, when the first glide or morph still under way is over; a draw then queues the next. One due
// sooner than the timer waiting takes its place, else a later end queued first would hold the earlier picture on
let settleDue = 0
let settling: { cancel: () => void } | null = null

export function settleBy($: EngineInterface, at: number, now: number) {
  if (at <= now || (settleDue > now && settleDue <= at)) return
  settleDue = at
  // the timer it takes the place of would only draw the band once more for nothing
  settling?.cancel()
  settling = $.clock.after(at - now, () => {
    settleDue = 0
    settling = null
    void update($, tick, n => n + 1).catch(() => {})
  })
}

// whether a drawing below the bars shows anything: an empty Box or blank text would only add the gap under them. A Box
// that draws by itself (a border, a background, a height it keeps) shows without children, as another mod's divider
// does, and stays under the bars (issue #15)
type Drawn = { type?: string; props?: Record<string, unknown>; children?: unknown[] } | string | null | undefined

// in the app the engine's own part of the band (type 'engine') is an empty place, there even when no mod draws below:
// counted as content it left the band 10 px taller at the bottom than at the top
export const hasContent = (n: unknown, isApp = false): boolean => {
  if (n === null || n === undefined || n === false) return false
  if (typeof n === 'string') return n.trim() !== ''
  if (Array.isArray(n)) return n.some(x => hasContent(x, isApp))
  const el = n as Exclude<Drawn, string | null | undefined>
  if (isApp && el.type === 'engine') return false
  const props = el.props ?? {}
  if (el.type === 'Box' && (props.borderStyle || props.backgroundColor || Number(props.height) > 0 || Number(props.minHeight) > 0)) return true
  if (el.type === 'Box' || el.type === 'Text' || el.type === undefined) return (el.children ?? []).some(x => hasContent(x, isApp))
  return true
}
