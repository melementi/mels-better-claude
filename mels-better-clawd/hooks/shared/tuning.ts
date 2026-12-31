// The finer choices of the settings window: which model and how much effort each request of the mod gets, how often it
// asks, and a switch for each feature that has none of its own elsewhere. One object in the store and in $.state, so a new
// choice is a line here and a row in the window. No engine import, so a plugin test can read it.
import { hasOwnEffort } from './models'
import type { Tuning } from '../../types'

// the requests the mod makes
export type Duty = keyof Tuning['duties']
export const DUTIES: readonly Duty[] = ['looks', 'next', 'know', 'chat', 'agent']
export type ModelPick = Tuning['duties'][Duty]['model']
export type EffortPick = Tuning['duties'][Duty]['effort']

export type Level = Exclude<EffortPick, 'auto' | 'session'>

// 'auto': what is recommended for that request (AUTO below); 'session': the conversation's own model
export const MODELS: readonly ModelPick[] = ['auto', 'session', 'haiku', 'sonnet', 'opus', 'fable']
// 'session': none is named, so a request over the conversation runs at the session's level, and one of another model at that
// model's own
export const EFFORTS: readonly EffortPick[] = ['auto', 'session', 'low', 'medium', 'high', 'xhigh', 'max']
export const PACES: readonly Tuning['pace'][] = ['calm', 'normal', 'often']
export const COUNTS: readonly number[] = [1, 2, 3, 4, 5]
export const ROW_COUNTS: readonly number[] = [3, 5, 8]

// What Auto stands for, by measurement (2026-12-30):
// - looks, 48 replayed lists: Haiku guessed as well at low as at medium or high, for less. Sonnet was off by a factor of 1.8
//   and not 2.1, at eleven times the cost.
// - next, 14 past conversations judged blind: the session's model did far better on the whole conversation (7.7 of 10) than
//   Haiku (4.5) on its latest part, and a lower effort saved nothing, as the prompt asks for no deliberation.
// - chat: other models had not seen the files read. At low the answers were as right as at xhigh and came in three quarters
//   of the time.
// - know, agent: not measured. An agent takes no effort from a mod.
export const AUTO: Record<Duty, { model: Exclude<ModelPick, 'auto'>; effort: Level | 'session' }> = {
  looks: { model: 'haiku', effort: 'low' },
  next: { model: 'session', effort: 'session' },
  know: { model: 'session', effort: 'session' },
  chat: { model: 'session', effort: 'low' },
  agent: { model: 'session', effort: 'session' },
}

const PICK = { model: 'auto', effort: 'auto' } as const
export const DEFAULT_TUNING: Tuning = {
  v: 2,
  duties: { looks: PICK, next: PICK, know: PICK, chat: PICK, agent: PICK },
  pace: 'normal',
  nextCount: 3,
  rowCount: 5,
  flags: {
    // replayed over 26 past lists the steps' own looks changed nothing (off by a factor of 2.39 with and without them)
    stepLooks: false,
    agentLooks: true,
    learn: true,
    askAmber: true,
    chimeAsk: true,
    chimeDone: true,
    modelColors: true,
    stepLine: true,
    agentsBar: true,
    sideChat: true,
    nextGhost: true,
    nextActions: true,
    voice: true,
    // the backdrops stand still until it is turned on
    motion: false,
    // the app's own task list is left out, as the bar shows its steps (desktop/app-list.ts)
    hideAppList: false,
    // the note that asks for short replies, in app sessions (desktop/notes.ts); shortReplies is the terminal's
    appShortReplies: false,
    cache: true,
    // Performance mode: nothing the mod draws is animated; the bars and agent rows are plain, a backdrop stands still
    plain: false,
    // the terminal's: Claude is asked to list its steps, and a job without a list has a line
    listSteps: true,
    shortLine: true,
    // diagrams and images are drawn, in a local Windows session too
    visuals: true,
    visualsLocal: true,
    // Claude is asked for short replies; long ones are folded on screen
    shortReplies: true,
    foldReplies: false,
  },
}
export type Flag = keyof Tuning['flags']

const obj = (v: unknown) => (v !== null && typeof v === 'object' ? v : {}) as Record<string, unknown>
const oneOf = <T>(list: readonly T[], v: unknown, or: T): T => (list.includes(v as T) ? (v as T) : or)

// Before version 2 there was no Auto for a model, and Auto for an effort named none. The choices are stored whole, so the
// defaults of then stand in the store as if they were picked: those become Auto, and any other pick keeps what it meant.
// `isLowered`: the desktop had made low effort the side chat's default
const BEFORE: Record<Duty, { model: string; effort: string }> = {
  looks: { model: 'haiku', effort: 'low' },
  next: { model: 'session', effort: 'auto' },
  know: { model: 'session', effort: 'auto' },
  chat: { model: 'session', effort: 'auto' },
  agent: { model: 'session', effort: 'auto' },
}
function sinceTwo(k: Duty, x: Record<string, unknown>, isLowered: boolean): Record<string, unknown> {
  const was = k === 'chat' && isLowered ? { model: 'session', effort: 'low' } : BEFORE[k]
  const { model = was.model, effort = was.effort } = x
  if (model === was.model && effort === was.effort) return PICK
  return { model, effort: effort === 'auto' ? 'session' : effort }
}

export const isCurrent = (value: unknown) => Number(obj(value).v) >= 2

// a stored value of any age or shape: a missing or odd field takes its default
export function asTuning(value: unknown, isLowered = false): Tuning {
  const d = DEFAULT_TUNING
  const held = obj(value)
  const duties = obj(held.duties)
  const flags = obj(held.flags)
  return {
    v: 2,
    duties: Object.fromEntries(DUTIES.map(k => {
      const x = isCurrent(held) ? obj(duties[k]) : sinceTwo(k, obj(duties[k]), isLowered)
      return [k, { model: oneOf(MODELS, x.model, d.duties[k].model), effort: oneOf(EFFORTS, x.effort, d.duties[k].effort) }]
    })) as Tuning['duties'],
    pace: oneOf(PACES, held.pace, d.pace),
    nextCount: oneOf(COUNTS, held.nextCount, d.nextCount),
    rowCount: oneOf(ROW_COUNTS, held.rowCount, d.rowCount),
    flags: Object.fromEntries((Object.keys(d.flags) as Flag[]).map(k => [k, typeof flags[k] === 'boolean' ? flags[k] : d.flags[k]])) as Tuning['flags'],
  }
}

// the model a request runs on, Auto worked out; 'session' is the conversation's own
export const modelOf = (t: Tuning, duty: Duty): Exclude<ModelPick, 'auto'> => {
  const { model } = t.duties[duty]
  return model === 'auto' ? AUTO[duty].model : model
}
// The level a request names, null for none. `session` is the id of the session's model: Auto names a level over the
// conversation only where the model takes one beside it, as on any other the first request then writes the whole
// conversation to the prompt cache anew (22 cents and not 8 for one of 65,000 tokens on Opus 4.8)
export function levelOf(t: Tuning, duty: Duty, session: string): Level | null {
  const { effort } = t.duties[duty]
  if (effort !== 'auto') return effort === 'session' ? null : effort
  const best = AUTO[duty].effort
  // the looks are no part of the conversation, so nothing of it is read
  return best === 'session' || (duty !== 'looks' && modelOf(t, duty) === 'session' && !hasOwnEffort(session)) ? null : best
}
export function effortOf(t: Tuning, duty: Duty, session: string): { effort?: Level } {
  const effort = levelOf(t, duty, session)
  return effort === null ? {} : { effort }
}

// Room and time for a request with a limit. A model's thinking is paid out of the same maxTokens as the reply and grows
// with the effort: without room for it the reply is cut off before it starts. With none named it is the model's own effort,
// medium for Haiku and up to high for the others
const THINKING = { low: 1000, medium: 4000, high: 8000, xhigh: 16_000, max: 24_000 }
const TIMES = { low: 1, medium: 1, high: 2, xhigh: 3, max: 3 }
// no more than the smallest limit of a model that takes an effort
const MOST = 32_000
const thinks = (t: Tuning, duty: Duty): Level => levelOf(t, duty, '') ?? (modelOf(t, duty) === 'haiku' ? 'medium' : 'high')
// `words` for the reply alone; Haiku at low effort does without the rest
export const roomFor = (t: Tuning, duty: Duty, words: number) => (modelOf(t, duty) === 'haiku' && thinks(t, duty) === 'low' ? words : Math.min(MOST, words + THINKING[thinks(t, duty)]))
// `ms` at the usual effort
export const timeFor = (t: Tuning, duty: Duty, ms: number) => ms * TIMES[thinks(t, duty)]

// the times between looks, against the usual ones (scout.ts)
export const paceFactor = (t: Tuning) => ({ calm: 2, normal: 1, often: 0.6 })[t.pace]
