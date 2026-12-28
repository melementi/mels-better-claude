// the tokens per second of the answer being written
import type { TurnStepChunk } from 'claude-code'
import type { Speed } from '../../types'
import { FIGURE_SPACE } from './state'

// tokens per second, the clean figure: the speed of one stream, the main conversation's. Agents stream on models of
// their own at the same time, and adding them up would count parallel work as speed.
// The figure is an average over time, not of speeds: all the tokens of the last minute of writing over that minute,
// so a long response weighs as long as it took and a burst of a short one cannot swing it. Each finished response adds
// its exact share: the API's output_tokens, and the time from its first piece of any kind to its stop (the wait before
// it starts is left out; thinking arrives as empty pieces but is written, so it is in), less the time a tool the API
// ran itself inside it (the advisor) kept it waiting. The response being written adds
// what its visible text and tool arguments come to so far, in tokens at the ratio finished responses showed, over the
// time they took; while it thinks out of sight it adds nothing until it stops. Another model starts the average over
const HISTORY_MS = 60_000
export const SHOW_EVERY_MS = 1000
// each change of the figure draws the desktop's band anew (40 to 200 KB of pictures), and it is a minute's average
export const WRITE_EVERY_MS = 2000
// a second with no visible piece while the response streams is a wait, on a tool the API runs itself (the advisor) or
// the network, not writing: its stretch ends at the last piece, and the figure dims until the response writes again
const WAIT_MS = 1000
type Timed = { tokens: number; ms: number }
type Meter = {
  first: number | null
  // since when the response has written visible pieces only: null while it thinks, or before it wrote any
  visibleFrom: number | null
  // the visible time and characters of its visible stretches before the current one
  visibleMs: number
  visibleChars: number
  // the characters of the current stretch after its first piece, which was written before the stretch's clock started
  stretchChars: number
  lastVisible: number
  chars: number
  hasThought: boolean
  shownAt: number
  shown: string
  // the latest piece of any kind, and where the response's clock starts over: a retry marker (a 529 or 429 retried
  // inside the step) comes before the backoff and the new request's wait, which are no writing
  last: number
  restart: number | null
}
// the footer's figure as last written, whichever response wrote it: each write redraws the footer, and the desktop
// builds the band anew with it, so the next response does not write the same figure again, and the live figure is
// written at most once a second across responses. A response's final figure goes at once
export const lastSpeed = { label: '', at: -Infinity }
// the latest minute of finished responses on one model
let history: Timed[] = []
let historyModel = ''
function remember(model: string, done: Timed) {
  if (model !== historyModel) {
    history = []
    historyModel = model
  }
  history.push(done)
  let total = history.reduce((sum, h) => sum + h.ms, 0)
  while (history.length > 1 && total - (history[0]?.ms ?? 0) >= HISTORY_MS) total -= history.shift()?.ms ?? 0
}
// all the tokens over all the time, the response in progress included; none before a second of it
export function average(model: string, now: Timed = { tokens: 0, ms: 0 }): number | null {
  const past = model === historyModel ? history : []
  const ms = past.reduce((sum, h) => sum + h.ms, now.ms)
  const tokens = past.reduce((sum, h) => sum + h.tokens, now.tokens)
  return ms >= 1000 ? tokens / (ms / 1000) : null
}
// what a visible character of the session's finished responses was worth, the latest few: each one the factor that
// made the live estimate read that response's exact rate. Taken by time, not as tokens over characters: a response
// that calls a tool pays ~120 tokens no character shows, which on a short one would count every character high. The
// lower median, as a long response is worth less per character than the short ones around it
const ratios: number[] = []
const tokensPerChar = () => {
  if (ratios.length === 0) return 1 / 3.6
  const sorted = [...ratios].sort((a, b) => a - b)
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 1 / 3.6
}
// what a visible piece adds to the response's output: its text, a tool call's arguments, the tool's name
const pieceSize = (c: TurnStepChunk) => (c.kind === 'text' ? c.text.length : c.kind === 'input' ? c.json.length : c.kind === 'tool' ? c.name.length : 0)
export const newMeter = (): Meter => ({
  first: null,
  visibleFrom: null,
  visibleMs: 0,
  visibleChars: 0,
  stretchChars: 0,
  lastVisible: 0,
  chars: 0,
  hasThought: false,
  shownAt: 0,
  shown: '',
  last: 0,
  restart: null,
})
// a visible stretch ends at its last piece: its time and characters join those before it
export function endStretch(m: Meter) {
  if (m.visibleFrom === null) return
  m.visibleMs += m.lastVisible - m.visibleFrom
  m.visibleChars += m.stretchChars
  m.visibleFrom = null
  m.stretchChars = 0
}
export const isWaiting = (m: Meter, t: number) => m.visibleFrom !== null && t - m.lastVisible >= WAIT_MS
// a piece arrives: the first of any kind starts the response's clock; thinking, or a wait before it, closes a visible
// stretch
export function see(m: Meter, c: TurnStepChunk, t: number) {
  if (m.first === null) m.first = t
  // an engine piece a second or more after the last one, before anything was written or thought: a retried request
  else if (c.kind === 'engine' && m.chars === 0 && !m.hasThought && t - m.last >= WAIT_MS) m.restart = t
  m.last = t
  if (isWaiting(m, t)) endStretch(m)
  if (c.kind === 'thinking') {
    m.hasThought = true
    endStretch(m)
    return
  }
  const n = pieceSize(c)
  if (n === 0) return
  m.chars += n
  m.lastVisible = t
  if (m.visibleFrom === null) m.visibleFrom = t
  else m.stretchChars += n
}
// the response so far, as far as it can be measured: its visible stretches, in estimated tokens over their time
export const sofar = (m: Meter, t: number): Timed => ({
  tokens: (m.visibleChars + m.stretchChars) * tokensPerChar(),
  ms: m.visibleMs + (m.visibleFrom === null ? 0 : t - m.visibleFrom),
})
// the response is whole: its exact share of the average, and what its visible characters were worth for the live
// estimate. One of under a second is too short to time cleanly and is left out. A clock started over by a retry is not
// taken when the API ran tools itself: their wait is taken off already, and a first one shows as such a gap too
export function finish(m: Meter, model: string, outputTokens: number, t: number, hasServerTools = false) {
  if (m.first === null) return
  const ms = t - (m.restart !== null && !hasServerTools ? m.restart : m.first)
  endStretch(m)
  const perChar = m.visibleMs >= 1000 && m.visibleChars >= 200 && ms >= 1000 ? outputTokens / ms / (m.visibleChars / m.visibleMs) : 0
  if (perChar >= 0.1 && perChar <= 1) {
    ratios.push(perChar)
    if (ratios.length > 12) ratios.shift()
  }
  if (ms >= 1000 && outputTokens >= 20) remember(model, { tokens: outputTokens, ms })
}
// the footer's settings control on the desktop: ⚙ asked for in its text form (U+FE0E), one colour with the chip the
// desktop draws a footer Button as, where a font might pick a coloured emoji. The footer draws no pictures, only text
// and Buttons, so an icon there is a character
export const GEAR_TEXT = '⚙\uFE0E'
export const speedLabel = (s: Speed) => `⚡ ${(s.rate === null ? '–' : s.rate < 10 ? s.rate.toFixed(1) : String(Math.round(s.rate))).padStart(3, FIGURE_SPACE)} tok/s`
