// what a bar says: shares, percents, the words of the pill, the counts and the step line
import { tuned } from './tuned'
import { modelName } from './models'
import { lookOf, isLiveLook, elapsed, rowText, teamText } from './rows'
import type { Look } from './rows'
import { titlesOf, progressOf, isTimed, heldAt, steadyLeft, agentShare, leftText, shortLeft, titleKey } from './progress'
import type { Progress, Share } from './progress'
import { currentKey, nowText } from './scout'
import type { Plan, AgentRun } from '../../types'
import { AGENTS, isFinished, atHead, stepTimes } from './plan-model'
import type { Where } from './plan-model'

// how far each bar is, as last worked out: kept for PROGRESS_MS, so a redraw in between draws the same picture, and in
// whole percents. It never goes back while the bar's steps stay the same (a step running over its time would pull it)
const PROGRESS_MS = 5000
const sigs = new WeakMap<Plan, string>()
function sigOf(p: Plan): string {
  const known = sigs.get(p)
  if (known !== undefined) return known
  const atWork = (p.agents ?? []).filter(a => isLiveLook(lookOf(a)))
  const sig = JSON.stringify([p.state, p.startedAt, p.pausedAt ?? null, p.scout?.left ?? null, p.scout?.whole ?? null, p.stages.map(s => s.steps.map(st => [st.title, st.status])), atWork.map(a => [a.id, a.startedAt, a.told?.at ?? null])])
  sigs.set(p, sig)
  return sig
}
export const progressed = new Map<string, { sig: string; list: string; key: string; at: number; value: Progress }>()
export function shownProgress(p: Plan, now: number): Progress {
  const isBatch = p.id === AGENTS
  // a frame asks for the same bar object several times, thirty times a second
  const sig = sigOf(p)
  const held = progressed.get(p.id)
  if (held?.sig === sig && now - held.at < PROGRESS_MS && now >= held.at) return held.value
  // its place too: two steps may have the same words
  const key = isBatch ? '' : `${p.stages.flatMap(s => s.steps).filter(st => isFinished(st.status)).length} ${currentKey(p)}`
  // the batch's steps are its agents, put in another order as they end
  // a finished bar opened again starts below its 100 %
  const list = JSON.stringify([p.startedAt, p.state === 'done', isBatch ? titlesOf(p).sort() : titlesOf(p)])
  const raw = progressOf(p, now)
  const whole = (f: number) => Math.floor(f * 100) / 100
  const value = isTimed(p) || isBatch ? heldAt(raw, Math.max(whole(raw.frac), held?.list === list ? held.value.frac : 0)) : raw
  if (value.step) value.step = { ...value.step, frac: Math.max(whole(value.step.frac), held?.list === list && held.key === key ? (held.value.step?.frac ?? 0) : 0) }
  const isSame = held?.list === list
  value.left = steadyLeft(value.left, isSame ? held.value.left : null)
  // the last step ends with the bar
  const isLast = p.stages.flatMap(s => s.steps).filter(st => !isFinished(st.status)).length === 1
  if (value.step) value.step.left = isLast ? (value.left ?? 0) : Math.min(value.left ?? Infinity, steadyLeft(value.step.left, isSame && held.key === key ? (held.value.step?.left ?? null) : null) ?? 0)
  progressed.set(p.id, { sig, list, key, at: now, value })
  return value
}
// how far an agent is, kept and held the same way; one that failed stands where it was, a resting one has no share
export const lanes = new Map<string, { sig: string; startedAt: number; at: number; value: Share | null }>()
export function shownShare(a: AgentRun, now: number): Share | null {
  const look = lookOf(a)
  const sig = JSON.stringify([look, a.startedAt, a.told?.at ?? null])
  const held = lanes.get(a.id)
  if (held?.sig === sig && now - held.at < PROGRESS_MS && now >= held.at) return held.value
  const before = held?.startedAt === a.startedAt ? held.value : null
  const raw = look === 'error' ? (before ?? { frac: 0, left: 0 }) : agentShare(a, now)
  const value = raw && { left: steadyLeft(raw.left, before?.left ?? null) ?? 0, frac: Math.max(Math.floor(raw.frac * 100) / 100, before?.frac ?? 0) }
  lanes.set(a.id, { sig, startedAt: a.startedAt, at: now, value })
  return value
}
// the pill of a bar with a time to tell holds its share too, so the figure beside the title is left out there
export const hasShareInPill = (p: Plan, now: number) => leftLabel(p, now) !== ''
// what a bar says of its time; only while it is at work or waits
export const leftLabel = (p: Plan, now: number) => (p.state === 'running' || p.state === 'needs_input' ? leftText(shownProgress(p, now).left) : '')
// the words of the pill that rides at the head of a bar's fill: the time left and the share done ("~13m 41%"), the time it took once done.
// Where there is no time to tell (a plan's bar, a failed one) its place in the count. What is worked on has a line of its
// own under the bar, and that it waits for the person stands beside the title
export function pillText(p: Plan, now: number): string {
  if (p.state === 'done') return p.endedAt ? elapsed(p.endedAt - p.startedAt) : 'Done'
  const w = atHead(p)
  if (hasShareInPill(p, now)) return `${leftLabel(p, now).replace(' left', '')} ${percent(p, now)}%`
  return `${Math.min(w.total, w.pos + (p.id === AGENTS ? 0 : 1))} of ${w.total}`
}
// a bar at work has a line of its own for the step being worked on, under the bar and over its agents
export const hasSection = (p: Plan) => tuned().flags.stepLine && p.id !== AGENTS && (p.state === 'running' || p.state === 'needs_input') && currentKey(p) !== ''
// the counts beside a bar's title: "2 of 7 steps · 3 agents at work"
export function countsText(p: Plan): string {
  const steps = p.stages.flatMap(s => s.steps)
  const all = p.agents ?? []
  const atWork = all.filter(a => isLiveLook(lookOf(a))).length
  if (p.id === AGENTS) return [all.some(a => lookOf(a) === 'done' || lookOf(a) === 'error') ? hiddenText(all) : '', atWork > 0 ? `${atWork} at work` : ''].filter(Boolean).join(' · ')
  return `${steps.filter(st => isFinished(st.status)).length} of ${plural(steps.length, 'step')}${atWork > 0 ? ` · ${plural(atWork, 'agent')} at work` : ''}`
}
export const share = (f: number) => `${Math.min(100, Math.round(f * 100))}%`
// an agent as its row names it: Haiku's title once there is one; a teammate keeps the name it is spoken to by
export const named = (a: AgentRun): AgentRun => (a.short ? { ...a, title: a.kind === 'teammate' ? `${a.title}: ${a.short}` : a.short } : a)

// the desktop drops an Svg whose alt is empty, so every drawing says what it shows
export function stripAlt(p: Plan, key: string, now: number, hidden: number): string {
  const run = (p.agents ?? []).find(x => x.id === key)
  const a = run && named(run)
  const at = a && isLiveLook(lookOf(a)) ? shownShare(a, now) : null
  if (a) return `agent ${rowText(a, now, 400)}${at ? `, ${share(at.frac)}, about ${leftText(at.left).replace('~', '')}` : ''}${a.model ? `, ${modelName(a.model)}` : ''}${a.kind === 'teammate' && a.team ? ` (team ${a.team})` : ''}`
  if (key.startsWith('team-')) {
    const team = key.slice(5)
    return teamText(team, (p.agents ?? []).filter(x => x.kind === 'teammate' && x.team === team))
  }
  return `${plural(hidden, 'more agent')}`
}

// how the rows left out of a big batch ended: "4 done · 1 failed"; a count of zero is left out, but one is always said
export function hiddenText(hidden: readonly AgentRun[]): string {
  const failed = hidden.filter(a => a.state === 'error').length
  const done = hidden.filter(a => a.state === 'done').length
  return failed > 0 ? `${done > 0 ? `${done} done · ` : ''}${failed} failed` : `${done} done`
}

// the hover layer's words: what its tips show, the time the latest finished steps took, for a person who hears the
// band instead of pointing at its marks
export function timesAlt(p: Plan): string {
  const last = [...stepTimes(p).steps].sort(([a], [b]) => (a.doneAt ?? 0) - (b.doneAt ?? 0)).slice(-3)
  if (last.length) return `${p.title}: ${last.map(([st, ms]) => `${st.title} took ${elapsed(ms)}`).join(', ')}`
  // steps sent finished, a bar closed by its state, the Agents bar's agents: finished, with no time to read
  const steps = p.stages.flatMap(s => s.steps)
  const ended = p.state === 'done' ? steps.length : steps.filter(st => isFinished(st.status)).length
  return `${p.title}: ${ended ? `${ended} of ${plural(steps.length, 'step')} finished, no times` : 'no step finished yet'}`
}

// an unfinished bar stops at 99%: 199 of 200 steps would otherwise round up to 100%
export function percent(p: Plan, now: number): number {
  if (p.state === 'done') return 100
  return Math.min(99, Math.round(shownProgress(p, now).frac * 100))
}
// the words of an agent's pill: the time it has left, or that it waits
export const laneFace = (look: Look, at: Share | null) => (look === 'waiting' ? '?' : look === 'running' && at ? shortLeft(at.left) : '')

// its words, after the stage's where a plan has several, and what stands at its right edge
export function sectionText(p: Plan): string {
  const key = currentKey(p)
  const stage = p.stages.length > 1 ? p.stages.find(s => s.steps.some(st => !isFinished(st.status) && titleKey(st.title) === key))?.name : ''
  return `${stage ? `${stage}: ` : ''}${nowText(p)}`
}
export const sectionCount = (p: Plan, w: Where) => (p.state === 'needs_input' ? 'waiting for you' : `step ${Math.min(w.total, w.pos + 1)} of ${w.total}`)

export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
