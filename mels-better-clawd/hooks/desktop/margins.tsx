// The margins of what the desktop app shows above the message box: MARGIN px on all four sides, round the whole band and
// inside each card, measured to what the eye sees (letters, a filled button, a bar), not to an empty line or padding.
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

export const MARGIN = 6
// the app's units in px: a column is a digit of its body text, a row unit is half a line
export const COLUMN = 8.4
export const across = (px: number) => Number((px / COLUMN).toFixed(3))
export const down = (px: number) => Number((px / 10).toFixed(3))

// the app's own padding round the band, which a mod cannot set; what is drawn is pulled out into it
export const APP_SIDE = 12
const APP_END = 14
// the empty part of a line of body text over its capitals
export const OVER_TEXT = 4
// the empty part of a line over and under the small plate a Button's digit stands on
export const OVER_DIGIT = 1
// a hair of a gap: in a column with none the app puts 12 px of its own round a child that holds a filled button
export const HAIR = 0.001
// how far a filled button stands out of its line, above and below
export const BUTTON_OUT = 4

// `isTextFirst`: the band begins with a line of words, not a card's edge. The app sets the margins above and below to
// nothing on the outermost Box and on an only child, so they stand on two empty Boxes, before and after
export function hug($: EngineInterface, e: RenderInput<'AbovePrompt'>, band: RenderElement, isTextFirst: boolean): RenderElement {
  if (e.surface !== 'desktop') return band
  const { Box } = $.ui.resolve(e)
  return (
    <Box key="hug" flexDirection="column" gap={HAIR} marginX={-across(APP_SIDE - MARGIN)}>
      <Box marginTop={-down(APP_END - MARGIN + (isTextFirst ? OVER_TEXT : 0))} />
      {band}
      <Box marginBottom={-down(APP_END - MARGIN)} />
    </Box>
  )
}

// a card that begins with a line of words and ends with filled buttons
export const CARD_MARGINS = { paddingX: across(MARGIN), paddingTop: down(MARGIN - OVER_TEXT), paddingBottom: down(MARGIN + BUTTON_OUT) } as const
