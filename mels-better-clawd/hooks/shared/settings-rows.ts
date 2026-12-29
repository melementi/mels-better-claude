import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { NAME } from '../name'
import { live } from './live'
import { FIGURE_SPACE } from './state'
import { readWords } from './words'
import { speedLabel } from './speed-meter'
import { getKnown, trialText } from './history'
import { DUTIES, MODELS, EFFORTS, PACES, ROW_COUNTS, COUNTS } from './tuning'
import type { Flag, Duty } from './tuning'
import { tuned, setTuning } from './tuned'
import { withoutSaid } from './scout'
import { presetOf, PRESETS } from './view'
import type { Preset } from './view'
import { setProfile } from './view-hooks'
import { AUTOCLOSE, SOUNDS, SPEED_SHOWN, NEXT_STEPS, PROMPT_BUTTONS, TIME_GUESS, holdChoices, setNextSteps, setChoice, forgetPast } from './choices'
import type { SettingsTab, Speed, ViewProfile } from '../../types'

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
  extra?: number
  // a control too wide to stand beside its title: it goes under the words
  isWide?: boolean
  // every value of a control whose cells show only the one held, and the row's line beside them, for a screen with lists
  choices?: { about: string; cells: SegCell[] }
}
// a segmented control's cell: its key, its label, whether it is the picked one, what a press does
export type SegCell = { key: string; label: string; isPicked: boolean; pick: () => Promise<unknown> }
export type Section = { head: string; rows: SettingRow[] }

// the tab to draw for the one held: a tab this window has not got (held from before the split) draws the first. The
// backdrop list is a page of the Desktop tab
export const shownTab = (tab: SettingsTab): SettingsTab => (live.tabs.some(([id]) => id === (tab === 'backdrop' ? 'app' : tab)) ? tab : 'progress')
// the words of a pane without room for the tabs in full
export const SHORT_TABS: Record<string, string> = { progress: 'Bars', models: 'AI', terminal: 'CLI', app: 'App', claude: 'Claude' }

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
const EFFORT_NAME: Record<string, string> = { auto: 'Auto', xhigh: 'X-high' }

// Claude Code's own display settings the window offers, by their /config key. Nothing on permissions, models or updates:
// those stay in /config
const CLAUDE_ROWS = ['theme', 'outputStyle', 'timeFormat', 'reduceMotion', 'promptSuggestionEnabled', 'recap', 'progressBar', 'prStatus', 'autoScroll', 'copyOnSelect', 'autoCompact', 'notifChannel', 'inputNeededNotifEnabled', 'agentPushNotifEnabled']

// `changed` hears of a value the engine took: our own config.set hook does not hear our own call
async function setClaude($: EngineInterface, key: string, value: boolean | string, changed: (key: string, value: boolean | string) => Promise<unknown>) {
  const set = await Promise.resolve()
    .then(() => $.config.set({ key, value }))
    .catch((err: unknown) => ({ deny: err instanceof Error ? err.message : String(err) }))
  if (set.deny) $.ui.toast(`${NAME}: ${set.deny}`)
  else await changed(key, value)
  await holdChoices($)
}

export async function claudeSections($: EngineInterface, changed: (key: string, value: boolean | string) => Promise<unknown>): Promise<{ head: string; rows: SettingRow[] }[]> {
  const all = await Promise.resolve()
    .then(() => $.config.list())
    .catch(() => [])
  const rows = CLAUDE_ROWS.flatMap((key): SettingRow[] => {
    const row = all.find(x => x.key === key && !x.isLocked)
    if (!row) return []
    const about = row.description ?? ''
    if (row.kind === 'boolean') return [{ key: `claude-${key}`, title: row.label, about, isOn: row.value === true, press: () => setClaude($, key, row.value !== true, changed) }]
    const options = row.options ?? []
    if (row.kind !== 'choice' || options.length < 2) return []
    // a press moves to the next value: a list of eight has no room as cells
    const after = options[(options.indexOf(String(row.value)) + 1) % options.length] ?? ''
    return [{ key: `claude-${key}`, title: row.label, about: about || `Press for ${after}`, cells: [{ key: `claude-${key}-next`, label: String(row.value), isPicked: true, pick: () => setClaude($, key, after, changed) }], extra: 1.15, choices: { about, cells: [...new Set([...options, String(row.value)])].map(o => ({ key: `claude-${key}-${o}`, label: o, isPicked: o === String(row.value), pick: () => setClaude($, key, o, changed) })) } }]
  })
  return [{ head: 'Claude Code, on every screen of this computer', rows }]
}

const DUTY_HEAD: Record<Duty, [string, string]> = {
  looks: ['Bar titles and time estimates', 'Many small requests with titles and times, never the conversation. Haiku at low effort is meant for this'],
  next: ['Next steps', 'Session reads the conversation from the prompt cache. Another model gets the latest of it as text'],
  know: ['You should know', 'The second look at a long task, and its Learn more'],
  chat: ['Side chat', 'Answers in the side pane'],
  agent: ['Agents from Next steps', 'The agent that Give to an agent starts. It takes a model alone'],
}
// the model and the effort of every request the mod makes
export function modelSections($: EngineInterface, duties: readonly Duty[] = DUTIES): { head: string; rows: SettingRow[] }[] {
  const t = tuned()
  const isLive: Record<Duty, boolean> = { looks: live.isGuessing, next: live.nextStepsMode !== 'off', know: live.isKnowOn, chat: t.flags.sideChat, agent: live.nextStepsMode !== 'off' && t.flags.nextActions }
  return duties.map(duty => {
    const [head, about] = DUTY_HEAD[duty]
    const held = t.duties[duty]
    return {
      head,
      rows: [
        pickRow(`model-${duty}`, 'Model', about, MODELS, held.model, capital, model => setTuning($, { duties: { [duty]: { model } } }), { isWide: true, isLive: isLive[duty] }),
        ...(duty === 'agent' ? [] : [pickRow(`effort-${duty}`, 'Effort', duty === 'looks' ? 'Auto leaves it to the model' : "Auto keeps the session's level. On some models another one makes the first request read the conversation anew", EFFORTS, held.effort, v => EFFORT_NAME[v] ?? capital(v), effort => setTuning($, { duties: { [duty]: { effort } } }), { isWide: true, isLive: isLive[duty] })]),
        ...(duty === 'looks'
          ? [
              pickRow('pace', 'How often', 'Calm asks half as often, Often about twice as often', PACES, t.pace, capital, pace => setTuning($, { pace }), { isLive: live.isGuessing }),
              flagRow($, 'stepLooks', 'A look for each step', 'A second opinion on every open step, at about twice the requests. Off, one request judges the whole list', live.isGuessing),
              flagRow($, 'agentLooks', 'A look for each agent', 'Titles and times of the agents. Off, none of their prompts or messages is sent', live.isGuessing),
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

// the first tab: this mod's bars, sounds and suggestions, the same on every screen but for the rows `own` adds
export function progressSections(
  $: EngineInterface,
  t0: ReturnType<typeof tuned>,
  s: Speed,
  isSpeedDrawn: boolean,
  screen: string,
  own: { footer: SettingRow[]; looks: SettingRow[] },
  redraw: () => Promise<unknown>,
): Section[] {
  const w = live.words
  const secs = Math.round(live.doneStaysMs / 1000)
  // /config takes any seconds: one the window has no cell for gets its own, picked
  const stays = STAYS.includes(secs) ? STAYS : [...STAYS, secs].sort((a, b) => a - b)
  const secsLabel = (n: number) => w.secs.replace('{n}', String(n))
  // the cells of the segmented controls: the seconds a finished bar stays, where next steps are suggested, how short an
  // answer gets none
  const stayCells: SegCell[] = stays.map(n => ({ key: `stay-${n}`, label: secsLabel(n), isPicked: n === secs, pick: () => setOption($, 'doneBarSeconds', n) }))
  const nextCells: SegCell[] = [
    { key: 'next-off', label: w.off, mode: 'off' as const },
    { key: 'next-terminal', label: w.term, mode: 'terminal' as const },
    { key: 'next-everywhere', label: live.nextModes.length > 2 ? w.every : w.enabled, mode: 'everywhere' as const },
  ].filter(c => live.nextModes.includes(c.mode)).map(c => ({ key: c.key, label: c.label, isPicked: c.mode === live.nextStepsMode, pick: () => setNextSteps($, c.mode) }))
  const least = [40, 80, 200]
  const charCells: SegCell[] = (least.includes(live.minAnswerChars) ? least : [...least, live.minAnswerChars].sort((a, b) => a - b)).map(n => ({ key: `chars-${n}`, label: String(n), isPicked: n === live.minAnswerChars, pick: () => setOption($, 'minAnswerChars', n) }))
  const isNextLive = live.nextStepsMode !== 'off'
  // the first tab: this mod's bars, sounds and suggestions, the same on every screen
  return [
    {
      head: w.g1,
      rows: [
        flagRow($, 'plain', 'Performance mode', `Turns off every animation of this mod: plain bars and agent rows${live.plainStill}. All of it works as before`, true, redraw),
        { key: 'twinkle', title: w.fx, about: w.fxd, isOn: live.isTwinkling, isLive: !t0.flags.plain, press: () => setOption($, 'twinkle', !live.isTwinkling) },
        ...(live.hasSpeed ? [{ key: 'speed', title: w.sp, about: isSpeedDrawn ? w.spd.replace('{v}', speedLabel(s).replaceAll(FIGURE_SPACE, '')) : `Off for this screen: see the ${screen} tab`, isOn: live.isSpeedShown, press: () => setChoice($, SPEED_SHOWN, !live.isSpeedShown) }] : []),
        ...own.footer,
        { key: TIME_GUESS, title: 'Haiku titles and time estimates', about: 'Each step and each agent has a small Haiku of its own that looks at it now and then (every 45 s to 3 min), apart from your conversation; off, the bars keep their own names and usual times', isOn: live.isGuessing, press: () => setChoice($, TIME_GUESS, !live.isGuessing) },
        ...own.looks,
        ...(live.hasPromptButtons ? [{ key: PROMPT_BUTTONS, title: w.pb, about: w.pbd, isOn: live.isPromptButtonsOn, press: () => setChoice($, PROMPT_BUTTONS, !live.isPromptButtonsOn) }] : []),
        ...(live.isVoiceShown ? [flagRow($, 'voice', 'Voice button', 'Beside the send button', live.isPromptButtonsOn)] : []),
        flagRow($, 'modelColors', 'Model colours', 'Bars and rows wear the colour of their model. Off, all wear one'),
        flagRow($, 'stepLine', 'Step at work', 'A line under the bar for what is worked on now'),
        flagRow($, 'agentsBar', 'Agents bar', 'A bar of their own for agents that work outside a task list'),
        pickRow('rows', 'Agent rows', 'The most under one bar; the rest fold into one line', ROW_COUNTS, t0.rowCount, String, rowCount => setTuning($, { rowCount })),
      ],
    },
    {
      head: w.g2,
      rows: [
        { key: AUTOCLOSE, title: w.ac, about: w.acd, isOn: live.isAutoClose, press: () => setChoice($, AUTOCLOSE, !live.isAutoClose) },
        { key: 'stays', title: w.st, about: w.std, cells: stayCells, isLive: live.isAutoClose },
        { key: 'sounds', title: w.sn, about: live.isRemote ? 'Over SSH: a notification' : w.snd, isOn: live.isSoundOn, press: () => setChoice($, SOUNDS, !live.isSoundOn) },
        flagRow($, 'chimeAsk', 'Chime on a question', 'When Claude waits for you', live.isSoundOn),
        flagRow($, 'chimeDone', 'Chime on the finish', 'When a bar is done', live.isSoundOn),
        flagRow($, 'askAmber', 'Amber on a question', 'A bar turns amber when an answer ends on a question'),
        flagRow($, 'learn', 'Learn from past work', 'Keeps how long jobs and agents took on this computer, for better estimates'),
        { key: 'forget', title: 'What was learnt', about: `${getKnown().jobs.length} jobs${getKnown().small?.length ? `, ${getKnown().small?.length} small ones` : ''} and ${getKnown().agents.length} agents${trialText() ? `. ${trialText()}` : ''}`, cells: [{ key: 'forget-now', label: 'Forget', isPicked: false, pick: () => forgetPast($) }], extra: 1.15 },
      ],
    },
    {
      head: 'Suggestions and questions',
      rows: [
        { key: NEXT_STEPS, title: w.ns, about: w.nsd, cells: nextCells, extra: 1.15 },
        pickRow('count', 'How many', 'The most suggestions on the card', COUNTS, t0.nextCount, String, nextCount => setTuning($, { nextCount }), { isLive: isNextLive }),
        flagRow($, 'nextActions', 'Buttons on the card', 'Send, Side chat, Add to box, Give to an agent, Copy, Remove, Other ideas', isNextLive),
        flagRow($, 'nextGhost', 'First one in the box', 'The first suggestion also stands dim in the message box', isNextLive),
        flagRow($, 'sideChat', 'Side chat', 'Ask about the conversation in a side pane, apart from it: /side'),
        { key: 'chars', title: 'Shortest answer', about: 'Characters an answer needs to get next steps', cells: charCells, isLive: isNextLive },
        { key: 'skills', title: 'Suggest commands', about: 'A next step may be a slash command', isOn: live.isSuggestingSkills, press: () => setOption($, 'suggestSkills', !live.isSuggestingSkills) },
      ],
    },
  ]
}

// one switch of a screen's display profile
export function displayFlag($: EngineInterface, key: 'terminal' | 'app', p: ViewProfile, field: 'failed' | 'notes' | 'notices' | 'time' | 'welcome' | 'tips' | 'status' | 'bars' | 'agents' | 'speed' | 'sudo', title: string, about: string): SettingRow {
  return { key: `${key}-${field}`, title, about, isOn: p[field], press: () => setProfile($, key, { [field]: !p[field] }) }
}

// the rows of a Display tab that both kinds of screen have, `own` after them. English, as the words table has no terms for them
export function displayRows($: EngineInterface, key: 'terminal' | 'app', p: ViewProfile, hasSudo: boolean, head: string, own: SettingRow[]): Section[] {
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
      head,
      rows: [
        { key: `${key}-preset`, title: 'Preset', about: preset === null ? 'Custom: the choices below' : 'Sets every choice below at once', cells: presets, extra: 1.15 },
        { key: `${key}-tools`, title: 'Tool calls', about: 'Compact keeps the call and hides its result', cells: picks('tools', [['full', 'Full'], ['compact', 'Compact'], ['hidden', 'Hidden']]), extra: 1.15 },
        flag('failed', 'Failed calls', 'Show a failed call even when calls are hidden'),
        flag('notes', 'Working notes', 'Keep messages written between tool calls after the answer'),
        flag('notices', 'Task notices', 'Rows that report a background task'),
      ],
    },
    {
      head: 'Around the conversation',
      rows: [
        flag('bars', 'Plan bars', 'Progress bars above the prompt'),
        flag('agents', 'Agent rows', 'A row for each subagent under its bar'),
        ...(live.hasSpeed ? [flag('speed', 'Speed figure', 'Tokens per second in the footer, while Speed is on')] : []),
        ...(hasSudo ? [flag('sudo', 'Sudo status', 'Whether sudo is granted, and the time left')] : []),
        ...own,
      ],
    },
  ]
}
