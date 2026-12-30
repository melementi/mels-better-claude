// the bars and the agents on them, kept up to date from engine events. Module maps: a reload starts them empty
import { atom, update, read } from 'claude-code'
import type { EngineInterface, AgentStatus } from 'claude-code'
import { NAME } from '../name'
import { runFields, takeSettled, readDetails } from './agents'
import { TASKS_ID, fromTaskTools, unpaused } from './tasklist'
import { lookOf, isLiveLook } from './rows'
import { isTimed, stampWork, setPaused, shortLeft } from './progress'
import { forgetNotes, masked } from './scout'
import { live } from './live'
import { MAX_BARS } from './state'
import { AGENTS, PLAN_ID, isFinished, afresh, resting, keepStrips, hasRunningAgents } from './plan-model'
import { shownProgress, shownShare, percent, leftLabel, progressed, lanes } from './shown'
import { FOLD_MS } from './agent-view'
import { chime } from './machine'
import { saveNow } from './saved'
import type { Plan, PlanState, PlanStep, AgentRun } from '../../types'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const isOpen = atom({ plugin: 'mels-better-clawd', key: 'isOpen' } as const, true)
const tick = atom({ plugin: 'mels-better-clawd', key: 'tick' } as const, 0)
const mainModel = atom({ plugin: 'mels-better-clawd', key: 'mainModel' } as const, '')
export const isOpenPlan = (p: Plan) => p.id !== AGENTS && p.state === 'running' && !p.stages.flatMap(s => s.steps).every(s => isFinished(s.status))
export const isAllFinished = (p: Plan) => {
  const steps = p.stages.flatMap(s => s.steps)
  return steps.length > 0 && steps.every(s => isFinished(s.status))
}

// the person answered a bar waiting on them: back to work, or done when every step already was
export function answered(p: Plan, now: number): Plan {
  return isAllFinished(p) ? { ...unpaused(p, now), state: 'done', note: null, endedAt: now } : { ...p, state: 'running', note: null }
}

// the bars the main loop's turn end set waiting on a question (Stop), the call that chimed; a subagent's amber is
// quiet and not about the person's next question
export const askedIds = new Set<string>()

// the task bars waiting on the person's answer; they chimed when they turned amber
export async function waitingIds($: EngineInterface): Promise<string[]> {
  return (await read($, plans)).filter(p => p.id !== AGENTS && p.state === 'needs_input' && askedIds.has(p.id)).map(p => p.id)
}

// adds or replaces one bar by id; keeps at most MAX_BARS, dropping finished ones first
// computed inside update() from the latest list, so concurrent writers (parallel agents) do not drop each other
function placeBar(list: readonly Plan[], next: Plan): Plan[] {
  const prev = list.find(p => p.id === next.id)
  // an update keeps its row and, unless it brings its own, the agent strips already on it; a new bar goes to the bottom
  // an update keeps the bar's strips and whether the person folded them; the task list moves a bar after every step
  const own = stampWork(prev?.model && !next.model ? { ...next, model: prev.model } : next)
  const kept = prev && !('agents' in next) ? { ...own, agents: prev.agents, agentsDoneAt: prev.agentsDoneAt, isFolded: 'isFolded' in next ? next.isFolded : prev.isFolded } : own
  const rest = prev ? list.map(p => (p.id === next.id ? kept : p)) : [...list, next]
  // the oldest finished bar goes first, then the oldest running one (with its strips); the bar just placed and a bar waiting on the person or showing an
  // error stay while any other can go, though the mod's own Agents bar gives way to them
  const pick = (ok: (p: Plan) => boolean) => rest.findIndex(p => p.id !== next.id && ok(p))
  while (rest.length > MAX_BARS) {
    const ownAgents = next.id === AGENTS ? rest.findIndex(p => p.id === AGENTS) : -1
    const at =
      [pick(p => p.state === 'done'), pick(p => p.state === 'running'), ownAgents, pick(() => true)].find(
        i => i >= 0,
      ) ?? 0
    rest.splice(at, 1)
  }
  return rest
}

// builds a bar from the latest stored one inside update(), so back-to-back calls never work from a stale copy;
// make returns a string to refuse, and the list stays as it was
export async function editPlan($: EngineInterface, id: string, make: (prev: Plan | null) => Plan | string, isQuiet = false): Promise<Plan | string> {
  let prev: Plan | undefined
  let made = '' as Plan | string
  await update($, plans, list => {
    prev = list.find(p => p.id === id)
    made = make(prev ?? null)
    return typeof made === 'string' ? [...list] : placeBar(list, made)
  })
  if (typeof made === 'string') return made
  if (!isQuiet) chime($, prev?.state, made.state)
  if (!prev) await update($, isOpen, () => true)
  return made
}

// a task-list call mirrored onto its bar, from the latest stored one; the call itself was already answered, so a
// failure here only costs the bar a step. A call that changes nothing (no bar yet to move, nothing readable) is left
// out, and a bar whose last step was deleted is taken away
export async function mirror($: EngineInterface, id: string, make: (prev: Plan | null) => Plan | null) {
  let isEmpty = false
  await editPlan($, id, prev => {
    const next = make(prev)
    if (!next) return 'skip'
    if (next.stages.every(s => s.steps.length === 0)) {
      isEmpty = true
      return 'skip'
    }
    // a new task under a finished bar's id keeps only the agents still at work: a bar carried on from the last one
    // brings its strips along, a new one comes without the key
    return prev && !('agents' in next) ? { ...next, ...afresh(prev) } : next
  })
  if (isEmpty) await dropPlan($, id)
}

// nothing tells how far an approved plan is; the list Claude makes of it does, so that takes the plan's place, with its agents
async function takeOverPlan($: EngineInterface) {
  const isOver = (list: readonly Plan[]) => list.some(p => p.id === PLAN_ID) && list.some(p => p.id === TASKS_ID && p.state === 'running')
  if (!isOver(await read($, plans))) return
  const now = await $.clock.now()
  await update($, plans, list => {
    const agents = list.find(p => p.id === PLAN_ID)?.agents ?? []
    return isOver(list) ? list.filter(p => p.id !== PLAN_ID).map(p => (p.id === TASKS_ID && agents.length > 0 ? syncAuto({ ...p, agents: [...(p.agents ?? []), ...agents] }, now) : p)) : [...list]
  })
  for (const [id, home] of agentHome) if (home === PLAN_ID) agentHome.set(id, TASKS_ID)
  foldAt.delete(PLAN_ID)
  const doneAt = (await read($, plans)).find(p => p.id === TASKS_ID)?.agentsDoneAt
  if (doneAt) foldAt.set(TASKS_ID, Math.max(now, doneAt + FOLD_MS + 200))
}

const LEAD_MIN_MS = 3000
// the session's own list as a call changed it. isAdding: the call made steps, so the time before the list is accounted for
// and an approved plan gives way to it
export async function mirrorList($: EngineInterface, make: (prev: Plan | null, now: number) => Plan | null, isAdding: boolean) {
  const now = await $.clock.now()
  // a wait still going on is not in that time
  const from = live.leadFrom > 0 && live.waitFrom !== null ? live.leadFrom + Math.max(0, now - live.waitFrom) : live.leadFrom
  await mirror($, TASKS_ID, prev => {
    const next = make(prev, now)
    // a list made in the middle of a turn goes on with the time the turn has taken
    return next && next.startedAt === now && prev?.startedAt !== now && from > 0 && now - from >= LEAD_MIN_MS ? { ...next, startedAt: from, lead: now - from } : next
  }).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
  if (!isAdding) return
  live.leadFrom = 0
  await takeOverPlan($).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
}

export async function mirrorTasks<R extends { deny?: unknown; isError?: boolean; result?: unknown }>($: EngineInterface, tool: 'TodoWrite' | 'TaskCreate' | 'TaskUpdate', e: { agentId?: string }, ran: R): Promise<R> {
  if (ran.deny !== undefined || ran.isError === true) return ran
  const input = e as Record<string, unknown>
  if (e.agentId) {
    // subagents and teammates write the session's task list, so their update of a step is about the main bar's; a step
    // an agent made is on its own list and stays there
    if (tool !== 'TaskUpdate') return ran
    const own = (await readDetails($))[e.agentId]?.list?.stages.flatMap(s => s.steps) ?? []
    if (own.some(st => st.taskId === String(input.taskId ?? '').trim())) return ran
  }
  // what a step is to do may quote anything, and is kept and shown to Haiku: masked before it is cut
  const about = typeof input.description === 'string' ? { description: masked(input.description.slice(0, 4000)) } : {}
  await mirrorList($, (prev, now) => fromTaskTools(prev, tool, { ...input, ...about }, now, ran.result), tool !== 'TaskUpdate')
  return ran
}

// ---------- agents: drawn from engine events alone, no model calls ----------
// each subagent lives on a bar as one state strip: the open task bar it was started under,
// the bar of its parent agent, or the mod's own "Agents" bar when no task is open.
// Module maps: a reload starts them empty; session.start finds the agents still at work again from the bars.
export const agentHome = new Map<string, string>() // agentId -> bar id

// an agent's calls in flight, tool_use_id first: the tool, and whether a permission dialog for it is in front of the person.
// Kept per call, since one agent may run several calls at once and only some of them ask.
// isRunning: past its permission check (tool.run). byState: marked by the session's state alone (sessionState)
type Flight = { agentId: string; tool: string; isAsked: boolean; isRunning?: boolean; byState?: boolean }

export const flights = new Map<string, Flight>()
// the other calls not yet past their permission check, by their id: the main loop's ('') and those of agents no bar shows. One
// of them may be what a dialog asks about
export const otherCalls = new Map<string, string>()
// the main loop's calls that are not over yet, by id: the tool of each
export const mainOpen = new Map<string, string>()
export function forgetOthers(agentId: string) {
  if (agentId === '') mainOpen.clear()
  for (const [id, owner] of otherCalls) if (owner === agentId) otherCalls.delete(id)
}

// bar id -> when its finished strips fold; each bar keeps its own, so a later batch on another bar never holds it back
export const foldAt = new Map<string, number>()

// the mod's own bar mirrors its agents as steps, finished first, so percent and count read done/total
function syncAuto(p: Plan, now: number): Plan {
  const agents = p.agents ?? []
  // a teammate resting between its turns is not finished: the batch is over only when none is at work or waiting for
  // a message, so its strip does not fold away
  const isOver = agents.length > 0 && agents.every(a => (a.state === 'done' || a.state === 'error') && !resting.has(a.id))
  const agentsDoneAt = isOver ? (p.agentsDoneAt ?? now) : null
  if (p.id !== AGENTS) return { ...p, agentsDoneAt }
  const rank = (a: AgentRun) => (a.state === 'done' ? 0 : a.state === 'error' ? 1 : 2)
  const steps: PlanStep[] = [...agents]
    .sort((a, b) => rank(a) - rank(b))
    .map(a => ({ title: a.title, status: a.state === 'done' ? 'done' : a.state === 'error' ? 'error' : 'active', substeps: [] }))
  const state: PlanState = isOver
    ? agents.some(a => a.state === 'error') ? 'error' : 'done'
    : agents.some(a => a.state === 'waiting') ? 'needs_input' : 'running'
  // the pill says how many are still at work; the bar's title already says "Agents"
  const running = agents.filter(a => a.state === 'running' || a.state === 'waiting').length
  // work after a finished batch (a new spawn, a resumed agent, a teammate's next turn) starts the clock over, as the
  // next task under a finished bar's id does
  const startedAt = p.agentsDoneAt && !isOver ? now : p.startedAt
  const isNext = startedAt !== p.startedAt
  return { ...p, ...(isNext ? { scout: undefined } : {}), agentsDoneAt, startedAt, stages: [{ name: isOver ? 'Agents' : `${running} running`, steps }], state }
}

function addRun(p: Plan, run: AgentRun, parentId: string | undefined, now: number): Plan {
  // a batch that has finished makes room for the next one; a teammate only resting between its turns stays, so its
  // next turn has a strip to wake
  const list = p.agentsDoneAt ? keepStrips(p.agents ?? [], a => resting.has(a.id)) : [...(p.agents ?? [])]
  // a child sits under its parent's strip where that strip is, after the parent's own children and not after its
  // later siblings; elsewhere it starts a line of its own
  const parentAt = parentId ? list.findIndex(a => a.id === parentId) : -1
  const parent = list[parentAt]
  let at = list.length
  if (parent) {
    at = parentAt + 1
    while (at < list.length && (list[at]?.depth ?? 0) > parent.depth) at++
  }
  list.splice(at, 0, { ...run, depth: parent ? parent.depth + 1 : 0 })
  return syncAuto({ ...p, agents: list }, now)
}

// puts a strip on its home bar; the home picked can be gone by now (closed, cleared or pushed out), and then the strip
// goes to the mod's own Agents bar. Answers the bar it landed on
export async function placeRun($: EngineInterface, run: AgentRun, home: string, parentId: string | undefined, now: number): Promise<string> {
  let isNew = false
  let placed = home
  await update($, plans, list => {
    // two wakes of one agent at once put its strip back only once
    const holder = list.find(p => (p.agents ?? []).some(a => a.id === run.id))
    if (holder) {
      placed = holder.id
      return [...list]
    }
    if (list.some(p => p.id === home)) return list.map(p => (p.id === home ? addRun(p, run, parentId, now) : p))
    placed = AGENTS
    if (list.some(p => p.id === AGENTS)) return list.map(p => (p.id === AGENTS ? addRun(p, run, undefined, now) : p))
    isNew = true
    const auto: Plan = { id: AGENTS, title: 'Agents', kind: 'todo', stages: [], state: 'running', note: null, startedAt: now }
    return placeBar(list, addRun(auto, run, undefined, now))
  })
  if (isNew) await update($, isOpen, () => true)
  return placed
}

// an agent's strip from its calls in flight: amber while any of them has a dialog up, else the latest tool;
// a finished agent stays as it is
export async function showAgent($: EngineInterface, agentId: string, endedTool?: string) {
  const mine = [...flights.values()].filter(f => f.agentId === agentId)
  const isAsked = mine.some(f => f.isAsked)
  const tool = isAsked ? 'Needs approval' : (mine.at(-1)?.tool ?? endedTool)
  await editAgent($, agentId, a =>
    a.state === 'running' || a.state === 'waiting' ? runFields({ ...a, state: isAsked ? 'waiting' : 'running', tool: tool ?? a.tool, ...(isAsked ? { hasWaited: true } : {}) }) : a,
  )
}

function forgetFlights(agentId: string) {
  for (const [id, f] of flights) if (f.agentId === agentId) flights.delete(id)
}

// changes one agent's strip inside the latest list; silent, since a subagent answers to Claude, not to the person
// an agent the map does not know is found again by its strip on a bar: one still running (the mod reloaded while it
// ran, and its call came before session.start rebuilt the map), or one that finished and is resumed under the same id
// (a message sent to it, a teammate's next turn). isWaking is for its loop's own work: a finished strip runs again
export async function knowAgent($: EngineInterface, agentId: string, isWaking = false): Promise<boolean> {
  if (agentHome.has(agentId)) return true
  const bar = (await read($, plans)).find(p => (p.agents ?? []).some(a => a.id === agentId))
  const last = isWaking && !bar ? ended.get(agentId) : undefined
  if (last) {
    // its strip went with a finished batch when the bar made room for the next one: it comes back under the main
    // loop's latest open bar, as a new agent would
    ended.delete(agentId)
    const now = await $.clock.now()
    const home = [...(await read($, plans))].reverse().find(p => isOpenPlan(p))?.id ?? AGENTS
    const run: AgentRun = { ...last, state: 'running', tool: 'Starting', startedAt: now, endedAt: null, told: undefined, depth: 0 }
    agentHome.set(agentId, await placeRun($, run, home, undefined, now))
    return true
  }
  if (!bar) return false
  agentHome.set(agentId, bar.id)
  if (!isWaking) return true
  const now = await $.clock.now()
  await update($, plans, list =>
    list.map(p => {
      if (p.id !== bar.id) return p
      const agents = (p.agents ?? []).map(a =>
        a.id === agentId && (a.state === 'done' || a.state === 'error') ? { ...a, state: 'running' as const, tool: 'Starting', startedAt: now, endedAt: null, told: undefined } : a,
      )
      // woken after its batch folded away, it comes back alone: the batch's other finished strips stay out of sight
      // (each one comes back the same way if it is resumed too)
      const isPast = !!p.agentsDoneAt && now - p.agentsDoneAt > FOLD_MS && !agents.some(a => a.state === 'error')
      return syncAuto({ ...p, agents: isPast ? keepStrips(agents, a => a.state !== 'done' || resting.has(a.id)) : agents }, now)
    }),
  )
  return true
}

export async function editAgent($: EngineInterface, agentId: string, change: (a: AgentRun) => AgentRun) {
  const home = agentHome.get(agentId)
  if (!home) return
  const now = await $.clock.now()
  let isFolding = false
  await update($, plans, list => {
    const p = list.find(x => x.id === home)
    if (!p?.agents?.some(a => a.id === agentId)) return list
    const next = syncAuto({ ...p, agents: p.agents.map(a => (a.id === agentId ? change(a) : a)) }, now)
    isFolding = !p.agentsDoneAt && next.agentsDoneAt !== null
    // half of a tool call's two events change nothing here: the same list back is no write and no redraw
    return JSON.stringify(next) === JSON.stringify(p) ? list : list.map(x => (x === p ? next : x))
  })
  if (isFolding) foldAt.set(home, now + FOLD_MS + 200)
}

// an agent's run is over: its strip says how it ended. Its own turn.complete has the last word; an end read from
// $.agent.list() (isGuess) only ends a strip still running
export async function endAgent($: EngineInterface, agentId: string, isFailed: boolean, tool: string, isGuess = false, isRest = false) {
  const now = await $.clock.now()
  // marked before the strip ends, so the batch it closes is not counted over while the teammate only waits
  if (isRest) resting.add(agentId)
  await editAgent($, agentId, a =>
    isGuess && a.state !== 'running' && a.state !== 'waiting' ? a : runFields({ ...a, state: isFailed ? 'error' : 'done', tool, endedAt: a.endedAt ?? now }),
  )
  const run = (await read($, plans)).flatMap(p => p.agents ?? []).find(a => a.id === agentId)
  if (run) {
    ended.delete(agentId)
    ended.set(agentId, run)
    for (const id of ended.keys()) if (ended.size > ENDED_KEPT) ended.delete(id)
  }
  agentHome.delete(agentId)
  forgetFlights(agentId)
  if (!isGuess && !isRest) resting.delete(agentId)
}

// how $.agent.list() words an agent whose run is over: waiting for a message (a teammate between turns) counts as over
const ENDED: Partial<Record<AgentStatus, { isFailed: boolean; tool: string }>> = {
  completed: { isFailed: false, tool: 'Done' },
  idle: { isFailed: false, tool: 'Done' },
  failed: { isFailed: true, tool: 'Failed' },
  killed: { isFailed: true, tool: 'Stopped' },
}

// agents seen in $.agent.list(): a row gone later means the engine dropped the task of one that ended. A workflow's
// agents are never listed, so an agent never seen there is left to its turn.complete
const listed = new Set<string>()

// each ended agent's last strip, the latest ENDED_KEPT: an agent can be resumed under the same id (a message sent to
// it, an in-process teammate's next turn) after its strip went with its batch, and gets it back from here
const ended = new Map<string, AgentRun>()
const ENDED_KEPT = 200

// some ends never reach the mod (a teammate in a terminal pane of its own sends no turn.complete here, a finish can be
// missed), so a strip still running is checked against $.agent.list() while any is shown. It brings back only a strip
// it ended itself on an idle row, once that row is at work again (the teammate's next turn, which sends nothing here
// either); an end the agent reported stays, since the list may still say running just after it
export async function settleAgents($: EngineInterface) {
  const list = await read($, plans)
  const live = list.flatMap(p => (p.agents ?? []).filter(a => a.state === 'running' || a.state === 'waiting'))
  const idle = list.flatMap(p => (p.agents ?? []).filter(a => a.state === 'done' && resting.has(a.id)))
  if (live.length === 0 && idle.length === 0) return
  const rows = await Promise.resolve()
    .then(() => $.agent.list())
    .catch(() => null)
  if (!rows) return
  for (const row of rows) listed.add(row.id)
  for (const a of live) {
    const row = rows.find(r => r.id === a.id)
    const end = row ? ENDED[row.status] : listed.has(a.id) ? ENDED.completed : undefined
    if (!end || !(await knowAgent($, a.id))) continue
    await endAgent($, a.id, end.isFailed, end.tool, true, row?.status === 'idle')
  }
  for (const a of idle) {
    const row = rows.find(r => r.id === a.id)
    if (row?.status === 'idle') continue
    resting.delete(a.id)
    if (row && !ENDED[row.status]) await knowAgent($, a.id, true)
    // it shut down (or is gone): the batch it held open is over now, and folds on time
    else if (await knowAgent($, a.id)) {
      await editAgent($, a.id, x => x)
      agentHome.delete(a.id)
    }
  }
}

// agents the detail records settled without a turn.complete (a workflow's, a stale remote one): their strips end too
export async function endSettled($: EngineInterface) {
  for (const id of takeSettled()) if (await knowAgent($, id)) await endAgent($, id, false, 'Done', true)
}

// the strips' steps, tokens, kind and team follow the detail records: written once, and only when one differs
export async function syncRuns($: EngineInterface) {
  const list = await read($, plans)
  if (!list.some(p => (p.agents ?? []).some(a => runFields(a) !== a))) return
  await update($, plans, all => all.map(p => (p.agents?.some(a => runFields(a) !== a) ? { ...p, agents: p.agents.map(runFields) } : p)))
}

// module maps outlive the bars they describe: a bar pushed out past MAX_BARS, a cleared list, an agent
// whose finish never arrived (killed, or started before a reload); drop what no bar holds any more. The shared maps
// only: register.tsx clears its drawing maps by heldBy
export function forgetGone(list: readonly Plan[]) {
  const { bars, agents: shown } = heldBy(list)
  const live = new Set(list.flatMap(p => (p.agents ?? []).filter(a => a.state === 'running' || a.state === 'waiting').map(a => a.id)))
  for (const id of resting) if (!shown.has(id)) resting.delete(id)
  for (const id of progressed.keys()) if (!bars.has(id)) progressed.delete(id)
  for (const id of labelled.keys()) if (!bars.has(id)) labelled.delete(id)
  for (const id of listed) if (!shown.has(id)) listed.delete(id)
  for (const id of lanes.keys()) if (!shown.has(id)) lanes.delete(id)
  forgetNotes(shown)
  for (const [id, home] of agentHome) {
    if (bars.has(home) && live.has(id)) continue
    agentHome.delete(id)
    forgetFlights(id)
  }
}

// the main loop's model, read every second: the session's bars take its colour. Each bar at work keeps the model it is
// worked on with, so one that finished stays in its colour when the session goes on with another
export async function syncModel($: EngineInterface) {
  const m = await Promise.resolve()
    .then(() => $.session.model())
    .catch(() => '')
  if (typeof m !== 'string' || m === '') return
  live.sessionModel = m
  if ((await read($, mainModel)) !== m) await update($, mainModel, () => m)
  const isStale = (p: Plan) => p.id !== AGENTS && p.state !== 'done' && p.model !== m
  if ((await read($, plans)).some(isStale)) await update($, plans, list => list.map(p => (isStale(p) ? { ...p, model: m } : p)))
}

// the bars' clocks run while the main loop or an agent works, and stand while the bar waits on the person or between turns
export async function syncClocks($: EngineInterface, now: number) {
  const looks = (await read($, plans)).flatMap(p => (p.agents ?? []).map(lookOf))
  const isAgentWorking = looks.includes('running')
  // after a reload of the mod in a turn: busy with no agent at work is the main loop
  if (!live.hasHeardTurn && live.isSessionBusy && !looks.some(isLiveLook)) live.isTurnLive = true
  // a dialog on a call of the main loop holds its work up, though the bar stays blue; so does one of an agent whose end is all
  // the main loop waits for
  const isOnlyAgents = mainOpen.size > 0 && [...mainOpen.values()].every(t => t === 'Agent' || t === 'Task')
  const isHeld = live.isAskingPerson || (live.isDialogUp && [...otherCalls.values()].includes('')) || (isOnlyAgents && looks.includes('waiting'))
  const next = (p: Plan) => setPaused(p, p.state !== 'needs_input' && ((live.isTurnLive && !isHeld) || isAgentWorking), now)
  const list = await read($, plans)
  if (list.some(p => next(p) !== p)) await update($, plans, all => all.map(next))
}

// the time moves a bar, its step and its agents with no event to redraw them: once a share or a time left reads differently, at most every
// PROGRESS_MS (shownProgress), the band is drawn again
const labelled = new Map<string, string>()

export async function syncLabels($: EngineInterface, now: number) {
  let isMoved = false
  for (const p of await read($, plans)) {
    if (!((isTimed(p) || p.id === AGENTS) && p.state === 'running') && !hasRunningAgents(p)) continue
    const { step } = shownProgress(p, now)
    const rows = (p.agents ?? []).filter(a => isLiveLook(lookOf(a))).map(a => shownShare(a, now))
    const label = JSON.stringify([percent(p, now), leftLabel(p, now), ...[step, ...rows].map(x => x && [x.frac, shortLeft(x.left)])])
    if (labelled.has(p.id) && labelled.get(p.id) !== label) isMoved = true
    labelled.set(p.id, label)
  }
  if (isMoved && (await read($, isOpen))) await update($, tick, n => n + 1)
}

// folds a bar's agent strips away or shows them again; the bar itself stays, its pill naming only the stage and step
export async function foldPlan($: EngineInterface, id: string) {
  await update($, plans, list => list.map(p => (p.id === id ? { ...p, isFolded: !p.isFolded } : p)))
}

// the Agents bar has no end of its own: it finished when its last agent did
const endOf = (p: Plan) => (p.id === AGENTS ? p.agentsDoneAt : p.endedAt)

// an agent that rests between its turns (a teammate idle or waiting for a message) is still alive: its bar stays
const hasAliveAgents = (p: Plan) => hasRunningAgents(p) || (p.agents ?? []).some(a => lookOf(a) === 'rest' || resting.has(a.id))
export const hasLeft = (p: Plan, now: number) => {
  const end = endOf(p)
  return live.isAutoClose && p.state === 'done' && end != null && now - end >= live.doneStaysMs && !hasAliveAgents(p)
}

// leftAt: the clock's time when it let the bar go. The bar is looked at again as it is taken away, since an agent that
// landed on it meanwhile (the Agents bar is where a new one goes) has it running again, and would go with it for good
export async function dropPlan($: EngineInterface, id: string, leftAt?: number) {
  let gone = null as Plan | null
  await update($, plans, list => {
    gone = list.find(p => p.id === id && (leftAt === undefined || hasLeft(p, leftAt))) ?? null
    return list.filter(p => p !== gone)
  })
  if (!gone) return
  await saveNow($)
}

// the bars and the agents still on them: what a map of drawings keeps for, and no other
export function heldBy(list: readonly Plan[]): { bars: ReadonlySet<string>; agents: ReadonlySet<string> } {
  return { bars: new Set(list.map(p => p.id)), agents: new Set(list.flatMap(p => (p.agents ?? []).map(a => a.id))) }
}

// whether a finished batch's time to fold has come, forgetting those that have
export function foldDue(now: number): boolean {
  const due = [...foldAt].filter(([, at]) => now >= at)
  for (const [id] of due) foldAt.delete(id)
  return due.length > 0
}
