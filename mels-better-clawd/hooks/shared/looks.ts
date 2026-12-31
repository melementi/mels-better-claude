// Haiku's looks at the bars, and what finished here that teaches the next estimates
import { atom, update, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { NAME } from '../name'
import { paceFactor, effortOf, modelOf, roomFor, timeFor } from './tuning'
import { tuned } from './tuned'
import { TEXT_MAX, asKnown, getKnown, withPast, setKnown } from './history'
import { learnt } from './progress'
import { itemsOf, heardAt, SETTLE_MS, LOOK_GAP_MS, beatMs, QUIET, LOOKS_MAX, LOOKS_OPEN, lookAt, FAILS_MAX, REST_MS, SCHEMAS, readReply, withSaid, masked } from './scout'
import type { Known } from './history'
import type { Item as ScoutItem, Look as ScoutLook } from './scout'
import { lookOf, isLiveLook } from './rows'
import { profileOf } from './view'
import { live } from './live'
import { AGENTS } from './plan-model'
import { fromStore } from './saved'
import type { Past, Plan } from '../../types'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const isOpen = atom({ plugin: 'mels-better-clawd', key: 'isOpen' } as const, true)

// Haiku's looks (scout.ts): each item of a bar has its own, a request that is no part of the conversation, and nothing waits
// for it. The bars go by the words of their steps and the usual times until the first ones come, and for good if none
// does. A few at a time; none in a headless run, on a bar at rest, or with the switch off
export const looks = new Map<string, { key: string; since: number; at: number; count: number; startedAt: number; isDue: boolean; fails: number }>()

// looks that failed in a row, whatever the item, and until when all of them rest for it
let failsInRow = 0
let restsUntil = -Infinity
const openLooks = new Set<string>()

export async function syncScout($: EngineInterface, now: number, keyOf: (surface: string) => 'terminal' | 'app') {
  if (!live.isGuessing || now < restsUntil) return
  const list = await read($, plans)
  if (list.length === 0) return void looks.clear()
  // nobody sees the bars: nothing to ask for
  if (!(await read($, isOpen))) return
  const t = tuned()
  const want = { isEach: t.flags.stepLooks, agents: t.flags.agentLooks }
  const factor = paceFactor(t)
  const seen = new Set<string>()
  const due: [Plan, ScoutItem][] = []
  for (const p of list) {
    if (p.id === AGENTS && !t.flags.agentsBar) continue
    const items = itemsOf(p, want)
    const nameOf = (x: ScoutItem) => JSON.stringify([p.id, x.kind, x.id])
    for (const x of items) seen.add(nameOf(x))
    // an agent that waits for the person's permission holds its caller up too
    const agents = p.agents ?? []
    if (p.state !== 'running' || !(agents.some(a => a.state === 'running' && isLiveLook(lookOf(a))) || (live.isTurnLive && !agents.some(a => a.state === 'waiting')))) continue
    const atWork = items.filter(x => x.since !== null).length
    for (const x of items) {
      const name = nameOf(x)
      const startedAt = x.kind === 'agent' ? (x.since ?? 0) : p.startedAt
      const held = looks.get(name)
      const was = held?.startedAt === startedAt ? held : { key: '', since: now, at: -Infinity, count: 0, startedAt, isDue: true, fails: 0 }
      if (held !== was || was.key !== x.key) {
        // the first change not yet looked at starts the wait, so many in a row do not put the look off for good
        looks.set(name, { ...was, key: x.key, since: was.isDue ? was.since : now, isDue: true })
        continue
      }
      // with nothing heard of it since, a look can wait; one that failed is asked for again later and later
      const isQuiet = heardAt(x.kind === 'agent' ? x.id : '') <= was.at
      const later = 2 ** Math.min(5, was.fails)
      const isTime = was.isDue ? now - was.since >= SETTLE_MS && now - was.at >= LOOK_GAP_MS * factor * later : x.since !== null && now - was.at >= beatMs(now - x.since, atWork) * factor * later * (isQuiet ? QUIET : 1)
      if (isTime && was.count < LOOKS_MAX) due.push([p, x])
    }
  }
  for (const name of looks.keys()) if (!seen.has(name)) looks.delete(name)
  if (due.length === 0 || openLooks.size >= LOOKS_OPEN) return
  const surfaces = await Promise.resolve().then(() => $.session.surfaces()).catch(() => [])
  const profiles = await Promise.all(surfaces.map(x => profileOf($, keyOf(x))))
  // asked once there is someone to see it, so nothing is counted as asked before
  if (!profiles.some(x => x.bars)) return
  for (const [p, x] of due) {
    if (openLooks.size >= LOOKS_OPEN) return
    const name = JSON.stringify([p.id, x.kind, x.id])
    // one at a time of each, so an older answer never lands on a newer one
    if (openLooks.has(name)) continue
    const was = looks.get(name)
    const look = lookAt(p, x, now)
    if (!was || !look) continue
    // counted whatever comes back, so a failing service is asked no more often than a working one
    looks.set(name, { ...was, at: now, count: was.count + 1, isDue: false })
    openLooks.add(name)
    void takeLook($, p.id, p.startedAt, look)
      .catch(() => false)
      .then(isGood => {
        failsInRow = isGood ? 0 : failsInRow + 1
        if (failsInRow >= FAILS_MAX) {
          failsInRow = 0
          restsUntil = now + REST_MS
        }
        const held = looks.get(name)
        // one that failed is owed still, or an item asked for once would never have its answer
        if (held) looks.set(name, isGood ? { ...held, fails: 0 } : { ...held, fails: held.fails + 1, isDue: true })
        openLooks.delete(name)
      })
  }
}

// whether an answer came that could be read
async function takeLook($: EngineInterface, id: string, startedAt: number, look: ScoutLook): Promise<boolean> {
  const t = tuned()
  const model = modelOf(t, 'looks')
  const r = await $.model.complete({
    model: model === 'session' && live.sessionModel !== '' ? live.sessionModel : model === 'session' ? 'haiku' : model,
    system: look.system,
    prompt: look.prompt,
    schema: SCHEMAS[look.kind],
    maxTokens: roomFor(t, 'looks', look.kind === 'job' ? 1500 : 400),
    timeoutMs: timeFor(t, 'looks', 25_000),
    ...effortOf(t, 'looks', live.sessionModel),
  })
  const said = r.isAnswered ? readReply(r.text, look) : null
  if (!said) {
    $.ui.log(`${NAME}: a look at the ${look.kind} gave nothing (${r.isAnswered ? 'not readable' : r.reason})`, { to: 'debug' })
    return false
  }
  // turned off while it was out
  if (live.isGuessing) await update($, plans, list => list.map(p => (p.id === id && p.startedAt === startedAt ? withSaid(p, look, said) : p)))
  return true
}

// what finished here teaches the next estimates (history.ts): read at the start, written as a job or an agent ends. The store
// is read again before each write, as other sessions add to it too
export const PAST = 'past'
const learned = new Set<string>()

export async function syncPast($: EngineInterface, list: readonly Plan[]) {
  if (!tuned().flags.learn) return
  const all = list.map(p => learnt(p, (i, t) => learned.has(`${i} ${t}`)))
  const fresh = (items: Past[]) => items.filter(p => !learned.has(`${p.i} ${p.t}`)).map(p => ({ ...p, t: masked(p.t).slice(0, TEXT_MAX) }))
  const jobs = fresh(all.flatMap(x => x.jobs))
  const steps = fresh(all.flatMap(x => x.steps))
  const agents = fresh(all.flatMap(x => x.agents))
  if (jobs.length + agents.length + steps.length === 0) return
  for (const p of all.flatMap(x => [...x.jobs, ...x.agents, ...x.steps])) learned.add(`${p.i} ${p.t}`)
  if (learned.size > 1000) learned.clear()
  await keepPast($, { jobs, agents, steps, small: [] })
}

// adds what is new to what the store holds by now
export async function keepPast($: EngineInterface, more: Required<Known>) {
  const held = asKnown((await fromStore($, PAST)) ?? getKnown())
  const next: Known = { jobs: withPast(held.jobs, more.jobs, true), agents: withPast(held.agents, more.agents), steps: withPast(held.steps ?? [], more.steps), small: withPast(held.small ?? [], more.small) }
  setKnown(next)
  await Promise.resolve()
    .then(() => $.store.set(PAST, next))
    .catch(() => {})
}
