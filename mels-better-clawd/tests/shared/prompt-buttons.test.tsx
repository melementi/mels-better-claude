import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { NAME } from '../../hooks/name'

// each mod runs its own sessions, and has its own name.ts
const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'
// the terminal mod alone has the buttons (live.hasPromptButtons): the app has a send button and a microphone of its own
const buttonTest: typeof test = (SURFACE === 'terminal' ? test : () => {}) as typeof test

type Test$ = Engine
type Surface = 'terminal' | 'desktop'

let draft = ''
let fills: Record<string, unknown>[] = []
let submits: Record<string, unknown>[] = []
let runs: Record<string, unknown>[] = []
let toasts: string[] = []
let commands: string[] = ['voice', 'review']
let runFails: string | null = null
let submitMode: 'ok' | 'reject' | 'hang' | 'drop' = 'ok'
let dropTyping = ''
let logs: string[] = []
const wait = (ms: number) => new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, n: number) => void }).setTimeout(r, ms))
let clock: ReturnType<typeof mock.clock>

function engine(on: On, stored: Record<string, unknown> = {}) {
  draft = ''
  fills = []
  submits = []
  runs = []
  toasts = []
  commands = ['voice', 'review']
  runFails = null
  submitMode = 'ok'
  dropTyping = ''
  logs = []
  mock.env(on, {})
  mock.store(on, stored)
  clock = mock.clock(on, { now: 1_000_000 })
  on('turn.complete', () => ({ text: '' }) as never)
  on('session.end', (_, e) => ({ sessionId: (e as { sessionId: string }).sessionId }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.list', () => ({ value: [{ name: 'Read' }] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: [SURFACE] as never }))
  on('agent.list', () => ({ value: [] }))
  on('command.list', () => ({ value: commands.map(name => ({ name, description: '', source: 'builtin' })) as never }))
  on('command.run', (_, e) => {
    runs.push(e as never)
    if (runFails) throw new Error(runFails)
    return { value: {} } as never
  })
  on('ui.toast', (_, e) => {
    toasts.push((e as { text: string }).text)
    return { value: undefined } as never
  })
  on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } as never }))
  on('prompt.fill', (_, e) => {
    fills.push(e as never)
    draft = (e as { text: string }).text
    return { isFilled: true } as never
  })
  on('ui.log', (_, e) => {
    logs.push(String((e as { message?: string }).message ?? JSON.stringify(e)))
    return { value: undefined } as never
  })
  on('prompt.submit', async (_, e) => {
    submits.push(e as never)
    if (submitMode === 'reject') throw new Error('queue full')
    if (submitMode === 'hang') await new Promise(() => {})
    if (submitMode === 'drop') {
      if (dropTyping) draft = dropTyping
      return { drop: 'blocked' } as never
    }
    return { text: (e as { text: string }).text } as never
  })
}
const start = ($: Test$) => $.session.start({ cwd: '/', surface: SURFACE, isInteractive: true })
const beside = ($: Test$, surface: Surface, maxColumns = 40) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'BesidePrompt', props: { maxColumns, floatRows: 5, floatColumns: 40, isWorking: false, view: {} }, viewport: { columns: 100, rows: 40, isFullscreen: true } } as never)
const keysOf = async (ui: Awaited<ReturnType<typeof beside>>) => [
  ...(await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? '')),
  ...(await ui.findAll({ type: 'Client' })).map(b => String(b.key ?? b.props?.key ?? '')),
]
const post = async ($: Test$, element: string) => {
  const ui = await beside($, SURFACE)
  await (ui as unknown as { post: (d: unknown, s: { in: string }) => Promise<void> }).post({ press: true }, { in: element })
  await wait(30)
  await ui.unmount()
}

buttonTest('a submit that fails puts the draft back in the box and logs', async ($, on) => {
  engine(on)
  submitMode = 'reject'
  await start($)
  draft = 'keep me'
  await post($, 'send')
  expect(draft).toBe('keep me')
  expect(logs.join('|')).toContain('send: ')
})

buttonTest('send press with text: clear the box, submit as user; empty: nothing', async ($, on) => {
  engine(on)
  await start($)
  draft = 'hello there'
  await post($, 'send')
  expect(fills).toEqual([expect.objectContaining({ text: '', mode: 'replace' })])
  expect(submits).toEqual([expect.objectContaining({ text: 'hello there', origin: expect.objectContaining({ asUser: true }) })])
  fills = []
  submits = []
  draft = '   '
  await post($, 'send')
  expect(fills).toEqual([])
  expect(submits).toEqual([])
})

buttonTest('voice press runs /voice as a command', async ($, on) => {
  engine(on)
  await start($)
  await post($, 'voice')
  expect(runs.map(r => r.command)).toEqual(['voice'])
  expect(submits).toEqual([])
})

buttonTest('voice command rejected: a toast with the reason, no submit', async ($, on) => {
  engine(on)
  runFails = 'voice is not available here'
  await start($)
  await post($, 'voice')
  expect(toasts.join('|')).toContain('Voice did not start: ')
  expect(submits).toEqual([])
  expect(fills).toEqual([])
})

buttonTest('a submit that is dropped puts the draft back and shows a toast', async ($, on) => {
  engine(on)
  submitMode = 'drop'
  await start($)
  draft = 'keep me'
  await post($, 'send')
  expect(draft).toBe('keep me')
  expect(toasts.join('|')).toContain('not sent')
})

buttonTest('a submit that throws shows a toast too', async ($, on) => {
  engine(on)
  submitMode = 'reject'
  await start($)
  draft = 'keep me'
  await post($, 'send')
  expect(draft).toBe('keep me')
  expect(toasts.join('|')).toContain('not sent')
})

buttonTest('a drop after the person typed new text keeps both, the old draft on a new line', async ($, on) => {
  engine(on)
  submitMode = 'drop'
  dropTyping = 'new words'
  await start($)
  draft = 'old draft'
  await post($, 'send')
  expect(draft).toBe('new words\nold draft')
  expect(toasts.join('|')).toContain('not sent')
})

buttonTest('a draft that starts with a known /command runs it with its args and is not submitted', async ($, on) => {
  engine(on)
  await start($)
  draft = '/review the diff'
  await post($, 'send')
  expect(runs).toEqual([expect.objectContaining({ command: 'review', args: 'the diff' })])
  expect(submits).toEqual([])
})

buttonTest('a bare known /command runs with no args', async ($, on) => {
  engine(on)
  await start($)
  draft = '/review'
  await post($, 'send')
  expect(runs.map(r => r.command)).toEqual(['review'])
  expect(submits).toEqual([])
})

buttonTest('an unknown /name is not sent: the box stays and a toast says so', async ($, on) => {
  engine(on)
  await start($)
  draft = '/nothere x'
  await post($, 'send')
  expect(runs).toEqual([])
  expect(submits).toEqual([])
  expect(fills).toEqual([])
  expect(draft).toBe('/nothere x')
  expect(toasts.join('|')).toContain('not sent')
})

// the engine's own host check refuses any submitted text that begins with / (seen at run time, not in the d.ts), so the
// plain-text path ends in the usual toast with the draft put back; what matters is that it is tried as text, not run
for (const t of ['/etc/hosts is wrong', '/ hello']) {
  buttonTest(`text that only starts with a slash is tried as text, never run: ${t}`, async ($, on) => {
    engine(on)
    await start($)
    draft = t
    await post($, 'send')
    expect(runs).toEqual([])
    expect(draft).toBe(t)
    expect(toasts.join('|')).toContain('Your draft is back in the box')
    expect(toasts.join('|')).not.toContain('no such command')
  })
}

buttonTest('a /command that fails puts the draft back and shows a toast', async ($, on) => {
  engine(on)
  runFails = 'busy'
  await start($)
  draft = '/review x'
  await post($, 'send')
  expect(draft).toBe('/review x')
  expect(toasts.join('|')).toContain('not sent')
})

buttonTest('the ui.message hook returns while a submit is still pending', async ($, on) => {
  engine(on)
  submitMode = 'hang'
  await start($)
  draft = 'slow'
  const ui = await beside($, SURFACE)
  const done = await Promise.race([
    (ui as unknown as { post: (d: unknown, s: { in: string }) => Promise<void> }).post({ press: true }, { in: 'send' }).then(() => true),
    wait(500).then(() => false),
  ])
  expect(done).toBe(true)
})

buttonTest('voice found later: a missing command is looked for again after a minute', async ($, on) => {
  engine(on)
  commands = ['review']
  await start($)
  const first = await beside($, SURFACE)
  expect(await keysOf(first)).toEqual(['send'])
  await first.unmount()
  commands = ['voice']
  const soon = await beside($, SURFACE)
  expect(await keysOf(soon)).toEqual(['send'])
  await soon.unmount()
  await clock.advance(61_000)
  const later = await beside($, SURFACE)
  expect(await keysOf(later)).toEqual(['voice', 'send'])
})

buttonTest('buttons off: BesidePrompt is passed on', async ($, on) => {
  engine(on, { promptButtons: false })
  await start($)
  const ui = await beside($, SURFACE)
  expect(await keysOf(ui)).toEqual([])
  await ui.unmount()
})

buttonTest('on: send and voice are Clients', async ($, on) => {
  engine(on)
  await start($)
  const ui = await beside($, SURFACE)
  const ks = await keysOf(ui)
  expect(ks).toEqual(expect.arrayContaining(['send', 'voice']))
  await ui.unmount()
})

buttonTest('too little room: send only, then nothing', async ($, on) => {
  engine(on)
  await start($)
  const small = await beside($, SURFACE, 6)
  expect(await keysOf(small)).toEqual(['send'])
  await small.unmount()
  const none = await beside($, SURFACE, 3)
  expect(await keysOf(none)).toEqual([])
  await none.unmount()
})

buttonTest('voice hidden when the session has no voice command', async ($, on) => {
  engine(on)
  commands = ['review']
  await start($)
  const ui = await beside($, SURFACE)
  expect(await keysOf(ui)).toEqual(['send'])
})

if (SURFACE === 'desktop')
  test('an app has no buttons beside the prompt', async ($, on) => {
    engine(on)
    await start($)
    const ui = await beside($, SURFACE)
    expect(await keysOf(ui)).toEqual([])
    await ui.unmount()
  })
