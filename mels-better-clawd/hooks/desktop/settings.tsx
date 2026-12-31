import { atom, update } from 'claude-code'
import type { EngineInterface, RenderInput } from 'claude-code'
import type { SettingsTab, BackdropName, ViewProfile } from '../../types'
import { live } from '../shared/live'
import { FIGURE_SPACE } from '../shared/state'
import { tuned } from '../shared/tuned'
import { profileOf } from '../shared/view'
import { readSudo } from '../shared/sudo'
import { SHOULD_KNOW, CONTEXT_SHOWN, setChoice } from '../shared/choices'
import { displayRows, flagRow, capital, SHORT_TABS, TABS } from '../shared/settings-rows'
import type { Section, SegCell, SettingRow } from '../shared/settings-rows'
import { plainSections } from './settings-cards'
import type { Action, Card, CardRow, Page } from './settings-cards'
import { drawCharSettings } from '../shared/settings-chars'
import { backdropNamed, backdropTitle, motionOf, BACKDROP_NAMES } from './backdrops'
import { backdropOf, setBackdrop, showBackdrop } from './view-hooks'
import { CARD } from './look'
import { buttonW, segSvg, SEG_H, NO_PLATE, switchSvg, SWITCH_BOX, SWITCH_H, SWITCH_LABEL, RULE } from './controls'

// The settings window on the desktop and mobile.

// the settings window's tab
const settingsTab = atom({ plugin: 'mels-better-clawd', key: 'settingsTab' } as const, 'progress' as SettingsTab)

// motion of the backdrop, and what the picture in use would do with it
const MOTION_SAYS = { interactive: 'moves and answers the pointer', animated: 'moves', still: 'has no motion' }
function motionRow($: EngineInterface, name: BackdropName): SettingRow {
  return flagRow($, 'motion', 'Animated and interactive', `${name === 'off' ? 'Lets a backdrop move and, where it can, answer the pointer' : `${backdropTitle(name)} ${MOTION_SAYS[motionOf(name)]}`}. Uses the graphics card; still under Reduce Motion and Performance mode`, !tuned().flags.plain && (name === 'off' || motionOf(name) !== 'still'), () => showBackdrop($).catch(() => {}))
}

// the Desktop tab
export async function appSections($: EngineInterface): Promise<Section[]> {
  const p: ViewProfile = await profileOf($, 'app')
  const backdrop = await backdropOf($)
  return displayRows($, 'app', p, (await readSudo($)) !== null, [
    {
      key: 'app-backdrop',
      title: 'Backdrop',
      about: 'A picture behind the window. Press to choose',
      cells: [{ key: 'app-backdrop-open', label: backdropTitle(backdrop), isPicked: true, pick: () => update($, settingsTab, () => 'backdrop' as const) }],
      extra: 1.15,
    },
    motionRow($, backdrop),
  ], [flagRow($, 'appShortReplies', 'Short replies', 'Asks Claude for the answer first and little else. Counts from your next message on')])
}

// the picture list, a row each; a press shows the picture at once, so the list is also the preview
export async function backdropSections($: EngineInterface): Promise<Section[]> {
  const current = await backdropOf($)
  const row = (name: BackdropName, title: string, about: string): SettingRow => ({
    key: `backdrop-${name}`,
    title,
    about,
    cells: [{ key: `backdrop-${name}-use`, label: name === current ? '✓ In use' : 'Use', isPicked: name === current, pick: () => setBackdrop($, name) }],
    extra: 1.15,
  })
  const made = (window: 'dark' | 'light') =>
    BACKDROP_NAMES.flatMap(name => {
      const picture = backdropNamed(name)
      return picture?.window === window ? [row(name, picture.title, `${picture.about}. ${capital(motionOf(name))}`)] : []
    })
  return [
    { head: 'Backdrop', rows: [row('off', 'Off', "The app's own look"), motionRow($, current)] },
    { head: 'Dark pictures', rows: made('dark') },
    { head: 'Light pictures: the app turns light with them', rows: made('light') },
  ]
}

// the first tab's rows that only the desktop has
export function desktopOnlyRows($: EngineInterface): SettingRow[] {
  const w = live.words
  return [
    { key: 'context', title: w.cx, about: w.cxd, isOn: live.isContextShown, press: () => setChoice($, CONTEXT_SHOWN, !live.isContextShown) },
    flagRow($, 'cache', 'Prompt cache', 'In the footer, how long the conversation stays cached; once it is cold, your next message costs more'),
    { key: SHOULD_KNOW, title: 'You should know', about: 'On long tasks, a second look at the conversation flags what you might miss; it counts toward your usage', isOn: live.isKnowOn, press: () => setChoice($, SHOULD_KNOW, !live.isKnowOn) },
  ]
}

// the app's own list says what the bar says already. From the next list on: one the app has shown stays till then
export function appListRow($: EngineInterface): SettingRow {
  return flagRow($, 'hideAppList', "Hide the app's task list", 'The bar shows the same steps. Counts from the next list on')
}

// whether the app draws a list to pick from. A phone may be sent an empty box for one, and a hook cannot tell
export const hasLists = (surface: string) => surface === 'desktop' || surface === 'vscode'

// the columns a pane needs for a model and an effort side by side
const PAIR_COLUMNS = 48
// a column of the pane in pixels, and the least width for a row's words beside its control
const COLUMN = 8
const WORDS_MIN = 120
// a card's padding and the room around it
const CARD_SIDES = 48

// the window on the desktop and mobile: a card for each group of rows, a row a title over its line, the control at the right as a picture under a Button.
// A surface without pictures draws the controls in characters
export async function drawDesktopSettings($: EngineInterface, e: RenderInput<'Pane'>, tab: SettingsTab, page: Page) {
  const t = $.ui.resolve(e)
  const { Box, Button, Text } = t
  const Svg = 'Svg' in t ? t.Svg : null
  if (!Svg) return drawCharSettings($, e, tab, TABS.app, plainSections(page), false)
  const Select = hasLists(e.surface) && 'Select' in t ? t.Select : null
  const w = live.words
  const paneW = e.props.bodyColumns * COLUMN
  const stateWord = (isOn: boolean) => (isOn ? w.enabled : w.disabled)
  // the cell a label needs, the same for all of a control so the track is even: the widest of their Buttons
  // `extra` widens the cells of a control of words (Next steps): the measure runs short of a wide word in some languages
  // and the desktop cuts it with an ellipsis. The seconds keep the measure alone, as they did in 2.1
  const segWOf = (cells: readonly { label: string }[], extra = 1) => Math.max(44, ...cells.map(c => Math.ceil(buttonW(`${FIGURE_SPACE}${c.label}${FIGURE_SPACE}`) * extra)))
  // one track cut into cells, the picked one raised. Dim while auto-close is off, still pressable: they wait for it
  const track = (cells: SegCell[], isLive: boolean, id: string, title: string, segW: number) => {
    return (
      <Box key={id} flexDirection="row" flexShrink={0}>
        {cells.map((c, i) => {
          // variant marks the picked one; plain draws it the same, the raised thumb under it shows it
          const marks = c.isPicked ? { variant: 'primary' as const } : {}
          const label = `${FIGURE_SPACE}${c.label}${FIGURE_SPACE}`
          return (
            <Box key={`seg-${c.key}`} flexShrink={0} justifyContent="center" alignItems="center">
              <Svg source={segSvg(segW, i, cells.length, c.isPicked, isLive)} alt={`${title}: ${c.label}`} width={segW} height={SEG_H} />
              <Box position="absolute" top={0} left={0} right={0} bottom={0} justifyContent="center" alignItems="center">
                <Button key={c.key} plain dimColor={!c.isPicked || !isLive} hover={NO_PLATE} {...marks} label={label} onPress={c.pick} />
              </Box>
            </Box>
          )
        })}
      </Box>
    )
  }
  // more cells than the pane is wide: a track under the other, so that none is out of reach
  const segment = (cells: SegCell[], isLive: boolean, id: string, title: string, extra = 1) => {
    const segW = segWOf(cells, extra)
    const most = Math.max(1, Math.floor((paneW - CARD_SIDES) / segW))
    if (id === 'tabs' || cells.length <= most) return track(cells, isLive, id, title, segW)
    const parts = Array.from({ length: Math.ceil(cells.length / most) }, (_, i) => cells.slice(i * most, (i + 1) * most))
    return (
      <Box key={id} flexDirection="column" flexShrink={0} gap={1}>
        {parts.map((part, i) => track(part, isLive, `${id}-${i}`, title, segW))}
      </Box>
    )
  }
  // a list to pick from, the recommended value said in it
  const list = (id: string, cells: SegCell[], advised: readonly string[] = []) =>
    Select && (
      <Select
        key={id}
        options={cells.map(c => ({ value: c.key, label: advised.includes(c.key) ? `${c.label} (recommended)` : c.label }))}
        value={cells.find(c => c.isPicked)?.key}
        onSelect={value => void cells.find(c => c.key === value)?.pick()}
      />
    )
  // the values of a row that is drawn as a list
  const listed = (r: SettingRow, advised: readonly string[]) => (!Select ? undefined : (r.choices?.cells ?? (r.cells?.some(c => advised.includes(c.key)) ? r.cells : undefined)))
  const control = (r: SettingRow, advised: readonly string[] = []) => {
    const picks = listed(r, advised)
    if (picks) return list(r.key, picks, advised)
    // one value is no track: the app's own button, which is also lighter than a picture under one (the backdrop list has 39)
    const only = r.cells?.length === 1 ? r.cells[0] : undefined
    if (only) return <Button key={only.key} label={only.label} {...(r.isLive === false ? { dimColor: true as const } : {})} onPress={only.pick} />
    if (r.cells) return segment(r.cells, r.isLive !== false, `cells-${r.key}`, r.title, r.extra)
    if (r.isOn === undefined) return null
    const press = () => r.press?.()
    // the picture says what the switch is and where it stands; the Button over it is blank
    return (
      <Box key={`switch-${r.key}`} flexShrink={0} justifyContent="center" alignItems="center">
        <Svg source={switchSvg(r.isOn, r.isLive !== false)} alt={`${r.title}: ${stateWord(r.isOn)}`} width={SWITCH_BOX} height={SWITCH_H} />
        <Box position="absolute" top={0} left={0} right={0} bottom={0} justifyContent="flex-end" alignItems="center">
          <Button key={r.key} plain hover={NO_PLATE} label={SWITCH_LABEL} onPress={press} />
        </Box>
      </Box>
    )
  }
  // a title over its line, the control at the right; a track that would leave the words a strip goes under them
  const line = (r: CardRow, advised: readonly string[] = []) => {
    const isUnder = r.cells !== undefined && !listed(r, advised) && paneW - CARD_SIDES - segWOf(r.cells, r.extra) * r.cells.length < WORDS_MIN
    const said = Select && r.choices ? r.choices.about : r.about
    return (
      <Box key={`row-${r.key}`} flexDirection={isUnder ? 'column' : 'row'} alignItems={isUnder ? 'flex-start' : 'center'} gap={isUnder ? 1 : 2}>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text dimColor={r.isLive === false}>{r.title}</Text>
          {said !== '' && (
            <Text dimColor size="footnote" wrap="wrap">
              {said}
            </Text>
          )}
          {r.note && (
            <Text color="warning" size="footnote" wrap="wrap">
              {r.note}
            </Text>
          )}
        </Box>
        {control(r, advised)}
      </Box>
    )
  }
  const button = (a: Action) => <Button key={a.key} label={a.label} onPress={a.press} />
  // the model and the effort: lists side by side where the pane has the room, else one under the other
  const pair = (rows: SettingRow[], advised: readonly string[]) => (
    <Box flexDirection={Select && e.props.bodyColumns >= PAIR_COLUMNS ? 'row' : 'column'} gap={Select ? 2 : 1} marginTop={1}>
      {rows.map(r => (
        <Box key={`pick-${r.key}`} flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text dimColor>{r.title}</Text>
          {Select ? list(r.key, r.cells ?? [], advised) : control(r)}
        </Box>
      ))}
    </Box>
  )
  const card = (c: Card) => (
    <Box key={`card-${tab}-${c.key}`} {...CARD} marginTop={1} paddingX={e.props.bodyColumns >= PAIR_COLUMNS ? 2 : 1}>
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={2}>
        <Text bold>{c.title}</Text>
        {(c.state || c.action) && (
          <Box flexDirection="row" alignItems="center" flexShrink={0} gap={1}>
            {c.state && (
              <Text color={c.state.isOn ? 'success' : 'warning'}>{c.state.text}</Text>
            )}
            {c.action && button(c.action)}
          </Box>
        )}
      </Box>
      {c.about && (
        <Text dimColor wrap="wrap">
          {c.about}
        </Text>
      )}
      {c.pair && c.pair.length > 0 && pair(c.pair, c.advised ?? [])}
      {c.advice && (
        <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={2} marginTop={1}>
          <Box flexDirection="column" flexShrink={1}>
            <Text color={c.advice.use ? 'suggestion' : 'success'} wrap="wrap">
              {c.advice.text}
            </Text>
            <Text dimColor wrap="wrap">
              {c.advice.why}
            </Text>
          </Box>
          {c.advice.use && button(c.advice.use)}
        </Box>
      )}
      {(c.notes ?? []).map((note, i) => (
        <Text key={`note-${i}`} color="warning" wrap="wrap">
          {note}
        </Text>
      ))}
      {c.rows.flatMap(r => [<Svg key={`rule-${r.key}`} source={RULE} alt="divider" height={13} />, line(r, c.advised)])}
    </Box>
  )
  // a pane too narrow for the tabs' names in full has the short ones
  const isShort = segWOf(TABS.app.map(([, label]) => ({ label })), 1.15) * TABS.app.length > paneW
  const tabCells: SegCell[] = TABS.app.map(([id, label]) => ({ key: `tab-${id}`, label: isShort ? (SHORT_TABS[id] ?? label) : label, isPicked: id === (tab === 'backdrop' ? 'app' : tab), pick: () => update($, settingsTab, () => id) }))
  return (
    <Box flexDirection="column">
      {segment(tabCells, true, 'tabs', 'Settings tab', 1.15)}
      {page.lead && (
        <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={2} marginTop={1}>
          <Text dimColor wrap="wrap">
            {page.lead.text}
          </Text>
          {page.lead.action && button(page.lead.action)}
        </Box>
      )}
      {page.cards.map(card)}
    </Box>
  )
}
