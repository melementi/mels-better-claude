import type { Past } from '../../types'

// What this computer's own finished steps and agents took: the best guide to the next ones. Kept in the plugin's store
// (register.tsx), a few hundred of each, titles only. Pure, so a plugin test can read it.

export const PAST_MAX = 300
export const TEXT_MAX = 240

const words = new Map<string, ReadonlySet<string>>()
export function wordsIn(title: string): ReadonlySet<string> {
  const held = words.get(title)
  if (held) return held
  if (words.size > 2000) words.clear()
  const v = new Set(title.toLowerCase().match(/\p{L}[\p{L}\p{N}]{2,}/gu) ?? [])
  words.set(title, v)
  return v
}
// how much two titles have in common, 0 to 1
export function likeness(a: string, b: string): number {
  const x = wordsIn(a)
  const y = wordsIn(b)
  if (x.size === 0 || y.size === 0) return 0
  let both = 0
  for (const w of x) if (y.has(w)) both++
  return both / (x.size + y.size - both)
}

// the list with what is new in it; `i` (when it began) tells one from another, as several sessions write to one store. A job
// that went on after it was finished takes its own place; agents may begin at one moment, so their titles count too
export function withPast(list: readonly Past[], more: readonly Past[], isJob = false): Past[] {
  const isSame = (a: Past, b: Past) => a.i === b.i && (isJob || a.t === b.t)
  return [...list.filter(q => !more.some(p => isSame(p, q))), ...more].slice(-PAST_MAX)
}
const isPast = (p: unknown): p is Past => {
  const v = p as Past | null
  return v !== null && typeof v === 'object' && typeof v.t === 'string' && Number.isFinite(v.s) && v.s > 0 && (v.k === undefined || typeof v.k === 'string') && [v.u, v.c, v.o, v.n].every(x => x === undefined || (Number.isFinite(x) && x > 0))
}
// a stored value of any shape
export function asKnown(v: unknown): Known {
  const held = (v !== null && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const list = (x: unknown) => (Array.isArray(x) ? x.filter(isPast).slice(-PAST_MAX) : [])
  // small jobs stand under `small`: `turns` held the first words of the person's requests for a day, and is left behind
  const [steps, small] = [list(held.steps), list(held.small)]
  return { jobs: list(held.jobs), agents: list(held.agents), ...(steps.length > 0 ? { steps } : {}), ...(small.length > 0 ? { small } : {}) }
}

// what is known, set by register.tsx when the store was read and as things finish
// steps: single steps of finished lists; small: jobs done without a list (the terminal's short line), under Haiku's title
// or none, never the person's words
export type Known = { jobs: readonly Past[]; agents: readonly Past[]; steps?: readonly Past[]; small?: readonly Past[] }
let known: Known = { jobs: [], agents: [] }
export const setKnown = (k: Known) => {
  known = k
  isBetter = null
}
export const getKnown = (): Known => known

// ---------- what Claude says of its own steps ----------
// Claude says minutes, and says too much, each model by a factor of its own. What a step took over what was said of it, as a
// mean of logs that starts from a few steps at SAID_PRIOR (one small job on each of three models, 2026-12)
const SAID_PRIOR = 0.4
const SAID_WEIGHT = 3
const SAID_KEPT = 80
const SAID: [number, number] = [0.03, 5]
export function saidFactor(family: string): number {
  const own = (known.steps ?? []).filter(p => p.c && (p.k ?? '') === family).slice(-SAID_KEPT)
  const sum = own.reduce((n, p) => n + Math.max(-4, Math.min(4, Math.log(p.s / (p.c ?? p.s)))), SAID_WEIGHT * Math.log(SAID_PRIOR))
  return Math.max(SAID[0], Math.min(SAID[1], Math.exp(sum / (SAID_WEIGHT + own.length))))
}
// the estimates go by it only once it has done better: both guesses are kept with each finished job, and the one that was
// nearer on average over the latest of them, TRIAL_JOBS at least, is used
export const TRIAL_JOBS = 30
let isBetter: boolean | null = null
const tried = () => known.jobs.filter(p => p.o && p.n).slice(-2 * TRIAL_JOBS)
// how that stands, for the settings window; '' before a first such job
export function trialText(): string {
  const n = tried().length
  if (n === 0) return ''
  if (n < TRIAL_JOBS) return `Claude's own minutes on trial: ${n} of ${TRIAL_JOBS} jobs`
  return isSaidBetter() ? "Claude's own minutes in use: they came closer" : "Claude's own minutes not in use: they came no closer"
}
export function isSaidBetter(): boolean {
  if (isBetter !== null) return isBetter
  const both = tried()
  const off = (f: (p: Past) => number) => both.reduce((n, p) => n + Math.abs(Math.log(f(p) / p.s)), 0)
  return (isBetter = both.length >= TRIAL_JOBS && off(p => p.n ?? p.s) < off(p => p.o ?? p.s))
}

// how long jobs like this one took against what the words of their steps said, 1 while nothing alike is known
const JOB_PRIOR = 0.3
const PACE: [number, number] = [1 / 3, 3]
export function jobPace(text: string): number {
  let sum = 0
  let weight = JOB_PRIOR
  for (const p of known.jobs) {
    const like = p.u ? likeness(p.t, text) : 0
    if (like < 0.1 || !p.u) continue
    sum += like * Math.log(p.s / p.u)
    weight += like
  }
  return Math.max(PACE[0], Math.min(PACE[1], Math.exp(sum / weight)))
}

// what an agent that has run t seconds usually still needs: the middle one of those that got this far, the general ones
// (runs) counting as RUNS_WEIGHT together, this computer's own by how alike they are
const RUNS_WEIGHT = 4
export function agentUsual(runs: readonly number[], title: string, family: string, t: number): number {
  const longer = runs.filter(d => d > t + 3).map((d): [number, number] => [d, RUNS_WEIGHT / runs.length])
  for (const p of known.agents) if (p.s > t + 3) longer.push([p.s, 0.05 + (p.k === family ? 0.1 : 0) + 2 * likeness(p.t, title)])
  if (longer.length < 3) return Math.max(60, t / 2)
  longer.sort((a, b) => a[0] - b[0])
  const half = longer.reduce((n, [, w]) => n + w, 0) / 2
  let at = 0
  for (const [d, w] of longer) if ((at += w) >= half) return d - t
  return Math.max(60, t / 2)
}

// the few past ones most like a title, for Haiku to go by
export function likeIt(past: readonly Past[], title: string, max: number): Past[] {
  return past
    .map((p, i) => ({ p, i, like: likeness(p.t, title) }))
    .filter(x => x.like >= 0.2)
    .sort((a, b) => b.like - a.like || b.i - a.i)
    .slice(0, max)
    .map(x => x.p)
}
