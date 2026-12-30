// The finer choices of the settings window: which model and how much effort each request of the mod gets, how often it
// asks, and a switch for each feature that has none of its own elsewhere. One object in the store and in $.state, so a new
// choice is a line here and a row in the window. No engine import, so a plugin test can read it.
import type { Tuning } from '../../types'

// the requests the mod makes
export type Duty = keyof Tuning['duties']
export const DUTIES: readonly Duty[] = ['looks', 'next', 'know', 'chat', 'agent']
export type ModelPick = Tuning['duties'][Duty]['model']
export type EffortPick = Tuning['duties'][Duty]['effort']

// 'session': the conversation's own model
export const MODELS: readonly ModelPick[] = ['session', 'haiku', 'sonnet', 'opus', 'fable']
// 'auto': none is named, so a request over the conversation runs at the session's level and reads its prompt cache
export const EFFORTS: readonly EffortPick[] = ['auto', 'low', 'medium', 'high', 'xhigh', 'max']
export const PACES: readonly Tuning['pace'][] = ['calm', 'normal', 'often']
export const COUNTS: readonly number[] = [1, 2, 3, 4, 5]
export const ROW_COUNTS: readonly number[] = [3, 5, 8]

// the looks at a bar are many and small: Haiku at low effort. What reads the conversation runs on the session's own model,
// as only that one finds it in the prompt cache
export const DEFAULT_TUNING: Tuning = {
  duties: {
    looks: { model: 'haiku', effort: 'low' },
    next: { model: 'session', effort: 'auto' },
    know: { model: 'session', effort: 'auto' },
    chat: { model: 'session', effort: 'auto' },
    agent: { model: 'session', effort: 'auto' },
  },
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
    cache: true,
    // Performance mode: nothing the mod draws is animated; the bars and agent rows are plain, a backdrop stands still
    plain: false,
    // the terminal mod's: Claude is asked to list its steps, and a job without a list has a line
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

// a stored value of any age or shape: a missing or odd field takes its default
export function asTuning(value: unknown, d: Tuning = DEFAULT_TUNING): Tuning {
  const held = obj(value)
  const duties = obj(held.duties)
  const flags = obj(held.flags)
  return {
    duties: Object.fromEntries(DUTIES.map(k => {
      const x = obj(duties[k])
      return [k, { model: oneOf(MODELS, x.model, d.duties[k].model), effort: oneOf(EFFORTS, x.effort, d.duties[k].effort) }]
    })) as Tuning['duties'],
    pace: oneOf(PACES, held.pace, d.pace),
    nextCount: oneOf(COUNTS, held.nextCount, d.nextCount),
    rowCount: oneOf(ROW_COUNTS, held.rowCount, d.rowCount),
    flags: Object.fromEntries((Object.keys(d.flags) as Flag[]).map(k => [k, typeof flags[k] === 'boolean' ? flags[k] : d.flags[k]])) as Tuning['flags'],
  }
}

// what a request names: nothing for the choices that leave it to the session
export const effortOf = (t: Tuning, duty: Duty) => (t.duties[duty].effort === 'auto' ? {} : { effort: t.duties[duty].effort as Exclude<EffortPick, 'auto'> })

// Room and time for a request with a limit. A model's thinking is paid out of the same maxTokens as the reply and grows
// with the effort: without room for it the reply is cut off before it starts. Auto is the model's own effort, medium for
// Haiku and up to high for the others
const THINKING = { low: 1000, medium: 4000, high: 8000, xhigh: 16_000, max: 24_000 }
const TIMES = { low: 1, medium: 1, high: 2, xhigh: 3, max: 3 }
// no more than the smallest limit of a model that takes an effort
const MOST = 32_000
const levelOf = (t: Tuning, duty: Duty) => {
  const { model, effort } = t.duties[duty]
  return effort !== 'auto' ? effort : model === 'haiku' ? 'medium' : 'high'
}
// `words` for the reply alone; Haiku at low effort does without the rest
export const roomFor = (t: Tuning, duty: Duty, words: number) => (t.duties[duty].model === 'haiku' && t.duties[duty].effort === 'low' ? words : Math.min(MOST, words + THINKING[levelOf(t, duty)]))
// `ms` at the usual effort
export const timeFor = (t: Tuning, duty: Duty, ms: number) => ms * TIMES[levelOf(t, duty)]

// the times between looks, against the usual ones (scout.ts)
export const paceFactor = (t: Tuning) => ({ calm: 2, normal: 1, often: 0.6 })[t.pace]
