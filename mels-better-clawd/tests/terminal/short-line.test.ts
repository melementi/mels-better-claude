import { expect, test } from 'claude-code/testing'

import { rangeOf } from '../../hooks/terminal/short-line'
import type { Past } from '../../types'

// The range beside a small job: what like ones that ran this long still took.

const turns = (secs: number[], t = 'Rename the login field', k = 'opus'): Past[] => secs.map((s, i) => ({ t, s, k, i }))

test('no range before enough like jobs are known, nor where they differ too much', () => {
  expect(rangeOf(turns([20, 30, 40]), 'Rename the login field', 'opus', 0)).toBe('')
  expect(rangeOf(turns([5, 5, 300, 900]), 'Rename the login field', 'opus', 0)).toBe('')
  expect(rangeOf(turns([20, 25, 35, 40]), 'Rename the login field', 'opus', 0)).toBe('~25-40s')
})

test('jobs of other words count once there are a dozen of the same model', () => {
  const others = (n: number) => turns(Array.from({ length: n }, (_, i) => 30 + i), 'Explain caching')
  expect(rangeOf(others(11), 'Rename the login field', 'opus', 0)).toBe('')
  expect(rangeOf(others(12), 'Rename the login field', 'opus', 0) !== '').toBe(true)
  expect(rangeOf(others(12), 'Rename the login field', 'haiku', 0)).toBe('')
})

test('time already spent comes off, and a job longer than all known ones has no range', () => {
  const known = turns([40, 60, 60, 70, 80, 90])
  expect(rangeOf(known, 'Rename the login field', 'opus', 30)).toBe('~30-50s')
  expect(rangeOf(known, 'Rename the login field', 'opus', 100)).toBe('')
  expect(rangeOf(turns([300, 360, 420, 480]), 'Rename the login field', 'opus', 0)).toBe('~6-8m')
})
