import type { BackdropName } from '../../types'

// The backdrops' names and how a stored one is read, apart from the pictures (desktop/backdrops.ts, which must hold one
// for each name): the display profiles (view.ts) need no drawing to read a choice.

export const PICTURE_NAMES = [
  'cozy', 'halftone-dusk', 'plotter-tide-night', 'dither-dunes-night', 'paper-garden-kraft', 'night-reef', 'snow-pines', 'braille-stars',
  'teletext-clouds', 'vector-range', 'departure-board', 'blueprint', 'deep-water', 'aurora', 'ember', 'duck-pond-night', 'falling-sand-night',
  'field-lines-night', 'garden-beetles-night', 'koi-pond-night', 'ripple-tank-night', 'sea-sparkle-night', 'semicolony-night', 'star-chart-night',
  'honu-lagoon', 'koi-mosaic', 'halftone-dawn', 'plotter-tide', 'dither-dunes', 'paper-garden', 'duck-pond', 'falling-sand', 'field-lines',
  'garden-beetles', 'koi-pond', 'ripple-tank', 'sea-sparkle', 'semicolony', 'star-chart',
] as const
export type PictureName = (typeof PICTURE_NAMES)[number]
export const DEFAULT_BACKDROP: BackdropName = 'off'

// the names of 2.4 and 2.5, which a store may hold
const OLD: Record<string, BackdropName> = { dunes: 'dither-dunes-night', 'night-dunes': 'dither-dunes-night', pines: 'snow-pines', range: 'vector-range', halftone: 'halftone-dusk', reef: 'night-reef', day: 'dither-dunes' }

export function asBackdrop(value: unknown): BackdropName {
  if (typeof value !== 'string') return DEFAULT_BACKDROP
  const name = Object.hasOwn(OLD, value) ? (OLD[value] ?? DEFAULT_BACKDROP) : value
  return name === 'off' || (PICTURE_NAMES as readonly string[]).includes(name) ? name : DEFAULT_BACKDROP
}
