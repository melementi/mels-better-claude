// the contract: the mod's value types and what it keeps in $.state. It takes no import

// a value kept under a shape tag, as the engine's atom option keeps it (a reload under another tag reads it as absent)
export type Shaped<T> = { shape: string; value: T }

export type StepStatus = 'pending' | 'active' | 'done' | 'error' | 'skipped'
export type PlanSubstep = { title: string; status: StepStatus }
// doneAt: when the step was finished, so a checkpoint can tell how long it took
// workedAt: the same moment on the bar's own clock, in ms of work since its start (hooks/shared/progress.ts)
// taskId: the terminal's task this step mirrors (TaskCreate/TaskUpdate name it)
// said: the seconds Claude said it would take, as it said them; about: its description, cut, secrets taken out
export type PlanStep = { title: string; status: StepStatus; substeps: PlanSubstep[]; doneAt?: number; taskId?: string; workedAt?: number; said?: number; about?: string }
export type PlanStage = { name: string; steps: PlanStep[] }
export type PlanState = 'running' | 'needs_input' | 'error' | 'done'
// one subagent shown as a state strip under a bar; depth 1 sits under its parent agent
export type AgentRun = {
  id: string
  title: string
  state: 'running' | 'waiting' | 'done' | 'error'
  tool: string
  startedAt: number
  endedAt: number | null
  depth: number
  // the model it runs on and its effort, as the engine resolved them
  model?: string
  effort?: string
  // from the detail record (hooks/shared/agents.ts): tool calls so far, tokens used, what kind of agent, its team
  steps?: number
  tokens?: number
  kind?: AgentDetail['kind']
  team?: string
  // the detail record's status: a teammate between turns is idle or waiting while its strip state reads done
  status?: AgentDetail['status']
  // the agent's own task list as done of total steps, from the detail's list; absent when it keeps none
  tasks?: { done: number; total: number }
  // from Haiku's looks (hooks/shared/scout.ts): a short title of its own, and the seconds it still needed as judged at that time
  short?: string
  told?: { s: number; at: number }
  // it stood waiting for the person at some time, so how long it ran says nothing of its work
  hasWaited?: boolean
}
// what Haiku last said of a bar (hooks/shared/scout.ts): a title for the job, what is being worked on and at which step (its key),
// and, by step key, the seconds each open one still needed and when that was said, on the bar's own clock (ms of work).
// `left` is what the step's own Haiku said, `whole` what the job's said of all of them.
// `job` and `steps`: the bar's own title and steps when it was named, as a bar carried on with others is another job
export type Told = Record<string, { s: number; at: number }>
export type Scout = { job: string; steps: string[]; title?: string; now?: { step: string; text: string }; left: Told; whole: Told }
// one tool call of an agent, for its timeline
export type ToolEntry = { tool: string; startedAt: number; endedAt: number | null; isError: boolean }
// everything the side pane shows of one agent; kept beside the strip, keyed by agent id
export type AgentDetail = {
  id: string
  kind: 'subagent' | 'teammate' | 'remote'
  name: string
  team?: string
  task: string
  // its latest progress summary
  label: string
  // tool calls of its own loop
  steps: number
  // input + output tokens, never going backwards
  tokens: number
  // cache read + creation, counted apart
  cacheTokens: number
  log: ToolEntry[]
  // when its first call began, which the log may no longer hold
  startedAt?: number
  messages: { from: 'main' | 'agent'; text: string; at: number }[]
  answer: string
  status: 'running' | 'idle' | 'waiting' | 'done' | 'failed'
  // when anything was last heard of the agent (a call, a turn end, a token change): a remote agent's staleness
  touchedAt: number
  // the agent's own task list (its TaskCreate/TaskUpdate/TodoWrite/update_plan calls); never the main bar's. Absent
  // when it keeps none, and in records saved before this field, which load as they were
  list?: Plan
}
export type Plan = {
  id: string
  title: string
  kind: 'plan' | 'todo'
  stages: PlanStage[]
  state: PlanState
  note: string | null
  startedAt: number
  // when the plan was finished; the pill then shows the time it took
  endedAt?: number | null
  agents?: AgentRun[]
  // when the current batch of agents all finished; their strips fold a few seconds later
  agentsDoneAt?: number | null
  // the person folded the bar's agent strips away (its ▾ button, /better-clawd-fold); the bar keeps one line
  isFolded?: boolean
  // the bar's clock: ms it stood still so far, and since when it does now (waiting on the person, between turns)
  pausedMs?: number
  pausedAt?: number | null
  // ms of the turn's work before its list was made: the bar's time counts it, no step's does
  lead?: number
  scout?: Scout
  // the main loop's model while the bar was last at work: its colour (hooks/shared/models.ts)
  model?: string
}

// the settings window's choices kept in the store: auto-close, the sounds and the rest; rev counts the changes
export type Prefs = { autoclose: boolean; sounds: boolean; contextShown?: boolean; nextSteps?: 'off' | 'terminal' | 'apps' | 'everywhere'; promptButtons?: boolean; timeGuess?: boolean; shouldKnow?: boolean; lang?: string; rev: number }

// the finer choices of the settings window (hooks/shared/tuning.ts): a model and an effort for each kind of request, and the
// switches of single features
export type DutyChoice = { model: 'auto' | 'session' | 'haiku' | 'sonnet' | 'opus' | 'fable'; effort: 'auto' | 'session' | 'low' | 'medium' | 'high' | 'xhigh' | 'max' }
export type Tuning = {
  // the version of what the choices mean (tuning.ts)
  v: 2
  // looks: the bars' titles and times; next: the Next steps card; know: You should know; chat: the side chat; agent: an
  // agent started from the card (it takes a model alone)
  duties: Record<'looks' | 'next' | 'know' | 'chat' | 'agent', DutyChoice>
  // how often the looks come
  pace: 'calm' | 'normal' | 'often'
  // the most suggestions on the card, and the most agent rows under one bar
  nextCount: number
  rowCount: number
  flags: Record<'stepLooks' | 'agentLooks' | 'learn' | 'askAmber' | 'chimeAsk' | 'chimeDone' | 'modelColors' | 'stepLine' | 'agentsBar' | 'sideChat' | 'nextGhost' | 'nextActions' | 'voice' | 'motion' | 'hideAppList' | 'appShortReplies' | 'cache' | 'plain' | 'listSteps' | 'shortLine' | 'visuals' | 'visualsLocal' | 'shortReplies' | 'foldReplies', boolean>
}
// the side chat (hooks/shared/side-chat.tsx): its questions and answers, never part of the conversation
// `about` is the note a question was asked about
export type SideTurn = { q: string; a: string; state: 'writing' | 'done' | 'failed'; about?: { tag: string; text: string } }

// what one kind of screen shows (hooks/shared/view.ts)
export type ViewProfile = {
  // tool calls: every row and result, the call's row without its result, or neither
  tools: 'full' | 'compact' | 'hidden'
  // a failed call shows even where calls are hidden
  failed: boolean
  // messages written between tool calls stay once the answer is in
  notes: boolean
  // rows that report a background task
  notices: boolean
  // the terminal's own chrome: the line that closes a turn, the logo and its notices, tips and hints, the status line
  time: boolean
  welcome: boolean
  tips: boolean
  status: boolean
  // this mod's own: the plan bars, the agent rows under them
  bars: boolean
  agents: boolean
  // the sudo figure, on a computer set up for it
  sudo: boolean
}
// the picture behind the desktop app's window (hooks/desktop/backdrops.ts)
// a picture's name, or `off`
export type BackdropName = string
export type ViewPrefs = { terminal: ViewProfile; app: ViewProfile; backdrop: BackdropName }

// a job or an agent that finished on this computer (hooks/shared/history.ts): its words, the seconds it took, an agent's model
// family (k), the seconds the words of a job's steps said (u), when it began (i). Of a step, the seconds Claude said (c). Of a
// job with such steps, what the bar would have said at its start without them (o) and with them (n)
export type Past = { t: string; s: number; k?: string; u?: number; i?: number; c?: number; o?: number; n?: number }
// passwordless sudo as last looked at (hooks/shared/sudo.ts); `left` is the time to its end as the footer words it
export type CacheFigure = { text: string; color?: 'success' | 'warning' | 'error' }
export type SudoState = { kind: 'off' } | { kind: 'standing' } | { kind: 'on'; left: string }

// `backdrop` is the picture list, opened from the Desktop tab
export type SettingsTab = 'progress' | 'models' | 'terminal' | 'replies' | 'app' | 'claude' | 'backdrop'

// a "You should know" note of the desktop (hooks/desktop/should-know.ts), and the explanation that opens under it
export type KnowNote = { tag: 'Heads up' | 'You should know'; text: string }
export type KnowPage = { note: string; body: string; state: 'loading' | 'ready' | 'failed'; isFolded?: boolean }

// the context window by category (hooks/desktop/context.ts): `isExact` once the token counts are in, estimates before
export type CtxItem = { name: string; tokens: number; note?: string }
export type CtxGroup = { key: string; title: string; tokens: number; count: number; items: CtxItem[] }
export type CtxBreakdown = {
  state: 'counting' | 'exact' | 'failed'
  model: string
  max: number
  compact: string
  rows: { name: string; tokens: number; color: string; kind: string }[]
  groups: CtxGroup[]
}

declare module 'claude-code' {
  interface PluginState {
    'mels-better-clawd': {
      plans: Plan[]
      isOpen: boolean
      // the main loop's model as last read; '' before a first read
      mainModel: string
      // bumped for a timed redraw: finished strips folding away, a glide drawn once more standing
      tick: number
      // the session's context as the engine last read it (tokens, window, percent) and its auto-compact window (limit); null before a first read
      context: { tokens?: number; window?: number; percent?: number; limit?: number } | null
      // the live agents' context rows as last read (hooks/desktop/context.ts CtxAgentRow); the Context pane draws them
      ctxAgents: { id: string; name: string; tokens: string; share: string; level: 'normal' | 'amber' | 'red'; model?: string }[]
      // the context by category, as /context counts it, for the Context pane; null while the pane is closed
      ctxBreakdown: CtxBreakdown | null
      // the lists of the Context pane that are open, by key
      ctxOpen: string[]
      // the app shows its own next-step box for the turn: kept here for a reload of the mod in the middle of it
      nativeBox: boolean
      // the task list Claude keeps now was kept from the app (hooks/desktop/app-list.ts)
      hasOwnList: boolean
      // the settings window's choices as this session holds them, counted so each change redraws the footer and the window
      prefs: Prefs | null
      // the finer choices as this session holds them; null before session start
      tuning: Tuning | null
      // the side chat's turns, oldest first
      sideChat: SideTurn[]
      // the next-steps card on show: the suggestions of the turn that just ended (first is Recommended); null when none is up
      // `open` is the text of the row whose actions show, `isBusy` while other ideas are asked for
      nextSteps: { items: { text: string; isRecommended: boolean }[]; turnId?: string; open?: string; isBusy?: boolean } | null
      // the "You should know" note on show, and its explanation once Learn more asked for it
      knowNote: KnowNote | null
      knowPage: KnowPage | null
      // per-agent detail records by agent id (hooks/shared/agents.ts); a value under another shape tag is declined on reload
      details: Shaped<Record<string, AgentDetail>>
      // the agent the side pane shows (hooks/shared/agent-pane.tsx); null before a row was opened
      paneAgent: string | null
      // the display profiles as this session holds them; null before session start
      view: ViewPrefs | null
      // null on a computer not set up for it, and before the first look
      sudo: SudoState | null
      // the desktop footer's prompt cache figure as last worded (hooks/shared/cache-figure.ts); null before the first response
      cache: CacheFigure | null
      // the line of a small job (hooks/terminal/short-line.tsx); null while there is none
      line: { title: string; activity: string; calls: number; seconds: number; range: string } | null
      // goes up when a picture is ready for a row drawn without it (hooks/terminal/drawings.tsx)
      drawn: number
      // the images pasted into the draft, by the number of their tag (hooks/terminal/pasted.tsx)
      pasted: { n: number; path: string | null; size: { width: number; height: number } | null; bytes: number }[]
      // assistant messages folded once their turn had its answer, by row id; kept with the conversation
      folded: string[]
      // whether the terminal shows its ctrl+o transcript
      expanded: boolean
      // the settings window's tab
      settingsTab: SettingsTab
    }
  }
}
