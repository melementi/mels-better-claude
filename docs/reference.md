# Terminal reference

What mels-better-clawd does in a terminal. Everything that holds for both screens is in the [README](../README.md): [settings](../README.md#settings), [commands](../README.md#commands), [display profiles](../README.md#display-profiles), [models and effort](../README.md#models-and-effort), [next steps](../README.md#next-steps), [side chat](../README.md#side-chat), [sudo status](../README.md#sudo-status) and [what it sends and keeps](../README.md#what-it-sends-and-keeps).

- [Replies tab](#replies-tab)
- [Bars and agent rows](#bars-and-agent-rows)
- [Prompt buttons](#prompt-buttons)
- [Visuals](#visuals)
- [Short and folded replies](#short-and-folded-replies)
- [Ghostty and SSH](#ghostty-and-ssh)
- [Terminal notes](#terminal-notes)

## Replies tab

What an answer looks like, and what is offered after it.

| Setting | Default | What it does |
|---|---|---|
| Short replies | On | Asks Claude for the answer first (see [Short and folded replies](#short-and-folded-replies)) |
| Fold long replies | Off | Shows the start and the end of a long reply; `ctrl+o` shows it all |
| Visuals | On | Diagrams, charts and images in the conversation (see [Visuals](#visuals)) |
| Real pictures | | Only where pictures cannot show: why, and **How** to get them |
| On this Windows PC | On | Only in a session on Windows itself; off, sessions over SSH still draw |
| Older picture add-on | | Only while that add-on is on: turns it off |

Below these stand the [Next steps and side chat rows](../README.md#settings).

## Bars and agent rows

How a bar reads, its colours, the sounds and how the time left is estimated are the same on both screens: see [What it shows](../README.md#what-it-shows).

### Where the bars come from

- **The mod's `steps` tool.** One call makes the list, with minutes for each step; a later call moves to step `at` or adds steps with `add`. It only changes the bar, so it runs without asking unless a rule of yours refuses it. When a turn ends with an answer and only the last step is still under way, the bar finishes (not while an agent works under it). A subagent's call does not move it.
- **Claude Code's task tools** (`TodoWrite`, `TaskCreate`, `TaskUpdate`) fill the same bar when Claude uses them. An empty `TodoWrite` clears it. A `TaskUpdate` from a subagent or teammate moves a step of the main list, not one of its own list; one with no bar to change (a reload lost it) is ignored.
- **Always list steps** (on) registers the tool and asks for its use, in a note beside your prompts, on jobs of three or more actions. The whole note goes with the first prompt and every tenth after it, a short one with the others, and none with slash commands or while the bars are hidden. It replaces the earlier use of `CLAUDE_CODE_ENABLE_TODO_TOOLS`: a value the mod had set is taken back, one you set is left alone.
- **Plan mode.** A plan approved through `ExitPlanMode` becomes the bar `plan`, with its stages and sub-steps. It shows the plan and does not follow the work, as nothing tells the mod which step is done. Once Claude makes a list, that takes the plan's place, with its agents; without one the bar stays until you close it (✕ or `/better-clawd-clear`).
- **Agents** started while no task is open get the mod's own bar, `Agents`.

### The line for small jobs

A job without a list gets one line instead of a bar, e.g. `● Renaming the login field  ~20-40s  Editing · 3 calls · 12s`.

- It comes with the first tool call and goes when the turn ends, without a chime. A list made midway takes over and keeps the time so far, and an `Agents` bar takes its place.
- After 10 seconds one small Haiku request names the job, and a second one a minute later if the first gave nothing. Until then the tool stands in its place.
- The range is what the middle half of similar small jobs on this computer still took. It shows only once enough are known (4 with like titles, or 12 of the same model) and they agree well enough. Turns that waited for you are not learnt from.
- **Line for small jobs** on the Progress tab turns it off.

### Agent rows and pane

- **Frame.** A dotted line in your theme's text colour (white on a dark theme) runs around all the mod draws above the prompt: the bars, the line for small jobs and the Next steps card. The notes of Claude Code's own You should know mod ("Heads up") stand in it too, under a line of their own. What other mods draw there stays below it. It is left out where the band is narrower than 48 columns or has under 10 rows of room: about a window of under 32 rows, or a long draft in the message box. The buttons beside the prompt and the footer are not in it.
- **Little room.** Rows over the band's room collapse into `+N more agents · M done`. The row number is left out of a row below 32 columns, where the row's own words come first; `/better-clawd-agents` still lists the numbers.
- **The pane.** Click the number beside a row (fullscreen terminal), or type `/better-clawd-agent n`, to open that agent's side pane: task, model and effort, steps, time, tokens, the latest 12 calls of its timeline (older ones are counted), the messages sent to it and the replies that came back, and the start of its answer, which comes first once the agent is done. The pane follows the agent while it works and keeps the last data after the row folds away.

### Footer

The ⚙ that opens the settings window, in the fullscreen terminal. With [sudo status](../README.md#sudo-status) set up, that stands before it.

## Prompt buttons

Beside the message box, two buttons (fullscreen terminal only, Claude Code 2.1.331 or later):

- **Send** (↑): sends what is in the box as your own message and clears it. It is not Enter: `@file` mentions and pasted images are not expanded, and a draft whose first word is a `/command` the session has is run as that command (`/compact`, `/clear`) rather than sent as text; a command-like `/name` the session lacks is not sent and the box is left as it is; other text that merely starts with a slash (`/etc/hosts is wrong`) is submitted as text, though the engine's own check may refuse it, which shows the usual toast and puts the draft back. Nothing happens on an empty box. Pressed while a turn runs, the engine handles it as it does a message submitted then. If the send fails or is refused (a Stop, a blocking hook, a limit), a toast says so and your draft is put back in the box; if you typed something new meanwhile, the old draft goes after it on a new line.
- **Voice** (🎙): shown only when the session has the `voice` command. A press runs `/voice` as if you had typed it; if the session refuses, a toast says why. There is no lit "listening" state: the engine gives mods no dictation signal, and a guessed toggle would drift out of step.

The **Prompt buttons** switch in `/better-clawd-settings` turns both off; on by default. They need no model call.

## Visuals

With **Visuals** on (the default), parts of the conversation are drawn. Claude is told which kind to write by a note beside your prompts.

| What | How it shows |
|---|---|
| A `typst` block | A picture, where the terminal shows pictures and Typst is installed; else its source. The packages [cetz, cetz-plot and fletcher](../mels-better-clawd/THIRD-PARTY-NOTICES.md) come with the mod |
| A `mermaid` block | Characters, in any terminal: `flowchart`/`graph` (no `subgraph`), `stateDiagram` (no nested states or notes), `sequenceDiagram` (messages only, up to 8 participants), `xychart` (values of 0 or more) and `pie`. A flowchart takes up to 30 nodes and no edge from a node to itself |
| A `markdown` or `md` block | Its Markdown, in a frame |
| Image files (`png`, `jpg`, `gif`, `webp`, `svg`) | Pictures under a reply that names them as `![text](path)`, under `SendUserFile`, and small under a `Read` of one that Claude Code does not show itself. Up to 4 in one place; a moving image shows its first frame |

**Where pictures show.** kitty, Ghostty and, in fullscreen, iTerm2. Another terminal with kitty's Unicode placeholders (Rio 0.5.32 or later) needs `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1`, set where Claude Code runs, before you start it; on Windows too, and over SSH (iTerm2 needs it there as well). A terminal that cannot draw them shows boxes then. There are no pictures inside tmux or screen, in background sessions, or in other terminals such as PowerShell or Windows Terminal: there `typst` blocks stay source and Claude is asked for `mermaid`.

**Pasted images.** Each image in your draft shows small above the prompt, in the frame of the bars, beside the number of its `[Image #1]` tag. As many stand side by side as fit; `+2` counts the rest. They go when you send the message or delete the tag. Where pictures cannot show, or the band is too low for them, a line says `#1 · 1280×720`. The files are the ones Claude Code itself keeps for the session, and none is sent anywhere. In a terminal that shows pictures Claude Code opens a larger preview of its own while the cursor is at a tag, right after a paste too. While the mod Claude Image View shows your images, this one does not. An image over 2 MB needs Typst; without it, its number and size stand.

**Typst.** Drawings need [Typst](https://typst.app) on the computer that runs Claude Code (Windows: `winget install Typst.Typst`; else `brew install typst`, `cargo install typst-cli` or a release). A small PNG shows without it.

**Switches**, on the Replies tab: **Visuals** (all of the above), **On this Windows PC** (only in a session on Windows itself; off, sessions over SSH still draw), and **How** beside **Real pictures** where there are none.

**When it fails.** A `typst` block that does not compile, takes over 20 seconds or comes out too large shows its source with `Not drawn:` and the reason. A `mermaid` block that cannot be drawn whole, or does not fit the width, shows as source. An image shows `Image not shown:` and the reason (20 MB at most). While a picture is being made it says `Drawing…`.

**On this computer.** Pictures are kept in `mels-better-clawd` under `%LOCALAPPDATA%` (Windows), else under `$XDG_CACHE_HOME` or `~/.cache`, in a folder only you can read. When a session first uses it, pictures older than 30 days and those over 500 are removed. Nothing goes over the network: Typst runs with the mod's own packages and a proxy that leads nowhere, can read no file of yours while drawing a block, and images on the web are not fetched.

**Limits.** Typst's memory is capped (4 GiB) on Linux only, not on Windows or macOS. Blocks inside lists are not drawn.

**The older add-on.** If [mels-intelligent-ui](https://github.com/melementi/mels-intelligent-ui), which turns whole replies into pictures, is on (not on Windows), it draws instead and the mod draws no pictures. The **Older picture add-on** row turns it off, once Claude is idle. The mod no longer installs it.

## Short and folded replies

On the Replies tab, under **Length**.

- **Short replies** (on in a terminal; in the apps a switch of its own on the Desktop tab, off). A note asks for the answer first, then little: a few bullets or a small table, under 60 words outside tables. Errors, failed or untested things, warnings and decisions keep what you need to act. How Claude investigates and checks is not changed, but its final reply is written shorter, so the short one is what stays in the conversation. To get more, ask for detail or the full text.
- **Fold long replies** (off). The screen shows the beginning of a long reply, its code blocks and a short last paragraph, with `… N more lines, ctrl+o shows them` in between. The reply itself stays whole in the conversation.

## Ghostty and SSH

Over SSH the mod runs on the other computer, so install it on the machine that runs Claude Code, version 2.1.331 or later. It sees `SSH_CONNECTION` or `SSH_TTY` and then:

- **Bar shade.** Light or dark comes from your Claude Code theme, never from the server's desktop. With the theme on `auto` the bars are dark: pick **Bar shade** in `/better-clawd-settings`, Progress tab, if your terminal is light. A shade picked there also wins without SSH.
- **Frames.** Moving bars are sent twice a second and do not glide.
- **Chimes** arrive as notifications through Claude Code's own channel. With `preferredNotifChannel` at `auto` (the default), a desktop notification appears only when Claude Code (2.1.326 or later, outside tmux) detects Ghostty; with nothing detected, `auto` shows nothing (see **Colours and detection** below). For a bell instead set the channel to `terminal_bell`; for a sound with it, set Ghostty's `bell-features`, where `audio` also needs `bell-audio-path`. Claude Code may send its own notification for the same moment.
- **Copy** goes to your terminal. With `clipboard-write = ask` Ghostty may ask first, and the mod cannot tell if you refuse.
- **Colours and detection.** For the server to learn that your terminal is Ghostty with true colour, its sshd needs `AcceptEnv COLORTERM TERM_PROGRAM TERM_PROGRAM_VERSION`, and your side must send them, for example with Ghostty's `ssh-env` shell integration (plain `ssh` does not). Or use Ghostty's `ssh-terminfo` shell integration.
- **A dropped connection.** Reconnect and run `claude --resume`: bars and settings come back.

## Terminal notes

- `/better-clawd` hides the bars for the session at hand: after `/clear`, `/resume` or a restart they show again. To keep them off, turn off Plan bars on the Terminal tab.
- Clicks reach the mod in the fullscreen terminal only: there a bar has a ✕, a bar with agent rows a fold button, a row's number opens its pane and the footer has the ⚙. Outside it, use the commands.
- Light or dark bars: with Bar shade on Auto, an Omarchy theme wins; otherwise a theme you picked; otherwise, with the theme on `auto` (or the default in macOS's Terminal), the appearance of macOS or GNOME. Omarchy, macOS and GNOME are read only while a bar is on screen and at most every 5 s; a computer that has none of them is not asked again. See [Ghostty and SSH](#ghostty-and-ssh) for SSH.
