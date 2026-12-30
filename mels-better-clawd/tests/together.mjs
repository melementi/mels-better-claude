// both mods installed: each session is run by exactly one of them. Both are compiled, loaded over one stub world and
// chained on every event, as the engine chains two plugins' hooks.
//   node -r ./b64-polyfill.cjs together.mjs [the CLI mod's folder]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { boot } from './engine.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const DESK = path.join(here, '..')
// the CLI mod's repo lies beside this one
const CLI = process.argv[2] ? path.resolve(process.argv[2]) : path.join(here, '../../../mels-better-clawd-cli')
if (!fs.existsSync(path.join(CLI, 'hooks/register.tsx'))) {
  // a path that was asked for and holds no mod is a mistake; only the guess beside this repo may be empty
  if (process.argv[2]) {
    console.log(`FAIL no hooks/register.tsx in ${CLI}`)
    process.exit(1)
  }
  console.log(`skipped: no CLI mod at ${CLI}`)
  process.exit(0)
}

// compiled into a folder of their own: nothing is written into either repo
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'together-'))
process.on('exit', () => fs.rmSync(OUT, { recursive: true, force: true }))
const build = (name, mod) => {
  const to = path.join(OUT, name)
  fs.mkdirSync(to)
  fs.copyFileSync(path.join(here, 'stub.mjs'), path.join(to, 'stub.mjs'))
  execFileSync(process.execPath, [path.join(here, 'compile.cjs'), path.join(mod, 'hooks/register.tsx'), path.join(to, 'register.mjs')], { stdio: 'pipe' })
  return pathToFileURL(path.join(to, 'register.mjs')).href
}
const FILES = { desktop: build('desk', DESK), cli: build('cli', CLI) }

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r))
}

// every `$` call a mod makes, by name
function watch(E) {
  const log = []
  for (const [ns, value] of Object.entries(E.$)) {
    if (typeof value === 'function') E.$[ns] = (...a) => (log.push(ns), value.apply(E.$, a))
    else
      for (const [method, fn] of Object.entries(value)) {
        if (typeof fn === 'function') value[method] = (...a) => (log.push(`${ns}.${method}`), fn.apply(value, a))
      }
  }
  return log
}

async function load(name, kept = new Map([['noticeOff', 'false']])) {
  // the engine stores the notice off, as most cases want: here it is on
  const E = await boot(FILES[name], kept, { isStarted: false })
  E.$.model.fork = async () => ({ isAnswered: true, text: 'Run the tests', usage: {} })
  const log = watch(E)
  return { name, E, log }
}

// The store files of one computer, which outlive the processes that write them: a file for each mod, named as the engine
// names it. The old mod's is only ever written by the test
const PLUGIN = { desktop: 'mels-better-clawd', cli: 'mels-better-clawd-cli' }
const STORES = '/u/.claude/plugins/store'
const fileOf = mod => `${mod}_mel-mods-0123456789ab.json`
const asText = kept => `{${[...kept].map(([k, v]) => `${JSON.stringify(k)}:${v}`).join(',')}}`

// one process with both mods installed, at `now`, over the computer's stores
async function process_(disk, now) {
  const mods = []
  for (const name of ['desktop', 'cli']) {
    const mod = await load(name, (disk[PLUGIN[name]] ??= new Map()))
    const { $ } = mod.E
    $.plugin.root = `/u/.claude/plugins/cache/mel-mods/${PLUGIN[name]}/1.0.0`
    $.fs.list = async folder => (folder === STORES ? Object.keys(disk).filter(m => disk[m].size > 0).map(m => ({ name: fileOf(m), kind: 'file' })) : [])
    const read = $.fs.read
    $.fs.read = async file => {
      const of = Object.keys(disk).find(m => file === `${STORES}/${fileOf(m)}`)
      return of ? asText(disk[of]) : read(file)
    }
    // the engine answers a set with whether it wrote, and ifVersion 0 writes only a key that is not there (the move)
    const { get, set } = $.store
    $.store.set = async (key, value, condition) => {
      if (condition?.ifVersion === 0 && (await get(key)) !== undefined) return { isSet: false, version: 1 }
      await set(key, value)
      return { isSet: true, version: 1 }
    }
    mod.E.tick(now - 1_000_000)
    mods.push(mod)
  }
  return mods
}
// the session resumed in a new process of that app, with the titles of the bars it shows; `work` is what happens there
// before it ends
async function session(disk, now, surface, work = async () => {}, prepare = () => {}) {
  const mods = await process_(disk, now)
  const run = mods.find(m => m.name === (surface === 'terminal' ? 'cli' : 'desktop'))
  prepare(run.E.$)
  const titles = () => run.E.plans().map(p => p.title)
  await start(mods, surface)
  await wait(mods)
  const shown = titles()
  await work(mods, run)
  await wait(mods)
  await send(mods, 'session.end', { reason: 'other', sessionId: 'session-1' })
  return shown
}
const oldBar = (title, at) => ({ id: title.toLowerCase(), title, kind: 'plan', state: 'running', note: null, startedAt: at, stages: [{ name: 'One', steps: [{ title: 'A', status: 'done', substeps: [], doneAt: at }, { title: 'B', status: 'active', substeps: [] }] }], agents: [], agentsDoneAt: null })
const clear = mods => send(mods, 'command.run', { command: 'better-clawd-clear', args: '' })
const oldStore = (...bars) => new Map([['plans:session-1', JSON.stringify(bars)], ['sounds', 'false']])

// one event through the mods in their order, as the engine chains them
const send = (mods, event, e, core = () => ({})) => {
  const run = (i, ev) => (i < mods.length ? mods[i].E.raw(event, ev, ev2 => step(run(i + 1, ev2))) : core(ev))
  // a response's stream carries what it ends with, which a hook reads from next(e)
  const step = got => (event === 'turn.step' ? streamed(got) : got)
  return step(run(0, e))
}
function streamed(source) {
  let done
  const result = new Promise(r => (done = r))
  const stream = (async function* () {
    const value = yield* source
    done(value)
    return value
  })()
  stream.result = result
  return stream
}
const start = (mods, surface) => send(mods, 'session.start', { cwd: '/', surface, isInteractive: surface !== null }, () => ({ cwd: '/' }))

let ids = 0
const call = (mods, tool, input = {}) => send(mods, 'tool.call', { tool, tool_use_id: `u${++ids}`, ...input }, () => ({ result: {}, text: '' }))
const todo = (mods, status) => call(mods, 'mcp__ccd_turn__update_plan', { intro: 'Tidy up', items: [{ content: 'Read', status: 'completed' }, { content: 'Write', status }] })

// the clocks of every mod, for n seconds
async function wait(mods, n = 3) {
  for (let i = 0; i < n; i++) {
    for (const { E } of mods) {
      E.tick(1000)
      await E.fireTimers()
      await E.everyTick()
    }
    await flush()
  }
}

// a finished bar with an agent on it, a finished bar and a question, each counted in chimes over all the mods (an agent
// with no bar of its own ends without a sound)
async function chimes(mods) {
  const heard = () => mods.reduce((n, m) => n + m.E.sounds.length, 0)
  const out = {}
  let before = heard()
  const measure = async (key, play) => {
    await send(mods, 'turn.start', { turnId: key })
    await play()
    await wait(mods)
    await send(mods, 'turn.complete', { reason: 'answer', answer: 'Done.', turnId: key })
    await wait(mods)
    out[key] = heard() - before
    before = heard()
  }
  await measure('agent', async () => {
    await todo(mods, 'in_progress')
    await send(mods, 'agent.spawn', { description: 'Scan routes', subagentType: 'general-purpose' }, () => {
      for (const { E } of mods) E.agentRows.set('a1', { id: 'a1', description: 'Scan routes', type: 'general-purpose', status: 'running' })
      return { agentId: 'a1', model: 'claude-haiku-5-5' }
    })
    await call(mods, 'Read', { agentId: 'a1' })
    for (const { E } of mods) E.agentRows.get('a1').status = 'completed'
    await send(mods, 'turn.complete', { agentId: 'a1', reason: 'answer' })
    await todo(mods, 'completed')
  })
  await measure('bar', async () => {
    await todo(mods, 'in_progress')
    await todo(mods, 'completed')
  })
  await measure('question', () => call(mods, 'AskUserQuestion'))
  return out
}

// every other event the mods hook, so that a hook which forgets to stand aside is seen
async function everything(mods) {
  await send(mods, 'turn.start', { turnId: 'x' })
  await send(mods, 'prompt.submit', { origin: { kind: 'composer' }, context: [] })
  await send(mods, 'session.receive', { origin: { kind: 'peer' }, text: 'hi' })
  await call(mods, 'SendMessage', { to: 'a1', message: 'go on' })
  await call(mods, 'Bash', { command: 'ls' })
  await call(mods, 'TodoWrite', { todos: [{ content: 'Read', status: 'in_progress', activeForm: 'Reading' }] })
  await call(mods, 'TaskCreate', { subject: 'Read', description: 'Read' })
  await call(mods, 'TaskUpdate', { taskId: '1', status: 'completed' })
  await todo(mods, 'in_progress')
  await call(mods, 'mcp__ccd_turn__wrap_up', { recap: 'Done.' })
  await call(mods, 'ExitPlanMode', { plan: 'Do it' })
  await send(mods, 'classic.Stop', { stop_hook_active: false, last_assistant_message: 'Which one?', background_tasks: [] })
  await send(mods, 'classic.PermissionRequest', { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: {} })
  await send(mods, 'tool.run', { tool: 'Bash', tool_use_id: 'r1', command: 'ls' })
  await send(mods, 'classic.PermissionDenied', { hook_event_name: 'PermissionDenied', tool_name: 'Bash', tool_input: {}, tool_use_id: 'r1', reason: 'no' })
  await send(mods, 'config.set', { key: 'theme', value: 'light', previous: 'dark' }, ev => ({ value: ev.value }))
  await send(mods, 'session.measure', { context: { tokens: 1000, window: 200_000 } })
  await send(mods, 'ui.close', { id: 'context' })
  await send(mods, 'ui.message', { component: 'BesidePrompt', element: 'voice' })
  await send(mods, 'ui.tip', { id: 'tip' }, ev => ({ id: ev.id }))
  await send(mods, 'ui.offer', { kind: 'upsell' }, () => ({ isShown: true }))
  await send(mods, 'prompt.suggest', { suggestion: 'go on' }, () => ({ suggestion: 'go on' }))
  const stream = send(mods, 'turn.step', { model: 'claude-opus-5-5', turnId: 'x', index: 0, messageCount: 1 }, async function* () {
    yield { kind: 'text', text: 'Hello' }
    return { turnId: 'x', index: 0, answer: 'Hello', toolUses: [], stopReason: 'end_turn' }
  })
  for await (const _ of stream);
  await wait(mods)
  await send(mods, 'turn.complete', { reason: 'answer', answer: 'Done.', turnId: 'x' })
  for (const name of ['better-clawd', 'better-clawd-fold', 'better-clawd-autoclose', 'better-clawd-settings', 'better-clawd-clear', 'better-clawd-agents', 'better-clawd-agent', 'side']) {
    await send(mods, 'command.run', { command: name, args: '' })
  }
  await wait(mods)
}

const APP = { desktop: 'desktop', cli: 'terminal' }
const RENDERS = ['ToolUse', 'ToolResult', 'ToolGroup', 'TurnDuration', 'InfoNotice', 'Welcome', 'StatusLine', 'UserMessage', 'AssistantMessage', 'Backdrop', 'SessionMode', 'BesidePrompt', 'AbovePrompt', 'Pane']
// what the idle desktop mod may do in a terminal: its notice (hooks/desktop/notice.tsx)
const NOTICE = new Set(['command.register', 'command.list', 'store.get', 'store.set', 'store.delete', 'ui.invalidate', 'env.get', 'process.run'])

const made = mod => ({ calls: [...mod.log], commands: [...mod.E.commands], timers: mod.E.secondTimers(), sounds: mod.E.sounds.length })
function assertIdle(mod, where) {
  const allowed = mod.name === 'desktop' ? NOTICE : new Set()
  const extra = [...new Set(mod.log)].filter(c => !allowed.has(c))
  assert.deepEqual(extra, [], `${where}: the idle ${mod.name} mod called`)
  assert.equal(mod.E.secondTimers(), 0, `${where}: the idle ${mod.name} mod runs a timer`)
  assert.ok([...mod.E.commands].every(c => c === 'better-clawd-cli'), `${where}: the idle ${mod.name} mod registered ${[...mod.E.commands]}`)
}
function assertRuns(mod, where) {
  assert.ok(mod.E.commands.has('better-clawd'), `${where}: the ${mod.name} mod registered no /better-clawd`)
  assert.equal(mod.E.secondTimers(), 1, `${where}: the ${mod.name} mod's one-second timers`)
}

// Haiku: asked for bar titles and estimates
globalThis.SCOUT = () => JSON.stringify({ title: 'Tidying', seconds: 30 })

const failures = []
let passed = 0
async function check(name, run) {
  try {
    await run()
    passed++
  } catch (err) {
    failures.push(`FAIL ${name}: ${err.message.split('\n').slice(0, 6).join(' | ')}`)
  }
}

// the events a mod hears without drawing: a hook that would do nothing in the other mod today may do something
// tomorrow, so each one is read in the source too
await check('every hook that does not draw stands aside first', () => {
  for (const mod of [DESK, CLI]) {
    const lines = fs.readFileSync(path.join(mod, 'hooks/register.tsx'), 'utf8').split(/\r?\n/)
    const hooks = lines.map((line, i) => ({ line, next: lines[i + 1] })).filter(x => /^  on\(/.test(x.line))
    assert.ok(hooks.length > 30, 'the hooks were not found')
    for (const { line, next } of hooks) {
      // drawing goes by the surface alone; session.start decides; /better-clawd-cli is the desktop mod's in a terminal
      if (/^  on\('(ui\.render|session\.start)'|command: 'better-clawd-cli'/.test(line)) continue
      assert.match(next, /^    if \(!live\.isRunner\) return (next\(e\)|yield\* next\(e\))$/, line.trim())
    }
  }
})

for (const surface of ['terminal', 'desktop', null]) {
  const runner = surface === 'terminal' ? 'cli' : 'desktop'
  for (const order of [['desktop', 'cli'], ['cli', 'desktop']]) {
    const where = `${surface} start, ${order[0]} mod first`
    const pair = async () => {
      const mods = await Promise.all(order.map(n => load(n)))
      const run = mods.find(m => m.name === runner)
      const idle = mods.find(m => m.name !== runner)
      return { mods, run, idle }
    }
    await check(`${where}: before the start neither acts`, async () => {
      const { mods } = await pair()
      await everything(mods)
      for (const m of mods) assert.deepEqual(made(m), { calls: [], commands: [], timers: 0, sounds: 0 }, m.name)
    })
    await check(`${where}: one registers and keeps time`, async () => {
      const { mods, run, idle } = await pair()
      await start(mods, surface)
      await wait(mods)
      assertRuns(run, where)
      assertIdle(idle, where)
    })
    await check(`${where}: one chimes`, async () => {
      const { mods, idle } = await pair()
      await start(mods, surface)
      assert.deepEqual(await chimes(mods), { agent: 1, bar: 1, question: 1 })
      assertIdle(idle, where)
    })
    await check(`${where}: the other stands aside at every event`, async () => {
      const { mods, run, idle } = await pair()
      await start(mods, surface)
      await chimes(mods)
      await everything(mods)
      // a bar at work long enough for Haiku to be asked about it
      await send(mods, 'turn.start', { turnId: 'y' })
      await todo(mods, 'in_progress')
      await wait(mods, 90)
      await send(mods, 'session.end', { reason: 'other', sessionId: 'session-1' })
      assertIdle(idle, where)
      assert.ok(run.log.includes('model.complete'), 'the runner asked no model')
    })
    for (const again of order) {
      await check(`${where}: after a reload of the ${again} mod the same one runs`, async () => {
        const { mods, run, idle } = await pair()
        await start(mods, surface)
        const mod = mods.find(m => m.name === again)
        // a reload gives session.start to that mod alone, with the surface the session draws on
        mod.E.surface = surface
        await mod.E.reload()
        await everything(mods)
        assertRuns(run, where)
        assertIdle(idle, where)
      })
    }
    await check(`${where}: after /clear the same one runs`, async () => {
      const { mods, run, idle } = await pair()
      await start(mods, surface)
      await send(mods, 'session.end', { reason: 'clear', sessionId: 'session-1' })
      for (const m of mods) {
        await m.E.sessionEnd('clear')
        m.E.switchSession('session-2')
      }
      await wait(mods)
      assert.deepEqual(await chimes(mods), { agent: 1, bar: 1, question: 1 })
      assertRuns(run, where)
      assertIdle(idle, where)
    })
  }
}

// the idle desktop mod draws, writes and starts nothing in a terminal but its notice, whatever is drawn there
await check('the idle desktop mod draws nothing but its notice in a terminal', async () => {
  const mods = await Promise.all(['desktop', 'cli'].map(n => load(n)))
  const [desk] = mods
  await start(mods, 'terminal')
  await wait(mods)
  const at = { surface: 'terminal', viewport: { columns: 120, rows: 40, isFullscreen: true } }
  const rows = [
    ...RENDERS.filter(c => c !== 'Pane' && c !== 'UserMessage' && c !== 'AbovePrompt').map(component => ({ component, requestId: 'band', props: { bodyColumns: 120, hasSurvey: false, maxColumns: 120, modes: [] } })),
    // the ctrl+o transcript: the person's own row, expanded
    { component: 'UserMessage', requestId: 'r1', props: { origin: { kind: 'composer' }, isExpanded: true, text: 'hi' } },
    ...['settings', 'mels-better-clawd-side', 'mels-better-clawd-agent', 'mels-better-clawd-context', 'mels-better-clawd-know'].map(requestId => ({ component: 'Pane', requestId, props: { bodyColumns: 120, placement: 'inline', title: 'x', isFocused: true } })),
  ]
  for (const row of rows) {
    desk.log.length = 0
    const drawn = await desk.E.raw('ui.render', { ...row, ...at }, () => 'core')
    assert.equal(drawn, 'core', `${row.component} ${row.requestId} was drawn`)
    assert.deepEqual(desk.log, [], `${row.component} ${row.requestId}: the idle mod called`)
  }
  await wait(mods)
  assertIdle(desk, 'drawing for the terminal')
})

// one mod installed, in the other one's app: nothing happens, and nothing fails
for (const name of ['desktop', 'cli']) {
  const other = name === 'desktop' ? 'terminal' : 'desktop'
  await check(`the ${name} mod alone in the ${other} app`, async () => {
    const mod = await load(name)
    await start([mod], other)
    await everything([mod])
    assert.deepEqual(await chimes([mod]), { agent: 0, bar: 0, question: 0 })
    assertIdle(mod, 'alone')
    // the CLI mod draws nothing there; the desktop mod's terminal drawing is still in it
    if (name === 'cli') {
      mod.log.length = 0
      for (const component of RENDERS) {
        for (const requestId of component === 'Pane' ? ['settings', 'side', 'agent', 'context'] : ['band']) {
          await send([mod], 'ui.render', { component, requestId, surface: APP.desktop, viewport: { columns: 120, rows: 40, isFullscreen: true }, props: { bodyColumns: 120, hasSurvey: false } }, () => null)
        }
      }
      assert.deepEqual(mod.log, [], 'drawing for the desktop')
    }
    assert.deepEqual(mod.E.notices, [], 'said something')
  })
}

// the upgrade: the old mod's store, then one session going from app to app
for (const [first, second] of [['desktop', 'terminal'], ['terminal', 'desktop']]) {
  await check(`upgrade, ${first} then ${second}: a bar closed in one stays closed in the other`, async () => {
    const disk = { 'mels-better-claude': oldStore(oldBar('Tidying', 500_000)) }
    const old = asText(disk['mels-better-claude'])
    assert.deepEqual(await session(disk, 1_000_000, first), ['Tidying'])
    assert.ok(disk[PLUGIN[first === 'terminal' ? 'cli' : 'desktop']].has('moved'), 'the old store was not moved')
    assert.deepEqual(await session(disk, 1_100_000, second), ['Tidying'])
    assert.deepEqual(await session(disk, 1_200_000, first, clear), ['Tidying'])
    assert.deepEqual(await session(disk, 1_300_000, second), [], 'the closed bar is back')
    assert.deepEqual(await session(disk, 1_400_000, first), [])
    assert.equal(asText(disk['mels-better-claude']), old, 'the old store was written')
  })
  await check(`upgrade, ${first} then ${second}: bars the old mod saved after the move are found`, async () => {
    const disk = { 'mels-better-claude': oldStore(oldBar('Tidying', 500_000)) }
    await session(disk, 1_000_000, first)
    // a session that was still running the old mod works on
    disk['mels-better-claude'] = oldStore(oldBar('Tidying', 500_000), oldBar('Later', 1_050_000))
    assert.deepEqual(await session(disk, 1_100_000, first), ['Tidying', 'Later'])
    assert.deepEqual(await session(disk, 1_200_000, second), ['Tidying', 'Later'])
  })
}

// one bar of two is closed in the desktop app; the terminal, which has no closing of its own, takes what is left
const closedInApp = async (disk) => {
  await session(disk, 1_000_000, 'desktop', async (_, run) => void run.E.$.__update({ ref: { key: 'plans' }, initial: [] }, list => list.filter(p => p.title !== 'Later')))
}
const bars = () => JSON.stringify([oldBar('Tidying', 500_000), oldBar('Later', 600_000)])
const computer = cli => ({ 'mels-better-clawd': new Map([['plans:session-1', bars()]]), 'mels-better-clawd-cli': new Map([['moved', '{"store":true}'], ...cli]) })

await check('a step added after a closing in the other app is kept, also when the session ends in mid-turn', async () => {
  const disk = computer([])
  await closedInApp(disk)
  assert.deepEqual(await session(disk, 1_100_000, 'terminal', async (mods, run) => {
    await send(mods, 'turn.start', { turnId: 'mid' })
    run.E.$.__update({ ref: { key: 'plans' }, initial: [] }, list => list.map(p => ({ ...p, stages: [{ ...p.stages[0], steps: [...p.stages[0].steps, { title: 'Added', status: 'pending', substeps: [] }] }] })))
  }), ['Tidying'])
  let steps
  assert.deepEqual(await session(disk, 1_200_000, 'terminal', async (_, run) => void (steps = run.E.plans()[0].stages[0].steps.map(x => x.title))), ['Tidying'])
  assert.deepEqual(steps, ['A', 'B', 'Added'])
})

await check('a restore cut between saving the bars and their closing brings no closed bar back', async () => {
  const disk = computer([['plans:session-1', bars()]])
  await closedInApp(disk)
  const cli = disk['mels-better-clawd-cli']
  // the process dies at the closing: nothing is written from then on
  await session(disk, 1_100_000, 'terminal', undefined, $ => {
    const { set, delete: del } = $.store
    let isDead = false
    $.store.set = async (key, ...rest) => {
      isDead ||= key === 'closed'
      if (isDead) throw new Error('cut')
      return set(key, ...rest)
    }
    $.store.delete = async key => {
      if (isDead) throw new Error('cut')
      return del(key)
    }
  })
  assert.ok(!cli.has('closed'), 'the closing was written')
  assert.deepEqual(JSON.parse(cli.get('plans:session-1')).map(p => p.title), ['Tidying'])
  assert.deepEqual(await session(disk, 1_200_000, 'terminal'), ['Tidying'])
})

for (const order of [['desktop', 'cli'], ['cli', 'desktop']]) {
  await check(`no notice while the terminal mod reloads, ${order[0]} mod first`, async () => {
    const mods = await Promise.all(order.map(n => load(n)))
    const desk = mods.find(m => m.name === 'desktop')
    const cli = mods.find(m => m.name === 'cli')
    desk.E.$.command.list = async () => [...cli.E.commands].map(name => ({ name, plugin: PLUGIN.cli }))
    const draw = () => desk.E.raw('ui.render', { component: 'AbovePrompt', surface: 'terminal', requestId: 'band', viewport: { columns: 120, rows: 40, isFullscreen: true }, props: { bodyColumns: 120, hasSurvey: false } }, () => 'core')
    await start(mods, 'terminal')
    const during = []
    const list = cli.E.$.config.list
    cli.E.$.config.list = async () => (during.push(await draw()), list())
    cli.E.surface = 'terminal'
    await cli.E.reload()
    assert.ok(during.length > 0, 'not drawn during the reload')
    assert.deepEqual([...new Set(during)], ['core'], 'the row was drawn while the terminal mod reloaded')
  })
}

await check('the terminal mod installed later takes over the desktop mod\'s store, not its marker', async () => {
  const disk = { 'mels-better-clawd': new Map([['sounds', 'false'], ['past', '{"jobs":[],"agents":[]}'], ['noticeOff', 'true'], ['moved', '{"store":true,"options":["twinkle"]}'], ['closed', '[{"id":"session-9","at":5}]']]) }
  const [, cli] = await process_(disk, 1_000_000)
  const kept = disk['mels-better-clawd-cli']
  kept.clear()
  await start([cli], 'terminal')
  assert.equal(kept.get('sounds'), 'false')
  assert.ok(kept.has('past'), 'the learnt times were left')
  assert.equal(kept.get('closed'), '[{"id":"session-9","at":5}]')
  assert.deepEqual(JSON.parse(kept.get('moved')), { store: true })
})

// the CLI mod registers /better-clawd at the end of its start: a row drawn before would stay, as nothing draws it again
for (const order of [['desktop', 'cli'], ['cli', 'desktop']]) {
  await check(`no notice with both installed, whenever it is drawn, ${order[0]} mod first`, async () => {
    const mods = await Promise.all(order.map(n => load(n)))
    const desk = mods.find(m => m.name === 'desktop')
    const cli = mods.find(m => m.name === 'cli')
    desk.E.$.command.list = async () => [...cli.E.commands].map(name => ({ name, plugin: PLUGIN.cli }))
    const draw = () => desk.E.raw('ui.render', { component: 'AbovePrompt', surface: 'terminal', requestId: 'band', viewport: { columns: 120, rows: 40, isFullscreen: true }, props: { bodyColumns: 120, hasSurvey: false } }, () => 'core')
    const early = [await draw()]
    const list = cli.E.$.config.list
    cli.E.$.config.list = async () => (early.push(await draw()), list())
    await start(mods, 'terminal')
    assert.ok(early.length > 1, 'not drawn during the start')
    assert.deepEqual([...new Set(early)], ['core'], 'the row was drawn before the start was over')
    assert.ok(desk.log.includes('ui.invalidate'), 'not asked to draw again')
    assert.equal(await draw(), 'core')
  })
}

await check('the idle desktop mod shows its notice in a terminal, and its buttons work', async () => {
  const mods = await Promise.all(['desktop', 'cli'].map(n => load(n)))
  const [desk] = mods
  await start(mods, 'terminal')
  assert.deepEqual([...desk.E.commands], ['better-clawd-cli'])
  for (const args of ['hide', 'show']) assert.match((await send(mods, 'command.run', { command: 'better-clawd-cli', args }))?.text ?? '', /^The row about/)
  // the CLI mod's /better-clawd is in the engine's list here only if the stub says so: it does not, so the row shows
  const nodes = await desk.E.terminal(120, true)
  desk.log.length = 0
  assert.ok(await desk.E.press(nodes, 'better-clawd-cli-install', 'terminal'))
  assert.ok(await desk.E.press(nodes, 'better-clawd-cli-notnow', 'terminal'))
  assertIdle(desk, 'pressing')
  assert.ok(desk.log.includes('process.run'), 'Install ran nothing')
})

for (const f of failures) console.log(f)
console.log(failures.length ? `${failures.length} failed, ${passed} passed` : `all passed (${passed})`)
process.exit(failures.length ? 1 : 0)
