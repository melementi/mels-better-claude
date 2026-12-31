import type { AbovePromptRow, EngineInterface, Next, RenderElement, RenderInput } from 'claude-code'
import { NAME } from '../name'
import { hasContent } from '../shared/redraw'

// The dotted line around the mod's part of what stands above the prompt, so it is plain where it starts and ends. Drawn in
// characters: the engine's own border styles have dashes, no dots. A terminal cell is about twice as high as wide, so a
// dot on every row and every second column stand equally far apart.

// a dot and a space on either side
export const FRAME_COLS = 4
const LEAST_COLS = 48
const LEAST_ROWS = 10
// more than a band ever has; what is over is cut
const MOST_ROWS = 200
// the theme's own text colour: white on a dark theme, and still seen on a light one
const COLOUR = 'text'

export type Above = RenderInput<'AbovePrompt'>
export type List = RenderInput<'AbovePromptList'>
export type Frame = { columns: number; inner: number; isDrawn: boolean }

// an odd width, so that both ends of a line fall on a dot. A narrow or low band keeps its cells for its words
export function frameOf(e: Above | List): Frame {
  const cols = Math.max(1, e.props.bodyColumns || 100)
  if (cols < LEAST_COLS || (e.props.maxRows ?? LEAST_ROWS) < LEAST_ROWS) return { columns: cols, inner: cols, isDrawn: false }
  const columns = cols % 2 === 0 ? cols - 1 : cols
  return { columns, inner: columns - FRAME_COLS, isDrawn: true }
}

// what is drawn inside measures itself by this
export const insideOf = <E extends Above>(e: E, frame: Frame): E => ({ ...e, props: { ...e.props, bodyColumns: frame.inner } })

// what stands on the card's line: a title at the left, its buttons at the right
export type Head = { title: string; buttons: RenderElement[] }
export type Card = { head: Head; rows: RenderElement }

// this mod's row of the band. The card's title stands on a line of the frame, over the card: the frame's top one where the
// row starts with it, which its key says
const TITLED = 'mels-titled'

export function drawRow($: EngineInterface, e: Above, frame: Frame, bars: RenderElement | null, card: Card | null): RenderElement {
  const { Box } = $.ui.resolve(e)
  return (
    <Box key={bars ? 'mels-row' : TITLED} flexDirection="column">
      {bars ? inset($, e, frame, 'bars', bars) : null}
      {card ? line($, e, frame, 'head', card.head) : null}
      {card ? inset($, e, frame, 'card', card.rows) : null}
    </Box>
  )
}

function inset($: EngineInterface, e: Above, frame: Frame, key: string, held: RenderElement) {
  const { Box } = $.ui.resolve(e)
  return (
    <Box key={key} flexDirection="column" {...(frame.isDrawn ? { width: frame.inner, marginLeft: FRAME_COLS / 2 } : {})}>
      {held}
    </Box>
  )
}

function line($: EngineInterface, e: Above | List, { columns, isDrawn }: Frame, key: string, head?: Head) {
  const { Box, Text } = $.ui.resolve(e)
  const dots = (
    <Box key="fill" flexGrow={1} flexShrink={1} height={1} overflow="hidden">
      <Text color={COLOUR} wrap="wrap">{isDrawn ? '· '.repeat(Math.ceil(columns / 2)).trimEnd() : ' '}</Text>
    </Box>
  )
  return (
    <Box key={key} flexDirection="row" width={columns} height={1} flexShrink={0}>
      {head ? (
        <Box flexShrink={0}>
          {isDrawn ? <Text color={COLOUR}>{'· '}</Text> : null}
          <Text dimColor>{`${head.title}${' '.repeat(2 - (head.title.length % 2))}`}</Text>
        </Box>
      ) : null}
      {dots}
      {head ? (
        <Box flexDirection="row" flexShrink={0} gap={2} marginLeft={1}>
          {head.buttons}
        </Box>
      ) : null}
      {head && isDrawn ? <Box width={FRAME_COLS / 2} flexShrink={0} /> : null}
    </Box>
  )
}

// The band has a row for each mod that draws there. The frame goes around this mod's and the notes of Claude Code's own
// You should know mod ("Heads up"), with a line between the two; what other mods draw stands under it, as it is
const KNOW = /^cc-plugin-you-should-know(@|$)/

export async function drawBand($: EngineInterface, e: List, next: Next<'ui.render', List>): Promise<RenderElement> {
  const frame = frameOf(e)
  const { rows } = e.props
  const isOurs = (r: AbovePromptRow) => r.plugin === NAME || r.plugin.startsWith(`${NAME}@`)
  const inside = [...rows.filter(isOurs), ...rows.filter(r => KNOW.test(r.plugin))].filter(r => hasContent(r.tree))
  if (!frame.isDrawn || e.props.hasSurvey || inside.length === 0) return next(e)
  const { Box, Text } = $.ui.resolve(e)
  // the engine draws the rows it is handed; one at a time, so lines can stand between them. It takes its own drawing back
  // in no Box with a size or a clip, only in one with padding
  const drawn = (list: readonly AbovePromptRow[]) => next({ ...e, props: { ...e.props, rows: list } })
  const others = rows.filter(r => !inside.includes(r))
  const parts = await Promise.all(inside.map(r => drawn([r])))
  const under = others.length > 0 ? await drawn(others) : null
  const side = (key: string, left: number) => (
    <Box key={key} position="absolute" top={0} bottom={0} left={left} width={1} overflow="hidden">
      <Text color={COLOUR}>{Array(MOST_ROWS).fill('·').join('\n')}</Text>
    </Box>
  )
  // with something drawn beneath, the engine's own empty place too, the row stands in a Box above it
  const top = inside[0]!.tree as { children?: unknown[] } | null
  const isTitled = isOurs(inside[0]!) && [top, top?.children?.[0]].some(n => keyOf(n) === TITLED)
  const band = (
    <Box key="frame" flexDirection="column">
      {side('left', 0)}
      {side('right', frame.columns - 1)}
      {parts.map((part, i) => (
        <Box key={`part-${i}`} flexDirection="column">
          {i === 0 && isTitled ? null : line($, e, frame, 'top')}
          {isOurs(inside[i]!) ? part : <Box flexDirection="column" paddingLeft={FRAME_COLS / 2} paddingRight={e.props.bodyColumns - frame.columns + FRAME_COLS / 2}>{part}</Box>}
        </Box>
      ))}
      {line($, e, frame, 'bottom')}
    </Box>
  )
  return under ? (
    <Box flexDirection="column">
      {band}
      {under}
    </Box>
  ) : (
    band
  )
}

const keyOf = (tree: unknown) => (tree as { props?: { key?: unknown }; key?: unknown } | null)?.props?.key ?? (tree as { key?: unknown } | null)?.key
