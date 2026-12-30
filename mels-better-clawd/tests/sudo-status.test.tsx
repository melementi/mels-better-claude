import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { sudoShort } from '../hooks/desktop/context-bar'

const NOW = 1_000_000_000
let clock: ReturnType<typeof mock.clock>
let grant: number | null = null
let end: number | null = null
let session = 's1'
let said: (string | undefined)[] = []

function engine(on: On, hasTool = true) {
  grant = null
  end = null
  said = []
  session = 's1'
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
  on('session.id', () => ({ value: session }))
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
const footer = async ($: Engine) => {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'SessionMode', props: { modes: [] }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  const words = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
  await ui.unmount()
  return words
}

test('desktop: sudo stands in the status line, said once per change, and not in the row the app cuts', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(await footer($)).not.toContain('sudo')
  await clock.advance(6000)
  expect(said.filter(Boolean)).toEqual([])
  const count = said.length
  await clock.advance(10_000)
  expect(said.length).toBe(count)
  grant = NOW + 6000
  end = NOW + 16_000 + 84 * 60_000
  await clock.advance(6000)
  expect(said.at(-1)).toMatch(/^sudo 8\dm$/)
  expect(await footer($)).not.toContain('sudo')
})

test('desktop: a grant with no timer wears a sign, as the status line has no colour', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await footer($)
  grant = NOW
  await clock.advance(12_000)
  expect(said.at(-1)).toBe('⚠\uFE0E sudo on, no timer')
})

test('desktop: a computer without the file says nothing', async ($, on) => {
  engine(on, false)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await footer($)
  await clock.advance(12_000)
  expect(said.filter(Boolean)).toEqual([])
})

test('desktop: minutes alone, the last one until the end, and nothing once it is over', async ($, on) => {
  expect(sudoShort({ kind: 'on', left: '1h 24m' })).toBe('sudo 84m')
  expect(sudoShort({ kind: 'on', left: '2h 00m' })).toBe('sudo 120m')
  expect(sudoShort({ kind: 'on', left: '29m' })).toBe('sudo 29m')
  expect(sudoShort({ kind: 'on', left: '45s' })).toBe('sudo 1m')
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await footer($)
  grant = NOW
  end = NOW + 30 * 60_000
  await clock.advance(6000)
  expect(said.at(-1)).toBe('sudo 29m')
  grant = null
  await clock.advance(6000)
  expect(said.at(-1)).toBe(undefined)
})

test('desktop: another session in the same window (/clear) is told again, though the text is the same', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await footer($)
  grant = NOW
  end = NOW + 30 * 60_000 + 30_000
  await clock.advance(6000)
  const count = said.length
  session = 's2'
  await clock.advance(6000)
  expect(said.slice(count)).toEqual(['sudo 30m'])
})
