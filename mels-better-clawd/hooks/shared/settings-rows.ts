import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { NAME } from '../name'
import { live } from './live'
import { readWords } from './words'
import { getKnown, trialText } from './history'
import { AUTO, DEFAULT_TUNING, DUTIES, MODELS, EFFORTS, PACES, ROW_COUNTS, COUNTS, levelOf, modelOf } from './tuning'
import type { Flag, Duty } from './tuning'
import { hasOwnEffort } from './models'
import { tuned, setTuning } from './tuned'
import { withoutSaid } from './scout'
import { presetOf, PRESETS } from './view'
import type { Preset } from './view'
import { setProfile } from './view-hooks'
import { AUTOCLOSE, SOUNDS, NEXT_STEPS, PROMPT_BUTTONS, TIME_GUESS, holdChoices, setNextSteps, setChoice, forgetPast } from './choices'
import type { SettingsTab, ViewProfile } from '../../types'

// What a row of the settings window holds, and the window's tabs.

// one row of the window: a switch or the seconds a finished bar stays
export type SettingRow = {
  key: string
  title: string
  about: string
  // a switch, or the cells of a segmented control (`isLive` false draws them dim, `extra` widens the desktop's cells)
  isOn?: boolean
  press?: () => Promise<unknown>
  cells?: SegCell[]
  isLive?: boolean
  // the row belongs to the one above it: drawn in from the edge
  isUnder?: boolean
  // said in place of the line while `isLive` is false, where the row above does not make it plain
  waits?: string
  extra?: number
  // a control too wide to share its row with a line of words: the line goes under both
  isWide?: boolean
  // every value of a control whose cells show only the one held, and the row's line beside them, for a screen with lists
  choices?: { about: string; cells: SegCell[] }
}
// a segmented control's cell: its key, its label (`short` where the cells in a row have no room for it), whether it is the
// picked one, what a press does
export type SegCell = { key: string; label: string; short?: string; isPicked: boolean; pick: () => Promise<unknown> }
// `about`: a line under the head
export type Section = { head: string; about?: string; rows: SettingRow[] }

// the window's tabs, by the display profile a screen reads
export type Tabs = readonly (readonly [SettingsTab, string])[]
export const TABS: Record<'terminal' | 'app', Tabs> = {
  terminal: [['progress', 'Progress'], ['models', 'Models'], ['terminal', 'Terminal'], ['replies', 'Replies'], ['claude', 'Claude Code']],
  app: [['progress', 'Progress'], ['models', 'Models'], ['app', 'Desktop'], ['claude', 'Claude Code']],
}
// the tab to draw for the one held: a tab this window has not got (held from another screen) draws the first. The
// backdrop list is a page of the Desktop tab
export const shownTab = (tab: SettingsTab, tabs: Tabs): SettingsTab => (tabs.some(([id]) => id === (tab === 'backdrop' ? 'app' : tab)) ? tab : 'progress')
// the words of a pane without room for the tabs in full
export const SHORT_TABS: Record<string, string> = { progress: 'Bars', models: 'AI', terminal: 'CLI', replies: 'Replies', app: 'App', claude: 'Claude' }

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])

export const SETTINGS = 'settings'
// the seconds a finished bar stays that the window offers; /config takes any
const STAYS = [10, 30, 60]

// one pane, opened by a press or a command, so it is placed at any width; the engine draws its close control and
// Escape closes it. Inline on the terminal it asks room for two heads, up to six rows and the line between the sections
// (the Context bar row is the desktop's alone, so a sixth row is asked only where the desktop is drawn)
export async function openSettings($: EngineInterface, rows: 16 | 18) {
  if (await readWords($, await Promise.resolve().then(() => $.config.list()).catch(() => []))) await holdChoices($)
  return $.ui.open({ id: SETTINGS, title: 'Progress', focus: true, closeOnEscape: true, rows })
}

// the finer choices (tuning.ts). English, as the words table has no terms for them
async function setFlag($: EngineInterface, flag: Flag, isOn: boolean, redraw?: () => Promise<unknown>) {
  await setTuning($, { flags: { [flag]: isOn } })
  // set anew, so an app that keeps the picture it was given draws it the other way
  if (flag === 'motion' || flag === 'plain') await redraw?.()
  // what those looks said would stand still from here on
  if (!isOn && flag === 'stepLooks') await update($, plans, list => list.map(p => (p.scout ? { ...p, scout: { ...p.scout, left: {} } } : p)))
  if (!isOn && flag === 'agentLooks') await update($, plans, list => list.map(p => (p.agents ? { ...withoutSaid(p), ...(p.scout ? { scout: p.scout } : {}) } : p)))
}
export function flagRow($: EngineInterface, flag: Flag, title: string, about: string, isLive = true, redraw?: () => Promise<unknown>): SettingRow {
  return { key: `flag-${flag}`, title, about, isOn: tuned().flags[flag], isLive, press: () => setFlag($, flag, !tuned().flags[flag], redraw) }
}
export const pickRow = <T extends string | number>(key: string, title: string, about: string, list: readonly T[], held: T, label: (v: T) => string, pick: (v: T) => Promise<unknown>, more: Partial<SettingRow> = {}): SettingRow => ({ key, title, about, cells: list.map(v => ({ key: `${key}-${v}`, label: label(v), isPicked: v === held, pick: () => pick(v) })), extra: 1.15, ...more })
export const capital = (v: string) => v.charAt(0).toUpperCase() + v.slice(1)
const RECOMMENDED = 'Auto (recommended)'
const pickName = (v: string) => (v === 'auto' ? RECOMMENDED : v === 'xhigh' ? 'X-high' : capital(v))
const withShort = (r: SettingRow): SettingRow => ({ ...r, cells: r.cells?.map(c => (c.label === RECOMMENDED ? { ...c, short: 'Auto' } : c)) })

// Claude Code's own display settings the window offers, by their /config key. Nothing on permissions, models or updates:
// those stay in /config
const CLAUDE_ROWS: [head: string, keys: string[]][] = [
  ['Look', ['theme', 'outputStyle', 'timeFormat', 'reduceMotion', 'progressBar', 'prStatus']],
  ['Conversation', ['promptSuggestionEnabled', 'recap', 'autoScroll', 'copyOnSelect', 'autoCompact']],
  ['Notifications', ['notifChannel', 'inputNeededNotifEnabled', 'agentPushNotifEnabled']],
]

// `changed` hears of a value the engine took: our own config.set hook does not hear our own call
async function setClaude($: EngineInterface, key: string, value: boolean | string, changed: (key: string, value: boolean | string) => Promise<unknown>) {
  const set = await Promise.resolve()
    .then(() => $.config.set({ key, value }))
    .catch((err: unknown) => ({ deny: err instanceof Error ? err.message : String(err) }))
  if (set.deny) $.ui.toast(`${NAME}: ${set.deny}`)
  else await changed(key, value)
  await holdChoices($)
}

export async function claudeSections($: EngineInterface, changed: (key: string, value: boolean | string) => Promise<unknown>): Promise<Section[]> {
  const all = await Promise.resolve()
    .then(() => $.config.list())
    .catch(() => [])
  const rowOf = (key: string): SettingRow[] => {
    const row = all.find(x => x.key === key && !x.isLocked)
    if (!row) return []
    const about = row.description ?? ''
    if (row.kind === 'boolean') return [{ key: `claude-${key}`, title: row.label, about, isOn: row.value === true, press: () => setClaude($, key, row.value !== true, changed) }]
    const options = row.options ?? []
    if (row.kind !== 'choice' || options.length < 2) return []
    // a press moves to the next value: a list of eight has no room as cells
    const after = options[(options.indexOf(String(row.value)) + 1) % options.length] ?? ''
    return [{ key: `claude-${key}`, title: row.label, about: about || `Press for ${after}`, cells: [{ key: `claude-${key}-next`, label: String(row.value), isPicked: true, pick: () => setClaude($, key, after, changed) }], extra: 1.15, choices: { about, cells: [...new Set([...options, String(row.value)])].map(o => ({ key: `claude-${key}-${o}`, label: o, isPicked: o === String(row.value), pick: () => setClaude($, key, o, changed) })) } }]
  }
  const sections = CLAUDE_ROWS.map(([head, keys]): Section => ({ head, rows: keys.flatMap(rowOf) })).filter(s => s.rows.length > 0)
  const [first, ...rest] = sections
  return first ? [{ ...first, about: "Claude Code's own settings, for this computer" }, ...rest] : [{ head: 'Claude Code', about: 'This version offers none of its settings here', rows: [] }]
}

// the head, its line, and what is said while the feature is off
const DUTY_HEAD: Record<Duty, [string, string, string]> = {
  looks: ['Bar titles and time estimates', 'Many small requests: a bigger model or effort uses up more of your limit', 'Off: turn on Haiku titles and times in the Progress tab'],
  next: ['Next steps', 'Another model gets only the latest messages, and suggests worse', 'Off: turn on Next steps in the Replies tab'],
  know: ['You should know', 'The second look at a long task, and its Learn more', 'Off: turn on You should know in the Progress tab'],
  chat: ['Side chat', 'Answers /side. Another model gets only the latest messages, not the files read', 'Off: turn on Side chat in the Replies tab'],
  agent: ['Agents from Next steps', 'Do a suggested task in the background', 'Off: turn on Next steps and its buttons in the Replies tab'],
}
// what Auto stands for in this session
export function autoIs(duty: Duty): string {
  const level = levelOf(DEFAULT_TUNING, duty, live.sessionModel)
  const { model } = AUTO[duty]
  const name = model === 'session' ? "the session's model" : capital(model)
  return level !== null ? `${name} at ${level} effort` : duty === 'agent' ? name : `${name} and effort`
}
// what a picked effort does that its name does not say
export function effortNote(duty: Duty): string {
  const t = tuned()
  const { effort } = t.duties[duty]
  if (modelOf(t, duty) !== 'session') return effort === 'session' ? "None is named: the model runs at its own" : ''
  return duty === 'looks' || effort === 'auto' || effort === 'session' || hasOwnEffort(live.sessionModel) ? '' : 'On your session\'s model the first request then reads the whole conversation anew'
}
// the model and the effort of every request the mod makes
export function modelSections($: EngineInterface, duties: readonly Duty[] = DUTIES): Section[] {
  const t = tuned()
  const isLive: Record<Duty, boolean> = { looks: live.isGuessing, next: live.nextStepsMode !== 'off', know: live.isKnowOn, chat: t.flags.sideChat, agent: live.nextStepsMode !== 'off' && t.flags.nextActions }
  return duties.map(duty => {
    const [head, about, off] = DUTY_HEAD[duty]
    const held = t.duties[duty]
    return {
      head,
      about: isLive[duty] ? `Auto is ${autoIs(duty)}. ${about}` : off,
      rows: [
        withShort(pickRow(`model-${duty}`, 'Model', '', MODELS, held.model, pickName, model => setTuning($, { duties: { [duty]: { model } } }), { isWide: true, isLive: isLive[duty] })),
        ...(duty === 'agent' ? [] : [withShort(pickRow(`effort-${duty}`, 'Effort', effortNote(duty), EFFORTS, held.effort, pickName, effort => setTuning($, { duties: { [duty]: { effort } } }), { isWide: true, isLive: isLive[duty] }))]),
        ...(duty === 'looks'
          ? [
              pickRow('pace', 'How often', 'Calm asks half as often, Often almost twice', PACES, t.pace, capital, pace => setTuning($, { pace }), { isLive: live.isGuessing }),
              flagRow($, 'stepLooks', 'A look for each step', 'About twice the requests. Off, one judges them all', live.isGuessing),
              flagRow($, 'agentLooks', 'A look for each agent', 'Off, none of their prompts or messages is sent', live.isGuessing),
            ]
          : []),
      ],
    }
  })
}

// written to the settings as /config writes it; the mod then reloads with the new options, and the window stays open.
// A press while a set is on its way is dropped: the old window still shows the old value, and the engine takes the
// same value sent again as no change
let isSettingOption = false
async function setOption($: EngineInterface, field: 'twinkle' | 'doneBarSeconds' | 'minAnswerChars' | 'suggestSkills', value: boolean | number) {
  if (isSettingOption) return
  isSettingOption = true
  try {
    const once = () =>
      Promise.resolve()
        .then(() => $.config.set({ key: `${NAME}.${field}`, value }))
        .catch((err: unknown) => ({ deny: String(err) }))
    let set = await once()
    // the engine reads a plugin's /config rows off its list of loaded plugins, which a reload of that list (the plugin
    // sync just after a session starts, seen in a real terminal) leaves without them for a moment: refused as having
    // "no /config row", the set is tried again a little later before the refusal is shown
    for (let wait = 400; set.deny?.includes('no /config row') && wait <= 1600; wait *= 2) {
      await $.clock.sleep(wait)
      set = await once()
    }
    if (set.deny) $.ui.toast(`${NAME}: ${set.deny}`)
  } finally {
    isSettingOption = false
  }
}

// the bars and sounds, the same on every screen but for the rows `own` adds
export function progressSections(
  $: EngineInterface,
  t0: ReturnType<typeof tuned>,
  // `still`: what Performance mode's line names besides the bars and rows
  own: { looks: SettingRow[]; lists: SettingRow[]; still: string },
  redraw: () => Promise<unknown>,
): Section[] {
  const w = live.words
  const secs = Math.round(live.doneStaysMs / 1000)
  // /config takes any seconds: one the window has no cell for gets its own, picked
  const stays = STAYS.includes(secs) ? STAYS : [...STAYS, secs].sort((a, b) => a - b)
  const stayCells: SegCell[] = stays.map(n => ({ key: `stay-${n}`, label: w.secs.replace('{n}', String(n)), isPicked: n === secs, pick: () => setOption($, 'doneBarSeconds', n) }))
  return [
    {
      head: w.g1,
      rows: [
        flagRow($, 'plain', 'Performance mode', `No animations: plain bars and agent rows${own.still}`, true, redraw),
        { key: 'twinkle', title: w.fx, about: w.fxd, isOn: live.isTwinkling, isLive: !t0.flags.plain, waits: 'Waits while Performance mode is on', isUnder: true, press: () => setOption($, 'twinkle', !live.isTwinkling) },
        flagRow($, 'modelColors', 'Model colours', 'Bars and rows in the colour of their model'),
        flagRow($, 'askAmber', 'Amber on a question', 'The bar turns amber when an answer ends on one'),
        ...own.looks,
        ...(live.hasPromptButtons ? [{ key: PROMPT_BUTTONS, title: w.pb, about: w.pbd, isOn: live.isPromptButtonsOn, press: () => setChoice($, PROMPT_BUTTONS, !live.isPromptButtonsOn) }] : []),
        ...(live.isVoiceShown ? [{ ...flagRow($, 'voice', 'Voice button', 'Beside the send button', live.isPromptButtonsOn), isUnder: true }] : []),
      ],
    },
    {
      head: 'Steps and agents',
      rows: [
        ...own.lists,
        flagRow($, 'stepLine', 'Step at work', 'A line under the bar for the current step'),
        flagRow($, 'agentsBar', 'Agents bar', 'For agents that work outside a task list'),
        pickRow('rows', 'Most agent rows', 'Under one bar; the rest fold into one line', ROW_COUNTS, t0.rowCount, String, rowCount => setTuning($, { rowCount })),
      ],
    },
    {
      head: w.g2,
      rows: [
        { key: AUTOCLOSE, title: w.ac, about: w.acd, isOn: live.isAutoClose, press: () => setChoice($, AUTOCLOSE, !live.isAutoClose) },
        { key: 'stays', title: w.st, about: w.std, cells: stayCells, isLive: live.isAutoClose, isUnder: true },
        { key: 'sounds', title: w.sn, about: live.isRemote ? 'Over SSH: a notification' : w.snd, isOn: live.isSoundOn, press: () => setChoice($, SOUNDS, !live.isSoundOn) },
        { ...flagRow($, 'chimeAsk', 'Chime on a question', 'When Claude waits for you', live.isSoundOn), isUnder: true },
        { ...flagRow($, 'chimeDone', 'Chime on the finish', 'When a bar is done', live.isSoundOn), isUnder: true },
      ],
    },
    {
      head: 'Time estimates',
      rows: [
        { key: TIME_GUESS, title: 'Haiku titles and times', about: 'Small requests name the work and judge its time', isOn: live.isGuessing, press: () => setChoice($, TIME_GUESS, !live.isGuessing) },
        flagRow($, 'learn', 'Learn from past work', 'Keeps how long work took, on this computer'),
        { key: 'forget', title: 'What was learnt', about: `${getKnown().jobs.length} jobs${getKnown().small?.length ? `, ${getKnown().small?.length} small ones` : ''} and ${getKnown().agents.length} agents${trialText() ? `. ${trialText()}` : ''}`, cells: [{ key: 'forget-now', label: 'Forget', isPicked: false, pick: () => forgetPast($) }], isUnder: true, extra: 1.15 },
      ],
    },
  ]
}

// what is offered after an answer, and the chat beside the conversation
export function nextSections($: EngineInterface, t0: ReturnType<typeof tuned>): Section[] {
  const w = live.words
  const nextCells: SegCell[] = [
    { key: 'next-off', label: w.off, mode: 'off' as const },
    { key: 'next-terminal', label: w.term, mode: 'terminal' as const },
    { key: 'next-apps', label: 'Desktop', mode: 'apps' as const },
    { key: 'next-everywhere', label: w.every, mode: 'everywhere' as const },
  ].map(c => ({ key: c.key, label: c.label, isPicked: c.mode === live.nextStepsMode, pick: () => setNextSteps($, c.mode) }))
  const least = [40, 80, 200]
  const charCells: SegCell[] = (least.includes(live.minAnswerChars) ? least : [...least, live.minAnswerChars].sort((a, b) => a - b)).map(n => ({ key: `chars-${n}`, label: String(n), isPicked: n === live.minAnswerChars, pick: () => setOption($, 'minAnswerChars', n) }))
  const isLive = live.nextStepsMode !== 'off'
  const under = { isUnder: true, isLive }
  return [
    {
      head: 'Next steps and side chat',
      rows: [
        { key: NEXT_STEPS, title: w.ns, about: w.nsd, cells: nextCells, extra: 1.15 },
        { ...pickRow('count', 'How many', 'The most suggestions at once', COUNTS, t0.nextCount, String, nextCount => setTuning($, { nextCount })), ...under },
        { ...flagRow($, 'nextGhost', 'First one in the box', 'The first also stands dim in the message box'), ...under },
        { ...flagRow($, 'nextActions', 'Buttons on the card', 'Send, Copy, Give to an agent and more'), ...under },
        { key: 'skills', title: 'Suggest commands', about: 'A suggestion may be a slash command', isOn: live.isSuggestingSkills, press: () => setOption($, 'suggestSkills', !live.isSuggestingSkills), ...under },
        { key: 'chars', title: 'Shortest answer', about: 'Characters an answer needs to get next steps', cells: charCells, ...under },
        flagRow($, 'sideChat', 'Side chat', 'Ask about the conversation in a side pane: /side'),
      ],
    },
  ]
}

// one switch of a screen's display profile
export function displayFlag($: EngineInterface, key: 'terminal' | 'app', p: ViewProfile, field: 'failed' | 'notes' | 'notices' | 'time' | 'welcome' | 'tips' | 'status' | 'bars' | 'agents' | 'sudo', title: string, about: string): SettingRow {
  return { key: `${key}-${field}`, title, about, isOn: p[field], press: () => setProfile($, key, { [field]: !p[field] }) }
}

// the rows of a Display tab that both kinds of screen have, `talk` and `own` after those of their section. English, as the words table has no terms for them
export function displayRows($: EngineInterface, key: 'terminal' | 'app', p: ViewProfile, hasSudo: boolean, own: SettingRow[], talk: SettingRow[] = []): Section[] {
  const set = (change: Partial<ViewProfile>) => setProfile($, key, change)
  const flag = (field: Parameters<typeof displayFlag>[3], title: string, about: string) => displayFlag($, key, p, field, title, about)
  const picks = <F extends 'tools'>(field: F, list: [ViewProfile[F], string][]): SegCell[] =>
    list.map(([value, label]) => ({ key: `${key}-${field}-${value}`, label, isPicked: p[field] === value, pick: () => set({ [field]: value }) }))
  const preset = presetOf(p)
  const presets: SegCell[] = ([['clean', 'Clean'], ['balanced', 'Balanced'], ['full', 'Full']] as [Preset, string][]).map(([name, label]) => ({
    key: `${key}-preset-${name}`,
    label,
    isPicked: preset === name,
    pick: () => set(PRESETS[name]),
  }))
  return [
    {
      head: 'Conversation',
      rows: [
        { key: `${key}-preset`, title: 'Preset', about: preset === null ? 'Custom: the choices below' : 'Sets every choice below at once', cells: presets, extra: 1.15 },
        { key: `${key}-tools`, title: 'Tool calls', about: 'Compact hides the result of a call', cells: picks('tools', [['full', 'Full'], ['compact', 'Compact'], ['hidden', 'Hidden']]), extra: 1.15 },
        { ...flag('failed', 'Failed calls', 'Shown in full all the same'), isUnder: true, isLive: p.tools !== 'full', waits: 'Full shows them anyway' },
        flag('notes', 'Working notes', 'Messages between tool calls stay after the answer'),
        flag('notices', 'Task notices', 'Rows that report a background task'),
        ...talk,
      ],
    },
    {
      head: 'Around the conversation',
      rows: [
        flag('bars', 'Plan bars', 'Progress bars above the prompt'),
        flag('agents', 'Agent rows', 'A row for each subagent under its bar'),
        ...(hasSudo ? [flag('sudo', 'Sudo status', 'Whether sudo is granted, and the time left')] : []),
        ...own,
      ],
    },
  ]
}
