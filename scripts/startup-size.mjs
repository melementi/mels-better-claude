// what Claude Code loads of a mod at the start: hooks/register.tsx and every file its imports reach
//   node scripts/startup-size.mjs <plugin dir>
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const [dir] = process.argv.slice(2)
if (!dir) {
  console.log('usage: node startup-size.mjs <plugin dir>')
  process.exit(2)
}

const files = new Map()
// a type import loads nothing; a bare name is the engine's library
const IMPORT = /^(?:import|export)\b(?!\s+type\b)(?:[^;'"]*?\bfrom)?\s*['"](\.\.?\/[^'"]+)['"]/gm
function visit(file) {
  if (files.has(file)) return
  const text = readFileSync(file, 'utf8')
  files.set(file, text.length)
  for (const [, name] of text.matchAll(IMPORT)) {
    const next = ['', '.ts', '.tsx'].map(x => path.resolve(path.dirname(file), name + x)).find(f => existsSync(f) && statSync(f).isFile())
    if (!next) throw new Error(`no file for ${name}, imported by ${file}`)
    visit(next)
  }
}
visit(path.resolve(dir, 'hooks/register.tsx'))
const characters = [...files.values()].reduce((a, b) => a + b, 0)
console.log(`${files.size} files, ${characters.toLocaleString('en-US')} characters`)
