import type { EngineInterface } from 'claude-code'
import { cardPresses } from '../shared/next-card'
import type { Card as Held, CardActions } from '../shared/next-card'
import type { Suggestion } from '../shared/next-steps'
import { columnsOf } from '../shared/columns'
import { tuned } from '../shared/tuned'
import type { Above, Card } from './frame'

// The next-steps card on the terminal: a row for each suggestion and no more. Its title, Other ideas and dismiss stand on
// the frame's line above them (frame.tsx).

const MARK = ' Recommended'

// cut to `w` columns
function cut(s: string, w: number) {
  if (columnsOf(s) <= w) return s
  let out = ''
  for (const ch of s) {
    if (columnsOf(out + ch) > w - 1) break
    out += ch
  }
  return `${out.trimEnd()}…`
}

export function drawNext($: EngineInterface, e: Above, card: Held, columns: number, act: CardActions): Card {
  const { Box, Button, Text } = $.ui.resolve(e)
  const { nextActions: hasActions, sideChat: hasSide } = tuned().flags
  const isWide = columns >= 76
  // the digit and its colon before the words; "send  side  ⋯" with its gaps after them
  const room = Math.max(8, columns - 3 - (hasActions ? 3 + (isWide ? (hasSide ? 12 : 6) : 0) : 0))
  // on a narrow band the mark stands only where it cuts no words: the first row is the recommended one anyway
  const isMarked = (s: Suggestion) => s.isRecommended && (isWide || columnsOf(s.text) + MARK.length <= room)
  const rowText = (s: Suggestion) => cut(s.text, isMarked(s) ? room - MARK.length : room)
  const clipped = new Set(card.items.filter(s => rowText(s) !== s.text).map(s => s.text))
  const { draft, send, aside, add, agent, copy } = cardPresses($, act, text => card.open === text || !clipped.has(text))
  const quick = (s: Suggestion, n: number) => [
    <Button key={`next-${n}-send`} plain dimColor label="send" onPress={() => send(s.text)} />,
    ...(hasSide ? [<Button key={`next-${n}-side`} plain dimColor label="side" onPress={() => aside(s.text)} />] : []),
  ]
  const rows = (
    <Box key="next" flexDirection="column">
      {card.items.map((s, i) => {
        const n = i + 1
        const text = rowText(s)
        const isOpen = hasActions && card.open === s.text
        return (
          <Box key={`next-row-${n}`} flexDirection="column">
            <Box flexDirection="row" gap={2} height={1}>
              <Box flexGrow={1} flexShrink={1}>
                <Button key={`next-${n}`} plain hotkey={String(n)} label={text} onPress={() => draft(s.text)}>
                  {text}
                  {isMarked(s) ? <Text dimColor>{MARK}</Text> : null}
                </Button>
              </Box>
              {hasActions && isWide ? quick(s, n) : null}
              {hasActions ? <Button key={`next-${n}-menu`} plain dimColor label={isOpen ? '⌃' : '⋯'} onPress={() => act.toggle(s.text)} /> : null}
            </Box>
            {isOpen && text !== s.text ? (
              <Box marginLeft={3}>
                <Text wrap="wrap">{s.text}</Text>
              </Box>
            ) : null}
            {isOpen ? (
              <Box flexDirection="row" flexWrap="wrap" columnGap={2} marginLeft={3}>
                {isWide ? null : quick(s, n)}
                <Button key={`next-${n}-add`} plain dimColor label="add to box" onPress={() => add(s.text)} />
                <Button key={`next-${n}-agent`} plain dimColor label="give to an agent" onPress={() => agent(s.text)} />
                <Button key={`next-${n}-copy`} plain dimColor label="copy" onPress={press => copy(s.text, press)} />
                <Button key={`next-${n}-drop`} plain dimColor label="remove" onPress={() => act.drop(s.text)} />
              </Box>
            ) : null}
          </Box>
        )
      })}
    </Box>
  )
  const buttons = [
    ...(hasActions ? [<Button key="next-more" plain dimColor label={card.isBusy ? 'thinking…' : columns >= 44 ? '↻ other ideas' : '↻'} onPress={() => act.more()} />] : []),
    <Button key="next-0" plain dimColor hotkey="0" label="dismiss" onPress={() => act.away()} />,
  ]
  return { head: { title: '✦ Next steps', buttons }, rows }
}
