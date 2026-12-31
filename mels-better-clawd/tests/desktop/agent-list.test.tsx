import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { AgentDetail, Plan } from '../../types'

const NOW = 1_000_000
type Test$ = Engine
type Row = Record<string, unknown>

let details: Record<string, AgentDetail> = {}
let bars: Plan[] = []
let clock: ReturnType<typeof mock.clock>

const row = (id: string): Row => ({
  id, description: 'd', type: 'general-purpose', status: 'running', kind: 'local_agent', taskStatus: 'running',
  label: '', startTime: NOW, cwd: '/', tokenCount: 0, tokenSamples: [],
})

function engine(on: On) {
  details = {}
  bars = []
  on('state.set', { plugin: 'mels-better-clawd', key: 'details' }, ($, e, next) => {
    details = (e.value as { value: Record<string, AgentDetail> }).value
    return next(e)
  })
  on('state.set', { plugin: 'mels-better-clawd', key: 'plans' }, ($, e, next) => {
    bars = e.value as Plan[]
    return next(e)
  })
  mock.env(on, {})
  mock.store(on)
  clock = mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [row('a1'), row('a2')] as never }))
  on('tool.call', () => ({ result: {} }) as never)
  on('turn.complete', () => ({ text: '' }))
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  on('ui.log', () => ({ value: undefined }) as never)
  let i = 0
  on('agent.spawn', () => ({ agentId: `a${++i}`, model: 'm' }) as never)
}
const start = ($: Test$) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
const spawn = ($: Test$, description: string) => $.agent.spawn({ prompt: 'p', description, subagentType: 'general-purpose' } as never)
const call = ($: Test$, agentId: string | undefined, name: string, input: Record<string, unknown>) =>
  $.tool.call({ tool: name, ...(agentId ? { agentId } : {}), tool_use_id: `u${Math.random()}`, ...input } as never)
const create = ($: Test$, agentId: string | undefined, subject: string) => call($, agentId, 'TaskCreate', { subject })
const mainSteps = () => bars.filter(p => p.id === 'tasks' || p.id === 'session').flatMap(p => p.stages.flatMap(s => s.steps.map(st => st.title)))

async function rowsOf($: Test$): Promise<string[]> {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns: 120 } } as never)
  const text = (await ui.findAll({ type: 'Svg' })).filter(f => /^agent /.test(String(f.props.alt))).map(f => String(f.props.alt).replace(/^agent /, ''))
  await ui.unmount()
  return text
}

test('an agent with a list shows an N/M bar, one without keeps its row (desktop)', async ($, on) => {
    engine(on)
    await start($)
    await spawn($, 'With list')
    await spawn($, 'No list')
    await call($, 'a1', 'Read', {})
    await call($, 'a2', 'Read', {})
    await create($, 'a1', 'Step one')
    await create($, 'a1', 'Step two')
    await clock.advance(2000)
    const text = await rowsOf($)
    const withList = text.find(t => t.includes('With list')) ?? ''
    const without = text.find(t => t.includes('No list')) ?? ''
    expect(withList).toMatch(/▱▱▱▱ 0\/2/)
    expect(without).not.toMatch(/[▰▱]/)
    expect(without).toMatch(/No list.*Read · 1 step · \ds/)
})
