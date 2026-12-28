// types/shared.d.ts and types/index.d.ts agree. `claude plugin validate` takes no import in the contract (index.d.ts),
// so it holds the text of shared.d.ts, the file scripts/sync-shared.mjs copies into the CLI mod, a second time:
// everything under that file's head comment must stand in index.d.ts as one block
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = name => readFileSync(new URL(`../types/${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
// the head comment ends at the first empty line
const shared = read('shared.d.ts')
const body = shared.slice(shared.indexOf('\n\n') + 2)
assert.ok(body.includes('export type Plan = {'), 'shared.d.ts has no types under its head comment')
assert.ok(read('index.d.ts').includes(body), 'types/index.d.ts does not hold types/shared.d.ts as it is: change both alike')
assert.ok(!/mels-better|declare module|^import /m.test(shared), 'shared.d.ts names a mod or imports: it goes into both mods as it is')
console.log('all passed')
