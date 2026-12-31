// Typst on this computer: finding it, a private folder for the pictures, and one run at a time or two. A drawing is text
// Claude wrote, so it goes in by standard input as a string, to a run that can read no file, load no package but ours and
// reach no network.
import type { EngineInterface } from 'claude-code'

import { NAME } from '../name'
import { isWindows } from '../shared/machine'
import { bytesOf, cellsOf, firstError, pngSize, typstString, withoutPage } from './drawing-text'
import type { Room, Size } from './drawing-text'

const TIMEOUT_MS = 20_000
const MOST_AT_ONCE = 2
// what one drawing may put on the screen (Image): 2 MiB, less a little
export const MOST_BYTES = 2 * 1024 * 1024 - 1024
const FILE_BYTES = 20 * 1024 * 1024
const DAY = 86_400_000
const KEPT_DAYS = 30
const KEPT_FILES = 500
// a proxy nobody answers at: Typst looks on the web for a package it does not have, and this ends that at once
const NOWHERE = 'http://127.0.0.1:9'

export type Picture = { png: string; columns: number; rows: number }
// isPassing: it may be otherwise a minute later
export type Failure = { error: string; isPassing?: true }
export type Look = { isDark: boolean; bg: string; fg: string }
export type ImageFile = { path: string } | { base64: string; type: string }

const env = (read: () => Promise<string | undefined>) => Promise.resolve().then(read).catch(() => undefined)
export async function homeOf($: EngineInterface): Promise<string> {
  return (await env(() => $.env.get('HOME'))) || (await env(() => $.env.get('USERPROFILE'))) || ''
}

// ---- Finding it. By its full path: on Windows a bare name could be a program in the folder Claude works in

let found: { path: string | null; at: number } | null = null
export const resetTypst = () => void ((found = null), (folder = null))

export async function findTypst($: EngineInterface): Promise<string | null> {
  const now = await $.clock.now()
  // one that is missing may be installed meanwhile
  if (found && (found.path || now - found.at < 60_000)) return found.path
  const isWin = isWindows($)
  const home = await homeOf($)
  const path = (await env(() => $.env.get('PATH'))) ?? ''
  const more = isWin ? [`${home}\\.cargo\\bin`] : ['/usr/local/bin', '/usr/bin', '/opt/homebrew/bin', '/snap/bin', `${home}/.cargo/bin`, `${home}/.local/bin`, `${home}/.local/share/mise/shims`]
  for (const dir of [...path.split(isWin ? ';' : ':'), ...more]) {
    if (!(isWin ? /^"?[a-z]:[\\/]/i : /^\//).test(dir)) continue
    const file = `${dir.replace(/"/g, '').replace(/[\\/]+$/, '')}/typst${isWin ? '.exe' : ''}`
    if (await $.fs.exists(file).catch(() => false)) return (found = { path: file, at: now }).path
  }
  return (found = { path: null, at: now }).path
}

let count = 0
const nameOnce = () => `${(++count).toString(36)}${Math.random().toString(36).slice(2, 10)}`

// ---- The folder: only this person can look into it

const PRIVATE_SH = 'umask 077; for d; do mkdir -p -- "$d" && [ ! -L "$d" ] && [ -O "$d" ] && chmod 700 "$d" || exit 1; done'

let folder: Promise<string | null> | null = null
// null where there can be none; asked again then
export function folderOf($: EngineInterface): Promise<string | null> {
  return (folder ??= makeFolder($).catch(() => null).then(dir => (dir || (folder = null), dir)))
}

async function makeFolder($: EngineInterface): Promise<string | null> {
  if (isWindows($)) {
    // the person's own part of the disk already
    const base = await env(() => $.env.get('LOCALAPPDATA'))
    if (!base || !/^[a-z]:[\\/]/i.test(base)) return null
    const dir = `${base}/${NAME}`
    // a folder comes with the first file in it, and that file goes; another session may do the same at this moment
    if (!(await $.fs.exists(`${dir}/empty`))) {
      const first = `${dir}/empty/${nameOnce()}`
      await $.fs.write(first, '')
      await $.fs.remove(first)
    }
    if ((await $.fs.stat(dir)).isLink || (await $.fs.stat(`${dir}/empty`)).isLink) return null
    void sweep($, dir).catch(() => {})
    return dir
  }
  const xdg = await env(() => $.env.get('XDG_CACHE_HOME'))
  const home = await homeOf($)
  const base = xdg?.startsWith('/') ? xdg : home.startsWith('/') ? `${home}/.cache` : ''
  if (!base) return null
  const dir = `${base}/${NAME}`
  const made = await $.process.run(['/bin/sh', '-c', PRIVATE_SH, 'sh', dir, `${dir}/empty`], { timeoutMs: 5000 })
  if (made.exitCode !== 0) return null
  void sweep($, dir).catch(() => {})
  return dir
}

// pictures nobody made again in a month go, and the oldest past a number; so does what a run cut short left
async function sweep($: EngineInterface, dir: string) {
  const now = await $.clock.now()
  const all = await $.fs.list(dir)
  const files = all.filter(f => f.kind === 'file' && f.name.endsWith('.png')).sort((a, b) => b.mtimeMs - a.mtimeMs)
  const old = files.filter((f, i) => now - f.mtimeMs > (/^[0-9a-f]{32}\.png$/.test(f.name) ? KEPT_DAYS : 1) * DAY || i >= KEPT_FILES)
  for (const f of old) await $.fs.remove(`${dir}/${f.name}`).catch(() => {})
  for (const f of all.filter(f => f.kind === 'dir' && f.name.startsWith('root-'))) {
    if (now - (await $.fs.stat(`${dir}/${f.name}`)).mtimeMs > DAY) await dropRoot($, `${dir}/${f.name}`)
  }
}

async function dropRoot($: EngineInterface, root: string) {
  for (const f of await $.fs.list(root).catch(() => [])) await $.fs.remove(`${root}/${f.name}`).catch(() => {})
  await $.fs.remove(root).catch(() => {})
}

// ---- A run

let running = 0
const waiting: (() => void)[] = []
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MOST_AT_ONCE) await new Promise<void>(go => waiting.push(go))
  else running++
  try {
    return await work()
  } finally {
    // the newest goes first: it is the one on screen. Its place is handed on, so the count stays
    const next = waiting.pop()
    if (next) next()
    else running--
  }
}

export function typstCall(o: { typst: string; root: string; packages: string; none: string; ppi: number; out: string; isLinux: boolean }) {
  const argv = [
    o.typst, 'compile', '--root', o.root, '--package-path', o.packages, '--package-cache-path', o.none,
    '--diagnostic-format', 'short', '--format', 'png', '--ppi', o.ppi.toFixed(3), '-', o.out,
  ]
  // 4 GiB, where the shell can say so; the text of the command is the same for every drawing
  return o.isLinux ? ['/bin/sh', '-c', 'ulimit -d 4194304 2>/dev/null; exec "$@"', 'sh', ...argv] : argv
}

export const OFFLINE = { HTTPS_PROXY: NOWHERE, HTTP_PROXY: NOWHERE, ALL_PROXY: NOWHERE, https_proxy: NOWHERE, http_proxy: NOWHERE, all_proxy: NOWHERE, NO_PROXY: '', no_proxy: '' }

// `most`: the largest PNG that may come out. `typst` is null where there is none; a PNG file shows without it
export type Job = { typst: string | null; dir: string; key: string; cell: Size & { scale: number }; room: Room; most: number }

// the picture of one page of Typst, kept as `key`. One that comes out too large is made again at half as many pixels, and
// is not kept: a file does not say how many pixels a cell has
async function run($: EngineInterface, o: Job & { root: string; page: string; ppi: number }): Promise<Picture | Failure> {
  if (!o.typst) return { error: 'Typst is not installed', isPassing: true }
  const isLinux = !isWindows($) && (await $.fs.exists('/proc/self').catch(() => false))
  for (const part of [1, 0.5, 0.25]) {
    const out = `${o.dir}/${o.key}-${nameOnce()}.png`
    const argv = typstCall({ typst: o.typst, root: o.root, packages: `${$.plugin.root}/render/packages`, none: `${o.dir}/empty/none`, ppi: o.ppi * part, out, isLinux })
    const began = await $.clock.now()
    const ran = await $.process.run(argv, { stdin: o.page, timeoutMs: TIMEOUT_MS, env: OFFLINE }).catch(() => null)
    // one that ran out of time would again: it is not tried anew, where a start that failed is
    if (!ran && (await $.clock.now()) - began >= TIMEOUT_MS) return { error: `it took longer than ${TIMEOUT_MS / 1000} seconds` }
    if (!ran) return { error: 'Typst did not start', isPassing: true }
    if (ran.exitCode !== 0) return { error: firstError(ran.stderr) }
    const picture = (await $.fs.stat(out)).size > o.most ? null : await readPicture($, o, out, part)
    if (picture && part === 1) await $.fs.rename(out, keptAt(o)).catch(() => {})
    else await $.fs.remove(out).catch(() => {})
    if (picture) return picture
  }
  return { error: 'the picture is too large' }
}

const keptAt = (o: Job) => `${o.dir}/${o.key}.png`

async function readPicture($: EngineInterface, o: Job, file: string, part = 1): Promise<Picture | null> {
  const got = await $.fs.read(file, { as: 'bytes' }).catch(() => null)
  const size = got && pngSize(got.base64)
  if (!got || !size || bytesOf(got.base64) > o.most) return null
  const scale = o.cell.scale * part
  return { png: got.base64, ...cellsOf({ width: size.width / scale, height: size.height / scale }, o.cell, o.room) }
}

const rgb = (hex: string) => `rgb(${typstString(hex)})`
// one cell is 6.6pt wide on the page (render/draw.typ)
const PT = 6.6

export async function makeDrawing($: EngineInterface, job: Job, template: string, source: string, look: Look): Promise<Picture | Failure> {
  const { cell, room } = job
  const high = (PT * cell.height) / cell.width
  const kept = await readPicture($, job, keptAt(job))
  if (kept) return kept
  const head = `#let (room-w, room-h, cell-h, is-dark, bg, fg) = (${room.columns * PT}pt, ${(room.rows * high).toFixed(3)}pt, ${high.toFixed(3)}pt, ${look.isDark}, ${rgb(look.bg)}, ${rgb(look.fg)})\n`
  const page = `${head}${template}\n#show-drawing(${typstString(withoutPage(source))})\n`
  return inTurn(() => run($, { ...job, root: `${job.dir}/empty`, page, ppi: (72 * cell.width * cell.scale) / PT }))
}

// A PNG small enough goes as it is; all else Typst makes one of, from a copy in a folder of its own: an SVG that names
// other files finds none
export async function makeImage($: EngineInterface, job: Job, file: ImageFile): Promise<Picture | Failure> {
  const { cell, room } = job
  const kept = await readPicture($, job, keptAt(job))
  if (kept) return kept
  const type = 'path' in file ? (/\.(\w+)$/.exec(file.path)?.[1] ?? '').toLowerCase() : file.type
  if (type === 'png') {
    const small = 'path' in file ? (await $.fs.stat(file.path)).size <= job.most : bytesOf(file.base64) <= job.most
    const png = !small ? '' : 'path' in file ? (await $.fs.read(file.path, { as: 'bytes' })).base64 : file.base64
    const size = png ? pngSize(png) : null
    if (size && Math.max(size.width, size.height) <= 4096) return { png, ...cellsOf(size, cell, room) }
  }
  if (!job.typst) return { error: 'Typst is not installed', isPassing: true }
  if ('path' in file && (await $.fs.stat(file.path)).size > FILE_BYTES) return { error: 'the image is larger than 20 MB' }
  return inTurn(async () => {
    const root = `${job.dir}/root-${nameOnce()}`
    const name = `image.${type}`
    try {
      if ('path' in file) await $.fs.copy(file.path, `${root}/${name}`)
      else await $.fs.write(`${root}/${name}`, { base64: file.base64 })
      // an SVG is measured at 72 to the inch and written for 96; its text comes out as large as the terminal's
      const grow = type === 'svg' ? (4 / 3) * (cell.height / 20) : 1
      const page = `#let (file, max-w, max-h, grow) = (${typstString(`/${name}`)}, ${room.columns * cell.width}pt, ${room.rows * cell.height}pt, ${grow.toFixed(3)})\n${await $.fs.read(`${$.plugin.root}/render/image.typ`)}`
      return await run($, { ...job, root, page, ppi: 72 * cell.scale })
    } finally {
      await dropRoot($, root)
    }
  })
}
