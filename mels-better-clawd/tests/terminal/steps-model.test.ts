import { expect, test } from 'claude-code/testing'

import { finished, stepsOn } from '../../hooks/terminal/steps-model'
import type { Plan } from '../../types'

// The bar that the mod's own steps tool leaves.

const three = [{ title: 'Read', minutes: 1 }, { title: 'Edit', minutes: 2 }, { title: 'Test', minutes: 3 }]
const states = (p: Plan | null) => p?.stages.flatMap(s => s.steps).map(s => s.status).join()
const titles = (p: Plan | null) => p?.stages.flatMap(s => s.steps).map(s => s.title).join()
const made = () => stepsOn(null, { steps: three }, 1000)!

test('a list starts at its first step, with the minutes said', () => {
  expect(states(made())).toBe('active,pending,pending')
  expect(made().stages[0]!.steps.map(s => s.said)).toEqual([60, 120, 180])
})

test('a number moves the list on, past the end finishes it, and back undoes', () => {
  const at3 = stepsOn(made(), { at: 3 }, 2000)
  expect(states(at3)).toBe('done,done,active')
  expect(states(stepsOn(at3, { at: 2 }, 3000))).toBe('done,active,pending')
  const over = stepsOn(at3, { at: 4 }, 3000)
  expect(over?.state).toBe('done')
  expect(over?.endedAt).toBe(3000)
  expect(stepsOn(made(), { at: 99 }, 2000)?.state).toBe('done')
})

test('what means nothing changes nothing', () => {
  expect(stepsOn(null, { at: 2 }, 1)).toBe(null)
  expect(stepsOn(made(), {}, 1)).toBe(null)
  expect(stepsOn(made(), { at: 0 }, 1)).toBe(null)
  expect(stepsOn(null, { steps: 'x' }, 1)).toBe(null)
  expect(stepsOn(null, { steps: [null, { title: 3 }] }, 1)).toBe(null)
})

test('steps found later go to the end', () => {
  const p = stepsOn(stepsOn(made(), { at: 2 }, 2000), { add: [{ title: 'Document', minutes: 1 }] }, 3000)
  expect(titles(p)).toBe('Read,Edit,Test,Document')
  expect(states(stepsOn(p, { at: 4 }, 4000))).toBe('done,done,done,active')
})

test('steps added where no list is open are a list of their own', () => {
  const over = stepsOn(made(), { at: 4 }, 2000)
  for (const prev of [null, over]) {
    const p = stepsOn(prev, { add: [{ title: 'Document', minutes: 1 }], at: 4 }, 3000)
    expect(titles(p)).toBe('Document')
    expect(states(p)).toBe('active')
    expect(p?.state).toBe('running')
    expect(finished(p, 9000)?.state).toBe('done')
  }
})

test('a job that shares later steps with an abandoned list starts over', () => {
  const list = (...names: string[]) => names.map(title => ({ title, minutes: 1 }))
  const old = stepsOn(stepsOn(null, { steps: list('Fix login', 'Run tests', 'Commit') }, 1000), { at: 3 }, 2000)
  const p = stepsOn(old, { steps: list('Fix logout', 'Run tests', 'Commit') }, 8000)
  expect(states(p)).toBe('active,pending,pending')
  expect(p?.startedAt).toBe(8000)
  // a step put in before the one at work comes first
  expect(states(stepsOn(old, { steps: list('Fix login', 'Look again', 'Run tests', 'Commit') }, 8000))).toBe('done,active,pending,pending')
})

test('a list sent again in the same job keeps what was done; another job starts over', () => {
  const at2 = stepsOn(made(), { at: 2 }, 2000)
  const again = stepsOn(at2, { steps: [{ title: 'Read', minutes: 1 }, { title: 'Edit', minutes: 2 }, { title: 'Lint', minutes: 1 }], at: 2 }, 5000)
  expect(states(again)).toBe('done,active,pending')
  expect(again?.startedAt).toBe(1000)
  const other = stepsOn(at2, { steps: [{ title: 'Something else', minutes: 1 }, { title: 'And more', minutes: 1 }] }, 5000)
  expect(other?.startedAt).toBe(5000)
  expect(states(stepsOn(stepsOn(made(), { at: 4 }, 2000), { steps: three }, 6000))).toBe('active,pending,pending')
})

test('a turn that ends on the last step ends the list, one that ends before does not', () => {
  expect(finished(stepsOn(made(), { at: 3 }, 2000), 9000)?.state).toBe('done')
  expect(finished(stepsOn(made(), { at: 2 }, 2000), 9000)).toBe(null)
  expect(finished(null, 1)).toBe(null)
})

test('two steps of one name keep their own state, and ids are none of the task tools', () => {
  const twice = [{ title: 'Test', minutes: 1 }, { title: 'Edit', minutes: 1 }, { title: 'Test', minutes: 1 }]
  const p = stepsOn(stepsOn(null, { steps: twice }, 1000), { at: 2 }, 2000)
  expect(states(stepsOn(p, { steps: [...twice, { title: 'Ship', minutes: 1 }] }, 3000))).toBe('done,active,pending,pending')
  expect(p!.stages[0]!.steps.map(s => s.taskId)).toEqual(['s1', 's2', 's3'])
})
