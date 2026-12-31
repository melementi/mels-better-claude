import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { unfitIn } from '../../hooks/terminal/can-show'
import { changed } from '../../hooks/shared/tuned'
import { DEFAULT_TUNING } from '../../hooks/shared/tuning'
import type { Plan } from '../../types'

const LONG = 'I changed the retry logic in sync.ts and added a test for the timeout case. All tests pass now.'
const wait = (ms: number) => new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, n: number) => void }).setTimeout(r, ms))
let kept = new Map<string, unknown>()
let forks: Record<string, unknown>[] = []
let completes: Record<string, unknown>[] = []
let submits: Record<string, unknown>[] = []
let spawns: Record<string, unknown>[] = []
let copies: Record<string, unknown>[] = []
let fills: Record<string, unknown>[] = []
let opened: string[] = []
let toasts: string[] = []
let commands = ['review']
let iuiFrom = 'mels-intelligent-ui'
let runs: string[] = []
let draft = ''
let answer = '*Run the tests\nRead sync.ts again\nWrite the changelog'
let clock: ReturnType<typeof mock.clock>

function engine(on: On, held: Record<string, unknown> = {}, env: Record<string, string> = { TERM: 'xterm-kitty' }) {
  kept = new Map(Object.entries({ nextSteps: 'everywhere', ...held }))
  forks = []
  completes = []
  submits = []
  spawns = []
  copies = []
  fills = []
  opened = []
  toasts = []
  commands = ['review']
  iuiFrom = 'mels-intelligent-ui'
  runs = []
  draft = ''
  answer = '*Run the tests\nRead sync.ts again\nWrite the changelog'
  mock.env(on, env)
  clock = mock.clock(on, { now: 1_000_000 })
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('store.delete', (_, e) => (kept.delete(e.key), { value: undefined }) as never)
  on('store.set', (_, e) => (kept.set(e.key, e.value), { value: undefined }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: commands.map(name => ({ name, description: '', source: 'builtin', ...(name === 'iui' ? { plugin: iuiFrom } : {}) })) as never }))
  on('command.run', { command: 'iui' }, (_, e) => (runs.push(e.args), { text: '' }) as never)
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['terminal'] as never }))
  on('session.messages', () => ({ value: [{ role: 'user', text: 'Fix the retry, password=hunter22', toolUses: [] }, { role: 'assistant', text: LONG, toolUses: [] }] }) as never)
  on('agent.list', () => ({ value: [] as never }))
  on('agent.spawn', (_, e) => (spawns.push(e as never), { agentId: 'a1', model: 'm' }) as never)
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'x' } }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('model.fork', (_, e) => (forks.push(e as never), { value: { isAnswered: true, text: answer, usage: {} } }) as never)
  on('model.complete', (_, e) => (completes.push(e as never), { value: { isAnswered: true, text: answer, usage: {} } }) as never)
  on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } as never }))
  on('prompt.fill', (_, e) => (fills.push(e as never), { isFilled: true }) as never)
  on('prompt.submit', (_, e) => (submits.push(e as never), { text: (e as { text: string }).text }) as never)
  on('prompt.suggest', () => ({ isShown: true }) as never)
  on('ui.open', (_, e) => (opened.push(e.id), { value: { isPlaced: true } }) as never)
  on('ui.copy', (_, e) => (copies.push(e as never), { value: { isCopied: true } }) as never)
  on('ui.toast', (_, e) => (toasts.push(JSON.stringify(e)), { value: undefined }) as never)
  on('ui.log', () => ({ value: undefined }) as never)
}
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true } as never)
const end = async ($: Engine) => {
  await $.turn.complete({ answer: LONG, reason: 'answer', turnId: 't1', durationMs: 5, isAborted: false } as never)
  await clock.advance(2)
  await wait(30)
}
const band = ($: Engine, surface: 'terminal' | 'desktop' = 'desktop', bodyColumns = 120) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns }, viewport: { columns: bodyColumns, rows: 40, isFullscreen: true } } as never)
const pane = ($: Engine, requestId: string, surface: 'terminal' | 'desktop' = 'desktop', bodyColumns = 100) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'Pane', requestId, props: { title: 'x', isFocused: true, bodyColumns, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
const keysOf = async (ui: Awaited<ReturnType<typeof band>>) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))

const plan = (id: string): Plan => ({
  id, title: 'T', kind: 'todo', state: 'running', note: null, startedAt: 0,
  stages: [{ name: 'T', steps: [{ title: 'A', status: 'active', substeps: [] }, { title: 'B', status: 'pending', substeps: [] }] }],
})

for (const surface of ['terminal'] as const)
  test(`${surface}: the Models tab changes a model and an effort and keeps them`, async ($, on) => {
    engine(on)
    await start($)
    const ui = await pane($, 'settings', surface)
    await ui.press({ key: 'tab-models' })
    await ui.press({ key: 'model-looks-sonnet' })
    await ui.press({ key: 'effort-next-low' })
    const held = kept.get('tuning2') as typeof DEFAULT_TUNING
    expect(held.duties.looks.model).toBe('sonnet')
    expect(held.duties.next.effort).toBe('low')
    await ui.unmount()
  })

test('a narrow terminal pane shows the picked model alone; a press goes on to the next', async ($, on) => {
  engine(on)
  await start($)
  const ui = await pane($, 'settings', 'terminal', 39)
  await ui.press({ key: 'tab-models' })
  expect(await keysOf(ui)).toContain('cells-model-looks-next')
  await ui.press({ key: 'cells-model-looks-next' })
  expect((kept.get('tuning2') as typeof DEFAULT_TUNING).duties.looks.model).toBe('session')
  await ui.unmount()
})

test('Auto is picked in a new install, says what it stands for, and gives way to its short name before the row folds', async ($, on) => {
  engine(on)
  await start($)
  const labels = async (columns: number) => {
    const ui = await pane($, 'settings', 'terminal', columns)
    await ui.press({ key: 'tab-models' })
    const cell = await ui.find({ key: 'effort-chat-auto' })
    const words = (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? ''))
    const isPicked = cell?.props.variant === 'primary'
    const label = cell?.props.label
    await ui.unmount()
    return { label, isPicked, words }
  }
  const wide = await labels(100)
  expect([wide.label, wide.isPicked]).toEqual(['Auto (recommended)', true])
  expect(wide.words.some(w => w.startsWith('Auto is Haiku at low effort. '))).toBe(true)
  expect((await labels(66)).label).toBe('Auto')
})

for (const surface of ['terminal'] as const)
  test(`${surface}: the card sends, adds, copies, removes, and gives a row to an agent`, async ($, on) => {
    engine(on)
    await start($)
    await end($)
    const ui = await band($, surface)
    expect(await keysOf(ui)).toEqual(expect.arrayContaining(['next-1', 'next-1-send', 'next-1-side', 'next-1-menu', 'next-more', 'next-0']))
    await ui.press({ key: 'next-2-menu' })
    await ui.press({ key: 'next-2-copy' })
    expect(copies[0]).toMatchObject({ text: 'Read sync.ts again' })
    await ui.press({ key: 'next-2-drop' })
    expect(await keysOf(ui)).not.toContain('next-3')
    await ui.press({ key: 'next-2-menu' })
    await ui.press({ key: 'next-2-agent' })
    expect(spawns).toHaveLength(1)
    expect(String(spawns[0]!.prompt)).toContain('Your task: Write the changelog')
    draft = 'mine'
    await ui.press({ key: 'next-1-menu' })
    await ui.press({ key: 'next-1-add' })
    expect(fills.at(-1)).toMatchObject({ text: '\nRun the tests', mode: 'append' })
    expect(await keysOf(ui)).not.toContain('next-1')
    await ui.unmount()
    await end($)
    const again = await band($, surface)
    await again.press({ key: 'next-1-send' })
    expect(submits.at(-1)).toMatchObject({ text: 'Run the tests' })
    expect(await keysOf(again)).not.toContain('next-1')
    await again.unmount()
  })

const words = async (ui: { findAll: (q: { type: string }) => Promise<unknown> }) => ((await ui.findAll({ type: 'Text' })) as { text?: unknown }[]).map(t => String(t.text)).join('|')

const RIO = { TERM: 'xterm-256color', SSH_CONNECTION: '1 2 3 4' }

test('the Replies tab says why there are no pictures, and what to do about it', async ($, on) => {
  engine(on, {}, RIO)
  await start($)
  const ui = await pane($, 'settings', 'terminal')
  await ui.press({ key: 'tab-replies' })
  // the reason is another one on the computers these tests also run on
  expect(await words(ui)).toContain('Visuals|Drawn with characters here|━━●|Real pictures|Pictures')
  await ui.press({ key: 'visuals-help-show' })
  expect(toasts.at(-1)).toContain('CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1')
  await ui.press({ key: 'flag-visuals' })
  await ui.press({ key: 'flag-foldReplies' })
  expect(kept.get('tuning2')).toMatchObject({ flags: { visuals: false, foldReplies: true, shortReplies: true } })
  await ui.unmount()
})

test('which terminals can show pictures', () => {
  const fits: Record<string, string>[] = [
    { TERM: 'xterm-kitty' }, { TERM: 'xterm-ghostty' }, { TERM_PROGRAM: 'ghostty', TERM: 'xterm-256color' }, { KITTY_WINDOW_ID: '1', TERM: 'xterm-256color' },
    { TERM: 'xterm-kitty', SSH_CONNECTION: '1' }, { TERM_PROGRAM: 'iTerm.app' }, { ITERM_SESSION_ID: 'w0' }, { TERM_PROGRAM: 'herdr', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' },
    { TERM_PROGRAM: 'rio', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }, { SSH_TTY: '/dev/pts/1', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }, { TMUX: 'x', IUI_FORCE: '1' },
    { CLAUDE_CODE_SESSION_KIND: 'bg', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1', IUI_FORCE: '1' },
  ]
  for (const env of fits) expect([env, unfitIn(env)]).toEqual([env, null])
  const not: [Record<string, string>, string][] = [
    [{ TMUX: '/tmp/x', TERM: 'xterm-kitty' }, 'No pictures inside tmux yet'],
    [{ TMUX: '/tmp/x', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }, 'No pictures inside tmux yet'],
    [{ STY: '1.x', TERM: 'xterm-256color' }, 'No pictures inside screen yet'],
    [{ CLAUDE_CODE_SESSION_KIND: 'bg', TERM: 'xterm-kitty' }, 'Background sessions cannot show pictures'],
    [{ SSH_CONNECTION: '1', KITTY_WINDOW_ID: '1', TERM: 'xterm-256color' }, 'Pictures over SSH may need one setting'],
    [{ SSH_CONNECTION: '1', LC_TERMINAL: 'iTerm2', TERM: 'xterm-256color' }, 'iTerm2 needs one setting to show pictures'],
    [{ HERDR_ENV: '1' }, 'herdr needs one setting to show pictures'],
    [{ TERM_PROGRAM: 'Apple_Terminal' }, 'Apple Terminal cannot show pictures'],
    [{ TERM_PROGRAM: 'vscode', ITERM_SESSION_ID: 'left over' }, 'The VS Code terminal cannot show pictures'],
    [{ TERM_PROGRAM: 'WezTerm' }, 'WezTerm cannot show pictures'],
    [{ TERM_PROGRAM: 'rio' }, 'Rio needs one setting to show pictures'],
    [{ TERM: 'xterm-256color', WT_SESSION: 'x' }, 'Windows Terminal cannot show pictures'],
    [{ TERM: 'xterm-256color', VTE_VERSION: '7600' }, 'GNOME Terminal cannot show pictures'],
    [{ TERM: 'alacritty' }, 'Alacritty cannot show pictures'],
    [{ TERM: 'xterm-256color' }, 'This terminal cannot show pictures'],
    [{}, 'This terminal cannot show pictures'],
  ]
  for (const [env, why] of not) {
    expect([env, unfitIn(env)?.why]).toEqual([env, why])
    // it stands on one row beside the switch
    expect(why.length).toBeLessThanOrEqual(44)
  }
  // left over from the kitty this terminal was started in
  for (const env of [{ TERM_PROGRAM: 'vscode' }, { TERM_PROGRAM: 'Apple_Terminal' }, { TERM: 'alacritty' }]) expect(unfitIn({ ...env, KITTY_WINDOW_ID: '1' })).not.toBe(null)
  expect(unfitIn({ TERM_PROGRAM: 'iTerm.app' }, false, true)?.why).toBe('iTerm2 shows pictures only in fullscreen')
  expect(unfitIn({ TERM: 'xterm-kitty' }, false, true)).toBe(null)
  expect(unfitIn({ TERM: 'xterm-kitty' }, true)?.why).toBe('Pictures on Windows need Rio and one setting')
})
