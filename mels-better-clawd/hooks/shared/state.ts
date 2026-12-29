// how many bars the band holds, the figure space, and whether anything may move. The $.state atoms are not here: the
// engine reads an atom only where the file that declares it uses it, so each file declares its own
import type { Suggestion } from './next-steps'
import { tuned } from './tuned'
import { live } from './live'

// the next-steps card on show (the suggestions of the turn that just ended), as its atom holds it
export type NextStepsCard = { items: Suggestion[]; turnId?: string; open?: string; isBusy?: boolean }
export const MAX_BARS = 3
// a space as wide as a digit, so '  0%' and '100%' take the same room
export const FIGURE_SPACE = String.fromCharCode(0x2007)
// Performance mode, in the settings window: no animation anywhere in the mod (desktop/view-hooks.tsx stills the backdrop). The bars and agent rows drawn plain and still. A solid fill and plain rows
// with no dots, no glide, pulse or morph; every word, mark, tip, button and clock stays. It wins over the twinkle
// option and the backdrop's motion, which keep their own choice for when it is off again
export const isPlain = () => tuned().flags.plain
// nothing moves: Performance mode, or Claude Code's Reduce motion, which leaves the drawing as it is but still
export const isStill = () => isPlain() || live.isMotionReduced
export const twinkles = () => live.isTwinkling && !isStill()

// the session's context as the engine last read it: `window` is the model's whole context, `limit` the auto-compact
// window the session is measured against (never larger)
export type CtxReading = { tokens?: number; window?: number; percent?: number; limit?: number }
