import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { NAME } from '../../hooks/name'

// Every command is called after the mod, and the name it had before still runs it

const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'
const WAS: Record<string, string> = {
  'better-clawd': 'progress',
  'better-clawd-clear': 'progress-clear',
  'better-clawd-fold': 'progress-agents',
  'better-clawd-autoclose': 'progress-autoclose',
  'better-clawd-settings': 'progress-settings',
  'better-clawd-agents': 'mel-agents',
  'better-clawd-agent': 'mel-agent',
}

// held: a name another plugin has, which refuses the whole registration
function engine(on: On, held?: string) {
  const got = new Map<string, readonly string[]>()
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('store.get', () => ({ value: undefined }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('store.keys', () => ({ value: [] }) as never)
  on('command.register', (_, e) => {
    const { name, aliases = [] } = e as { name: string; aliases?: readonly string[] }
    if (held && aliases.includes(held)) throw new Error(`the name ${held} is taken`)
    got.set(name, aliases)
    return { value: { command: name } } as never
  })
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('tool.register', () => ({ value: undefined }) as never)
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: [SURFACE] as never }))
  on('agent.list', () => ({ value: [] as never }))
  return got
}
const start = ($: Engine) => $.session.start({ cwd: '/', surface: SURFACE, isInteractive: true } as never)

test('each command has the new name, with the old one as another', async ($, on) => {
  const got = engine(on)
  await start($)
  for (const [name, was] of Object.entries(WAS)) expect(got.get(name)).toEqual([was])
})

test('an old name another plugin holds costs only that name', async ($, on) => {
  const got = engine(on, 'progress-settings')
  await start($)
  expect(got.get('better-clawd-settings')).toEqual([])
  expect(got.get('better-clawd')).toEqual(['progress'])
  expect(got.get('better-clawd-agent')).toEqual(['mel-agent'])
})
