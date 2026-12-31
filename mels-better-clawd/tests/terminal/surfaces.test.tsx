import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Plan } from '../../types'

// an app that follows a terminal's session (Remote Control): the one mod draws the session's bars there too, the way an app
// draws, and none of the terminal's own
let bars: Plan[] = []

function engine(on: On) {
  bars = []
  on('state.set', { plugin: 'mels-better-clawd', key: 'plans' }, (_, e, next) => {
    bars = e.value as Plan[]
    return next(e)
  })
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('tool.call', () => ({ result: {} }) as never)
  on('ui.render', (_, e) => ({ type: 'Text', props: {}, children: [`core:${e.component}`] }) as never)
}

const DRAWN = [
  ['AbovePrompt', { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns: 100 }],
  ['SessionMode', { modes: [] }],
  ['Pane', { title: 'Progress', isFocused: true, bodyColumns: 100, placement: 'dock' }],
] as const

async function drawn($: Engine, surface: string, component: string, props: unknown) {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface, component, requestId: 'settings', props, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  const texts = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
  const rasters = (await ui.findAll({ type: 'Raster' })).length
  const own = rasters + (await ui.findAll({ type: 'Button' })).length + (await ui.findAll({ type: 'Svg' })).length
  await ui.unmount()
  return { texts, own, rasters }
}

for (const surface of ['desktop', 'mobile'] as const) {
  test(`${surface}: a terminal's session has its bars, as an app draws them`, async ($: Engine, on: On) => {
    engine(on)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true } as never)
    await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'One', activeForm: 'One', status: 'in_progress' }] } as never)
    expect(bars.flatMap(p => p.stages.flatMap(s => s.steps.map(st => st.title)))).toEqual(['One'])
    for (const [component, props] of DRAWN) {
      const app = await drawn($, surface, component, props)
      expect(app.rasters).toBe(0)
      expect(app.own).toBeGreaterThan(0)
      expect((await drawn($, 'terminal', component, props)).own).toBeGreaterThan(0)
    }
    // the bar and the window's tabs are there
    expect((await drawn($, surface, ...DRAWN[0])).texts).toContain('0 of 1 step')
    expect((await drawn($, 'terminal', ...DRAWN[0])).rasters).toBeGreaterThan(0)
  })
}
