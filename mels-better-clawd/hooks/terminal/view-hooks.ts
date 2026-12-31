import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput, Next } from 'claude-code'

import { profileOf } from '../shared/view'
import type { ViewProfile } from '../../types'
import { readTuning, tuned } from '../shared/tuned'
import { folded } from './fold'
import { isStepsTool, isListTool } from './steps'

// The terminal's own chrome that a display profile hides, and the ctrl+o flag.

type Key = 'terminal' | 'app'

// the ctrl+o transcript is on screen: folded notes show there too
const expanded = atom({ plugin: 'mels-better-clawd', key: 'expanded' } as const, false)
let isExpandedNow = false
// a fresh registration starts from a closed transcript
export const resetExpanded = () => void (isExpandedNow = false)

// the terminal's own prompts say whether the ctrl+o transcript is up. A drawing hook may not write state, so the
// change is written just after
export function noteExpanded($: EngineInterface, e: RenderInput<'UserMessage'>) {
  if (e.props.origin.kind !== 'composer' || e.props.isExpanded === isExpandedNow) return
  isExpandedNow = e.props.isExpanded
  const value = isExpandedNow
  $.clock.after(1, () => update($, expanded, () => value).then(() => {}, () => {}))
}

export async function drawTurnDuration($: EngineInterface, e: RenderInput<'TurnDuration'>, next: Next<'ui.render', RenderInput<'TurnDuration'>>, key: Key) {
  const p = await profileOf($, key)
  // a line that says what the turn still waits on is news, not chrome
  if (p.time || e.props.isExpanded || e.props.waitingFor) return next(e)
  return $.ui.resolve(e).Box({})
}

export async function drawInfoNotice($: EngineInterface, e: RenderInput<'InfoNotice'>, next: Next<'ui.render', RenderInput<'InfoNotice'>>, key: Key) {
  return (await profileOf($, key)).welcome ? next(e) : $.ui.resolve(e).Box({})
}

export async function drawWelcome($: EngineInterface, e: RenderInput<'Welcome'>, next: Next<'ui.render', RenderInput<'Welcome'>>, key: Key) {
  return (await profileOf($, key)).welcome || !e.props.isLive ? next(e) : $.ui.resolve(e).Box({})
}

export async function drawStatusLine($: EngineInterface, e: RenderInput<'StatusLine'>, next: Next<'ui.render', RenderInput<'StatusLine'>>, key: Key) {
  return (await profileOf($, key)).status ? next(e) : $.ui.resolve(e).Box({})
}

// whether tips under the spinner are off for the screen that leads the session
export const hidesTips = (lead: { profile: ViewProfile } | null) => lead !== null && !lead.profile.tips

// whether the terminal's own upsell and hint toasts show
export async function showsOffers($: EngineInterface) {
  return (await profileOf($, 'terminal')).tips
}

// the list Claude keeps is on the bar: its calls draw nothing, whatever the profile, and the task tools' neither
// while Always list steps is on; one that failed is drawn. ctrl+o shows them, as it does all
export function hidesList($: EngineInterface, e: RenderInput<'ToolUse'> | RenderInput<'ToolResult'> | RenderInput<'ToolGroup'>) {
  const p = e.props as { tool?: string; calls?: readonly { tool: string; isErrored?: boolean }[]; isExpanded?: boolean; isErrored?: boolean }
  const tools = p.calls ? p.calls.map(c => c.tool) : [p.tool ?? '']
  if (p.isExpanded || tools.length === 0 || p.isErrored || p.calls?.some(c => c.isErrored)) return null
  if (!tools.every(t => isStepsTool(t) || (tuned().flags.listSteps && isListTool(t)))) return null
  return $.ui.resolve(e).Box({})
}

// a long reply cut for the screen alone, where the person asked for that; ctrl+o shows it whole
export async function foldedReply($: EngineInterface, e: RenderInput<'AssistantMessage'>): Promise<RenderInput<'AssistantMessage'>> {
  if (e.props.isSummary || !(await readTuning($)).flags.foldReplies || (await read($, expanded))) return e
  const cut = folded(e.props.text, e.viewport?.columns ?? 100)
  return cut ? ({ ...e, props: { ...e.props, text: cut.text } } as typeof e) : e
}
