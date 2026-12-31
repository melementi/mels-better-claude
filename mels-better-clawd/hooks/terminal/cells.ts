import { cellText, fit, cellsOf, columnsOf } from '../shared/columns'
import { planColor, hex, mix, rowColor, rowFamily, hash, inkOn, wordOn, dimOn, scheme, LOOK_GLYPH } from '../shared/colour'
import { atHead, hasRunningAgents } from '../shared/plan-model'
import { shownProgress, pillText, share, sectionCount, sectionText, shownShare, laneFace, plural, hiddenText } from '../shared/shown'
import { teamOf } from '../shared/agent-view'
import type { Lane, AgentView } from '../shared/agent-view'
import { isTimed, shortLeft } from '../shared/progress'
import type { Share } from '../shared/progress'
import { live } from '../shared/live'
import { isPlain, isStill, twinkles } from '../shared/state'
import { SEP, teamText, lookOf, rowTail } from '../shared/rows'
import { MODEL_WORD, modelName, familyOf } from '../shared/models'
import type { ModelFamily } from '../shared/models'
import { term } from './live'
import type { Plan } from '../../types'

// What the terminal's Raster rows hold: the track, the line of the step at work and the agent rows, as cells.

const DEFAULT = 0x01000000
const termBg = () => live.omarchy?.background ?? (live.isLight ? [255, 255, 255] : [24, 24, 27])
const termFg = () => live.omarchy?.foreground ?? (live.isLight ? [34, 34, 38] : [240, 238, 252])
const pack = (c: number[]) => ((c[0] ?? 0) << 16) | ((c[1] ?? 0) << 8) | (c[2] ?? 0)

type Cell = [number, number, number]

class Grid {
  cells: Cell[]
  constructor(
    readonly columns: number,
    readonly rows: number,
  ) {
    this.cells = Array.from({ length: columns * rows }, () => [32, DEFAULT, DEFAULT] as Cell)
  }
  set(x: number, y: number, ch: string | number, fg: number, bg: number) {
    if (x < 0 || x >= this.columns || y < 0 || y >= this.rows) return
    this.cells[y * this.columns + x] = [typeof ch === 'number' ? ch : (ch.codePointAt(0) ?? 32), fg, bg]
  }
  bg(x: number, y: number) {
    return this.cells[y * this.columns + x]?.[2] ?? DEFAULT
  }
  text(x: number, y: number, s: string, fg: number, bg?: number) {
    let i = 0
    for (const ch of cellText(s)) {
      this.set(x + i, y, ch, fg, bg ?? this.bg(x + i, y))
      i++
    }
    return i
  }
  encode() {
    const words = new Uint32Array(this.cells.length * 3)
    this.cells.forEach((c, i) => words.set(c, i * 3))
    return (new Uint8Array(words.buffer) as Uint8Array & { toBase64: () => string }).toBase64()
  }
}

const BRAILLE_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
]

function pill(g: Grid, y: number, from: number, to: number, bgAt: (x: number) => number[]) {
  for (let x = from; x < to; x++) g.set(x, y, ' ', DEFAULT, pack(bgAt(x)))
}

const LEVELS = 8
const q = (m: number) => Math.round(Math.max(0, Math.min(1, m)) * LEVELS) / LEVELS
const wave = (t: number, periodMs: number, offset = 0) => 0.5 + 0.5 * Math.sin(((t / periodMs) + offset) * Math.PI * 2)
const easeOut = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 4)

export const glide = new Map<string, { from: number; to: number; at: number; W: number }>()
export const GLIDE_MS = 450
// the twinkle moment of each bar's last moving frame, kept while it stands still
export const stillPhase = new Map<string, number>()

// a head glides to a new place only while frames can carry the glide; otherwise it is drawn there at once. Its place
// is in cells of one width: at another (a narrower window, a longer title beside it) it would glide in from the wrong
// place, so it is drawn at the new one at once
function headAt(id: string, target: number, t: number, W: number, canGlide: boolean): number {
  const g = glide.get(id)
  if (!g || g.W !== W || isStill() || (!canGlide && Math.abs(g.to - target) > 0.01)) {
    glide.set(id, { from: target, to: target, at: t, W })
    return target
  }
  const cur = g.from + (g.to - g.from) * easeOut((t - g.at) / GLIDE_MS)
  if (Math.abs(g.to - target) > 0.01) {
    glide.set(id, { from: cur, to: target, at: t, W })
    return cur
  }
  return cur
}

export function trackCells(p: Plan, W: number, t: number): string {
  const g = new Grid(W, 1)
  const w = atHead(p)
  const done = p.state === 'done'
  const { frac, marks: ends } = shownProgress(p, t)
  const target = frac * W
  // after the turn a change lands at once: a glide would keep frames going through the engine's end-of-turn redraw
  // nor over SSH, where two frames a second carry none
  const fx = headAt(p.id, target, t, W, !live.isRemote && (live.isTurnLive || hasRunningAgents(p)))
  // only a moving bar twinkles with the clock; one that stands still keeps the twinkle of its last frame, so a
  // redraw (the end of a turn is one) rewrites none of its cells, even right after it stopped moving
  const phase = isAnimated(p, t) ? t : (stillPhase.get(p.id) ?? 0)
  stillPhase.set(p.id, phase)
  const back = termBg()
  const acc = hex(planColor(p))
  const light = mix(acc, [255, 255, 255], 0.35)
  const grey = [120, 118, 128]
  const track = mix(back, [128, 128, 128], live.isLight ? 0.14 : 0.18)
  const fill = mix(track, acc, isPlain() ? 0.4 : done ? 0.3 : 0.17)
  const under = (x: number) => (x + 0.5 < fx ? fill : track)
  pill(g, 0, 0, W, under)

  const TWINKLE = done ? [3200, 3800, 4400, 3500] : [2200, 2800, 1900, 3300]
  const DELAY = [0, 700, 1300, 400]
  const dim = done ? 0.2 : 0.55
  for (let col = 0; !isPlain() && col < Math.min(W, Math.ceil(fx)); col++) {
    const u = Math.min(1, (col + 0.5) / Math.max(1, fx))
    const dense = done ? 0.8 : 0.22 + 0.78 * Math.pow(u, 1.5)
    let bits = 0
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        const sx = col * 2 + c
        if (sx / 2 >= fx || hash(sx, r, 1) > dense * 0.6) continue
        bits |= BRAILLE_BITS[r]?.[c] ?? 0
      }
    }
    if (bits === 0) continue
    const cls = Math.floor(hash(col, 0, 2) * 4)
    const period = TWINKLE[cls] ?? 2200
    const blink = 1 - dim * (twinkles() ? wave(phase + (DELAY[cls] ?? 0), period, 0.25) : 0.5)
    const bucket = done ? 1 : q(Math.min(1, Math.pow(u, 0.9) * 1.1))
    const tone = mix(grey, light, bucket)
    const opacity = (0.35 + 0.65 * dense) * blink
    g.set(col, 0, 0x2800 + bits, pack(mix(fill, tone, q(opacity))), pack(fill))
  }

  let k = 0
  p.stages.forEach(s => {
    if (k > 0) {
      const x = Math.round((ends[k - 1] ?? k / w.total) * W)
      if (x > 0 && x < W - 1) {
        const passed = x < fx - 0.5
        // a passed boundary is bright on a dark track and dark on a light one, where the fill is pale too
        const mark = passed ? (live.isLight ? mix(acc, [0, 0, 0], 0.3) : mix(light, [255, 255, 255], 0.5)) : mix(track, live.isLight ? [0, 0, 0] : [255, 255, 255], 0.45)
        g.set(x, 0, '│', pack(mark), pack(under(x)))
      }
    }
    k += s.steps.length
  })

  const color = acc
  const single = p.stages.length === 1
  const number = single ? Math.min(w.total, w.pos + 1) : w.stage + 1
  const icon = p.state === 'done' ? '✓' : p.state === 'error' ? '✕' : p.state === 'needs_input' ? '?' : ''
  let shown = pillText(p, t)
  if (W < 28) {
    const { left } = shownProgress(p, t)
    const time = p.state === 'running' && left !== null ? shortLeft(left) : ''
    // a time cut short would read as another one: the step's number stands in where it has no room
    shown = fit(icon || (time && cellsOf(time) <= W - 2 ? time : String(number)), W - 2)
  } else if (icon) shown = `${icon} ${shown}`
  const kw = cellsOf(shown) + 2
  const kx = Math.round(Math.max(0, Math.min(W - kw, fx - kw / 2)))
  const white = pack(inkOn(color))
  // a thin line where each step to come begins, unless the pill stands on it
  if (isTimed(p) && !done && W >= 28) {
    for (let i = w.pos + 1; i < w.total; i++) {
      const x = Math.round((ends[i - 1] ?? 0) * W)
      if (x > kx + kw && x < W - 1) g.set(x, 0, '│', pack(mix(track, live.isLight ? [0, 0, 0] : [255, 255, 255], 0.3)), pack(track))
    }
  }
  pill(g, 0, kx, kx + kw, () => color)
  g.text(kx + 1, 0, shown, white, pack(color))
  return g.encode()
}

// one row of the terminal: its own Raster, keyed as its row, so a row can be pressed and a frame sends only rows that changed
type StripCells = { key: string; cells: string }

// the terminal's lane (laneAt): the same place in the section's line and every agent's row
const laneCols = (W: number): Lane | null => (W < 70 ? null : { x: Math.round(W * 0.4), w: Math.round(W * 0.24), end: Math.round(W * 0.4) + Math.round(W * 0.24) + 6 })
function laneCells(g: Grid, l: Lane, at: Share | null, color: number[], tint: number[], face: string) {
  const fx = Math.round(l.w * (at?.frac ?? 0))
  const rail = pack(mix(tint, live.isLight ? [0, 0, 0] : [255, 255, 255], 0.22))
  // the colour itself may be faint on its own tint: the filled part is drawn as a word in it would be
  for (let i = -1; i <= l.w; i++) g.set(l.x + i, 0, i < 0 || i === l.w ? ' ' : '━', i < fx ? pack(wordOn(tint, color)) : rail, pack(tint))
  if (face) {
    const kw = cellsOf(face) + 2
    const kx = l.x + Math.max(0, Math.min(l.w - kw, Math.round(fx - kw / 2)))
    pill(g, 0, kx, kx + kw, () => color)
    g.text(kx + 1, 0, face, pack(inkOn(color)), pack(color))
  }
  const pct = (at ? share(at.frac) : '').padStart(4)
  g.text(l.x + l.w + 1, 0, `${pct} `, pack(dimOn(tint, hex(scheme().dim))), pack(tint))
}

// the line of the step at work, as sectionSvg draws it
export function sectionCells(p: Plan, W: number, now: number): string {
  const g = new Grid(W, 1)
  const color = hex(planColor(p))
  const tint = mix(termBg(), color, 0.26)
  pill(g, 0, 0, W, () => tint)
  const { step } = shownProgress(p, now)
  const w = atHead(p)
  const lane = laneCols(W)
  const count = sectionCount(p, w)
  const tail = lane || !step ? count : `${share(step.frac)} · ${count}`
  const dim = pack(dimOn(tint, hex(scheme().dim)))
  const room = (lane ? lane.x - 2 : W - 3 - cellsOf(tail)) - 4
  if (room >= 4) {
    g.text(2, 0, '▸', dim, pack(tint))
    g.text(4, 0, fit(sectionText(p), room), pack(termFg()), pack(tint))
  }
  if (lane) laneCells(g, lane, step, color, tint, step ? (p.state === 'needs_input' ? '?' : shortLeft(step.left)) : '')
  g.text(Math.max(0, W - 2 - cellsOf(tail)), 0, tail, dim, pack(tint))
  return g.encode()
}

// the name at the left, the strip's dots moving behind it while it runs, "tool · N steps · 42s · 18k" at the right
// edge: the tokens go first when the row is narrow, then the tool
export function stripCells(v: AgentView, nums: Map<string, number>, W: number, now: number): StripCells[] {
  const out: StripCells[] = []
  const back = termBg()
  const text = pack(termFg())
  const dimFg = hex(scheme().dim)
  const lane = laneCols(W)
  v.rows.forEach((row, y) => {
    const g = new Grid(W, 1)
    if (row.kind === 'team') {
      const tint = mix(back, [128, 128, 128], 0.16)
      pill(g, 0, 0, W, () => tint)
      g.text(2, 0, fit(teamText(row.team, row.members), W - 4), text, pack(tint))
      out.push({ key: `team-${row.team}`, cells: g.encode() })
      return
    }
    const a = row.a
    const look = lookOf(a)
    const c = hex(rowColor(a, look))
    const word = (family: ModelFamily | null) => (family ? MODEL_WORD[live.isLight ? 'light' : 'dark'][family] : look === 'running' && live.omarchy ? live.omarchy.accent : scheme().word[look])
    const tint = mix(back, c, 0.18)
    pill(g, 0, 0, W, () => tint)
    if (look === 'running' && !isPlain()) {
      for (let col = 1; col < W - 1; col++) {
        let bits = 0
        let glow = 0
        for (let r = 0; r < 4; r++) {
          for (let cc = 0; cc < 2; cc++) {
            const sx = col * 2 + cc + y * 83
            if (hash(sx, r, 5) >= 0.08) continue
            const b = 1 - 0.55 * (twinkles() ? wave(now, 1900 + hash(sx, r, 6) * 1400, hash(sx, r, 7)) : 0.5)
            bits |= BRAILLE_BITS[r]?.[cc] ?? 0
            glow = Math.max(glow, b)
          }
        }
        if (bits) g.set(col, 0, 0x2800 + bits, pack(mix(tint, c, 0.2 + 0.4 * q(glow))), pack(tint))
      }
    }
    const indent = a.depth > 0 || teamOf(a) ? 2 : 0
    // a running agent's dot breathes; a resting teammate's stands grey
    // a finished, waiting or failed one has its mark there instead, in a colour that reads as text does
    const dotColor = look === 'running' ? mix(tint, c, 0.3 + 0.7 * q(twinkles() ? wave(now, 1100) : 1)) : look === 'rest' ? c : wordOn(tint, hex(word(rowFamily(a, look))))
    g.text(2 + indent, 0, LOOK_GLYPH[look], pack(dotColor), pack(tint))
    const spec = [a.model ? modelName(a.model) : '', a.effort ?? ''].filter(Boolean).join(' · ')
    const title = (a.depth > 0 ? '↳ ' : '') + a.title
    // its number, the one /better-clawd-agent takes, between the dot and the name
    // (left out below 32 columns, where the row's own words come first)
    const num = W >= 32 ? String(nums.get(a.id) ?? '') : ''
    const start = 4 + indent + (num ? num.length + 1 : 0)
    if (num) g.text(4 + indent, 0, num, pack(dimOn(tint, dimFg)), pack(tint))
    const measure = (t: string) => (t === SEP ? 3 : columnsOf(cellText(t)))
    const tail = rowTail({ ...a, title }, now, lane ? W - 2 - lane.end : W - 2 - start, lane ? 0 : columnsOf(cellText(title)), measure)
    const tx = tail.text ? W - 2 - columnsOf(cellText(tail.text)) : W - 2
    const full = title + (spec ? ` (${spec})` : '')
    const name = fit(full, Math.max(1, (lane ? lane.x - 1 : tx - 1) - start))
    // the model and effort are drawn dimmer than the name; they start where the title ends, as a title may hold " (" too
    const titleEnd = cellText(title).length
    const cut = spec && name.startsWith(' (', titleEnd) ? titleEnd : -1
    const head = cut > 0 ? name.slice(0, cut) : name
    for (let i = -1; i < name.length + 1 && start + i < W - 1; i++) g.set(start + i, 0, ' ', DEFAULT, pack(tint))
    let at = start
    at += g.text(at, 0, head, text, pack(tint))
    const dim = pack(dimOn(tint, dimFg))
    const own = familyOf(a.model)
    if (head !== name) g.text(at, 0, name.slice(head.length), own ? pack(wordOn(tint, hex(word(own)))) : dim, pack(tint))
    if (tail.text) {
      for (let i = -1; i <= columnsOf(cellText(tail.text)); i++) g.set(tx + i, 0, ' ', DEFAULT, pack(tint))
      g.text(tx, 0, tail.text, dim, pack(tint))
      // the tool word in its own colour
      if (tail.tool) g.text(tx, 0, tail.tool, pack(wordOn(tint, hex(word(rowFamily(a, look))))), pack(tint))
    }
    if (lane) {
      const at = shownShare(a, now)
      laneCells(g, lane, at, c, tint, laneFace(look, at))
    }
    out.push({ key: a.id, cells: g.encode() })
  })
  if (v.hidden.length > 0) {
    const g = new Grid(W, 1)
    const tint = mix(back, [128, 128, 128], 0.16)
    pill(g, 0, 0, W, () => tint)
    g.text(2, 0, fit(`+${plural(v.hidden.length, 'more agent')} · ${hiddenText(v.hidden)}`, W - 4), pack(dimOn(tint, dimFg)), pack(tint))
    out.push({ key: '+', cells: g.encode() })
  }
  return out
}

const isGliding = (p: Plan, t: number) => {
  const g = glide.get(p.id)
  return g !== undefined && g.from !== g.to && t - g.at < GLIDE_MS + 100
}
// without the twinkle a running bar alone has nothing to move: a glide starts the frames itself (syncFrames after the cells)
export const isAnimated = (p: Plan, t: number) =>
  (twinkles() && live.isTurnLive && p.state === 'running') || (hasRunningAgents(p) && (term.band?.hasRows !== false || (twinkles() && p.state === 'running'))) || isGliding(p, t)

// what needs every frame: a glide, and the twinkle of what is at work. The rest (an agent's clock, a row that waits) goes by the second
export const isFast = (p: Plan, t: number) => isGliding(p, t) || (twinkles() && ((live.isTurnLive && p.state === 'running') || (p.agents ?? []).some(a => lookOf(a) === 'running')))

export const dropGlides = () => glide.clear()

// a glide still under way lands now
export function landGlides() {
  for (const [id, g] of glide) glide.set(id, { ...g, from: g.to })
}
