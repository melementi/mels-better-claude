import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { MODEL_COLOR } from '../../hooks/shared/models'

let clock: ReturnType<typeof mock.clock>
let model = 'claude-opus-5-6'
let blits: string[] = []
let writes = 0

function engine(on: On) {
  model = 'claude-opus-5-6'
  blits = []
  writes = 0
  mock.env(on, {})
  clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.model', () => ({ value: model }))
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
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
  const kept = new Map<string, unknown>()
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
  on('tool.call', () => ({ result: {} }) as never)
  on('tool.run', () => ({ result: {} }) as never)
  on('agent.spawn', (_, e) => ({ agentId: String((e as { prompt?: string }).prompt), model: 'claude-haiku-5-5' }) as never)
  on('turn.start', () => ({}) as never)
}
const todo = ($: Engine, ...items: string[]) =>
  $.tool.call({ tool: 'TodoWrite', todos: items.map((content, i) => ({ content, activeForm: content, status: i === 0 ? 'in_progress' : 'pending' })) } as never)
const band = ($: Engine, surface: 'terminal' | 'desktop') =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: { bodyColumns: 120, hasSurvey: false }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const pictures = async ($: Engine) => {
  const ui = await band($, 'desktop')
  const out = (await ui.findAll({ type: 'Svg' })).map(s => ({ alt: String(s.props.alt), source: String(s.props.source) }))
  await ui.unmount()
  return out
}
const track = async ($: Engine) => (await pictures($)).find(p => p.source.includes('id="pill"'))?.source ?? ''

for (const [id, family] of [['claude-opus-5-6', 'opus'], ['claude-sonnet-5-6', 'sonnet'], ['claude-haiku-5-5', 'haiku'], ['claude-fable-5-2', 'fable']] as const) {
  test(`a bar at work wears ${family}'s colour`, async ($, on) => {
    engine(on)
    model = id
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await todo($, 'One', 'Two')
    expect(await track($)).toContain(`fill="${MODEL_COLOR[family]}"`)
  })
}

test('a finished bar keeps the colour of the model it was worked on with; the next one takes the new model', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await todo($, 'One', 'Two')
  await clock.advance(1100)
  await $.tool.call({ tool: 'TodoWrite', todos: ['One', 'Two'].map(content => ({ content, activeForm: content, status: 'completed' })) } as never)
  model = 'claude-sonnet-5-6'
  await clock.advance(1100)
  expect(await track($)).toContain(`fill="${MODEL_COLOR.opus}"`)
  await todo($, 'Three', 'Four')
  await clock.advance(1100)
  expect(await track($)).toContain(`fill="${MODEL_COLOR.sonnet}"`)
})
