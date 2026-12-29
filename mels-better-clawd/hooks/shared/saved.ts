// the bars saved per session in the plugin's store
import { atom, update, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { NAME, OLD_NAME } from '../name'
import { bringDetails } from './agents'
import { live } from './live'
import { heldIn, storePaths } from './move-in'
import { AGENTS } from './plan-model'
import { agentHome } from './runs'
import type { Plan } from '../../types'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])

// $.state lives as long as the process, so the bars are kept per session in the plugin's store as well
const SAVED = 'plans:'
const KEEP_SESSIONS = 20
// the sessions where a bar was closed here, and when one last was: an older copy in another store stays out
const CLOSED = 'closed'
const KEEP_CLOSED = 200
// the other stores that can hold a session's bars: the mod of the other app, and the one mod both came from, which a
// session still running during the update goes on writing to
const ELSEWHERE = [NAME.endsWith('-cli') ? NAME.slice(0, -'-cli'.length) : `${NAME}-cli`, OLD_NAME]

// what was saved last, as text: every read of $.state is a fresh copy, so only the content tells a change
let lastSaved = ''

// what this process last wrote or restored under the session's key, null before it has done either. A key that reads
// otherwise at session.end was written by another process: the session was resumed while this one lived on (an SSH
// connection that dropped)
let written: string | null = null
// whether it has had bars under that key, so that a key gone at session.end may mean they were closed since
let hadBars = false

// when a save last failed: the timer tries a store that cannot be written again after SAVE_RETRY_MS, not every second;
// session.end, the last chance, tries it at once
let saveFailedAt = -Infinity
const SAVE_RETRY_MS = 30_000

// the store is a file the host keeps, and one it cannot read (cut short or left empty by a crash) throws on every call:
// that costs the saved bars and the auto-close choice, never the session start or the clock that runs after it
export async function fromStore($: EngineInterface, key: string): Promise<unknown> {
  return Promise.resolve()
    .then(() => $.store.get(key))
    .catch(() => undefined)
}

// what a restore would bring back (restorePlans): the task bars without their agent rows. The rows change every second
// while agents work, so saving them would write the store every second for nothing
const savedForm = (list: readonly Plan[]): Plan[] => list.filter(p => p.id !== AGENTS).map(p => ({ ...p, agents: [], agentsDoneAt: null }))

type Closed = { id: string; at: number }

const asClosed = (held: unknown): Closed[] => {
  return Array.isArray(held) ? held.filter((c): c is Closed => typeof c?.id === 'string' && typeof c.at === 'number') : []
}

async function closedSessions($: EngineInterface): Promise<Closed[]> {
  return asClosed(await fromStore($, CLOSED))
}

async function noteClosed($: EngineInterface, id: string, at?: number) {
  const others = (await closedSessions($)).filter(c => c.id !== id)
  await $.store.set(CLOSED, [...others, { id, at: at ?? (await $.clock.now()) }].slice(-KEEP_CLOSED))
}

// when these bars were last worked on: the latest time any of them records, NaN with none. A step's workedAt and Haiku's
// `at` run on the bar's own clock, so they do not count
function activityOf(list: readonly Plan[]): number {
  const times = list
    .flatMap(p => [p.startedAt, p.endedAt, p.pausedAt, p.agentsDoneAt, ...p.stages.flatMap(s => s.steps).map(st => st.doneAt), ...(p.agents ?? []).flatMap(a => [a.startedAt, a.endedAt])])
    .filter((t): t is number => typeof t === 'number')
  return times.length > 0 ? Math.max(...times) : NaN
}

// `atEnd` is session.end's save, with what the key held as it was just read and whether another process left it so
async function savePlans($: EngineInterface, list: Plan[], text: string, atEnd?: { held: unknown; isOthers: boolean }) {
  lastSaved = text
  const session = live.shownSession
  const key = SAVED + session
  try {
    // a bar the last save held is gone: it was closed. Not one that only another process had
    const before = atEnd ? atEnd.held : await fromStore($, key)
    if (!atEnd?.isOthers && Array.isArray(before) && before.filter(isSavedPlan).some(p => p.id !== AGENTS && !list.some(q => q.id === p.id))) await noteClosed($, session)
    if (list.length === 0) {
      await $.store.delete(key)
      written = ''
      return
    }
    // session.end's short bound can cut a $ call in flight, and a cut between a delete and a set would leave the
    // session nothing to resume: there the save only writes over the key, left where the timer's last save put it
    if (atEnd) return void (await $.store.set(key, list))
    // set keeps a key where it first went in the store's order, so the session goes to the end anew: the
    // sessions trimmed are the ones left alone longest, not the ones saved first
    await $.store.delete(key)
    await $.store.set(key, list)
    written = text
    hadBars = true
  } catch {
    // a store the host cannot write (fromStore) costs this save, not the bars on screen. It is owed, even if the bars
    // never change again (the delete may have gone through), and tried again once the store has had a while
    lastSaved = ''
    saveFailedAt = await $.clock.now()
    return
  }
  // the current session counts as one of the kept, whatever its place in the store's order; a trim that fails leaves
  // old sessions a while longer and this one saved
  await Promise.resolve()
    .then(async () => {
      const keys = (await $.store.keys()).filter(k => k.startsWith(SAVED) && k !== key)
      for (const old of keys.slice(0, Math.max(0, keys.length - (KEEP_SESSIONS - 1)))) await $.store.delete(old)
    })
    .catch(() => {})
}

// a bar taken away is saved at once: a reload before the next tick would find the state empty and bring the session's
// saved bars back
export async function saveNow($: EngineInterface) {
  if (live.shownSession === '') return
  const list = savedForm(await read($, plans))
  const text = JSON.stringify(list)
  if (text === lastSaved || (await $.clock.now()) - saveFailedAt < SAVE_RETRY_MS) return
  await savePlans($, list, text)
}

// a saved bar as the store hands it back: a file written over by hand or cut short can hold anything, and one bar
// without the parts the drawings read would fail every draw of the band, or the session start
const isSavedPlan = (p: unknown): p is Plan => {
  const v = p as Plan | null
  return (
    typeof v === 'object' && v !== null && typeof v.id === 'string' && typeof v.title === 'string' && typeof v.state === 'string' &&
    Array.isArray(v.stages) &&
    v.stages.every(s => typeof s === 'object' && s !== null && Array.isArray(s.steps) && s.steps.every(t => typeof t === 'object' && t !== null && typeof t.title === 'string'))
  )
}

// what one store holds of a session: its bars, and when a bar of it was last closed there
type Side = { list: Plan[]; closedAt: number | undefined }

const sideOf = (saved: unknown, closed: unknown, id: string): Side => ({ list: Array.isArray(saved) ? saved.filter(isSavedPlan) : [], closedAt: asClosed(closed).find(c => c.id === id)?.at })

// the session as the other stores hold it (ELSEWHERE). Their files are only read; one that is missing or cannot be
// read holds nothing
async function sidesElsewhere($: EngineInterface, id: string): Promise<Side[]> {
  const pathOf = await storePaths($).catch(() => null)
  const sides: Side[] = []
  for (const mod of ELSEWHERE) {
    const path = pathOf?.(mod)
    if (!path) continue
    const held = Object.fromEntries(heldIn(await $.fs.read(path).catch(() => '')))
    sides.push(sideOf(held[SAVED + id], held[CLOSED], id))
  }
  return sides
}

// The one rule for a session held in several stores: a store's time is the later of its bars' activity and its closing,
// and the latest one is the session, also when it has no bars left. The first of the list is this mod's own: it stays
// on a tie, and where its bars have no times to compare. A store with neither bars nor a closing does not count.
// Two stores with the very same closing are one a copy of the other: there the one that still has the bars wins over
// one that has lost them since (trimmed)
function latestSide(sides: readonly Side[]): Side | undefined {
  const timeOf = ({ list, closedAt }: Side) => {
    const times = [activityOf(list), closedAt ?? NaN].filter(t => !Number.isNaN(t))
    return times.length > 0 ? Math.max(...times) : NaN
  }
  return sides.filter(s => s.list.length > 0 || s.closedAt !== undefined).reduce<Side | undefined>((best, s) => {
    if (best === undefined || timeOf(s) > timeOf(best)) return s
    return best.list.length === 0 && s.list.length > 0 && s.closedAt !== undefined && s.closedAt === best.closedAt ? s : best
  }, undefined)
}

// agents do not outlive the process that ran them, so a restored bar comes back without strips, and the mod's
// own Agents bar, which only ever showed them, does not come back at all
export async function restorePlans($: EngineInterface, id: string) {
  live.shownSession = id
  // taken before the first wait: the swap that brought it may be over by then
  const { carried } = live
  live.carried = null
  // nothing saved is nothing to delete
  lastSaved = '[]'
  hadBars = false
  const saved = await fromStore($, SAVED + id)
  written = saved === undefined ? '' : JSON.stringify(saved)
  // the session may have gone on in the other app, or in the old mod
  const mine = sideOf(saved, await fromStore($, CLOSED), id)
  const side = latestSide([mine, ...(await sidesElsewhere($, id))])
  const bars = side?.list ?? []
  // a closing taken over is this store's too from now on, the bars it left first: a cut between leaves the older copy older
  if (side && side !== mine && side.closedAt !== undefined) {
    const { closedAt } = side
    await Promise.resolve().then(async () => {
      if (bars.length > 0) await $.store.set(SAVED + id, savedForm(bars))
      else await $.store.delete(SAVED + id)
      written = bars.length > 0 ? JSON.stringify(savedForm(bars)) : ''
      await noteClosed($, id, closedAt)
    }).catch(() => {})
  }
  // a branch of the session just left: nothing is saved under its id, and its bars and running agents go on
  if (!side && carried && carried.list.length > 0) {
    const { list: brought, details: records } = carried
    hadBars = true
    await bringDetails($, records)
    for (const p of brought) for (const a of p.agents ?? []) if (a.state === 'running' || a.state === 'waiting') agentHome.set(a.id, p.id)
    await update($, plans, shown => [...brought.filter(p => !shown.some(s => s.id === p.id)), ...shown])
    lastSaved = ''
    return
  }
  const list = bars.filter(p => p.id !== AGENTS).map(p => ({ ...p, agents: [], agentsDoneAt: null }))
    // closed in the middle of its work, a bar's clock stopped at the last step it finished, not now
    .map(p => (p.state === 'done' || p.pausedAt != null ? p : { ...p, pausedAt: Math.max(p.startedAt, ...p.stages.flatMap(s => s.steps).map(st => st.doneAt ?? 0)) }))
  if (list.length === 0) return
  hadBars = true
  // bars the session made before the timer noticed the switch stay, after the restored ones
  await update($, plans, shown => [...list.filter(p => !shown.some(s => s.id === p.id)), ...shown])
  // lastSaved stays behind, so the next tick saves the session again and an opened session counts as used
  lastSaved = ''
}

// the session's last save, before the host wipes $.state. Even unchanged: other sessions may have trimmed this one's
// bars since (KEEP_SESSIONS). What another process wrote or closed since stays where it is newer than these
export async function saveAtEnd($: EngineInterface) {
  const list = savedForm(await read($, plans))
  const text = JSON.stringify(list)
  if (list.length === 0 && text === lastSaved) return
  // the one read before the write: session.end's time is short
  const held = await fromStore($, SAVED + live.shownSession)
  // another process changed the key: it wrote it, or the key is gone though there were bars
  const isOthers = held === undefined ? hadBars && list.length > 0 : written !== null && JSON.stringify(held) !== written
  if (isOthers) {
    // a bar closed since these were worked on stays closed. A key trimmed by other sessions has no closing noted
    const closedAt = (await closedSessions($)).find(c => c.id === live.shownSession)?.at
    if (closedAt !== undefined && closedAt > activityOf(list)) return
    // what another wrote stays unless these were worked on later. A tie, or bars with no times to compare, leaves it
    if (held !== undefined && !(activityOf(Array.isArray(held) ? held.filter(isSavedPlan) : []) < activityOf(list))) return
  }
  await savePlans($, list, text, { held, isOthers })
}
