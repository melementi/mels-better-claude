# mels-better-clawd

A Claude Code mod that shows what Claude is doing and how long it will take. Plan bars and one live row per subagent or teammate sit above the prompt.

It is one mod for the terminal, the Code tab of the desktop app, and mobile. Phones are not tested.

Not affiliated with Anthropic.

![The plan bar with time left and share done, the step at work, five agent rows in their model colours, and a Heads up note above the message box](https://raw.githubusercontent.com/melementi/mels-better-clawd/main/docs/bars-agents-heads-up.png)

![A finished bar with the Next steps card: three suggested prompts, one marked Recommended](https://raw.githubusercontent.com/melementi/mels-better-clawd/main/docs/next-steps.png)

<sub>Illustrations of the desktop app with example data: the bars and cards come from the mod's own drawing code, the message box and footer are drawn to match the app. The Next steps card is off by default.</sub>

![In a terminal: a plan bar with about 7 minutes left at 39%, the step at work under it, and four agent rows, each with its model, time left, share, steps and time](https://raw.githubusercontent.com/melementi/mels-better-clawd/main/docs/bars.svg)

<sub>The terminal. Example data, drawn by the mod's own terminal code.</sub>

## Features

**Progress**

- [Plan bars](#what-it-shows) from the session's task list, Claude Code's task tools and approved plans, and in a terminal from a step list the mod asks Claude for.
- Time left and share done, the step at work, and estimates that learn from your past work.
- A row per subagent and teammate, in its model's colour.
- A [line for small jobs](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#the-line-for-small-jobs) that have no list (terminal).
- Amber when Claude waits for you, red for a failed batch, a chime for a question and for a finish.

**Help while you work**

- [You should know](#you-should-know-desktop): a short note about a decision or risk you might miss (desktop).
- [Next steps](#next-steps): prompts to send next, with Send, Side chat, Add to box, Give to an agent, Copy, Remove and Other ideas (off by default).
- [Side chat](#side-chat): ask about the conversation without adding to it.
- [Send and Voice buttons](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#prompt-buttons) beside the message box (terminal, fullscreen).

**Replies and pictures (terminal)**

- [Diagrams, charts and images](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#visuals) in the conversation.
- [Short replies](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#short-and-folded-replies) (on) and folded long replies (off).

**Footer**

- [Time left in the prompt cache](#prompt-cache-desktop) and [tokens in use](#context-bar-desktop), with a Context pane that shows what `/context` does (desktop).
- [Sudo status](#sudo-status), for computers that grant sudo for a time.

**Looks**

- [Display profiles](#display-profiles): a quieter terminal or app.
- [39 backdrops](#backdrop-desktop) for the desktop app, some animated and interactive.

**Control**

- A [settings window](#settings) with a switch for nearly everything.
- A [model and an effort](#models-and-effort) for each request the mod makes.
- [Commands](#commands) for the bars, the agents, the side chat and the settings.

## Install

In a terminal:

```
claude plugin marketplace add melementi/mels-better-clawd
claude plugin install mels-better-clawd@mel-mods
```

Inside a `claude` session in a terminal, the same two steps are `/plugin marketplace add melementi/mels-better-clawd` and `/plugin install mels-better-clawd@mel-mods`. The desktop app reads the same settings files, so a plugin installed at user scope is there in its next session. The app's plugins do not run in WSL sessions, and in an SSH session the mod has to be installed on the remote computer.

Then start a new session and give Claude a job with several steps. `/better-clawd-settings` chooses what you see. A new install hides none of Claude's work and changes no colours.

- To put a picture behind the desktop app, pick a Backdrop on the Desktop tab.
- To spend fewer tokens, turn switches off (see [What it sends and keeps](#what-it-sends-and-keeps)).
- In a terminal, the mod gives Claude a `steps` tool and asks for a list of steps on any job with three or more; the list itself is not shown (`ctrl+o` shows it). That costs a little time and usage on each job; **Always list steps** on the Progress tab turns it off.
- Clicking in a terminal needs fullscreen (`/tui fullscreen`); outside it, use the [commands](#commands). Over SSH, install the mod on the computer that runs Claude Code ([details](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#ghostty-and-ssh)).

The mod makes no network calls of its own. It has no edit gate and no reminders on tool results.

## Claude Code version

Mods work in a terminal from Claude Code 2.1.287 (`claude --version`). The desktop app has its own copy of Claude Code (`/status` shows the version), and mods work there from 2.1.286. In a terminal the Send and Voice buttons need 2.1.331; in the app, backdrops need 2.1.323. The mod was checked with 2.1.358.

## Coming from the two mods

For a short time the terminal had a mod of its own, `mels-better-clawd-cli`. It is part of this one again and has left the marketplace; Claude Code moves an install of it to `mels-better-clawd`. To update, run in a terminal what fits what you had.

**Only the terminal mod:**

```
claude plugin marketplace update mel-mods
```

The first start of Claude Code after it fetches the mod under its new name, and the mod runs from the start after that, or after `/reload-plugins`. `claude plugin update` is not needed.

**Both mods:**

```
claude plugin marketplace update mel-mods
claude plugin update mels-better-clawd@mel-mods
```

Then restart Claude Code. The second command matters: until it has run, the old desktop-only version is left and the terminal has no bars.

If you had the desktop mod turned off and only the terminal mod on, the merged mod stays off: turn it on with `claude plugin enable mels-better-clawd@mel-mods`.

**Only the desktop mod:** it updates as any other version does (see [Updates and uninstall](#updates-and-uninstall)).

**What moves over**, once, at the first session after the update. The old store files are only read.

| You had | What happens |
|---|---|
| Only the terminal mod | Everything it held is taken |
| Both | Each screen's own choices come from the mod that drew it. Of the rest, a changed choice wins over a default, and where both were changed the desktop mod's stays. Learnt times are put together, and Next steps stays on for each screen where a mod had it on |
| Only the desktop mod | Your choices stay. A Next steps set to On becomes Desktop, so no terminal session starts to cost anything for it |

Saved bars of sessions are still found. The four [options](#options) of `/config` are moved by Claude Code itself: with only the terminal mod installed, they come along; with both installed, it keeps the desktop mod's entry and **drops the terminal mod's**, so set those again if you had changed them there.

The commands are the same on both screens. `/better-clawd-cli`, and the row that offered the terminal mod, are gone.

**If you had only the desktop mod,** your terminal sessions now get bars too, with a note that asks Claude for a list of steps, a note that asks for short replies, a note about diagrams or drawings, and the small Haiku requests. To turn these off, in `/better-clawd-settings` in a terminal:

- Progress tab: **Always list steps** (the list note) and **Haiku titles and times** (the requests; this one switch also covers the app).
- Replies tab: **Short replies** and **Visuals** (their notes, and the drawings).
- Terminal tab: **Plan bars**.

## Sessions that move between the terminal and the app

A session counts as a terminal's or an app's by where it starts. A session you branch (`/branch`) takes its bars and running agents along; `/clear` starts without them.

Bars are saved per session, so a session continued on the other screen keeps them. A terminal session moved to the desktop app with `/desktop` or `/resume` is a new process: it takes the saved bars, without their agent rows, as agents do not outlive the process that ran them. A terminal session followed in the app through Remote Control should have its bars there as well. That follows from the code and was not tried in a real session.

A session that was still running one of the earlier mods (`mels-better-clawd-cli` or `mels-better-claude`) when you updated keeps the bars it made afterwards: their stores are still read, and the one where bars were worked on or closed last wins.

## Updates and uninstall

Claude Code does not update plugins from other people's marketplaces by itself until you allow it. Do that once in `/plugin` (Marketplaces, `mel-mods`, Enable auto-update), or by hand in `~/.claude/settings.json`:

```json
"extraKnownMarketplaces": {
  "mel-mods": { "source": { "source": "github", "repo": "melementi/mels-better-clawd" }, "autoUpdate": true }
}
```

The desktop app can start its sessions with updates off (`DISABLE_AUTOUPDATER=1`), which stops plugin updates too. If you use the mod there, add this to the `env` block of the same file:

```json
"env": { "FORCE_AUTOUPDATE_PLUGINS": "1" }
```

The mod has no version number: every commit on the main branch counts as a new version. From then on Claude Code looks for one within ten minutes of your first message in a session, and uses it from the next start or `/reload-plugins`. To update by hand: `claude plugin marketplace update mel-mods`, then `claude plugin update mels-better-clawd@mel-mods`. Auto-update means you run what this repository publishes, so turn it on only if you trust it.

To uninstall: `claude plugin uninstall mels-better-clawd@mel-mods`.

## Settings

Type `/better-clawd-settings`, or click the ⚙ in the footer (desktop app, fullscreen terminal). A change applies at once and is remembered (turning off the older picture add-on waits until Claude is idle). The window's original labels come in 35 languages and follow your language setting; newer rows and the other tabs are in English. `/better-clawd-settings <tab>` opens a tab directly.

| Where the session started | Tabs | `<tab>` |
|---|---|---|
| Terminal | Progress, Models, Terminal, Replies, Claude Code | `progress`, `models`, `terminal`, `replies`, `claude` |
| App | Progress, Models, Desktop, Claude Code | `progress`, `models`, `desktop`, `claude`, `backdrop` |

There is one set of settings for both screens, except the [display profile](#display-profiles) (Terminal tab, Desktop tab) and the features that only one screen has. In a terminal the window is used with the mouse in fullscreen, and everywhere with the keys: the number before a tab opens it, Tab goes to the next control, Enter presses it, Esc closes the window. Beside a transcript there may be no room for the numbers.

![The settings window on the Progress tab, with its settings in cards](https://raw.githubusercontent.com/melementi/mels-better-clawd/main/docs/settings.png)

<sub>Rendered from the mod's own drawing code. The window scrolls further than shown.</sub>

### Progress tab

In the app the settings stand in cards: Appearance, Footer, Agents, Finished bars, Chimes, Time estimates, Suggestions after an answer, and Side chat and notes. In a terminal they are in four sections (Appearance, Steps and agents, Behavior, Time estimates), and the Next steps and side chat rows are on the Replies tab. A row set in from the edge belongs to the one above it, and is dim while it has no effect. Rows marked desktop are not on mobile.

| Setting | Default | What it does |
|---|---|---|
| Performance mode | Off | Turns off every animation of the mod: plain bars and agent rows with a solid fill, no dots, slides or fades, and a still backdrop. Times, clocks, step marks and buttons work as before. While it is on, Effects and Animated and interactive wait; turn it off and they are as you left them. Claude Code's own Reduce motion stops the movement in a terminal too, and keeps the look |
| Effects | On | Twinkling dots in the bars and agent rows |
| Model colours | On | Bars and rows wear the colour of their model |
| Amber on a question | On | A bar turns amber when an answer ends on a question |
| Bar shade (terminal) | Auto | Auto, Light or Dark (see [Ghostty and SSH](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#ghostty-and-ssh)) |
| Prompt buttons (terminal) | On | Send and Voice beside the message box |
| Voice button (terminal) | On | Shown when the session has `/voice` |
| Context bar (desktop) | On | Tokens in use in the footer |
| Prompt cache (desktop) | On | Time left in the prompt cache, in the footer |
| You should know (desktop) | On | The notes on long tasks |
| Always list steps (terminal) | On | Claude keeps a list of steps on jobs of three or more, which fills the bar (see [Where the bars come from](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#where-the-bars-come-from)) |
| Line for small jobs (terminal) | On | [One line](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#the-line-for-small-jobs) while a job has no list |
| Step at work | On | The line under a bar for the current step |
| Hide the app's task list (desktop app) | Off | The app draws a list of its own from Claude's `update_plan` calls. On, the mod answers those calls itself and only the bar shows the steps. It counts from the next list on. A list that starts while the bars are hidden, or one of more than 100 steps, stays with the app; if you close or hide the bar in the middle of a list, its steps show again with the next one. The next-step box stays. The app's answer to these calls can name buttons (commit, pull request) for Claude to offer at the end; with the list hidden Claude is not told of them |
| Agents bar | On | A bar for agents that work outside a task list |
| Most agent rows | 5 | Under one bar: 3, 5 or 8 |
| Auto-close | On | A finished bar leaves on its own |
| Stays for | 30 s | 10, 30 or 60 seconds |
| Sounds | On | Both chimes (over SSH, notifications) |
| Chime on a question | On | When Claude waits for you |
| Chime on the finish | On | When a bar is done |
| Haiku titles and times | On | The small requests that title the work and judge the time left, called looks below |
| Learn from past work | On | Keeps job and agent times on this computer |
| What was learnt | | Shows how much is kept; **Forget** clears it, for other open sessions too |

Next steps and side chat (Progress tab in the app, Replies tab in a terminal):

| Setting | Default | What it does |
|---|---|---|
| Next steps | Off | Off, Terminal, Desktop or Everywhere (see [Next steps](#next-steps)) |
| How many | 3 | 1 to 5 suggestions |
| Buttons on the card | On | The buttons beside each suggestion |
| First one in the box | On | The first suggestion stands dim in the message box |
| Side chat | On | `/side` and the Side chat buttons |
| Shortest answer | 80 | Characters an answer needs to get next steps: 40, 80 or 200 |
| Suggest commands | On | A next step may be a slash command |

### Models tab

A card for each feature that asks a model something: what it does, whether it is on (**Turn on** when it is not), and a list each for its model (Auto, Same as this chat, Haiku, Sonnet, Opus, Fable) and its effort (Auto, Session, Low to Max). **Auto** is the recommended choice, marked in the lists, with the reason under them. Where you picked another one, **Use it** takes the recommended one, and **Use recommended for all** at the top does so for every card. On mobile the lists are buttons. A terminal shows the same choices as rows, without You should know. See [Models and effort](#models-and-effort).

Auto is the default everywhere, and stands for:

![The Models tab: a card for each feature with a list for its model and one for its effort, the recommended ones marked, and Use it where another is picked](https://raw.githubusercontent.com/melementi/mels-better-clawd/main/docs/settings-models.png)

<sub>Rendered from the mod's own drawing code, with another model picked for You should know. The app draws its own lists, so theirs may look different.</sub>

| Request | Auto is | Also here |
|---|---|---|
| Bar titles and time estimates | Haiku, low effort | How often (Calm, Normal, Often), A look for each step (off), A look for each agent (on) |
| Next steps | The session's model and effort | |
| You should know | The session's model and effort | |
| Side chat | The session's model, low effort where that keeps the prompt cache | |
| Agents from Next steps | The session's model | |

### Terminal and Desktop tabs

The [display profile](#display-profiles) of the screen: a preset (Clean, Balanced, Full) sets every choice at once. Changing one of them can make the profile Custom. Sudo status appears once it is configured. The Desktop tab adds Short replies, [Backdrop](#backdrop-desktop) and Animated and interactive.

### Replies tab (terminal)

Short replies, folded replies and visuals, then Next steps and side chat. Its rows are in the [terminal reference](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#replies-tab).

### Claude Code tab

Claude Code's own display and notification settings, written as `/config` writes them: theme, output style, time format, reduced motion, prompt suggestions, recap, progress bar, PR status, auto-scroll, copy on select, auto-compact and notifications. A setting with several values is a list to pick from. A row shows only if your version has it and it is not locked. Permission, model and update settings are not offered.

## What it shows

The bars are the same on both screens; what a terminal does differently is in the [terminal reference](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#bars-and-agent-rows).

- **Bars from the session's own task list.** The desktop app's `update_plan` fills the bar `session`; Claude Code's task tools (`TodoWrite`, `TaskCreate`, `TaskUpdate`) fill the bar `tasks`. A list sent with items replaces the steps, `advance`, `done` and `start` move within them, a list with no items clears the bar (as an empty `TodoWrite` does), and all steps done finishes the bar. A move with no bar to move (a reload lost it) is ignored until the next full list. A subagent's own list never takes the main bar, and a refused call mirrors nothing. A bar from the app's task list finishes when Claude wraps up the turn (`wrap_up` checks off the whole list). In a terminal the mod's own `steps` tool fills the bar `tasks` as well ([Where the bars come from](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#where-the-bars-come-from)).
- **Model colours.** A bar and an agent row wear the colour of the model that works on them: Opus purple, Sonnet green, Haiku orange, Fable red, any other slate (`hooks/shared/models.ts`). The session's bars follow the session's model, and a finished bar keeps the one it was worked on with; the `Agents` bar takes its agents' colour when they all run on one model, else the session's. Waiting and failed keep amber and red, and every state also has a mark (`?`, `✕`, `✓`) and a word, so a red Fable row and a failed one do not look alike. The agent pane and the Context pane name the model in the same colour.
- **Lines of one bar.** The title and its counts (`2 of 7 steps · 3 agents at work`, on the desktop); the track over the whole width, where the pill at the head of the fill holds the time left and the share done (`~13m 41%`, `~1h 23m 8%`; whole minutes, and the time moves only once the estimate clearly did) and a mark stands where each step ends, as far along as it is expected to be (point at one for its name, on the desktop); the line of the step at work (`▸ Drawing the lanes … ~2m … 46% … step 3 of 7`, or `waiting for you`); then one line per agent with a small bar of its own, its time left riding on it and its share beside it. The small bars stand under each other. A desktop window under 440 px leaves the small bars out; a terminal under 70 columns does too, and one under 40 columns leaves out the step's line.
- **Progress by time.** A task bar's percent is time worked against time left, not a count of steps; the `plan` bar goes by its count. Treat it as rough.
- **A look at every bar.** Small Haiku requests title the work and judge the time left. They never reach Claude.
- **Plans from plan mode.** A plan approved through `ExitPlanMode` becomes the bar `plan`, with its stages and sub-steps. On the desktop a click on its title opens the app's Plan pane with the whole plan. Nothing tells the mod which of them is done, so it stays until you close it; a list Claude makes with the task tools (`TodoWrite`, `TaskCreate`) takes its place, with its agents.
- **Waiting on you.** A bar turns amber (`needs_input`) while `AskUserQuestion` or `ExitPlanMode` waits for you (whichever bar is at work), or when a turn ends on a question; your answer takes it back to work. On a managed computer (managed settings, or a Team or Enterprise login) Claude Code skips the hook that names the agent a permission dialog is for, so an agent's row says that it waits only when no other call could be the one that asks.
- **Agent rows.** Every subagent and teammate gets one row under the bar it was started under (the mod's own `Agents` bar when no task is open): number, Haiku's title (the call's own name until there is one), its small bar, the tool in use, steps, time and tokens, e.g. `Explore … ~2m … 37% … Grep · 12 steps · 42s · 18k`. On a narrow width the row drops tokens first, then the tool. Teammates of a team sit under one team row and rest grey between their turns. Rows over the band's room collapse into `+N more agents · M done`; on the desktop a click on that line opens the app's Background tasks pane, which lists them all. A finished row folds 5 s after its batch ends; a failed one stays red with `✕` and the word `failed` or `stopped`. An agent that ended without a `turn.complete` (killed, a reload) is settled from `$.agent.list()` every 5 s, so no row stays "running". A workflow agent the list never shows (a remote one) is taken as over only after 30 minutes of silence: no event reaches the mod when a workflow finishes, so its rows wait for that cap (any call, response or turn end of the agent restarts the 30 minutes, and a row whose loop is heard is a normal subagent row). A teammate resting between turns counts as alive: its bar does not auto-close.
- **A click on an agent row** (app) opens the app's own panel for that agent, where you can follow and stop it. Where the app has none to show (mobile, or an agent it no longer knows), the mod's agent pane opens instead. In a terminal, click the number beside a row (fullscreen) for the mod's pane.
- **Agent pane.** `/better-clawd-agent n` opens the mod's own pane for an agent: task, model and effort, steps, time, tokens, the latest 12 calls of its timeline (older ones are counted), the messages sent to it and the replies that came back, and the start of its answer, which comes first once the agent is done. The pane follows the agent while it works and keeps the last data after the row folds away.
- **Sounds.** Two play: a chime when a bar turns amber because it waits for your answer, including when a turn ends on a question (`decision.wav`), and one when a bar finishes (`done.wav`). Nothing plays on an error. The `error` state is reached only by the `Agents` bar, red while a finished batch holds a failed agent, and is silent: an agent's failure is Claude's to handle. Sounds can be turned off in the settings window.

<details>
<summary>How the time left is estimated, and how far off it is</summary>

A task bar's percent is the time worked over the time worked plus the time left, not a count of steps. What is left is a weighted mean of three guides (`hooks/shared/progress.ts`): the usual time of such work, Haiku's latest judgement, and the time already spent. The usual time of a step comes from its words, corrected by the pace of the steps already done and by how long jobs with like words took on this computer; that of an agent from how long 1327 past agents ran and from this computer's own agents, an agent that waited for you left out, the more so the more alike they are (`hooks/shared/history.ts`), so the estimates get better with use. The job's look says how long each open step still takes. The `Agents` bar is as far as its agents together and ends with the longest of them, and a step ends no sooner than the agents at work under it. The clock stands while the bar waits for you, while a permission dialog or a question holds the work up, and between turns (it runs on while another agent works), and no share goes back while its list stays the same. Treat it as rough. Looked at at any moment of their run in the author's own sessions (992 task lists and 1327 agents), a list's share was off by about 17 points on average and an agent's by 16, and the time left by a factor of 2 to 3. The `plan` bar goes by its count.

</details>

<details>
<summary>When the looks run and what they cost</summary>

While a bar is at work, the list and each agent at work (up to 40) has a small `$.model.complete` request of its own that says how long it still needs. The list's also gives the job a short title and names what is being worked on now, an agent's gives the agent a title (`hooks/shared/scout.ts`). They are not part of the conversation: no message, no context, no prompt cache touched, nothing waits for them, and nothing they say reaches Claude. What they are told is listed under "What it sends and keeps". An item is looked at 3 s after it appears, the list again when a step changes (15 s apart at least), and all that are at work every 45 s to 3 min; less often when more than eight are, and a third as often while no tool call is heard. A look that fails is asked for later and later, and four failures in a row rest all of them for 5 min. Six requests at a time and 200 per item at most; none in headless runs, on a bar at rest, while the bars are hidden, or with the switch off. The default is Haiku at low effort. **A look for each step** adds a second opinion on every open step at about twice the requests; it is off, as it changed nothing when replayed over 26 past lists (time left off by a factor of 2.4 with and without). A title once given stays; a teammate keeps its own name before it.

</details>

## Commands

The same on both screens.

| Command | What it does |
|---|---|
| `/better-clawd` | Hides or shows the bars, for this session. |
| `/better-clawd-clear` | Removes every bar. |
| `/better-clawd-fold` | Folds or shows the agent rows (each bar with rows also has a fold button, in a terminal in fullscreen). |
| `/better-clawd-autoclose` | Turns on, or off again, a finished bar leaving on its own after `doneBarSeconds`. On by default. Off, a finished bar stays until it is closed. |
| `/better-clawd-settings [tab]` | Opens the [settings window](#settings). |
| `/side [question]` | Opens the side chat, and asks the question when there is one. |
| `/better-clawd-agents` | Lists the agents with the numbers their rows carry. |
| `/better-clawd-agent n` | Opens the mod's own pane of agent number `n`. |

The names before still work: `/progress`, `/progress-clear`, `/progress-agents` (now `/better-clawd-fold`), `/progress-autoclose`, `/progress-settings`, `/mel-agents` and `/mel-agent`.

## Options

Set in the plugin's options (`/config`):

- `doneBarSeconds` (default 30): how long a finished bar stays while auto-close is on.
- `twinkle` (default on): animates the dots of the fill and the agent rows; off, they are drawn still (clocks, glides and status dots still move). To stop those too, use **Performance mode** in `/better-clawd-settings`; the clocks still count.
- `minAnswerChars` (default 80): the shortest answer that gets a next-steps card.
- `suggestSkills` (default on): send the session's slash command names with the next-steps request.

Everything else is in the settings window and is remembered across sessions.

## What it sends and keeps

The mod has no server and no telemetry. Its model calls are the looks at a bar at work (titles and time estimates; one small request per list and per agent now and then, and in a terminal one or two for a small job of over 10 seconds), the optional Next steps card (one per eligible turn end, off by default), the side chat (one per question you ask in it), agents you start from the card and, in the desktop app, You should know (at most two per long turn). Each has a switch, and a model and effort of its own in the Models tab (an agent from the card: a model alone).

Its requests go through Claude Code to the same provider as your session, and **count toward your usage**:

| Request | What is in it | Switch in `/better-clawd-settings` |
|---|---|---|
| The looks (on) | Step titles and times, and for steps of a task list the first 160 characters of what Claude wrote about each; titles and times of like past steps; the first 160 characters of your request where a terminal job has no list; titles and times of up to three past jobs or six past agents with like words, from any project; for each agent its type and model, the first 700 characters of its prompt and the first 240 of its latest message; for the latest 8 calls the description, file name, search text or host | Haiku titles and times; A look for each agent leaves out the agents' prompts and messages |
| You should know (on, desktop) | The conversation itself, from the prompt cache, on the session's model; at most two per long turn | You should know |
| Next steps (off) | The conversation itself, from the prompt cache, after an answer, and the session's slash command names (unless Suggest commands is off) | Next steps |
| Side chat (only when you ask) | The conversation itself, with your question and the last six of that side chat | Side chat |
| An agent from the card (only when you press) | The latest of the conversation as text, and the suggestion | Buttons on the card |

With Haiku, Sonnet, Opus or Fable picked for Next steps, You should know or the side chat, that request gets the latest messages of the conversation as text (up to 24 000 characters, what looks like a secret taken out) instead of the whole.

Those prompts, messages, descriptions and search texts are free text and may quote anything, a command or a path among it. What looks like a password, token or key is taken out first, but that is a net with holes: if your agents' prompts must not reach another request, turn the looks off. A Bash command or a call's result is never sent.

**Context.** Every session gets the short description of the reference skill (about 150 tokens). The app gets nothing else unless you turn on **Short replies** on the Desktop tab (about 240 tokens with the 1st and every 10th prompt). A terminal session also gets the `steps` tool (about 120 tokens, while **Always list steps** is on) and notes beside your prompts, sized here at 4 characters a token:

| Note (terminal) | With the 1st and every 10th prompt | With the others |
|---|---|---|
| List of steps | about 240 | about 60 |
| Short replies | about 180 | nothing |
| Drawings, or diagrams where there are no pictures | about 240, or 120 | nothing |

The notes go with prompts and not in the system prompt, which mods cannot add to on a managed computer. On three small jobs with Sonnet the `steps` tool took 17 requests and 7,177 output tokens against 20 and 9,405 with the task tools, one run each: indicative only. The replies of the mod's commands stay in the conversation, as those of other commands do.

**On your computer** it keeps, in Claude Code's plugin store: your settings, the bars of the last 20 sessions, when bars were last closed in up to 200 sessions, the last 30 notes of You should know with the last 30 marked Knew this, and for the time estimates the titles and durations of the last 300 finished jobs, 300 finished agents, 300 finished steps and 300 small jobs without a list, with the minutes Claude gave for a step where it gave any. The notes and the durations are for all projects together, so one from one project can be part of a look in another. **Forget** on the Progress tab clears the times. Drawn pictures are [cached](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#visuals). It also reads the stores of its earlier names (see [Coming from the two mods](#coming-from-the-two-mods)), the desktop app's `config.json` for its language and nothing else, and on Windows the registry's language setting.

## Display profiles

The terminal has one profile, set in the **Terminal** tab of the settings window; the desktop app and mobile share another, set in the **Desktop** tab. The Desktop tab also has **Short replies** (off), which is no part of the profile: it asks Claude for the answer first and little else, in app sessions. Clean also hides calls that failed or were refused, so use it only where you trust what runs without asking. The profile changes the drawing alone: the stored conversation, permission dialogs and what the model reads stay as they are, and in a terminal `ctrl+o` always shows every row.

| Setting | Clean | Balanced | Full (default) |
|---|---|---|---|
| Tool calls | Hidden | Compact (the call, no result) | Full |
| Failed calls, Working notes, Task notices | off | on | on |
| Plan bars | on | on | on |
| Agent rows, with each agent's own task progress | on | on | on |
| Status line (terminal) | on | on | on |
| Turn time (terminal) | off | on | on |
| Tips and offers, Welcome banner (terminal) | off | off | on |

- **List calls** (`steps`, and the task tools while **Always list steps** is on) are not drawn in a terminal in any profile; `ctrl+o` shows them.
- **Never hidden:** questions Claude asks, plan approvals, interrupted calls, published artifacts, sent files and charts.
- **Working notes** are messages Claude writes between tool calls. They show while the turn runs and fold once it has its answer; a turn that ends without one keeps them.
- Choices are kept per computer. The defaults are in `hooks/shared/view.ts`, so two computers with the same version start the same.

## You should know (desktop)

Claude Code's own mod of this name (`cc-plugin-you-should-know@builtin`) shows its notes in the terminal; in the desktop app we never saw it run (December 2026). This is our version for the app, written from what the built-in one does, no code copied.

- **What it does.** While Claude works on a long task, a second look at the conversation asks for the one thing you would want to be told and may miss: a decision Claude made by itself, a result that may be wrong, something left behind, or how something works. Mostly nothing clears that bar and nothing shows. A note is one or two sentences above the message box, tagged `Heads up` or `You should know`.
- **Buttons.** **Ask in side chat** asks about it there. **Learn more** opens a short explanation in the note itself (one more request); **Show less** folds it, and **Ask in chat** beside it drafts a question into the message box and sends nothing. If the explanation does not come, **Try again** asks once more. **Knew this** hides the note and keeps the subject from coming back. **Dismiss** only hides it. Your next message hides it too.
- **When it looks.** On the main thread only, after 8 tool calls and one minute of a turn; once more at the turn's end if that found nothing and 12 more calls followed; never twice within 3 minutes. The app's own task-list calls do not count.
- **Where.** Only with the desktop app on the session and no terminal attached (a terminal has the built-in notes). Should Claude Code's own notes start to show in the app, turn this one off.
- **Cost.** Each look is one fork of the conversation, without tools, on the session's model. It reads the conversation from the prompt cache, so it costs about what one more step of the turn does, and it counts toward your usage. The look does not enter the conversation.
- **Kept.** The last 30 notes shown and the last 30 marked Knew this, as text in the plugin's store on this computer, so they are not repeated.
- **Setting.** The **You should know** switch in `/better-clawd-settings` on the desktop; on by default.

## Next steps

After an answer, a small card under the bars offers prompts you could send next (three, or one to five as you set it), with one marked Recommended and listed first. Press a row (or type its digit, `1` to `5`, into an empty message box) to put that prompt in the box; nothing is sent until you press Send. `0` or the dismiss button on the title's line closes the card, and the next turn of yours hides it. The digits are taken only in an empty box, so when Claude ends with "1 or 2?" a bare `2` presses row 2 instead of typing 2; type it with a word, or dismiss the card with `0` first. The first suggestion also appears as the dim suggestion in the box.

Each row has more behind it:

| Button | What it does |
|---|---|
| Send | Sends the suggestion as your message; a draft in the box stays. A slash command goes to the box instead, for you to run. On the desktop a long one wraps, so you see all of what you send; on mobile one longer than its row is shown whole first, and a second press sends it |
| Side chat | Asks about it in the side chat, apart from the conversation |
| ⋯ Add to box | Puts it after the draft you have |
| ⋯ Give to an agent | Starts a background agent on it, with the latest of the conversation as context, and opens the app's own panel for it. Where the app does not show it, the Background tasks pane opens |
| ⋯ Copy, Remove | Copies it; takes that row away |
| ↻ Other ideas | Asks again, for ones you have not seen (one more request) |

**Buttons on the card** in the settings leaves only the rows and dismiss.

On a terminal band below 76 columns inside the frame, Send and Side chat stand behind ⋯ as well.

Based on next-steps-pretty by Thariq Shihipar (MIT; rebuilt from its README, no code copied).

**When it runs.** At the end of a main-thread turn, when all of these hold: the setting allows the surface you have open, no subagent or teammate is running or waiting, the turn did not end on `AskUserQuestion` or on a wrap-up that asks something (app, see below), and the answer is at least `minAnswerChars` long. Otherwise it is skipped with no call. It runs only after a turn you started (typed at the box, from the Remote Control bridge or a Slack ping, sent with a Send button, or sent by a program through the SDK); a `/loop` or scheduled firing, a cron wake-up inside a live session, a background-task notification and a peer or channel message never start one. It is also skipped in headless runs (`claude -p`), where no surface is attached, and while an agent is pending, running or waiting. A command suggestion (`/name`) is dropped unless the session has that command, and the model may answer `NONE`, which shows no card.

**The app's own box comes first.** When Claude ends a turn with the desktop app's next-step box and it asks you something, with buttons or with steps, this card stays away: no request is made, no card is drawn and no suggestion stands in the message box. A box that comes while the card is up, or while its request is still out, takes the card's place. A wrap-up that is a recap alone, was refused or failed, or for which the app says it draws no box, does not keep the card away.

**Cost, honestly.** Each card is one model call (a fork of your conversation, no tools) that reads the whole conversation back from the prompt cache. It is cheap per call but not free, and it grows with the conversation. Haiku's looks, You should know, the side chat and agents started from the card call a model too. While the card is up its first row replaces the engine's own dim suggestion, which the engine has already generated as a model call of its own; that call is the engine's and this mod cannot turn it off. To stop the card, set Next steps to Off.

**Setting.** Next steps is Off (the default: no card and no model call), Terminal, Desktop or Everywhere. Terminal asks for a card while a terminal is attached to the session, Desktop in sessions that start in an app (mobile too), Everywhere in both; the desktop app has its own next-step box. Options in `/config`: `minAnswerChars` (default 80) and `suggestSkills` (default on; sends the session's slash command names, capped at 6 000 characters, so a suggestion can be a command; off, none are sent).

Suggestions are model text and are cleaned of escape sequences and hidden or control characters before they are drawn or put in the box.

## Side chat

`/side <question>`, or Side chat on a suggestion or a note, opens a pane where you ask about the conversation without adding to it. The answer is written out as it comes; no tool runs, and Claude never sees any of it unless you press **Put in the message box** and send that. Opened from a note, it shows the note on top and answers about it. It is this mod's own pane: a mod cannot start the desktop app's built-in side chat. The app takes `/btw` only from its own message box, on your Enter; sent by a mod it is refused. It ends as that one does: closing the pane stops an answer still being written and ends the chat, and **Reopen the last side chat** in an empty one brings it back. It is empty again after `/clear`, or in the next session.

It runs on the session's model at low effort, for a quick answer. On models before Opus 5.5, Sonnet 5.5, Haiku 5.5 and Fable 5.1 a change of effort makes the first question read the whole conversation anew instead of from the prompt cache, so there it keeps the session's effort. If you turned experimental betas off (`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`) or your organization has a HIPAA configuration, that is so on every model; on Bedrock, Google Cloud and a Claude apps gateway it is so before Claude Code 2.1.347. The mod cannot tell: pick **Session** as its effort in the Models tab there.

## Models and effort

The **Models** tab of `/better-clawd-settings` picks a model (Auto, Session in a terminal or Same as this chat in the app, Haiku, Sonnet, Opus, Fable) and an effort (Auto, Session, Low to Max) for each thing the mod asks: the looks, Next steps, You should know, the side chat, and the agents started from the card (a model alone). **Auto** is what is recommended for each; it is the default, and its card says what it stands for. The effort **Session** names none: the session's own level, or with another model that model's own. The session's own model (**Session**, **Same as this chat**) reads the conversation from the prompt cache and is the only model that sees all of it: another one gets the latest part as text. On older models another effort than the session's makes the first request write that cache anew. **How often** sets the pace of the looks. If you turned experimental betas off (`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`) or your organization has a HIPAA configuration, that is so on every model; on Bedrock, Google Cloud and a Claude apps gateway it is so before Claude Code 2.1.347.

<details>
<summary>What Auto was chosen by</summary>

Measured on 30 December 2026 on the author's own work, so indicative only:

| Request | Compared | Found |
|---|---|---|
| Titles and times | 48 moments of 24 past lists, each judged by Haiku at low, medium and high effort and by Sonnet at low | The time left was off by a factor of 2.0 to 2.1 with Haiku at every effort, and 1.8 with Sonnet at eleven times the cost |
| Next steps | 14 moments of past conversations, scored blind by Opus from 1 to 10 | Opus with the whole conversation 7.7, Sonnet with the latest part 6.8, Haiku 4.5 to 4.9, which more often asked for what was done already. On the session's own model a lower effort was no faster and no cheaper |
| Side chat | 2 questions about code that was read, in 3 sessions | Haiku and Sonnet had not seen the files and could not say. On the session's model low effort was as right as extra high, in about three quarters of the time |
| Agents | Not measured | The task is open and may change code, so it gets the model you work with |

</details>

## Context bar (desktop)

On the desktop app the footer row under the message box, beside the model picker, shows the time left in the [prompt cache](#prompt-cache-desktop), then one chip with the tokens in use against what full means: `276k / 600k`, then the ⚙. Full is the auto-compact window (the app's "Auto-compact at"), or the model's window where none is known. The chip is dim under 70 %, has a `▲` from 70 % and a `⚠` from 90 %. The app draws this row as text and chips only, so there is no drawn bar.

Click either figure to open the **Context** pane:

- **Session.** The tokens in use against the auto-compact window (`424k / 600k (71%)`).
- **What `/context` tells.** The model, the auto-compact window and where it comes from, a bar and a row for each category (system prompt, tools, memory files, messages, free space and so on), then the lists behind them: messages by kind and by tool, MCP tools, memory files, skills, agents and more. A list opens at a click, the heaviest first. Estimates show at once and exact counts take their place. **Count again** reads them anew; the pane does not do that by itself.
- **Agents.** A line for each live agent or teammate (running, waiting or idle) with its model, its tokens and its share of its own window, amber from 70 % and red from 90 %. Click one to open the app's own panel for that agent.

What it costs: no model call and no usage. The exact counts are the token-count requests `/context` itself makes, which are free and have a rate limit of their own. The chip comes from the engine's own `$.session.usage()` and the `session.measure` event, read again every second while Claude works and every 30 s between turns. The auto-compact window comes from local estimates (about 40 ms), read only while a desktop draws the chip: after a turn, when the model's window changes, and every 15 s (once a minute between turns).

- The **Context bar** row in `/better-clawd-settings` hides the chip; it is on by default.
- If the window size is unknown only the tokens in use show; an agent with no window shows its tokens alone.
- Desktop app only: mobile does not get it.

## Prompt cache (desktop)

First in the footer stands how long the conversation stays in the prompt cache, as `● 47m` in green, yellow in the last 10 minutes, red in the last 2 (seconds in the last minute), and a dim `○ cold` once it has expired, when your next message pays for the whole conversation again. A cache that lives 5 minutes goes from green to red at 2. It counts down between turns and starts again with each request (`hooks/shared/cache-figure.ts`).

- The **Prompt cache** switch in the Progress tab of `/better-clawd-settings` on the desktop hides it; it is on by default.
- It comes with the same read as the context figure: no model call, no token cost. It has no count of misses, as the engine tells a mod none.

## Backdrop (desktop)

A picture behind the desktop app's window, in every app session where the mod is installed, local or over SSH. There are 39: Cozy Desk (our own pixel art), and all 38 scenes of Anthropic's theme-examples plugin (25 pictures, 13 of them in a dark and a light version). The default is Off. Open the list with `/better-clawd-settings backdrop`, or the Backdrop row of the Desktop tab; **Use** shows a picture at once, **Off** gives the app its own look back.

They stand still until you turn on **Animated and interactive** (Desktop tab, or on top of the Backdrop list; off by default). Then nine of the pictures, 18 entries with their dark and light versions, move and answer the pointer: Duck Pond, Falling Sand, Field Lines, Garden Beetles, Koi Pond, Ripple Tank, Sea Sparkle, Semicolony and Star Chart. The other 20 scenes move, and Cozy Desk has no motion. The list says which does what. Motion uses the graphics card while the window shows, and Reduce Motion keeps every picture still. None plays a sound. The app's text follows the picture, so a light one turns the app light. Other open sessions take a new choice when they next start. A phone attached to the session may show it too. One theme stands per session, so another mod that sets one can replace it.

Cozy Desk is drawn by `art/cozy-desk.py`: change it there and run it again. The other scenes are files of theme-examples 0.6.0 (Apache 2.0, `hooks/desktop/scenes/LICENSE`), copied unchanged, the shaders of the interactive ones in `hooks/desktop/scenes/live`; `hooks/desktop/backdrops.ts` removes the animation while motion is off.

## Sudo status

For a computer that gives out passwordless sudo for a time, as a file in `/etc/sudoers.d` that a systemd timer removes. Off, and nothing is looked at or run, unless `~/.claude/mels-better-clawd.json` says where to look:

```json
{ "sudo": { "grant": "/etc/sudoers.d/example-grant", "timer": "example-grant.timer" } }
```

(`~/.claude/mels-better-claude.json` and `~/.claude/mel-progress.json`, its old names, are still read, in that order.) The terminal footer then says `sudo off` (dim), `sudo 1h 24m` (amber, the time left; seconds in the last minute) or `sudo on, no timer` (red: a grant that will not end by itself); the desktop app shows `sudo 84m` first in the footer, in minutes alone, or `⚠ sudo on` for a grant with no timer, and nothing while sudo is off. The app gives that row a fixed width, so the context figure drops its limit (`237k` in place of `237k / 600k`) while sudo shows. It looks every 5 s at the file's presence and reads the timer with `systemctl list-timers`; it never runs sudo and cannot grant, extend or revoke. The Sudo status switch in the Terminal or Desktop tab hides it.

## Known limits

- **Times are rough.** Replayed on the author's sessions, the time left was off by a factor of 2 to 3.
- **The bar of an approved plan does not follow the work** until Claude makes a list of it, which then takes its place. Without a list it stays until you close it, with ✕ or `/better-clawd-clear`.
- **Claude may still skip the list** (terminal). The mod asks for one and cannot force it. You then get the line for small jobs instead.
- **If Claude uses the built-in task tools** in a terminal, they fill the bar too, and Claude Code shows its own list beside it. `Ctrl+T` hides that.
- **On a managed computer** (managed settings, or a Team or Enterprise login) an agent's row shows that it waits for approval only when no other call could be the one that asks.
- **Screen readers:** in a terminal the times and agent rows are drawn as cells, not as text. `/better-clawd-agents` lists the agents as text.
- **The app's plugins do not run in WSL sessions.**

## Troubleshooting

| You see | What to do |
|---|---|
| No bars in a terminal after the update | Follow [Coming from the two mods](#coming-from-the-two-mods) |
| No bar for a job with several steps (terminal) | Check that **Always list steps** and Plan bars are on in `/better-clawd-settings`, then start a new session |
| A drawing shows as code | Read the line under it. **Real pictures** on the Replies tab says why there are no pictures here |
| No bars at all | Type `/better-clawd`. If it says the bars are now hidden, type it again |
| Clicks do nothing, no ⚙ or Send button (terminal) | Switch to fullscreen: `/tui fullscreen` |
| Too much movement | Turn on **Performance mode** on the Progress tab, or Claude Code's own Reduce motion |
| Bars too dark or too light (terminal) | Set **Bar shade** on the Progress tab |
| No chime over SSH | It comes as a notification: see [Ghostty and SSH](https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md#ghostty-and-ssh) |

Something else? [Open an issue](https://github.com/melementi/mels-better-clawd/issues).

## Coming from mels-better-claude or mel-progress

This mod was called `mels-better-claude`, and before that `mel-progress`. To move an installed one over, run:

```
claude plugin marketplace update mel-mods
claude plugin install mels-better-clawd@mel-mods
```

Then start a new session or run `/reload-plugins`. Claude Code rewrites the old name to the new one in your settings, the four [options](#options) set in `/config` included, and says once that the plugin was renamed. The first session after the marketplace update may start without the mod and say that it is `not cached ... run /reload-plugins`: Claude Code installs it meanwhile, and it loads after `/reload-plugins` or in the next session.

At its first start the mod takes over what the old one stored: your settings, the notes of You should know, the learnt times and the saved bars. The old file is not changed.

## Working on the code

The repository holds this plugin in its `mels-better-clawd/` folder and the marketplace `mel-mods` in `.claude-plugin/marketplace.json`. The layout, the checks and the rules for releases are in [CONTRIBUTING.md](https://github.com/melementi/mels-better-clawd/blob/main/CONTRIBUTING.md).

## Credits and license

MIT, see `LICENSE`. The Typst packages in `render/packages/` keep their own licences (LGPL and MIT among them): see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). The backdrop scenes of theme-examples are Apache 2.0 (see [Backdrop](#backdrop-desktop)).

- Forked from plan-progress by Kirill Serditov (zycck/claude-mods), MIT: version 1.0.0, upstream commit aa1c260.
- Next steps is based on next-steps-pretty by Thariq Shihipar (MIT; rebuilt from its README, no code copied).
- The way a drawing reaches Typst comes from [Intelligent UI](https://github.com/razorback16/cc-intelligent-ui) by razorback16 (MIT).
