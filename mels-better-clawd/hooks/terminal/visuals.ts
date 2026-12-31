// What stands for a drawing in this session: a picture where the terminal shows them and Typst is there, characters
// elsewhere, nothing where the person switched it off or the old add-on draws the whole replies.
import type { EngineInterface } from 'claude-code'
import { isWindows } from '../shared/machine'
import { live } from '../shared/live'
import { flagRow } from '../shared/settings-rows'
import type { Section, SettingRow } from '../shared/settings-rows'
import { readTuning, tuned } from '../shared/tuned'
import type { Tuning } from '../../types'
import { unfitToDraw } from './can-show'
import { DRAW_NOTE } from './draw-note'
import { canDraw, redrawDrawings, standsAside } from './drawings'
import { MERMAID_NOTE } from './mermaid-view'
import { readPictures, setPictures } from './pictures'

function isLocalWindows($: EngineInterface) {
  return isWindows($) && !live.isRemote
}
function isOnIn($: EngineInterface, { flags }: Tuning) {
  return flags.visuals && (flags.visualsLocal || !isLocalWindows($))
}

// in a drawing: the switches draw it again
export async function hasVisuals($: EngineInterface) {
  return isOnIn($, await readTuning($))
}

export async function visualsNote($: EngineInterface): Promise<{ key: string; text: string } | null> {
  if (!isOnIn($, tuned()) || (await standsAside($))) return null
  return (await canDraw($)) ? { key: 'drawings', text: DRAW_NOTE } : { key: 'diagrams', text: MERMAID_NOTE }
}

export async function replySections($: EngineInterface): Promise<Section[]> {
  const redraw = () => redrawDrawings($)
  const [unfit, isAside] = [await unfitToDraw($), await standsAside($)]
  const about = isAside ? 'The older add-on draws them now' : unfit ? 'Drawn with characters here' : 'Diagrams, charts and images, as pictures'
  const rows: SettingRow[] = [flagRow($, 'visuals', 'Visuals', about, true, redraw)]
  if (unfit && !isAside) rows.push({ key: 'visuals-help', title: 'Real pictures', about: unfit.why, isUnder: true, cells: [{ key: 'visuals-help-show', label: 'How', isPicked: false, pick: async () => $.ui.toast(unfit.help) }], extra: 1.15 })
  if (isLocalWindows($)) rows.push({ ...flagRow($, 'visualsLocal', 'On this Windows PC', 'Off, only sessions over SSH have visuals', tuned().flags.visuals, redraw), isUnder: true })
  const addOn = isAside ? await readPictures($).catch(() => null) : null
  if (addOn && !('other' in addOn)) rows.push({ key: 'visuals-addon', title: 'Older picture add-on', about: 'Makes whole replies pictures. Off, only the visuals', isOn: true, press: () => setPictures($, 'off', { isOn: false }, redraw) })
  if (addOn && 'other' in addOn) rows.push({ key: 'visuals-other', title: 'Another plugin draws them', about: `${addOn.other} turns whole replies into pictures. Turn it off in /plugin` })
  return [
    {
      head: 'Length',
      rows: [
        flagRow($, 'shortReplies', 'Short replies', 'Asks Claude for the answer first and little else'),
        flagRow($, 'foldReplies', 'Fold long replies', 'Shows the start and the end, ctrl+o the rest', true, redraw),
      ],
    },
    { head: 'Diagrams and images', rows },
  ]
}
