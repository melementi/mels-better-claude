import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { NAME } from '../../hooks/name'
import { heldBy } from '../../hooks/shared/runs'
import type { AgentRun, Plan } from '../../types'

// each mod draws for its own apps, and has its own name.ts
const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'
const NOW = 1_000_000
const UPDATE_PLAN = 'mcp__ccd_turn__update_plan'

const agent = (id: string, state: AgentRun['state']): AgentRun => ({ id, title: id, state, tool: '', startedAt: NOW, endedAt: null, depth: 0 })
const bar = (id: string, agents?: AgentRun[]): Plan => ({ id, title: id, kind: 'todo', stages: [], state: 'running', note: null, startedAt: NOW, agents })

test('heldBy names every bar and every agent on them, running or not', () => {
  const held = heldBy([bar('a', [agent('x', 'running'), agent('y', 'done')]), bar('b', [agent('z', 'error')]), bar('c')])
  expect([...held.bars]).toEqual(['a', 'b', 'c'])
  expect([...held.agents]).toEqual(['x', 'y', 'z'])
})

test('a bar closed with its button leaves the state and the store, and nothing holds it', async ($: Engine, on: On) => {
  let bars: Plan[] = []
  const saved = new Map<string, unknown>()
  on('state.set', { plugin: 'mels-better-clawd', key: 'plans' }, (_, e, next) => {
    bars = e.value as Plan[]
    return next(e)
  })
  mock.env(on, {})
  mock.clock(on, { now: NOW })
  on('store.get', (_, e) => ({ value: saved.get(e.key) }))
  on('store.set', (_, e) => {
    saved.set(e.key, e.value)
    return { value: undefined } as never
  })
  on('store.delete', (_, e) => {
    saved.delete(e.key)
    return { value: undefined } as never
  })
  on('store.keys', () => ({ value: [...saved.keys()] }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (() => ({ result: {} })) as never)

  await $.session.start({ cwd: '/', surface: SURFACE, isInteractive: true })
  await $.tool.call({ tool: UPDATE_PLAN, intro: 'Ship it', items: [{ content: 'One', status: 'in_progress' }], scope: 'first_task' } as never)
  expect([...heldBy(bars).bars]).toEqual(['session'])

  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: SURFACE, component: 'AbovePrompt', props: { bodyColumns: 120, hasSurvey: false }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  await ui.press({ key: 'close-session' } as never)
  await ui.unmount()

  expect(bars).toEqual([])
  expect(saved.has('plans:s1')).toBe(false)
})
