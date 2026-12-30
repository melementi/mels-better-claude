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

// an agent the press itself started. The app may not list it yet, so it is asked a few times; then its list of background
// tasks, and last the mod's own pane
const TRIES_MS = [0, 250, 750]
export async function openStarted($: EngineInterface, agentId: string): Promise<boolean> {
  for (const ms of TRIES_MS) {
    if (ms > 0) await new Promise<void>(done => void $.clock.after(ms, () => done()))
    const why = await Promise.resolve()
      .then(() => $.ui.view({ agentId }))
      .then(shown => shown.deny, (err: unknown) => String(err))
    if (why === undefined) return true
    $.ui.log(`new agent's panel: ${why}`, { to: 'debug' })
  }
  if (await showPane($, 'tasks')) return true
  // its failure is only logged, so the person is told in words as well
  await pressRow($, agentId)
  return false
}

// the agents behind "+N more": the app's list of all of them; where there is none, the first one left out
export async function openRest($: EngineInterface, first: string, isDesktop: boolean) {
  if (isDesktop && (await showPane($, 'tasks'))) return
  await openAgent($, first)
}
