// Draws a part of Mermaid as characters, for a terminal that shows no pictures. Null whenever it cannot draw all of
// what the source says: the source then shows instead. Pure: no engine import.
import { columnsOf } from '../shared/columns'
import { plain } from './mermaid-canvas'
import type { Span } from './mermaid-canvas'
import { drawPie, drawSequence, drawXyChart } from './mermaid-charts'
import { drawGraph } from './mermaid-graph'
import type { Drawn } from './mermaid-graph'
import { parseFlow, parseState } from './mermaid-parse'

export type { Role, Span } from './mermaid-canvas'
export type { Box, Drawn, Point } from './mermaid-graph'

const MAX_SOURCE = 4000
const MAX_ROWS = 150
const LABEL_WIDTHS = [28, 18, 12]

export function drawMermaid(source: string, columns: number): Drawn | null {
  if (source.length > MAX_SOURCE) return null
  const lines = plain(source.replace(/\r?\n/g, '\n')).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('%%'))
  const head = lines.shift() ?? ''
  const fits = (d: Drawn | null) => (d && d.rows.length <= MAX_ROWS && d.rows.every(r => columnsOf(r.map(s => s.text).join('')) <= columns) ? d : null)
  const chart = (rows: Span[][] | null) => fits(rows && { rows, boxes: [], edges: [] })
  if (/^xychart(-beta)?(\s+horizontal)?$/.test(head)) return chart(drawXyChart(lines, columns))
  if (/^pie(\s|$)/.test(head)) return chart(drawPie(head, lines, columns))
  if (head === 'sequenceDiagram') {
    for (const w of LABEL_WIDTHS) {
      const d = chart(drawSequence(lines, w))
      if (d) return d
    }
    return null
  }
  const flow = /^(?:graph|flowchart)\s+(TD|TB|BT|LR|RL)\s*;?$/.exec(head)
  const graph = flow ? parseFlow(lines, flow[1]!) : /^stateDiagram(-v2)?$/.test(head) ? parseState(lines) : null
  if (!graph) return null
  // narrow terminal: wrap labels harder, then turn a sideways chart downwards
  for (const isAcross of graph.isAcross ? [true, false] : [false])
    for (const w of LABEL_WIDTHS) {
      const d = fits(drawGraph({ ...graph, isAcross }, w))
      if (d) return d
    }
  return null
}
