import type { EngineInterface } from 'claude-code'

import { clean } from '../shared/agents'
import { formatTokens } from '../shared/rows'
import { MODEL_WORD, familyOf, modelName } from '../shared/models'
import type { CtxBreakdown, CtxGroup } from '../../types'
import { ctxMainLine, ctxShare } from './context'
import type { CtxAgentRow, CtxReading } from './context'
import { EDGE } from './look'
import { openAgent } from './open-agent'

// The Context pane: the session's tokens against its auto-compact window, what /context tells of them (the categories, then
// the lists behind them, folded until pressed), and each live agent's tokens and share. Readings and rows come from the
// caller. The bar is made of Boxes, not a picture, and a folded list is not drawn, so the pane stays light.

// what an open list draws at most; the rest are counted
const LISTED = 40

export type CtxPane = {
  reading: CtxReading | null
  rows: readonly CtxAgentRow[]
  breakdown: CtxBreakdown | null
  open: readonly string[]
  shade: 'light' | 'dark'
  refresh: () => Promise<unknown>
  toggle: (key: string) => Promise<unknown>
}

export async function renderContextPane($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], { reading, rows, breakdown: b, open, shade, refresh, toggle }: CtxPane) {
  const { Box, Button, Text } = $.ui.resolve(e)
  // the bar's pieces; tools on demand stand outside the window and have none
  const inside = b ? b.rows.filter(r => r.kind !== 'deferred' && r.kind !== 'free' && r.tokens > 0) : []
  // a Box takes a whole percent alone, so a small piece still gets one
  const whole = Math.max(1, b?.max ?? 0, inside.reduce((n, r) => n + r.tokens, 0))
  const pieces = inside.map(r => ({ color: r.color, width: `${Math.max(1, Math.floor((r.tokens / whole) * 100))}%` }))
  const figures = (tokens: number, share: string) => (
    <Box flexDirection="row" flexShrink={0} gap={1}>
      <Text tabular>{formatTokens(tokens)}</Text>
      <Box width={6} justifyContent="flex-end">
        <Text dimColor tabular>{share}</Text>
      </Box>
    </Box>
  )
  const list = (g: CtxGroup) => {
    const isOpen = open.includes(g.key)
    return (
      <Box key={`ctx-${g.key}`} flexDirection="column">
        <Box flexDirection="row" alignItems="center" gap={1}>
          {g.items.length > 0 ? <Button key={`ctx-list-${g.key}`} plain label={`${isOpen ? '⌄' : '›'} ${g.title}`} onPress={() => toggle(g.key)} /> : <Text>{g.title}</Text>}
          <Text dimColor size="footnote">{String(g.count)}</Text>
          <Box flexGrow={1} />
          {figures(g.tokens, ctxShare(g.tokens, b?.max ?? 0))}
        </Box>
        {isOpen ? (
          <Box flexDirection="column" paddingLeft={2}>
            {g.items.slice(0, LISTED).map((x, i) => (
              <Box key={`ctx-${g.key}-${i}`} flexDirection="row" alignItems="center" gap={1}>
                <Box flexShrink={1} minWidth={0}>
                  <Text size="footnote" wrap="truncate">{clean(x.name)}</Text>
                </Box>
                {x.note ? (
                  <Box flexShrink={2} minWidth={0}>
                    <Text dimColor size="footnote" wrap="truncate">{clean(x.note)}</Text>
                  </Box>
                ) : null}
                <Box flexGrow={1} />
                <Text dimColor size="footnote" tabular>{formatTokens(x.tokens)}</Text>
              </Box>
            ))}
            {g.items.length > LISTED ? <Text dimColor size="footnote">{`${g.items.length - LISTED} more, ${formatTokens(g.items.slice(LISTED).reduce((n, x) => n + x.tokens, 0))}`}</Text> : null}
          </Box>
        ) : null}
      </Box>
    )
  }
  return (
    <Box flexDirection="column">
      <Text bold>Session</Text>
      <Text>{ctxMainLine(reading ?? {})}</Text>
      {b ? (
        <Box flexDirection="column" gap="xs">
          <Text dimColor wrap="wrap">{`${b.model} · ${b.compact}`}</Text>
          <Box flexDirection="row" height={0.5} marginTop={1} backgroundColor={EDGE}>
            {pieces.map((r, i) => (
              <Box key={`piece-${i}`} width={r.width} height={0.5} backgroundColor={r.color} />
            ))}
          </Box>
          <Box flexDirection="column" marginTop={1}>
            {b.rows.map((r, i) => (
              <Box key={`cat-${i}`} flexDirection="row" alignItems="center" gap={1}>
                <Box width={2} flexShrink={0}>
                  <Text color={r.color}>{r.kind === 'free' || r.kind === 'deferred' ? '○' : '●'}</Text>
                </Box>
                <Text dimColor={r.kind !== 'used'} wrap="truncate">{r.name}</Text>
                <Box flexGrow={1} />
                {figures(r.tokens, r.kind === 'deferred' ? '' : ctxShare(r.tokens, b.max))}
              </Box>
            ))}
          </Box>
          <Box flexDirection="row" alignItems="center" gap={1}>
            <Text dimColor size="footnote" wrap="wrap">{b.state === 'exact' ? 'Counted as /context counts it' : b.state === 'counting' ? 'Estimates, counting exactly…' : 'Estimates: the exact count did not come through'}</Text>
            <Box flexGrow={1} />
            {b.state === 'counting' ? null : <Button key="ctx-refresh" plain dimColor label="↻ Count again" onPress={refresh} />}
          </Box>
          <Box flexDirection="column" marginTop={1} gap="xs">
            {b.groups.map(list)}
          </Box>
        </Box>
      ) : (
        // the pane outlasts a /clear, which takes the counts away
        <Box flexDirection="row">
          <Button key="ctx-refresh" plain dimColor label="↻ Count by category" onPress={refresh} />
        </Box>
      )}
      <Box flexDirection="column" marginTop={1}>
        <Text bold>Agents · context in use</Text>
        {rows.length === 0 ? (
          <Text dimColor>No agents running</Text>
        ) : (
          rows.map(r => {
            const family = familyOf(r.model)
            const words = `${clean(r.name)} · ${r.tokens}${r.share ? ` · ${r.share}` : ''}`
            return (
              <Box key={`line-${r.id}`} flexDirection="row">
                <Button key={`agent-${r.id}`} plain label={words} onPress={() => openAgent($, r.id)}>
                  {r.model && family ? <Text color={MODEL_WORD[shade][family]}>{`● ${modelName(r.model)} · `}</Text> : null}
                  <Text color={r.level === 'red' ? 'red' : r.level === 'amber' ? 'yellow' : undefined}>{words}</Text>
                </Button>
              </Box>
            )
          })
        )}
      </Box>
    </Box>
  )
}
