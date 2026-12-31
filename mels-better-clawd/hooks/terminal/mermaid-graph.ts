// Lays a flowchart out in ranks and routes its edges. `m` runs along the flow and `c` across it; only `screen` knows
// which way that is. A loop goes back beside the drawing, in a lane of its own for each node it returns to.
// What comes out is checked: where lines join, every start must have an edge to every end, or nothing is drawn.
// Pure: no engine import.
import { columnsOf } from '../shared/columns'
import { Canvas, wrap } from './mermaid-canvas'
import type { Span } from './mermaid-canvas'
import type { Edge, Graph, Shape } from './mermaid-parse'

export type Point = [x: number, y: number]
// the boxes, and for each edge where it leaves its source and where its head (or bare end) is
export type Box = { id: string; x: number; y: number; width: number; height: number }
export type Drawn = { rows: Span[][]; boxes: Box[]; edges: { from: string; to: string; start: Point; end: Point }[] }

const MAX_NODES = 30
const MAX_EDGES = 60
const MAX_SIDE = 400

type Node = { id: string; lines: string[]; shape: Shape; isDummy: boolean; rank: number; order: number; m: number; c: number; dm: number; dc: number }
// a piece of an edge inside the channel before a rank: from a port above, to a port below, or to or from a lane
type Link = { edge: number; from?: Node; to?: Node; bus: string; a?: number; b?: number; lane?: number; track: number }
type Back = { edge: number; from: Node; to: Node; isSideOut: boolean; isSideIn: boolean; lane: number; out?: Link; into?: Link }

const centre = (n: Node) => n.c + Math.floor(n.dc / 2)
const mean = (xs: number[], or: number) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : or)

// the edges that close a loop, found depth first
function loops(ids: string[], edges: Edge[]) {
  const back = new Set<number>(), seen = new Map<string, number>()
  const visit = (id: string) => {
    seen.set(id, 1)
    edges.forEach((e, i) => {
      if (e.from !== id) return
      if (seen.get(e.to) === 1) back.add(i)
      else if (!seen.has(e.to)) visit(e.to)
    })
    seen.set(id, 2)
  }
  for (const id of ids) if (!seen.has(id)) visit(id)
  return back
}

// labels that find no place get a second try with the nodes and lanes further apart
export const drawGraph = (g: Graph, labelWidth: number): Drawn | null =>
  layout(g, labelWidth, false) ?? (g.edges.some(e => e.label) ? layout(g, labelWidth, true) : null)

function layout(g: Graph, labelWidth: number, isSpread: boolean): Drawn | null {
  const across = g.isAcross
  const ids = [...g.nodes.keys()]
  if (!ids.length || ids.length > MAX_NODES || g.edges.length > MAX_EDGES || g.edges.some(e => e.from === e.to)) return null
  const back = loops(ids, g.edges)
  const nodes = new Map<string, Node>(ids.map(id => {
    const src = g.nodes.get(id)!
    const lines = wrap(src.label, labelWidth)
    const w = Math.max(...lines.map(columnsOf)) + 4, h = lines.length + 2
    return [id, { id, lines, shape: src.shape, isDummy: false, rank: 0, order: 0, m: 0, c: 0, dm: across ? w : h, dc: across ? h : w }]
  }))
  for (let pass = 0; pass < ids.length; pass++)
    g.edges.forEach((e, i) => {
      const a = nodes.get(e.from)!, b = nodes.get(e.to)!
      if (!back.has(i)) b.rank = Math.max(b.rank, a.rank + 1)
    })

  // ---- an edge over several ranks takes a place in each rank between
  const ranks: Node[][] = []
  for (const n of nodes.values()) (ranks[n.rank] ??= []).push(n)
  const links: Link[][] = Array.from({ length: ranks.length + 1 }, () => [])
  g.edges.forEach((e, i) => {
    if (back.has(i)) return
    let from = nodes.get(e.from)!
    const to = nodes.get(e.to)!
    for (let r = from.rank + 1; r < to.rank; r++) {
      const d: Node = { id: `[${i} ${r}]`, lines: [], shape: 'box', isDummy: true, rank: r, order: 0, m: 0, c: 0, dm: 1, dc: 1 }
      ranks[r]!.push(d)
      links[r]!.push({ edge: i, from, to: d, bus: '', track: -1 })
      from = d
    }
    links[to.rank]!.push({ edge: i, from, to, bus: '', track: -1 })
  })

  // ---- order: under the parents, with the ends of loops last, beside the lanes
  const isLoopEnd = new Set([...back].flatMap(i => [g.edges[i]!.from, g.edges[i]!.to]))
  ranks.forEach((rank, r) => {
    const key = (n: Node) => (isLoopEnd.has(n.id) ? 1000 : 0) + mean(links[r]!.filter(l => l.to === n).map(l => l.from!.order), n.order)
    rank.forEach((n, i) => (n.order = i))
    rank.sort((a, b) => key(a) - key(b))
    rank.forEach((n, i) => (n.order = i))
  })

  // ---- which lines of a channel may run as one: all from one node, or all into one, drawn alike. Going downwards, two
  // labelled lines into a node keep apart, so that each has a stretch of its own for its label
  const style = (i: number) => (g.edges[i]!.isDotted ? '.' : '-') + (g.edges[i]!.hasArrow ? '>' : '-')
  for (const channel of links) {
    const count = (k: 'from' | 'to', n: Node) => channel.filter(l => l[k] === n).length
    for (const l of channel) {
      const into = channel.filter(x => x.to === l.to)
      const isFanIn = into.length > 1 && into.every(x => count('from', x.from!) === 1 && style(x.edge) === style(l.edge) && (across || !g.edges[x.edge]!.label))
      l.bus = (isFanIn ? 't' + l.to!.id : 's' + l.from!.id) + style(l.edge)
    }
  }
  const loop: Back[] = [...back].map(edge => {
    const e = g.edges[edge]!
    const from = nodes.get(e.from)!, to = nodes.get(e.to)!
    return { edge, from, to, isSideOut: false, isSideIn: false, lane: 0 }
  })
  const isLast = (n: Node) => ranks[n.rank]![ranks[n.rank]!.length - 1] === n
  for (const b of loop) b.isSideIn = isLast(b.to)
  for (const b of loop) b.isSideOut = isLast(b.from) && !loop.some(x => x.to === b.from && x.isSideIn)
  for (const b of loop) {
    if (!b.isSideOut) links[b.from.rank + 1]!.push((b.out = { edge: b.edge, from: b.from, bus: `o${b.from.id} ${b.to.id}`, track: -1 }))
    if (!b.isSideIn) links[b.to.rank]!.push((b.into = { edge: b.edge, to: b.to, bus: `i${b.to.id}`, track: -1 }))
  }

  // ---- room on a node's face for each separate line
  const face = (n: Node, side: 'from' | 'to') => [...new Set(links.flatMap(ch => ch.filter(l => l[side] === n).map(l => l.bus)))]
    // the loops' own places last, toward their lanes
    .sort((a, b) => Number(/^[oi]/.test(a)) - Number(/^[oi]/.test(b)))
  for (const n of nodes.values()) n.dc = Math.max(n.dc, 2 * Math.max(face(n, 'from').length, face(n, 'to').length) + 1)

  const labelMax = Math.max(0, ...g.edges.map(e => columnsOf(e.label)))
  const spread = isSpread ? (across ? 2 : labelMax + 3) : 0

  // ---- across: centre each node under its parents, never overlapping, then pull parents over their children
  const gap = (across ? 1 : 3) + spread
  ranks.forEach(rank => {
    let free = 0
    for (const n of rank) {
      const parents = links[n.rank]!.filter(l => l.to === n && l.from).map(l => centre(l.from!))
      n.c = Math.max(free, parents.length ? Math.round(mean(parents, 0)) - Math.floor(n.dc / 2) : free)
      free = n.c + n.dc + gap
    }
  })
  for (let r = ranks.length - 2; r >= 0; r--) {
    const rank = ranks[r]!
    for (let i = rank.length - 1; i >= 0; i--) {
      const n = rank[i]!
      const kids = links[r + 1]!.filter(l => l.from === n && l.to).map(l => centre(l.to!))
      if (!kids.length) continue
      const limit = i + 1 < rank.length ? rank[i + 1]!.c - gap - n.dc : Infinity
      n.c = Math.max(n.c, Math.min(Math.round(mean(kids, 0)) - Math.floor(n.dc / 2), limit))
    }
  }
  const span = Math.max(...ranks.flat().map(n => n.c + n.dc))
  // one lane for each node loops return to, the shortest loops innermost
  const targets = [...new Set([...loop].sort((a, b) => a.from.rank - a.to.rank - (b.from.rank - b.to.rank)).map(b => b.to))]
  for (const b of loop) {
    b.lane = span + 1 + spread + targets.indexOf(b.to) * 2
    if (b.out) b.out.lane = b.lane
    if (b.into) b.into.lane = b.lane
  }
  const port = (n: Node, side: 'from' | 'to', bus: string) => {
    if (n.isDummy) return n.c
    const all = face(n, side)
    return n.c + Math.floor(((all.indexOf(bus) + 1) * n.dc) / (all.length + 1))
  }
  for (const channel of links)
    for (const l of channel) {
      if (l.from) l.a = port(l.from, 'from', l.bus)
      if (l.to) l.b = port(l.to, 'to', l.bus)
    }

  // ---- each channel: a track for every bus that has to move sideways
  const isLabelled = (l: Link) => g.edges[l.edge]!.label !== ''
  const tracks = links.map(channel => {
    const buses = new Map<string, Link[]>()
    for (const l of channel) if (l.a !== l.b) buses.set(l.bus, [...(buses.get(l.bus) ?? []), l])
    const list = [...buses.values()].map(ls => {
      const at = ls.flatMap(l => [l.a, l.b, l.lane].filter((x): x is number => x !== undefined))
      return { ls, lo: Math.min(...at), hi: Math.max(...at), tops: ls.flatMap(l => (l.a === undefined ? [] : [l.a])), bottoms: ls.flatMap(l => (l.b === undefined ? [] : [l.b])), track: -1 }
    })
    // where one line comes down into the column another leaves from, the one leaving has to turn first
    const before = (x: (typeof list)[number]) => list.filter(y => y !== x && y.tops.some(c => x.bottoms.includes(c)))
    const left = [...list].sort((a, b) => a.lo - b.lo)
    const taken: [number, number][][] = []
    while (left.length) {
      const x = left.find(y => before(y).every(z => z.track >= 0)) ?? left[0]!
      left.splice(left.indexOf(x), 1)
      let t = Math.max(0, ...before(x).map(y => y.track + 1))
      while (taken[t]?.some(([lo, hi]) => x.lo <= hi + 1 && x.hi >= lo - 1)) t++
      ;(taken[t] ??= []).push([x.lo, x.hi])
      x.track = t
      for (const l of x.ls) l.track = t
    }
    return taken.length
  })

  // ---- along the flow
  const thick = ranks.map(rank => Math.max(...rank.map(n => n.dm)))
  const lead = links.map((ch, k) => (across && tracks[k] ? 1 : 0))
  const start: number[] = [], rankAt: number[] = []
  let m = 0
  links.forEach((channel, k) => {
    start[k] = m
    const widths = channel.filter(isLabelled).map(l => columnsOf(g.edges[l.edge]!.label))
    const room = !widths.length ? 0 : across ? Math.max(...widths) + 3 : 1
    const isBetween = k > 0 && k < ranks.length
    let len = lead[k]! + tracks[k]! + room + (channel.some(l => l.b !== undefined) ? 1 : 0)
    if (isBetween) len = Math.max(len, across ? 3 : 1)
    m += len
    if (k < ranks.length) rankAt[k] = m, m += thick[k]!
  })
  for (const n of ranks.flat()) {
    n.m = rankAt[n.rank]!
    if (n.isDummy || across) n.dm = thick[n.rank]!
  }

  // ---- draw
  const crossSize = Math.max(span, ...loop.map(b => b.lane + 1)) + (across ? 2 : labelMax + 3)
  if (m > MAX_SIDE || crossSize > MAX_SIDE) return null
  const cv = across ? new Canvas(m, crossSize) : new Canvas(crossSize, m)
  const screen = (mm: number, c: number): Point => {
    const along = g.isReversed ? m - 1 - mm : mm
    return across ? [along, c] : [c, along]
  }
  const head = across ? (g.isReversed ? '◄' : '►') : g.isReversed ? '▲' : '▼'
  const sideHead = across ? '▲' : '◄'
  const paths: Point[][] = g.edges.map(() => [])
  const starts: Point[] = [], ends: Point[] = [], heads = new Map<string, number>()
  const seg = (edge: number, m1: number, c1: number, m2: number, c2: number) => {
    const [x1, y1] = screen(m1, c1), [x2, y2] = screen(m2, c2)
    cv.line(x1, y1, x2, y2, { owner: edge, isDotted: g.edges[edge]!.isDotted })
    const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1)
    for (let x = x1, y = y1; ; x += dx, y += dy) {
      paths[edge]!.push([x, y])
      if (x === x2 && y === y2) break
    }
  }
  const tip = (edge: number, mm: number, c: number, glyph: string) => {
    const e = g.edges[edge]!
    const at = screen(mm, c)
    ends[edge] = at
    if (!e.hasArrow) return
    cv.put(at[0], at[1], glyph, 'frame')
    heads.set(at.join(), edge)
  }
  links.forEach((channel, k) => {
    for (const l of channel) {
      const e = g.edges[l.edge]!
      const turn = start[k]! + lead[k]! + Math.max(0, l.track)
      // from the source's border, through the rest of its rank
      const top = l.from ? (l.from.isDummy ? start[k]! - 1 : l.from.m + l.from.dm - 1) : turn
      const isLastHop = l.to !== undefined && !l.to.isDummy
      const bottom = l.to ? (l.to.isDummy ? l.to.m + l.to.dm - 1 : l.to.m - (e.hasArrow ? 1 : 0)) : turn
      if (l.from && !l.from.isDummy) starts[l.edge] = screen(top, l.a!)
      if (l.a !== undefined && l.a === l.b) seg(l.edge, top, l.a, bottom, l.a)
      else {
        if (l.a !== undefined) seg(l.edge, top, l.a, turn, l.a)
        seg(l.edge, turn, l.a ?? l.lane!, turn, l.b ?? l.lane!)
        if (l.b !== undefined) seg(l.edge, turn, l.b, bottom, l.b)
      }
      if (isLastHop) tip(l.edge, bottom, l.b!, head)
    }
  })
  // where a loop turns along the lane, at each end of it
  for (const b of loop) {
    const e = g.edges[b.edge]!
    const mid = (n: Node) => n.m + Math.floor(n.dm / 2)
    const out = b.isSideOut ? mid(b.from) : start[b.from.rank + 1]! + lead[b.from.rank + 1]! + b.out!.track
    const into = b.isSideIn ? mid(b.to) : start[b.to.rank]! + lead[b.to.rank]! + b.into!.track
    if (b.isSideOut) {
      const c = b.from.c + b.from.dc - 1
      starts[b.edge] = screen(out, c)
      seg(b.edge, out, c, out, b.lane)
    }
    seg(b.edge, out, b.lane, into, b.lane)
    if (b.isSideIn) {
      const c = b.to.c + b.to.dc - (e.hasArrow ? 0 : 1)
      seg(b.edge, into, b.lane, into, c)
      tip(b.edge, into, c, sideHead)
    }
  }

  // ---- boxes; a line may touch only the borders of its own two nodes
  const inside = new Map<string, string>()
  const boxes: Box[] = []
  for (const n of nodes.values()) {
    const [ax, ay] = screen(n.m, n.c), [bx, by] = screen(n.m + n.dm - 1, n.c + n.dc - 1)
    const x = Math.min(ax, bx), y = Math.min(ay, by), w = Math.abs(bx - ax) + 1, h = Math.abs(by - ay) + 1
    boxes.push({ id: n.id, x, y, width: w, height: h })
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      inside.set(`${x + i},${y + j}`, n.id)
      if (i && j && i < w - 1 && j < h - 1) cv.clear(x + i, y + j)
    }
    cv.line(x, y, x + w - 1, y)
    cv.line(x, y + h - 1, x + w - 1, y + h - 1)
    cv.line(x, y, x, y + h - 1)
    cv.line(x + w - 1, y, x + w - 1, y + h - 1)
    if (n.shape !== 'box') ['╭', '╮', '╰', '╯'].forEach((ch, i) => {
      const cx = x + (i % 2) * (w - 1), cy = y + (i > 1 ? h - 1 : 0)
      if (!cv.at(cx, cy)!.owners) cv.put(cx, cy, ch, 'frame')
    })
    n.lines.forEach((text, j) => {
      const row = y + Math.floor((h - n.lines.length) / 2) + j
      cv.put(x + Math.floor((w - columnsOf(text)) / 2), row, text, 'label')
      if (n.shape === 'ask') cv.put(x, row, '<', 'frame'), cv.put(x + w - 1, row, '>', 'frame')
    })
  }
  for (const [i, path] of paths.entries()) {
    const e = g.edges[i]!
    for (const p of path) {
      const at = p.join()
      const box = inside.get(at)
      if (box !== undefined && box !== e.from && box !== e.to) return null
      // a head belongs to the node it points at
      const other = heads.get(at)
      if (other !== undefined && g.edges[other]!.to !== e.to) return null
    }
  }

  // ---- joined lines must say no more than the edges do
  const net = g.edges.map((_, i) => i)
  const find = (i: number): number => (net[i] === i ? i : (net[i] = find(net[i]!)))
  cv.eachShared(owners => {
    for (const [a, bitsA] of owners)
      for (const [b, bitsB] of owners) if (a < b && !Canvas.isCrossing(bitsA, bitsB)) net[find(a)] = find(b)
  })
  const nets = new Map<number, Edge[]>()
  g.edges.forEach((e, i) => nets.set(find(i), [...(nets.get(find(i)) ?? []), e]))
  for (const es of nets.values()) {
    const pairs = new Set(es.map(e => `${e.from}>${e.to}`))
    for (const a of es)
      for (const b of es) if (!pairs.has(`${a.from}>${b.to}`) || a.isDotted !== b.isDotted || a.hasArrow !== b.hasArrow) return null
  }

  // ---- labels, each beside or in a stretch of line that is its edge's alone
  const isAlone = (i: number, x: number, y: number, bits: number) => {
    const c = cv.at(x, y)
    return c?.ch === null && c.bits === bits && c.owners?.size === 1 && c.owners.has(i)
  }
  const isFree = (x: number, y: number, w: number) => x >= 0 && x + w <= cv.width && Array.from({ length: w }, (_, i) => cv.isBlank(x + i, y)).every(Boolean)
  for (const [i, e] of g.edges.entries()) {
    if (!e.label) continue
    const text = e.label.replace(/\n/g, ' ')
    const w = columnsOf(text)
    const path = [...paths[i]!].reverse()
    const within = (): boolean => {
      for (const [x, y] of path) {
        if (!Array.from({ length: w + 4 }, (_, k) => isAlone(i, x + k, y, 2 | 8)).every(Boolean)) continue
        cv.put(x + 1, y, ` ${text} `, 'edgeLabel')
        return true
      }
      return false
    }
    const beside = (): boolean => {
      for (const [x, y] of path) {
        if (!isAlone(i, x, y, 1 | 4)) continue
        const at = isFree(x + 1, y, w + 2) ? x + 2 : isFree(x - w - 2, y, w + 2) ? x - w - 1 : null
        if (at === null) continue
        cv.put(at, y, text, 'edgeLabel')
        return true
      }
      return false
    }
    if (!(across ? within() || beside() : beside() || within())) return null
  }

  const rows = cv.rows(find)
  while (rows.length && !rows[rows.length - 1]!.length) rows.pop()
  return { rows, boxes, edges: g.edges.map((e, i) => ({ from: e.from, to: e.to, start: starts[i]!, end: ends[i]! })) }
}
