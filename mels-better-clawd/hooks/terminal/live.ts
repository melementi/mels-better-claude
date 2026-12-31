import type { Plan } from '../../types'

// The terminal's values that several files change (shared/live.ts holds those of both apps).

// W is the track's width in cells, S the agent rows': they run the band's whole width, since a row has words to say
// hasRows: the terminal's display profile shows agent rows; without them none is mounted, so none may be sent a frame
// hasSections: the band is wide enough for the line of the step at work
export type Band = { requestId: string; W: number; S: number; list: readonly Plan[]; hasRows: boolean; hasSections: boolean }

export const term = {
  band: null as Band | null,
  // when the engine last refused frames of this band for good; the frames rest a second before they try again
  refusedAt: null as number | null,
  // refused frames in a row: one sent between a redraw and its commit is refused once and the next goes through
  refusedInRow: 0,
}
