// what the split into shared/ and desktop/ may not do, checked on the mod's source. `node boundaries.mjs`
// fails, naming file and line, when a file of shared/ reaches outside shared/ (hooks/name.ts and the types aside),
// compares anything to the name of an app or calls `on(`, and when desktop/ and terminal/ import each other or any of the
// terminal's code (a terminal/ folder, a Raster) is back: that is the CLI mod's.
// A file of shared/ writes the mod's name only as `plugin: 'mels-better-clawd'` (else it imports NAME), sudo.ts
// also in the paths of the file it reads: the copy for the terminal mod replaces that one form, exact to the space.
// Anywhere in hooks/, the declarations of one $.state atom (the same plugin and key) must read the same: each file
// declares the atoms it uses (the engine reads an atom only where its file declares it), so they can drift apart.
// boundaries-check.mjs runs it on a fixture with one break of each kind
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bare } from './source.mjs'

// the breaks still there, each gone with the task it names. This list only gets shorter: an entry that no longer
// matches as often as it says fails the run too
export const ALLOWED = []

// what only looks like a break, kept for good
export const EXCEPTIONS = [
  // the next-steps setting has a value of that name ('terminal': only with a terminal attached): no check of who draws
  { file: 'shared/next-card.tsx', rule: 'app', what: 'terminal', count: 1, name: 'next-steps mode' },
  // which of the two mods runs a session: the one place that asks where a session started, not who draws
  { file: 'shared/runner.ts', rule: 'app', what: 'terminal', count: 2, name: 'the mod that runs the session' },
]

// the name, the one before it, and the terminal mod's
const NAMED = /mels-better-cla(?:ude|wd)(?:-cli)?/g
const isNameLiteral = (file, src, m) => {
  const before = src.slice(Math.max(0, m.index - 20), m.index)
  const after = src.slice(m.index + m[0].length, m.index + m[0].length + 5)
  if (m[0] === 'mels-better-clawd' && /(?<![\w$])plugin: '$/.test(before) && after[0] === "'") return true
  return file === 'shared/sudo.ts' && /^mels-better-cla(?:ude|wd)$/.test(m[0]) && before.endsWith('/.claude/') && after === '.json'
}

const APP = /^\s*(['"`])(terminal|desktop|vscode|mobile)\1/
const APP_BEFORE = /(['"`])(terminal|desktop|vscode|mobile)\1\s*$/

const files = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []))

// the text of the call whose bracket opens at `from`, with its spacing flattened
function callText(code, src, from) {
  let depth = 0
  for (let i = from; i < code.length; i++) {
    if (code[i] === '(') depth++
    else if (code[i] === ')' && --depth === 0) return src.slice(from, i + 1).replace(/\s+/g, ' ')
  }
  return src.slice(from)
}

// the breaks in the files of a hooks folder: { file, line, rule, what }
export function breaks(root) {
  const found = []
  // plugin and key -> the first declaration read
  const atoms = new Map()
  for (const full of files(root)) {
    const file = path.relative(root, full).split(path.sep).join('/')
    const folder = file.split('/')[0]
    const src = readFileSync(full, 'utf8')
    // comments and strings blanked, so neither trips a rule; the same places as in src
    const code = bare(src)
    const add = (at, rule, what) => found.push({ file, line: src.slice(0, at).split('\n').length, rule, what })

    for (const m of code.matchAll(/(?<![\w$.])atom\s*\(/g)) {
      const text = callText(code, src, m.index + m[0].length - 1)
      const id = /plugin:\s*(['"])([^'"]*)\1\s*,\s*key:\s*(['"])([^'"]*)\3/.exec(text)
      if (!id) continue
      const name = `${id[2]}/${id[4]}`
      const first = atoms.get(name)
      if (first === undefined) atoms.set(name, text)
      else if (first !== text) add(m.index, 'atom', name)
    }
    if (!['shared', 'desktop', 'terminal'].includes(folder)) continue

    for (const m of code.matchAll(/(?<![\w$.])(?:from|import)(?![\w$])/g)) {
      const spec = /^\s*\(?\s*(['"])(\.[^'"\n]*)\1/.exec(src.slice(m.index + m[0].length))?.[2]
      if (!spec) continue
      const to = path.posix.join(path.posix.dirname(file), spec)
      const into = to.split('/')[0]
      // a path out of hooks/ (the types) is no break
      if (folder === 'shared' ? into !== 'shared' && into !== '..' && to !== 'name' : (into === 'desktop' || into === 'terminal') && into !== folder)
        add(m.index, 'import', spec)
    }
    if (folder !== 'shared') continue
    for (const m of code.matchAll(/[=!]==?|(?<![\w$.])case(?![\w$])|\.includes\(/g)) {
      const after = APP.exec(src.slice(m.index + m[0].length))
      const before = /^[=!]/.test(m[0]) ? APP_BEFORE.exec(src.slice(Math.max(0, m.index - 20), m.index)) : null
      for (const hit of [before, after]) if (hit) add(m.index, 'app', hit[2])
    }
    // a list of app names asked whether it holds one
    for (const m of code.matchAll(/\[[^[\]]*\]\s*\.includes\(/g)) {
      const list = src.slice(m.index, m.index + m[0].length)
      for (const hit of list.matchAll(/(['"`])(terminal|desktop|vscode|mobile)\1/g)) add(m.index, 'app', hit[2])
    }
    for (const m of code.matchAll(/(?<![\w$.])on\s*\(/g)) add(m.index, 'on', 'on(')
    // read in the source as written: a string or a comment holds the name as much as code does
    for (const m of src.matchAll(NAMED)) if (!isNameLiteral(file, src, m)) add(m.index, 'name', m[0])
  }
  return found
}

const SAYS = { import: what => `imports ${what}`, app: what => `compares to '${what}'`, on: () => 'calls on(', atom: what => `declares the atom ${what} unlike an earlier file`, name: what => `writes the name ${what} out: import NAME` }
export const worded = b => `${b.file}:${b.line} ${SAYS[b.rule](b.what)}`

// the lines that fail the run: every break past what the list allows, and every entry that allows more than is there
export function failures(found, allowed) {
  const out = []
  const key = b => `${b.file} ${b.rule} ${b.what}`
  const left = new Map(allowed.map(a => [key(a), a.count]))
  for (const b of found) {
    const n = left.get(key(b)) ?? 0
    if (n > 0) left.set(key(b), n - 1)
    else out.push(worded(b))
  }
  for (const a of allowed) if (left.get(key(a)) > 0) out.push(`allowed but gone, take it off the list: ${key(a)}`)
  return out
}

// the terminal's code is in the other mod: no folder of it here, and nothing draws cells
export function strays(root, gone) {
  const out = []
  if (existsSync(path.join(root, gone))) out.push(`hooks/${gone}/ is there`)
  for (const full of files(root)) if (/(?<![\w$])Raster(?![\w$])/.test(bare(readFileSync(full, 'utf8')))) out.push(`${path.relative(root, full).split(path.sep).join('/')} draws a Raster`)
  return out
}

// what the engine raises in the terminal only: a hook on one here would never run
export function terminalHooks(register) {
  const hit = /on\('(ui\.tip|ui\.offer)'|component: '(TurnDuration|InfoNotice|Welcome|StatusLine)'/g
  return [...register.matchAll(hit)].map(m => `register.tsx hooks ${m[1] ?? m[2]}, which only a terminal raises`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hooks = fileURLToPath(new URL('../hooks', import.meta.url))
  const bad = [...strays(hooks, 'terminal'), ...terminalHooks(readFileSync(path.join(hooks, 'register.tsx'), 'utf8')), ...failures(breaks(hooks), [...ALLOWED, ...EXCEPTIONS])]
  for (const line of bad) console.log(`FAIL ${line}`)
  console.log(bad.length ? `${bad.length} failures` : `all passed (${ALLOWED.length} allowed breaks left; named exceptions: ${EXCEPTIONS.map(x => x.name).join(', ')})`)
  process.exitCode = bad.length ? 1 : 0
}
