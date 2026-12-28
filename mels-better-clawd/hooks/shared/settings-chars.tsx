import { atom, update } from 'claude-code'
import type { EngineInterface, RenderInput } from 'claude-code'
import type { SettingsTab } from '../../types'
import { live } from './live'
import { columnsOf } from './columns'
import { AUTOCLOSE } from './choices'
import { SHORT_TABS } from './settings-rows'
import type { Section, SegCell, SettingRow } from './settings-rows'

// The settings window drawn in characters.

const settingsTab = atom({ plugin: 'mels-better-clawd', key: 'settingsTab' } as const, 'progress' as SettingsTab)

// the window in characters: one line each row, or on a narrow pane the title with the control and the line under them.
// The terminal's (isFocused: its focus ring starts on Auto-close), and a surface's without pictures
export function drawCharSettings($: EngineInterface, e: RenderInput<'Pane'>, tab: SettingsTab, sections: Section[], isFocused: boolean) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const w = live.words
  const stateWord = (isOn: boolean) => (isOn ? w.enabled : w.disabled)
  const rows = sections.flatMap(sec => sec.rows)
  // the switch reads ━━● On / ●━━ Off, the word padded so the brackets line up
  const wordCells = Math.max(columnsOf(w.enabled), columnsOf(w.disabled))
  const titleCells = Math.min(24, Math.max(...rows.map(r => columnsOf(r.title))) + 2)
  // a pane too narrow for a title, its line and the widest control on one row (the dock beside a 110-column transcript
  // is 39) gives the line a row of its own under the title, so neither the title nor a control is cut.
  // A switch is [ ━━● On ], a seconds cell [ 30 s ]
  const controlCells = Math.max(
    wordCells + 8,
    ...rows.map(x => (x.isWide ? 0 : (x.cells ?? []).reduce((n, c) => n + columnsOf(c.label) + 4, 0))),
  )
  const isNarrow = e.props.bodyColumns < titleCells + 1 + 16 + 1 + controlCells
  // the seconds: [ 10 s ][ 30 s ]..., the picked one in the accent colour. Dim while auto-close is off, still pressable:
  // they wait for it. The terminal draws a dim Button grey whatever its variant, so the picked one stays lit, or the
  // pick would not show
  const segment = (cells: SegCell[], isLive: boolean, id: string) => {
    // a pane too narrow for the cells in a row: the picked one alone, and a press goes on to the next
    const at = cells.findIndex(c => c.isPicked)
    const now = cells[at]
    if (id !== 'tabs' && now && cells.length > 1 && cells.reduce((n, c) => n + columnsOf(c.label) + 4, 0) > e.props.bodyColumns)
      return <Button key={`${id}-next`} variant="primary" label={`${now.label} ›`} onPress={() => cells[(at + 1) % cells.length]?.pick()} />
    return (
      <Box key={id} flexDirection="row" flexShrink={0}>
        {cells.map(c => (
          <Button key={c.key} dimColor={!isLive && !c.isPicked} {...(c.isPicked ? { variant: 'primary' as const } : {})} label={c.label} onPress={c.pick} />
        ))}
      </Box>
    )
  }
  const control = (r: SettingRow) => {
    if (r.cells) return segment(r.cells, r.isLive !== false, `cells-${r.key}`)
    if (r.isOn === undefined) return null
    const press = () => r.press?.()
    // the children are drawn, ━━● On: no label, which would be drawn instead. The focus ring starts on Auto-close,
    // whose press reloads nothing
    return (
      <Button key={r.key} {...(isFocused && r.key === AUTOCLOSE ? { autoFocus: true as const } : {})} onPress={press}>
        <Text color={r.isOn && r.isLive !== false ? 'suggestion' : undefined} dimColor={!r.isOn || r.isLive === false}>
          {r.isOn ? '━━●' : '●━━'}
        </Text>
        {` ${stateWord(r.isOn)}${' '.repeat(wordCells - columnsOf(stateWord(r.isOn)))}`}
      </Button>
    )
  }
  // a row's line, dim
  const about = (r: SettingRow, wrap: 'wrap' | 'truncate') => (
    <Text dimColor wrap={wrap}>
      {r.about}
    </Text>
  )
  const cellsWide = (r: SettingRow) => (r.cells ? r.cells.reduce((n, c) => n + columnsOf(c.label) + 4, 0) : wordCells + 8)
  const hasRoom = (r: SettingRow) => columnsOf(r.title) + 1 + cellsWide(r) <= e.props.bodyColumns
  const line = (r: SettingRow) =>
    r.isWide ? (
      <Box key={`row-${r.key}`} flexDirection="column">
        <Text>{r.title}</Text>
        {about(r, 'wrap')}
        {control(r)}
      </Box>
    ) : isNarrow ? (
      <Box key={`row-${r.key}`} flexDirection="column">
        {hasRoom(r) ? (
          <Box flexDirection="row" alignItems="center" gap={1}>
            <Box flexGrow={1} flexShrink={1}>
              <Text wrap="truncate">{r.title}</Text>
            </Box>
            {control(r)}
          </Box>
        ) : (
          // a control so wide that the title beside it would be cut goes under it
          <Box flexDirection="column">
            <Text wrap="truncate">{r.title}</Text>
            {control(r)}
          </Box>
        )}
        {about(r, 'truncate')}
      </Box>
    ) : (
      <Box key={`row-${r.key}`} flexDirection="row" alignItems="center" gap={1}>
        <Box width={titleCells} flexShrink={0}>
          <Text wrap="truncate">{r.title}</Text>
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          {about(r, 'truncate')}
        </Box>
        {control(r)}
      </Box>
    )
  // what the tabs take in full, brackets and all
  const isShort = e.props.bodyColumns < live.tabs.reduce((n, [, label]) => n + columnsOf(label) + 4, 0)
  const tabCells: SegCell[] = live.tabs.map(([id, label]) => ({ key: `tab-${id}`, label: isShort ? (SHORT_TABS[id] ?? label) : label, isPicked: id === (tab === 'backdrop' ? 'app' : tab), pick: () => update($, settingsTab, () => id) }))
  return (
    <Box flexDirection="column">
      {segment(tabCells, true, 'tabs')}
      {sections.map((sec, i) => (
        <Box key={`section-${tab}-${i}`} flexDirection="column" marginTop={1}>
          <Text bold>{sec.head}</Text>
          {sec.rows.map(line)}
        </Box>
      ))}
    </Box>
  )
}
