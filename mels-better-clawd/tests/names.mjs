// the mod's name in the places that must agree, and the marketplace's renames: an install under an older name is
// followed to today's, one step at a time
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const NAME = 'mels-better-clawd'
const market = JSON.parse(read('../../.claude-plugin/marketplace.json'))

assert.equal(/^export const NAME = '([^']+)'$/m.exec(read('../hooks/name.ts'))?.[1], NAME)
assert.equal(JSON.parse(read('../.claude-plugin/plugin.json')).name, NAME)
assert.equal(market.name, 'mel-mods')
const entry = market.plugins.find(p => p.name === NAME)
assert.equal(entry?.source, `./${NAME}`)
assert.ok(existsSync(new URL(`../../${NAME}/skills/${NAME}/SKILL.md`, import.meta.url)))
assert.deepEqual(market.renames, { 'mel-progress': 'mels-better-claude', 'mels-better-claude': NAME, 'mels-better-clawd-cli': NAME })
console.log('all passed')
