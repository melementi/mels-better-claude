// the values that several files of the mod change: an imported `let` cannot be assigned, so each is a field here
import type { Omarchy } from './colour'
import type { NextMode } from './next-card'
import type { Words } from './words'
import type { AgentDetail, Plan, SettingsTab } from '../../types'

export const live = {
  // whether this mod runs the session (runner.ts), with both installed; false until session.start says
  isRunner: false,
  // the session runs over SSH: the person's terminal is on another computer. Only the terminal mod ever sets it
  isRemote: false,
  // the Omarchy theme in use (colour.ts reads its colors.toml), null anywhere else
  omarchy: null as Omarchy | null,
  // the main loop's model as last read ('' before a first read)
  sessionModel: '',
  // the terminal's background is light
  isLight: false,
  // a bar twinkles only while Claude works on it; one waiting on the person or left open after the turn stands still
  isTurnLive: false,
  // when the turn's work began, while no list was made of it; 0 when there is none to tell (terminal/short-line.tsx sets it)
  leadFrom: 0,
  // whether a turn of the main loop was heard to start or end since the mod was loaded: until then the session's state says
  hasHeardTurn: false,
  // a permission dialog is up, whoever asks (session.state)
  isDialogUp: false,
  // whose calls were held as that dialog came up ('' the main loop's), and whether Claude Code says itself whom a dialog is for
  dialogOwners: new Set<string>(),
  hasClassicAsk: false,
  // the main loop waits on the person for something other than a permission dialog
  isAskingPerson: false,
  isSessionBusy: false,
  // when the wait now going on began; null while there is none (terminal/short-line.tsx sets it)
  waitFrom: null as number | null,
  // Claude Code's own Reduce motion: no twinkle and no glide, the rest as it is
  isMotionReduced: false,
  // the bars and agent records a /branch takes along, while the conversation is being swapped
  carried: null as { list: readonly Plan[]; details: Record<string, AgentDetail> } | null,
  // the twinkle option in /config (#23). Off, the fill stands still as reduce motion draws it, the flicker left out and
  // the wave's bands kept where they start, and the strips' dots and the terminal fill hold their middle brightness; the
  // clocks, the glides and the agents' status dots still move
  isTwinkling: true,
  // whether the main thread's last tool call this turn left the floor to the person, and a count of turn starts (a fork that outlives its turn is dropped)
  isHandedOver: false,
  // the app shows a next-step box of its own for this turn: the card stands aside. Only an app's mod sets it
  isBoxUp: false,
  turnSeq: 0,
  // whether the main turn now running (or the next one) was started by the person; true until a submit says otherwise
  submitByPerson: true,
  turnByPerson: true,
  // counts the agents' calls in flight that got no tool_use_id
  flightCount: 0,
  // the settings window's choices
  doneStaysMs: 30_000,
  minAnswerChars: 80,
  isSuggestingSkills: true,
  isAutoClose: true,
  isSoundOn: true,
  isSpeedShown: true,
  // the mod has the tokens-per-second figure: the terminal mod has it, this one does not
  hasSpeed: true,
  isContextShown: true,
  // the settings window's tabs, which differ between the two mods: register.tsx says them
  tabs: [] as [SettingsTab, string][],
  // what Performance mode's line names besides the bars and rows: only a mod with more to still says it
  plainStill: '',
  // next steps: where a suggestion is asked for (off, only with a terminal attached, any surface); the shortest answer that
  // gets some and the skills list are options of /config
  nextStepsMode: 'off' as NextMode,
  // the choices this mod offers of it: a mod that draws nothing in a terminal has only off and on
  nextModes: ['off', 'terminal', 'everywhere'] as readonly NextMode[],
  isPromptButtonsOn: true,
  // whether this mod has buttons beside the prompt at all: an app with a send button of its own needs none
  hasPromptButtons: true,
  // the side chat is drawn anew this often at most while an answer is written
  sideDrawMs: 250,
  isGuessing: true,
  isKnowOn: true,
  // the session has the `voice` command (checked at session start)
  isVoiceShown: false,
  // when the voice command was last looked for
  voiceCheckedAt: 0,
  // the session whose bars $.state holds, the only one the bars are saved under. A /clear or a /resume inside a
  // running app wipes the state and goes on under another id with no session.start; between session.end and the
  // new id the wiped state is nobody's, so endedSession keeps it from being saved over the session that ended
  shownSession: '',
  endedSession: '',
  // the language the window speaks and its words; words.ts gives the words their first value
  langCode: 'en',
  words: {} as Words,
}
