import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { NAME } from '../../hooks/name'

// each mod runs its own sessions, and has its own name.ts
const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'

type Test$ = Engine
type Row = Record<string, unknown>

const NOW = 1_000_000
const PANE = `${NAME}-agent`
let clock: ReturnType<typeof mock.clock>
let opened: { id: string; title?: string }[] = []
let rows: Row[] = []
let registered: string[] = []

const row = (id: string, more: Row = {}): Row => ({
  id, description: 'd', type: 'general-purpose', status: 'running', kind: 'local_agent', taskStatus: 'running',
  label: '', startTime: NOW, cwd: '/', tokenCount: 0, tokenSamples: [], ...more,
})

function engine(on: On) {
  opened = []
  rows = []
  registered = []
  mock.env(on, {})
  // the terminal draws agent rows only when its profile says so
  mock.store(on, { view: { terminal: { agents: true } } })
  clock = mock.clock(on, { now: NOW })
  on('command.register', (_, e) => {
    registered.push((e as { name: string }).name)
    return { value: { command: 'x' } }
  })
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: rows as never }))
  on('tool.call', () => ({ result: {} }) as never)
  on('turn.complete', () => ({ text: '' }))
  on('ui.open', (_, e) => {
    opened.push({ id: e.id, title: e.title })
    return { value: { isPlaced: true } } as never
  })
  on('ui.log', () => ({ value: undefined }) as never)
}
const start = ($: Test$, surface: 'terminal' | 'desktop' | 'mobile' = SURFACE) => $.session.start({ cwd: '/', surface, isInteractive: true })
const spawn = ($: Test$, input: Record<string, unknown> = {}) => $.agent.spawn({ prompt: 'p', description: 'Count files', subagentType: 'general-purpose', ...input } as never)
const tool = ($: Test$, agentId: string, name: string, id: string) => $.tool.call({ tool: name, agentId, tool_use_id: id } as never)
const usage = (i: number, o: number, cr = 0, cc = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: cr, cache_creation_input_tokens: cc, model: 'm' })
function answerSpawn(on: On, ids: string[], more: Record<string, unknown> = {}) {
  let i = 0
  on('agent.spawn', () => ({ agentId: ids[i++] ?? `x${i}`, model: 'm', ...more }) as never)
}

const run = ($: Test$, command: string, args = '') => $.command.run({ command, args } as never) as Promise<{ text?: string }>

test('/agents lists numbered', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1', 'a2', 'a3'])
  await start($)
  await spawn($, { description: 'Alpha' })
  await spawn($, { description: 'Beta' })
  await spawn($, { description: 'Gamma' })
  await $.turn.complete({ agentId: 'a2', answer: 'ok', reason: 'answer', usage: usage(1, 1) } as never)
  const { text } = await run($, 'better-clawd-agents')
  const lines = String(text).split('\n').filter(Boolean)
  expect(lines[0]).toMatch(/^1\. Alpha — running/)
  expect(lines[1]).toMatch(/^2\. Beta — done/)
  expect(lines[2]).toMatch(/^3\. Gamma — running/)
})

test('/agents lists every agent beyond the row budget', async ($, on) => {
  engine(on)
  answerSpawn(on, Array.from({ length: 12 }, (_, i) => `a${i + 1}`))
  await start($)
  for (let k = 1; k <= 12; k++) await spawn($, { description: `Agent ${k}` })
  const { text } = await run($, 'better-clawd-agents')
  expect(String(text).split('\n').filter(Boolean)).toHaveLength(12)
  expect(String(text)).toMatch(/12\. Agent 12 — running/)
})

test('/agent 2 opens the second', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1', 'a2'])
  await start($)
  await spawn($, { description: 'Alpha' })
  await spawn($, { description: 'Beta' })
  const r = await run($, 'better-clawd-agent', '2')
  expect(opened.at(-1)).toEqual({ id: PANE, title: 'Beta' })
  expect(r.text).toMatch(/Beta/)
  const bad = await run($, 'better-clawd-agent', '9')
  expect(bad.text).toMatch(/No agent 9/)
  const none = await run($, 'better-clawd-agent', '')
  expect(none.text).toMatch(/\/better-clawd-agent <n>/)
})

test('an agent whose strip a later batch cleared still opens, after the newer ones', async ($, on) => {
  engine(on)
  answerSpawn(on, ['a1', 'a2'])
  await start($)
  await spawn($, { description: 'Old one' })
  await $.turn.complete({ agentId: 'a1', answer: 'ok', reason: 'answer', usage: usage(1, 1) } as never)
  await clock.advance(9000)
  await spawn($, { description: 'New one' })
  const { text } = await run($, 'better-clawd-agents')
  const lines = String(text).split('\n').filter(Boolean)
  expect(lines[0]).toMatch(/^1\. New one/)
  expect(lines[1]).toMatch(/^2\. Old one — done/)
  await run($, 'better-clawd-agent', '2')
  expect(opened.at(-1)?.title).toBe('Old one')
})

test('no agents: /agents and /agent say so', async ($, on) => {
  engine(on)
  await start($)
  expect((await run($, 'better-clawd-agents')).text).toMatch(/No agents/)
  expect((await run($, 'better-clawd-agent', '1')).text).toMatch(/No agent 1|No agents/)
  expect(row('x')).toBeTruthy()
})

test('only better-clawd-agents and better-clawd-agent are registered', async ($, on) => {
  engine(on)
  await start($)
  expect(registered).toContain('better-clawd-agents')
  expect(registered).toContain('better-clawd-agent')
  expect(registered).not.toContain('agents')
  expect(registered).not.toContain('agent')
})
