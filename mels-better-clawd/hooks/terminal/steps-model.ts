// The bar as a call of the mod's own steps tool leaves it. Pure: the stored bar (or null) and the call's input give the bar
// to store, null when the call changes nothing.
import type { Plan, PlanStep } from '../../types'
import { finishTaskList, fromTaskTools, str } from '../shared/tasklist'

export type StepsInput = { steps?: unknown; at?: unknown; add?: unknown }

type Item = { title: string; minutes?: unknown }
const itemsOf = (v: unknown): Item[] => (Array.isArray(v) ? v : []).map(x => ({ title: str((x as Item | null)?.title), minutes: (x as Item | null)?.minutes })).filter(x => x.title !== '')
const stepsIn = (p: Plan) => p.stages.flatMap(s => s.steps)

// made as the task tools make it, one step at a time. The ids are none a task of Claude Code's can have (1, 2, ...), so that
// an update of one never moves a step of this list; `at` counts places
function added(prev: Plan | null, items: readonly Item[], now: number): Plan | null {
  return items.reduce<Plan | null>((p, it) => {
    const n = p && p.state !== 'done' ? stepsIn(p).length : 0
    return fromTaskTools(p, 'TaskCreate', { subject: it.title, metadata: { minutes: it.minutes } }, now, { id: `s${n + 1}` }) ?? p
  }, prev)
}

// a list sent again in the middle of a job is that job's, changed: what was done stays done. One whose first step the old
// list has not got is another job's, whatever else they share ("Run tests")
function listed(prev: Plan | null, items: readonly Item[], now: number): Plan | null {
  const next = added(null, items, now)
  if (!next || !prev || prev.state === 'done') return next
  const was = new Map<string, PlanStep[]>()
  for (const st of stepsIn(prev)) was.set(st.title, [...(was.get(st.title) ?? []), st])
  const steps = stepsIn(next)
  if (!was.has(steps[0]?.title ?? '')) return next
  const kept = steps.map(st => {
    // two steps of one name are taken in their order
    const old = was.get(st.title)?.shift()
    return old ? { ...old, ...(st.said ? { said: st.said } : {}), taskId: st.taskId } : st
  })
  return { ...prev, state: 'running', endedAt: null, stages: [{ name: prev.title, steps: kept }] }
}

function moved(p: Plan, at: number, now: number): Plan {
  const steps = stepsIn(p)
  const set = (q: Plan, i: number, status: string) => fromTaskTools(q, 'TaskUpdate', { taskId: steps[i]?.taskId, status }, now) ?? q
  let next = p
  // the new one first, so a list never looks done on the way
  if (steps[at - 1] && steps[at - 1]!.status !== 'active') next = set(next, at - 1, 'in_progress')
  for (const [i, st] of steps.entries()) {
    if (i < at - 1 && st.status !== 'done' && st.status !== 'skipped') next = set(next, i, 'completed')
    // gone back to an earlier step: those after it are to do again
    if (i > at - 1 && (st.status === 'active' || st.status === 'done')) next = set(next, i, 'pending')
  }
  return next
}

export function stepsOn(prev: Plan | null, input: StepsInput, now: number): Plan | null {
  // steps added where no list is open are a list of their own, whose places `at` cannot mean yet
  const isOpen = prev !== null && prev.state !== 'done'
  const isLate = !isOpen && itemsOf(input.steps).length === 0
  const items = itemsOf(isLate ? input.add : input.steps)
  const more = isLate ? [] : itemsOf(input.add)
  let next = items.length > 0 ? listed(prev, items, now) : prev
  if (more.length > 0) next = added(next, more, now)
  const at = Number.isInteger(input.at) ? (input.at as number) : typeof input.at === 'string' && /^\d+$/.test(input.at) ? Number(input.at) : null
  if (next && at !== null && at >= 1 && !(isLate && items.length > 0)) next = moved(next, Math.min(at, stepsIn(next).length + 1), now)
  // a list just made is worked on from its first open step
  else if (next && items.length > 0) {
    const first = stepsIn(next).findIndex(st => st.status === 'pending' || st.status === 'active')
    if (first >= 0 && stepsIn(next)[first]?.status === 'pending') next = moved(next, first + 1, now)
  }
  return next === prev ? null : next
}

// a turn that ended with an answer while only the last step was under way: it is done, unless an agent still works under it
export function finished(prev: Plan | null, now: number): Plan | null {
  if (!prev || prev.state !== 'running' || (prev.agents ?? []).some(a => a.state === 'running' || a.state === 'waiting')) return null
  const open = stepsIn(prev).filter(st => st.status !== 'done' && st.status !== 'skipped')
  return open.length === 1 && open[0] === stepsIn(prev).at(-1) && open[0]?.status === 'active' ? finishTaskList(prev, now) : null
}
