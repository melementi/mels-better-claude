import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

// Images pasted into the draft, through the mod's own hooks: a preview comes with the tag and goes with it.

type Given = { vars?: Record<string, string>; other?: boolean; visuals?: boolean; files?: string[] }

const png = (width: number, height: number) => {
  const b = new Uint8Array(60)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  new DataView(b.buffer).setUint32(16, width)
  new DataView(b.buffer).setUint32(20, height)
  return (b as unknown as { toBase64: () => string }).toBase64()
}
// the mod takes the computer to be the one it lies on: both places are answered
const PLACE = /^\/tmp\/claude(-1000)?$/
const DIR = /^\/tmp\/claude(-1000)?\/-work\/s1\/images/
// on Windows the engine puts a drive before a path and turns its slashes
const pathOf = (e: unknown) => (e as { path: string }).path.replace(/\\/g, '/').replace(/^[A-Z]:(?=\/tmp)/, '')
const PLAIN = { HOME: '/home/me', PATH: '/bin', TEMP: '/tmp', LOCALAPPDATA: 'C:/me', TERM: 'xterm-256color' }
const PICTURES = { ...PLAIN, CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }

function engine(on: On, { vars = PICTURES, other = false, visuals = true, files = ['1.png', '2.png'] }: Given = {}) {
  const store: Record<string, unknown> = visuals ? {} : { tuning: { flags: { visuals: false } } }
  on('store.get', (_, e) => ({ value: store[(e as { key: string }).key] }) as never)
  on('store.set', () => ({ value: { isSet: true } }) as never)
  mock.env(on, vars)
  const clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] as never }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } }) as never)
  on('prompt.edit', (_, e) => ({ text: e.text.slice(0, e.start) + e.inputText + e.text.slice(e.end), cursor: 0 }))
  on('prompt.change', (_, e) => ({ text: e.text }) as never)
  on('process.run', (_, e) => ({ value: { exitCode: 0, stdout: (e as { argv: string[] }).argv[0] === 'id' ? '1000\n' : '', stderr: '' } }) as never)
  on('fs.exists', (_, e) => ({ value: DIR.test(pathOf(e)) }) as never)
  on('fs.list', (_, e) => {
    const path = pathOf(e)
    const entry = (name: string, kind: string) => ({ name, kind, size: 60, mtimeMs: 5, isLink: false })
    return { value: PLACE.test(path) ? [entry('-work', 'dir')] : DIR.test(path) ? files.map(f => entry(f, 'file')) : [] } as never
  })
  on('fs.write', () => ({ value: undefined }) as never)
  on('fs.remove', () => ({ value: undefined }) as never)
  on('fs.stat', () => ({ value: { kind: 'file', size: 60, mtimeMs: 5, isLink: false } }) as never)
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    if (!DIR.test(path)) throw new Error('ENOENT')
    return { value: { base64: path.endsWith('.half') ? 'iVBORw==' : path.endsWith('1.png') ? png(1280, 720) : png(300, 600) } } as never
  })
  if (other) on('state.get', { plugin: 'image-view' } as never, () => ({ value: { value: [{ n: 1 }] } }) as never)
  on('ui.render', () => ({ type: 'Box', props: {}, children: [] }) as never)
  return clock
}
const start = ($: Engine) => $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })
// the engine's own events, which a mod cannot call
const raised = ($: Engine) => $.prompt as unknown as { change: (e: never) => Promise<unknown>; edit: (e: never) => Promise<unknown> }
const change = ($: Engine, text: string, kind = 'engine') => raised($).change({ text, cursor: text.length, origin: { kind } } as never)

async function band($: Engine, maxRows = 18) {
  const ui = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'terminal', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false, isWorking: false, maxRows, bodyColumns: 100 }, viewport: { columns: 105, rows: 40, isFullscreen: true } } as never)
  const words = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).filter(t => /[#+]\d/.test(t))
  const images = (await ui.findAll({ type: 'Image' })).map(i => (i.props as { alt: string }).alt)
  await ui.unmount()
  return { words, images }
}

test('a pasted image shows by its number, the next beside it, and each goes with its tag', async ($, on) => {
  const clock = engine(on)
  await start($)
  await change($, 'why [Image #1]')
  await clock.advance(20)
  await band($)
  await clock.advance(100)
  expect(await band($)).toEqual({ words: ['#1'], images: ['[Image #1]'] })
  // a lower band draws the same picture smaller, at once
  expect((await band($, 7)).images).toEqual(['[Image #1]'])
  await change($, 'why [Image #1][Image #2]')
  await clock.advance(20)
  await band($)
  await clock.advance(100)
  expect((await band($)).images).toEqual(['[Image #1]', '[Image #2]'])
  // Backspace over the first tag
  await raised($).edit({ origin: { kind: 'composer' }, text: '[Image #1][Image #2]', cursor: 10, start: 0, end: 10, inputText: '' } as never)
  await clock.advance(20)
  expect((await band($)).images).toEqual(['[Image #2]'])
  // what sending leaves
  await change($, '', 'clear')
  await clock.advance(20)
  expect(await band($)).toEqual({ words: [], images: [] })
})

test('where no picture can show, the number and the size stand', async ($, on) => {
  const clock = engine(on, { vars: PLAIN })
  await start($)
  await change($, '[Image #1] [Image #2]')
  await clock.advance(20)
  expect(await band($)).toEqual({ words: ['#1 · 1280×720   #2 · 300×600'], images: [] })
})

test('a file that comes after its tag, or is half written, is looked for again', async ($, on) => {
  const files: string[] = ['1.half']
  const clock = engine(on, { files, vars: PLAIN })
  await start($)
  await change($, '[Image #1]')
  await clock.advance(20)
  expect((await band($)).words).toEqual(['#1'])
  files[0] = '1.png'
  await clock.advance(400)
  expect((await band($)).words).toEqual(['#1 · 1280×720'])
})

test('nothing with the visuals off', async ($, on) => {
  const clock = engine(on, { visuals: false })
  await start($)
  await change($, '[Image #1]')
  await clock.advance(200)
  expect(await band($)).toEqual({ words: [], images: [] })
})

test('nothing while Claude Image View shows them', async ($, on) => {
  const clock = engine(on, { other: true })
  await start($)
  await change($, '[Image #1]')
  await clock.advance(200)
  expect(await band($)).toEqual({ words: [], images: [] })
})
