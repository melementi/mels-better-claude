// "Hide the app's task list": the app draws a list of its own from Claude's update_plan calls, beside the bar that shows the
// same steps. While the row is on the mod answers those calls itself, in the app's words, and the app never hears of the
// list. What is lost with it: the app's answer may name buttons Claude could offer at the turn's end.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { isFinished } from '../shared/plan-model'
import { MAX_STEPS, SESSION_ID } from '../shared/tasklist'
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
// a call the app would refuse goes to the app, which says what is wrong with it; so does a list the bar would cut short
const isList = (e: Call) => Array.isArray(e.items) && e.items.length > 0 && e.items.length <= MAX_STEPS && e.items.every(isStep)
const isMove = (e: Call) => e.items === undefined && [e.advance, e.done, e.start].some(v => v !== undefined)

async function stepsOf($: EngineInterface) {
  return (await read($, plans)).find(p => p.id === SESSION_ID)?.stages.flatMap(s => s.steps)
}
const say = (text: string) => ({ result: [{ type: 'text' as const, text }] })

// whether the mod keeps the list of this call from the app. A list nobody would see otherwise stays the app's; bars put
// away come back by themselves with a new bar
export async function keepsList($: EngineInterface, e: Call): Promise<boolean> {
  if (e.agentId) return false
  if (isMove(e)) return read($, hasOwnList)
  if (!isList(e) || !tuned().flags.hideAppList || !(await profileOf($, 'app')).bars) return false
  if (!(await read($, isOpen)) && (await stepsOf($))) return false
  if (!(await read($, hasOwnList))) await update($, hasOwnList, () => true)
  return true
}

// the app took a list: its moves are the app's from here on. One it refused leaves the list before it as it was
export async function appTookList($: EngineInterface, e: Call, ran: { deny?: unknown; isError?: boolean }) {
  if (e.agentId || !Array.isArray(e.items) || ran.deny !== undefined || ran.isError === true) return
  if (await read($, hasOwnList)) await update($, hasOwnList, () => false)
}

// a move that names no step of the list changes nothing, and Claude is told, as the app would. With the bar closed by the
// person there is nothing to measure it by
export async function refusedMove($: EngineInterface, e: Call) {
  if (!isMove(e)) return null
  const steps = await stepsOf($)
  const count = steps?.length
  if (!steps || !count) return null
  const isNumber = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= count
  const done = e.done === undefined ? [] : Array.isArray(e.done) ? (e.done as unknown[]) : [null]
  const isGood = done.every(isNumber) && (e.start === undefined || isNumber(e.start)) && (e.advance === true || done.length > 0 || e.start !== undefined)
  // the bar never takes a finished step up again
  const isOver = isGood && e.advance !== true && done.length === 0 && isFinished(steps[(e.start as number) - 1]!.status)
  if (isOver) return { ...say(`Nothing changed: step ${e.start} is finished already. To take it up again, send the whole list.`), isError: true }
  return isGood ? null : { ...say(`Nothing changed: done and start take step numbers from 1 to ${count}, advance takes true.`), isError: true }
}

// what the app says to such a call, from the bar as it stands after it
export async function listAnswer($: EngineInterface, e: Call) {
  // the bar has the call already: a failed look at it must not send the call on
  const steps = (await stepsOf($).catch(() => undefined)) ?? []
  const active = steps.flatMap((st, i) => (st.status === 'active' ? [i + 1] : []))
  if (Array.isArray(e.items)) return say(`Plan shown (${e.items.length} steps).${active.length > 1 ? ' Keep only one step in_progress.' : ''}`)
  if (active.length > 0) return say(`Plan updated: step ${active.join(', ')} of ${steps.length} is in progress.`)
  return say(steps.length > 0 && steps.every(st => isFinished(st.status)) ? 'Plan updated: every step is done.' : 'Plan updated.')
}
