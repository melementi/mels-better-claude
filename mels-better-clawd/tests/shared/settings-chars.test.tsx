import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { live } from '../../hooks/shared/live'
import { drawCharSettings } from '../../hooks/shared/settings-chars'
import { SHORT_TABS } from '../../hooks/shared/settings-rows'
import type { Section } from '../../hooks/shared/settings-rows'

// the window in characters is what a surface without pictures gets; only the terminal is one, so the drawn cases are the
// CLI mod's. The code is shared and edited here, so it is drawn here directly

let picked = 'opus'
// each mod names its own tabs
const TABS: typeof live.tabs = [['progress', 'Progress'], ['models', 'Models'], ['app', 'Desktop'], ['claude', 'Claude Code']]
let tree: unknown
const MODELS = ['haiku', 'sonnet', 'opus']
const sections = (): Section[] => [
  {
    head: 'Models',
    rows: [{ key: 'model', title: 'Looks', about: 'Which model looks', cells: MODELS.map(m => ({ key: `model-${m}`, label: `${m} model`, isPicked: m === picked, pick: async () => void (picked = m) })) }],
  },
]

async function draw($: Engine, on: On, bodyColumns: number) {
  on('ui.render', { component: 'Pane', requestId: 'chars' }, ($$, e) => {
    live.words = { enabled: 'On', disabled: 'Off' } as typeof live.words
    live.tabs = TABS
    return (tree = drawCharSettings($$, e, 'models', sections(), false))
  })
  return $.ui.mount({ plugin: 'mels-better-clawd', surface: 'desktop', component: 'Pane', requestId: 'chars', props: { title: 'x', isFocused: true, bodyColumns, placement: 'dock' }, viewport: { columns: 120, rows: 40, isFullscreen: true } } as never)
}
const buttons = async (ui: Awaited<ReturnType<typeof draw>>) => (await ui.findAll({ type: 'Button' })).map(b => [String(b.key), String(b.props.label)])

// a press on a Button a test's own hook drew is not routed by the kit: its handler is called as drawn
type Node = { key?: string; props?: { key?: string }; onPress?: () => unknown; children?: unknown }
const pressDrawn = async (node: unknown, key: string): Promise<boolean> => {
  if (Array.isArray(node)) {
    for (const n of node) if (await pressDrawn(n, key)) return true
    return false
  }
  const n = node as Node | null
  if (!n || typeof n !== 'object') return false
  if ((n.key ?? n.props?.key) === key && n.onPress) return (await n.onPress(), true)
  return pressDrawn(n.children ?? (n.props as { children?: unknown } | undefined)?.children, key)
}

test('a wide window names its tabs in full and shows every cell of a row', async ($, on) => {
  picked = 'opus'
  const all = await buttons(await draw($, on, 100))
  expect(all.filter(([k]) => k!.startsWith('tab-'))).toEqual(TABS.map(([id, label]) => [`tab-${id}`, label]))
  expect(all.filter(([k]) => k!.startsWith('model-')).map(([k]) => k)).toEqual(MODELS.map(m => `model-${m}`))
})

// with less room the longest name goes short first, then every one
for (const [cols, names] of [[39, TABS.map(([, label]) => label)], [34, ['Progress', 'Models', 'Desktop', 'Claude']], [30, TABS.map(([id, label]) => SHORT_TABS[id] ?? label)]] as const)
  test(`the tabs' names in ${cols} columns`, async ($, on) => {
    const all = await buttons(await draw($, on, cols))
    expect(all.filter(([k]) => k!.startsWith('tab-')).map(([, label]) => label)).toEqual([...names])
  })

test('a narrow window shows the picked cell alone, a press going on to the next', async ($, on) => {
  picked = 'opus'
  const ui = await draw($, on, 30)
  const all = await buttons(ui)
  expect(all.filter(([k]) => k!.startsWith('tab-'))).toEqual(TABS.map(([id, label]) => [`tab-${id}`, SHORT_TABS[id] ?? label]))
  expect(all.filter(([k]) => !k!.startsWith('tab-'))).toEqual([['cells-model-next', 'opus model ›']])
  expect(await pressDrawn(tree, 'cells-model-next')).toBe(true)
  expect(picked).toBe('haiku')
})
