// where the app has something of its own, the mod gives way to it: the agent panel and the next-step box; what the side chat runs on, and
// what /context tells. Closing a pane is in regress.mjs, as this kit raises no ui.close
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const wait = (ms: number) => new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, n: number) => void }).setTimeout(r, ms))
const LONG = 'I changed the retry logic in sync.ts and added a test for the timeout case. All tests pass now.'
const WRAP_UP = 'mcp__ccd_turn__wrap_up'
const [AGENT, CONTEXT] = ['mels-better-clawd-agent', 'mels-better-clawd-context']

// what the app answers a request for one of its panes, as tried in it: opened, no window, a side chat
const SHOWN = { content: [{ type: 'text', text: 'Showing the pane.\n{"views":[{"placement":"primary"}],"open_panes":["plan"]}' }] }
const NO_WINDOW = { content: [{ type: 'text', text: "This session isn't open in any window right now.\n{\"views\":[],\"open_panes\":[]}" }] }
const SIDE_CHAT = { isError: true, content: [{ type: 'text', text: 'This session is a side chat' }] }

let viewed: unknown[] = []
let view: 'shown' | 'denied' | 'throws' = 'shown'
let opened: string[] = []
let forks: Record<string, unknown>[] = []
let suggests: string[] = []
let toasts: string[] = []
let reply = '*Run the tests\nRead sync.ts again'
let forkDelay = 0
let ran: Record<string, unknown> | 'throws' = {}
let usages: string[] = []
let breakdown: Record<string, unknown> | undefined
let kept = new Map<string, unknown>()
let panes: unknown[] = []
let appSays: typeof SHOWN | typeof SIDE_CHAT | 'throws' = SHOWN
let spawned = 'a1'
let agents: typeof ALPHA = []
let clock: ReturnType<typeof mock.clock>
const ALPHA = [{ id: 'a1', name: 'alpha', description: 'd', type: 'general-purpose', status: 'idle', model: 'claude-opus-5-6', tokenCount: 190_000, contextWindowSize: 200_000 }]

function engine(on: On, held: Record<string, unknown> = {}) {
  viewed = []
  panes = []
  appSays = SHOWN
  spawned = 'a1'
  agents = [...ALPHA]
  view = 'shown'
  opened = []
  forks = []
  suggests = []
  toasts = []
  reply = '*Run the tests\nRead sync.ts again'
  forkDelay = 0
  ran = { result: 'Shown in the next-step box.' }
  usages = []
  breakdown = undefined
  kept = new Map(Object.entries({ nextSteps: 'everywhere', ...held }))
  mock.env(on, {})
  clock = mock.clock(on, { now: 1_000_000 })
  on('store.get', (_, e) => ({ value: kept.get(e.key) }) as never)
  on('store.set', (_, e) => (kept.set(e.key, e.value), { value: undefined }) as never)
  on('store.keys', () => ({ value: [...kept.keys()] }) as never)
  on('command.register', () => ({ value: { command: 'x' } }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] as never }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => ({ value: ['desktop'] as never }))
  on('session.usage', (_, e) => {
    const detail = (e as { breakdown?: string }).breakdown
    usages.push(detail ?? 'plain')
    return { value: { context: { tokens: 100_000, window: 200_000, percent: 50, ...(detail && breakdown ? { breakdown } : {}) } } } as never
  })
  on('session.measure', () => ({ changed: [] }) as never)
  on('agent.list', () => ({ value: agents as never }))
  on('agent.spawn', () => ({ agentId: spawned, model: 'claude-opus-5-6' }) as never)
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'x' } }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('tool.call', () => {
    if (ran === 'throws') throw new Error('the app is gone')
    return ran as never
  })
  on('model.fork', async (_, e) => {
    forks.push(e as never)
    if (forkDelay) await wait(forkDelay)
    return { value: { isAnswered: true, text: reply, usage: {} } } as never
  })
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } as never }))
  on('prompt.suggest', (_, e) => (suggests.push(e.text), { isShown: true }) as never)
  on('ui.open', (_, e) => (opened.push(e.id), { value: { isPlaced: true } }) as never)
  on('ui.toast', (_, e) => (toasts.push(String((e as { text?: string }).text)), { value: undefined }) as never)
  on('mcp.call', (_, e) => {
    panes.push((e as { args?: { pane?: string } }).args?.pane)
    if (appSays === 'throws') throw new Error('no such server')
    return { value: appSays } as never
  })
  on('ui.view', (_, e) => {
    viewed.push(e.agentId)
    if (view === 'throws') throw new Error('no such call')
    return { value: view === 'shown' ? {} : { deny: 'the app did not switch' } } as never
  })
  on('ui.log', () => ({ value: undefined }) as never)
}
const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as never)
const begin = ($: Engine, turnId = 't1') => $.turn.start({ turnId, prompt: 'go' } as never)
const end = async ($: Engine) => {
  await $.turn.complete({ answer: LONG, reason: 'answer', turnId: 't1', durationMs: 5, isAborted: false } as never)
  await clock.advance(2)
  await wait(30)
}
const wrapUp = ($: Engine, input: Record<string, unknown>) => $.tool.call({ tool: WRAP_UP, tool_use_id: 'w1', recap: 'Done.', ...input } as never)
const band = ($: Engine, surface = 'desktop') =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns: 100 }, viewport: { columns: 100, rows: 40, isFullscreen: true } } as never)
const pane = ($: Engine, requestId: string) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Pane', requestId, props: { title: 'x', isFocused: true, bodyColumns: 80, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
type Ui = Awaited<ReturnType<typeof band>>
const keys = async (ui: Ui) => (await ui.findAll({ type: 'Button' })).map(b => String(b.key ?? ''))
const words = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('|')
const hasCard = async ($: Engine) => {
  const ui = await band($)
  const has = (await keys(ui)).includes('next-1')
  await ui.unmount()
  return has
}

// ---------- the agent panel ----------

for (const [how, opensOwn] of [['shown', false], ['denied', true], ['throws', true]] as const) {
  test(`a press on an agent asks the app for its panel (${how}): the mod's own pane ${opensOwn ? 'opens instead' : 'stays shut'}`, async ($, on) => {
    engine(on)
    view = how
    await start($)
    await $.agent.spawn({ prompt: 'p', description: 'Count files', subagentType: 'general-purpose' } as never)
    const row = await band($)
    await row.press({ key: 'agent-a1' })
    await row.unmount()
    expect([viewed, opened]).toEqual([['a1'], opensOwn ? [AGENT] : []])
    viewed = []
    opened = []
    const line = await pane($, CONTEXT)
    // the line reads as before: the model in its colour, the tokens and share in the colour of their level
    const texts = await line.findAll({ type: 'Text' })
    expect(texts.find(t => String(t.text).startsWith('● opus'))?.props.color).toBeTruthy()
    expect(texts.find(t => String(t.text) === 'alpha · 190k · 95%')?.props.color).toBe('red')
    await line.press({ key: 'agent-a1' })
    await line.unmount()
    expect([viewed, opened]).toEqual([['a1'], opensOwn ? [AGENT] : []])
  })
}

// ---------- the app's list of agents, and its Plan pane ----------

for (const [name, says, surface, asked, opensFirst] of [
  ['the app shows its list', SHOWN, 'desktop', ['tasks'], false],
  ['the session is in no window', NO_WINDOW, 'desktop', ['tasks'], true],
  ['the app refuses', SIDE_CHAT, 'desktop', ['tasks'], true],
  ['the app has no such call', 'throws', 'desktop', ['tasks'], true],
  ['a phone never opens a pane on the computer', SHOWN, 'mobile', [], true],
] as const) {
  test(`a press on "+N more agents": ${name}`, async ($, on) => {
    engine(on)
    appSays = says
    agents = Array.from({ length: 9 }, (_, i) => ({ ...ALPHA[0]!, id: `a${i + 1}`, name: `n${i + 1}`, status: 'running' }))
    await start($)
    for (const a of agents) {
      spawned = a.id
      await $.agent.spawn({ prompt: 'p', description: `Job ${a.id}`, subagentType: 'general-purpose' } as never)
    }
    const ui = await band($, surface)
    const all = await keys(ui)
    const shown = all.filter(k => k.startsWith('agent-')).map(k => k.slice(6))
    const more = all.find(k => k.startsWith('more-'))
    expect(more).toBeTruthy()
    await ui.press({ key: more! })
    expect(panes).toEqual([...asked])
    expect(viewed).toEqual(opensFirst ? [agents.find(a => !shown.includes(a.id))!.id] : [])
    await ui.unmount()
  })
}

test('the title of an approved plan opens the Plan pane, and says so where it did not; no other bar has it', async ($, on) => {
  engine(on)
  ran = { result: { plan: '# Rework the parser\n\n## Steps\n1. Read it\n2. Write it' } }
  await start($)
  await begin($)
  await $.tool.call({ tool: 'ExitPlanMode', plan: '# Rework the parser\n\n## Steps\n1. Read it\n2. Write it', tool_use_id: 'p1' } as never)
  const ui = await band($)
  expect((await ui.find({ key: 'plan-open' }))?.props.label).toBe('Rework the parser')
  await ui.press({ key: 'plan-open' })
  expect([panes, toasts]).toEqual([['plan'], []])
  for (const says of [NO_WINDOW, SIDE_CHAT, 'throws'] as const) {
    toasts = []
    appSays = says
    await ui.press({ key: 'plan-open' })
    expect(toasts).toHaveLength(1)
  }
  await ui.unmount()
  const phone = await band($, 'mobile')
  expect(await keys(phone)).not.toContain('plan-open')
  expect(await words(phone)).toContain('Rework the parser')
  await phone.unmount()
  // a list made with the task tools takes the plan's place, and is no plan
  ran = { result: {} }
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'Read it', activeForm: 'Reading', status: 'in_progress' }], tool_use_id: 't1' } as never)
  const other = await band($)
  expect(await keys(other)).not.toContain('plan-open')
  await other.unmount()
})

// ---------- the next-step box ----------

for (const [name, input] of [
  ['a question and actions', { ask: 'Commit it?', actions: [{ label: 'Commit' }] }],
  ['a question and steps', { ask: 'Go on?', steps: [{ text: 'Write the docs' }] }],
  ['actions sent as text', { ask: 'Commit it?', actions: '[{"label":"Commit"}]' }],
] as const) {
  test(`wrap_up with ${name}: no request, no card, no suggestion in the box`, async ($, on) => {
    engine(on)
    await start($)
    await begin($)
    await wrapUp($, input)
    // a call after it does not bring the card back
    ran = { result: {} }
    await $.tool.call({ tool: 'Read', file_path: '/x', tool_use_id: 'r1' } as never)
    await end($)
    expect([forks.length, suggests, await hasCard($)]).toEqual([0, [], false])
    // the next turn has none of it
    await begin($, 't2')
    await end($)
    expect([forks.length, await hasCard($)]).toEqual([1, true])
  })
}

for (const [name, input, answer] of [
  ['a recap alone', {}, { result: 'Nothing is pending, so the app draws no box' }],
  ['empty actions', { ask: ' ', actions: [], steps: '[]' }, { result: 'ok' }],
  ['a refusal', { ask: 'Commit it?' }, { deny: 'not now' }],
  ['a failure', { ask: 'Commit it?' }, { isError: true, result: 'bad input' }],
  ['a box the app did not draw', { ask: 'Commit it?' }, { result: 'The app draws no box for this call; the recap is the status.' }],
] as const) {
  test(`wrap_up with ${name}: the card may show`, async ($, on) => {
    engine(on)
    ran = { ...answer }
    await start($)
    await begin($)
    await wrapUp($, input).catch(() => {})
    await end($)
    expect([forks.length, await hasCard($)]).toEqual([1, true])
  })
}

test('no wrap_up at all, or a subagent\'s: the card may show', async ($, on) => {
  engine(on)
  await start($)
  await begin($)
  await wrapUp($, { ask: 'Commit it?', agentId: 'sub' })
  await end($)
  expect([forks.length, await hasCard($)]).toEqual([1, true])
})

test('a box that comes while the request is out: its answer is dropped', async ($, on) => {
  engine(on)
  forkDelay = 80
  await start($)
  await end($)
  expect(forks).toHaveLength(1)
  await wrapUp($, { ask: 'Commit it?', actions: [{ label: 'Commit' }] })
  await wait(120)
  expect([suggests, await hasCard($)]).toEqual([[], false])
})

test('a box that comes while the card is up takes its place, also in the message box', async ($, on) => {
  engine(on)
  await start($)
  await end($)
  expect(await hasCard($)).toBe(true)
  await wrapUp($, { ask: 'Commit it?', actions: [{ label: 'Commit' }] })
  expect(await hasCard($)).toBe(false)
  await $.prompt.suggest({ text: "the engine's own", origin: { kind: 'suggestion' } } as never)
  expect(suggests.at(-1)).toBe("the engine's own")
})

test('other ideas still out as a new turn starts bring back no card and no toast', async ($, on) => {
  engine(on)
  await start($)
  await end($)
  forkDelay = 80
  const ui = await band($)
  const more = ui.press({ key: 'next-more' })
  await wait(10)
  await begin($, 't2')
  await more
  await wait(120)
  await ui.unmount()
  expect([forks.length, toasts, await hasCard($)]).toEqual([2, [], false])
})

test('a reload in the middle of the turn still knows the box; a second call without one does not take it away', async ($, on) => {
  engine(on)
  await start($)
  await begin($)
  await wrapUp($, { ask: 'Commit it?', actions: [{ label: 'Commit' }] })
  ran = { isError: true, result: 'called twice' }
  await wrapUp($, { ask: 'Commit it?' }).catch(() => {})
  await start($)
  await end($)
  expect([forks.length, await hasCard($)]).toEqual([0, false])
})

// ---------- the side chat ----------

const chatPick = () => (kept.get('tuning') as { duties: { chat: unknown } }).duties.chat

test('low effort, the side chat\'s last default, becomes Auto once; what is picked after that stands', async ($, on) => {
  engine(on, { sideChatLow: true, tuning: { duties: { chat: { model: 'session', effort: 'low' } } } })
  await start($)
  expect(chatPick()).toEqual({ model: 'auto', effort: 'auto' })
  const ui = await pane($, 'settings')
  await ui.press({ key: 'tab-models' })
  await ui.select({ key: 'model-chat', value: 'model-chat-session' })
  await ui.select({ key: 'effort-chat', value: 'effort-chat-low' })
  await ui.unmount()
  await start($)
  expect(chatPick()).toEqual({ model: 'session', effort: 'low' })
})

test('the side chat\'s first default is read as Auto', async ($, on) => {
  engine(on, { tuning: { duties: { chat: { model: 'session', effort: 'auto' } } } })
  await start($)
  const ui = await pane($, 'settings')
  await ui.press({ key: 'tab-models' })
  expect((await ui.find({ key: 'model-chat' }))?.props.value).toBe('model-chat-auto')
  await ui.unmount()
})

test('no effort picked over low for the side chat stays none', async ($, on) => {
  engine(on, { sideChatLow: true, tuning: { duties: { chat: { model: 'session', effort: 'auto' } } } })
  await start($)
  expect(chatPick()).toEqual({ model: 'session', effort: 'session' })
})

test('another choice for the side chat is left alone', async ($, on) => {
  engine(on, { tuning: { duties: { chat: { model: 'haiku', effort: 'auto' } } } })
  await start($)
  expect((kept.get('tuning') as { duties: { chat: unknown } }).duties.chat).toEqual({ model: 'haiku', effort: 'auto' })
})

// ---------- what /context tells ----------

const BREAKDOWN = {
  categories: [
    { name: 'Messages', tokens: 90_000, color: 'suggestion', isDeferred: false, kind: 'used' },
    { name: 'MCP tools (deferred)', tokens: 40_000, color: 'inactive', isDeferred: true, kind: 'deferred' },
    { name: 'Free space', tokens: 100_000, color: 'promptBorder', isDeferred: false, kind: 'free' },
  ],
  totalTokens: 100_000, maxTokens: 200_000, rawMaxTokens: 200_000, autocompactSource: 'settings', percentage: 50, gridRows: [], model: 'claude-opus-5-6', modelLabel: 'Opus 5.6',
  memoryFiles: [{ path: 'CLAUDE.md', type: 'Project', tokens: 1200 }],
  mcpTools: Array.from({ length: 45 }, (_, i) => ({ name: `tool_${i}`, serverName: 'tracker', tokens: 100 + i, isLoaded: i === 0 })),
  agents: [], isAutoCompactEnabled: true, apiUsage: null,
}

test('the context figure opens the pane with what /context tells: estimates first, then the exact counts, no model asked', async ($, on) => {
  engine(on)
  breakdown = BREAKDOWN
  await start($)
  await $.session.measure({ context: { tokens: 100_000, window: 200_000, percent: 50 }, rateLimits: [] } as never)
  const footer = await $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'SessionMode', props: { modes: [] }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
  usages = []
  await footer.press({ key: 'context-figure' })
  await wait(20)
  expect(opened).toEqual([CONTEXT])
  expect(usages).toEqual(['summary', 'full'])
  expect(forks).toEqual([])
  const ui = await pane($, CONTEXT)
  const said = await words(ui)
  for (const text of ['100k / 200k (50%)', 'Opus 5.6', 'from your settings', 'Messages', '45.0%', 'Free space', 'Counted as /context counts it']) expect(said).toContain(text)
  // a list opens at a press, the heaviest first, and its end is counted
  expect(said).not.toContain('tool_44')
  await ui.press({ key: 'ctx-list-mcp' })
  const listed = await words(ui)
  expect(listed).toContain('tool_44|tracker, on demand')
  expect(listed).toContain('5 more')
  await ui.press({ key: 'ctx-list-mcp' })
  expect(await words(ui)).not.toContain('tool_44')
  usages = []
  await ui.press({ key: 'ctx-refresh' })
  expect(usages).toEqual(['summary', 'full'])
  await ui.unmount()
})
