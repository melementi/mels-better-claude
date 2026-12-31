import { expect, test } from 'claude-code/testing'

import { columnsOf } from '../../hooks/shared/columns'
import { drawMermaid } from '../../hooks/terminal/mermaid'
import type { Drawn } from '../../hooks/terminal/mermaid'

// Mermaid as characters: a few drawings as they are, and for random graphs what the lines of a drawing say, read back
// from the characters alone.

const rowsOf = (d: Drawn) => d.rows.map(r => r.map(s => s.text).join(''))
const drawing = (source: string, columns = 100) => {
  const d = drawMermaid(source, columns)
  return d ? rowsOf(d).join('\n') : null
}

test('a loop goes back beside the drawing and ends in a head at its node', () => {
  expect(drawing('flowchart TD\n  A[Start] --> B[Read]\n  B --> D{Valid?}\n  D -->|no| E[Show error]\n  E --> B\n  D -->|yes| F[Save]')).toBe(TD_LOOP)
})

test('left to right, with a decision', () => {
  expect(drawing('graph LR\n  A[Start] --> B{Ok?}\n  B -->|yes| C[Ship]\n  B --no--> D[Fix]\n  D --> B')).toBe(LR_LOOP)
})

test('crossing lines pass over each other, joining lines do not cross', () => {
  expect(drawing('graph TD\n  A-->C\n  A-->D\n  B-->C\n  B-->D')).toBe(CROSSING)
})

test('two labelled lines into one node keep apart', () => {
  expect(drawing('graph TD\n  A -->|x| C\n  B -->|y| C')).toBe(TWO_LABELS)
})

test('& and dotted and thick links with their text', () => {
  expect(drawing('graph LR\n  A & B --> C\n  C --> D & E')).toBe(AMPERSAND)
  expect(drawing('graph TD\n  A -. maybe .-> B\n  A == sure ==> C')).toBe(DOTTED)
})

test('bottom to top and right to left are the other two turned over', () => {
  expect(drawing('graph BT\n  A[Base] --> B[Top]\n  A -->|x| C')).toBe(BOTTOM_UP)
  expect(drawing('graph RL\n  A --> B{ok?}\n  B -->|no| A')).toBe(RIGHT_LEFT)
})

test('a state diagram', () => {
  expect(drawing('stateDiagram-v2\n  [*] --> Idle\n  Idle --> Running: start\n  Running --> Idle: stop\n  Running --> [*]')).toBe(STATE)
})

test('a sequence diagram', () => {
  expect(drawing('sequenceDiagram\n  participant U as User\n  U->>S: Login\n  S->>S: check\n  S-->>U: Token\n  S-xD: drop\n  U->D: note')).toBe(SEQUENCE)
})

test('a chart and a pie are bars across', () => {
  expect(drawing('xychart-beta\n  title "Builds"\n  x-axis [Mon, Tue]\n  y-axis "Count" 0 --> 40\n  bar [10, 40]', 50)).toBe(CHART)
  expect(drawing('pie title Time\n  "Build" : 3\n  "Test" : 1', 50)).toBe(PIE)
})

test('a narrow screen turns a sideways chart downwards, and too narrow gives nothing', () => {
  const source = 'graph LR\n  A[one long step] --> B[another long step] --> C[the last one]'
  expect(rowsOf(drawMermaid(source, 30)!).every(r => columnsOf(r) <= 30)).toBe(true)
  expect(drawMermaid(source, 30)!.rows.length).toBeGreaterThan(drawMermaid(source, 120)!.rows.length)
  expect(drawMermaid(source, 8)).toBe(null)
})

test('what cannot be drawn in full is not drawn', () => {
  for (const source of [
    '', 'hello', 'classDiagram\n  A <|-- B', 'graph LR\n  A --> ', 'graph LR\n  A --x B', 'graph TD\n  A --> A',
    'graph TD\n  subgraph one\n    A --> B\n  end', 'sequenceDiagram\n  A->>B: hi\n  Note over A: x',
    'stateDiagram-v2\n  state X {\n  }', 'xychart-beta\n  x-axis [a, b]\n  bar [1]', 'xychart-beta\n  bar [-1, 2]', 'pie\n  "a" : x',
  ]) expect(drawMermaid(source, 100)).toBe(null)
})

test('a node may be named like a styling word', () => {
  expect(drawing('graph LR\n  click --> style\n  style click fill:#f00')).toContain('click')
})

test('control characters and direction marks leave the labels', () => {
  const out = drawing('graph LR\n  A[a\u001b[31mb\u0007] --> B[c\u202ed\u009b]')!
  expect(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202e]/.test(out)).toBe(false)
})

test('wide characters keep the frame straight', () => {
  const rows = rowsOf(drawMermaid('graph LR\n  A[開始処理] --> B[OK ✅]', 80)!)
  expect(new Set(rows.map(columnsOf)).size).toBe(1)
})

// ---------- random graphs ----------

const DIRS: Record<string, string> = { '│': 'ud', '╎': 'ud', '─': 'lr', '╌': 'lr', '└': 'ur', '┌': 'rd', '├': 'urd', '┘': 'ul', '┴': 'ulr', '┐': 'ld', '┤': 'uld', '┬': 'lrd', '┼': 'urld', '▼': 'ud', '▲': 'ud', '►': 'lr', '◄': 'lr' }
const STEP: Record<string, [number, number, string]> = { u: [0, -1, 'd'], d: [0, 1, 'u'], l: [-1, 0, 'r'], r: [1, 0, 'l'] }
const HEAD: Record<string, string> = { '▼': 'd', '▲': 'u', '►': 'r', '◄': 'l' }

// the nets of lines between the boxes, and which boxes each starts at and points into
function readBack(d: Drawn) {
  const rows = rowsOf(d).map(r => [...r])
  const boxAt = (x: number, y: number) => d.boxes.find(b => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height)?.id
  const at = (x: number, y: number) => (boxAt(x, y) === undefined ? (rows[y]?.[x] ?? ' ') : ' ')
  // an upright stroke with a level line on both sides is two lines passing
  const isCrossing = (x: number, y: number): boolean => {
    if (!'│╎'.includes(at(x, y))) return false
    let l = x - 1, r = x + 1
    while ('│╎'.includes(at(l, y))) l--
    while ('│╎'.includes(at(r, y))) r++
    return !!DIRS[at(l, y)]?.includes('r') && !!DIRS[at(r, y)]?.includes('l')
  }
  const strands = (x: number, y: number) => (isCrossing(x, y) ? ['ud', 'lr'] : DIRS[at(x, y)] ? [DIRS[at(x, y)]!] : [])
  const seen = new Set<string>()
  const nets: { from: Set<string>; to: Set<string> }[] = []
  rows.forEach((row, sy) => row.forEach((_, sx) => strands(sx, sy).forEach(first => {
    if (seen.has(`${sx},${sy},${first}`)) return
    const net = { from: new Set<string>(), to: new Set<string>() }
    const todo: [number, number, string][] = [[sx, sy, first]]
    seen.add(`${sx},${sy},${first}`)
    while (todo.length) {
      const [x, y, dirs] = todo.pop()!
      for (const dir of dirs) {
        const [dx, dy, back] = STEP[dir]!
        const box = boxAt(x + dx, y + dy)
        if (box !== undefined) (HEAD[at(x, y)] === dir ? net.to : net.from).add(box)
        for (const s of strands(x + dx, y + dy)) {
          const key = `${x + dx},${y + dy},${s}`
          if (!s.includes(back) || seen.has(key)) continue
          seen.add(key)
          todo.push([x + dx, y + dy, s])
        }
      }
    }
    nets.push(net)
  })))
  return nets
}

let seed = 7
const upTo = (n: number) => (seed = (seed * 48271) % 2147483647) % n

test('random graphs: never too wide, every node named, and the lines say what the edges say', () => {
  let drawn = 0
  for (let i = 0; i < 600; i++) {
    const nodes = 2 + upTo(i % 2 ? 5 : 14)
    const edges = Array.from({ length: 1 + upTo(i % 2 ? 6 : 16) }, () => [`N${upTo(nodes)}`, `N${upTo(nodes)}`] as const)
    const isLabelled = i % 3 === 0
    const source = `graph ${['TD', 'LR', 'BT', 'RL'][upTo(4)]}\n${edges.map(([a, b], j) => `  ${a} -->${isLabelled && j % 2 ? `|w${j}|` : ''} ${b}`).join('\n')}`
    const columns = [40, 80, 120][upTo(3)]!
    const d = drawMermaid(source, columns)
    if (!d) continue
    drawn++
    const text = rowsOf(d).join('\n')
    for (const row of rowsOf(d)) expect(columnsOf(row) <= columns).toBe(true)
    for (const [j, [a, b]] of edges.entries()) {
      expect(text).toContain(a)
      expect(text).toContain(b)
      if (isLabelled && j % 2) expect(text).toContain(`w${j}`)
    }
    expect(d.edges.length).toBe(edges.length)
    for (const e of d.edges) expect('▼▲►◄').toContain([...rowsOf(d)[e.end[1]]!][e.end[0]]!)
    // labels lie on the lines, so only a drawing without them reads back
    if (isLabelled) continue
    const nets = readBack(d)
    for (const net of nets) for (const a of net.from) for (const b of net.to) expect(edges.some(([f, t]) => f === a && t === b) ? '' : `${a} to ${b} in\n${source}\n${text}`).toBe('')
    for (const [a, b] of edges) expect(nets.some(n => n.from.has(a) && n.to.has(b)) ? '' : `no way ${a} to ${b} in\n${source}\n${text}`).toBe('')
  }
  expect(drawn).toBeGreaterThan(130)
})

// ---------- the drawings ----------

const TD_LOOP = `        ┌───────┐
        │ Start │
        └───┬───┘
            ▼
        ┌──────┐
        │ Read │◄──────────┐
        └───┬──┘           │
            ▼              │
       ╭────────╮          │
       < Valid? >          │
       ╰────┬───╯          │
     ┌──────┴──────┐       │
     │ yes         │ no    │
     ▼             ▼       │
 ┌──────┐   ┌────────────┐ │
 │ Save │   │ Show error ├─┘
 └──────┘   └────────────┘`

const LR_LOOP = `                            ┌──────┐
                    ┌──────►│ Ship │
┌───────┐   ╭─────╮ │ yes   └──────┘
│ Start ├──►< Ok? >─┤
└───────┘   ╰─────╯ │       ┌──────┐
               ▲    └─ no ─►│ Fix  │
               │            └───┬──┘
               │                │
               └────────────────┘`

const CROSSING = `┌───┐   ┌───┐
│ A │   │ B │
└─┬─┘   └─┬─┘
  └──┬────│──┐
     │ ┌──┴──│─┐
     ▼ ▼     ▼ ▼
    ┌───┐   ┌───┐
    │ C │   │ D │
    └───┘   └───┘`

const TWO_LABELS = `┌───┐   ┌───┐
│ A │   │ B │
└─┬─┘   └─┬─┘
  └──┐ ┌──┘
   x │ │ y
     ▼ ▼
    ┌───┐
    │ C │
    └───┘`

const AMPERSAND = `┌───┐
│ A ├─┐
└───┘ │         ┌───┐
      │       ┌►│ D │
┌───┐ │ ┌───┐ │ └───┘
│ B ├─┴►│ C ├─┤
└───┘   └───┘ │ ┌───┐
              └►│ E │
                └───┘`

const DOTTED = `    ┌───┐
    │ A │
    └┬─┬┘
  ┌╌╌┘ └──┐
  ╎ maybe │ sure
  ▼       ▼
┌───┐   ┌───┐
│ B │   │ C │
└───┘   └───┘`

const BOTTOM_UP = ` ┌─────┐   ┌───┐
 │ Top │   │ C │
 └─────┘   └───┘
    ▲        ▲
    │        │ x
    └────┬───┘
     ┌───┴──┐
     │ Base │
     └──────┘`

const RIGHT_LEFT = `╭─────╮   ┌───┐
< ok? >◄──┤ A │
╰──┬──╯   └───┘
   │        ▲
   └─── no ─┘`

const STATE = ` ╭───────╮
 │ start │
 ╰───┬───╯
     ▼
 ╭──────╮
 │ Idle │◄──────────┐
 ╰───┬──╯           │ stop
     │ start        │
     ▼              │
╭─────────╮         │
│ Running ├─────────┘
╰────┬────╯
     ▼
  ╭─────╮
  │ end │
  ╰─────╯`

const SEQUENCE = `┌──────┐   ┌───┐       ┌───┐
│ User │   │ S │       │ D │
└───┬──┘   └─┬─┘       └─┬─┘
    │ Login  │           │
    ├───────►│           │
    │        ├──┐ check  │
    │        │◄─┘        │
    │ Token  │           │
    │◄╌╌╌╌╌╌╌┤           │
    │        │   drop    │
    │        ├──────────x│
    │        note        │
    ├────────│───────────┤
    │        │           │`

const CHART = `Builds
Mon │██████████▌                                10
Tue │██████████████████████████████████████████ 40
    └──────────────────────────────────────────
     0                                       40
Count`

const PIE = `Time
Build │███████████████████████████████████ 3 (75%)
Test  │███████████▋                        1 (25%)`

test('an end this does not draw, or a second link in the words, gives nothing', () => {
  for (const line of ['A --o B --> C', 'A --x B --> C', 'A -- text --o B --> C', 'A ---oB', 'A --oB --> C', 'A -.-x B', 'A ===o B'])
    expect([line, drawing(`graph LR\n  ${line}`)]).toEqual([line, null])
  // a word that begins with one of the two letters is still a label
  expect(drawing('graph LR\n  A -- ok --> B')).toContain('ok')
  expect(drawing('graph LR\n  A --- old')).toContain('old')
})

test('a long line of spaces takes no time', () => {
  const from = Date.now()
  drawing(`graph LR\n  A --${' '.repeat(3900)}x`)
  drawing(`graph LR\n  A -- ${'- '.repeat(1900)}x`)
  expect(Date.now() - from).toBeLessThan(500)
})

test('charts name their series and axis, and no name loses a part', () => {
  const chart = drawing('xychart-beta\n  x-axis "Quarter" ["Q1<br>24", Q2]\n  bar "Sales" [1, 2]\n  bar "Cost" [2, 1]')
  for (const word of ['Quarter', 'Q1 24', '█ Sales', '█ Cost']) expect(chart).toContain(word)
  expect(drawing('pie\n  "Do<br>gs" : 3\n  "Cats" : 1')).toContain('Do gs')
  expect(drawing('sequenceDiagram\n  A->>B: first; B->>A: second')).toBe(null)
})
