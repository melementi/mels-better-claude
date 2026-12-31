import { expect, test } from 'claude-code/testing'

import { fitTiles, labelOf, roomIn, sizeOf, tagsIn } from '../../hooks/terminal/pasted-text'

// The previews of pasted images: which tags the draft holds, what an image says of its size, and what fits.

const CELL = { width: 10, height: 20 }
const image = (n: number, width = 1280, height = 720) => ({ n, path: `/p/${n}.png`, size: { width, height }, bytes: 60 })
const base64 = (bytes: number[]) => (Uint8Array.from(bytes) as unknown as { toBase64: () => string }).toBase64()

test('the tags of a draft, each once and in its order', () => {
  expect(tagsIn('see [Image #2] and [Image #1], then [Image #2] again')).toEqual([2, 1])
  expect(tagsIn('[Image #0] [Image 3] [image #4] [Pasted text #5 +3 lines]')).toEqual([])
})

test('the words of an image: its number, and its size where that is known', () => {
  expect(labelOf(image(1))).toBe('#1 · 1280×720')
  expect(labelOf({ n: 2, size: null })).toBe('#2')
})

test('a JPEG says its size in its first frame header, past what stands before that', () => {
  const app = [0xff, 0xe0, 0, 4, 1, 2]
  const frame = [0xff, 0xc2, 0, 17, 8, 0x02, 0xd0, 0x05, 0x00, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  expect(sizeOf(base64([0xff, 0xd8, ...app, ...frame]))).toEqual({ width: 1280, height: 720 })
  expect(sizeOf(base64([0xff, 0xd8, ...app]))).toBe(null)
  expect(sizeOf(base64([1, 2, 3, 4]))).toBe(null)
  // a length of nothing goes no further
  expect(sizeOf(base64([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(null)
})

test('pictures stand side by side, and what does not fit is counted', () => {
  const two = fitTiles([image(1), image(2, 300, 900)], CELL, 100, 20)
  expect(two?.rows).toBe(6)
  expect(two?.hidden).toBe(0)
  const many = fitTiles(Array.from({ length: 9 }, (_, i) => image(i + 1)), CELL, 80, 20)
  expect(many?.columns.length).toBe(3)
  expect(many?.hidden).toBe(6)
  const width = many!.columns.reduce((n, c) => n + c, 0) + 3 * 2 + '+6'.length
  expect(width <= 80).toBe(true)
})

test('a low band makes them smaller, and too low a one has words alone', () => {
  expect(fitTiles([image(1)], CELL, 100, 4)?.rows).toBe(4)
  expect(fitTiles([image(1)], CELL, 100, 2)).toBe(null)
  // one whose file is not there yet takes its number's cells alone
  expect(fitTiles([{ n: 1, path: null, size: null, bytes: 0 }], CELL, 100, 20)?.columns).toEqual([2])
  expect(fitTiles([image(1)], CELL, 8, 20)?.columns).toEqual([8])
  expect(roomIn({ rows: 6, columns: [24], hidden: 0 }, 0, image(1))).toEqual({ rows: 6, columns: 21 })
})
