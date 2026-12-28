// compile.cjs on files in subfolders: a fixture in a temporary folder is compiled, and the result loaded in Node
//   node compile-check.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const here = path.dirname(fileURLToPath(import.meta.url))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compile-check-'))
const write = (name, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
  fs.writeFileSync(path.join(dir, name), text)
}
try {
  write('src/name.ts', `export const name: string = 'mod'\n`)
  write('src/shared/sibling.ts', `export const pick = <T>(x: T): T => x\n`)
  write('src/shared/a.tsx', `import { atom } from 'claude-code'
import { pick } from './sibling'
import { name } from '../name'
const h = (tag: string) => tag
export const a = atom(pick(name), <box />)
`)
  write('src/register.ts', `export { a } from './shared/a'\n`)
  fs.mkdirSync(path.join(dir, 'out'))
  fs.copyFileSync(path.join(here, 'stub.mjs'), path.join(dir, 'out/stub.mjs'))
  execFileSync(process.execPath, [path.join(here, 'compile.cjs'), path.join(dir, 'src/register.ts'), path.join(dir, 'out/register.mjs')])
  const built = await import(pathToFileURL(path.join(dir, 'out/register.mjs')).href)
  assert.deepEqual(built.a, { ref: 'mod', initial: 'box' })
  assert.ok(fs.existsSync(path.join(dir, 'out/shared/sibling.mjs')))
  console.log('all passed')
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}
