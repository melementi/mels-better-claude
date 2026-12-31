# mels-better-clawd tests

## Offline (no session needed)

The real `hooks/register.tsx` and the files of the mod it imports, compiled and driven through its hooks with a stub engine.

| Folder | What is in it |
|---|---|
| `tests/` | What all the checks use: `engine.mjs`, `compile.cjs`, `stub.mjs` and the checks of the source |
| `tests/shared/` | The cases of shared code. Each plugin case runs on both screens (`both.ts`) |
| `tests/desktop/` | The app's cases: `regress.mjs`, `scenarios.mjs`, `golden.mjs` with `golden/hashes.json`, `look.mjs`, `*.test.ts(x)` |
| `tests/terminal/` | The terminal's: the same, without `look.mjs`, and `ssh.mjs` and `drawings.mjs`. `home.mjs` is imported first and sets where sessions start |

The scripts write `.mjs` files, `look.html` and `.golden/` folders, so run them in a copy of the repository. Node 22.15 or newer.

```bash
cd mels-better-clawd/tests
npm ci                                                   # once: esbuild, for compile.cjs and golden.mjs
node compile.cjs ../hooks/register.tsx built/register.mjs
node -r ./b64-polyfill.cjs desktop/regress.mjs           # expected behaviour, must print "all passed"
node -r ./b64-polyfill.cjs terminal/regress.mjs
node -r ./b64-polyfill.cjs desktop/scenarios.mjs         # the audit cases; a case of removed behaviour prints GONE with the reason
node -r ./b64-polyfill.cjs terminal/scenarios.mjs
node -r ./b64-polyfill.cjs terminal/ssh.mjs              # over SSH: shade, frames, notifications, copy, saved bars, width
node -r ./b64-polyfill.cjs terminal/drawings.mjs         # the pictures of a reply, with a stand-in Typst and, where one is installed, the real one
node desktop/golden.mjs check                            # every drawing as recorded in golden/hashes.json; `record` rewrites it after a wanted change
node terminal/golden.mjs check
node boundaries.mjs                                      # what shared/, desktop/ and terminal/ may not do to each other
node boundaries-check.mjs                                # boundaries.mjs on a fixture with one break of each kind
node names.mjs                                           # the mod's name and the marketplace's renames agree
node compile-check.mjs                                   # compile.cjs on files in subfolders
node -r ./b64-polyfill.cjs desktop/look.mjs              # writes look.html: the bars as the desktop draws them, for a browser (LIGHT=1: light)
```

Run the harness scripts with `node -r ./b64-polyfill.cjs` (Node before 25 lacks `Uint8Array.prototype.toBase64`, which the mod uses; the engine has it). `regress.mjs` and `scenarios.mjs` of each screen run their own cases and `shared/regress-cases.mjs` / `shared/scenario-cases.mjs`, written with `shared/harness.mjs`.

The mod has no tool that builds a bar from stages. The harness builds the several-stage bars most cases need with `legacy-bars.mjs` (a test fixture: the old `plan_progress` builder, never shipped) through `E.call`; the task-list paths go through `E.updatePlan` and `E.taskTool`, and `shared/tasklist.test.ts` (plugin test) covers the pure mapping.

Another build: compile it anywhere with `stub.mjs` next to it, then `node desktop/regress.mjs file:///abs/build.mjs` (`ONLY=case1,case2` runs only those cases) and `node desktop/scenarios.mjs file:///abs/build.mjs [case prefix]`, which writes `build.results.json` next to the build.

## Plugin tests

From the repository root:

```
claude plugin test mels-better-clawd
claude plugin validate mels-better-clawd
```

Run the tests alone: beside other heavy work some cases time out. They use the engine's own test kit. For `tsc`, load the mod once with `claude --plugin-dir mels-better-clawd`: Claude Code then writes its API types into `mels-better-clawd/.claude-plugin/types`, with a `tsconfig.json` to extend.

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
