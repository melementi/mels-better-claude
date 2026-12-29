import { FIGURE_SPACE } from '../shared/state'
import { labelWidth } from './svg-text'

// The desktop's drawn controls: the fold chevron, the switch, the segmented control and the rule between rows.

// the footer's settings control on the desktop: ⚙ asked for in its text form (U+FE0E), one colour with the chip the
// desktop draws a footer Button as, where a font might pick a coloured emoji. The footer draws no pictures, only text
// and Buttons, so an icon there is a character
export const GEAR_TEXT = '⚙\uFE0E'

// the desktop's fold control: Lucide "chevron-up" (fold) or "chevron-down" (show); a Button's label is text only, so
// the picture is centred in the cell and a blank Button over it, centred the same way, takes the presses and draws its
// own hover and focus ring around it (a picture laid over the Button would take the pointer)
export const FOLD_W = 16
export const FOLD_H = 16
export const foldChip = (isFolded: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${FOLD_W}" height="${FOLD_H}" viewBox="0 0 ${FOLD_W} ${FOLD_H}"><style>.fc{stroke:#C2C0B6}` +
  `@media (prefers-color-scheme:light){.fc{stroke:#3D3D3A}}</style>` +
  `<g transform="translate(${(FOLD_W - 16) / 2} ${(FOLD_H - 16) / 2}) scale(${16 / 24})" fill="none" class="fc" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">` +
  `<path d="${isFolded ? 'm6 9 6 6 6-6' : 'm18 15-6-6-6 6'}"/></g></svg>`

// the desktop's controls, drawn as Claude Desktop's own settings draw them and following its theme: a Button's label is
// text only, so the picture sits under a Button that takes the presses (the fold chip's way). The desktop draws a
// Button's label alone, never its children, so the label is what is widened, with figure spaces: a run of plain ones
// collapses to one, and a press then lands at the centre only
// the plain Button's own hover plate, cleared: the desktop writes a Button's hover, under its keyed Box, as !important
// rules on the button itself, a raw colour only as hex or rgb(); a dim label still brightens under the pointer
export const NO_PLATE = { backgroundColor: '#0000' }
// the width a plain Button takes on the desktop at its largest, the pane's text 14 px with 6 px of padding a side (its
// density tokens): a label wider than the box it sits in is cut with an ellipsis, so a box under one is made this wide.
// A figure space is a digit wide
export const buttonW = (label: string) => Math.ceil(labelWidth(label.replaceAll(FIGURE_SPACE, '0'), 14, false) + 12)
// a switch: blue with the knob right when on, grey with it left when off. The blank label over it is four figure spaces,
// so a press lands on the whole switch; the picture is as wide as that Button at its largest, the switch at its right
// edge, where the Button is put
// the blank label of the Button over an agent row: figure spaces, nearly as wide as the row and never
// wider, at the widest digit a font may have: a label cut by its box ends in an ellipsis, which then stood over the row's tokens
export const ROW_LABEL = (w: number) => FIGURE_SPACE.repeat(Math.max(1, Math.floor((w - 12) / 9)))
const SWITCH_W = 36
export const SWITCH_H = 20
export const SWITCH_LABEL = FIGURE_SPACE.repeat(4)
export const SWITCH_BOX = Math.max(SWITCH_W, buttonW(SWITCH_LABEL))
export const switchSvg = (isOn: boolean, isLive = true) =>
  `<svg xmlns="http://www.w3.org/2000/svg"${isLive ? '' : ' opacity=".5"'} width="${SWITCH_BOX}" height="${SWITCH_H}" viewBox="0 0 ${SWITCH_BOX} ${SWITCH_H}"><style>.sw{fill:${isOn ? '#2C84DB' : '#5B5A55'}}` +
  `@media (prefers-color-scheme:light){.sw{fill:${isOn ? '#2C84DB' : '#C8C6BD'}}}</style>` +
  `<rect class="sw" x="${SWITCH_BOX - SWITCH_W}" width="${SWITCH_W}" height="${SWITCH_H}" rx="${SWITCH_H / 2}"/>` +
  `<circle cx="${SWITCH_BOX - (isOn ? SWITCH_H / 2 : SWITCH_W - SWITCH_H / 2)}" cy="${SWITCH_H / 2}" r="${SWITCH_H / 2 - 2}" fill="#FFFFFF"/></svg>`
// one cell of the segmented control: its share of the track, rounded at the two outer ends only, and the raised thumb
// under the picked one; the thumb dimmer while auto-close is off, when the seconds wait for it
export const SEG_H = 26
export const segSvg = (w: number, i: number, count: number, isPicked: boolean, isLive: boolean) => {
  const r = 8
  const x = i === 0 ? 0 : -r
  const width = w + (i === 0 ? 0 : r) + (i === count - 1 ? 0 : r)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${SEG_H}" viewBox="0 0 ${w} ${SEG_H}"><style>.tr{fill:#000000;fill-opacity:.28}.th{fill:#FFFFFF;fill-opacity:.14}` +
    `@media (prefers-color-scheme:light){.tr{fill-opacity:.06}.th{fill-opacity:1;stroke:#000000;stroke-opacity:.12}}</style>` +
    `<rect class="tr" x="${x}" width="${width}" height="${SEG_H}" rx="${r}"/>` +
    (isPicked ? `<rect class="th" x="2.5" y="2.5" width="${w - 5}" height="${SEG_H - 5}" rx="6" opacity="${isLive ? 1 : 0.55}"/>` : '') +
    `</svg>`
  )
}
// a hairline between the desktop's rows, stretched to the pane's width; its height is the room around it
export const RULE = `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="13" viewBox="0 0 2000 13" preserveAspectRatio="none"><rect y="6" width="2000" height="1" fill="#808080" fill-opacity=".22"/></svg>`
