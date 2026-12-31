// "Give to an agent" on the desktop's card: the new agent's own panel, else the list of background tasks, else the mod's pane.
// The kit gives a started agent no id, so the press is played on the function itself
import { expect, test } from 'claude-code/testing'
import { openStarted } from '../../hooks/desktop/open-agent'
import { cardPresses } from '../../hooks/shared/next-card'

const TASKS = { content: [{ type: 'text', text: '{"views":[{"placement":"primary"}]}' }] }

// `shownAt`: the try the app shows the agent at; none, and it refuses every one
function app(shownAt: number | null, hasTasks: boolean) {
  const did: string[] = []
  let tries = 0
  const $ = {
    ui: {
      view: async ({ agentId }: { agentId: string }) => (did.push(`view ${agentId}`), ++tries === shownAt ? {} : { deny: 'no agent holds the id' }),
      open: async () => (did.push('own pane'), { isPlaced: true }),
      log: (text: string) => void (text.startsWith('mels-better-clawd:') && did.push('own pane')),
    },
    clock: { after: (_: number, then: () => void) => (then(), { cancel: () => {} }) },
    mcp: { call: async (_: string, __: string, args: { pane: string }) => (did.push(args.pane), hasTasks ? TASKS : { isError: true }) },
  }
  return { $: $ as never, did }
}

test('the app shows the new agent at once, and nothing else opens', async () => {
  const { $, did } = app(1, true)
  expect(await openStarted($, 'a7')).toBe(true)
  expect(did).toEqual(['view a7'])
})

test('an agent the app does not list yet is asked for again', async () => {
  const { $, did } = app(3, true)
  await openStarted($, 'a7')
  expect(did).toEqual(['view a7', 'view a7', 'view a7'])
})

test('refused, it opens the list of background tasks', async () => {
  const { $, did } = app(null, true)
  expect(await openStarted($, 'a7')).toBe(true)
  expect(did).toEqual(['view a7', 'view a7', 'view a7', 'tasks'])
})

test('with no list either, the pane of the mod is tried, and the person is told as well', async () => {
  const { $, did } = app(null, false)
  expect(await openStarted($, 'a7')).toBe(false)
  expect(did.slice(0, 4)).toEqual(['view a7', 'view a7', 'view a7', 'tasks'])
  expect(did).toContain('own pane')
})

test('pressed again while the first agent starts, it starts no second one', async () => {
  let spawns = 0
  let show = () => {}
  const $ = {
    ui: { toast: () => {} },
    store: { get: async () => undefined },
    session: { messages: async () => [] },
    agent: { spawn: async () => (spawns++, { agentId: 'a7' }) },
  }
  const act = { away: async () => {}, drop: async () => {}, toggle: async () => {}, more: async () => {} }
  // the card makes its presses anew at every drawing
  const press = () => cardPresses($ as never, act, () => true, () => new Promise<boolean>(done => (show = () => done(true)))).agent('Run the tests')
  const first = press()
  await press()
  for (let i = 0; i < 20; i++) await Promise.resolve()
  show()
  await first
  expect(spawns).toBe(1)
  const again = press()
  for (let i = 0; i < 20; i++) await Promise.resolve()
  show()
  await again
  expect(spawns).toBe(2)
})
