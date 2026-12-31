import { atom, update, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { canFold, stripBudget } from './agent-view'
import { AUTOCLOSE, setChoice } from './choices'
import { live } from './live'
import { saveNow } from './saved'
import { openSide } from './side-chat'
import { TABS } from './settings-rows'
import { tuned } from './tuned'
import type { SettingsTab, ViewProfile } from '../../types'

// The slash commands: what each is registered as, and what the mod's own do.

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const isOpen = atom({ plugin: 'mels-better-clawd', key: 'isOpen' } as const, true)
const settingsTab = atom({ plugin: 'mels-better-clawd', key: 'settingsTab' } as const, 'progress' as SettingsTab)

// the screen that leads the session, with the settings tab that holds its profile; null with none attached
type Leading = () => Promise<{ profile: ViewProfile; tab: string } | null>

// the window of the screen that leads the session
const tabs = () => TABS[live.isTerminal ? 'terminal' : 'app']

// The name each command had before still runs it. Where another plugin holds the old name the engine refuses both, so
// the command is then registered without it
async function add($: EngineInterface, was: string, command: Parameters<EngineInterface['command']['register']>[0]) {
  await $.command.register({ ...command, aliases: [was] }).catch(() => $.command.register(command))
}

export async function registerCommands($: EngineInterface) {
  await add($, 'progress', { name: 'better-clawd', description: 'Show or hide the progress bars' })
  await add($, 'progress-clear', { name: 'better-clawd-clear', description: 'Remove all progress bars' })
  await add($, 'progress-agents', { name: 'better-clawd-fold', description: 'Fold or show the agent strips under the bars' })
  await add($, 'progress-autoclose', { name: 'better-clawd-autoclose', description: 'Turn on or off finished bars leaving on their own' })
  const words = tabs().map(([id]) => (id === 'app' ? 'desktop' : id))
  if (tabs() === TABS.app) words.push('backdrop')
  await add($, 'progress-settings', { name: 'better-clawd-settings', description: 'Open the display and progress settings', argumentHint: `[${words.join('|')}]` })
  await $.command.register({ name: 'side', description: 'Ask about this conversation in a side pane, apart from it', argumentHint: '[question]', immediate: true })
  await add($, 'mel-agents', { name: 'better-clawd-agents', description: 'List the agents, numbered' })
  await add($, 'mel-agent', { name: 'better-clawd-agent', description: 'Open the side pane of an agent: /better-clawd-agent <n>', argumentHint: '<n>' })
}

export async function toggleBars($: EngineInterface, leading: Leading) {
  if ((await read($, plans)).length === 0) return { text: 'No plan yet. A bar appears when Claude starts a task with several steps.' }
  const open = await read($, isOpen)
  await update($, isOpen, () => !open)

  const lead = await leading()
  if (!open && lead && !lead.profile.bars) return { text: `Plan bars are off for this screen: turn them on in /better-clawd-settings ${lead.tab}.` }
  return { text: open ? 'Progress bars hidden.' : 'Progress bars shown.' }
}

export async function foldStrips($: EngineInterface, leading: Leading) {
  const lead = await leading()
  if (lead && !lead.profile.agents) return { text: `Agent rows are off for this screen: turn them on in /better-clawd-settings ${lead.tab}. /better-clawd-agents lists the agents.` }
  const now = await $.clock.now()
  const list = await read($, plans)
  const foldable = new Set(list.filter(p => canFold(p, now, stripBudget(list.length))).map(p => p.id))
  if (foldable.size === 0) return { text: 'No agent strips to fold.' }
  const isFolding = list.some(p => foldable.has(p.id) && !p.isFolded)
  await update($, plans, all => all.map(p => (foldable.has(p.id) ? { ...p, isFolded: isFolding } : p)))

  return { text: isFolding ? 'Agent strips folded; /better-clawd-fold shows them again.' : 'Agent strips shown.' }
}

export async function toggleAutoClose($: EngineInterface) {
  await setChoice($, AUTOCLOSE, !live.isAutoClose)
  const s = Math.round(live.doneStaysMs / 1000)

  return {
    text: live.isAutoClose
      ? `Finished bars leave ${s} s after they finish; /better-clawd-autoclose keeps them.`
      : 'Finished bars stay until closed; /better-clawd-autoclose turns auto-close on.',
  }
}

// the words that name a tab of one of the two windows: one this window has not got opens the first tab
const OTHERS = ['terminal', 'replies', 'desktop', 'backdrops']
function tabNamed(word: string): SettingsTab | undefined {
  if ('backdrops'.startsWith(word) && tabs() === TABS.app) return 'backdrop'
  const own = tabs().find(([id, label]) => id === word || label.toLowerCase().startsWith(word))?.[0]
  return own ?? (word === 'app' || OTHERS.some(x => x.startsWith(word)) ? 'progress' : undefined)
}

export async function showSettings($: EngineInterface, args: string, open: () => ReturnType<EngineInterface['ui']['open']>) {
  // /better-clawd-settings models opens that tab; a word that names none keeps the last one
  const word = args.trim().toLowerCase()
  const named = word === '' ? undefined : tabNamed(word)
  if (named) await update($, settingsTab, () => named)
  // another plugin's ui.open hook may refuse it
  const opened = await open().catch((err: unknown) => (err instanceof Error ? err.message : String(err)))
  if (typeof opened === 'string') return { text: `Settings did not open: ${opened}` }

  return { text: opened.isPlaced ? 'Settings are open.' : `Settings wait for room: ${opened.reason}` }
}

export async function askAside($: EngineInterface, args: string) {
  if (!tuned().flags.sideChat) return { text: 'The side chat is off. Turn it on in /better-clawd-settings.' }
  // the answer is written in the pane: the command does not wait for it
  await openSide($)
  if (args.trim() !== '') $.clock.after(1, () => openSide($, args).catch(() => {}))
  return { text: 'Side chat is open.' }
}

export async function clearBars($: EngineInterface) {
  await update($, plans, () => [])
  await saveNow($)

  return { text: 'Progress bars removed.' }
}
