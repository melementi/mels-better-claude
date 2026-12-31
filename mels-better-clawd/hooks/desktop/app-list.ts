// "Hide the app's task list": the app draws a list of its own from Claude's update_plan calls, beside the bar that shows the
// same steps. While the row is on the mod answers those calls itself, in the app's words, and the app never hears of the
// list. What is lost with it: the app's answer may name buttons Claude could offer at the turn's end.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { SESSION_ID } from '../shared/tasklist'
import { tuned } from '../shared/tuned'
import { profileOf } from '../shared/view'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const isOpen = atom({ plugin: 'mels-better-clawd', key: 'isOpen' } as const, true)
// the list Claude keeps now is the mod's alone: its moves are too, whatever the row says meanwhile, as the app has no list
// to move. In $.state, so a reload of the mod does not forget it
const hasOwnList = atom({ plugin: 'mels-better-clawd', key: 'hasOwnList' } as const, false)

type Call = { agentId?: string; items?: unknown; advance?: unknown; done?: unknown; start?: unknown }

const isStep = (it: unknown) => {
  const v = it as { content?: unknown; status?: unknown } | null
  return typeof v?.content === 'string' && (v.status === 'pending' || v.status === 'in_progress' || v.status === 'completed')
}
// a call the app would refuse goes to the app, which says what is wrong with it
const isList = (e: Call) => Array.isArray(e.items) && e.items.length > 0 && e.items.every(isStep)
const isMove = (e: Call) => e.items === undefined && (e.advance === true || Array.isArray(e.done) || Number.isInteger(e.start))

// whether the mod keeps the list of this call from the app. A list nobody would see otherwise stays the app's
export async function keepsList($: EngineInterface, e: Call): Promise<boolean> {
  if (e.agentId) return false
  if (isMove(e)) return read($, hasOwnList)
  const keeps = isList(e) && tuned().flags.hideAppList && (await read($, isOpen)) && (await profileOf($, 'app')).bars
  // one the app refuses changes nothing: the list before it goes on
  const isTaken = isList(e) || (Array.isArray(e.items) && e.items.length === 0)
  if (isTaken && (await read($, hasOwnList)) !== keeps) await update($, hasOwnList, () => keeps)
  return keeps
}

// what the app says to such a call, from the bar as it stands after it
export async function listAnswer($: EngineInterface, e: Call) {
  const steps = (await read($, plans)).find(p => p.id === SESSION_ID)?.stages.flatMap(s => s.steps) ?? []
  const at = steps.findIndex(st => st.status === 'active')
  const text = Array.isArray(e.items) ? `Plan shown (${e.items.length} steps).` : at < 0 ? 'Plan updated.' : `Plan updated: step ${at + 1} of ${steps.length} is in progress.`
  return { result: [{ type: 'text' as const, text }] }
}
