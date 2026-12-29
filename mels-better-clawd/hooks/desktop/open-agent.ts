import type { EngineInterface } from 'claude-code'
import { pressRow } from '../shared/agent-view'
import { showPane } from './native-pane'

// An agent's own panel in the app, for every Button of the desktop and mobile that names one. The app takes the request
// from the Button's press alone, so it goes out before anything is waited for. Where the app does not show the agent (its
// row is gone, a remote agent, a phone), the mod's own pane opens instead
export async function openAgent($: EngineInterface, agentId: string) {
  try {
    const shown = await $.ui.view({ agentId })
    if (shown.deny === undefined) return
    $.ui.log(`agent panel: ${shown.deny}`, { to: 'debug' })
  } catch (err) {
    $.ui.log(`agent panel: ${String(err)}`, { to: 'debug' })
  }
  await pressRow($, agentId)
}

// the agents behind "+N more": the app's list of all of them; where there is none, the first one left out
export async function openRest($: EngineInterface, first: string, isDesktop: boolean) {
  if (isDesktop && (await showPane($, 'tasks'))) return
  await openAgent($, first)
}
