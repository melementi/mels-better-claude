import { expect, test } from 'claude-code/testing'

import { runs } from '../../hooks/shared/runner'

test('a terminal session is run by the terminal mod alone', () => {
  expect(runs('terminal', 'terminal')).toBe(true)
  expect(runs('terminal', 'apps')).toBe(false)
})

// null: a -p or SDK run, or an app that attaches a moment later
test('every other session is run by the desktop mod alone', () => {
  for (const surface of ['desktop', 'mobile', null] as const) {
    expect(runs(surface, 'apps')).toBe(true)
    expect(runs(surface, 'terminal')).toBe(false)
  }
})
