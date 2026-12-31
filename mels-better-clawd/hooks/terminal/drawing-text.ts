// The pure parts of the pictures (drawings.tsx): sizes in cells, the text handed to Typst, the errors that come back and
// the image files a reply names.

export type Size = { width: number; height: number }
export type Room = { columns: number; rows: number }

// a common cell, for a terminal that does not say; its picture is made at twice the size, so it stays sharp in a larger one
const CELL: Size = { width: 10, height: 20 }
export const MAX_COLUMNS = 120

// `scale`: the pixels of the picture for one of the terminal's
export function cellOf(said: Size | null | undefined): Size & { scale: number } {
  const isSaid = !!said && said.width >= 2 && said.height >= 2 && said.width <= 200 && said.height <= 400
  return isSaid ? { ...said, scale: 1 } : { ...CELL, scale: 2 }
}

// The most a picture takes: the reply's width less its margin, in steps of four so that a small resize makes nothing anew,
// and seven tenths of the screen's rows
export function roomOf(viewport: { columns: number; rows: number } | undefined): Room {
  const { columns, rows } = viewport ?? { columns: 100, rows: 40 }
  return {
    columns: Math.max(16, Math.min(MAX_COLUMNS, Math.floor((columns - 3) / 4) * 4)),
    rows: Math.max(6, Math.min(255, Math.floor(rows * 0.7))),
  }
}

// width and height out of a PNG's first 24 bytes, null for anything else
export function pngSize(base64: string): Size | null {
  let head: Uint8Array
  try {
    head = (Uint8Array as unknown as { fromBase64: (s: string) => Uint8Array }).fromBase64(base64.slice(0, 32))
  } catch {
    return null
  }
  if (head.length < 24 || [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].some((v, i) => head[i] !== v)) return null
  const at = (i: number) => new DataView(head.buffer, head.byteOffset).getUint32(i)
  return at(16) && at(20) ? { width: at(16), height: at(20) } : null
}

// The cells a picture fills. The terminal stretches it over whole cells, so of the widths near the right one the one whose
// height comes closest to whole rows is taken; never larger than its pixels, never past the room
export function cellsOf(size: Size, cell: Size, room: Room): Room {
  const fit = Math.min(1, (room.columns * cell.width) / size.width, (room.rows * cell.height) / size.height)
  const widest = Math.max(1, Math.min(room.columns, Math.round((size.width * fit) / cell.width)))
  let best = { columns: widest, rows: 1, off: Infinity }
  for (let columns = widest; columns >= widest * 0.9; columns--) {
    const exact = (columns * cell.width * size.height) / size.width / cell.height
    const rows = Math.max(1, Math.min(room.rows, Math.round(exact)))
    const off = Math.abs(rows - exact) / exact
    if (off < best.off - 0.005) best = { columns, rows, off }
  }
  return { columns: best.columns, rows: best.rows }
}

export const bytesOf = (base64: string) => Math.floor((base64.length * 3) / 4)

// a name for a file, from all that made it (cyrb53, twice): no two pictures of one person share it by chance
export function hashOf(text: string): string {
  const half = (seed: number) => {
    let [a, b] = [0xdeadbeef ^ seed, 0x41c6ce57 ^ seed]
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i)
      a = Math.imul(a ^ c, 2654435761)
      b = Math.imul(b ^ c, 1597334677)
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
    return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0')
  }
  return half(1) + half(2)
}

// a text as a string of Typst's: only the backslash and the quote end or change one
export const typstString = (text: string) => `"${text.replace(/[\\"]/g, '\\$&')}"`

// `#set page(...)` at the start of a line: drawings are written with one out of habit, and only its size would go. Inside
// the page of render/draw.typ it is an error
export const withoutPage = (source: string) => source.replace(/^[ \t]*#set page\((?:[^()]|\([^()]*\))*\)[ \t]*;?[ \t]*$/gm, '')

// one line without control characters or marks that turn the writing direction
export const oneLine = (text: string, most = 160) =>
  text.replace(/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, most)

// the first error of a run, without where it stood (the lines are not the person's) or paths of this computer
export function firstError(stderr: string): string {
  const line = stderr.split('\n').find(l => /\berror: /.test(l)) ?? ''
  if (/failed to download package|package not found/.test(line)) return 'only the packages cetz, cetz-plot and fletcher are there'
  return oneLine(line.replace(/^.*?\berror: /, '').replace(/ ?\(searched at .*\)/, '')) || 'Typst stopped without saying why'
}

const IMAGE = 'png|jpe?g|gif|webp|svg'
export const isImage = (path: string) => new RegExp(`\\.(?:${IMAGE})$`, 'i').test(path)
export const isSvg = (path: string) => /\.svg$/i.test(path)

// A path as a file of this computer: null for the web, another scheme or a network share (looking at one signs in to it),
// also as Windows' `\??\UNC\`.
// `~` is the home folder
export function localPath(written: string, home: string): string | null {
  let path = written.trim()
  if (/^file:\/\//i.test(path)) {
    path = path.replace(/^file:\/\/(?:localhost(?=\/))?/i, '').replace(/^\/(?=[a-z]:[\\/])/i, '')
    try {
      path = decodeURIComponent(path)
    } catch {
      return null
    }
    if (!/^(?:\/|[a-z]:[\\/])/i.test(path)) return null
  }
  if (/^~[\\/]/.test(path)) path = home ? home + path.slice(1) : ''
  if (path === '' || /[\x00-\x1f\x7f]/.test(path) || /^(?:[\\/]{2}|\\|\/\?)/.test(path) || /^[a-z][a-z0-9+.-]+:/i.test(path)) return null
  return path
}

function unescaped(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

// The images with a path of this computer that a reply names, in its order and each once; none out of code
export function imagesIn(text: string, home: string): { path: string; alt: string }[] {
  const prose = text
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n(?:[\s\S]*?^ {0,3}\1[`~]*[ \t]*$|[\s\S]*)/gm, '')
    .replace(/(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, '')
  const found = new Map<string, string>()
  // a bracket belongs to a name only in a pair
  const name = `<([^<>\\n]+\\.(?:${IMAGE}))>|((?:[^()<>\\n]|\\([^()\\n]*\\))*?\\.(?:${IMAGE}))`
  for (const m of prose.matchAll(new RegExp(`!\\[([^\\]\\n]*)\\]\\(\\s*(?:${name})(?:\\s+["'(][^\\n]*?)?\\s*\\)`, 'gi'))) {
    const written = m[2] ?? m[3] ?? ''
    // `my%20file.png` as Markdown means it; a file:// path is read so by localPath itself
    const path = localPath(/^\s*file:/i.test(written) ? written : unescaped(written), home)
    if (path && !found.has(path)) found.set(path, oneLine(m[1] ?? ''))
  }
  return [...found].map(([path, alt]) => ({ path, alt }))
}
