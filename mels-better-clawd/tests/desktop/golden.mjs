// a record of everything the mod draws, to prove that moving code between files changes nothing:
//   node golden.mjs record   writes golden/hashes.json, one line per scene, and .golden/trees/
// The desktop mod draws the desktop app and mobile. A line holds what is drawn and what is said
// outside the drawing: toasts and logs, the panes opened and the commands' replies.
//   node golden.mjs check    fails on any difference and prints the first one
// A scene is named `<what> <surface> <columns> <light|dark> <plain|fancy>`; `plain` is Performance mode. Every scene boots
// a module of its own on the stub engine, whose clock is fixed, so two runs give the same hashes.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import * as esbuild from 'esbuild'
import { boot, S, st } from '../engine.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const HASHES = path.join(here, 'golden/hashes.json')
const OUT = path.join(here, '.golden')
const TREES = path.join(OUT, 'trees')
// worker threads share the process id, and so the bundle
const BUNDLE = `register-${process.pid}.mjs`
const NAME = JSON.parse(fs.readFileSync(path.join(here, '../../.claude-plugin/plugin.json'), 'utf8')).name

const [mode] = process.argv.slice(2)
if (isMainThread && !['record', 'check'].includes(mode)) {
  console.log('usage: node golden.mjs record|check')
  process.exit(2)
}

// a fixed clock
performance.now = () => 0

const KNOBS = ['THEME', 'MAC', 'SCOUT', 'BELOW', 'LANGUAGE', 'OPTIONS', 'COMMAND_RUN', 'CONFIG_DENY', 'PANE_WAIT']
// an element is written as JSX or made by calling it (a hidden row's Box): Box is both here
const box = Object.assign(props => ({ type: 'Box', props: props ?? {}, children: [] }), { tag: 'Box' })
const element = globalThis.h
globalThis.h = (type, props, ...children) => element(type?.tag ?? type, props, ...children)
const settle = () => new Promise(r => setImmediate(r))
const flush = async () => {
  for (let i = 0; i < 5; i++) await settle()
}

// ---------- the scenes' plays ----------

// what Haiku answers about the job, the steps and the agents (as in look.mjs)
const SAID = {
  job: { title: 'Progress bars rework', now: 'Drawing the lanes and testing both screens' },
  steps: ['Read the mod', 'Write the parser', 'Build the new bars', 'Test both screens', 'Review the code', 'Deploy it', 'Update the docs'],
  agents: { 'fix: parser': ['Parser fixes', 95], 'fix: settings page': ['Settings page fixes', 160], 'fix: page wiring': ['Page wiring', 40], 'review: parser again': ['Second look at the parser', 210] },
}
const scout = req => {
  const b = JSON.parse(req.prompt)
  if (b.this === undefined) return JSON.stringify(SAID.job)
  const [title, seconds] = SAID.agents[b.this.task] ?? ['', 90 + 40 * SAID.steps.indexOf(b.this)]
  return JSON.stringify({ title, seconds })
}
const wait = async (E, seconds) => {
  for (let i = 0; i < seconds; i++) {
    E.tick(1000)
    await E.everyTick()
    await settle()
  }
}
const items = (n, names) => names.map((content, i) => ({ content, status: i < n ? 'completed' : i === n ? 'in_progress' : 'pending' }))

async function busy(E) {
  await E.turnStart()
  await E.updatePlan({ scope: 'first_task', intro: 'I will rework the progress bars and deploy them.', items: items(0, SAID.steps) })
  await wait(E, 60)
  await E.updatePlan({ advance: true })
  await wait(E, 110)
  await E.updatePlan({ advance: true })
  await E.spawn('a1', 'fix: parser', undefined, 'claude-opus-5-6')
  await wait(E, 40)
  await E.spawn('a2', 'fix: settings page', undefined, 'claude-opus-5-6')
  await E.spawn('a3', 'fix: page wiring', undefined, 'claude-sonnet-5-6')
  await E.spawn('a4', 'review: parser again', undefined, 'claude-haiku-5-5')
  for (const a of ['a1', 'a2', 'a3', 'a4']) for (const t of ['Read', 'Bash', 'Edit']) await E.agentTool(a, t)
  await wait(E, 70)
  await E.turnComplete('a1')
  await wait(E, 2)
}
async function batch(E) {
  await E.turnStart()
  for (const [i, d] of Object.keys(SAID.agents).entries()) await E.spawn(`b${i}`, d, undefined, ['claude-opus-5-6', 'claude-sonnet-5-6'][i % 2])
  await wait(E, 45)
  await E.turnComplete('b0', 'error')
  await wait(E, 3)
}
async function ended(E) {
  await E.turnStart()
  await E.updatePlan({ intro: 'Tidy the notes', items: items(1, ['Read', 'Write', 'Tell']) })
  await wait(E, 95)
  await E.updatePlan({ items: items(3, ['Read', 'Write', 'Tell']) })
}
async function asking(E) {
  await E.turnStart()
  await E.updatePlan({ intro: 'Pick a design', items: items(1, SAID.steps.slice(0, 4)) })
  await wait(E, 50)
  await E.stop('Which one?')
}
const stages = () => [S('Read', st('Routes', 'done'), st('Services', 'done')), S('Build', st('Parser', 'active'), 'Bars'), S('Ship', 'Tests', 'Deploy')]
async function plan(E) {
  await E.turnStart()
  await E.call({ id: 'docs', title: 'Docs', stages: [S('Write', st('Outline', 'active'), 'Draft')] })
  await E.call({ id: 't', title: 'A long task with a title that has to give way', stages: stages() })
  await wait(E, 30)
}
async function failed(E) {
  await plan(E)
  await E.spawn('f1', 'Run the tests')
  await E.spawn('f2', 'Check the logs', undefined, 'claude-sonnet-5-6')
  await E.turnComplete('f1', 'error')
  await E.call({ id: 't', failed: 'Parser', note: 'tests failed' })
  await wait(E, 4)
}
async function team(E) {
  await E.turnStart()
  await E.updatePlan({ intro: 'Review with a team', items: items(1, ['Plan', 'Review', 'Report']) })
  for (const [id, name, model] of [['m1', 'reviewer', 'claude-opus-5-6'], ['m2', 'qa', 'claude-sonnet-5-6']]) {
    await E.spawn(id, `${name} teammate`, undefined, model)
    E.agentRows.set(id, { ...E.agentRows.get(id), kind: 'in_process_teammate', teammateId: `${name}@crew`, name })
  }
  await wait(E, 8)
  await E.agentTool('m1', 'Read')
  await E.turnComplete('m2')
  // between its turns a teammate rests: idle, not over
  E.agentRows.get('m2').status = 'idle'
  await wait(E, 2)
}
async function held(E) {
  await busy(E)
  await E.hold('a2')
  await wait(E, 2)
}
async function folded(E) {
  await busy(E)
  await run(E, 'better-clawd-fold')
}

// ---------- what a scene draws ----------

const viewport = (cols, fullscreen) => ({ columns: cols, rows: 40, isFullscreen: fullscreen })
const render = (E, c, component, props, more = {}) =>
  E.raw('ui.render', { component, surface: c.surface, requestId: 'band', viewport: viewport(c.cols, false), props, ...more })
const band = (E, c, fullscreen = false) => render(E, c, 'AbovePrompt', { bodyColumns: c.cols, hasSurvey: false }, { viewport: viewport(c.cols, fullscreen) })
const footer = (E, c) => render(E, c, 'SessionMode', { modes: [] })
// the desktop docks a pane beside the transcript, mobile seats it above the prompt
const paneNamed = (E, c, id) =>
  render(E, c, 'Pane', { title: E.panes.get(id)?.title ?? id, isFocused: true, bodyColumns: c.cols, placement: c.surface === 'desktop' ? 'dock' : 'inline' }, { requestId: id, viewport: viewport(c.cols, c.surface === 'desktop') })
// the pane opened last, under whatever id the mod gives it
const openPane = (E, c) => paneNamed(E, c, E.opened.at(-1).id)

const find = (tree, is) => {
  if (Array.isArray(tree)) {
    for (const n of tree) {
      const hit = find(n, is)
      if (hit) return hit
    }
    return null
  }
  if (!tree || typeof tree !== 'object') return null
  return is(tree) ? tree : find(tree.children ?? [], is)
}
const press = async (tree, key, c) => {
  const button = find(tree, n => n.type === 'Button' && n.props?.key === key)
  if (!button) throw new Error(`no button ${key}`)
  await button.props.onPress({ surface: c.surface, element: key })
  await flush()
}
const run = async (E, command, args = '') => {
  const reply = await E.raw('command.run', { command, args })
  E.replies.push([command, args, reply])
  return reply
}
const settings = async (E, c, tab) => {
  await run(E, 'better-clawd-settings', tab)
  return openPane(E, c)
}

// the last answer of a turn the person asked for, and what follows it: the fork for next steps runs on a timer
async function answered(E) {
  await E.submit()
  await E.turnStart()
  await E.raw('turn.complete', { reason: 'answer', turnId: 't1', answer: 'I changed the retry logic in sync.ts and added a test for the timeout case. All tests pass now.' })
  E.tick(5)
  await E.fireTimers()
  await flush()
}
// the note is the app's: the desktop is the screen attached while it is made, whichever surface then draws
async function noted(E) {
  E.$.session.surfaces = async () => ['desktop']
  await E.turnStart()
  E.tick(61_000)
  for (let i = 0; i < 9; i++) await E.work('Read', true)
  E.tick(5)
  await E.fireTimers()
  await flush()
}

// time run on for `n` frames of 33 ms
async function frames(E, n) {
  const from = E.blits.length
  for (let i = 0; i < n; i++) {
    E.tick(33)
    await E.frameTick()
  }
  return E.blits.slice(from)
}

// the band as it moves: each look holds the drawing, the cells sent since the last one and the timers running
function watching(E, c) {
  const looks = []
  let from = E.blits.length
  const look = async () => {
    const tree = await band(E, c)
    looks.push({ tree, blits: E.blits.slice(from), periods: E.timers.periods() })
    from = E.blits.length
  }
  return { looks, look }
}
// after a change: drawn at once, again 100 ms into the glide or the morph, and once more after it has ended
async function moves(E, c, look) {
  await look()
  await frames(E, 3)
  await look()
  await frames(E, 20)
  await look()
}

// a head gliding to a finished step, then to the finished bar, whose dots keep the twinkle of its last moving frame
async function stepMoves(E, c) {
  const { looks, look } = watching(E, c)
  const steps = SAID.steps.slice(0, 4)
  await E.turnStart()
  await E.updatePlan({ intro: 'Steps that move', items: items(1, steps) })
  await wait(E, 20)
  await look()
  E.tick(1000)
  await E.updatePlan({ items: items(2, steps) })
  await moves(E, c, look)
  E.tick(6000)
  await E.updatePlan({ items: items(4, steps) })
  await moves(E, c, look)
  E.tick(1000)
  await look()
  return [looks, E.timers.delays]
}
// rows drawn in the middle of their morph: a tool word, then states that change the word and the tint
async function rowMoves(E, c) {
  const { looks, look } = watching(E, c)
  await E.turnStart()
  await E.updatePlan({ intro: 'Rows that change', items: items(1, SAID.steps.slice(0, 3)) })
  await E.spawn('r1', 'fix: parser', undefined, 'claude-opus-5-6')
  await E.spawn('r2', 'fix: settings page', undefined, 'claude-sonnet-5-6')
  await E.agentTool('r1', 'Read')
  await wait(E, 5)
  await look()
  E.tick(500)
  await E.agentTool('r1', 'Bash')
  await moves(E, c, look)
  E.tick(500)
  await E.hold('r1')
  await E.turnComplete('r2', 'error')
  await moves(E, c, look)
  // past the first minute a row's clock is laid out anew
  await wait(E, 61)
  await look()
  return [looks, E.timers.delays]
}

// many agents under one bar: a team, a helper of a helper, one with a task list of its own, more than the rows
// hold, and every state a row can be in
async function crowd(E) {
  await E.turnStart()
  await E.updatePlan({ intro: 'Many hands', items: items(1, ['Plan', 'Work', 'Report']) })
  await E.spawn('c1', 'fix: parser', undefined, 'claude-opus-5-6')
  await E.spawn('c2', 'A helper of the parser with a name far too long to stand in a narrow row', 'c1', 'claude-sonnet-5-6')
  for (const [id, name, task] of [['m1', 'reviewer', 'fix: page wiring'], ['m2', 'qa', 'qa teammate']]) {
    await E.spawn(id, task, undefined, 'claude-sonnet-5-6')
    E.agentRows.set(id, { ...E.agentRows.get(id), kind: 'in_process_teammate', teammateId: `${name}@crew`, name })
  }
  for (const [i, name] of ['検証テストを実行する 🚀', 'Проверить журналы', 'Run the tests', 'Old one', 'Old two'].entries()) await E.spawn(`o${i}`, name)
  await E.step('c1', 'high')
  await E.raw('tool.call', { tool: 'TodoWrite', agentId: 'c1', tool_use_id: 'todo-1', todos: ['Read', 'Write', 'Check'].map((content, i) => ({ content, activeForm: content, status: ['completed', 'in_progress', 'pending'][i] })) })
  await wait(E, 5)
  await E.agentTool('c2', 'mcp__plugin_browser__a_very_long_tool_name_for_a_screenshot')
  await E.hold('o1')
  await E.turnComplete('o2', 'error')
  await E.turnComplete('o3')
  await E.turnComplete('o4', 'aborted')
  await E.turnComplete('m2')
  // between its turns a teammate is idle, not over
  E.agentRows.get('m2').status = 'idle'
  await wait(E, 3)
}
// every agent done a while ago: the rows have folded away
async function gone(E) {
  await E.turnStart()
  await E.updatePlan({ intro: 'Two helpers', items: items(1, ['Plan', 'Work', 'Report']) })
  await E.spawn('g1', 'fix: parser')
  await E.spawn('g2', 'fix: page wiring')
  await wait(E, 5)
  await E.turnComplete('g1')
  await E.turnComplete('g2')
  await wait(E, 8)
}
// more steps than a track has room to mark, long titles, and titles of wide, joined and odd characters
async function long(E) {
  await E.turnStart()
  await E.call({ id: 'w', title: '検証テスト 𝐀𝐁 🚀 cafe\u0301 👩\u200d👩\u200d👧 Проверка \ud800 and a tail that is long enough to be cut', stages: [S('段階 🚀', st('手順その一を確認する', 'done'), st('e\u0301tape deux', 'active'), 'three')] })
  const steps = k => Array.from({ length: 60 }, (_, i) => st(`Step ${k}.${i} of a list with titles far too long to stand whole over the track of a narrow bar`, k < 2 || (k === 2 && i < 20) ? 'done' : k === 2 && i === 20 ? 'active' : 'pending'))
  await E.call({ id: 't', title: 'A very long job', stages: Array.from({ length: 7 }, (_, k) => S(`Stage ${k}`, ...steps(k))) })
  await wait(E, 30)
}

// a bar that moves when the turn is over, and one asked about while its head is still gliding
async function lateMoves(E, c) {
  const { looks, look } = watching(E, c)
  await E.turnStart()
  await E.call({ id: 't', title: 'Task', stages: [S('One', st('A', 'active'), 'B', 'C'), S('Two', 'D', 'E', 'F')] })
  await wait(E, 10)
  await look()
  E.tick(1000)
  await E.call({ id: 't', next: true })
  await look()
  await frames(E, 3)
  await E.stop('Which one?')
  await moves(E, c, look)
  E.tick(6000)
  await E.call({ id: 't', next: true })
  await look()
  await frames(E, 3)
  await E.raw('turn.complete', { reason: 'answer', turnId: 't1', answer: 'Done.' })
  await look()
  E.tick(6000)
  await E.call({ id: 't', next: true })
  await look()
  return [looks, E.timers.delays]
}

// the footer as its figures run low: a full context, a cache about to go cold, the main screen
async function footerLow(E, c) {
  await footer(E, c)
  const out = []
  for (const [percent, left] of [[86, 9 * 60_000], [97, 50_000], [99, 0]]) {
    await E.raw('session.measure', { context: { tokens: percent * 2000, window: 200_000, percent }, promptCache: { isWarm: left > 0, ttl: '1h', expiresAt: 1_000_000 + left }, changed: [] })
    out.push(await footer(E, c))
  }
  out.push(await render(E, c, 'SessionMode', { modes: [] }, { viewport: viewport(c.cols, false) }))
  return out
}

// sudo granted for a time, granted with no timer, and not granted; its row in the Display tab
async function sudoStates(E, c) {
  const places = JSON.stringify({ sudo: { grant: '/etc/sudoers.d/grant', timer: 'grant.timer' } })
  E.$.env.get = async name => (name === 'HOME' ? '/home/u' : undefined)
  E.$.fs.read = async file => {
    if (file === `/home/u/.claude/${NAME}.json`) return places
    throw new Error('ENOENT')
  }
  let grant = { mtimeMs: 1 }
  let next = 4_600_000_000
  E.$.fs.stat = async () => {
    if (!grant) throw new Error('ENOENT')
    return grant
  }
  E.$.process.run = async () => ({ exitCode: 0, stdout: JSON.stringify(next ? [{ unit: 'grant.timer', next }] : []), stderr: '' })
  const out = []
  const look = async () => {
    await wait(E, 12)
    out.push(await footer(E, c))
  }
  await look()
  out.push(await settings(E, c, 'desktop'))
  grant = { mtimeMs: 2 }
  next = 0
  await look()
  grant = null
  await look()
  return out
}

// the window in other languages, with seconds and a length set by hand that have no cell of their own
async function tongues(E, c) {
  const out = []
  for (const language of ['Japanese', 'German', 'Russian']) {
    globalThis.LANGUAGE = language
    out.push(await settings(E, c, 'progress'), await settings(E, c, 'terminal'), await settings(E, c, 'desktop'))
  }
  return out
}

// rows of the window that show only in some states
async function settingsStates(E, c) {
  E.$.theme = { set: async () => {}, clear: async () => {} }
  E.tick(61_000)
  const out = [await settings(E, c, 'progress')]
  // the Clean preset picked
  await press(await settings(E, c, 'desktop'), 'app-preset-clean', c)
  out.push(await settings(E, c, 'progress'), await settings(E, c, 'terminal'))
  // a picture picked, then what the Desktop tab says of it
  await press(await settings(E, c, 'backdrop'), 'backdrop-koi-pond-use', c)
  out.push(await settings(E, c, 'desktop'))
  E.$.config.list = async () => [{ key: 'notifChannel', label: 'Notifications', kind: 'choice', value: 'auto', options: ['auto', 'bell'] }]
  out.push(await settings(E, c, 'claude'))
  return out
}

// a surface whose table has no Svg draws the bar in characters
async function inCharacters(E, c) {
  const resolve = E.$.ui.resolve
  E.$.ui.resolve = e => ({ ...resolve(e), Svg: undefined })
  await failed(E)
  const bars = await band(E, c)
  await run(E, 'better-clawd-fold')
  return [bars, await band(E, c), await settings(E, c, 'progress')]
}

// the card and the note over the bars, with what another mod draws below; then with the bars closed
async function cardsOverBars(E, c) {
  await plan(E)
  globalThis.BELOW = { type: 'Text', props: {}, children: ['host'] }
  await E.submit()
  await E.turnStart()
  E.tick(61_000)
  for (let i = 0; i < 9; i++) await E.work('Read', true)
  await E.raw('turn.complete', { reason: 'answer', turnId: 't1', answer: 'I changed the retry logic in sync.ts and added a test for the timeout case. All tests pass now.' })
  E.tick(5)
  await E.fireTimers()
  await flush()
  const over = await band(E, c)
  await press(over, 'close-t', c)
  await press(await band(E, c), 'close-docs', c)
  const out = [over, await band(E, c)]
  // another mod's drawing below that shows nothing, a frame, or words: the gap to it goes by that
  for (const under of [{ type: 'Box', props: {}, children: [] }, { type: 'Box', props: { borderStyle: 'round' }, children: [] }, { type: 'Box', props: {}, children: [[' ', null]] }, { type: 'Box', props: {}, children: [{ type: 'Box', props: {}, children: ['x'] }] }]) {
    globalThis.BELOW = under
    out.push(await band(E, c))
  }
  return out
}

// a preset changed by one choice, and the looks Haiku takes turned off under a bar that has what they said
async function choices(E, c) {
  await busy(E)
  const tab = 'desktop'
  await press(await settings(E, c, tab), 'app-notes', c)
  const out = [await settings(E, c, tab)]
  await press(await settings(E, c, 'models'), 'flag-agentLooks', c)
  out.push(await band(E, c))
  return out
}

// every command's replies, the panes they open and the titles those ask for
async function commands(E, c) {
  const registered = []
  E.$.command.register = async command => void registered.push(command)
  await E.sessionStart()
  const tab = 'desktop'
  await run(E, 'better-clawd')
  await run(E, 'better-clawd-fold')
  await run(E, 'better-clawd-agents')
  await run(E, 'better-clawd-agent', '1')
  await run(E, 'better-clawd-agent', 'one')
  await busy(E)
  await run(E, 'better-clawd')
  await run(E, 'better-clawd')
  await run(E, 'better-clawd-fold')
  await run(E, 'better-clawd-fold')
  await run(E, 'better-clawd-agents')
  for (const n of ['1', '9', '', 'x']) await run(E, 'better-clawd-agent', n)
  for (const off of ['bars', 'agents']) await press(await settings(E, c, tab), `app-${off}`, c)
  await run(E, 'better-clawd')
  await run(E, 'better-clawd')
  await run(E, 'better-clawd-fold')
  await run(E, 'better-clawd-autoclose')
  await run(E, 'better-clawd-autoclose')
  for (const word of ['', 'terminal', 'models', 'claude', 'back', 'nothing']) await run(E, 'better-clawd-settings', word)
  globalThis.PANE_WAIT = 'the terminal is 90 columns wide'
  await run(E, 'better-clawd-settings')
  await run(E, 'better-clawd-agent', '1')
  delete globalThis.PANE_WAIT
  const open = E.$.ui.open
  E.$.ui.open = async () => {
    throw new Error('another plugin refused the pane')
  }
  await run(E, 'better-clawd-settings')
  await run(E, 'better-clawd-agent', '1')
  E.$.ui.open = open
  await run(E, 'side')
  await press(await settings(E, c, 'progress'), 'flag-sideChat', c)
  await run(E, 'side', 'still there?')
  await run(E, 'better-clawd-clear')
  await run(E, 'better-clawd-agents')
  return [registered, E.replies]
}

// every toast: the card's buttons, the window's, the side chat's and the note's
async function toasts(E, c) {
  let box = ''
  let isFilled = true
  E.$.prompt = { read: async () => ({ text: box, cursor: box.length }), fill: async () => ({ isFilled }), suggest: async () => ({ isShown: true }), submit: async () => ({ drop: 'a Stop' }) }
  let isCopied = true
  E.$.ui.copy = async () => ({ isCopied })
  let spawned = { deny: 'no room for it' }
  E.$.agent.spawn = async () => spawned
  // the app shows a started agent at once
  E.$.ui.view = async () => ({})
  const onCard = async key => press(await band(E, c), key, c)
  await answered(E)
  await onCard('next-1-menu')
  await onCard('next-1-copy')
  isCopied = false
  await onCard('next-1-copy')
  box = 'my own words'
  await onCard('next-1')
  await onCard('next-1-send')
  isFilled = false
  await onCard('next-1-add')
  await onCard('next-1-agent')
  spawned = { agentId: 'h1' }
  await onCard('next-1-agent')
  const fork = E.$.model.fork
  E.$.model.fork = async () => ({ isAnswered: true, text: '', usage: {} })
  await onCard('next-more')
  E.$.model.fork = fork
  await press(await settings(E, c, 'progress'), 'forget-now', c)
  globalThis.CONFIG_DENY = 'a policy holds this setting'
  await press(await settings(E, c, 'progress'), 'twinkle', c)
  isFilled = false
  E.$.model.stream = answering('It passes.')
  await run(E, 'side', 'Does the test pass?')
  E.tick(5)
  await E.fireTimers()
  await flush()
  await press(await openPane(E, c), 'side-use', c)
  // the note, asked about while the box holds words
  box = 'my own words'
  await noted(E)
  const desk = { ...c, surface: 'desktop' }
  E.$.model.fork = async () => ({ isAnswered: true, text: 'The job is still off.', usage: {} })
  await press(await band(E, desk), 'know-more', desk)
  await press(await band(E, desk), 'know-ask', desk)
  return E.notices.map(n => n.text)
}
const answering = text => () => {
  const pieces = (async function* () {
    yield { text }
  })()
  pieces.result = Promise.resolve({ isAnswered: true, text })
  return pieces
}

const PRESETS = {
  clean: { tools: 'hidden', failed: false, notes: false, notices: false, time: false, welcome: false, tips: false, status: true, bars: true, agents: true, sudo: true },
  balanced: { tools: 'compact', failed: true, notes: true, notices: true, time: true, welcome: false, tips: false, status: true, bars: true, agents: true, sudo: true },
  full: { tools: 'full', failed: true, notes: true, notices: true, time: true, welcome: true, tips: true, status: true, bars: true, agents: true, sudo: true },
}

// what the display profiles hide or hold back, under each pairing of the two profiles: every kind of row in the states
// that are news or not, the ctrl+o transcript, and the notes folded once a turn has its answer
async function rowCases(E, c) {
  globalThis.BELOW = { type: 'Text', props: {}, children: ['host'] }
  E.$.state = { set: async (ref, value) => void E.$.__update({ ref, initial: null }, () => value) }
  const draw = (component, props, requestId = 'band') => render(E, c, component, props, { requestId })
  const note = 'Reading the file.'
  await E.turnStart()
  await draw('AssistantMessage', { text: note }, 'note-1')
  await E.stream([[{ kind: 'text', text: note }, 0]], { toolUses: [{ id: 'u1', name: 'Read' }] })
  await E.raw('turn.complete', { reason: 'answer', turnId: 't1', answer: 'The file is fine.' })
  await flush()
  const rows = [
    ...[{ tool: 'Bash' }, { tool: 'Bash', isErrored: true }, { tool: 'Bash', isExpanded: true }, { tool: 'Bash', isInterrupted: true }, { tool: 'AskUserQuestion' }].flatMap(props => [['ToolUse', props], ['ToolResult', props]]),
    ['ToolGroup', { calls: [{ tool: 'Read' }], isCallsOnly: true }],
    ['ToolGroup', { calls: [{ tool: 'Read' }], isCallsOnly: true, isExpanded: true }],
    ['ToolGroup', { calls: [{ tool: 'Read', isErrored: true }], isCallsOnly: true }],
    ['ToolGroup', { calls: [{ tool: 'Read', isInterrupted: true }], isCallsOnly: true }],
    ['ToolGroup', { calls: [{ tool: 'Read' }], isCallsOnly: false }],
    ['UserMessage', { origin: { kind: 'task-notification' }, isExpanded: false }],
    ['UserMessage', { origin: { kind: 'task-notification' }, isExpanded: true }],
    ['UserMessage', { origin: { kind: 'composer' }, isExpanded: false }],
    ['Backdrop', { scene: 'koi-pond', plugin: NAME }],
    ['Backdrop', { scene: 'koi-pond', plugin: 'another' }],
    ['Backdrop', { scene: 'no-such-picture', plugin: NAME }],
  ]
  const look = async () => {
    const out = []
    for (const [component, props] of rows) out.push([component, props, await draw(component, props)])
    // the folded note, before the ctrl+o transcript opens, while it is open and after
    for (const isExpanded of [false, true, false]) {
      await draw('UserMessage', { origin: { kind: 'composer' }, isExpanded })
      E.tick(5)
      await E.fireTimers()
      await flush()
      out.push(['note', isExpanded, await draw('AssistantMessage', { text: note }, 'note-1'), await draw('AssistantMessage', { text: 'The file is fine.' }, 'answer-1')])
    }
    return out
  }
  const pick = async (key, button) => {
    if (key === 'app') return press(await settings(E, c, 'desktop'), `app-${button}`, c)
    await settings(E, c, 'terminal')
    E.$.__update({ ref: { plugin: NAME, key: 'view' }, initial: null }, held => {
      const all = held ?? { terminal: PRESETS.full, app: PRESETS.full, backdrop: 'off' }
      const p = all.terminal
      const [what, name] = button.split(/-(?=[^-]+$)/)
      const next = what === 'preset' ? PRESETS[name] : what === 'tools' ? { ...p, tools: name } : { ...p, [button]: !p[button] }
      return { ...all, terminal: next }
    })
    await flush()
  }
  const out = [await look()]
  for (const [terminal, app] of [['clean', 'full'], ['full', 'clean'], ['balanced', 'balanced']]) {
    await pick('terminal', `preset-${terminal}`)
    await pick('app', `preset-${app}`)
    out.push([terminal, app, await look()])
  }
  // one choice at a time against the preset: compact calls with failed ones hidden too, then tips on their own
  for (const key of ['terminal', 'app']) await pick(key, 'failed')
  out.push(['failed off', await look()])
  for (const key of ['terminal', 'app']) await pick(key, 'tools-hidden')
  out.push(['tools hidden', await look()])
  return out
}

// ---------- the panes' and cards' states ----------

const AGENT_PANE = `${NAME}-agent`
const CONTEXT_PANE = `${NAME}-context`
const SIDE_PANE = `${NAME}-side`
// a picture behind the app, chosen before the session starts: `koi-pond` is made for a light window, the other for a dark one
const behind = backdrop => ({ view: JSON.stringify({ terminal: { agents: true, notes: true, notices: true }, backdrop }) })
const tunedTo = flags => ({ tuning: JSON.stringify({ flags }) })

// the pane of the agent /better-clawd-agents lists under this name
async function agentPane(E, c, name) {
  const list = await run(E, 'better-clawd-agents')
  const n = new RegExp(`^(\\d+)\\. ${name} —`, 'm').exec(list.text)?.[1]
  if (!n) throw new Error(`no agent ${name}:\n${list.text}`)
  await run(E, 'better-clawd-agent', n)
  return paneNamed(E, c, AGENT_PANE)
}

// the agent pane and the context pane, with words in a model's colour on both
async function shaded(E, c) {
  await E.turnStart()
  await E.spawn('p1', 'fix: parser', undefined, 'claude-opus-5-6')
  Object.assign(E.agentRows.get('p1'), { model: 'claude-opus-5-6', tokenCount: 90_000, contextWindowSize: 200_000 })
  await wait(E, 6)
  return [await agentPane(E, c, 'fix: parser'), await paneNamed(E, c, CONTEXT_PANE)]
}

// every state the agent pane has: none picked, a remote agent, one at work, one that answered, one that failed, teammates
async function agentStates(E, c) {
  const out = [await paneNamed(E, c, AGENT_PANE)]
  const look = async name => out.push(await agentPane(E, c, name))
  await E.turnStart()
  await E.updatePlan({ intro: 'Many states', items: items(1, ['Plan', 'Work', 'Report']) })
  // never listed and never heard of: a remote agent, with no detail here
  await E.spawn('far', 'far away', undefined, '')
  E.agentRows.delete('far')
  await wait(E, 8)
  await look('far away')
  // at work: a long timeline with a failed call and one still open, a task list, a label and tokens from the list
  await E.spawn('w', 'fix: parser', undefined, 'claude-opus-5-6')
  await E.step('w', 'high')
  for (let i = 0; i < 12; i++) {
    await E.agentTool('w', ['Read', 'Bash', 'Edit'][i % 3])
    E.tick(1500)
  }
  await E.agentTool('w', 'Grep', { result: {}, isError: true })
  await E.raw('tool.call', { tool: 'TodoWrite', agentId: 'w', tool_use_id: 'todo-w', todos: ['Read', 'Write', 'Check'].map((content, i) => ({ content, activeForm: content, status: ['completed', 'in_progress', 'pending'][i] })) })
  Object.assign(E.agentRows.get('w'), { label: 'Reading the parser', tokenCount: 12_345, model: 'claude-opus-5-6', effort: 'high' })
  await E.hold('w', { dialog: false })
  await wait(E, 6)
  await look('fix: parser')
  // answered, with its cache tokens; one step, and a model of no known family
  await E.spawn('d', 'one call', undefined, 'another-model-1')
  E.agentRows.get('d').model = 'another-model-1'
  await E.agentTool('d', 'Read')
  await wait(E, 3)
  E.agentRows.get('d').status = 'completed'
  await E.raw('turn.complete', { agentId: 'd', reason: 'answer', turnId: 'td', answer: 'The parser keeps the last line now.', usage: { input_tokens: 900, output_tokens: 300, cache_read_input_tokens: 40_000, cache_creation_input_tokens: 2000 } })
  await wait(E, 3)
  await look('one call')
  // first heard of when its turn ends, as after a reload of the mod: no task is known
  E.agentRows.set('late', { id: 'late', description: 'found late', type: 'general-purpose', status: 'running' })
  await E.turnComplete('late')
  await wait(E, 6)
  await look('late')
  // failed before it called anything, with no model named
  await E.spawn('x', 'no calls', undefined, '')
  // an effort with no model: the words have no model's colour
  E.agentRows.get('x').effort = 'low'
  await wait(E, 6)
  await E.turnComplete('x', 'error')
  await wait(E, 2)
  await look('no calls')
  // teammates: a message each way, at rest and waiting for a message
  for (const [id, name] of [['m1', 'reviewer'], ['m2', 'qa']]) {
    await E.spawn(id, `${name} teammate`, undefined, 'claude-sonnet-5-6')
    Object.assign(E.agentRows.get(id), { kind: 'in_process_teammate', teammateId: `${name}@crew`, name })
  }
  await wait(E, 6)
  await E.raw('tool.call', { tool: 'SendMessage', to: 'reviewer', message: 'Please check the logs.', tool_use_id: 'send-1' })
  await E.raw('session.receive', { origin: { teammate: 'reviewer' }, text: 'The logs are clean.' })
  await look('reviewer')
  E.agentRows.get('m1').status = 'idle'
  E.agentRows.get('m2').status = 'waiting'
  await wait(E, 6)
  await look('reviewer')
  await look('qa')
  // the bars taken away: the records alone give the name and the time
  await run(E, 'better-clawd-clear')
  await look('fix: parser')
  await look('one call')
  await look('no calls')
  return out
}

// a model whose answer is written piece by piece, by hand
function streams(E) {
  const asked = []
  E.$.model.stream = () => {
    const queue = []
    let wake = () => {}
    let done
    const result = new Promise(r => (done = r))
    const pieces = (async function* () {
      for (;;) {
        while (queue.length === 0) await new Promise(r => (wake = r))
        const piece = queue.shift()
        if (piece === null) return
        if (typeof piece === 'object') throw piece.thrown
        yield { text: piece }
      }
    })()
    pieces.result = result
    const give = async piece => {
      queue.push(piece)
      wake()
      await flush()
    }
    asked.push({
      say: give,
      fail: thrown => give({ thrown }),
      end: async reply => {
        done(reply)
        await give(null)
      },
    })
    return pieces
  }
  return () => asked.at(-1)
}

const LONG = ['**It passes**, with one catch.', '', ...Array.from({ length: 30 }, (_, i) => `- point ${i + 1}: the retry in sync.ts waits longer each time and gives up after the fifth try`), '', '```ts', 'await retry(send, { tries: 5 })', '```'].join('\n')

// every state the side chat has, and each of its buttons in the states that show it
async function sideStates(E, c) {
  const latest = streams(E)
  const out = []
  const draw = () => paneNamed(E, c, SIDE_PANE)
  const look = async () => out.push(await draw())
  const field = async () => find(await draw(), n => n.type === 'Input').props
  const ask = async q => {
    ;(await field()).onSubmit(q)
    await flush()
    return latest()
  }
  const answered = text => ({ isAnswered: true, text })
  await run(E, 'side')
  await look()
  ;(await field()).onInput('half typed')
  await look()
  await ask('Stopped while thinking?')
  await look()
  await press(await draw(), 'side-stop', c)
  await look()
  const second = await ask('Stopped while writing?')
  await second.say('The first half of an answer')
  await look()
  await press(await draw(), 'side-stop', c)
  await look()
  const long = await ask('A long one?')
  await long.say(LONG)
  await long.end(answered(LONG))
  await look()
  await (await ask('Refused?')).end({ isAnswered: false, reason: 'refused' })
  await look()
  await (await ask('Thrown?')).fail(new Error('the line dropped'))
  await look()
  await (await ask('Thrown as words?')).fail('no line at all')
  await look()
  await (await ask('Empty?')).end(answered(''))
  await look()
  // a new question takes the place of the one still being written
  await ask('Overtaken?')
  await ask('The newer one?')
  await look()
  // the mod reloads while an answer is being written
  E.tick(1000)
  await latest().say('Half of it')
  await E.sessionStart()
  await look()
  await press(await draw(), 'side-clear', c)
  await look()
  // more turns than are kept
  for (let i = 1; i <= 22; i++) await (await ask(`Question ${i}?`)).end(answered(`Answer ${i}.`))
  await look()
  return out
}

const IDEAS = [
  '*Run the whole test suite again and read every failure that the timeout case leaves behind in sync.ts',
  'Write the change up for the reviewer: what the retry does now, what it did before, and what to watch',
  '/review',
].join('\n')

// the card with rows longer than the screen, a row open, other ideas on their way and in, and a row removed
async function cardStates(E, c) {
  E.$.model.fork = async () => ({ isAnswered: true, usage: {}, text: IDEAS })
  await answered(E)
  const out = []
  const look = async () => out.push(await band(E, c))
  await look()
  await press(await band(E, c), 'next-1-menu', c)
  await look()
  await press(await band(E, c), 'next-3-menu', c)
  await look()
  let give
  E.$.model.fork = () => new Promise(r => (give = r))
  const more = press(await band(E, c), 'next-more', c)
  await flush()
  await look()
  give({ isAnswered: true, usage: {}, text: 'Read sync.ts again\nCommit the change' })
  await more
  await flush()
  await look()
  await press(await band(E, c), 'next-1-menu', c)
  await press(await band(E, c), 'next-1-drop', c)
  await look()
  return out
}
// the card with a button of its own switched off: the rows without their actions, or without the side chat
async function cardPlain(E, c) {
  E.$.model.fork = async () => ({ isAnswered: true, usage: {}, text: IDEAS })
  await answered(E)
  const out = [await band(E, c)]
  if (find(out[0], n => n.props?.key === 'next-1-menu')) {
    await press(out[0], 'next-1-menu', c)
    out.push(await band(E, c))
  }
  return out
}

// the other kind of note, and its explanation: being written, not come through, in, and folded away
async function knowStates(E, c) {
  const out = []
  let give
  E.$.model.fork = async () => ({ isAnswered: true, usage: {}, text: 'tag: You should know\nnote: The test database is wiped on every run, so nothing you add by hand stays.' })
  await noted(E)
  const desk = { ...c, surface: 'desktop' }
  const look = async () => out.push(await band(E, c))
  const more = async () => press(await band(E, desk), 'know-more', desk)
  await look()
  E.$.model.fork = () => new Promise(r => (give = r))
  const asked = more()
  await flush()
  await look()
  give({ isAnswered: false, reason: 'refused' })
  await asked
  await flush()
  await look()
  E.$.model.fork = async () => ({ isAnswered: true, usage: {}, text: '**The test database**\n\n- It is made anew on each run.' })
  await more()
  await flush()
  await look()
  await more()
  await look()
  return out
}

// what the engine tells of the context by category
const BREAKDOWN = {
  categories: [
    { id: 'system_prompt', name: 'System prompt', tokens: 4_100, color: 'promptBorder', isDeferred: false, kind: 'used' },
    { id: 'mcp_tools', name: 'MCP tools', tokens: 12_300, color: 'permission', isDeferred: false, kind: 'used' },
    { id: 'memory_files', name: 'Memory files', tokens: 5_200, color: 'claude', isDeferred: false, kind: 'used' },
    { id: 'messages', name: 'Messages', tokens: 120_400, color: 'suggestion', isDeferred: false, kind: 'used' },
    { id: 'mcp_tools_deferred', name: 'MCP tools (deferred)', tokens: 40_000, color: 'inactive', isDeferred: true, kind: 'deferred' },
    { id: 'free_space', name: 'Free space', tokens: 58_000, color: 'promptBorder', isDeferred: false, kind: 'free' },
  ],
  totalTokens: 142_000, maxTokens: 200_000, rawMaxTokens: 200_000, autocompactSource: 'settings', percentage: 71, gridRows: [],
  model: 'claude-opus-5-6', modelLabel: 'Opus 5.6', isAutoCompactEnabled: true, autoCompactThreshold: 180_000, apiUsage: null,
  memoryFiles: [{ path: '~/.claude/CLAUDE.md', type: 'User', tokens: 4_000 }, { path: 'CLAUDE.md', type: 'Project', tokens: 1_200 }],
  mcpTools: [{ name: 'create_issue', serverName: 'tracker', tokens: 900, isLoaded: true }, { name: 'search', serverName: 'tracker', tokens: 11_400, isLoaded: false }],
  agents: [{ agentType: 'reviewer', source: 'user', tokens: 300 }],
  skills: { totalSkills: 3, includedSkills: 2, tokens: 800, skillFrontmatter: [{ name: 'tidy', source: 'user', tokens: 500 }] },
  slashCommands: { totalCommands: 12, includedCommands: 12, tokens: 700 },
  messageBreakdown: { toolCallTokens: 20_000, toolResultTokens: 80_000, attachmentTokens: 400, assistantMessageTokens: 15_000, userMessageTokens: 5_000, redirectedContextTokens: 0, unattributedTokens: 0, toolCallsByType: [{ name: 'Read', callTokens: 2_000, resultTokens: 60_000 }], attachmentsByType: [{ name: 'file', tokens: 400 }] },
}

const HAS = mark => tree => [mark].flat().every(text => JSON.stringify(tree).includes(text))

// name, how it is played, what is drawn of it, and a mark the drawing must hold: a scene that draws nothing would guard
// nothing. A mark is a text, or { desktop } (null: nothing is drawn there)
// a scene that draws the band is drawn at 40 columns too, where a desktop track is under the 360 px of a narrow one
const BAND = [40, 50, 84, 130]
const bandScene = (name, play, mark, more = {}) => ({ name, play, draw: (E, c) => band(E, c), mark, widths: BAND, ...more })
// mobile is the desktop mod's too, and branches on the surface: the scenes that reach those branches
const APPS = ['desktop', 'mobile']
const tabScene = (tab, mark, more = {}) => ({ name: `settings-${tab}`, surfaces: APPS, draw: (E, c) => settings(E, c, tab), mark, ...more })
const SCENES = [
  bandScene('busy', busy, 'Progress bars rework', { surfaces: APPS }),
  bandScene('batch', batch, { desktop: 'Parser fixes' }),
  bandScene('ended', ended, { desktop: 'done' }),
  bandScene('asking', asking, { desktop: 'waiting for your answer' }),
  bandScene('failed', failed, 'tests failed'),
  bandScene('team', team, { desktop: 'crew' }),
  bandScene('held', held, { desktop: 'waiting' }),
  bandScene('folded', folded, { desktop: 'show the agents' }),
  bandScene('plan', plan, { desktop: 'has to give way' }),
  // Performance mode draws no glide and no morph: there the mark is what was reached
  { name: 'step-moves', widths: BAND, draw: stepMoves, mark: c => (c.isPlain ? 'done, 4 steps' : 'animateTransform') },
  { name: 'row-moves', widths: BAND, draw: rowMoves, mark: c => (c.isPlain ? 'failed' : 'class=\\"sn mo') },
  // many rows, at 24 columns too
  bandScene('crowd', crowd, { desktop: 'more agent' }, { widths: [24, ...BAND] }),
  bandScene('rows-gone', gone, { desktop: 'Two helpers' }),
  // (no looks here: Haiku's titles would stand in place of these)
  bandScene('long', long, { desktop: 'A very long job' }, { globals: () => ({ SCOUT: undefined }) }),
  // the choices that change how a bar is drawn, turned off
  bandScene('twinkle-off', busy, 'Parser fixes', { globals: () => ({ OPTIONS: { twinkle: false } }), mark: { desktop: 'Parser fixes' } }),
  bandScene('switched-off', crowd, { desktop: 'more agent' }, { kept: { tuning: JSON.stringify({ rowCount: 3, flags: { modelColors: false, stepLine: false, agentsBar: false, sideChat: false, nextActions: false } }) } }),
  { name: 'commands', draw: commands, mark: ['No plan yet', 'Progress bars hidden.', 'Agent strips folded', 'Plan bars are off', 'Agent rows are off', 'Settings wait for room', 'Settings did not open', 'The side chat is off', 'Progress bars removed.'] },
  { name: 'toasts', kept: { nextSteps: '"everywhere"' }, draw: toasts, mark: c => ['Copied', 'did not take the copy', 'holds a draft', 'Not sent', 'did not take it', 'No agent started', ...(c.surface === 'desktop' ? [] : ['An agent is on it']), 'No other ideas', 'forgotten', 'a policy holds', 'Send or clear'] },
  { name: 'row-cases', surfaces: APPS, widths: [84], draw: rowCases, mark: ['ToolGroup', 'host'] },
  { name: 'choices', draw: choices, mark: 'Custom: the choices below' },
  { name: 'late-moves', widths: BAND, draw: lateMoves, mark: { desktop: 'waiting for your answer' } },
  { name: 'footer-low', surfaces: APPS, draw: footerLow, mark: c => (c.surface === 'desktop' ? '200k' : null) },
  { name: 'sudo', draw: sudoStates, mark: { desktop: 'Sudo status' } },
  { name: 'settings-tongues', widths: [30, 50, 84], globals: () => ({ OPTIONS: { doneBarSeconds: 45, minAnswerChars: 100 } }), draw: tongues, mark: '45' },
  { name: 'settings-states', surfaces: APPS, draw: settingsStates, mark: 'Koi Pond' },
  { name: 'no-svg', surfaces: ['desktop'], draw: inCharacters, mark: '━' },
  { name: 'cards-over-bars', widths: BAND, kept: { nextSteps: '"everywhere"' }, draw: cardsOverBars, mark: { desktop: 'still off' } },
  { name: 'main-screen', widths: BAND, play: busy, draw: (E, c) => band(E, c, false), mark: { desktop: null } },
  { name: 'footer', surfaces: APPS, play: busy, mark: c => (c.surface === 'desktop' ? '142k' : '⚙'), draw: async (E, c) => {
    // the first draw says which figures this screen shows, so the measure that follows fills them
    await footer(E, c)
    const before = await footer(E, c)
    await E.raw('session.measure', { context: { tokens: 142_000, window: 200_000, percent: 71 }, promptCache: { isWarm: true, ttl: '1h', expiresAt: 1_000_000 + 3_000_000 }, changed: [] })
    const after = await footer(E, c)
    if (c.surface === 'desktop') return [before, after]
    // mobile draws the gear only where a click reaches it
    return [before, after, await render(E, c, 'SessionMode', { modes: [] }, { viewport: viewport(c.cols, true) })]
  } },
  tabScene('progress', 'Performance mode', { play: busy }),
  tabScene('models', 'Bar titles and time estimates'),
  // the word for the other mod's tab opens the first one
  tabScene('terminal', 'Performance mode'),
  tabScene('desktop', 'Backdrop'),
  tabScene('backdrop', 'Dark pictures'),
  { name: 'settings-claude', surfaces: APPS, mark: 'Reduce motion', draw: (E, c) => {
    E.$.config.list = async () => [
      { key: 'theme', label: 'Theme', kind: 'choice', value: globalThis.THEME, options: ['dark', 'light', 'auto'], description: 'Colour theme' },
      { key: 'reduceMotion', label: 'Reduce motion', kind: 'boolean', value: false, description: 'Fewer animations' },
      { key: 'language', label: 'Language', kind: 'choice', value: 'English', options: ['English'] },
    ]
    return settings(E, c, 'claude')
  } },
  { name: 'agent-pane', play: busy, mark: 'Timeline', draw: async (E, c) => {
    const said = [await run(E, 'better-clawd-agents'), await run(E, 'better-clawd-agent', '2')]
    return [said, await openPane(E, c)]
  } },
  { name: 'side-chat', mark: 'It passes', draw: async (E, c) => {
    E.$.model.stream = answering('It passes.')
    await run(E, 'side', 'Does the test pass?')
    E.tick(5)
    await E.fireTimers()
    await flush()
    return openPane(E, c)
  } },
  { name: 'next-card', widths: BAND, kept: { nextSteps: '"everywhere"' }, mark: 'Read sync.ts again', draw: async (E, c) => {
    await answered(E)
    return band(E, c)
  } },
  { name: 'next-card-open', widths: BAND, kept: { nextSteps: '"everywhere"' }, mark: 'Give to an agent', draw: async (E, c) => {
    await answered(E)
    await press(await band(E, c), 'next-1-menu', c)
    return band(E, c)
  } },
  { name: 'know-note', widths: BAND, mark: { desktop: 'still off' }, draw: async (E, c) => {
    await noted(E)
    return band(E, c)
  } },
  { name: 'know-more', surfaces: APPS, widths: BAND, mark: 'Show less', draw: async (E, c) => {
    await noted(E)
    await press(await band(E, c), 'know-more', c)
    await flush()
    return band(E, c)
  } },
  { name: 'context-pane', mark: '142k', draw: async (E, c) => {
    E.$.session.usage = async () => ({ context: { tokens: 142_000, window: 200_000, percent: 71 } })
    await E.raw('session.measure', { context: { tokens: 142_000, window: 200_000, percent: 71 }, changed: [] })
    E.agentRows.set('c1', { id: 'c1', name: 'alpha', description: 'alpha', type: 'general-purpose', status: 'running', tokenCount: 90_000, contextWindowSize: 200_000 })
    // the footer's figure is what opens the pane
    await press(await footer(E, { ...c, surface: 'desktop' }), 'context-figure', c)
    await wait(E, 2)
    return openPane(E, c)
  } },
  // the same with what /context tells: the estimate, then the exact counts with two lists open
  { name: 'context-full', surfaces: ['desktop'], mark: ['MCP tools', 'CLAUDE.md', 'Counted as /context'], draw: async (E, c) => {
    E.$.session.usage = async args => ({ context: { tokens: 142_000, window: 200_000, percent: 71, ...(args?.breakdown ? { breakdown: BREAKDOWN } : {}) } })
    await E.raw('session.measure', { context: { tokens: 142_000, window: 200_000, percent: 71 }, changed: [] })
    await footer(E, c)
    await press(await footer(E, c), 'context-figure', c)
    await flush()
    await press(await openPane(E, c), 'ctx-list-mcp', c)
    await press(await openPane(E, c), 'ctx-list-memory', c)
    return openPane(E, c)
  } },
  // what the display profiles hide in the conversation: everything shown, then the clean preset
  { name: 'rows', surfaces: APPS, mark: 'host', draw: async (E, c) => {
    globalThis.BELOW = { type: 'Text', props: {}, children: ['host'] }
    const rows = [
      ['ToolUse', { tool: 'Bash', isErrored: false }],
      ['ToolResult', { tool: 'Bash', isErrored: true }],
      ['ToolGroup', { calls: [{ tool: 'Read', isErrored: false }], isCallsOnly: true }],
      ['UserMessage', { origin: { kind: 'task-notification' }, isExpanded: false }],
      ['AssistantMessage', { text: 'Reading the file.' }],
    ]
    const all = () => Promise.all(rows.map(async ([component, props]) => ({ component, drawn: await render(E, c, component, props) })))
    const full = await all()
    await press(await settings(E, c, 'desktop'), 'app-preset-clean', c)
    return [full, await all()]
  } },
  // every picture behind the app, moving and still
  { name: 'backdrop', surfaces: APPS, mark: { desktop: 'koi' }, draw: async (E, c) => {
    const tab = await settings(E, c, 'backdrop')
    const names = []
    find(tab, n => {
      const m = n.type === 'Button' && /^backdrop-(.+)-use$/.exec(n.props?.key ?? '')
      if (m && m[1] !== 'off') names.push(m[1])
      return false
    })
    if (names.length === 0) throw new Error('no backdrop in the settings tab')
    const all = () => Promise.all(names.map(scene => render(E, c, 'Backdrop', { scene, plugin: NAME })))
    const still = await all()
    // Performance mode keeps them still; else the switch sets them moving
    await press(await settings(E, c, 'backdrop'), 'flag-motion', c)
    return [names, still, await all()]
  } },
  // ---------- the states of the panes and cards ----------
  // the shade of a pane's page goes by the picture behind the app, else by the theme
  { name: 'shade-night', surfaces: APPS, widths: [84], plains: [false], kept: behind('koi-pond-night'), draw: shaded, mark: ['fix: parser', 'Agents · context in use', 'opus 5.6'] },
  { name: 'shade-day', surfaces: APPS, widths: [84], plains: [false], kept: behind('koi-pond'), draw: shaded, mark: ['fix: parser', 'Agents · context in use', 'opus 5.6'] },
  { name: 'agent-states', widths: [84], plains: [false], draw: agentStates, mark: ['Press an agent row', 'No local detail', 'earlier', 'Now: Reading the parser', 'Tasks · 1/3', '✗ ', '● ', '1 step', 'cache ', 'Answer', 'failed', 'Messages', '→ ', '← ', 'idle', 'waiting for a message'] },
  { name: 'side-states', widths: [84], themes: ['dark'], plains: [false], draw: sideStates, mark: ['Ask on the side', 'half typed', 'Thinking…', 'Stopped', 'side-stop', 'side-use', 'point 30', 'No answer came', 'could not be asked', 'no line at all', 'Half of it', 'Question 22?'] },
  { name: 'card-states', surfaces: APPS, widths: [50, 84], themes: ['dark'], plains: [false], kept: { nextSteps: '"everywhere"' }, draw: cardStates, mark: c => ['Recommended', c.surface === 'desktop' ? '✕' : '⌃', 'Thinking…', 'Other ideas', 'Commit the change'] },
  { name: 'card-no-actions', surfaces: APPS, widths: [50, 84], themes: ['dark'], plains: [false], kept: { nextSteps: '"everywhere"', ...tunedTo({ nextActions: false }) }, draw: cardPlain, mark: 'ismiss' },
  { name: 'card-no-side', widths: [50, 84], themes: ['dark'], plains: [false], kept: { nextSteps: '"everywhere"', ...tunedTo({ sideChat: false }) }, draw: cardPlain, mark: ['Send', 'Give to an agent'] },
  { name: 'know-states', surfaces: APPS, widths: [84], plains: [false], draw: knowStates, mark: ['Explaining…', 'did not come through', 'made anew', 'Show less', 'Ask in chat', 'You should know', 'Ask in side chat'] },
  { name: 'know-no-side', surfaces: ['desktop', 'mobile'], widths: [84], themes: ['dark'], plains: [false], kept: tunedTo({ sideChat: false }), mark: 'Knew this', draw: async (E, c) => {
    await noted(E)
    return band(E, c)
  } },
]

// ---------- running one variant ----------

// what the mod asks of the clock: the periods of the live timers under a second (the frame clock) and the delays of
// its single ones (the redraws that end a glide or a morph)
function watchTimers(clock) {
  const { every, after } = clock
  const ticking = []
  const delays = []
  clock.every = (ms, cb) => {
    const timer = every(ms, cb)
    const held = { ms, isOn: true }
    ticking.push(held)
    return { cancel: () => void ((held.isOn = false), timer.cancel()) }
  }
  clock.after = (ms, cb) => (delays.push(ms), after(ms, cb))
  return { periods: () => ticking.filter(t => t.isOn && t.ms < 1000).map(t => t.ms), delays }
}

const json = tree =>
  JSON.stringify(tree ?? null, (_, v) => (typeof v === 'function' ? 'fn' : v)).replace(/mels-better-cla(ude|wd)(-cli)?/g, 'NAME')

async function variant(scene, c) {
  for (const k of KNOBS) delete globalThis[k]
  Object.assign(globalThis, { THEME: c.theme, MAC: false, SCOUT: scout }, scene.globals?.(c))
  const E = await boot(pathToFileURL(path.join(OUT, BUNDLE)).href, new Map(Object.entries(scene.kept ?? {})))
  E.$.session.surfaces = async () => [c.surface]
  const resolve = E.$.ui.resolve
  E.$.ui.invalidate = () => {}
  E.$.ui.resolve = e => ({ ...resolve(e), Input: 'Input', Markdown: 'Markdown', Shader: 'Shader', Client: 'Client', Box: box })
  E.$.model.fork = async req => ({
    isAnswered: true,
    usage: {},
    // the second pair of eyes gets a note, a card its next steps, and Learn more the note's page
    text: req.prompt.includes('second pair of eyes') ? 'tag: Heads up\nnote: The backup job was switched off for the test and is still off.'
      : /^(next|cards|toasts)/.test(scene.name) ? '*Run the full test suite\nRead sync.ts again\nCommit the change'
      : 'The job is **still off**.',
  })
  E.$.command.list = async () => [{ name: 'review' }]
  E.$.prompt = { read: async () => ({ text: '', cursor: 0 }), fill: async () => ({ isFilled: true }), suggest: async () => ({ isShown: true }) }
  E.$.session.usage = async () => ({})
  E.timers = watchTimers(E.$.clock)
  E.replies = []
  const opened = (E.opened = [])
  const open = E.$.ui.open
  E.$.ui.open = async args => (opened.push(args), open(args))
  if (c.isPlain) {
    // Performance mode, as the person turns it on
    await run(E, 'better-clawd-settings', 'progress')
    await press(await openPane(E, c), 'flag-plain', c)
    E.panes.clear()
    // the turning on is not the scene's
    for (const said of [E.replies, opened, E.notices]) said.length = 0
  }
  if (scene.play) await scene.play(E)
  const tree = await scene.draw(E, c)
  await flush()
  // mobile draws as the desktop does, where a scene's mark tells the two apart
  const mark = typeof scene.mark === 'function' ? scene.mark(c) : scene.mark?.desktop !== undefined ? scene.mark.desktop : scene.mark
  const text = json({ drawn: tree, told: E.notices, opened, replies: E.replies })
  const name = `${scene.name} ${c.surface} ${c.cols} ${c.theme} ${c.isPlain ? 'plain' : 'fancy'}`
  // asked while recording: `check` names what a lost text changed, which a thrown mark would hide
  if (workerData.mode === 'record' && mark !== null && !HAS(mark)(tree)) throw new Error(`${name}: the drawing lacks "${mark}":\n${text.slice(0, 3000)}`)
  return [[name, text]]
}

// ---------- the run ----------

// every variant of one scene, as name and drawing: the work of one thread
async function drawings(scene, surfaces) {
  const out = []
  for (const surface of surfaces)
    for (const cols of scene.widths ?? [50, 84, 130])
      for (const theme of scene.themes ?? ['light', 'dark'])
        for (const isPlain of scene.plains ?? [false, true]) out.push(...(await variant(scene, { surface, cols, theme, isPlain })))
  return out
}

// a thread for each scene and surface, a few at a time: each module a variant loads stays in memory until its thread ends
function inThread({ scene, surface }) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { mode, scene: scene.name, surfaces: [surface] } })
    worker.once('message', out => {
      resolve(out)
      // the mod's timers would keep it alive
      void worker.terminate()
    })
    worker.once('error', reject)
    worker.once('exit', code => reject(new Error(`${scene.name}: the thread ended with ${code} and drew nothing`)))
  })
}

// the whole mod as one file: a fresh import of it then starts every file's module-wide values anew, which importing the
// compiled files one by one would not (only the first file of the graph would be loaded again)
function build() {
  fs.mkdirSync(OUT, { recursive: true })
  esbuild.buildSync({
    absWorkingDir: here,
    entryPoints: ['../../hooks/register.tsx'],
    outfile: `.golden/${BUNDLE}`,
    bundle: true,
    format: 'esm',
    target: 'es2022',
    jsx: 'transform',
    jsxFactory: 'h',
    alias: { 'claude-code': '../stub.mjs' },
    logLevel: 'error',
  })
}

async function main() {
  build()
  const fileOf = name => path.join(TREES, `${name.replaceAll(' ', '_')}.json`)
  const began = Date.now()
  const waiting = SCENES.flatMap(scene => (scene.surfaces ?? ['desktop']).map(surface => ({ scene, surface })))
  const trees = new Map()
  const inTurn = async () => {
    for (let job; (job = waiting.shift()); ) for (const [name, text] of await inThread(job)) trees.set(name, text)
  }
  try {
    await Promise.all(Array.from({ length: Math.min(8, os.availableParallelism()) }, inTurn))
  } finally {
    fs.rmSync(path.join(OUT, BUNDLE), { force: true })
  }
  const hashes = new Map([...trees].map(([name, text]) => [name, createHash('sha256').update(text).digest('hex')]))
  const recorded = new Map(fs.existsSync(HASHES) ? Object.entries(JSON.parse(fs.readFileSync(HASHES, 'utf8'))) : [])
  const took = `${Math.round((Date.now() - began) / 1000)} s`

  if (mode === 'record') {
    fs.mkdirSync(path.dirname(HASHES), { recursive: true })
    fs.writeFileSync(HASHES, JSON.stringify(Object.fromEntries([...hashes].sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + '\n')
    fs.mkdirSync(TREES, { recursive: true })
    for (const [name, text] of trees) fs.writeFileSync(fileOf(name), text)
    console.log(`recorded ${trees.size} drawings of ${SCENES.length} scenes in ${took}; ${hashes.size} in golden/hashes.json`)
  } else {
    const wanted = [...recorded.keys()]
    const changed = wanted.filter(name => hashes.has(name) && hashes.get(name) !== recorded.get(name))
    const missing = wanted.filter(name => !hashes.has(name))
    const extra = [...hashes.keys()].filter(name => !recorded.has(name))
    if (changed.length + missing.length + extra.length === 0 && wanted.length > 0) {
      console.log(`all ${wanted.length} drawings unchanged (${took})`)
    } else {
      for (const [word, names] of [['changed', changed], ['gone', missing], ['new', extra]]) for (const name of names) console.log(`${word}: ${name}`)
      const first = changed.find(name => fs.existsSync(fileOf(name)))
      if (first) {
        const [was, now] = [fs.readFileSync(fileOf(first), 'utf8'), trees.get(first)]
        let at = 0
        while (at < was.length && was[at] === now[at]) at++
        const around = text => text.slice(Math.max(0, at - 150), at + 150)
        console.log(`\nfirst difference, "${first}" at character ${at}:\n  recorded: ${around(was)}\n  now:      ${around(now)}`)
      } else if (changed.length > 0) console.log('\nno recorded trees in .golden/trees: run "record" on the old code to see the difference')
      console.log(`\n${changed.length} changed, ${missing.length} gone, ${extra.length} new of ${wanted.length} recorded (${took})`)
      process.exitCode = 1
    }
  }
}

if (isMainThread) await main()
else parentPort.postMessage(await drawings(SCENES.find(s => s.name === workerData.scene), workerData.surfaces))
