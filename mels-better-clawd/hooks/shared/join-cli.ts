// The terminal's part of the mod was a mod of its own for a few days, with a store of its own. Where both were in use, the
// two sets of choices become one, once. No choice in a store says when it was made, so there is no newest one: what only one
// screen has comes from the mod that drew it, and of the rest a choice that was changed wins over a default, this store's
// own first.
import { asKnown, withPast } from './history'
import { asNextMode } from './next-card'
import { DEFAULT_TUNING, DUTIES, asTuning } from './tuning'
import type { Flag } from './tuning'
import { asView } from './view'
import type { Tuning } from '../../types'

type Held = Record<string, unknown>

// the features only a terminal has
const TERMINAL_FLAGS: readonly Flag[] = ['listSteps', 'shortLine', 'visuals', 'visualsLocal', 'shortReplies', 'foldReplies', 'voice']
// and those only an app has: the terminal mod's store may still hold what the one mod before both had there
const APP_FLAGS: readonly Flag[] = ['motion', 'cache', 'hideAppList', 'appShortReplies']
const TERMINAL_KEYS = ['shade', 'promptButtons']
// on by default, so off is what somebody chose
const SHARED_SWITCHES = ['autoclose', 'sounds', 'timeGuess']
// a session's bars are looked up in the other store when it is opened (saved.ts)
const isSaved = (key: string) => key.startsWith('plans:') || key === 'closed' || key === 'moved'

const tuningIn = (s: Held) => asTuning(s.tuning2 ?? s.tuning, s.tuning2 == null && s.sideChatLow === true)

export function joinTuning(own: Tuning, cli: Tuning): Tuning {
  const d = DEFAULT_TUNING
  const pick = <T>(a: T, b: T, usual: T): T => (JSON.stringify(a) === JSON.stringify(usual) ? b : a)
  return {
    v: own.v,
    // You should know was never the terminal's
    duties: Object.fromEntries(DUTIES.map(k => [k, k === 'know' ? own.duties[k] : pick(own.duties[k], cli.duties[k], d.duties[k])])) as Tuning['duties'],
    pace: pick(own.pace, cli.pace, d.pace),
    nextCount: pick(own.nextCount, cli.nextCount, d.nextCount),
    rowCount: pick(own.rowCount, cli.rowCount, d.rowCount),
    flags: Object.fromEntries((Object.keys(d.flags) as Flag[]).map(k => [k, TERMINAL_FLAGS.includes(k) ? cli.flags[k] : APP_FLAGS.includes(k) ? own.flags[k] : pick(own.flags[k], cli.flags[k], d.flags[k])])) as Tuning['flags'],
  }
}

// each mod's switch was for its own screens
function joinNext(own: unknown, cli: unknown): string {
  const isApps = own === 'everywhere' || own === 'apps'
  const isTerminal = asNextMode(cli) !== 'off'
  return isApps ? (isTerminal ? 'everywhere' : 'apps') : isTerminal ? 'terminal' : 'off'
}

// what to write into the store that holds `own`, `cli` being the other one's content, null where there is none. The same
// again where a first run was cut off
export function joined(own: Held, cli: Held | null): [string, unknown][] {
  const out: Held = {}
  if (own.nextSteps != null || cli?.nextSteps != null) out.nextSteps = joinNext(own.nextSteps, cli?.nextSteps)
  if (cli) {
    for (const [key, value] of Object.entries(cli)) if (value != null && !isSaved(key) && !(key in out) && (own[key] == null || TERMINAL_KEYS.includes(key))) out[key] = value
    for (const key of SHARED_SWITCHES) if (own[key] != null && cli[key] === false) out[key] = false
    if (cli.view != null) out.view = { ...asView(own.view), terminal: asView(cli.view).terminal }
    if (cli.tuning2 != null || cli.tuning != null) {
      out.tuning2 = joinTuning(tuningIn(own), tuningIn(cli))
      delete out.tuning
      delete out.sideChatLow
    }
    if (own.past != null && cli.past != null) {
      const [a, b] = [asKnown(cli.past), asKnown(own.past)]
      // the latest are the ones kept, so the two lists go by when the work began
      const both = (x: typeof a.jobs = [], y: typeof a.jobs = [], isJob = false) => withPast([], [...withPast(x, y, isJob)].sort((p, q) => (p.i ?? 0) - (q.i ?? 0)), isJob)
      out.past = { jobs: both(a.jobs, b.jobs, true), agents: both(a.agents, b.agents), steps: both(a.steps, b.steps), small: both(a.small, b.small) }
    }
  }
  return Object.entries(out)
}
