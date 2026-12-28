// copies the shared code from mels-better-clawd into the CLI mod's repo. A mod is loaded as plain source files, so
// the second mod needs a real copy and not a package.
//   node scripts/sync-shared.mjs <cli repo>           copies
//   node scripts/sync-shared.mjs --check <cli repo>   exit 1 and one line for each file that differs
import { isUtf8 } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const source = path.join(path.dirname(fileURLToPath(import.meta.url)), '../mels-better-clawd')
// the only places this script reads, writes or deletes
const PLACES = ['hooks/shared', 'tests/shared', 'types/shared.d.ts', 'sounds']
const RECORD = 'hooks/shared/COPY.json'

function refuse(why) {
  console.error(why)
  process.exit(2)
}

// nothing is under a file. Linux says so with an error of its own, which throwIfNoEntry does not cover in Node 22.
const statOf = file => {
  try {
    return fs.lstatSync(file)
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
  }
}

// a link could lead a write or a delete outside the folder, so one anywhere on the way stops the run. A Windows
// junction counts as a link to lstat.
function filesUnder(root, name, found = []) {
  const parts = name.split('/')
  for (let i = 1; i <= parts.length; i++) {
    const way = parts.slice(0, i).join('/')
    if (statOf(path.join(root, way))?.isSymbolicLink()) refuse(`${path.join(root, way)} is a link`)
  }
  const info = statOf(path.join(root, name))
  if (info?.isDirectory()) {
    for (const child of fs.readdirSync(path.join(root, name))) filesUnder(root, `${name}/${child}`, found)
  } else if (info && name !== RECORD) found.push(name)
  return found
}
const list = root => PLACES.flatMap(place => filesUnder(root, place)).sort()

// only text may be rewritten: a NUL byte or bad UTF-8 would not survive the round trip through a string
const isText = (name, data) => !name.startsWith('sounds/') && !data.includes(0) && isUtf8(data)
// text is compared with \n line endings, so that a CRLF checkout is not a difference
const content = (root, name) => {
  const data = fs.readFileSync(path.join(root, name))
  return isText(name, data) ? Buffer.from(data.toString('utf8').replaceAll('\r\n', '\n')) : data
}
// the engine takes a mod's name in atom() only as a literal, so the copy has to say its own
const renamed = (name, data) => isText(name, data)
  ? Buffer.from(data.toString('utf8').replaceAll("plugin: 'mels-better-clawd'", "plugin: 'mels-better-clawd-cli'"))
  : data
const sha = data => createHash('sha256').update(data).digest('hex')

// the last commit that touched what is copied, so that other work in the repo does not change the record
function commit() {
  const git = (...args) => execFileSync('git', ['-C', source, ...args, '--', ...PLACES], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    // an ignored file would be copied without being in any commit
    if (git('status', '--porcelain', '--untracked-files=all', '--ignored')) return 'uncommitted'
    return git('log', '-1', '--format=%H') || 'uncommitted'
  } catch {
    return 'uncommitted'
  }
}

const args = process.argv.slice(2)
const check = args[0] === '--check'
if (check) args.shift()
if (args.length !== 1 || args[0].startsWith('-')) refuse('usage: node scripts/sync-shared.mjs [--check] <cli repo>')
const target = path.resolve(args[0])

// without this a wrong checkout would look like "everything was deleted"
if (!statOf(path.join(source, 'hooks/shared'))?.isDirectory()) refuse(`no shared code in ${source}`)
const real = dir => fs.existsSync(dir) ? fs.realpathSync.native(dir) : dir
if (real(target) === real(source)) refuse(`${target} is the source`)
let name
try {
  name = JSON.parse(fs.readFileSync(path.join(target, '.claude-plugin/plugin.json'), 'utf8')).name
} catch {}
if (name !== 'mels-better-clawd-cli') refuse(`${target} is not the mels-better-clawd-cli folder: its .claude-plugin/plugin.json does not say so`)

const wanted = new Map(list(source).map(file => [file, renamed(file, content(source, file))]))
const files = Object.fromEntries([...wanted].map(([file, data]) => [file, sha(data)]))
const present = list(target)
filesUnder(target, RECORD)
let record
try {
  record = JSON.parse(fs.readFileSync(path.join(target, RECORD), 'utf8'))
} catch {}

const extra = present.filter(file => !wanted.has(file))
const missing = [...wanted.keys()].filter(file => !present.includes(file))
const edited = present.filter(file => wanted.has(file) && !content(target, file).equals(wanted.get(file)))

// a folder goes away only by the deletes in it, so an empty one anywhere inside keeps it
const stays = dir => {
  const inside = fs.readdirSync(path.join(target, dir))
  return !inside.length || inside.some(child => statOf(path.join(target, dir, child)).isDirectory() && stays(`${dir}/${child}`))
}
// what would stop a write half way is looked for before anything changes
for (const file of [...wanted.keys(), RECORD]) {
  // inside a copied place a file in the way is extra and gets deleted; above one it is not ours to delete
  for (const way of ['hooks', 'tests', 'types']) {
    if (file.startsWith(`${way}/`) && statOf(path.join(target, way))?.isDirectory() === false) refuse(`${path.join(target, way)} is a file where a folder is needed`)
  }
  if (statOf(path.join(target, file))?.isDirectory() && stays(file)) refuse(`${path.join(target, file)} is a folder where a file is needed`)
}

if (check) {
  const lines = [
    ...edited.map(file => `edited ${file}`),
    ...missing.map(file => `missing ${file}`),
    ...extra.map(file => `extra ${file}`),
  ]
  if (!record) lines.push(`missing ${RECORD}`)
  else if (JSON.stringify(record.files) !== JSON.stringify(files)) lines.push(`edited ${RECORD}`)
  console.log(lines.join('\n') || 'the copy is current')
  process.exit(lines.length ? 1 : 0)
}

// deletes first: a file may stand where a folder is now needed, or differ only in the case of its name
for (const file of extra) {
  fs.rmSync(path.join(target, file))
  console.log(`deleted ${file}`)
  for (let dir = path.posix.dirname(file); PLACES.some(p => dir === p || dir.startsWith(`${p}/`)); dir = path.posix.dirname(dir)) {
    if (fs.readdirSync(path.join(target, dir)).length) break
    fs.rmdirSync(path.join(target, dir))
  }
}
// removed before it is written, so that a hard link is replaced and not written through
const write = (file, data) => {
  const to = path.join(target, file)
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.rmSync(to, { force: true })
  fs.writeFileSync(to, data)
}
for (const file of [...missing, ...edited]) write(file, wanted.get(file))
for (const file of edited) console.log(`overwritten ${file}`)
const next = { source: commit(), files }
if (JSON.stringify(record) !== JSON.stringify(next) || !fs.existsSync(path.join(target, RECORD))) write(RECORD, `${JSON.stringify(next, null, 2)}\n`)
console.log(`${missing.length + edited.length} written, ${extra.length} deleted, source ${next.source}`)
