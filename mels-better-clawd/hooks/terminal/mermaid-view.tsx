// A ```mermaid block of a reply, drawn as characters where the terminal shows no pictures. Text elements, so that a
// screen reader reads it and it can be selected and copied.
import type { EngineInterface, Next, RenderInput, ThemeKey } from 'claude-code'
import { drawMermaid } from './mermaid'
import type { Drawn, Role } from './mermaid'

export const MERMAID_NOTE = `# Diagrams
This terminal shows no pictures, but draws a top-level \`\`\`mermaid fence as text. When 3 or more parts connect, or numbers compare, put one such fence in place of the words.
Supported: flowchart TD or LR (no subgraph), stateDiagram-v2 (no nested states or notes), sequenceDiagram (messages only), xychart-beta (values of 0 or more), pie.
Keep labels under 4 words and a diagram under 12 nodes. Skip it for one fact, a plain list, code, or when the person asks for text.`

const COLOURS: Record<Role, ThemeKey> = {
  frame: 'inactive', label: 'text', edgeLabel: 'suggestion', axis: 'inactive',
  data0: 'claude', data1: 'suggestion', data2: 'success', data3: 'warning', data4: 'merged', data5: 'error',
}
// the columns a reply's own margin takes
const MARGIN = 4
const KEPT = 40
const drawn = new Map<string, Drawn | null>()

function drawingOf(source: string, columns: number) {
  const key = `${columns}\n${source}`
  let held = drawn.get(key)
  if (held === undefined) {
    held = drawMermaid(source, columns)
    if (drawn.size >= KEPT) drawn.clear()
    drawn.set(key, held)
  }
  return held
}

type Input = RenderInput<'CodeBlock'>

export async function drawTextDiagram($: EngineInterface, e: Input, next: Next<'ui.render', Input>) {
  if (e.surface !== 'terminal' || e.props.language !== 'mermaid') return next(e)
  const { Box, Text } = $.ui.resolve(e)
  // the fence still streams: an empty box stands for it until it is closed
  if (!e.props.isClosed) return <Box />
  let drawing: Drawn | null = null
  try {
    drawing = drawingOf(e.props.source, (e.viewport?.columns ?? 80) - MARGIN)
  } catch (error) {
    $.ui.log(`mermaid: not drawn (${String(error).slice(0, 200)})`)
  }
  if (!drawing) return next(e)
  return (
    <Box flexDirection="column">
      {drawing.rows.map(row => (
        <Text wrap="truncate">{row.length ? row.map(s => <Text color={COLOURS[s.role]}>{s.text}</Text>) : ' '}</Text>
      ))}
    </Box>
  )
}
