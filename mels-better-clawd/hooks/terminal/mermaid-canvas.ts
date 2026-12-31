// The grid a diagram is drawn on, one entry per terminal column. Every piece of line knows which edge drew it, so
// that lines which join can be told from lines which only cross. Pure: no engine import.
import { clusters, columnsOf } from '../shared/columns'

export type Role = 'frame' | 'label' | 'edgeLabel' | 'axis' | 'data0' | 'data1' | 'data2' | 'data3' | 'data4' | 'data5'
export type Span = { text: string; role: Role }

export const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8
const UPRIGHT = UP | DOWN, LEVEL = LEFT | RIGHT
const JOINS = ' │─└││┌├─┘─┴┐┤┬┼'

type Cell = { ch: string | null; role: Role; bits: number; owners: Map<number, number> | null; dotted: number }

export const dataRole = (i: number): Role => `data${i % 6}` as Role

// control characters and the marks that turn the reading direction have no place in a label
export const plain = (s: string) => s.replace(/[\t\r]/g, ' ').replace(/(?!\n)[\p{Cc}\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu, '')

export function wrap(text: string, width: number): string[] {
  const out: string[] = []
  for (const part of text.split('\n')) {
    let line = ''
    for (const word of part.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word
      if (columnsOf(joined) <= width) { line = joined; continue }
      if (line) out.push(line)
      line = ''
      for (const c of clusters(word)) {
        if (line && columnsOf(line + c) > width) out.push(line), line = ''
        line += c
      }
    }
    if (line) out.push(line)
  }
  return out.length ? out : ['']
}

export class Canvas {
  readonly width: number
  readonly height: number
  private cells: Cell[]
  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.cells = Array.from({ length: width * height }, () => ({ ch: null, role: 'frame' as Role, bits: 0, owners: null, dotted: 0 }))
  }
  at(x: number, y: number): Cell | undefined {
    return x >= 0 && y >= 0 && x < this.width && y < this.height ? this.cells[y * this.width + x] : undefined
  }
  isBlank(x: number, y: number) {
    const c = this.at(x, y)
    return !c || (c.ch === null && c.bits === 0)
  }
  put(x: number, y: number, text: string, role: Role) {
    for (const g of clusters(text)) {
      const w = columnsOf(g)
      const cell = this.at(x, y)
      if (w === 0 || !cell || x + w > this.width) continue
      cell.ch = g
      cell.role = role
      if (w === 2) this.at(x + 1, y)!.ch = ''
      x += w
    }
  }
  // a straight run; `owner` is the edge it belongs to, left out for a frame
  line(x1: number, y1: number, x2: number, y2: number, o: { owner?: number; isDotted?: boolean; role?: Role } = {}) {
    const isLevel = y1 === y2
    const [a, b] = isLevel ? [Math.min(x1, x2), Math.max(x1, x2)] : [Math.min(y1, y2), Math.max(y1, y2)]
    for (let i = a; i <= b && a !== b; i++) {
      const c = this.at(isLevel ? i : x1, isLevel ? y1 : i)
      if (!c) continue
      const bits = isLevel ? (i > a ? LEFT : 0) | (i < b ? RIGHT : 0) : (i > a ? UP : 0) | (i < b ? DOWN : 0)
      c.bits |= bits
      if (o.role) c.role = o.role
      if (o.isDotted) c.dotted |= bits
      if (o.owner !== undefined) (c.owners ??= new Map()).set(o.owner, (c.owners.get(o.owner) ?? 0) | bits)
    }
  }
  clear(x: number, y: number) {
    const c = this.at(x, y)
    if (c) c.ch = null, c.bits = 0
  }
  // one edge passes straight through, another straight across
  static isCrossing(a: number, b: number) {
    return (a === UPRIGHT && b === LEVEL) || (a === LEVEL && b === UPRIGHT)
  }
  eachShared(f: (owners: [number, number][]) => void) {
    for (const c of this.cells) if (c.owners && c.owners.size > 1) f([...c.owners])
  }
  // lines that only cross are drawn as the upright one alone, so that no join is shown there
  private glyph(c: Cell, net: (edge: number) => number): string {
    if (!c.bits) return ' '
    const o = c.owners ? [...c.owners] : []
    const isCross = o.length > 1 && o.every(([, b]) => b === UPRIGHT || b === LEVEL) && new Set(o.map(([e]) => net(e))).size > 1 && c.bits === (UPRIGHT | LEVEL)
    const g = isCross ? '│' : JOINS[c.bits]!
    // a crossing is as dotted as the line that is shown
    return !(c.dotted & (isCross ? UPRIGHT : c.bits)) ? g : g === '─' ? '╌' : g === '│' ? '╎' : g
  }
  rows(net: (edge: number) => number = e => e): Span[][] {
    return Array.from({ length: this.height }, (_, y) => {
      const spans: Span[] = []
      for (let x = 0; x < this.width; x++) {
        const c = this.cells[y * this.width + x]!
        const text = c.ch ?? this.glyph(c, net)
        const last = spans[spans.length - 1]
        // a blank takes the colour beside it, so a row is few spans
        if (last && (last.role === c.role || text === ' ')) last.text += text
        else spans.push({ text, role: c.role })
      }
      const end = spans[spans.length - 1]
      if (end) end.text = end.text.trimEnd()
      return spans.filter(s => s.text !== '')
    })
  }
}
