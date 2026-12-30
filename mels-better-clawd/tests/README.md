# mels-better-clawd tests

## Offline (no session needed)

The real `hooks/register.tsx` (and the files of the mod it imports, such as `hooks/shared/tasklist.ts`, `hooks/shared/agents.ts`), compiled and driven through its hooks with a stub engine.

```bash
cd mels-better-clawd/tests
# Node 22.15 or newer: engine.mjs loads each case afresh with registerHooks
npm ci                                           # once: esbuild, for compile.cjs
node compile.cjs ../hooks/register.tsx register.mjs
node -r ./b64-polyfill.cjs regress.mjs          # expected behaviour, must print "all passed"
node -r ./b64-polyfill.cjs scenarios.mjs        # the audit cases of the original plan_progress and 4 newer ones; a case of removed behaviour prints GONE with the reason
node compile-check.mjs                           # compile.cjs on files in subfolders, must print "all passed"
node boundaries.mjs                              # what shared/ and desktop/ may not do to each other, and that no terminal code is left; breaks still allowed are listed in it
node names.mjs                                   # the mod's name and the marketplace's renames agree, must print "all passed"
node together.mjs <CLI mod folder>              # both mods loaded in one session; skipped without the folder beside this repo
node types.mjs                                   # types/index.d.ts holds types/shared.d.ts as it is, must print "all passed"
node --test sync.test.mjs                        # scripts/sync-shared.mjs, the copy of the shared code into the CLI mod's repo, on temporary folders
node boundaries-check.mjs                        # boundaries.mjs on a fixture with one break of each kind, must print "all passed"
node golden.mjs check                            # every drawing as recorded in golden/hashes.json; `record` rewrites it after a wanted change
node -r ./b64-polyfill.cjs look.mjs             # writes look.html: the bars as the desktop draws them, at several widths, for a browser (LIGHT=1: light)
```

Compiling writes `.mjs` files into `shared/` too, so `sync.test.mjs` and the sync script come first, never after a compile in this folder.

`shared/` holds the cases that use only shared code; `scripts/sync-shared.mjs` copies it into the CLI mod's repo, so a case there runs in both mods (`const SURFACE` in a plugin test picks the mod's own surface; the cases of a feature only the terminal mod has, the buttons beside the prompt, are skipped here). `regress.mjs` and `scenarios.mjs` run their own cases and `shared/regress-cases.mjs` / `shared/scenario-cases.mjs`, written with `shared/harness.mjs`.

Run the harness scripts with `node -r ./b64-polyfill.cjs` (Node before 25 lacks `Uint8Array.prototype.toBase64`, which the mod uses; the engine has it).

The mod has no tool that builds a bar from stages. The harness builds the several-stage bars most cases need with `legacy-bars.mjs` (a test fixture: the old `plan_progress` builder, never shipped) through `E.call`; the task-list paths go through `E.updatePlan` and `E.taskTool`, and `shared/tasklist.test.ts` (plugin test) covers the pure mapping.

The scripts write `.mjs` files and `look.html` here, so run them in a copy of the folder.

Another build: compile it anywhere with `stub.mjs` next to it, then `node regress.mjs file:///abs/build.mjs` (`ONLY=case1,case2` runs only those cases) and `node scenarios.mjs file:///abs/build.mjs [case prefix]`, which writes `build.results.json` next to the build.

`claude plugin test mels-better-clawd` runs `shared/strip.test.ts` (no network on session start, no system prompt section, edits never denied), `shared/tasklist.test.ts`, `shared/agents.test.ts` (agent detail records: steps, tool log, live tokens, teammates, messages, killed agents) and `rows.test.ts` (agent rows: `tool · N steps · 42s · 18k`, narrow widths, team header, "+N more") and `pane.test.tsx` (click a row, the agent side pane, `/better-clawd-agents`, `/better-clawd-agent <n>`) and `tuning.test.tsx` (models and efforts, the card's buttons, the side chat, the move from mel-progress) and `native-first.test.tsx` (the app's own agent panel and next-step box come first, the side chat's effort, what the Context pane shows), among others, with the engine's own test kit; for `tsc`, load the mod once with `claude --plugin-dir mels-better-clawd`: Claude Code then writes its API types into `mels-better-clawd/.claude-plugin/types`, with a `tsconfig.json` to extend.

## Live demo (in a Claude Code session, after the mod has reloaded)

Ask Claude: "run the mels-better-clawd live demo from tests/README.md". The steps are fixed, so every run looks the same.

1. Make a task list of three items, "Routes", "Services", "Summary" (the bar `session` in the desktop app, `tasks` in the terminal), the first one in progress.
2. In one message, three background agents, model haiku, read-only:
   - "Count route files": Glob `**/+page.svelte` and `**/+server.ts` (no node_modules), Read two, reply with both counts.
   - "List service modules": Grep `class ` under src, Read one match, reply with the count.
   - "Check package scripts": Read package.json, Glob `**/*.test.ts`, reply with both counts.
3. Add the items "Components", "Styles", "Icons" to the task list.
4. In one message, two background agents, model haiku, read-only:
   - "Count Svelte components": Glob `src/**/*.svelte`, Read one, reply with the count.
   - "Find icon imports": Grep icon imports and `<style` in .svelte files, reply with the library and the count.
5. As each agent reports, mark its item completed in the task list.

What to look at: strips under the bar with tool word and a live clock, the pill showing the time on hover, step and stage checkpoints with their times on hover, strips folding 5 s after the last agent, a finished bar in green dots, its wave streaming at half the running speed, with the time in its pill.
