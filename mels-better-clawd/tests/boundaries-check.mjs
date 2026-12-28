// boundaries.mjs on a fixture with one break of each kind, among lines that only look like breaks: it must name those
// and nothing else
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { breaks, failures, worded } from './boundaries.mjs'

const FIXTURE = {
  'shared/bad.ts': [
    "import { band } from '../desktop/band'",
    "// import x from '../terminal/x', surface === 'terminal', on('turn.start')",
    "const said = \"from '../register' === 'desktop' on(\"",
    "import { name } from '../name'",
    "import type { Plan } from '../../types'",
    "export const isApp = (surface: string) => surface !== 'desktop'",
    "button.on('press')",
    "on('turn.start', () => {})",
    "const listed = (s: string) => ['desktop', 'mobile'].includes(s)",
    "const known = (s: string) => ['a', 'b'].includes(s)",
    "const a = atom({ plugin: 'p', key: 'same' } as const, 0)",
    "const b = atom({ plugin: 'p', key: 'other' } as const, 0)",
    "const c = atom({ plugin: 'mels-better-clawd', key: 'named' } as const, 0)",
    "const d = atom({ plugin: 'mels-better-claude', key: 'was' } as const, 0)",
    "const pane = 'mels-better-clawd-side'",
    "// the file is ~/.claude/mels-better-clawd.json",
    "const e = atom({ plugin:'mels-better-clawd', key: 'tight' } as const, 0)",
  ],
  'shared/sudo.ts': ["// ~/.claude/mels-better-clawd.json", "const files = ['/.claude/mels-better-clawd.json', '/.claude/mels-better-claude.json']", "const said = 'mels-better-clawd: '"],
  'desktop/named.ts': ["const own = 'mels-better-clawd'"],
  'register.ts': ["const a = atom({ plugin: 'p', key: 'same' } as const,   0)", "const b = atom({ plugin: 'p', key: 'other' } as const, 1)"],
  'desktop/band.ts': ["import { cells } from '../terminal/cells'", "import { live } from '../shared/live'", "const isPhone = surface === 'mobile'"],
  'terminal/cells.ts': ["export * from '../desktop/band'"],
}
const WANTED = [
  'desktop/band.ts:1 imports ../terminal/cells',
  'shared/bad.ts:1 imports ../desktop/band',
  "shared/bad.ts:6 compares to 'desktop'",
  'shared/bad.ts:8 calls on(',
  "shared/bad.ts:9 compares to 'desktop'",
  "shared/bad.ts:9 compares to 'mobile'",
  'shared/bad.ts:12 declares the atom p/other unlike an earlier file',
  'terminal/cells.ts:1 imports ../desktop/band',
  'shared/bad.ts:14 writes the name mels-better-claude out: import NAME',
  'shared/bad.ts:15 writes the name mels-better-clawd out: import NAME',
  'shared/bad.ts:16 writes the name mels-better-clawd out: import NAME',
  'shared/bad.ts:17 writes the name mels-better-clawd out: import NAME',
  'shared/sudo.ts:3 writes the name mels-better-clawd out: import NAME',
]

const root = mkdtempSync(path.join(tmpdir(), 'boundaries-'))
try {
  for (const [file, lines] of Object.entries(FIXTURE)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), lines.join('\n'))
  }
  const found = breaks(root)
  assert.deepEqual(found.map(worded).sort(), [...WANTED].sort())
  // an entry of the list takes its break off, and one with nothing to take fails
  const entry = { file: 'shared/bad.ts', rule: 'on', what: 'on(', count: 1 }
  assert.equal(failures(found, [entry]).length, WANTED.length - 1)
  assert.equal(failures([], [entry]).length, 1)
  console.log('all passed')
} finally {
  rmSync(root, { recursive: true, force: true })
}
