# Working on the code

## Try a local copy

```
claude --plugin-dir mels-better-clawd
```

The mod is TypeScript that Claude Code loads as source: no build step, no runtime dependencies.

## Where things are

The repository holds the plugin in `mels-better-clawd/` and the marketplace `mel-mods` in `.claude-plugin/marketplace.json`. The paths below are in the plugin's folder.

| Path | What it is |
|---|---|
| `hooks/register.tsx` | The hooks: which event runs what |
| `hooks/shared/` | What both screens use |
| `hooks/terminal/` | What only the terminal draws |
| `hooks/desktop/` | What only the desktop app and mobile draw |
| `types/index.d.ts` | Value types and `$.state` keys |
| `render/` | The Typst pages of a drawing in a terminal, and the Typst packages they use ([licences](mels-better-clawd/THIRD-PARTY-NOTICES.md)) |
| `skills/` | The reference Claude loads when you ask about the mod |
| `tests/` | The checks: `shared/`, `desktop/` and `terminal/` |

People read `README.md` and `docs/reference.md` (what a terminal does), at the root of the repository. `mels-better-clawd/README.md` is the same text as the root one, with links that work from an installed copy.

`shared/` imports nothing from `terminal/` or `desktop/`, never calls `on(` and never compares a surface's name, and `terminal/` and `desktop/` do not import each other. `tests/boundaries.mjs` checks this.

## Check a change

The checks and how to run them are in [tests/README.md](mels-better-clawd/tests/README.md). Also run:

```
claude plugin validate mels-better-clawd
```

## Releases

There is no version number: every commit on the main branch reaches users as an update, so push only what has passed the checks.

Never create a repository under the old name `mels-better-claude` again: it would break the redirect that old installs rely on.
