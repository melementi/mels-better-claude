// the settings window's choices: read at the session's start, kept in the store, held in $.state for the draws
import { atom, update, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { resetFork, asNextMode } from './next-card'
import type { NextMode } from './next-card'
import { asKnown, setKnown } from './history'
import { withoutSaid } from './scout'
import { hasVoiceCommand } from './prompt-buttons'
import { useLang } from './words'
import { live } from './live'
import { fromStore } from './saved'
import { looks, PAST } from './looks'
import type { NextStepsCard } from './state'
import type { Prefs } from '../../types'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const prefs = atom({ plugin: 'mels-better-clawd', key: 'prefs' } as const, null as Prefs | null)
const nextSteps = atom({ plugin: 'mels-better-clawd', key: 'nextSteps' } as const, null as NextStepsCard | null)

// auto-close is on until the person turns it off: a finished bar stays until it is closed when it is off. On, a finished bar leaves
// on its own doneStaysMs after it finished, once none of its agents is still at work; a failed bar or one waiting on
// the person stays until it is closed, since it still asks for attention. /progress-autoclose turns it on and off
// (kept in the store, so a new session keeps the choice); the seconds are the doneBarSeconds option in /config
export const AUTOCLOSE = 'autoclose'

// the settings window (the ⚙ in the footer, /progress-settings) turns auto-close, the sounds and the footer's
// figure on and off: each choice is kept in the store, as auto-close always was, and holds at once with no reload. The
// two options of /config (twinkle, doneBarSeconds) it sets the way the menu does, which reloads the mod
export const SOUNDS = 'sounds'
export const SPEED_SHOWN = 'speedShown'
export const CONTEXT_SHOWN = 'contextShown'
export const NEXT_STEPS = 'nextSteps'
export const PROMPT_BUTTONS = 'promptButtons'
export const TIME_GUESS = 'timeGuess'

// the desktop's "You should know" notes (should-know-card.tsx)
export const SHOULD_KNOW = 'shouldKnow'

// the choices are written to $.state with every change: the footer and the window draw them again, and a reload of the
// mod (an option set in the window) takes them back from there, even when the store cannot keep them (fromStore)
export async function holdChoices($: EngineInterface) {
  await update($, prefs, held => ({ autoclose: live.isAutoClose, sounds: live.isSoundOn, speedShown: live.isSpeedShown, contextShown: live.isContextShown, nextSteps: live.nextStepsMode, promptButtons: live.isPromptButtonsOn, timeGuess: live.isGuessing, shouldKnow: live.isKnowOn, lang: live.langCode, rev: (held?.rev ?? 0) + 1 }))
}

// the Next steps setting: kept in the store as the other choices are
export async function setNextSteps($: EngineInterface, mode: NextMode) {
  live.nextStepsMode = mode
  if (mode === 'off') {
    resetFork()
    await update($, nextSteps, () => null)
  }
  await holdChoices($)
  await Promise.resolve()
    .then(() => $.store.set(NEXT_STEPS, mode))
    .catch(() => {})
}

export async function setChoice($: EngineInterface, key: typeof AUTOCLOSE | typeof SOUNDS | typeof SPEED_SHOWN | typeof CONTEXT_SHOWN | typeof PROMPT_BUTTONS | typeof TIME_GUESS | typeof SHOULD_KNOW, isOn: boolean) {
  if (key === AUTOCLOSE) live.isAutoClose = isOn
  else if (key === PROMPT_BUTTONS) live.isPromptButtonsOn = isOn
  else if (key === TIME_GUESS) live.isGuessing = isOn
  else if (key === SHOULD_KNOW) live.isKnowOn = isOn
  else if (key === SOUNDS) live.isSoundOn = isOn
  else if (key === CONTEXT_SHOWN) live.isContextShown = isOn
  else live.isSpeedShown = isOn
  if (key === TIME_GUESS && !isOn) {
    looks.clear()
    await update($, plans, list => list.map(withoutSaid))
  }
  // drawn first, kept after: the store writes a file
  await holdChoices($)
  await Promise.resolve()
    .then(() => $.store.set(key, isOn))
    .catch(() => {})
}

// the choices at the session's start. The session's own first (an option set in the window reloads the mod), else the
// store's
export async function loadChoices($: EngineInterface) {
  const held = await read($, prefs)
  live.isAutoClose = held ? held.autoclose : (await fromStore($, AUTOCLOSE)) !== false
  live.isSoundOn = held ? held.sounds : (await fromStore($, SOUNDS)) !== false
  live.isSpeedShown = held ? held.speedShown : (await fromStore($, SPEED_SHOWN)) !== false
  live.isContextShown = held ? held.contextShown !== false : (await fromStore($, CONTEXT_SHOWN)) !== false
  const mode = asNextMode(held?.nextSteps ?? (held ? undefined : await fromStore($, NEXT_STEPS)))
  // a choice moved in from the time of one mod for both
  live.nextStepsMode = live.nextModes.includes(mode) ? mode : 'off'
  live.isPromptButtonsOn = held ? held.promptButtons !== false : (await fromStore($, PROMPT_BUTTONS)) !== false
  live.isGuessing = held ? held.timeGuess !== false : (await fromStore($, TIME_GUESS)) !== false
  const past = await fromStore($, PAST)
  setKnown(asKnown(past))
  // an older version kept the first words of the person's requests there
  if (past !== null && typeof past === 'object' && 'turns' in past) await $.store.set(PAST, asKnown(past)).catch(() => {})
  live.isKnowOn = held ? held.shouldKnow !== false : (await fromStore($, SHOULD_KNOW)) !== false
  live.isVoiceShown = live.hasPromptButtons && (await hasVoiceCommand($)) === true
  live.voiceCheckedAt = await $.clock.now()
  // the language too, as the session last read it; register.tsx reads it again
  if (held?.lang) useLang(held.lang)
  await holdChoices($)
}

// the settings window's Forget: what was learnt of past jobs and agents goes, here and in the store. An empty record and
// not a missing one: another open session that finds none writes back what it still holds (syncPast)
export async function forgetPast($: EngineInterface) {
  setKnown(asKnown(null))
  await Promise.resolve()
    .then(() => $.store.set(PAST, { jobs: [], agents: [] }))
    .catch(() => {})
  await holdChoices($)
  $.ui.toast('The times of past jobs and agents are forgotten')
}
