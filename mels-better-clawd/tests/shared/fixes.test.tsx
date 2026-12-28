import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { NAME } from '../../hooks/name'

// each mod runs its own sessions, and has its own name.ts
const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'

let clock: ReturnType<typeof mock.clock>
let model = 'claude-opus-5-6'
let blits: string[] = []
let writes = 0
let running: Promise<void> | null = null
// what the tool does while its call is open
let during: ((tool: string) => Promise<void>) | null = null

function engine(on: On, held: Record<string, unknown> = {}) {
  model = 'claude-opus-5-6'
  blits = []
  writes = 0
  during = null
  running = null
  mock.env(on, {})
  clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.model', () => ({ value: model }))
  on('session.surfaces', () => ({ value: [SURFACE] as never }))
  on('session.usage', () => ({ value: { context: { window: 1_000_000 } } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] as never }))
  on('theme.set', () => ({ value: { isDrawn: false, reason: '' } }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
  on('audio.play', () => ({ value: undefined }) as never)
  on('ui.blit', (_, e) => {
    blits.push((e as unknown as { key: string }).key)
    return { value: {} } as never
  })
  const kept = new Map<string, unknown>(Object.entries(held))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('store.delete', (_, e) => {
    kept.delete(e.key)
    return { value: undefined } as never
  })
  on('store.set', (_, e) => {
    if (e.key.startsWith('plans:')) writes++
    kept.set(e.key, e.value)
    return { value: undefined } as never
  })
  // the kit runs a call through its permission check, then tool.run: the check is where a dialog would be up
  on('tool.check', async (_, e) => {
    await during?.(e.tool)
    return { decision: 'allow' } as never
  })
  on('tool.run', async () => {
    await running
    return { result: {} } as never
  })
  on('agent.spawn', (_, e) => ({ agentId: String((e as { prompt?: string }).prompt), model: 'claude-haiku-5-5' }) as never)
  on('turn.start', () => ({}) as never)
}
const todo = ($: Engine, ...items: string[]) =>
  $.tool.call({ tool: 'TodoWrite', todos: items.map((content, i) => ({ content, activeForm: content, status: i === 0 ? 'in_progress' : 'pending' })) } as never)

const spawn = ($: Engine, id: string) => $.agent.spawn({ prompt: id, description: `Agent ${id}`, subagentType: 'general-purpose' } as never)
const start = ($: Engine) => $.session.start({ cwd: '/', surface: SURFACE, isInteractive: true })

test('agent rows that change every second do not write the store', async ($, on) => {
  engine(on)
  await start($)
  await todo($, 'One', 'Two')
  await spawn($, 'a1')
  await clock.advance(2100)
  const before = writes
  for (const t of ['Read', 'Grep', 'Edit']) {
    await $.tool.call({ tool: t, agentId: 'a1', tool_use_id: t } as never)
    await clock.advance(1100)
  }
  expect(writes).toBe(before)
})
