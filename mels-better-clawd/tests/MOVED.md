# Where each test case went

Sorted before the desktop mod lost its terminal code (Task 10), and carried out there. "Desktop repo" is `mels-better-clawd/`, "CLI repo" is
`mels-better-clawd-cli`. `tests/shared/` reaches the CLI repo through `scripts/sync-shared.mjs`. No case is dropped.

Task 10 deleted from the desktop repo what is marked "copied", and the terminal half of what is marked "cut in two"
(a `terminal:` case that ran in a loop over both surfaces left its `desktop:` run behind, and the context footer's
"terminal settings window" and prompt cache cases were renamed for what they still check). The tables name each case as
it was sorted. What was marked "copied" is about `hooks/terminal` or terminal-only drawing, or has a desktop twin.
New cases, not in the tables: `tests/shared/columns.test.ts` (3) and, in `tests/shared/tuning.test.tsx`, one for
`installPlugin`; `tests/shared/colour.test.ts` (the Omarchy colours) and `tests/shared/settings-chars.test.tsx` (the window in
characters, narrow and wide).

## Plugin tests (308: 188 shared, 91 desktop, 26 copied, 2 cut in two, 1 in two versions)

| File | Case | Where | Kind |
|---|---|---|---|
| agent-list.test.tsx | an agent with a list shows an N/M bar, one without keeps its row (terminal) | desktop `tests/agent-list.test.tsx`; CLI `tests/agent-list.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| agent-list.test.tsx | an agent with a list shows an N/M bar, one without keeps its row (desktop) | desktop `tests/agent-list.test.tsx` | desktop |
| agent-list.test.tsx | list updates move the bar | `tests/shared/agent-list.test.tsx` (both repos) | shared |
| agent-list.test.tsx | update_plan and TodoWrite also keep an agent list | `tests/shared/agent-list.test.tsx` (both repos) | shared |
| agent-list.test.tsx | the agent list never changes the main bar | `tests/shared/agent-list.test.tsx` (both repos) | shared |
| agent-list.test.tsx | the pane lists the agent steps | `tests/shared/agent-list.test.tsx` (both repos) | shared |
| agent-list.test.tsx | a record saved before the list field loads and draws as it did | `tests/shared/agent-list.test.tsx` (both repos) | shared |
| agents.test.ts | spawn records detail | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | tool calls count steps and log | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a failed tool call is logged as an error | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | the log keeps the last 12 calls and steps keep counting | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | turn end adds tokens and answer | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | live tokens from agent list | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | tokens never go backwards | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | killed agent settles | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | an agent that vanishes from the list is done | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a remote agent that is never listed is marked remote and left to its end | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | teammate grouped | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a teammate is recognised from the agent list too | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | idle teammate stays alive | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | SendMessage records messages on the target | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | messages keep the last 30 | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a remote agent nothing is heard of for 30 minutes is done | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a Workflow call that returns leaves its remote agents running until the stale cap | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a remote agent kept across a reload goes stale and polling stops | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a workflow agent whose tool call is heard is a subagent again | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a remote agent that is heard of stays within the stale cap | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a teammate reply at session.receive goes on its record, and is never consumed | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a teammate strip is named by its roster name | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a strip falls back from the name to the description, the type, then a word | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | escape sequences and control characters in an answer and a message are dropped | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | tokens are the sum of the agent usage when the list carries it | `tests/shared/agents.test.ts` (both repos) | shared |
| agents.test.ts | a record kept across a reload whose agent is no longer listed ends on the first look | `tests/shared/agents.test.ts` (both repos) | shared |
| context-footer.test.tsx | the desktop footer draws one chip: tokens against the window | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | the desktop footer holds no picture and no blank button | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | the mark and the dimming follow the threshold | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | terminal (fullscreen true) draws nothing new | desktop `tests/context-footer.test.tsx`; CLI `tests/context-footer.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| context-footer.test.tsx | terminal (fullscreen false) draws nothing new | desktop `tests/context-footer.test.tsx`; CLI `tests/context-footer.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| context-footer.test.tsx | mobile (fullscreen true) draws nothing new | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | contextShown off: the desktop footer draws no figure | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | the settings window has a Context bar row, on by default | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | window unknown: tokens only | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | nothing read yet: no figure, no crash | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | session start reads the plain usage, without a breakdown | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | pressing the figure opens the context pane | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | the terminal settings window has no Context bar row; the desktop one has | desktop `tests/context-footer.test.tsx`; CLI `tests/context-footer.test.tsx` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| context-footer.test.tsx | the figure is measured against the auto-compact window, and follows a change of it | desktop `tests/context-footer.test.tsx` | desktop |
| context-footer.test.tsx | a terminal session never asks for the breakdown | desktop `tests/context-footer.test.tsx`; CLI `tests/context-footer.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| context-footer.test.tsx | the prompt cache figure is worded and coloured as the status line | `tests/shared/context-footer.test.tsx` (both repos) | shared |
| context-footer.test.tsx | the desktop footer shows the prompt cache and counts it down; the terminal does not; its switch hides it | desktop `tests/context-footer.test.tsx`; CLI `tests/context-footer.test.tsx` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| context-pane.test.tsx | pane shows the session line | desktop `tests/context-pane.test.tsx` | desktop |
| context-pane.test.tsx | pane lists live agents with tokens and share, not finished ones | desktop `tests/context-pane.test.tsx` | desktop |
| context-pane.test.tsx | agent without a window shows tokens only | desktop `tests/context-pane.test.tsx` | desktop |
| context-pane.test.tsx | session without a window shows tokens only | desktop `tests/context-pane.test.tsx` | desktop |
| context-pane.test.tsx | an open pane follows the agents while the main reading is steady | desktop `tests/context-pane.test.tsx` | desktop |
| context.test.ts | ctxLevel thresholds: normal < 70, amber 70-89, red >= 90 | desktop `tests/context.test.ts` | desktop |
| context.test.ts | formatTokens: as is, whole k, one-decimal M | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxFigure: window and tokens known | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxFigure: percent absent is computed and clamped | desktop `tests/context.test.ts` | desktop |
| context.test.ts | the auto-compact window is the measure, not the model window | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxFigure: window unknown shows tokens only, no bar | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxFigure: window known, no tokens: empty bar, no figure | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxFigure: neither | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxAgentRows: live agents only, name fallback, share | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxMainLine | desktop `tests/context.test.ts` | desktop |
| context.test.ts | ctxAgentRows lists idle agents too (teammates between turns hold context) | desktop `tests/context.test.ts` | desktop |
| context.test.ts | formatTokens never reads 1000k: from 999_500 up it is the M form | desktop `tests/context.test.ts` | desktop |
| context.test.ts | non-finite or negative tokens and window are absent | desktop `tests/context.test.ts` | desktop |
| fixes.test.tsx | a terminal that hides agent rows is sent no frame of one | desktop `tests/fixes.test.tsx`; CLI `tests/fixes.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| fixes.test.tsx | an approved call stops saying it needs approval while it runs | desktop `tests/fixes.test.tsx` | desktop |
| fixes.test.tsx | a plan put before the person turns the open bar amber until it is answered | desktop `tests/fixes.test.tsx` | desktop |
| fixes.test.tsx | agent rows that change every second do not write the store | `tests/shared/fixes.test.tsx` (both repos) | shared |
| fixes.test.tsx | a terminal with nothing set shows an agent row with its own task progress | desktop `tests/fixes.test.tsx`; CLI `tests/fixes.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| models.test.tsx | the family of an id, an alias, a name; null for none | `tests/shared/models.test.tsx` (both repos) | shared |
| models.test.tsx | a bar at work wears opus's colour | desktop `tests/models.test.tsx` | desktop |
| models.test.tsx | a bar at work wears sonnet's colour | desktop `tests/models.test.tsx` | desktop |
| models.test.tsx | a bar at work wears haiku's colour | desktop `tests/models.test.tsx` | desktop |
| models.test.tsx | a bar at work wears fable's colour | desktop `tests/models.test.tsx` | desktop |
| models.test.tsx | a finished bar keeps the colour of the model it was worked on with; the next one takes the new model | desktop `tests/models.test.tsx` | desktop |
| next-card.test.tsx | an eligible turn end makes one fork, no effort, a card of three rows with #1 Recommended | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | the card draws below the bars, on terminal and desktop | `tests/shared/next-card.test.tsx` (both repos), now "the card draws below the bars" | shared |
| next-card.test.tsx | mode off: no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | terminal mode with only the desktop attached: no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | everywhere mode with only the desktop attached: fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a live agent blocks the fork, an idle one does not | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | last tool mcp__ccd_turn__wrap_up blocks the fork; a new turn clears it | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | last tool AskUserQuestion blocks the fork; a new turn clears it | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a short answer, an aborted turn and an agent turn: no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | headless: no surfaces, no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | fork answer {"isAnswered":true,"text":"NONE"}: no card, no failure | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | fork answer {"isAnswered":false,"reason":"api-error"}: no card, no failure | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | fork answer {"isAnswered":true,"text":"Next:\n\n"}: no card, no failure | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | fork answer "throw": no card, no failure | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | one turn end during a fork makes exactly one fork call | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | the commands list is sent; a /command not in the session is dropped | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | key 1 on an empty prompt drafts suggestion 1 and does not submit | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a press with text already in the box takes nothing | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | key 0 dismisses the card; a new turn also hides it | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | the engine's own suggestion is rewritten to #1 while the card is up | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a suggestion is cleaned of escape sequences before it is drawn | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a choice the store holds in no known word: the default, off | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a fork that resolves after a session switch draws no card and suggests nothing | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | session.start resets the last tool and the fork flag | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | session.end resets the last tool | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | an agent turn start does not reset the last main tool: no fork after AskUserQuestion | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | an agent turn start leaves the card up | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | an agent turn start does not drop a fork in flight | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a pending agent blocks the fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn that began as scheduled-trigger makes no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn that began as task-notification makes no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn that began as peer makes no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn the person started (composer) makes a fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn the person started (bridge) makes a fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn the person started (slack-ping) makes a fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn the person started (sdk) makes a fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a turn the person started (plugin) makes a fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | an sdk turn with no surface attached makes no fork | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | a scheduled turn after a person turn makes no fork; the next person turn does | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-card.test.tsx | another plugin's suggestion is left alone while the card is up | `tests/shared/next-card.test.tsx` (both repos) | shared |
| next-steps.test.ts | parseSuggestions: NONE and empty give nothing | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | parseSuggestions: at most 3, first recommended when none flagged | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | parseSuggestions: exact duplicates dropped | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | parseSuggestions: * item moves first and is the only recommended | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | parseSuggestions: slash commands need the session to have them | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | sanitize: strips escapes, hidden, bidi and tag characters, keeps normal unicode | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | commandsList: cuts at the cap on a whole entry | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | askedQuestion: last non-empty line ends with ? | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | sanitize keeps joiners, variation selectors and RTL text | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | parseSuggestions strips list markers and drops prefaces | `tests/shared/next-steps.test.ts` (both repos) | shared |
| next-steps.test.ts | forkPrompt: lean, no embedded answer, commands only when given | `tests/shared/next-steps.test.ts` (both repos) | shared |
| pane.test.tsx | press opens pane for that agent (desktop) | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | press opens pane for that agent (terminal) | desktop `tests/pane.test.tsx`; CLI `tests/pane.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| pane.test.tsx | press opens pane for that agent (mobile) | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | a team header opens its first teammate | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | pane shows timeline and tokens (terminal) | desktop `tests/pane.test.tsx`; CLI `tests/pane.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| pane.test.tsx | pane shows timeline and tokens (desktop) | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | pane shows timeline and tokens (mobile) | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | the pane follows the agent live and stays open after it ends | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | a teammate pane shows the messages | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | /agents lists numbered | `tests/shared/pane.test.tsx` (both repos) | shared |
| pane.test.tsx | /agents lists every agent beyond the row budget | `tests/shared/pane.test.tsx` (both repos) | shared |
| pane.test.tsx | /agent 2 opens the second | `tests/shared/pane.test.tsx` (both repos) | shared |
| pane.test.tsx | folded agent still opens | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | an agent whose strip a later batch cleared still opens, after the newer ones | `tests/shared/pane.test.tsx` (both repos) | shared |
| pane.test.tsx | remote agent shows no-detail line | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | no agents: /agents and /agent say so | `tests/shared/pane.test.tsx` (both repos) | shared |
| pane.test.tsx | only mel-agents and mel-agent are registered | `tests/shared/pane.test.tsx` (both repos) | shared |
| pane.test.tsx | a row's number is the n that /mel-agent opens, with two bars (terminal) | desktop `tests/pane.test.tsx`; CLI `tests/pane.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| pane.test.tsx | a row's number is the n that /mel-agent opens, with two bars (desktop) | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | the desktop row Button covers the row and is never wider, or its blank label ends in an ellipsis over the row | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | a terminal row has no Button over its cells and the number is the press | desktop `tests/pane.test.tsx`; CLI `tests/pane.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| pane.test.tsx | on the terminal main screen a row has no Button and its number is dim text | desktop `tests/pane.test.tsx`; CLI `tests/pane.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| pane.test.tsx | the pane shows the last 12 calls and counts the earlier ones | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | once done the pane puts the answer before the timeline | desktop `tests/pane.test.tsx` | desktop |
| pane.test.tsx | a loop heard from a remote agent shows its detail in the pane | desktop `tests/pane.test.tsx` | desktop |
| progress.test.tsx | a step is as long as its words say, so equal steps are not equal shares | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | the share grows with time inside a step and never reaches the end by itself | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | steps that run long push the time left up; a guess of Haiku moves it | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | waiting is not work: the clock stands and goes on | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | it never goes back, and the marks go with it | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | other bars go by their count, with no time | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | the words of the time left | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | the minutes shown change only once the estimate is well past them | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | each item has a Haiku of its own: the job, the step at work, the agents, then the steps to come | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | Haiku is told what names the work, never a command or a whole address | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | an agent goes by time: it grows, never ends by itself, and is whole once it ended | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | the agents bar is as far as its agents, and ends with the last of them | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | a step ends no sooner than the agents at work under it | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | by default one look judges the whole list | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | Haiku looks once a list has stood, again when a step ends and now and then, with nothing of the conversation | desktop `tests/progress.test.tsx` | desktop |
| progress.test.tsx | a failed call leaves the bar on the words of its steps and is not repeated at once | desktop `tests/progress.test.tsx` | desktop |
| progress.test.tsx | switched off, no call is made | desktop `tests/progress.test.tsx` | desktop |
| progress.test.tsx | the percent moves by itself while Claude works, and stands once the turn is over | desktop `tests/progress.test.tsx` | desktop |
| progress.test.tsx | a finished bar that goes on leaves out the time it stood finished, and starts below its 100 % | desktop `tests/progress.test.tsx` | desktop |
| progress.test.tsx | a new list under the same name does not keep the old title | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | of a long list the steps to come are asked about, with the latest finished ones | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | a title has no mark that turns the writing and no half character; a query stays out of what is told | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | what looks like a secret is taken out of what Haiku is told; plain words stay | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | finished jobs and agents teach the next estimates; a store of any shape is read | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | the job says how much there is in all, each step its part of it | `tests/shared/progress.test.tsx` (both repos) | shared |
| progress.test.tsx | an agent is looked at by one of its own, a few at a time | `tests/shared/progress.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | a submit that fails puts the draft back in the box and logs | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | the ui.message hook returns while a submit is still pending | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | voice found later: a missing command is looked for again after a minute | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | buttons off: BesidePrompt is passed on | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | on: send and voice on the terminal (Clients) | `tests/shared/prompt-buttons.test.tsx` (both repos), now "on: send and voice are Clients" | shared |
| prompt-buttons.test.tsx | too little room: send only, then nothing | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | send press with text: clear the box, submit as user; empty: nothing | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | voice press runs /voice as a command | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | voice hidden when the session has no voice command | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | voice command rejected: a toast with the reason, no submit | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | a submit that is dropped puts the draft back and shows a toast | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | a submit that throws shows a toast too | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | a drop after the person typed new text keeps both, the old draft on a new line | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | a draft that starts with a known /command runs it with its args and is not submitted | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | a bare known /command runs with no args | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | an unknown /name is not sent: the box stays and a toast says so | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | text that only starts with a slash is tried as text, never run: /etc/hosts is wrong | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | text that only starts with a slash is tried as text, never run: / hello | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-buttons.test.tsx | a /command that fails puts the draft back and shows a toast | `tests/shared/prompt-buttons.test.tsx` (both repos) | shared |
| prompt-settings.test.tsx | terminal: Next steps segmented row, Off picked by default; Prompt buttons switch on | desktop `tests/prompt-settings.test.tsx`; CLI `tests/prompt-settings.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| prompt-settings.test.tsx | terminal: pressing a cell and the switch changes the flag, prefs and store | desktop `tests/prompt-settings.test.tsx`; CLI `tests/prompt-settings.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| prompt-settings.test.tsx | terminal: the window asks room for the extra rows | desktop `tests/prompt-settings.test.tsx`; CLI `tests/prompt-settings.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| prompt-settings.test.tsx | desktop: Next steps segmented row, Off picked by default; Prompt buttons switch on | desktop `tests/prompt-settings.test.tsx` | desktop |
| prompt-settings.test.tsx | desktop: pressing a cell and the switch changes the flag, prefs and store | desktop `tests/prompt-settings.test.tsx` | desktop |
| prompt-settings.test.tsx | desktop: the window asks room for the extra rows | desktop `tests/prompt-settings.test.tsx` | desktop |
| prompt-settings.test.tsx | older store without the fields: defaults apply | `tests/shared/prompt-settings.test.tsx` (both repos) | shared |
| prompt-settings.test.tsx | a saved choice in the store is restored | desktop `tests/prompt-settings.test.tsx` | desktop |
| rows.test.ts | rowText unit cases | `tests/shared/rows.test.ts` (both repos) | shared |
| rows.test.ts | token figures | `tests/shared/rows.test.ts` (both repos) | shared |
| rows.test.ts | a resting teammate reads idle, a waiting one waits for a message | `tests/shared/rows.test.ts` (both repos) | shared |
| rows.test.ts | looks: pulse, grey, green, red | `tests/shared/rows.test.ts` (both repos) | shared |
| rows.test.ts | team header text | `tests/shared/rows.test.ts` (both repos) | shared |
| rows.test.ts | row shows name tool steps time tokens (terminal) | desktop `tests/rows.test.ts`; CLI `tests/rows.test.ts` | copied: delete the desktop repo's one in Task 10 |
| rows.test.ts | a row waits with … before the first token count (terminal) | desktop `tests/rows.test.ts`; CLI `tests/rows.test.ts` | copied: delete the desktop repo's one in Task 10 |
| rows.test.ts | narrow band drops tokens then tool (terminal) | desktop `tests/rows.test.ts`; CLI `tests/rows.test.ts` | copied: delete the desktop repo's one in Task 10 |
| rows.test.ts | 12 agents show +N more (terminal) | desktop `tests/rows.test.ts`; CLI `tests/rows.test.ts` | copied: delete the desktop repo's one in Task 10 |
| rows.test.ts | team header counts (terminal) | desktop `tests/rows.test.ts`; CLI `tests/rows.test.ts` | copied: delete the desktop repo's one in Task 10 |
| rows.test.ts | row shows name tool steps time tokens (desktop) | desktop `tests/rows.test.ts` | desktop |
| rows.test.ts | a row waits with … before the first token count (desktop) | desktop `tests/rows.test.ts` | desktop |
| rows.test.ts | narrow band drops tokens then tool (desktop) | desktop `tests/rows.test.ts` | desktop |
| rows.test.ts | 12 agents show +N more (desktop) | desktop `tests/rows.test.ts` | desktop |
| rows.test.ts | team header counts (desktop) | desktop `tests/rows.test.ts` | desktop |
| rows.test.ts | a resting teammate is grey and still, a working one pulses (desktop) | desktop `tests/rows.test.ts` | desktop |
| runs.test.ts | heldBy names every bar and every agent on them, running or not | `tests/shared/runs.test.ts` (both repos) | shared |
| runs.test.ts | a bar closed with its button leaves the state and the store, and nothing holds it | `tests/shared/runs.test.ts` (both repos) | shared |
| should-know.test.tsx | a long desktop turn gets one look in the middle, and the note shows above the prompt | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | nothing for a short turn, a quick one, or bookkeeping calls | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | left to the built-in notes with a terminal attached, and nothing with no screen | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | a terminal never draws the note | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | switched off: no look | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | NONE, a failure and a throw show nothing; a long rest of the turn gets one more look at its end | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | the person's next turn takes the note away, and a look still out is dropped | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | a background turn keeps the note | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | Learn more opens the pane with an explanation; Ask in chat drafts, never sends | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | what was shown and what the person knows goes with the next look | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | the reply is read strictly | desktop `tests/should-know.test.tsx` | desktop |
| should-know.test.tsx | the rules of a look | desktop `tests/should-know.test.tsx` | desktop |
| strip.test.ts | no network on session start | `tests/shared/strip.test.ts` (both repos) | shared |
| strip.test.ts | no system prompt section | `tests/shared/strip.test.ts` (both repos) | shared |
| strip.test.ts | edits are never denied | `tests/shared/strip.test.ts` (both repos) | shared |
| sudo.test.tsx | the words | `tests/shared/sudo.test.tsx` (both repos) | shared |
| sudo.test.tsx | off, granted with its countdown, granted again, revoked, on both surfaces; never runs sudo | `tests/shared/sudo.test.tsx` (both repos), now "off, granted with its countdown, granted again, revoked; never runs sudo" | shared |
| sudo.test.tsx | a grant with no timer is red, once seen twice | `tests/shared/sudo.test.tsx` (both repos) | shared |
| sudo.test.tsx | a computer without the file shows nothing and runs nothing | `tests/shared/sudo.test.tsx` (both repos) | shared |
| sudo.test.tsx | the sudo file is read from mels-better-clawd.json where mels-better-clawd, mels-better-claude, mel-progress are there | `tests/shared/sudo.test.tsx` (both repos) | shared |
| sudo.test.tsx | the sudo file is read from mels-better-claude.json where mels-better-claude, mel-progress are there | `tests/shared/sudo.test.tsx` (both repos) | shared |
| sudo.test.tsx | the sudo file is read from mel-progress.json where mel-progress are there | `tests/shared/sudo.test.tsx` (both repos) | shared |
| tasklist.test.ts | items creates a bar | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | a re-plan without an intro keeps the title | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | advance moves on | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | done and start | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | all completed finishes the bar | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | advance with no bar is ignored | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | an empty list makes no bar | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | a failed or refused call mirrors nothing | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | TodoWrite mirrors | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | TaskCreate and TaskUpdate follow the task ids | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | TaskCreate takes its id from the result | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | an item with no text keeps its place | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | a subagent task list does not take the bar | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | plan_progress tool is gone | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | the pure mappings | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | wrap_up finishes the session bar | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | a refused or subagent wrap_up changes nothing | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | wrap_up with no bar creates nothing | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tasklist.test.ts | finishTaskList marks every step done | `tests/shared/tasklist.test.ts` (both repos) | shared |
| tuning.test.tsx | a stored choice of any shape falls back field by field | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | secrets stay out: a scheme before the key, quotes with spaces, camel case, known prefixes | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | secrets stay out: whole private keys, addresses, flags, cookies, base64; plain words and paths stay | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | a database query is not told, a search is | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | a suggestion longer than its row goes nowhere before it was shown whole; a command goes to the box | desktop `tests/tuning.test.tsx` | desktop |
| tuning.test.tsx | one look judges a list; steps have their own only when asked for; an approved plan is asked for its title once | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | a job reply is read as objects or as pairs; what was said goes when the looks are turned off | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | the wrap-up blocks the card only when it asks | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | the count and what was seen go into the request; bold is no recommendation | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | the talk sent to another model is the latest, in order, without reminders and secrets | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | the side question carries what was asked before | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | the old store is found beside an installed copy only | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | desktop: the Models tab changes a model and an effort and keeps them | desktop `tests/tuning.test.tsx` | desktop |
| tuning.test.tsx | terminal: the Models tab changes a model and an effort and keeps them | desktop `tests/tuning.test.tsx`; CLI `tests/tuning.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| tuning.test.tsx | a narrow terminal pane shows the picked model alone; a press goes on to the next | desktop `tests/tuning.test.tsx`; CLI `tests/tuning.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| tuning.test.tsx | another open session keeps its own choice when this one changes a different one | desktop `tests/tuning.test.tsx` | desktop |
| tuning.test.tsx | next steps on another model: a request of its own with the latest talk, no fork | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | desktop: the card sends, adds, copies, removes, and gives a row to an agent | desktop `tests/tuning.test.tsx` | desktop |
| tuning.test.tsx | terminal: the card sends, adds, copies, removes, and gives a row to an agent | desktop `tests/tuning.test.tsx`; CLI `tests/tuning.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| tuning.test.tsx | other ideas asks again without the ones seen | desktop `tests/tuning.test.tsx` | desktop |
| tuning.test.tsx | turning Next steps off takes the card away at once | desktop `tests/tuning.test.tsx` | desktop |
| tuning.test.tsx | a press on Side chat opens the pane with the answer, and nothing joins the conversation | desktop `tests/tuning.test.tsx` | desktop |
| tuning.test.tsx | the picture add-on is off until its switch is pressed; a press installs it, and says what to do next | desktop `tests/tuning.test.tsx`; CLI `tests/tuning.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| tuning.test.tsx | the Terminal tab has the settings of the picture add-on and sets them through its own command | desktop `tests/tuning.test.tsx`; CLI `tests/tuning.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| tuning.test.tsx | why the add-on was not added is one short clean line | `tests/shared/tuning.test.tsx` (both repos) | shared |
| tuning.test.tsx | a new install has no backdrop; one stands still until motion is on, then moves or answers the pointer | desktop `tests/tuning.test.tsx` | desktop |
| view.test.tsx | the pure rules | `tests/shared/view.test.tsx` (both repos) | shared |
| view.test.tsx | notes fold only when the turn has an answer, and never the answer | `tests/shared/view.test.tsx` (both repos) | shared |
| view.test.tsx | a new install hides nothing and sets no picture | `tests/shared/view.test.tsx` (both repos) | shared |
| view.test.tsx | a group with a failed call shows while Failed calls is on | `tests/shared/view.test.tsx` (both repos) | shared |
| view.test.tsx | Clean hides calls in the terminal, the desktop shows them | desktop `tests/view.test.tsx`, a version drawn on the desktop; CLI `tests/view.test.tsx`, the terminal one | two versions: both stay |
| view.test.tsx | nothing is added to the system prompt, whatever an older version kept as answer length | `tests/shared/view.test.tsx` (both repos) | shared |
| view.test.tsx | terminal: the window's tabs change one profile and keep it | desktop `tests/view.test.tsx`; CLI `tests/view.test.tsx` | copied: delete the desktop repo's one in Task 10 |
| view.test.tsx | desktop: the window's tabs change one profile and keep it | desktop `tests/view.test.tsx` | desktop |
| view.test.tsx | the Claude Code tab offers display settings alone, never a locked or a permission row | `tests/shared/view.test.tsx` (both repos) | shared |
| view.test.tsx | /progress-settings <tab> opens that tab | `tests/shared/view.test.tsx` (both repos) | shared |
| view.test.tsx | a store that kept the old Dunes default keeps its picture; an odd one shows none | desktop `tests/view.test.tsx` | desktop |
| view.test.tsx | every backdrop is still, fits the desktop, and holds nothing the engine refuses | desktop `tests/view.test.tsx` | desktop |
| view.test.tsx | the backdrop is set at session start, drawn on the desktop, and chosen from the list | desktop `tests/view.test.tsx` | desktop |
| view.test.tsx | a session with the backdrop off sets and clears no theme | desktop `tests/view.test.tsx` | desktop |
| view.test.tsx | a narrow terminal pane shortens the tabs and never cuts a title | desktop `tests/view.test.tsx`; CLI `tests/view.test.tsx` | copied: delete the desktop repo's one in Task 10 |

## Harness cases (267: 112 shared, 88 desktop, 43 copied, 20 cut in two, 4 in two versions)

| File | Case | Where | Kind |
|---|---|---|---|
| regress | T09_new_title_same_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | T10_ticked_boxes | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | T16_T17_strips_survive | desktop `tests/regress.mjs` | desktop |
| regress | T16b_strips_survive_import | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | T20_parallel_bars | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | T25b_shell_not_counted | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | T30_T31_no_import | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | N2_one_bar_one_block | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | track_still_strip_clock_follows_now | desktop `tests/regress.mjs` | desktop |
| regress | strip_clock_counts_through_foreign_redraws | desktop `tests/regress.mjs` | desktop |
| regress | running_pill_has_live_clock | desktop `tests/regress.mjs` | desktop |
| regress | done_pill_static_time | desktop `tests/regress.mjs` | desktop |
| regress | strips_clock_live_then_static | desktop `tests/regress.mjs` | desktop |
| regress | agent_change_redraws_only_its_strip | desktop `tests/regress.mjs` | desktop |
| regress | strip_names_model_and_effort | desktop `tests/regress.mjs` | desktop |
| regress | bars_survive_a_restart | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | done_bar_streams_at_half_speed | desktop `tests/regress.mjs` | desktop |
| regress | wave_goes_on_when_the_bar_comes_to_rest | desktop `tests/regress.mjs` | desktop |
| regress | fill_stream_still_grid_wave_and_flicker | desktop `tests/regress.mjs` | desktop |
| regress | fill_stream_same_size_at_any_width | desktop `tests/regress.mjs` | desktop |
| regress | fill_stream_reaches_the_fill_during_a_glide_back | desktop `tests/regress.mjs` | desktop |
| regress | pill_covers_checkpoints | desktop `tests/regress.mjs` | desktop |
| regress | pill_clock_is_the_desktops_own_hover | desktop `tests/regress.mjs` | desktop |
| regress | pill_clock_lies_on_the_pill | desktop `tests/regress.mjs` | desktop |
| regress | pill_clock_on_every_open_bar | desktop `tests/regress.mjs` | desktop |
| regress | terminal_bar_is_a_raster_that_fits | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | terminal_animates_by_blits | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | frame_clock_only_with_a_moving_terminal_bar | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | terminal_bar_stands_still_after_the_turn | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | waiting_bar_stands_still | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | closed_bar_forgets_its_glide | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | strip_tool_sits_right_and_name_keeps_its_model | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | auto_mode_ask_is_not_needs_approval | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | needs_approval_only_while_the_dialog_is_up | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | parallel_call_ending_keeps_the_dialog | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | two_dialogs_clear_one_by_one | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agents_make_no_sounds | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | terminal_bar_follows_the_system_appearance_after_the_turn | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | dark_terminal_keeps_the_dark_theme | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | picked_light_theme_wins_over_a_dark_mac | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | auto_theme_follows_the_mac_in_any_terminal | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | no_mac_no_more_reads | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | omarchy_accent_paints_a_running_bar | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | omarchy_read_cut_short_is_tried_again | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | omarchy_theme_switch_follows | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | omarchy_text_reads_on_every_theme | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | standard_theme_keeps_its_text_colors | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | without_omarchy_the_bar_stays_violet | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | auto_theme_follows_the_linux_desktop | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | linux_desktop_without_a_preference_keeps_the_setting | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | linux_dark_theme_ignores_a_light_desktop | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | finished_bar_stays_by_default | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | autoclose_is_on_by_default | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | mod_makes_no_network_call_and_adds_no_tokens | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | autoclose_command_turns_leaving_on_and_off | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | autoclose_choice_lasts_a_new_session | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | broken_store_costs_only_the_saves | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | done_bar_seconds_comes_from_the_config | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | failed_save_is_tried_again | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | junk_saved_bars_are_left_out | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | twinkle_off_draws_the_fill_still | desktop `tests/regress.mjs` | desktop |
| regress | twinkle_off_terminal_fill_holds | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | plain_draws_still_simple_bars_on_the_desktop | desktop `tests/regress.mjs` | desktop |
| regress | plain_draws_still_simple_bars_in_the_terminal | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | settings_gear_opens_the_window | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_switches_at_once | desktop `tests/regress.mjs` | desktop |
| regress | settings_choice_redraws_footer_and_window | desktop `tests/regress.mjs` | desktop |
| regress | settings_choices_survive_an_options_reload | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_sets_options_the_config_way | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_tries_an_option_again_when_its_row_is_missing | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_names_seconds_it_has_no_button_for | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | settings_choices_last_a_new_session | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_leaves_closing_to_the_engine | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | speed_off_writes_only_the_final_figure | desktop `tests/regress.mjs` | desktop |
| regress | autoclose_command_and_window_agree | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_speaks_the_persons_language | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_keeps_its_language_over_a_reload | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_follows_the_apps_language | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_takes_a_press_anywhere_on_a_control | desktop `tests/regress.mjs` | desktop |
| regress | settings_stays_for_cells_keep_their_2_1_widths | desktop `tests/regress.mjs` | desktop |
| regress | settings_window_has_every_word_in_every_language | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | settings_window_draws_switches_and_seconds_per_surface | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | settings_window_gives_its_lines_a_row_on_a_narrow_terminal | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | on_is_never_declared_again | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | failed_or_waiting_bar_stays | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | finished_bar_waits_for_its_agents | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | desktop_never_reads_the_appearance | desktop `tests/regress.mjs` | desktop |
| regress | appearance_read_at_most_every_five_seconds | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | theme_picked_in_config_applies_at_once | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | terminal_buttons_only_where_clicks_land | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | footer_reads_tokens_per_second | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | hidden_thinking_counts_from_the_response_start | desktop `tests/regress.mjs` | desktop |
| regress | speed_is_an_average_over_time | desktop `tests/regress.mjs` | desktop |
| regress | pill_glide_is_not_replayed | desktop `tests/regress.mjs` | desktop |
| regress | finished_bar_is_drawn_standing_after_its_glide | desktop `tests/regress.mjs` | desktop |
| regress | desktop_still_draws_svg | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | live_clock_has_an_hours_face | desktop `tests/regress.mjs` | desktop |
| regress | clock_last_letter_fits_its_window | desktop `tests/regress.mjs` | desktop |
| regress | full_list_keeps_the_new_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agents_bar_spares_bars_waiting_on_the_person | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | store_cleanup_keeps_the_current_session | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | unfinished_bar_never_reads_100 | desktop `tests/regress.mjs` | desktop |
| regress | resize_does_not_glide | desktop `tests/regress.mjs` | desktop |
| regress | cut_title_keeps_whole_characters | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | wide_title_keeps_its_columns | desktop `tests/regress.mjs`; CLI `tests/regress.mjs`; the shared `columns.ts` also in `tests/shared/columns.test.ts` | copied: delete the desktop repo's one in Task 10 |
| regress | raster_cells_take_only_one_column_characters | desktop `tests/regress.mjs`; CLI `tests/regress.mjs`; the shared `columns.ts` also in `tests/shared/columns.test.ts` | copied: delete the desktop repo's one in Task 10 |
| regress | letters_of_a_cluster_stay_in_the_line | desktop `tests/regress.mjs`; CLI `tests/regress.mjs`; the shared `columns.ts` also in `tests/shared/columns.test.ts` | copied: delete the desktop repo's one in Task 10 |
| regress | still_bars_redraw_the_same | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | bar_keeps_its_last_frame_once_it_stops | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | glide_lands_when_the_turn_ends | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | redraw_starts_frames_for_its_glide | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | refused_blits_stop_the_frames | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | refused_frames_try_again_without_a_redraw | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | move_after_the_turn_lands_at_once | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | stale_frame_after_a_redraw_is_dropped | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | agent_title_cut_keeps_whole_characters | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | child_sits_under_its_parent_only_where_the_parent_is | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | fold_button_folds_a_bars_agent_strips | desktop `tests/regress.mjs` | desktop |
| regress | folded_bar_in_the_terminal | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | progress_agents_folds_every_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | fold_lasts_through_bar_updates | desktop `tests/regress.mjs` | desktop |
| regress | fold_keeps_the_rows_lined_up | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | folded_agents_stay_out_of_the_pill | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | strip_dots_stay_inside_and_sit_close | desktop `tests/regress.mjs` | desktop |
| regress | fold_comes_back_after_a_restart | desktop `tests/regress.mjs`, a version drawn on the desktop; CLI `tests/regress.mjs`, the terminal one | two versions: both stay |
| regress | restore_drops_the_agents_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | reload_keeps_following_running_agents | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agent_heard_before_the_reload_rebuilt_its_map | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | spawn_after_its_bar_closed_finds_the_agents_bar | desktop `tests/regress.mjs` | desktop |
| regress | windows_sound_path_goes_through_env | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | desktop_strip_text_reads_in_light_and_dark | desktop `tests/regress.mjs` | desktop |
| regress | terminal_strip_text_reads_in_light_and_dark | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | bars_keep_what_is_drawn_under_them | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | empty_drawing_below_adds_no_gap | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | drawing_below_without_children_stays | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | cut_labels_keep_emoji_whole | desktop `tests/regress.mjs` | desktop |
| regress | long_tips_are_cut_in_one_pass | desktop `tests/regress.mjs` | desktop |
| regress | next_task_leaves_the_last_ones_strips | desktop `tests/regress.mjs` | desktop |
| regress | pane_teammate_strip_wakes_for_its_next_turn | desktop `tests/regress.mjs` | desktop |
| regress | terminal_frames_send_only_changed_cells | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | narrow_terminal_row_fits_the_band | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | footer_speed_is_not_written_twice | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | resting_teammate_survives_a_new_helper | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | next_task_child_without_its_parent_is_on_top | desktop `tests/regress.mjs` | desktop |
| regress | footer_dims_when_a_wait_follows_a_write | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | footer_speed_comes_back_after_a_clear | desktop `tests/regress.mjs`, a version drawn on the desktop; CLI `tests/regress.mjs`, the terminal one | two versions: both stay |
| regress | slow_hook_below_leaves_the_band_to_the_newest_draw | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | line_names_the_stage_of_its_step | desktop `tests/regress.mjs` | desktop |
| regress | mark_ahead_names_what_starts_there | desktop `tests/regress.mjs` | desktop |
| regress | pill_holds_no_names | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | tip_fits_its_words | desktop `tests/regress.mjs` | desktop |
| regress | pill_glide_goes_on_through_an_agent_event | desktop `tests/regress.mjs` | desktop |
| regress | reduced_motion_stills_glides_and_flows | desktop `tests/regress.mjs` | desktop |
| regress | long_plan_keeps_every_bar_drawn | desktop `tests/regress.mjs` | desktop |
| regress | russian_and_wide_names_fit_their_tip | desktop `tests/regress.mjs` | desktop |
| regress | marks_show_in_the_light_theme | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | words_read_on_the_amber_pill | desktop `tests/regress.mjs` | desktop |
| regress | alt_says_failed_or_waiting | desktop `tests/regress.mjs` | desktop |
| regress | mcp_strip_word_names_the_action | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | long_tool_word_leaves_the_name_alone | desktop `tests/regress.mjs` | desktop |
| regress | bracket_in_agent_title_stays_bright | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | terminal_resize_draws_the_head_in_place | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | light_terminal_first_bar_is_light | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | resumed_agent_shows_its_new_work | desktop `tests/regress.mjs` | desktop |
| regress | agent_with_no_end_settles_by_the_list | desktop `tests/regress.mjs`, a version drawn on the desktop; CLI `tests/regress.mjs`, the terminal one | two versions: both stay |
| regress | workflow_agent_loop_is_not_remote_and_counts_its_tokens | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | fold_waits_for_its_own_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | turn_end_keeps_failed_and_waiting_bars | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | answer_on_a_finished_bar_closes_it | desktop `tests/regress.mjs` | desktop |
| regress | new_task_on_a_finished_bar_starts_fresh | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | answer_from_remote_control_clears_waiting | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | question_colours_the_task_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agents_bar_leaves_with_autoclose | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agents_bar_stays_while_a_new_batch_runs | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agents_bar_keeps_an_agent_that_lands_as_it_leaves | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | finished_bar_gets_no_reminder | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | idle_bars_are_not_saved_again | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | store_trim_drops_the_session_left_longest | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | resume_inside_the_app_brings_its_bars_back | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | plan_code_block_is_not_markup | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | plan_heading_steps_are_steps | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | server_tool_wait_is_not_writing | desktop `tests/regress.mjs` | desktop |
| regress | numbered_sections_with_prose_intro_stay_stages | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | subagent_amber_is_not_the_question | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | session_end_save_survives_a_cut | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | strip_morph_plays_once | desktop `tests/regress.mjs` | desktop |
| regress | long_plan_keeps_its_stage_marks | desktop `tests/regress.mjs` | desktop |
| regress | plan_mode_step_cut_keeps_whole_emoji | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | plan_mode_headings_are_capped | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | inline_code_line_opens_no_fence | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | resumed_agent_gets_its_strip_back_after_the_next_batch | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | resting_teammate_survives_the_next_task | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agent_resumed_after_the_fold_comes_back_alone | desktop `tests/regress.mjs` | desktop |
| regress | agents_bar_clock_starts_over_after_a_finished_batch | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | reload_keeps_the_fold_and_a_resting_teammate | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | grandchild_sits_under_its_parent | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | next_task_child_goes_under_its_nearest_kept_ancestor | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | closing_a_bar_keeps_an_agent_end_written_meanwhile | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | subagent_plan_leaves_the_main_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | same_plan_approved_again_runs_again | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | finished_plan_mode_plan_that_grows_keeps_its_steps | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | reopened_task_forgets_its_finish_time | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | agent_questions_are_silent | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | question_in_any_script_marks_the_bar_waiting | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | question_waits_while_background_work_runs | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | cleared_bars_stay_gone_after_a_reload | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | closed_bar_stays_gone_after_a_reload | desktop `tests/regress.mjs` | desktop |
| regress | autoclosed_bar_stays_gone_after_a_reload | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | cut_session_end_still_rewrites_the_footer | desktop `tests/regress.mjs`, a version drawn on the desktop; CLI `tests/regress.mjs`, the terminal one | two versions: both stay |
| regress | cut_session_end_keeps_the_clock_off_the_wiped_state | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | wave_goes_on_from_a_whole_column | desktop `tests/regress.mjs` | desktop |
| regress | hover_words_count_steps_without_times | desktop `tests/regress.mjs` | desktop |
| regress | control_characters_never_reach_a_picture | desktop `tests/regress.mjs` | desktop |
| regress | korean_agent_name_fits_a_narrow_strip | desktop `tests/regress.mjs` | desktop |
| regress | more_agents_line_fits_a_narrow_strip | desktop `tests/regress.mjs` | desktop |
| regress | terminal_glide_is_drawn_again_once_over | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | copied: delete the desktop repo's one in Task 10 |
| regress | agent_model_name_drops_its_date | desktop `tests/regress.mjs` | desktop |
| regress | live_speed_learns_a_character_by_time | desktop `tests/regress.mjs` | desktop |
| regress | live_speed_takes_the_lower_median | desktop `tests/regress.mjs` | desktop |
| regress | retried_response_is_timed_from_the_retry | desktop `tests/regress.mjs` | desktop |
| regress | server_tool_gap_is_no_retry | desktop `tests/regress.mjs` | desktop |
| regress | resting_teammate_kept_by_the_next_task_folds_after_it_shuts_down | desktop `tests/regress.mjs` | desktop |
| regress | control_characters_never_reach_text_or_alt | desktop `tests/regress.mjs`; CLI `tests/regress.mjs` | cut in two: the desktop repo keeps it whole (delete its terminal half in Task 10); the CLI repo has the terminal half |
| regress | glide_offset_is_to_the_millisecond | desktop `tests/regress.mjs` | desktop |
| regress | footer_figure_change_redraws_a_gliding_bar | desktop `tests/regress.mjs` | desktop |
| regress | standing_picture_comes_as_the_glide_ends | desktop `tests/regress.mjs` | desktop |
| regress | sooner_end_is_drawn_first | desktop `tests/regress.mjs` | desktop |
| regress | empty_update_plan_clears_the_bar_like_an_empty_todowrite | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | refused_or_agent_task_calls_take_no_bar | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | question_after_a_stop_question_chimes_once | `tests/shared/regress-cases.mjs` (both repos) | shared |
| regress | failed_agent_turns_the_agents_bar_to_error | desktop `tests/regress.mjs` | desktop |
| regress | dollar_goes_only_to_top_level_functions | `tests/shared/regress-cases.mjs` (both repos) | shared |
| scenarios | T01 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T02 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T03 | desktop `tests/scenarios.mjs` | desktop |
| scenarios | T04 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T05 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T07 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T08 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T09 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T10 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T11 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T12 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T13 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T14 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T15 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T16 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T17 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T18 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T19 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T20 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T21 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T22 | desktop `tests/scenarios.mjs` | desktop |
| scenarios | T23 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T24 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T25 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T26 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T27 | desktop `tests/scenarios.mjs` | desktop |
| scenarios | T28 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T29 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T30 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T31 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | T32 | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | N1_exitplan_id_unknown_to_model | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | N2_orphan_bar_blocks_stop | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | N3_agents_skip_waiting_bar | `tests/shared/scenario-cases.mjs` (both repos) | shared |
| scenarios | N4_stop_after_last_next | `tests/shared/scenario-cases.mjs` (both repos) | shared |

## New

| File | Case |
|---|---|
| CLI `tests/surfaces.test.tsx` | desktop: the hooks that draw nothing keep the bars; the drawing hooks leave the surface alone |
| CLI `tests/surfaces.test.tsx` | mobile: the hooks that draw nothing keep the bars; the drawing hooks leave the surface alone |
