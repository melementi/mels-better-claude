// Reads the flowcharts and state diagrams that are drawn. A line that is not fully understood gives null: a diagram
// with a part left out says something else. Pure: no engine import.
import { plain } from './mermaid-canvas'

export type Shape = 'box' | 'round' | 'ask'
export type Edge = { from: string; to: string; label: string; isDotted: boolean; hasArrow: boolean }
export type Graph = { isAcross: boolean; isReversed: boolean; nodes: Map<string, { label: string; shape: Shape }>; edges: Edge[] }

export const clean = (s: string) => plain(s.trim().replace(/^"([^"]*)"$/, '$1').replace(/<br\s*\/?>/gi, '\n')).trim()

const SHAPES: [string, string, Shape][] = [['((', '))', 'round'], ['([', '])', 'round'], ['[[', ']]', 'box'], ['[(', ')]', 'round'], ['{{', '}}', 'ask'], ['[', ']', 'box'], ['(', ')', 'round'], ['{', '}', 'ask']]
// `-- text -->`, `-. text .->`, `== text ==>`, or a bare link with its `|text|` behind it. An `o` or `x` that touches the
// dashes is another kind of end (`--o B`), which is not drawn
const LINK = /^ ?(?:(?:--(?![->.ox]) ?([^| ][^|]*?) ?(--+>|---+(?![-ox])))|(?:-\.(?![-.ox]) ?([^| ][^|]*?) ?(\.->|\.-(?![->ox])))|(?:==(?![=>ox]) ?([^| ][^|]*?) ?(==+>|===+(?![=ox])))|(--+>|---+(?![-ox])|-\.+->|-\.+-(?![->ox])|==+>|===+(?![=ox])))(?: ?\|([^|]*)\|)? ?/
const LINE_MAX = 500

function addNode(g: Graph, id: string, label?: string, shape?: Shape) {
  let n = g.nodes.get(id)
  if (!n) g.nodes.set(id, (n = { label: id, shape: 'box' }))
  if (label !== undefined) n.label = clean(label), n.shape = shape ?? 'box'
}

function takeNode(g: Graph, s: string): { id: string; rest: string } | null {
  const id = /^\s*([\p{L}\p{N}_]+)/u.exec(s)
  if (!id) return null
  let rest = s.slice(id[0].length)
  const shape = SHAPES.find(([open]) => rest.startsWith(open))
  if (shape) {
    const [open, close, kind] = shape
    const isQuoted = rest.slice(open.length).startsWith('"')
    const end = isQuoted ? rest.indexOf(`"${close}`, open.length + 1) + 1 : rest.indexOf(close, open.length)
    if (end <= 0) return null
    const label = rest.slice(open.length, end)
    // a bracket left inside an unquoted label is a shape this does not read
    if (!isQuoted && /[[\]{}]/.test(label)) return null
    addNode(g, id[1]!, /^[/\\].*[/\\]$/.test(label) ? label.slice(1, -1) : label, kind)
    rest = rest.slice(end + close.length)
  } else addNode(g, id[1]!)
  return { id: id[1]!, rest: rest.replace(/^:::[\w-]+/, '') }
}

// `A & B`
function takeGroup(g: Graph, s: string): { ids: string[]; rest: string } | null {
  const ids: string[] = []
  for (let rest = s; ; ) {
    const n = takeNode(g, rest)
    if (!n) return null
    ids.push(n.id)
    const and = /^\s*&/.exec(n.rest)
    if (!and) return { ids, rest: n.rest }
    rest = n.rest.slice(and[0].length)
  }
}

export function parseFlow(lines: string[], dir: string): Graph | null {
  const g: Graph = { isAcross: dir === 'LR' || dir === 'RL', isReversed: dir === 'RL' || dir === 'BT', nodes: new Map(), edges: [] }
  for (const raw of lines) {
    // one space at most between words, which also keeps the search for a link short
    const line = raw.replace(/\s+/g, ' ').replace(/ ?;$/, '')
    if (line.length > LINE_MAX) return null
    // looks only, unless the word is a node's name
    if (/^(classDef|class|style|linkStyle|click|accTitle|accDescr)(\s*:|\s+[\w"#])/.test(line)) continue
    // groups are not drawn yet
    if (/^(subgraph|end|direction)\b/.test(line)) return null
    let at = takeGroup(g, line)
    while (at && at.rest.trim() !== '') {
      const a = LINK.exec(at.rest)
      if (!a) return null
      const words = a[1] ?? a[3] ?? a[5]
      // a second link inside the words: they are a node's, not a label
      if (words !== undefined && /--|==|-\.|\.-/.test(words)) return null
      const op = a[2] ?? a[4] ?? a[6] ?? a[7]!
      const next = takeGroup(g, at.rest.slice(a[0].length))
      if (!next) return null
      const label = clean(words ?? a[8] ?? '')
      for (const from of at.ids) for (const to of next.ids) g.edges.push({ from, to, label, isDotted: op.includes('.'), hasArrow: op.endsWith('>') })
      at = next
    }
    if (!at) return null
  }
  return g
}

export function parseState(lines: string[]): Graph | null {
  const g: Graph = { isAcross: false, isReversed: false, nodes: new Map(), edges: [] }
  const node = (id: string, isFrom: boolean) => {
    if (id !== '[*]') return g.nodes.has(id) || addNode(g, id, id, 'round'), id
    const key = isFrom ? '[start]' : '[end]'
    addNode(g, key, isFrom ? 'start' : 'end', 'round')
    return key
  }
  for (const line of lines) {
    let m
    if ((m = /^direction\s+(LR|RL|TB|TD|BT)$/.exec(line))) g.isAcross = /LR|RL/.test(m[1]!), g.isReversed = /RL|BT/.test(m[1]!)
    else if ((m = /^state\s+"([^"]*)"\s+as\s+([\p{L}\p{N}_]+)$/u.exec(line))) addNode(g, m[2]!, m[1]!, 'round')
    else if ((m = /^(\[\*\]|[\p{L}\p{N}_]+)\s*-->\s*(\[\*\]|[\p{L}\p{N}_]+)\s*(?::(.*))?$/u.exec(line)))
      g.edges.push({ from: node(m[1]!, true), to: node(m[2]!, false), label: clean(m[3] ?? ''), isDotted: false, hasArrow: true })
    else return null
  }
  return g
}
