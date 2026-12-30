import type { EngineInterface } from 'claude-code'
import { live } from '../shared/live'
import { DESKTOP_TUNING } from './defaults'
import type { Duty, EffortPick, ModelPick } from '../shared/tuning'
import { tuned, setTuning } from '../shared/tuned'
import { AUTOCLOSE, SOUNDS, NEXT_STEPS, SHOULD_KNOW, TIME_GUESS, setChoice, setNextSteps } from '../shared/choices'
import { modelSections, capital } from '../shared/settings-rows'
import type { Section, SettingRow } from '../shared/settings-rows'

// What stands on each tab of the desktop's settings window: the rows the shared code makes, dealt into cards.

export type Action = { key: string; label: string; press: () => Promise<unknown> }
// `note`: what it waits for, or what waits for it
export type CardRow = SettingRow & { note?: string }
export type Card = {
  key: string
  title: string
  about?: string
  // beside the title: whether the feature is on, and a button
  state?: { text: string; isOn: boolean }
  action?: Action
  // a model and an effort, side by side; `advised` are the keys of the cells to recommend
  pair?: SettingRow[]
  advised?: readonly string[]
  // what is recommended, why, and the press that takes it (none while it is what is held)
  advice?: { text: string; why: string; use?: Action }
  notes?: string[]
  rows: CardRow[]
}
export type Page = { lead?: { text: string; action?: Action }; cards: Card[] }

type Place = { key: string; title: string; rows: readonly string[]; action?: Action }

// a row that does nothing while another is off, by their keys. The other one stands above it in the same card
const NEEDS: Record<string, string> = {
  stays: AUTOCLOSE,
  'flag-chimeAsk': SOUNDS,
  'flag-chimeDone': SOUNDS,
  count: NEXT_STEPS,
  'flag-nextActions': NEXT_STEPS,
  'flag-nextGhost': NEXT_STEPS,
  chars: NEXT_STEPS,
  skills: NEXT_STEPS,
}

const isRowOn = (r: SettingRow) => r.isOn ?? r.cells?.find(c => c.isPicked)?.key !== 'next-off'

// the rows into their cards, in the layout's order. A row it does not name goes into a last card, so none is ever lost
export function deal(sections: readonly Section[], places: readonly Place[]): Card[] {
  const all = sections.flatMap(s => s.rows)
  const byKey = new Map(all.map(r => [r.key, r]))
  const said = (r: SettingRow): CardRow => {
    const other = byKey.get(NEEDS[r.key] ?? '')
    if (other && !isRowOn(other)) return { ...r, isLive: false }
    // said once, on the row the others stand under
    if (!isRowOn(r) && all.some(x => NEEDS[x.key] === r.key)) return { ...r, note: 'Turn it on to use the dim settings below' }
    if (r.key === 'twinkle' && byKey.get('flag-plain')?.isOn) return { ...r, note: 'Waits while Performance mode is on' }
    if (r.isLive === false && r.waits && !NEEDS[r.key]) return { ...r, about: r.waits }
    return r
  }
  const placed = new Set(places.flatMap(p => p.rows))
  return [...places, { key: 'more', title: 'More', rows: all.filter(r => !placed.has(r.key)).map(r => r.key) }]
    .map(({ rows, ...card }) => ({ ...card, rows: rows.flatMap(k => byKey.get(k) ?? []).map(said) }))
    .filter(c => c.rows.length > 0)
}

export const progressPage = (sections: readonly Section[]): Page => ({
  cards: deal(sections, [
    { key: 'look', title: live.words.g1, rows: ['flag-plain', 'twinkle', 'flag-modelColors', 'flag-stepLine', 'flag-askAmber'] },
    { key: 'footer', title: 'Footer', rows: ['context', 'flag-cache'] },
    { key: 'agents', title: 'Agents', rows: ['flag-agentsBar', 'rows'] },
    { key: 'finished', title: 'Finished bars', rows: [AUTOCLOSE, 'stays'] },
    { key: 'sounds', title: 'Chimes', rows: [SOUNDS, 'flag-chimeAsk', 'flag-chimeDone'] },
    { key: 'times', title: 'Time estimates', rows: [TIME_GUESS, 'flag-learn', 'forget'] },
    { key: 'next', title: 'Suggestions after an answer', rows: [NEXT_STEPS, 'count', 'flag-nextGhost', 'flag-nextActions', 'skills', 'chars'] },
    { key: 'side', title: 'Side chat and notes', rows: ['flag-sideChat', SHOULD_KNOW] },
  ]),
})

export const appPage = (sections: readonly Section[]): Page => ({
  cards: deal(sections, [
    { key: 'preset', title: 'Preset', rows: ['app-preset'] },
    { key: 'talk', title: 'Conversation', rows: ['app-tools', 'app-failed', 'app-notes', 'app-notices'] },
    { key: 'bars', title: 'Bars and footer', rows: ['app-bars', 'app-agents', 'app-sudo'] },
    { key: 'backdrop', title: 'Backdrop', rows: ['app-backdrop', 'flag-motion'] },
  ]),
})

// a card a section, the way back on the first
export const backdropPage = (sections: readonly Section[], back: () => Promise<unknown>): Page => ({
  cards: sections.map((s, i) => ({ key: `backdrop-${i}`, title: s.head, rows: s.rows, ...(i === 0 ? { action: { key: 'backdrop-back', label: '‹ Back to Desktop', press: back } } : {}) })),
})

const claudeKeys = (...keys: string[]) => keys.map(k => `claude-${k}`)
export const claudePage = (sections: readonly Section[]): Page => {
  const cards = deal(sections, [
    { key: 'look', title: 'Look', rows: claudeKeys('theme', 'outputStyle', 'timeFormat', 'reduceMotion', 'progressBar', 'prStatus') },
    { key: 'talk', title: 'Conversation', rows: claudeKeys('promptSuggestionEnabled', 'recap', 'autoScroll', 'copyOnSelect', 'autoCompact') },
    { key: 'notices', title: 'Notifications', rows: claudeKeys('notifChannel', 'inputNeededNotifEnabled', 'agentPushNotifEnabled') },
  ])
  return { lead: { text: cards.length > 0 ? "Claude Code's own settings, for every screen of this computer" : 'This version of Claude Code offers none of its settings here' }, cards }
}

const HAS_IT_ALL = 'It has the whole conversation already, read from the prompt cache'
const ABOUT: Record<Duty, { title: string; about: string; why: string }> = {
  looks: { title: 'Bar titles and time estimates', about: 'Names the work and judges the time left', why: 'Many tiny requests, so the fastest and cheapest choice fits best' },
  know: { title: 'You should know', about: 'A second look at long tasks for what you might miss, and its Learn more', why: HAS_IT_ALL },
  chat: { title: 'Side chat', about: 'Answers your /side questions in the side pane', why: `${HAS_IT_ALL}, and a low effort answers sooner. On some models the first question then reads it all anew: pick Auto there` },
  next: { title: 'Next steps', about: 'Suggests what to send after an answer', why: HAS_IT_ALL },
  agent: { title: 'Agents from Next steps', about: 'Does a suggested task in the background. It takes a model alone', why: 'It does real work, so use the model you trust. Sonnet suits small, clear tasks' },
}
const ORDER: readonly Duty[] = ['looks', 'know', 'chat', 'next', 'agent']
const EFFORT_SAYS: Record<EffortPick, string> = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'X-high', max: 'Max' }

// what a pick costs that its name does not say
function notesOn(duty: Duty, model: ModelPick, effort: EffortPick): string[] {
  if (duty === 'agent') return []
  if (duty === 'looks') return model === 'haiku' && (effort === 'low' || effort === 'auto' || effort === 'medium') ? [] : ['Asked many times while a bar is at work: a bigger model or a high effort uses up more of your limit']
  if (model !== 'session') return [`${capital(model)} gets only the latest part of the conversation`]
  // the recommended effort says so in its reason: no warning stands beside a tick
  return effort === 'auto' || effort === DESKTOP_TUNING.duties[duty].effort ? [] : ['On some models, another effort than Auto makes the first request read the whole conversation anew']
}

// a card for every request the mod makes. `same` is the name of the session's own model in the lists, `hasNotes`
// whether this screen has the switch for You should know, which turns it off again
export function modelPage($: EngineInterface, same: string, hasNotes: boolean): Page {
  const t = tuned()
  const best = DESKTOP_TUNING
  const isNextOn = live.nextStepsMode !== 'off'
  const isOn: Record<Duty, boolean> = { looks: live.isGuessing, know: live.isKnowOn, chat: t.flags.sideChat, next: isNextOn, agent: isNextOn && t.flags.nextActions }
  const turnOn: Record<Duty, () => Promise<unknown>> = {
    looks: () => setChoice($, TIME_GUESS, true),
    know: () => setChoice($, SHOULD_KNOW, true),
    chat: () => setTuning($, { flags: { sideChat: true } }),
    next: () => setNextSteps($, 'everywhere'),
    agent: () => setTuning($, { flags: { nextActions: true } }),
  }
  const isBest = (duty: Duty) =>
    t.duties[duty].model === best.duties[duty].model && (duty === 'agent' || t.duties[duty].effort === best.duties[duty].effort) && (duty !== 'looks' || t.pace === best.pace)
  const cards = ORDER.map((duty): Card => {
    const rows = modelSections($, [duty])[0]?.rows ?? []
    const { model, effort } = best.duties[duty]
    const pair = rows
      .filter(r => r.key === `model-${duty}` || r.key === `effort-${duty}`)
      .map(r => ({ ...r, cells: r.cells?.map(c => (c.key === `model-${duty}-session` ? { ...c, label: same } : c)) }))
    const name = [model === 'session' ? same : capital(model), ...(duty === 'agent' ? [] : [EFFORT_SAYS[effort]]), ...(duty === 'looks' && t.pace !== best.pace ? [capital(best.pace)] : [])].join(' · ')
    const isWaiting = duty === 'agent' && !isNextOn
    return {
      key: duty,
      title: ABOUT[duty].title,
      about: ABOUT[duty].about,
      state: { text: isWaiting ? 'Needs Next steps' : isOn[duty] ? 'On' : 'Off', isOn: isOn[duty] },
      ...(isOn[duty] || isWaiting || (duty === 'know' && !hasNotes) ? {} : { action: { key: `on-${duty}`, label: 'Turn on', press: turnOn[duty] } }),
      pair,
      advised: [`model-${duty}-${model}`, `effort-${duty}-${effort}`, ...(duty === 'looks' ? [`pace-${best.pace}`] : [])],
      advice: isBest(duty)
        ? { text: '✓ Recommended', why: ABOUT[duty].why }
        : { text: `Recommended: ${name}`, why: ABOUT[duty].why, use: { key: `use-${duty}`, label: 'Use it', press: () => setTuning($, { duties: { [duty]: best.duties[duty] }, ...(duty === 'looks' ? { pace: best.pace } : {}) }) } },
      notes: notesOn(duty, t.duties[duty].model, t.duties[duty].effort),
      rows: rows.filter(r => r.key !== `model-${duty}` && r.key !== `effort-${duty}`),
    }
  })
  const others = ORDER.filter(d => !isBest(d)).length
  return {
    lead:
      others === 0
        ? { text: 'Every feature uses the recommended model and effort' }
        : {
            text: `${others} of ${ORDER.length} features ${others === 1 ? 'differs' : 'differ'} from what is recommended`,
            action: { key: 'use-all', label: 'Use recommended for all', press: () => setTuning($, { duties: best.duties, pace: best.pace }) },
          },
    cards,
  }
}

// the same without cards, for a surface that draws in characters
export const plainSections = (page: Page): Section[] => page.cards.map(c => ({ head: c.title, ...(c.about ? { about: c.about } : {}), rows: [...(c.pair ?? []), ...c.rows] }))
