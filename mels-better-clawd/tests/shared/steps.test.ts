import { expect, test } from 'claude-code/testing'

import { TRIAL_JOBS, asKnown, isSaidBetter, saidFactor, setKnown, trialText } from '../../hooks/shared/history'
import { learnt, progressOf } from '../../hooks/shared/progress'
import { lookAt } from '../../hooks/shared/scout'
import { saidOf } from '../../hooks/shared/tasklist'
import type { Past, Plan, PlanStep } from '../../types'

// What Claude says of its own steps: its minutes, the correction learnt of them, and when the estimates go by it.

const step = (title: string, more: Partial<PlanStep> = {}): PlanStep => ({ title, status: 'pending', substeps: [], ...more })
const list = (steps: PlanStep[], more: Partial<Plan> = {}): Plan => ({ id: 'tasks', title: 'Work', kind: 'work', stages: [{ name: '', steps }], state: 'running', note: null, startedAt: 0, model: 'claude-opus-5-6', ...more }) as Plan
const trial = (n: number, o: number, better: number): Past[] => Array.from({ length: n }, (_, i) => ({ t: `job ${i}`, s: 100, o, n: better, i }))

test('minutes: numbers and their words, held within bounds, junk left out', () => {
  const said = (minutes: unknown) => saidOf({ metadata: { minutes } })
  expect([0.2, '1.5', 0.001, 9999].map(said)).toEqual([12, 90, 3, 14400])
  expect([0, -1, NaN, Infinity, '', 'soon', null, {}, [1], true].map(said)).toEqual(Array(10).fill(undefined))
  expect(saidOf({})).toBe(undefined)
  expect(saidOf({ metadata: 'x' })).toBe(undefined)
})

test('the correction starts from the prior, follows each model and has bounds', () => {
  setKnown({ jobs: [], agents: [] })
  expect(Math.round(100 * saidFactor('opus'))).toBe(40)
  const steps = (k: string, s: number, c: number): Past[] => Array.from({ length: 60 }, (_, i) => ({ t: `s${i}`, s, c, k, i }))
  setKnown({ jobs: [], agents: [], steps: [...steps('opus', 10, 100), ...steps('haiku', 200, 100), ...steps('sonnet', 100000, 1)] })
  expect(saidFactor('opus') > 0.09 && saidFactor('opus') < 0.12).toBe(true)
  expect(saidFactor('haiku') > 1.7).toBe(true)
  expect(saidFactor('sonnet')).toBe(5)
  setKnown({ jobs: [], agents: [] })
})

test('the estimates go by it only after enough jobs in which it was nearer', () => {
  const better = (jobs: Past[]) => (setKnown({ jobs, agents: [] }), isSaidBetter())
  expect(better([])).toBe(false)
  expect(better(trial(TRIAL_JOBS - 1, 300, 110))).toBe(false)
  expect(better(trial(TRIAL_JOBS, 300, 110))).toBe(true)
  expect(better(trial(TRIAL_JOBS, 110, 300))).toBe(false)
  const says = (jobs: Past[]) => (setKnown({ jobs, agents: [] }), trialText())
  expect(says([{ t: 'a', s: 1 }])).toBe('')
  expect(says(trial(12, 300, 110))).toBe("Claude's own minutes on trial: 12 of 30 jobs")
  expect(says(trial(TRIAL_JOBS, 300, 110)).includes('not in use')).toBe(false)
  expect(says(trial(TRIAL_JOBS, 110, 300)).includes('not in use')).toBe(true)
  setKnown({ jobs: [], agents: [] })
})

test('said minutes move the time left only when the estimates go by them', () => {
  setKnown({ jobs: [], agents: [] })
  const p = (said: number) => list([step('Edit the form', { said }), step('Run the tests', { said })])
  expect(progressOf(p(60), 0, false)).toEqual(progressOf(p(6000), 0, false))
  expect((progressOf(p(6000), 0, true).left ?? 0) > 10 * (progressOf(p(60), 0, true).left ?? 0)).toBe(true)
})

test('time before the list was made is in the bar and in no step', () => {
  const p = list([step('Edit the form', { status: 'done', workedAt: 50_000, said: 60 }), step('Run the tests', { status: 'done', workedAt: 80_000, said: 60 })], { lead: 30_000, state: 'done', endedAt: 80_000 })
  const seen = learnt(p)
  expect(seen.steps.map(s => s.s)).toEqual([20, 30])
  expect(seen.jobs[0]?.s).toBe(50)
  // still at its first step: the time so far counts, and is not that step's
  const at = progressOf(list([step('Edit the form', { status: 'active' }), step('Run the tests')], { lead: 30_000 }), 30_000)
  expect(at.frac > 0).toBe(true)
  expect(at.step?.frac).toBe(0)
})

const askOf = (p: Plan) => JSON.parse(lookAt(p, { kind: 'job', id: '' }, 0)?.prompt ?? '{}') as { like_steps?: string[]; steps?: { about?: string; claude_s?: number }[] }
test('Haiku is told what a step is to do and what like ones took, and Claude\'s guess once that has proved better', () => {
  const p = list([step('Run the parser tests', { said: 100, about: 'Every case in parser.test.ts, token=abc123def456' }), step('Write notes', { said: 50 })])
  const steps: Past[] = [{ t: 'Run the parser tests again', s: 42, k: 'opus', i: 1 }]
  setKnown({ jobs: [], agents: [], steps })
  const early = askOf(p)
  expect(early.like_steps).toEqual(['Run the parser tests again: 42 s'])
  expect(early.steps?.[0]?.about?.startsWith('Every case in parser.test.ts')).toBe(true)
  expect(early.steps?.[0]?.about?.includes('abc123')).toBe(false)
  expect(early.steps?.map(s => s.claude_s)).toEqual([undefined, undefined])
  setKnown({ jobs: trial(TRIAL_JOBS, 300, 110), agents: [], steps })
  expect(askOf(p).steps?.map(s => s.claude_s)).toEqual([40, 20])
  setKnown({ jobs: [], agents: [] })
})

test('where the estimates go by it, Haiku\'s answer takes its place and is not averaged with it', () => {
  setKnown({ jobs: [], agents: [] })
  const told = (said: number, s = 100) => progressOf(list([step('Edit the form', { said })], { scout: { left: { 'edit the form': { s, at: 0 } }, whole: { 'edit the form': { s, at: 0 } } } } as unknown as Partial<Plan>), 0, true).left ?? 0
  expect(Math.abs(told(10) - told(5000)) < 1).toBe(true)
  expect(told(10, 1000) > 3 * told(10)).toBe(true)
})

test('a store of an older version is read as it is, and one with junk loses the junk', () => {
  expect(asKnown({ jobs: [{ t: 'a', s: 1 }], agents: [] })).toEqual({ jobs: [{ t: 'a', s: 1 }], agents: [] })
  expect(asKnown({ jobs: [], agents: [], steps: [{ t: 'a', s: 1, c: 2 }, { t: 'b', s: 1, c: -2 }, 7], small: 'x', turns: [{ t: 'my request', s: 5 }] })).toEqual({ jobs: [], agents: [], steps: [{ t: 'a', s: 1, c: 2 }] })
})
