// The Next steps card as the desktop app draws it. What its buttons do is shared (shared/next-card.tsx).
import type { EngineInterface } from 'claude-code'
import { cardPresses } from '../shared/next-card'
import type { Card, CardActions } from '../shared/next-card'
import type { Suggestion } from '../shared/next-steps'
import { tuned } from '../shared/tuned'
import { CARD, PICKED, PICKED_EDGE } from './look'

// the columns from which Send and Side chat stand on the row, and the head says what a press does
const WIDE = 72

export function drawNextCard($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], card: Card, columns: number, act: CardActions) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const { nextActions: hasActions, sideChat: hasSide } = tuned().flags
  const isWide = columns >= WIDE
  // a row wraps, so its words always show whole
  const { draft, send, aside, add, agent, copy } = cardPresses($, act, () => true)
  const quick = (s: Suggestion, i: number) => [
    <Button key={`next-${i + 1}-send`} {...(s.isRecommended ? { variant: 'primary' as const } : {})} label="Send" onPress={() => send(s.text)} />,
    ...(hasSide ? [<Button key={`next-${i + 1}-side`} plain dimColor label="Side chat" onPress={() => aside(s.text)} />] : []),
  ]
  return (
    <Box key="next" {...CARD} paddingX={isWide ? 2 : 1} gap="xs">
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Text weight="semibold">Next steps</Text>
        {isWide ? <Text dimColor size="footnote" wrap="truncate">Pick one to put it in the message box</Text> : null}
        <Box flexGrow={1} />
        {hasActions ? <Button key="next-more" plain dimColor label={card.isBusy ? 'Thinking…' : '↻ Other ideas'} onPress={() => act.more()} /> : null}
        <Button key="next-0" plain dimColor hotkey="0" label="Dismiss" onPress={() => act.away()} />
      </Box>
      {card.items.map((s, i) => {
        const isOpen = hasActions && card.open === s.text
        return (
          <Box key={`next-row-${i + 1}`} flexDirection="column" gap="xs" paddingX={1} paddingY="xs" borderStyle="round" borderColor={s.isRecommended ? PICKED_EDGE : '#0000'} {...(s.isRecommended ? { backgroundColor: PICKED } : {})}>
            <Box flexDirection="row" alignItems="center" gap={1}>
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Button key={`next-${i + 1}`} plain hotkey={String(i + 1)} label={s.text} onPress={() => draft(s.text)}>
                  <Box flexDirection="column">
                    <Text wrap="wrap" dimColor={card.isBusy === true}>{s.text}</Text>
                    {s.isRecommended ? <Text size="caption" color="suggestion">Recommended</Text> : null}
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
                  <Button key={`next-${i + 1}-menu`} plain dimColor label={isOpen ? '⌃' : '⋯'} onPress={() => act.toggle(s.text)} />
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
