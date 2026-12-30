// The Next steps card as the desktop app draws it. What its buttons do is shared (shared/next-card.tsx).
import type { EngineInterface } from 'claude-code'
import { cardPresses } from '../shared/next-card'
import type { Card, CardActions } from '../shared/next-card'
import type { Suggestion } from '../shared/next-steps'
import { tuned } from '../shared/tuned'
import { CARD, CLOSE, PICKED, PICKED_EDGE } from './look'
import { openStarted } from './open-agent'
import { BUTTON_OUT, HAIR, MARGIN, OVER_DIGIT, across, down } from './margins'

// the columns from which Send and Side chat stand on the row
const WIDE = 72

export function drawNextCard($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], card: Card, columns: number, act: CardActions) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const { nextActions: hasActions, sideChat: hasSide } = tuned().flags
  const isWide = columns >= WIDE
  // a row wraps, so its words always show whole
  const { draft, send, aside, add, agent, copy } = cardPresses($, act, () => true, agentId => openStarted($, agentId))
  // words alone, as filled buttons would make every row half as tall again
  const quick = (s: Suggestion, i: number) => [
    <Button key={`next-${i + 1}-send`} plain label="Send" onPress={() => send(s.text)} />,
    ...(hasSide ? [<Button key={`next-${i + 1}-side`} plain dimColor label="Side chat" onPress={() => aside(s.text)} />] : []),
  ]
  // the card begins with the digit of Dismiss, and ends with the edge of the last row where it is picked, else with that
  // row's digit or buttons (its own edge is not seen)
  const isEdgeLast = card.items.at(-1)?.isRecommended === true
  return (
    <Box key="next" {...CARD} paddingX={across(MARGIN)} paddingTop={down(MARGIN - OVER_DIGIT)} paddingBottom={isEdgeLast ? down(MARGIN) : 0} gap={HAIR}>
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Text size="footnote" weight="semibold" dimColor>Next steps</Text>
        <Box flexGrow={1} />
        {hasActions ? <Button key="next-more" plain dimColor label={card.isBusy ? 'Thinking…' : '↻ Other ideas'} onPress={() => act.more()} /> : null}
        <Button key="next-0" plain hotkey="0" label="Dismiss" onPress={() => act.away()}>
          <Box paddingLeft={1}>
            <Text color={CLOSE}>Dismiss</Text>
          </Box>
        </Button>
      </Box>
      {card.items.map((s, i) => {
        const isOpen = hasActions && card.open === s.text
        const isPlainLast = !isEdgeLast && i === card.items.length - 1
        return (
          <Box key={`next-row-${i + 1}`} flexDirection="column" gap="xs" paddingX={across(MARGIN)} paddingTop={down(MARGIN - OVER_DIGIT)} paddingBottom={down(MARGIN + (isOpen ? BUTTON_OUT : -OVER_DIGIT) - (isPlainLast ? 1 : 0))} borderStyle="round" borderColor={s.isRecommended ? PICKED_EDGE : '#0000'} {...(s.isRecommended ? { backgroundColor: PICKED } : {})}>
            <Box flexDirection="row" alignItems="center" gap={1}>
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Button key={`next-${i + 1}`} plain hotkey={String(i + 1)} label={s.text} onPress={() => draft(s.text)}>
                  {/* in a Box the words wrap: a Text alone is cut to one line, and a press would send words not shown */}
                  <Box>
                    <Text wrap="wrap" dimColor={card.isBusy === true}>
                      {s.text}
                      {s.isRecommended ? <Text size="caption" color="suggestion">{'  Recommended'}</Text> : null}
                    </Text>
                  </Box>
                </Button>
              </Box>
              {hasActions && isWide ? (
                <Box flexDirection="row" alignItems="center" flexShrink={0} gap={1}>
                  {quick(s, i)}
                </Box>
              ) : null}
              {hasActions ? (
                <Box flexShrink={0}>
                  {isOpen ? (
                    <Button key={`next-${i + 1}-menu`} plain label="✕" onPress={() => act.toggle(s.text)}>
                      <Text color={CLOSE}>✕</Text>
                    </Button>
                  ) : (
                    <Button key={`next-${i + 1}-menu`} plain dimColor label="⋯" onPress={() => act.toggle(s.text)} />
                  )}
                </Box>
              ) : null}
            </Box>
            {isOpen ? (
              <Box flexDirection="row" flexWrap="wrap" alignItems="center" gap={1}>
                {isWide ? null : quick(s, i)}
                <Button key={`next-${i + 1}-add`} label="Add to box" onPress={() => add(s.text)} />
                <Button key={`next-${i + 1}-agent`} label="Give to an agent" onPress={() => agent(s.text)} />
                <Button key={`next-${i + 1}-copy`} label="Copy" onPress={press => copy(s.text, press)} />
                <Button key={`next-${i + 1}-drop`} plain dimColor label="Remove" onPress={() => act.drop(s.text)} />
              </Box>
            ) : null}
          </Box>
        )
      })}
    </Box>
  )
}
