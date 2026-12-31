---
name: mels-better-clawd
description: Reference for the mod mels-better-clawd (also asked about as mels-better-clawd-cli, mels-better-claude or mel-progress) in a terminal, the desktop app or on mobile. Load when the user asks about its progress bars, agent rows, /better-clawd commands or /side, settings window, display profile (hidden tool calls or rows), next steps, side chat, You should know, context figure, backdrops, diagrams and images, short or folded replies, or SSH.
---

# mels-better-clawd

One mod for the terminal, the desktop app and mobile (phones are not tested). Not affiliated with Anthropic. A session is a terminal's or an app's by where it starts. `mels-better-clawd-cli` was for a few days a separate terminal mod; it is part of this one again. `mels-better-claude` and `mel-progress` are older names.

Bars come from the task tools (`TodoWrite`, `TaskCreate`, `TaskUpdate`), the app's `update_plan`, plans approved with `ExitPlanMode`, subagents and teammates (one row each) and, in a terminal, the mod's `steps` tool. The `steps` tool is the only thing for Claude to call. With **Hide the app's task list** on (Progress tab, off by default) the mod answers `update_plan` itself in the apps, so only the bar shows the steps; go on calling it as usual. A job with no list gets one line in a terminal.

Commands: `/better-clawd` (hide or show bars), `-clear`, `-fold` (agent rows), `-autoclose`, `-settings [tab]`, `-agents`, `-agent n` (the last six all start `/better-clawd-`), and `/side [question]`.

Settings (`/better-clawd-settings`, or ⚙ in the footer; in a terminal the ⚙ needs fullscreen): tabs Progress, Models, then Terminal and Replies (terminal) or Desktop (app), then Claude Code. One set of settings for both screens, except the display profile and features only one screen has. `/config` holds `doneBarSeconds` (30), `twinkle` (on), `minAnswerChars` (80), `suggestSkills` (on).

- On by default: auto-close, sounds, Haiku titles and times, side chat. Terminal: Always list steps, Line for small jobs, Visuals, Short replies, Prompt buttons. App (off by default: Hide the app's task list on the Progress tab, Short replies on the Desktop tab): context figure, prompt cache, You should know.
- Off by default: Next steps (Off / Terminal / Desktop / Everywhere), Performance mode, Fold long replies (terminal), Backdrop (app). The display profile is Full: nothing hidden.
- Display profiles Clean, Balanced, Full change drawing only; `ctrl+o` in a terminal shows every row.
- Visuals: `typst` blocks and images as pictures in kitty, Ghostty and iTerm2 (fullscreen), `mermaid` as characters elsewhere.

No bars in a terminal after updating from the two mods: with both installed before, run `claude plugin marketplace update mel-mods`, then `claude plugin update mels-better-clawd@mel-mods`, and restart. With only the terminal mod, run the first and start Claude Code twice (or `/reload-plugins` after the first start).

For anything more, read `README.md` in the mod's folder (two folders above this file). It links to the terminal reference at https://github.com/melementi/mels-better-clawd/blob/main/docs/reference.md
