import { atom, update } from 'claude-code'
import type { EngineInterface, RenderInput } from 'claude-code'
import type { SettingsTab } from '../../types'
import { live } from './live'
import { columnsOf } from './columns'
import { SHORT_TABS } from './settings-rows'
import type { Section, SegCell, SettingRow } from './settings-rows'

// The settings window drawn in characters.

const settingsTab = atom({ plugin: 'mels-better-clawd', key: 'settingsTab' } as const, 'progress' as SettingsTab)

// the least columns for a row's line beside its title and a switch. With fewer, every line goes under its title
const LINE_MIN = 40
const TITLE_MAX = 28
// how the main screen is used, where nothing takes a click
const KEYS = 'Tab next, Enter press, Esc close'

// the window in characters: a row's title, its line and its control side by side, or on a narrow pane the line under the
// title. A line that is too long wraps: nothing is cut. The terminal's (isTerminal: it has the keys and the focus ring,
// which starts on the tab), and a surface's without pictures
export function drawCharSettings($: EngineInterface, e: RenderInput<'Pane'>, tab: SettingsTab, sections: Section[], isTerminal: boolean) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const w = live.words
  const paneCells = e.props.bodyColumns
  const stateWord = (isOn: boolean) => (isOn ? w.enabled : w.disabled)
  // the switch reads ━━● On / ●━━ Off, the word padded so the brackets line up
  const wordCells = Math.max(columnsOf(w.enabled), columnsOf(w.disabled))
  // a switch is [ ━━● On ], a cell [ 30 s ]
  const switchCells = wordCells + 8
  const cellsWide = (cells: SegCell[]) => cells.reduce((n, c) => n + columnsOf(c.label) + 4, 0)
  const inset = (r: SettingRow) => (r.isUnder ? 2 : 0)
  const rows = sections.flatMap(sec => sec.rows)
  const titleCells = Math.min(TITLE_MAX, Math.max(0, ...rows.map(r => columnsOf(r.title) + inset(r))) + 2)
  const widest = Math.max(switchCells, ...rows.map(r => (r.isWide || !r.cells ? 0 : cellsWide(r.cells))))
  const isNarrow = paneCells < titleCells + 2 + Math.max(LINE_MIN + switchCells, LINE_MIN / 2 + widest)
  // the seconds: [ 10 s ][ 30 s ]..., the picked one in the accent colour and the others dim, so that it does not take a
  // colour to tell them apart. The terminal draws a dim Button grey whatever its variant
  const segment = (cells: SegCell[], id: string, room: number, isMore = false) => {
    // a value that a press moves on, or a pane too narrow for the cells in a row: the picked one alone, with a sign for
    // the next
    const at = cells.findIndex(c => c.isPicked)
    const now = cells[at]
    if (now && isMore) return <Button key={now.key} variant="primary" label={`${now.label} ›`} onPress={now.pick} />
    const brief = cells.map(c => ({ ...c, label: c.short ?? c.label }))
    if (now && cells.length > 1 && cellsWide(brief) > room)
      return <Button key={`${id}-next`} variant="primary" label={`${now.label} ›`} onPress={() => cells[(at + 1) % cells.length]?.pick()} />
    return (
      <Box key={id} flexDirection="row" flexShrink={0}>
        {(cellsWide(cells) > room ? brief : cells).map(c => (
          <Button key={c.key} dimColor={at >= 0 && !c.isPicked} {...(c.isPicked ? { variant: 'primary' as const } : {})} label={c.label} onPress={c.pick} />
        ))}
      </Box>
    )
  }
  const control = (r: SettingRow) => {
    if (r.cells) return segment(r.cells, `cells-${r.key}`, paneCells - inset(r), r.choices !== undefined)
    if (r.isOn === undefined) return null
    // the children are drawn, ━━● On: no label, which would be drawn instead
    return (
      <Button key={r.key} onPress={() => r.press?.()}>
        <Text color={r.isOn && r.isLive !== false ? 'suggestion' : undefined} dimColor={!r.isOn || r.isLive === false}>
          {r.isOn ? '━━●' : '●━━'}
        </Text>
        {` ${stateWord(r.isOn)}${' '.repeat(wordCells - columnsOf(stateWord(r.isOn)))}`}
      </Button>
    )
  }
  const title = (r: SettingRow) => (
    <Text dimColor={r.isLive === false} wrap="wrap">
      {r.title}
    </Text>
  )
  // a row's line, or while it waits for another what it waits for
  const about = (r: SettingRow) => {
    const said = r.isLive === false ? (r.waits ?? r.about) : r.about
    return said === '' ? null : (
      <Text dimColor wrap="wrap">
        {said}
      </Text>
    )
  }
  const controlCells = (r: SettingRow) => (r.cells ? cellsWide(r.cells) : r.isOn === undefined ? 0 : switchCells)
  // a control beside its title, the line under both; one so wide that the title would be cut goes under it
  const stacked = (r: SettingRow) => {
    const hasRoom = inset(r) + columnsOf(r.title) + 1 + controlCells(r) <= paneCells
    return (
      <Box key={`row-${r.key}`} flexDirection="column" paddingLeft={inset(r)}>
        <Box flexDirection={hasRoom ? 'row' : 'column'} gap={hasRoom ? 1 : 0}>
          <Box flexGrow={hasRoom ? 1 : 0} flexShrink={1}>
            {title(r)}
          </Box>
          {control(r)}
        </Box>
        {about(r)}
      </Box>
    )
  }
  const line = (r: SettingRow) =>
    r.isWide || isNarrow ? (
      stacked(r)
    ) : (
      <Box key={`row-${r.key}`} flexDirection="row" gap={1}>
        <Box width={titleCells} flexShrink={0} paddingLeft={inset(r)}>
          {title(r)}
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          {about(r)}
        </Box>
        {control(r)}
      </Box>
    )
  // the tabs are words without brackets, so they do not read as one more setting. The terminal draws the key that opens
  // one before its name (1: Progress); without the room the keys go first, then the longest name, then the names in full
  const full = live.tabs.map(([, label]) => label)
  const short = live.tabs.map(([id, label]) => SHORT_TABS[id] ?? label)
  const tabsWide = (names: string[], extra = 0) => names.reduce((n, x) => n + columnsOf(x) + extra + 2, -2)
  const hasKeys = isTerminal && tabsWide(full, 3) <= paneCells
  const names = [full, full.map((label, i) => (live.tabs[i]?.[0] === 'claude' ? (short[i] ?? label) : label))].find(x => tabsWide(x) <= paneCells) ?? short
  const keys = isTerminal && e.viewport?.isFullscreen === false ? KEYS : ''
  const isBeside = tabsWide(names, hasKeys ? 3 : 0) + 4 + columnsOf(keys) <= paneCells
  return (
    <Box flexDirection="column">
      <Box key="tabs" flexDirection={isBeside ? 'row' : 'column'} justifyContent="space-between">
        <Box flexDirection="row" flexShrink={0} gap={2}>
          {live.tabs.map(([id], i) => {
            const isPicked = id === (tab === 'backdrop' ? 'app' : tab)
            const name = names[i] ?? id
            return (
              <Button key={`tab-${id}`} plain label={name} {...(isPicked ? { variant: 'primary' as const } : {})} {...(hasKeys ? { hotkey: String(i + 1) } : {})} {...(isTerminal && isPicked ? { autoFocus: true as const } : {})} onPress={() => update($, settingsTab, () => id)}>
                {isPicked ? (
                  <Text bold underline color="suggestion">
                    {name}
                  </Text>
                ) : (
                  <Text>{name}</Text>
                )}
              </Button>
            )
          })}
        </Box>
        {keys === '' ? null : <Text dimColor>{keys}</Text>}
      </Box>
      {sections.map((sec, i) => (
        <Box key={`section-${tab}-${i}`} flexDirection="column" marginTop={1}>
          <Text bold>{sec.head}</Text>
          {sec.about ? (
            <Text dimColor wrap="wrap">
              {sec.about}
            </Text>
          ) : null}
          {sec.rows.map(line)}
        </Box>
      ))}
    </Box>
  )
}
