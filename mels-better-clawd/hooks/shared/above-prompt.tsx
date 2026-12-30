import { atom, read } from 'claude-code'
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'
import { live } from './live'
import { hasContent } from './redraw'
import { cardFor } from './suggest'
import type { NextStepsCard } from './state'

// What stands above the prompt beside the bars: a note over the next-steps card.

const nextSteps = atom({ plugin: 'mels-better-clawd', key: 'nextSteps' } as const, null as NextStepsCard | null)

export async function cardAbove($: EngineInterface, e: RenderInput<'AbovePrompt'>, drawNote: () => Promise<RenderElement | null>, isWordsOnly: boolean, draw?: Parameters<typeof cardFor>[4]) {
  const shownCard = await read($, nextSteps)
  const steps = shownCard && shownCard.items.length > 0 && !live.isBoxUp && !e.props.hasSurvey ? cardFor($, e, shownCard, isWordsOnly, draw) : null
  const note = e.props.hasSurvey ? null : await drawNote()
  return steps && note ? $.ui.resolve(e).Box({ flexDirection: 'column', gap: 1, children: [note, steps] }) : (note ?? steps)
}

// with no bars to draw: the card alone, over what is drawn beneath
export async function drawCardAlone($: EngineInterface, e: RenderInput<'AbovePrompt'>, next: (e: RenderInput<'AbovePrompt'>) => Promise<RenderElement>, card: RenderElement | null, isApp = false) {
  if (!card) return next(e)
  const { Box } = $.ui.resolve(e)
  const under = await next(e)
  // an empty drawing is left out: the desktop app gives a card with buttons room below it for anything that follows
  return hasContent(under, isApp) ? (
    <Box flexDirection="column" gap={1}>
      {card}
      {under}
    </Box>
  ) : (
    card
  )
}
