import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { ctxChip } from '../hooks/desktop/context'
import { sudoShort } from '../hooks/desktop/context-bar'

const NOW = 1_000_000_000
let clock: ReturnType<typeof mock.clock>
let grant: number | null = null
let end: number | null = null
let said: (string | undefined)[] = []

function engine(on: On, hasTool = true) {
  grant = null
  end = null
  said = []
  on('ui.status', (_, e) => {
    said.push((e as { text?: string }).text)
    return { value: undefined } as never
  })
  mock.env(on, { HOME: '/home/x' })
  on('fs.read', (_, e) => {
    if (!hasTool || !(e as { path: string }).path.replace(/\\/g, '/').endsWith('/home/x/.claude/mels-better-clawd.json')) throw new Error('ENOENT')
    return { value: JSON.stringify({ sudo: { grant: '/etc/sudoers.d/temp', timer: 'temp-end.timer' } }) } as never
  })
  mock.store(on)
  clock = mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('theme.set', () => ({ value: { isDrawn: false, reason: '' } }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('fs.stat', () => {
    if (grant === null) throw new Error('ENOENT')
    return { value: { kind: 'file', size: 41, mtimeMs: grant, isLink: false, version: 1 } } as never
  })
  on('process.run', () => {
    return { value: { exitCode: 0, stdout: JSON.stringify(end === null ? [] : [{ unit: 'temp-end.timer', next: end * 1000 }]), stderr: '' } } as never
  })
}
// the row's buttons, in order, as the app shows them
const footer = async ($: Engine) => {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'SessionMode', props: { modes: [] }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  const words = (await ui.findAll({ type: 'Button' })).map(b => `${String(b.key)}=${String(b.text || b.label || '')}`)
  await ui.unmount()
  return words
}
const sudoIn = async ($: Engine) => (await footer($)).find(w => w.startsWith('sudo='))
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

test('desktop: sudo is first in the row while it is granted, in minutes, and nothing stands there while it is off', async ($, on) => {
  engine(on)
  await start($)
  await footer($)
  await clock.advance(6000)
  expect(await sudoIn($)).toBe(undefined)
  grant = NOW + 6000
  end = NOW + 16_000 + 84 * 60_000
  await clock.advance(6000)
  expect((await footer($))[0]).toMatch(/^sudo=sudo 8\dm$/)
  grant = null
  await clock.advance(6000)
  expect(await sudoIn($)).toBe(undefined)
  // the status line is only emptied, of what an earlier version left there
  expect(said).toEqual([undefined])
})

test('desktop: a grant with no timer wears a sign', async ($, on) => {
  engine(on)
  await start($)
  await footer($)
  grant = NOW
  await clock.advance(12_000)
  expect(await sudoIn($)).toBe('sudo=⚠\uFE0E sudo on')
})

test('desktop: a computer without the file shows nothing', async ($, on) => {
  engine(on, false)
  await start($)
  await footer($)
  await clock.advance(12_000)
  expect(await sudoIn($)).toBe(undefined)
})

test('minutes alone, the last one until the end; the context figure gives up its limit', () => {
  expect(sudoShort(null)).toBe(undefined)
  expect(sudoShort({ kind: 'off' })).toBe(undefined)
  expect(sudoShort({ kind: 'on', left: '1h 24m' })).toBe('sudo 84m')
  expect(sudoShort({ kind: 'on', left: '2h 00m' })).toBe('sudo 120m')
  expect(sudoShort({ kind: 'on', left: '29m' })).toBe('sudo 29m')
  expect(sudoShort({ kind: 'on', left: '45s' })).toBe('sudo 1m')
  const reading = { tokens: 237_000, window: 600_000, percent: 40 }
  expect(ctxChip(reading)).toBe('237k / 600k')
  expect(ctxChip(reading, true)).toBe('237k')
})
