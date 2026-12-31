import { atom, read } from 'claude-code'
import type { EngineInterface, RenderInput, RenderElement, Next } from 'claude-code'
import { agentNumbers } from '../shared/agent-pane'
import { jobTitle } from '../shared/scout'
import { FIGURE_SPACE } from '../shared/state'
import { planWord, STATE_GLYPH } from '../shared/colour'
import { hasSection, percent, hasShareInPill } from '../shared/shown'
import { NO_NUMBERS, rowTargets, pressRow } from '../shared/agent-view'
import type { AgentView } from '../shared/agent-view'
import { columnsOf } from '../shared/columns'
import { sudoFigure, readSudo } from '../shared/sudo'
import { profileOf } from '../shared/view'
import { heldBy, foldPlan } from '../shared/runs'
import { settleBy, hasContent } from '../shared/redraw'
import { openSettings } from '../shared/settings-rows'
import { trackCells, sectionCells, stripCells, glide, stillPhase, GLIDE_MS } from './cells'
import { syncFrames } from './frames'
import { firstTintRead } from './tint'
import { term } from './live'
import { drawRow } from './frame'
import type { Card, Frame } from './frame'
import type { Plan } from '../../types'

// The band above the prompt on the terminal, and the footer's row.

const tick = atom({ plugin: 'mels-better-clawd', key: 'tick' } as const, 0)

// the drawing maps of what no bar holds any more
export function pruneTerminal(held: ReturnType<typeof heldBy>) {
  for (const map of [glide, stillPhase]) for (const id of map.keys()) if (!held.bars.has(id)) map.delete(id)
}

// no band is on screen: nothing is sent frames
export const dropBand = () => void (term.band = null)

export async function drawTerminalBand(
  $: EngineInterface,
  e: RenderInput<'AbovePrompt'> & { surface: 'terminal' },
  next: Next<'ui.render', RenderInput<'AbovePrompt'>>,
  parts: {
    list: readonly Plan[]
    line: RenderElement | null
    card: Card | null
    frame: Frame
    rowsOf: (p: Plan, now: number) => AgentView | null
    isFoldable: (p: Plan, now: number) => boolean
    close: (id: string) => Promise<unknown>
    // the terminal's profile shows agent rows
    hasRows: boolean
  },
) {
  const { list, line, card, frame, rowsOf, isFoldable, close, hasRows } = parts
  const { Box, Button, Text, Raster } = $.ui.resolve(e)
  await read($, tick)
  const now = await $.clock.now()
  await firstTintRead($, now, next.signal)
  const cols = frame.inner
  const hasClicks = e.viewport?.isFullscreen === true
  // where clicks land, a bar with agent strips gets a fold button before its ✕; every row keeps its cell, so the
  // rows still line up
  const hasFold = hasClicks && list.some(p => isFoldable(p, now))
  const rest = (hasClicks ? 15 : 13) + (hasFold ? 2 : 0)
  // in a narrow band the title gives way before the track: the track keeps 12 cells while the title shrinks, and
  // below 4 columns of title there is none (its cell and gap go to the track), so the row never runs past the band
  const fit = Math.min(Math.max(4, Math.min(Math.round(cols * 0.28), Math.max(...list.map(p => columnsOf(jobTitle(p)))))), cols - rest - 12)
  const titleW = fit >= 4 ? fit : 0
  const trackW = Math.max(4, Math.min(512, cols - titleW - rest + (titleW > 0 ? 0 : 1)))
  const under = titleW > 0 ? titleW + 3 : 2
  // the agent rows' gutter holds the row's number (the one /better-clawd-agent takes): a pressable one where clicks land, dim
  // text on the main screen, nothing below 32 columns where the row's own words come first; wide enough for the
  // largest number and a space
  const nums = agentNumbers(list)
  const gutter = cols >= 32 && nums.size > 0 ? Math.max(2, String(nums.size).length + 1) : 2
  const rowCols = Math.max(4, cols - gutter)
  const hasSections = cols >= 40
  // the share stands in the pill of a bar with a time to tell; a track too short for both keeps it here
  const isShareOut = trackW < 28 || list.some(p => !hasShareInPill(p, now))
  term.band = { requestId: e.requestId, W: trackW, S: rowCols, list, hasRows, hasSections }
  term.refusedAt = null
  term.refusedInRow = 0
  const tree = (
    <Box flexDirection="column">
      {list.map(p => {
        const v = rowsOf(p, now)
        const strips = v ? stripCells(v, NO_NUMBERS, rowCols, now) : []
        const targets = v ? rowTargets(v) : []
        const pct = percent(p, now)
        return (
          <Box key={`bar-${p.id}`} flexDirection="column">
            <Box flexDirection="row" gap={1}>
              <Text color={planWord(p)}>{STATE_GLYPH[p.state]}</Text>
              {titleW > 0 ? (
                <Box key={`title-${p.id}`} width={titleW} flexShrink={0}>
                  <Text wrap="truncate">{jobTitle(p)}</Text>
                </Box>
              ) : null}
              <Raster key={`track-${p.id}`} columns={trackW} rows={1} cells={trackCells(p, trackW, now)} />
              {isShareOut ? <Text dimColor>{trackW < 28 || !hasShareInPill(p, now) ? `${String(pct).padStart(3, FIGURE_SPACE)}%` : '    '}</Text> : null}
              {hasFold ? (
                <Box width={1} flexShrink={0}>
                  {isFoldable(p, now) ? <Button key={`fold-${p.id}`} plain dimColor label={p.isFolded ? '▸' : '▾'} onPress={() => foldPlan($, p.id)} /> : null}
                </Box>
              ) : null}
              {hasClicks ? <Button key={`close-${p.id}`} plain dimColor label="✕" onPress={() => close(p.id)} /> : null}
            </Box>
            {p.note && p.state !== 'running' ? (
              <Box marginLeft={under}>
                <Text color={planWord(p)} wrap="truncate">{p.note}</Text>
              </Box>
            ) : null}
            {hasSections && hasSection(p) ? (
              <Box flexDirection="row" height={1} flexShrink={0}>
                <Box width={gutter} flexShrink={0} />
                <Raster key={`section-${p.id}`} columns={rowCols} rows={1} cells={sectionCells(p, rowCols, now)} />
              </Box>
            ) : null}
            {strips.length > 0 ? (
              <Box flexDirection="column">
                {strips.map((r, i) => {
                  const target = targets[i] ?? null
                  const row = v?.rows[i]
                  const n = row?.kind === 'agent' && cols >= 32 ? nums.get(row.a.id) : undefined
                  // no Button over the row's cells (the terminal draws a label over them): the press is the number's
                  // own Button in the gutter, and a team header's arrow
                  const label = n !== undefined ? String(n) : row?.kind === 'team' ? '▸' : ''
                  const mark =
                    label === '' ? null : hasClicks && target ? (
                      <Button key={target.key} plain dimColor label={label} onPress={() => pressRow($, target.id)} />
                    ) : n !== undefined ? (
                      <Text dimColor>{label}</Text>
                    ) : null
                  return (
                    <Box key={`row-${p.id}-${r.key}`} flexDirection="row" height={1} flexShrink={0}>
                      <Box width={gutter} flexShrink={0}>
                        {mark}
                      </Box>
                      <Raster key={`strip-${p.id}-${r.key}`} columns={rowCols} rows={1} cells={r.cells} />
                    </Box>
                  )
                })}
              </Box>
            ) : null}
          </Box>
        )
      })}
      {line}
    </Box>
  )
  // the cells above start a glide where the bar moved; the frames that carry it start with them
  syncFrames($, now)
  // the engine keeps this tree, and a band folded and shown again mounts it anew, glide start and all (frames sent
  // while it was folded were refused): once the glides are over the band is drawn again standing, where they end
  const settleAt = Math.max(0, ...list.map(p => glide.get(p.id)).map(g => (g && g.from !== g.to ? g.at + GLIDE_MS + 100 : 0)))
  if (settleAt > 0) settleBy($, settleAt + 50, now)
  // what the host and the plugins after this one draw here stays, under the bars, next to the prompt (issue #15).
  // Asked last: a slow hook below would otherwise let an older draw set the band after a newer one
  const below = await next(e)
  // the gap only over something that shows; the drawing itself is never left out
  const drawn = drawRow($, e, frame, tree, card)
  return below ? (
    <Box flexDirection="column" gap={hasContent(below) ? 1 : 0}>
      {drawn}
      {below}
    </Box>
  ) : (
    drawn
  )
}

// the footer's row on the terminal: sudo and, in fullscreen, the ⚙
export async function drawTerminalFooter($: EngineInterface, e: RenderInput<'SessionMode'>, next: Next<'ui.render', RenderInput<'SessionMode'>>) {
  const profile = await profileOf($, 'terminal')
  const root = profile.sudo ? sudoFigure(await readSudo($)) : null
  const { Box, Button, Text } = $.ui.resolve(e)
  // other mods add their labels to modes beneath us; keep them
  const below = await next(e)
  // a click reaches the ⚙ in fullscreen alone
  const hasGear = e.viewport?.isFullscreen === true
  if (!root && !hasGear) return below
  return (
    <Box flexDirection="row" alignItems="center" gap={1}>
      {root ? (
        <Text key="sudo" color={root.color} dimColor={root.color === undefined}>
          {root.text}
        </Text>
      ) : null}
      {hasGear ? <Button key="settings" plain dimColor label="⚙" onPress={() => openSettings($, 16)} /> : null}
      {below}
    </Box>
  )
}

// on the terminal the buttons beside the prompt float on the footer's row: the cells the sudo figure drawn there takes
export async function footerCells($: EngineInterface) {
  const profile = await profileOf($, 'terminal')
  const root = profile.sudo ? sudoFigure(await readSudo($)) : null
  return root ? columnsOf(root.text) + 1 : 0
}
