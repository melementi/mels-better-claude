import { atom, read } from 'claude-code'
import type { EngineInterface, RenderInput, RenderElement, Next } from 'claude-code'
import { agentNumbers } from '../shared/agent-pane'
import { elapsed } from '../shared/rows'
import { jobTitle, nowText } from '../shared/scout'
import type { Plan, CacheFigure } from '../../types'
import type { CtxReading } from './context'
import { twinkles, FIGURE_SPACE } from '../shared/state'
import { planColor, STATE_GLYPH } from '../shared/colour'
import { PLAN_ID, atHead } from '../shared/plan-model'
import { plural, hasSection, percent, leftLabel, stripAlt, countsText, timesAlt } from '../shared/shown'
import { rowTargets } from '../shared/agent-view'
import type { AgentView } from '../shared/agent-view'
import { heldBy, foldPlan } from '../shared/runs'
import { settleBy, hasContent } from '../shared/redraw'
import { lastHead, waveFrom, drawn, trackSvg, TRACK_H } from './track'
import { lastStrip, drawnRows, stripsSvg, sectionSvg, STRIP_STYLE, STRIP_STILL } from './strips'
import { liveSource } from './svg-text'
import { openAgent, openRest } from './open-agent'
import { openPlan } from './native-pane'
import { CLOSE } from './look'
import { APP_SIDE, COLUMN, MARGIN, hug } from './margins'
import { NO_PLATE, ROW_LABEL, foldChip, FOLD_W, FOLD_H } from './controls'

// The band above the prompt on the desktop and mobile.

const tick = atom({ plugin: 'mels-better-clawd', key: 'tick' } as const, 0)
// the footer's figures (hooks/desktop/context-bar.tsx writes them)
const context = atom({ plugin: 'mels-better-clawd', key: 'context' } as const, null as CtxReading | null)
const cache = atom({ plugin: 'mels-better-clawd', key: 'cache' } as const, null as CacheFigure | null)

// the desktop's pictures, drawn to fill the width they are given, not to stand in the middle of it. In the hover frame, a
// page of its own, a track also takes the page's width
const stretched = (svg: string, isPage = false) =>
  svg.replace(/^<svg [^>]*>/, open => (isPage ? open.replace(/ width="[^"]*"/, ' width="100%"') : open).replace(/>$/, ' preserveAspectRatio="none">'))

// one row's picture
const rowPicture = (w: number, h: number, body: string, isDesktop: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"${isDesktop ? ` viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"` : ''}>${body}</svg>`

// the drawing maps of what no bar or agent holds any more
export function pruneDesktop(held: ReturnType<typeof heldBy>) {
  for (const map of [lastHead, waveFrom, drawn]) for (const id of map.keys()) if (!held.bars.has(id)) map.delete(id)
  for (const map of [lastStrip, drawnRows]) for (const id of map.keys()) if (!held.agents.has(id)) map.delete(id)
}

// what the hook in register.tsx settled before the app's own drawing: the bars to show, the card under them, what a
// bar's agent rows are under this screen's profile, and what its ✕ does
type BandParts = {
  list: readonly Plan[]
  card: RenderElement | null
  rowsOf: (p: Plan, now: number) => AgentView | null
  isFoldable: (p: Plan, now: number) => boolean
  close: (id: string) => Promise<unknown>
}

// the band on the desktop and mobile: the bars as pictures, or in characters where the surface draws none
export async function drawDesktopBand($: EngineInterface, e: RenderInput<'AbovePrompt'>, next: Next<'ui.render', RenderInput<'AbovePrompt'>>, { list, card, rowsOf, isFoldable, close }: BandParts) {
  const t = $.ui.resolve(e)
  const { Box, Button, Text } = t
  const Svg = 'Svg' in t ? t.Svg : null
  const columns = e.props.bodyColumns || 100
  // the desktop counts whole columns, so the band is up to a column wider than they say, and drawn into the app's padding
  const isDesktop = e.surface === 'desktop'
  const total = Math.max(320, isDesktop ? Math.round((columns + 0.5) * COLUMN + 2 * (APP_SIDE - MARGIN)) : columns * 8)
  // a bar is a line of words (its title, its counts, the share, its buttons) with the track under it, as wide as the
  // band. The desktop cuts a picture at its box's edge (max-width: 100%), so there it asks for a little more than the
  // band can have and always ends at the right margin; `stretched` takes up the few px between. Elsewhere it stays short
  await read($, tick)
  // read for their redraws only: a footer figure changing asks the whole session to draw again, and a band that read
  // nothing changed is handed back as it was last drawn. Rebuilt from that very source, a picture starts its glide
  // over (the pill went back to where it set off and slid again), and its clocks and stream run from the old time
  await read($, context)
  await read($, cache)
  const now = await $.clock.now()
  // a bar with agent strips gets a fold chevron before its ✕ (up folds, down shows), in a cell every row keeps so
  // the rows line up; wide enough for the desktop's own button, which a narrower cell squeezes to a dot
  const hasFold = list.some(p => isFoldable(p, now))
  const trackW = isDesktop ? Math.min(2600, total) : Math.min(1600, total - 12)
  const pictureW = isDesktop ? Math.ceil(total * 1.05) : trackW
  const fill = (svg: string, isPage = false) => (isDesktop ? stretched(svg, isPage) : svg)
  const toEdge = isDesktop ? { right: 0 } : {}
  // a hairline between task bars, so each bar and its agent strips read as one group
  const divider = rowPicture(total, 1, `<rect width="${total}" height="1" fill="#808080" fill-opacity=".22"/>`, isDesktop)

  const bars = (
    <Box flexDirection="column" gap={1}>
      {list.flatMap((p, i) => {
        const v = rowsOf(p, now)
        const track = trackSvg(p, trackW, now)
        const rows = v && Svg ? stripsSvg(v, agentNumbers(list), trackW, now) : []
        const targets = v ? rowTargets(v) : []
        // a glide (as good as over at PICTURE_STAND_MS) or a strip's morph still running is drawn once more when it
        // is over, standing: timed from the move, not from this draw, so a draw late in the glide does not hold the
        // gliding picture on any longer. Each end on its own, the first one first: a strip's later morph does not
        // hold a glide on. A few ms past the end, so the draw it brings finds it over
        for (const end of [drawn.get(p.id)?.glideUntil ?? 0, ...rows.map(r => r.until)]) if (end > 0) settleBy($, end + 5, now)
        const hover = liveSource(fill(track.overlay, true), now)
        const section = Svg && hasSection(p) ? sectionSvg(p, trackW, now) : null
        const strips = Svg
          ? rows.map((r, i) => {
              const target = targets[i] ?? null
              const rest = r.key === '+' ? v?.hidden[0] : undefined
              const press = target ? { key: target.key, open: () => openAgent($, target.id) } : rest ? { key: `more-${p.id}`, open: () => openRest($, rest.id, e.surface === 'desktop') } : null
              const picture = (
                <Svg
                  key={`strip-${p.id}-${r.key}`}
                  source={liveSource(rowPicture(trackW, r.height, `${twinkles() ? STRIP_STYLE : STRIP_STILL}${r.html}`, isDesktop), now)}
                  alt={stripAlt(p, r.key, now, v?.hidden.length ?? 0)}
                  width={pictureW}
                  height={r.height}
                />
              )
              // a blank Button over the picture takes the press (the fold chip's way); figure spaces make it as wide as the row
              return press ? (
                <Box key={`row-${p.id}-${r.key}`} flexShrink={0}>
                  {picture}
                  <Box position="absolute" top={0} left={0} right={0} bottom={0} justifyContent="center" alignItems="center">
                    <Button key={press.key} plain hover={NO_PLATE} label={ROW_LABEL(trackW)} onPress={press.open} />
                  </Box>
                </Box>
              ) : (
                picture
              )
            })
          : []
        const agentsAlt = isFoldable(p, now) ? `; agents: ${(p.agents ?? []).map(a => `${a.title} ${a.state}`).join(', ')}` : ''
        const line = i > 0 && Svg ? [<Svg key={`div-${p.id}`} source={divider} alt="divider" width={isDesktop ? pictureW : total} height={1} />] : []
        const w = atHead(p)
        const pct = percent(p, now)
        const left = leftLabel(p, now)
        const color = planColor(p)
        const stageName = p.stages[w.stage]?.name ?? ''
        // the colour and the icon say a bar failed or waits on the person; the words say it too, note or not
        const failedAt = p.stages.flatMap(s => s.steps).find(st => st.status === 'error')?.title
        const stateAlt = p.state === 'needs_input' ? 'waiting for your answer, ' : p.state === 'error' ? `failed${failedAt ? ` at ${failedAt}` : ''}, ` : ''
        const alt =
          p.state === 'done'
            ? `${jobTitle(p)}: done, ${plural(w.total, 'step')}${p.endedAt ? ` in ${elapsed(p.endedAt - p.startedAt)}` : ''}`
            : `${jobTitle(p)}: ${stateAlt}${stageName}, step ${w.step} of ${w.stageSize}, ${pct}%${left ? `, about ${left.replace('~', '')}` : ''}${p.note ? ` — ${p.note}` : ''}${agentsAlt}`
        const bar = `${'━'.repeat(Math.round(pct / 4))}${'─'.repeat(25 - Math.round(pct / 4))}`

        return [
          ...line,
          <Box key={`bar-${p.id}`} flexDirection="column">
            <Box flexDirection="row" alignItems="center" gap={1}>
              <Text color={color}>{STATE_GLYPH[p.state]}</Text>
              {p.id === PLAN_ID && e.surface === 'desktop' ? (
                <Box flexShrink={1} minWidth={0}>
                  <Button key="plan-open" plain label={jobTitle(p)} onPress={() => openPlan($)} />
                </Box>
              ) : (
                <Text wrap="truncate">{jobTitle(p)}</Text>
              )}
              {total >= 480 ? (
                <Box flexShrink={0}>
                  <Text dimColor>{countsText(p)}</Text>
                </Box>
              ) : null}
              <Box flexGrow={1} />
              {Svg && left !== '' ? null : (
                <Box flexShrink={0}>
                  <Text dimColor>{`${String(pct).padStart(3, FIGURE_SPACE)}%`}</Text>
                </Box>
              )}
              {hasFold ? (
                <Box width={5} flexShrink={0}>
                  {isFoldable(p, now) ? (
                    Svg ? (
                      <Box key={`foldchip-${p.id}`} width={5} height={1} justifyContent="center" alignItems="center">
                        <Svg source={foldChip(!!p.isFolded)} alt={p.isFolded ? 'show the agents' : 'fold the agents'} width={FOLD_W} height={FOLD_H} />
                        <Box position="absolute" top={0} left={0} right={0} bottom={0} justifyContent="center" alignItems="center">
                          <Button key={`fold-${p.id}`} plain label={'  '} onPress={() => foldPlan($, p.id)} />
                        </Box>
                      </Box>
                    ) : (
                      <Button key={`fold-${p.id}`} plain dimColor label={p.isFolded ? '⌄' : '⌃'} onPress={() => foldPlan($, p.id)} />
                    )
                  ) : null}
                </Box>
              ) : null}
              {isDesktop ? (
                // a Box in it makes the button as big as what it holds, so the ✕ ends where the bar does
                <Button key={`close-${p.id}`} plain label="✕" onPress={() => close(p.id)}>
                  <Box paddingLeft={1.5}>
                    <Text color={CLOSE}>✕</Text>
                  </Box>
                </Button>
              ) : (
                <Button key={`close-${p.id}`} plain dimColor label="✕" onPress={() => close(p.id)} />
              )}
            </Box>
            {Svg ? (
              <Box flexDirection="column" flexShrink={0}>
                <Box key={`track-${p.id}`}>
                  <Svg source={liveSource(fill(track.base), now)} alt={alt} width={pictureW} height={TRACK_H} />
                  {track.clock ? (
                    // the pill's clock, shown by the desktop's own hover of this keyed Box: the pointer over the frame
                    // below is over the Box too. Under the frame, so the checkpoint tips still take the pointer; not
                    // placed itself, or the desktop would lift it out as a hover card
                    <Box position="absolute" top={0} left={0} {...toEdge}>
                      <Box display="none" {...(isDesktop ? { width: '100%' as const } : {})} hover={{ display: 'flex' }}>
                        <Svg source={liveSource(fill(track.clock), now)} alt={`${jobTitle(p)} has run for ${elapsed(now - p.startedAt)}`} width={pictureW} height={TRACK_H} />
                      </Box>
                    </Box>
                  ) : null}
                  <Box position="absolute" top={0} left={0} {...toEdge}>
                    <Svg source={hover} alt={timesAlt(p)} width={pictureW} height={TRACK_H} isInteractive />
                  </Box>
                </Box>
                {section ? (
                  <Svg
                    key={`section-${p.id}`}
                    source={rowPicture(trackW, section.height, `${STRIP_STILL}${section.html}`, isDesktop)}
                    alt={`now: ${nowText(p)}`}
                    width={pictureW}
                    height={section.height}
                  />
                ) : null}
                {strips}
              </Box>
            ) : (
              <Box flexDirection="column">
                <Text>
                  <Text color={color}>{bar.replace(/─/g, '')}</Text>
                  <Text dimColor>{bar.replace(/━/g, '')}</Text>
                  <Text color={color}>{` ${left || `${stageName} ${w.step}/${w.stageSize}`}`}</Text>
                </Text>
                {hasSection(p) ? <Text dimColor wrap="truncate">{`▸ ${nowText(p)}`}</Text> : null}
              </Box>
            )}
          </Box>,
        ]
      })}
    </Box>
  )
  const under = await next(e)
  // an empty drawing is left out on the desktop: it would only add room under the band
  const below = !isDesktop || hasContent(under, true) ? under : null
  const all =
    below || card ? (
      <Box flexDirection="column" gap={card || hasContent(below, isDesktop) ? 1 : 0}>
        {bars}
        {card}
        {below}
      </Box>
    ) : (
      bars
    )
  return hug($, e, all, true)
}
