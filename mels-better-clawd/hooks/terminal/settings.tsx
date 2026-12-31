import type { EngineInterface, RenderInput } from 'claude-code'
import type { SettingsTab } from '../../types'
import { profileOf } from '../shared/view'
import { readSudo } from '../shared/sudo'
import { displayRows, displayFlag, flagRow, nextSections, pickRow, progressSections, capital, TABS } from '../shared/settings-rows'
import type { Section } from '../shared/settings-rows'
import type { Tuning } from '../../types'
import { drawCharSettings } from '../shared/settings-chars'
import { redrawDrawings } from './drawings'
import { listRow } from './steps'
import { replySections } from './visuals'
import { SHADES, heldShade, setShade } from './tint'

// The settings window on the terminal: its own rows, and the tabs that only it has.

export function terminalProgress($: EngineInterface, t: Tuning): Section[] {
  return progressSections($, t, {
    looks: [pickRow('shade', 'Bar shade', 'Light or dark bars. Auto goes by your theme', SHADES, heldShade(), capital, async shade => (await setShade($, shade), redrawDrawings($)))],
    lists: [listRow($), flagRow($, 'shortLine', 'Line for small jobs', 'What is done and for how long, without a list')],
    still: '',
  }, async () => {})
}

// what an answer looks like, and what is offered after it
export async function repliesSections($: EngineInterface, t: Tuning): Promise<Section[]> {
  return [...(await replySections($)), ...nextSections($, t)]
}

export async function terminalSections($: EngineInterface): Promise<Section[]> {
  const p = await profileOf($, 'terminal')
  const hasSudo = (await readSudo($)) !== null
  return displayRows($, 'terminal', p, hasSudo, [
    displayFlag($, 'terminal', p, 'status', 'Status line', 'Your status line under the prompt'),
    displayFlag($, 'terminal', p, 'tips', 'Tips and offers', 'Tips under the spinner, hints beside the prompt'),
    displayFlag($, 'terminal', p, 'welcome', 'Welcome banner', 'The logo and startup notices'),
  ], [displayFlag($, 'terminal', p, 'time', 'Turn time', 'The line that closes a turn')])
}

export function drawTerminalSettings($: EngineInterface, e: RenderInput<'Pane'>, tab: SettingsTab, sections: Section[]) {
  return drawCharSettings($, e, tab, TABS.terminal, sections, true)
}
