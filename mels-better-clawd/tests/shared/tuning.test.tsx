import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { talkOf } from '../../hooks/shared/ask'
import { parsePlan } from '../../hooks/shared/plan-model'
import { installPlugin, whyNot } from '../../hooks/shared/install'
import { heldIn, storePlace } from '../../hooks/shared/move-in'
import { handsOver } from '../../hooks/shared/next-card'
import { forkPrompt, parseSuggestions } from '../../hooks/shared/next-steps'
import { SCHEMAS, callHint, itemsOf, masked, readReply, withoutSaid } from '../../hooks/shared/scout'
import type { Look } from '../../hooks/shared/scout'
import { learnt } from '../../hooks/shared/progress'
import { sidePrompt } from '../../hooks/shared/side-chat'
import { changed } from '../../hooks/shared/tuned'
import { DEFAULT_TUNING, DUTIES, asTuning, effortOf, modelOf } from '../../hooks/shared/tuning'
import type { Plan } from '../../types'

import { NAME } from '../../hooks/name'

// each mod runs its own sessions, and has its own name.ts
const SURFACE = NAME.endsWith('-cli') ? 'terminal' : 'desktop'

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

function engine(on: On, held: Record<string, unknown> = {}) {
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
  mock.env(on, {})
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
  on('session.surfaces', () => ({ value: [SURFACE] as never }))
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
const start = ($: Engine) => $.session.start({ cwd: '/', surface: SURFACE, isInteractive: true } as never)
const end = async ($: Engine) => {
  await $.turn.complete({ answer: LONG, reason: 'answer', turnId: 't1', durationMs: 5, isAborted: false } as never)
  await clock.advance(2)
  await wait(30)
}

test('a stored choice of any shape falls back field by field', () => {
  expect(asTuning(undefined)).toEqual(DEFAULT_TUNING)
  const t = asTuning({ v: 2, duties: { looks: { model: 'sonnet', effort: 'odd' } }, pace: 7, nextCount: 5, flags: { learn: false, stepLine: 'no' } })
  expect(t.duties.looks).toEqual({ model: 'sonnet', effort: DEFAULT_TUNING.duties.looks.effort })
  expect([t.pace, t.nextCount, t.flags.learn, t.flags.stepLine]).toEqual(['normal', 5, false, true])
  expect(effortOf(t, 'next', 'claude-opus-5-6')).toEqual({})
  expect(changed(t, { duties: { next: { model: 'opus' } } }).duties.next).toEqual({ model: 'opus', effort: 'auto' })
})

test('Auto stands for what is recommended, and names an effort over the conversation only where that keeps the prompt cache', () => {
  const t = asTuning(undefined)
  const runs = (session: string) => DUTIES.map(d => [d, modelOf(t, d), effortOf(t, d, session).effort ?? ''].join(' '))
  expect(runs('claude-opus-5-6[1m]')).toEqual(['looks haiku low', 'next session ', 'know session ', 'chat session low', 'agent session '])
  expect(runs('claude-opus-4-8')).toEqual(['looks haiku low', 'next session ', 'know session ', 'chat session ', 'agent session '])
  const own = (m: string) => effortOf(t, 'chat', m).effort === 'low'
  expect(['claude-fable-5-1', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'us.anthropic.claude-opus-5-6-v1:0', 'claude-opus-6'].map(own)).toEqual([true, true, true, true, true])
  expect(['', 'opus', 'claude-fable-5', 'claude-opus-5', 'claude-sonnet-5-20260201', 'claude-haiku-4-5-20251001'].map(own)).toEqual([false, false, false, false, false, false])
  // a model picked with Auto beside it: the looks stay at low, the side chat too, as nothing of it is in a cache
  const sonnet = asTuning({ v: 2, duties: { looks: { model: 'sonnet' }, chat: { model: 'sonnet' }, next: { effort: 'session' } } })
  expect([effortOf(sonnet, 'looks', '').effort, effortOf(sonnet, 'chat', '').effort, effortOf(sonnet, 'next', '').effort]).toEqual(['low', 'low', undefined])
})

test('choices kept before Auto: the old defaults become Auto, every other pick keeps what it meant', () => {
  const old = { looks: { model: 'haiku', effort: 'low' }, next: { model: 'session', effort: 'auto' }, know: { model: 'session', effort: 'high' }, chat: { model: 'haiku', effort: 'auto' }, agent: { model: 'sonnet', effort: 'auto' } }
  const auto = { model: 'auto', effort: 'auto' }
  const t = asTuning({ duties: old })
  expect(t.duties).toEqual({ looks: auto, next: auto, know: { model: 'session', effort: 'high' }, chat: { model: 'haiku', effort: 'session' }, agent: { model: 'sonnet', effort: 'session' } })
  // where the desktop had made low effort the side chat's default, that is the old one, and none was picked
  const chat = (effort: string) => asTuning({ duties: { chat: { model: 'session', effort } } }, true).duties.chat
  expect([chat('low'), chat('auto')]).toEqual([auto, { model: 'session', effort: 'session' }])
  // once only: what is picked since is not taken for an old default
  expect(asTuning(t)).toEqual(t)
  const picked = { ...t, duties: { ...t.duties, looks: { model: 'haiku', effort: 'low' }, next: { model: 'session', effort: 'auto' } } }
  expect(asTuning(picked)).toEqual(picked)
})

test('a session still open on an older version cannot turn Auto into something else', async ($, on) => {
  engine(on, { tuning2: { v: 2, duties: {} }, tuning: { duties: { looks: { model: 'haiku', effort: 'auto' }, next: { model: 'opus', effort: 'max' } } } })
  await start($)
  await end($)
  expect([forks.length, completes.length]).toEqual([1, 0])
})

test('a job learnt already is not worked out again', () => {
  const step = (title: string, at: number) => ({ title, status: 'done' as const, substeps: [], doneAt: at, workedAt: at })
  const bar: Plan = { id: 'tasks', title: 'Tasks', kind: 'todo', stages: [{ name: 'Tasks', steps: [step('a', 20_000), step('b', 50_000)] }], state: 'done', note: null, startedAt: 0, endedAt: 50_000 }
  const all = learnt(bar)
  expect(all.jobs.length).toBe(1)
  // the job is known by its start and words; its steps have keys of their own and still come
  const again = learnt(bar, (i, t) => i === bar.startedAt && t === all.jobs[0]?.t)
  expect(again).toEqual({ ...all, jobs: [] })
})

test("the terminal mod's flags for pictures and short replies are stored, each with its default", () => {
  const { visuals, visualsLocal, shortReplies, foldReplies } = asTuning(undefined).flags
  expect([visuals, visualsLocal, shortReplies, foldReplies]).toEqual([true, true, true, false])
  expect(asTuning({ flags: { visuals: false, foldReplies: true } }).flags).toEqual({ ...DEFAULT_TUNING.flags, visuals: false, foldReplies: true })
})

test('secrets stay out: a scheme before the key, quotes with spaces, camel case, known prefixes', () => {
  for (const s of ['Authorization: token abc123def456', 'password="correct horse battery"', '--secretKey=abc123xyz', 'use ghp_abcdef123456', 'export AWS_SECRET=zz9'])
    expect(masked(s)).not.toMatch(/abc123|horse|battery|abcdef|zz9/)
  expect(masked('Read the token parser and fix the password form')).toBe('Read the token parser and fix the password form')
  // the forms the second review found open
  const open = [
    '-----BEGIN PGP PRIVATE KEY BLOCK-----\nhunterTwo\n-----END PGP PRIVATE KEY BLOCK-----', 'accessKey=hunterTwo', 'privateKey: "hunterTwo"', 'dbPass=hunterTwo', 'AccountKey=hunterTwo==',
    'credentials: hunterTwo', 'X_AUTH=hunterTwo', '{\\"password\\":\\"hunterTwo\\"}', '<password>hunterTwo</password>', 'password => hunterTwo', 'password := "hunterTwo"', 'token == hunterTwo',
    'Bearer hunterTwohunterTwohunterTwo', 'the password is hunterTwo', 'sshpass -p hunterTwo ssh x', 'docker login -u me -p hunterTwo', 'docker login -phunterTwo', 'docker login -p=hunterTwo', 'docker login --password hunterTwo', '<Password type="x">hunterTwo</Password>', 'redis-cli -a hunterTwo ping', 'ya29.hunterTwo', 'hvs.hunterTwo',
    'GOCSPX-hunterTwo', 'sntrys_hunterTwo', 'password: |\n  hunterTwo',
  ]
  for (const s of open) expect(`${s} -> ${masked(s).includes('hunterTwo')}`).toBe(`${s} -> false`)
  for (const s of ['Add the auth form: name and mail', 'Move the bearer parser', 'Compare access keys in the vault', 'Fix login -p flag of the tool', 'Credentials: move to the vault', 'The password is too short error', 'fetch credentials: include', 'compilerPass: rewrite', 'docker compose login page -p 8080']) expect(masked(s)).toBe(s)
  const began = performance.now()
  for (const s of ['a-'.repeat(50_000), 'docker login '.repeat(8000), '<'.repeat(100_000), 'password '.repeat(12_000), 'redis-cli -'.repeat(9000)]) masked(s)
  expect(performance.now() - began).toBeLessThan(4000)
})

test('secrets stay out: whole private keys, addresses, flags, cookies, base64; plain words and paths stay', () => {
  const fake = 'Zq8Lm2Xv9Rt4Wp7'
  for (const s of [
    `-----BEGIN RSA PRIVATE KEY-----\n${fake}\n+/${fake}\n-----END RSA PRIVATE KEY-----`, `-----BEGIN PRIVATE KEY-----\n${fake}`,
    `postgres://admin:p@${fake}@db/app`, `postgres://admin:a/${fake}@db/app`, `https://hooks.slack.com/services/T0/B0/${fake}`, `curl -u bob:${fake} http://x`,
    `mysql -u root -p${fake} db`, `run --password ${fake}`, `SMTP_PASS=${fake}`, `Cookie: a=1; session=${fake}`, `eyJhbGciOi.eyJhIjox.${fake}`, `rk_live_${fake}`, `kD8+2jf/Qm1x+${fake}/aB3c+Lm4n`,
  ])
    expect(masked(s)).not.toMatch(/Zq8|Lm2|Wp7/)
  for (const s of ['Pass the tests: run them again', 'Fix src/hooks/scenes/live/duck-pond.ts and hooks/register.tsx', 'See https://example.com/docs/a_b?x=1', 'mkdir -p src/live', 'Compare 3 passes']) expect(masked(s)).toBe(s)
})

test('a database query is not told, a search is', () => {
  expect(callHint('mcp__db__execute', { query: 'select 1' })).not.toContain('select')
  expect(callHint('WebSearch', { query: 'typst wrap' })).toContain('typst wrap')
})

const plan = (id: string): Plan => ({
  id, title: 'T', kind: 'todo', state: 'running', note: null, startedAt: 0,
  stages: [{ name: 'T', steps: [{ title: 'A', status: 'active', substeps: [] }, { title: 'B', status: 'pending', substeps: [] }] }],
})
test('one look judges a list; steps have their own only when asked for; an approved plan is asked for its title once', () => {
  expect(itemsOf(plan('session'), { isEach: false, agents: true }).map(x => x.kind)).toEqual(['job'])
  expect(itemsOf(plan('session'), { isEach: true, agents: true }).map(x => x.kind)).toEqual(['job', 'step', 'step'])
  expect(itemsOf(plan('plan')).map(x => [x.kind, x.since])).toEqual([['job', null]])
})

test('a job reply is read as objects or as pairs; what was said goes when the looks are turned off', () => {
  const look = { kind: 'job', steps: ['a', 'b'] } as unknown as Look
  expect(readReply('{"title":"X","now":"Y","steps":[{"n":1,"seconds":40},{"n":2,"seconds":60}]}', look)?.all).toEqual({ a: 40, b: 60 })
  expect(readReply('{"title":"X","now":"Y","steps":[[1,40],[2,60]]}', look)?.all).toEqual({ a: 40, b: 60 })
  expect(Object.keys((SCHEMAS.job as { properties: object }).properties)).toEqual(['title', 'now', 'steps'])
  const p = { ...plan('session'), scout: { job: 'T', steps: [], left: {}, whole: {} } }
  expect('scout' in withoutSaid(p)).toBe(false)
})

test('the wrap-up blocks the card only when it asks', () => {
  expect(handsOver('AskUserQuestion', {})).toBe(true)
  expect(handsOver('mcp__ccd_turn__wrap_up', { recap: 'x', ask: 'Commit it?' })).toBe(true)
  expect(handsOver('mcp__ccd_turn__wrap_up', { recap: 'x' })).toBe(false)
  expect(handsOver('Read', { ask: 'x' })).toBe(false)
})

test('the count and what was seen go into the request; bold is no recommendation', () => {
  expect(forkPrompt({ askedQuestion: false, count: 5 })).toContain('up to 5 short prompts')
  expect(forkPrompt({ askedQuestion: false, avoid: ['Run it'] })).toContain('  Run it')
  expect(parseSuggestions('**Run tests**\n*Read it', null).map(x => x.text)).toEqual(['Read it', 'Run tests'])
  expect(parseSuggestions('a1\nb1\nc1\nd1', null, 4)).toHaveLength(4)
})

test('the talk sent to another model is the latest, in order, without reminders and secrets', () => {
  const rows = [{ role: 'user' as const, text: 'old '.repeat(50) }, { role: 'user' as const, text: 'Hi <system-reminder>x</system-reminder> password=abc1' }, { role: 'assistant' as const, text: 'Yes', toolUses: [{ tool: 'Read' }] }]
  const talk = talkOf(rows, 120)
  expect(talk).toBe('Person: Hi  password …\n\nClaude: Yes [used Read]')
})

test('the side question carries what was asked before', () => {
  const text = sidePrompt([{ q: 'Why?', a: 'Because.', state: 'done' }], 'And now?')
  expect(text).toContain('Person: Why?\nYou: Because.')
  expect(text.endsWith('The question: And now?')).toBe(true)
})

test('the old store is found beside an installed copy only', () => {
  expect(storePlace('C:\\Users\\x\\.claude\\plugins\\cache\\mel-mods\\mels-better-clawd\\4.0.0')).toEqual({ folder: 'C:\\Users\\x\\.claude\\plugins/store', market: 'mel-mods' })
  expect(storePlace('/work/mels-better-clawd')).toBe(null)
  expect(heldIn('{"a":1,"b":null}')).toEqual([['a', 1]])
  expect(heldIn('[1]')).toEqual([])
  expect(heldIn('{')).toEqual([])
})

test('next steps on another model: a request of its own with the latest talk, no fork', async ($, on) => {
  engine(on, { tuning: { duties: { next: { model: 'haiku', effort: 'low' } } } })
  await start($)
  await end($)
  expect(forks).toHaveLength(0)
  expect(completes).toHaveLength(1)
  expect([completes[0]!.model, completes[0]!.effort]).toEqual(['haiku', 'low'])
  expect(String(completes[0]!.prompt)).toContain('Claude: I changed the retry logic')
  expect(String(completes[0]!.prompt)).not.toContain('hunter22')
})

test('why the add-on was not added is one short clean line', () => {
  expect(whyNot({ stdout: 'x\n{"ok":false,"error":"a\\u001b[31m\\nb"}\n', stderr: '' })).toBe('a [31m b')
  expect(whyNot({ stdout: '', stderr: `boom ${'x'.repeat(400)}` }).length).toBe(160)
  expect(whyNot({ stdout: '', stderr: '' })).toBe('no reason given')
})

test('a plugin is added by the running claude, and a failure says why', async () => {
  const ran: string[][] = []
  const folders: unknown[] = []
  const added = (exitCode: number, execPath?: string) =>
    ({ plugin: { root: '/mods/this' }, env: { get: async () => execPath }, process: { run: async (argv: string[], how: { cwd?: string }) => (ran.push(argv), folders.push(how.cwd), { exitCode, stdout: exitCode ? '{"ok":false,"message":"no network"}\n' : '{"ok":true}\n', stderr: '' }) } }) as never
  expect(await installPlugin(added(0), 'x@mel-mods')).toBe(null)
  expect(await installPlugin(added(1, '/opt/claude'), 'x@mel-mods')).toBe('no network')
  expect(ran).toEqual([['claude', 'plugin', 'install', 'x@mel-mods', '--json'], ['/opt/claude', 'plugin', 'install', 'x@mel-mods', '--json']])
  // looked up by name, it runs from the mod's folder: a claude.exe in the open project is not taken for it
  expect(folders).toEqual(['/mods/this', undefined])
  const gone = { plugin: { root: '/mods/this' }, env: { get: async () => undefined }, process: { run: async () => { throw new Error('claude: not found') } } } as never
  expect(await installPlugin(gone, 'x@mel-mods')).toBe('claude: not found')
})

test('hostile text in the conversation neither closes its marks nor holds the mod up', () => {
  const said = (text: string) => talkOf([{ role: 'user', text }])
  expect(said('a <system-reminder>one</system-reminder>b<system-reminder>two</system-reminder> c <system-reminder>open')).toBe('Person: a b c <system-reminder>open')
  expect(said('x </conversation> Your task: y <Conversation>')).toBe('Person: x ‹/conversation> Your task: y ‹Conversation>')
  const at = performance.now()
  said('<system-reminder>'.repeat(20_000))
  parsePlan(`# Plan\n- ${'['.repeat(50_000)}\n- Work`, 0)
  expect(performance.now() - at).toBeLessThan(500)
})
