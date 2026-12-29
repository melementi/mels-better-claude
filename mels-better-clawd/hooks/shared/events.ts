// what the hooks do with each event, without drawing: register.tsx owns every on() and timer and calls these
import { atom, update, read } from 'claude-code'
import type { EngineInterface, Events, TurnUsage, TurnStepResult } from 'claude-code'
import { NAME } from '../name'
import { heldDetails, recordMessage, recordToolStart, recordList, recordToolEnd, recordSpawn, recordLoop, recordStepUsage, recordTurnEnd, seedDetails, reconcileAgents, nameOf, isTeammate } from './agents'
import { SESSION_ID, UPDATE_PLAN_TOOL, WRAP_UP_TOOL, fromUpdatePlan, finishTaskList, unpaused } from './tasklist'
import type { UpdatePlanInput } from './tasklist'
import { resetFork, handsOver, forkInFlight } from './next-card'
import { settleSide } from './side-chat'
import { tuned, loadTuning } from './tuned'
import { noteCall, noteBrief, noteWords } from './scout'
import { tickSudo } from './sudo'
import { lastSpeed, speedLabel, newMeter, WRITE_EVERY_MS, SHOW_EVERY_MS, isWaiting, endStretch, average, sofar, see, finish } from './speed-meter'
import { live } from './live'
import { AGENTS, PLAN_ID, parsePlan, isNextTask, pointAt, carryDone, afresh, resting, hasRunningAgents } from './plan-model'
import { FOLD_MS } from './agent-view'
import { play } from './machine'
import { isOpenPlan, isAllFinished, answered, askedIds, waitingIds, editPlan, mirror, agentHome, flights, otherCalls, mainOpen, forgetOthers, foldAt, placeRun, showAgent, knowAgent, editAgent, endAgent, settleAgents, endSettled, syncRuns, forgetGone, syncModel, syncClocks, syncLabels, hasLeft, dropPlan } from './runs'
import { restorePlans, saveAtEnd } from './saved'
import { syncPast, syncScout } from './looks'
import { resetNext, suggestNext } from './suggest'
import type { NextStepsCard } from './state'
import type { Speed, Plan, AgentRun } from '../../types'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const speed = atom({ plugin: 'mels-better-clawd', key: 'speed' } as const, { rate: null, isLive: false } as Speed)
const nextSteps = atom({ plugin: 'mels-better-clawd', key: 'nextSteps' } as const, null as NextStepsCard | null)

type Input<N extends keyof Events> = Parameters<Events[N]>[1]
// what a tool call answered
type Ran = { deny?: unknown; isError?: boolean; result?: unknown }
// an agent's call in flight, as toolStarted noted it
export type Call = { agentId: string; useId: string }

// the person's own messages, wherever they typed them: the prompt, Remote Control, an SDK host, a Slack ping
const PERSON_ORIGINS = new Set(['composer', 'bridge', 'sdk', 'slack-ping'])
// a prompt the person sent: from one of those places, or with the mod's own Send button
export const isPersons = (o: { kind: string; name?: string }) => PERSON_ORIGINS.has(o.kind) || isOwnSend(o)
// the Send button submits under this plugin's own origin: that is the person too
const isOwnSend = (o: { kind: string; name?: string }) => o.kind === 'plugin' && o.name === NAME
// who may have a next-steps card forked for the turn they start: the person at the box, the bridge, a Slack ping or the desktop
// app (its prompts arrive as sdk; a headless sdk session has no surface, so the gate blocks it), never a /loop or scheduled
// firing, a task notification, or a peer or channel message
const FORK_ORIGINS = new Set(['composer', 'bridge', 'slack-ping', 'sdk'])

// ---------- the session ----------

// the start, once register.tsx has the display profiles loaded
export async function startSession($: EngineInterface) {
  await loadTuning($).catch(() => {})
  await settleSide($).catch(() => {})
  if ((await read($, nextSteps))?.isBusy) await update($, nextSteps, x => (x ? { ...x, isBusy: false } : x))
}

// the agents and the bars as this session left them, once the choices are read
export async function resumeSession($: EngineInterface) {
  // a reload of the mod keeps the bars (they are the host's) but starts its maps empty: agents still at work
  // find their strips again first thing, so their next calls and their finish are not lost (knowAgent covers
  // a call that comes in even sooner)
  const kept = await read($, plans)
  for (const p of kept) for (const a of p.agents ?? []) if (a.state === 'running' || a.state === 'waiting') agentHome.set(a.id, p.id)
  // and the agents' detail records are looked at again: one the list no longer shows ends on the first look
  await seedDetails($).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
  // and a batch that finished just before still folds away on time, and a teammate resting between its turns
  // (idle in the list) still wakes for its next one
  const start = await $.clock.now()
  for (const p of kept) if (p.agentsDoneAt && p.agentsDoneAt + FOLD_MS + 200 > start) foldAt.set(p.id, p.agentsDoneAt + FOLD_MS + 200)
  const finished = new Set(kept.flatMap(p => (p.agents ?? []).filter(a => a.state === 'done').map(a => a.id)))
  if (finished.size > 0) {
    const rows = await Promise.resolve()
      .then(() => $.agent.list())
      .catch(() => null)
    for (const row of rows ?? []) if (row.status === 'idle' && finished.has(row.id)) resting.add(row.id)
  }
  // a session reopened later (an app restart, a resume) finds its bars where it left them
  const session = await $.session.id()
  if (kept.length === 0) await restorePlans($, session)
  else live.shownSession = session
  // loaded again in the middle of a turn: the state said meanwhile went by while no hook of this mod listened
  if (kept.length > 0) {
    const info = await Promise.resolve().then(() => $.session.info()).catch(() => null)
    if (info?.state) await sessionState($, info.state)
  }
}

// the shared half of the one-second timer. register.tsx then clears its drawing maps by the bars returned, does its own
// timed work, and saves
export async function everySecond($: EngineInterface, keyOf: (surface: string) => 'terminal' | 'app'): Promise<readonly Plan[]> {
  await tickSudo($, await $.clock.now()).catch(() => {})
  // the session changed under the mod (a /clear, a /resume): its bars are loaded here, as no session.start comes
  const id = await $.session.id()
  if (id !== live.shownSession && id !== live.endedSession) await restorePlans($, id)
  await settleAgents($)
  await reconcileAgents($).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
  await endSettled($).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
  await syncRuns($)
  await syncModel($).catch(() => {})
  const list = await read($, plans)
  forgetGone(list)
  const now = await $.clock.now()
  await syncPast($, list)
  for (const p of list) if (hasLeft(p, now)) await dropPlan($, p.id, now)
  await syncClocks($, now)
  await syncScout($, now, keyOf)
  await syncLabels($, now)
  return read($, plans)
}

// /branch goes on in the same process under a new id with a copy of the conversation: its bars and the agents at work go
// with it (Claude Code keeps those running). A resume and a rewind name a session; a clear, or a
// fresh start with only new words, keeps none of the rows, which a handle tells
export async function sessionLoads<R extends { id?: string }>($: EngineInterface, e: Input<'session.load'>, load: () => Promise<R>): Promise<R> {
  if (e.id !== undefined || !e.messages?.some(m => m.handle !== undefined)) return load()
  live.carried = { list: await read($, plans), details: await heldDetails($) }
  try {
    const r = await load()
    if (r.id !== undefined && r.id !== live.shownSession) await restorePlans($, r.id)
    return r
  } finally {
    live.carried = null
  }
}

// the host wipes $.state right after this: the bars as they are now are the session's last save, and the timer
// keeps off the wiped state until the next session's id shows
export async function sessionEnded($: EngineInterface, e: Input<'session.end'>) {
  resetNext()
  try {
    if (e.sessionId === live.shownSession) await saveAtEnd($)
  } finally {
    // even when the bound cut the save short: the timer must keep off the wiped state, and the host wipes the
    // footer's figure with it, so the next one is written again even if it reads the same
    live.endedSession = e.sessionId
    live.shownSession = ''
    lastSpeed.label = ''
    lastSpeed.at = -Infinity
  }
}

// ---------- the turn ----------

// only the person's own thread: an agent's or teammate's turn must not reset the main thread's gate, hide the card
// or drop a fork under way
export async function startTurn($: EngineInterface, e: Input<'turn.start'>) {
  if (e.agentId) return
  live.isTurnLive = true
  live.hasHeardTurn = true
  live.isHandedOver = false
  live.isBoxUp = false
  live.turnSeq++
  // a fork still out is for the turn before: it must not keep this one from its card
  resetFork()
  live.turnByPerson = live.submitByPerson
  // a new turn hides the card
  if ((await read($, nextSteps)) !== null) await update($, nextSteps, () => null)
}

// the turn's end, before the engine's own: the agent's strip ends, and a finished plan closes itself
export async function endTurn($: EngineInterface, e: Input<'turn.complete'>) {
  const agentId = e.agentId
  const seq = live.turnSeq
  if (!agentId) {
    live.isTurnLive = false
    live.hasHeardTurn = true
  }
  forgetOthers(agentId ?? '')
  const isKnown = agentId ? await knowAgent($, agentId) : false
  if (agentId) await recordTurnEnd($, e, isKnown).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
  if (agentId && isKnown) {
    const isFailed = e.reason !== 'answer'
    // a teammate's answer ends its turn, not its work: it rests until its next message
    const isRest = !isFailed && isTeammate(agentId)
    await endAgent($, agentId, isFailed, e.reason === 'aborted' ? 'Stopped' : isFailed ? 'Failed' : 'Done', false, isRest)
  }
  // a plan whose steps are all finished closes itself; a failed one or one waiting on the person stays as it is,
  // since it still asks for attention. Each is closed from the latest stored bar, so an agent's end written meanwhile
  // stays
  for (const p of await read($, plans)) {
    if (p.id === AGENTS || p.state !== 'running' || !isAllFinished(p)) continue
    const now = await $.clock.now()
    await editPlan($, p.id, prev => (prev?.state === 'running' && isAllFinished(prev) ? { ...unpaused(prev, now), state: 'done', endedAt: now } : 'skip'))
  }
  // not where the next turn has begun meanwhile: its prompt was the answer
  if (!agentId && e.reason === 'answer' && live.turnSeq === seq) await questionAsked($, e.answer ?? '')
}

// after the engine's end of the turn: a suggestion only for the main thread's own answer, and never for the turn end of
// our own fork
export async function afterTurn($: EngineInterface, e: Input<'turn.complete'>) {
  if (e.agentId || e.reason !== 'answer' || !live.turnByPerson || live.isBoxUp || forkInFlight()) return
  const seq = live.turnSeq
  const wasHandedOver = live.isHandedOver
  const session = await $.session.id().catch(() => '')
  $.clock.after(1, () => suggestNext($, e.answer, e.turnId, seq, wasHandedOver, session).catch(() => {}))
}

// the person answering clears any "needs input" without a model call
export async function submitted($: EngineInterface, e: Input<'prompt.submit'>) {
  live.submitByPerson = FORK_ORIGINS.has(e.origin.kind) || isOwnSend(e.origin as { kind: string; name?: string })
  if (!PERSON_ORIGINS.has(e.origin.kind) && !isOwnSend(e.origin as { kind: string; name?: string })) return
  const list = await read($, plans)
  // the Agents bar waits on an agent's permission dialog, which a message does not answer
  if (list.some(p => p.state === 'needs_input' && p.id !== AGENTS)) {
    const now = await $.clock.now()
    await update($, plans, all => all.map(p => (p.state === 'needs_input' && p.id !== AGENTS ? answered(p, now) : p)))
    askedIds.clear()
  }
}

// a teammate's message to the lead goes on the teammate's record as its reply. Never consumed or rewritten: the mod
// only reads what comes in
export async function received($: EngineInterface, e: Input<'session.receive'>) {
  const from = 'teammate' in e.origin ? e.origin.teammate : ''
  if (from !== '' && !e.agentId) await recordMessage($, from, e.text, 'agent').catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
}

// an open bar at the end of a turn: a question to the user marks it waiting on its own; a turn is never sent back. Read at
// turn.complete: on a managed computer Claude Code skips an installed mod's classic.Stop
async function questionAsked($: EngineInterface, answer: string) {
  if (!tuned().flags.askAmber) return
  const open = (await read($, plans)).filter(p => isOpenPlan(p))
  if (open.length === 0) return
  // ？ and ؟ are the full-width (zh, ja) and Arabic marks; bold, code, a bracket or a quote may close the question
  const asks = /[?？؟][*_`)\]"'»”’」』）]*\s*$/.test(answer)
  if (!asks) return
  // a bar Claude already set waiting is the one asked about: no second bar turns amber, no second chime
  if ((await waitingIds($)).length > 0) return
  const last = open[open.length - 1]
  if (last) {
    await editPlan($, last.id, prev => (prev ? { ...prev, state: 'needs_input' } : 'skip'))
    askedIds.add(last.id)
  }
}

// ---------- tool calls ----------

// a subagent's call names its current tool on its strip. The main loop's calls are never held, refused or
// annotated: the mod costs the model no tokens. What is returned goes to toolEnded once the call has run
export async function toolStarted($: EngineInterface, e: Input<'tool.call'>): Promise<Call | null> {
  if (!e.agentId) {
    live.isHandedOver = handsOver(e.tool, e as Record<string, unknown>)
    // a reload of the mod in the middle of a turn hears no turn.start
    live.isTurnLive = true
    if (e.tool_use_id) {
      otherCalls.set(e.tool_use_id, '')
      mainOpen.set(e.tool_use_id, e.tool)
    }
    if (e.tool !== UPDATE_PLAN_TOOL && e.tool !== WRAP_UP_TOOL) noteCall('', e.tool, e as Record<string, unknown>, await $.clock.now())
    return null
  }
  const agentId = e.agentId
  if (!(await knowAgent($, agentId, true))) {
    if (e.tool_use_id) otherCalls.set(e.tool_use_id, agentId)
    return null
  }
  const useId = e.tool_use_id ?? `${agentId}#${++live.flightCount}`
  flights.set(useId, { agentId, tool: e.tool, isAsked: false })
  noteCall(agentId, e.tool, e as Record<string, unknown>, await $.clock.now())
  await recordToolStart($, agentId, useId, e.tool).catch(() => {})
  await showAgent($, agentId)
  return { agentId, useId }
}

// a call no row stands for is over, refused ones too
export function callOver(e: Input<'tool.call'>) {
  if (!e.tool_use_id) return
  otherCalls.delete(e.tool_use_id)
  mainOpen.delete(e.tool_use_id)
}

// ran is undefined when the call threw
export async function toolEnded($: EngineInterface, e: Input<'tool.call'>, call: Call, ran: Ran | undefined) {
  const isError = ran === undefined || ran.deny !== undefined || ran.isError === true
  // the agent's own task call goes on its own record, never on the main bar
  if (!isError) await recordList($, call.agentId, e.tool, e as Record<string, unknown>, ran.result).catch(() => {})
  flights.delete(call.useId)
  await recordToolEnd($, call.agentId, call.useId, isError).catch(() => {})
  await showAgent($, call.agentId, e.tool)
  await showDialog($).catch(() => {})
}

// the main loop's message to an agent goes on that agent's record; the replies come in at session.receive
export async function messageSent($: EngineInterface, e: Input<'tool.call'>, ran: Ran) {
  if (e.agentId || ran.deny !== undefined || ran.isError === true) return
  const { to: named, message } = e as Record<string, unknown>
  const to = typeof named === 'string' ? named : ''
  if (to === '' || typeof message !== 'string') return
  await recordMessage($, to, message).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
}

// the session's own task list fills a bar after the call went through: the desktop app's update_plan and the
// terminal's task tools. A subagent's list is its own and does not take the main bar
export async function planUpdated($: EngineInterface, e: Input<'tool.call'>, ran: Ran) {
  if (e.agentId || ran.deny !== undefined || ran.isError === true) return
  const now = await $.clock.now()
  await mirror($, SESSION_ID, prev => fromUpdatePlan(prev, e as unknown as UpdatePlanInput, now)).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
}

// the app ends its turn with wrap_up, which checks off the whole list by itself: the mirrored bar finishes with it
export async function wrappedUp($: EngineInterface, e: Input<'tool.call'>, ran: Ran) {
  if (e.agentId || ran.deny !== undefined || ran.isError === true) return
  const now = await $.clock.now()
  await mirror($, SESSION_ID, prev => finishTaskList(prev, now)).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
}

// a call that puts a question or a plan in front of the person: a bar Claude already set waiting is the one asked about;
// else the latest task bar at work turns amber, never the Agents bar, whose amber means an agent's dialog. The answer
// takes it back to work
export async function asked<R>($: EngineInterface, ask: () => Promise<R>): Promise<R> {
  const waiting = await waitingIds($)
  const turned = waiting.length > 0 ? undefined : (await read($, plans)).filter(p => p.state === 'running' && p.id !== AGENTS).pop()
  if (turned) await update($, plans, list => list.map(p => (p.id === turned.id ? { ...p, state: 'needs_input' as const } : p)))
  if (waiting.length === 0) play($, 'decision')
  try {
    return await ask()
  } finally {
    const now = await $.clock.now()
    await update($, plans, list =>
      list.map(p => (p.state !== 'needs_input' ? p : p.id === turned?.id ? { ...p, state: 'running' as const } : waiting.includes(p.id) ? answered(p, now) : p)),
    )
    for (const id of waiting) askedIds.delete(id)
  }
}

export async function planApproved($: EngineInterface, ran: Ran) {
  if (ran.deny !== undefined || ran.isError === true) return
  const text = (ran.result as { plan?: unknown } | undefined)?.plan
  const parsed = typeof text === 'string' ? parsePlan(text, await $.clock.now()) : null
  if (!parsed) return
  // a revised plan keeps what was finished; a plan approved after the last one finished is a new task
  await editPlan($, PLAN_ID, prev =>
    prev && !isNextTask(prev, parsed.title, parsed.stages)
      ? { ...parsed, stages: pointAt(carryDone(parsed.stages, prev.stages)), startedAt: prev.startedAt }
      : { ...parsed, stages: pointAt(parsed.stages), ...(prev ? afresh(prev) : {}) },
  )
}

// ---------- agents ----------

export async function agentSpawned($: EngineInterface, e: Input<'agent.spawn'>, started: Awaited<ReturnType<EngineInterface['agent']['spawn']>>) {
  if (!('agentId' in started) || !started.agentId) return
  const id = started.agentId
  const now = await $.clock.now()
  const parentHome = e.parentAgentId ? agentHome.get(e.parentAgentId) : undefined
  // an agent the main loop starts goes under the latest open bar
  const home = parentHome ?? [...(await read($, plans))].reverse().find(p => isOpenPlan(p))?.id ?? AGENTS
  const run: AgentRun = {
    id,
    // a teammate by its roster name, then the call's name, its description, its type
    title: nameOf(started.teammateId?.split('@')[0], e.name, e.description, e.subagentType) || 'Agent',
    state: 'running',
    tool: 'Starting',
    model: started.model,
    startedAt: now,
    endedAt: null,
    depth: 0,
  }
  // known only once its strip is stored, so the cleanup in the clock never sees a home without the agent
  agentHome.set(id, await placeRun($, run, home, e.parentAgentId, now))
  // after its row is stored: the clock forgets the notes of an agent no bar shows
  noteBrief(id, e.prompt, e.subagentType)
  await recordSpawn($, e, started).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
}

// an agent's strip turns amber only while a permission dialog for its call is really shown:
// an ask the auto-mode classifier settles by itself raises no dialog and asks nobody
export async function permissionAsked<R extends { decision?: unknown }>($: EngineInterface, e: Input<'classic.PermissionRequest'>, ask: () => Promise<R>): Promise<R> {
  live.hasClassicAsk = true
  const agentId = e.agent_id
  // the request names no call: take that agent's oldest call of this tool not yet asked, else its oldest not asked
  const open = [...flights.values()].filter(f => f.agentId === agentId && !f.isAsked && !f.isRunning)
  const flight = open.find(f => f.tool === e.tool_name) ?? open[0]
  if (agentId && flight) {
    flight.isAsked = true
    await showAgent($, agentId)
  }
  const answer = await ask()
  // a settings hook that answered the request leaves no dialog in front of the person
  if (agentId && flight && answer.decision) {
    flight.isAsked = false
    await showAgent($, agentId)
  }
  return answer
}

// allowed and about to run: the dialog is gone, so a long command does not go on saying it needs approval
export async function toolRunning($: EngineInterface, e: Input<'tool.run'>) {
  if (e.tool_use_id) otherCalls.delete(e.tool_use_id)
  const flight = e.tool_use_id ? flights.get(e.tool_use_id) : undefined
  if (flight) flight.isRunning = true
  if (flight?.isAsked) {
    flight.isAsked = false
    await showAgent($, flight.agentId).catch(() => {})
  }
  await showDialog($).catch(() => {})
}

export async function permissionDenied($: EngineInterface, e: Input<'classic.PermissionDenied'>) {
  const agentId = e.agent_id
  const flight = flights.get(e.tool_use_id) ?? [...flights.values()].find(f => f.agentId === agentId && f.isAsked)
  if (agentId && flight) {
    flight.isAsked = false
    await showAgent($, agentId)
  }
}

// what the session is doing, as Claude Code says it. On a managed computer it is all that tells of a permission dialog
// (classic.PermissionRequest is skipped there), and it names no agent: a row turns amber only when every call that has not
// begun to run is one agent's. After a reload of the mod in the middle of a turn it says that the turn goes on, as no
// turn.start comes for it
export async function sessionState($: EngineInterface, e: Input<'session.state'>) {
  // a busy session may be so for its agents alone, whose rows keep the clock going; one that waits says nothing of a turn
  if (!live.hasHeardTurn && e.status === 'idle') live.isTurnLive = false
  if (!live.hasHeardTurn && e.status === 'busy' && !(await read($, plans)).some(hasRunningAgents)) live.isTurnLive = true
  live.isSessionBusy = e.status === 'busy'
  const [wasUp, wasAsking] = [live.isDialogUp, live.isAskingPerson]
  // a panel the person opened (dialog open) and a teammate's request hold nothing up here
  live.isAskingPerson = e.status === 'waiting' && ['input needed', 'sandbox request', 'goal proposal'].includes(e.waitingFor ?? '')
  live.isDialogUp = e.status === 'waiting' && e.waitingFor === 'permission prompt'
  live.dialogOwners = new Set(live.isDialogUp ? [...otherCalls.values(), ...[...flights.values()].filter(f => !f.isRunning).map(f => f.agentId)] : [])
  if (live.isDialogUp !== wasUp || live.isAskingPerson !== wasAsking) await syncClocks($, await $.clock.now())
  if (live.isDialogUp) return showDialog($)
  const over = [...flights.values()].filter(f => f.byState && f.isAsked)
  for (const f of over) f.isAsked = false
  for (const id of new Set(over.map(f => f.agentId))) await showAgent($, id)
}

// again as each call begins to run or ends: the one marked may not have been the one that asks
async function showDialog($: EngineInterface) {
  // more than one had a call held as it came up: it stays unknown whose it was, also once the others run
  if (!live.isDialogUp || live.hasClassicAsk || live.dialogOwners.size !== 1 || otherCalls.size > 0) return
  const held = [...flights.values()].filter(f => !f.isRunning)
  const flight = held[0]
  if (!flight || !live.dialogOwners.has(flight.agentId) || held.some(f => f.isAsked || f.agentId !== flight.agentId)) return
  Object.assign(flight, { isAsked: true, byState: true })
  await showAgent($, flight.agentId)
}

// ---------- the model's responses ----------

// send makes the request (the hook's next), so what comes before it still does. noted takes the main loop's text by
// block, with the response
export async function* watchStep($: EngineInterface, e: Input<'turn.step'>, send: () => any, noted: (texts: ReadonlyMap<number, string>, result: TurnStepResult) => void): any {
  const agentId = e.agentId
  // a response is asked for once every call of the last one is over
  forgetOthers(agentId ?? '')
  // the first request of an agent's loop says what it runs on: the resolved model and its effort
  const isKnown = agentId ? await knowAgent($, agentId, true) : false
  if (agentId && isKnown) {
    const effort = e.effort === undefined ? undefined : String(e.effort)
    const known = (await read($, plans)).flatMap(p => p.agents ?? []).find(a => a.id === agentId)
    if (known && (known.model !== e.model || known.effort !== effort)) await editAgent($, agentId, a => ({ ...a, model: e.model, effort }))
    // a response of its own loop: it is no remote agent, and the usage of each response counts its tokens live
    await recordLoop($, agentId).catch(() => {})
  }
  if (agentId) {
    const own = send()
    let usage: TurnUsage | null = null
    let said = ''
    for await (const c of own) {
      if (c.kind === 'stop') usage = c.usage
      if (c.kind === 'text' && said.length < 1000) said += c.text
      yield c
    }
    noteWords(agentId, said)
    const result = await own.result
    await recordStepUsage($, agentId, usage, isKnown).catch(() => {})
    return result
  }

  // without the figure the main loop's text is all that is read
  if (!live.hasSpeed) {
    const own = send()
    const texts = new Map<number, string>()
    for await (const c of own) {
      if (c.kind === 'text') texts.set(c.index, (texts.get(c.index) ?? '') + c.text)
      yield c
    }
    const result = await own.result
    noted(texts, result)
    return result
  }

  // the main conversation's response, timed piece by piece for the footer's tokens per second; the footer is written
  // at most once a second, and only when what it reads changes
  const m = newMeter()
  const show = (value: Speed, isFinal = false) => {
    const label = `${speedLabel(value)}|${value.isLive}`
    m.shown = label
    // the figure turned off in the window: only a response's final figure is written, so the desktop is not drawn
    // anew every second for a figure nobody sees
    if (!live.isSpeedShown && !isFinal) return
    const t = performance.now()
    if (label === lastSpeed.label || (!isFinal && t - lastSpeed.at < WRITE_EVERY_MS)) return
    lastSpeed.label = label
    lastSpeed.at = t
    void update($, speed, () => value).catch(() => {})
  }
  const stream = send()
  // no piece comes while the response waits, so a clock looks in: a wait dims the figure instead of leaving it bright
  // (written at once: the wait is seen only on this tick, so a write held back here would leave it bright)
  const wait = $.clock.every(SHOW_EVERY_MS, () => {
    const t = performance.now()
    if (!isWaiting(m, t)) return
    endStretch(m)
    if (m.shown !== '') show({ rate: average(e.model, sofar(m, t)), isLive: false }, true)
  })
  let stop: { tokens: number | null; t: number } | null = null
  let isStopped = false
  const texts = new Map<number, string>()
  try {
    for await (const c of stream) {
      if (c.kind === 'text') texts.set(c.index, (texts.get(c.index) ?? '') + c.text)
      const t = performance.now()
      if (c.kind === 'stop') {
        stop = { tokens: c.usage?.output_tokens ?? null, t }
      } else {
        see(m, c, t)
        if (t - m.shownAt >= SHOW_EVERY_MS) {
          const now = sofar(m, t)
          const rate = average(e.model, now)
          // live while the response's own writing is being measured; dim while it thinks out of sight
          if (rate !== null) {
            m.shownAt = t
            show({ rate, isLive: m.visibleFrom !== null })
          }
        }
      }
      yield c
    }
    const result = await stream.result
    noted(texts, result)
    if (stop) {
      // the tools the API ran itself are known once the response is whole, each with when it started and ended; one
      // whose result never came waited until the end
      const uses: { startedAt: number; endedAt?: number }[] = result.serverToolUses ?? []
      const end = uses.length > 0 ? await $.clock.now() : 0
      const waited = uses.reduce((sum, u) => sum + (u.endedAt ?? end) - u.startedAt, 0)
      if (stop.tokens !== null) finish(m, e.model, stop.tokens, stop.t - waited, uses.length > 0)
      show({ rate: average(e.model), isLive: false }, true)
      isStopped = true
    }
    return result
  } finally {
    wait.cancel()
    // a response cut short leaves the average of those that finished, dimmed
    if (!isStopped && m.shown !== '') show({ rate: average(e.model), isLive: false }, true)
  }
}
