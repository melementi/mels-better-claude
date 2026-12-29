import type { TurnStepChunk } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { average, finish, isWaiting, newMeter, see, sofar } from '../../hooks/shared/speed-meter'

// the meter by itself, on a clock of the test's own: only the mod with the figure runs it (live.hasSpeed)
const text = (n: number) => ({ kind: 'text', index: 0, text: 'x'.repeat(n) }) as TurnStepChunk
const mark = { kind: 'engine', ref: 1 } as unknown as TurnStepChunk
// pieces as [chunk, ms after the one before]; the response stops with its last piece
function reply(model: string, tokens: number, pieces: [TurnStepChunk, number][], toolMs = 0) {
  const m = newMeter()
  let t = 0
  for (const [c, ms] of pieces) see(m, c, (t += ms))
  finish(m, model, tokens, t - toolMs, toolMs > 0)
}
const writing = (n: number, size = 36): [TurnStepChunk, number][] => Array.from({ length: n }, (_, i) => [text(size), i ? 50 : 0])

test('all the tokens over all the time, not a mean of speeds; another model starts over', () => {

  reply('two', 200, [[text(4), 0], [text(40), 1000]])
  reply('two', 200, [[text(4), 0], [text(40), 2000]])
  expect(Math.round(average('two') ?? 0)).toBe(133)
  reply('three', 50, [[text(4), 0], [text(40), 1000]])
  expect(Math.round(average('three') ?? 0)).toBe(50)
  expect(average('nobody')).toBe(null)
})

test('a retried request is timed from the retry; a wait on a tool the API ran is taken off once', () => {
  reply('retry', 210, [[mark, 0], [mark, 1500], ...writing(21)])
  expect(Math.round(average('retry') ?? 0)).toBe(210)
  reply('tool', 480, [[mark, 0], [mark, 1200], ...writing(49)], 1200)
  expect(Math.round(average('tool') ?? 0)).toBe(200)
})

test('thinking counts from the response\'s start, and a second without a piece is a wait', () => {
  const think = { kind: 'thinking', index: 0, text: '' } as unknown as TurnStepChunk
  reply('think', 120, [[think, 0], [think, 600], [text(8), 600]])
  expect(Math.round(average('think') ?? 0)).toBe(100)
  const m = newMeter()
  see(m, text(10), 0)
  see(m, text(10), 500)
  expect([isWaiting(m, 1400), isWaiting(m, 1500)]).toEqual([false, true])
  expect(sofar(m, 1000).ms).toBe(1000)
})
