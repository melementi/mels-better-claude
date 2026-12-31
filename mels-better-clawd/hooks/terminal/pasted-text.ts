import { bytesOf, cellsOf, pngSize } from './drawing-text'
import type { Room, Size } from './drawing-text'

// The pure parts of the previews of pasted images (pasted.tsx): the tags of the draft, an image's size, what fits.

// a pasted image as the draft names it; `path` is null until its file is found
export type Pasted = { n: number; path: string | null; size: Size | null; bytes: number }

const TALL = 6
const WIDE = 28
// a picture is made for this room and drawn in no larger one, so a lower band makes nothing anew
export const MADE: Room = { columns: WIDE, rows: TALL }
// under this many rows a picture says nothing: its words stand
const LOW = 3
export const GAP = 2

export function tagsIn(text: string): number[] {
  const found = [...text.matchAll(/\[Image #(\d{1,6})\]/g)].map(m => Number(m[1])).filter(n => n > 0)
  return [...new Set(found)]
}

export const labelOf = ({ n, size }: Pick<Pasted, 'n' | 'size'>) => (size ? `#${n} · ${size.width}×${size.height}` : `#${n}`)

// the size a JPEG says of itself, in its first frame header
function jpegSize(b: Uint8Array): Size | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  const two = (i: number) => (b[i]! << 8) | b[i + 1]!
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + two(i + 2)) {
    const mark = b[i + 1]!
    if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return { width: two(i + 7), height: two(i + 5) }
  }
  return null
}

export function sizeOf(base64: string): Size | null {
  const png = pngSize(base64)
  if (png || !bytesOf(base64)) return png
  try {
    return jpegSize((Uint8Array as unknown as { fromBase64: (s: string) => Uint8Array }).fromBase64(base64))
  } catch {
    return null
  }
}

export type Fit = { rows: number; columns: number[]; hidden: number } | null

// The tiles that stand side by side, each its number and its picture, in `free` rows; null where pictures would be too
// low, or not one fits
export function fitTiles(list: readonly Pasted[], cell: Size, columns: number, free: number): Fit {
  const rows = Math.min(TALL, free)
  if (rows < LOW) return null
  const wide = list.map(p => {
    const label = `#${p.n} `.length
    if (!p.path) return label - 1
    // one of unknown size takes the most, and what it leaves stays empty
    return label + (p.size ? cellsOf(p.size, cell, { columns: Math.min(WIDE, Math.max(1, columns - label)), rows }).columns : WIDE)
  })
  const taken: number[] = []
  let used = 0
  for (const [i, w] of wide.entries()) {
    const more = i < wide.length - 1 ? GAP + `+${wide.length - i - 1}`.length : 0
    if (used + (i ? GAP : 0) + w + more > columns) break
    used += (i ? GAP : 0) + w
    taken.push(w)
  }
  return taken.length ? { rows, columns: taken, hidden: list.length - taken.length } : null
}

// the room of tile `i`'s picture
export const roomIn = (fit: NonNullable<Fit>, i: number, p: Pasted): Room => ({ rows: fit.rows, columns: Math.max(1, fit.columns[i]! - `#${p.n} `.length) })
