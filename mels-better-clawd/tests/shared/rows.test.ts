import { expect, test } from 'claude-code/testing'

import { formatTokens, lookOf, rowText, teamText } from '../../hooks/shared/rows'
import type { AgentRun } from '../../types'

const run = (more: Partial<AgentRun> = {}): AgentRun => ({ id: 'a', title: 'Count files', state: 'running', tool: 'Read', startedAt: 0, endedAt: null, depth: 0, steps: 4, tokens: 18_000, ...more })

test('rowText unit cases', () => {
  expect(rowText(run(), 42_000, 100)).toBe('Count files · Read · 4 steps · 42s · 18k')
  expect(rowText(run({ steps: 1 }), 42_000, 100)).toBe('Count files · Read · 1 step · 42s · 18k')
  // tokens go first, then the tool
  expect(rowText(run(), 42_000, 39)).toBe('Count files · Read · 4 steps · 42s')
  expect(rowText(run(), 42_000, 33)).toBe('Count files · 4 steps · 42s')
  // before the first count
  expect(rowText(run({ tokens: 0 }), 42_000, 100)).toBe('Count files · Read · 4 steps · 42s · …')
  // a finished row has no tool and stops its clock
  expect(rowText(run({ state: 'done', endedAt: 30_000 }), 99_000, 100)).toBe('Count files · 4 steps · 30s · 18k')
  // never wider than the room
  for (let c = 1; c < 60; c++) expect([...rowText(run({ title: 'A rather long agent name' }), 42_000, c)].length).toBeLessThanOrEqual(c)
})

test('token figures', () => {
  expect([950, 999, 1000, 1500, 9949, 18_000, 17_950, 999_600, 1_200_000, 12_400_000].map(formatTokens)).toEqual(['950', '999', '1k', '1.5k', '9.9k', '18k', '18k', '1M', '1.2M', '12M'])
})

test('a resting teammate reads idle, a waiting one waits for a message', () => {
  const mate = (status: AgentRun['status']) => run({ kind: 'teammate', team: 't', status, state: 'done', endedAt: 5000 })
  expect(rowText(mate('idle'), 99_000, 100)).toBe('Count files · idle · 4 steps · 5s · 18k')
  expect(rowText(mate('waiting'), 99_000, 100)).toBe('Count files · waiting for a message · 4 steps · 5s · 18k')
})

test('looks: pulse, grey, green, red', () => {
  const m = (status: AgentRun['status'], state: AgentRun['state'] = 'done') => run({ kind: 'teammate', team: 'c', status, state })
  expect([m('running', 'running'), m('running'), m('idle'), m('waiting'), m('done'), m('failed', 'error')].map(lookOf)).toEqual(['running', 'running', 'rest', 'rest', 'done', 'error'])
  // a subagent follows its strip state, whatever its detail says
  expect(lookOf(run({ state: 'waiting' }))).toBe('waiting')
  expect(lookOf(run({ state: 'done', status: 'idle' }))).toBe('done')
})

test('team header text', () => {
  const m = (status: AgentRun['status'], state: AgentRun['state'] = 'running') => run({ kind: 'teammate', team: 'crew', status, state })
  expect(teamText('crew', [m('running'), m('running'), m('idle', 'done')])).toBe('Team crew · 2 working · 1 idle')
  expect(teamText('crew', [m('done', 'done'), m('failed', 'error')])).toBe('Team crew · 1 done · 1 failed')
})
