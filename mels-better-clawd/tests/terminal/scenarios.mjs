// each audit claim replayed through the real hooks; holds = the behaviour the audit describes happened
import './home.mjs'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { boot } from '../engine.mjs'
import T, { GONE } from '../shared/scenario-cases.mjs'

const file = process.argv[2] ?? './built/register.mjs'

const only = process.argv[3]
const out = []
for (const [id, fn] of Object.entries(T).sort(([a], [b]) => (a < b ? -1 : 1))) {
  if (only && !id.startsWith(only)) continue
  const E = await boot(file)
  try {
    out.push({ id, ...(await fn(E)) })
  } catch (err) {
    out.push({ id, holds: false, observed: 'THREW ' + (err?.stack ?? err) })
  }
}
for (const r of out) console.log(`${r.holds ? 'HOLDS ' : GONE[r.id] ? 'GONE  ' : 'NO    '} ${r.id.padEnd(32)} ${r.holds || !GONE[r.id] ? r.observed : GONE[r.id]}`)
// next to the build that was loaded, resolved as boot resolves it, so a file:/// URL works and any cwd does
fs.writeFileSync(fileURLToPath(new URL(file, new URL('../engine.mjs', import.meta.url))).replace(/\.mjs$/, '') + '.results.json', JSON.stringify(out, null, 2))
