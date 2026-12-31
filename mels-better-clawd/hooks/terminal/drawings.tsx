import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import { live } from '../shared/live'
import { isWindows } from '../shared/machine'
import { noteScreen, thumbnailsHere, unfitHere, unfitToDraw } from './can-show'
import { bytesOf, cellOf, hashOf, imagesIn, isImage, isSvg, localPath, oneLine, roomOf } from './drawing-text'
import type { Room } from './drawing-text'
import { readPictures } from './pictures'
import { firstTintRead, tintIsLight } from './tint'
import { findTypst, folderOf, homeOf, makeDrawing, makeImage, MOST_BYTES } from './typst'
import type { Failure, ImageFile, Job, Look, Picture } from './typst'

// Pictures in the conversation: a ```typst fence of a reply as the drawing it describes, and image files under the row
// that names, reads or sends them. The text of a reply stays the engine's own. Where a picture cannot be, what the engine
// draws stands.

// goes up when a picture is ready that a row stands without: the rows that read it are drawn again
const drawn = atom({ plugin: 'mels-better-clawd', key: 'drawn' } as const, 0)

// how long a reply waits for a picture before it goes on with a line in its place. Outside fullscreen a row that has
// scrolled away is never drawn again, so there it is worth more
const WAIT_MS = 1500
const WAIT_MAIN_MS = 5000
const KEPT = 64
const KEPT_BYTES = 48 * 1024 * 1024
const RETRY_MS = 60_000
const MOST_IMAGES = 4
// an image Claude only looked at is shown small, beside the others of the same line
const SMALL: Room = { columns: 40, rows: 10 }

type Site = 'CodeBlock' | 'AssistantMessage' | 'ToolResult' | 'ToolGroup' | 'AbovePrompt'
type At = RenderInput<Site>
// what draws beneath: the engine, or another hook of this mod that stands under this one
type Beneath<S extends Site> = (e: RenderInput<S>) => Promise<RenderElement>
type Result = Picture | Failure

// ---- What the pictures are made with

let unfit: { isMain: boolean; why: Promise<unknown> } | null = null
let thumbnails: Promise<boolean> | null = null
let aside = { at: -Infinity, is: false }
export function resetDrawings() {
  unfit = null
  thumbnails = null
  aside = { at: -Infinity, is: false }
  results.clear()
}

// The add-on draws whole replies, pictures in them too: while it is on, nothing is drawn here. It can be switched in the
// session, so it is asked again every few seconds
export async function standsAside($: EngineInterface): Promise<boolean> {
  // it does not draw on Windows
  if (isWindows($)) return false
  const now = await $.clock.now()
  if (now - aside.at < 3000) return aside.is
  const p = await readPictures($).catch(() => null)
  aside = { at: now, is: p !== null && ('other' in p || p.isOn) }
  return aside.is
}

// whether Claude may be told of drawings: this terminal shows pictures, Typst is here and nothing else draws them
export async function canDraw($: EngineInterface): Promise<boolean> {
  return !(await standsAside($)) && (await unfitToDraw($).catch(() => true)) === null
}

const hex = (c: number[]) => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
async function lookOf($: EngineInterface): Promise<Look> {
  await firstTintRead($, await $.clock.now()).catch(() => {})
  const isDark = !tintIsLight()
  const { omarchy } = live
  if (omarchy) return { isDark, bg: hex(omarchy.background), fg: hex(omarchy.foreground) }
  return isDark ? { isDark, bg: '#1f1f1f', fg: '#f0f0f0' } : { isDark, bg: '#f7f7f5', fg: '#1a1a1a' }
}

type Kit = Omit<Job, 'key' | 'most'>
async function kitFor($: EngineInterface, e: At): Promise<Kit | null> {
  // read before anything stands aside, so that a switch draws the row again
  await read($, drawn)
  // the terminal of a session does not change, its screen can (/tui)
  const isMain = noteScreen(e.viewport)
  if (unfit?.isMain !== isMain) unfit = { isMain, why: unfitHere($) }
  if ((await unfit.why) !== null || (await standsAside($))) return null
  const [typst, dir, said] = await Promise.all([findTypst($), folderOf($), $.state.get({ plugin: 'engine', key: 'cellPixels' } as const)])
  return dir === null ? null : { typst, dir, cell: cellOf(said.value), room: roomOf(e.viewport) }
}

// ---- Made once, and remembered

const results = new Map<string, Result & { until?: number }>()
const jobs = new Map<string, Promise<Result>>()
// asked for by a row that no longer waits
const late = new Set<string>()
let isDue = false

export function redrawDrawings($: EngineInterface): Promise<void> {
  return update($, drawn, n => n + 1).then(() => {}, () => {})
}

const weight = (r: Result) => ('png' in r ? r.png.length : 0)
function keep(key: string, result: Result & { until?: number }) {
  results.delete(key)
  results.set(key, result)
  let bytes = [...results.values()].reduce((n, r) => n + weight(r), 0)
  for (const [old, r] of results) {
    if (old === key || (results.size <= KEPT && bytes <= KEPT_BYTES)) break
    results.delete(old)
    bytes -= weight(r)
  }
}

function start($: EngineInterface, key: string, make: () => Promise<Result>): Promise<Result> {
  const job = new Promise<Result>(done => {
    // from a timer: what a drawing hook began ends with that hook
    $.clock.after(1, () => {
      void make()
        .catch((err: unknown): Failure => ({ error: oneLine(err instanceof Error ? err.message : String(err)) }))
        .then(async result => {
          keep(key, 'error' in result && result.isPassing ? { ...result, until: (await $.clock.now()) + RETRY_MS } : result)
          jobs.delete(key)
          done(result)
          // several that end together are one redraw
          if (!late.delete(key) || isDue) return
          isDue = true
          $.clock.after(50, () => {
            isDue = false
            void redrawDrawings($)
          })
        })
    })
  })
  jobs.set(key, job)
  return job
}

// the picture, or null while it is still being made
async function resultOf($: EngineInterface, e: At, key: string, make: () => Promise<Result>, wait = e.viewport?.isFullscreen === false ? WAIT_MAIN_MS : WAIT_MS): Promise<Result | null> {
  await read($, drawn)
  const held = results.get(key)
  if (held && (held.until === undefined || (await $.clock.now()) < held.until)) {
    keep(key, held)
    return held
  }
  const job = jobs.get(key) ?? start($, key, make)
  const result = wait > 0 ? await Promise.race([job, $.clock.sleep(wait).then(() => null, () => null)]) : null
  if (!result) late.add(key)
  return result
}

const boxKey = (kit: Kit, room: Room) => `${kit.cell.width}x${kit.cell.height}x${kit.cell.scale} ${room.columns}x${room.rows}`

// ---- The images of the draft (pasted.tsx)

// what makes pictures here; null where the terminal shows none, 'aside' while the add-on draws them
export async function picturesHere($: EngineInterface, e: RenderInput<'AbovePrompt'>): Promise<Kit | 'aside' | null> {
  if (await standsAside($)) return 'aside'
  return kitFor($, e).catch(() => null)
}

// The band is drawn often and holds more than this: with Typst a small copy is made of a large image
const PREVIEW_BYTES = 400 * 1024

// null while it is made. Known by the image and its room alone, so another pasted beside it makes nothing anew
export async function imagePicture($: EngineInterface, e: RenderInput<'AbovePrompt'>, kit: Kit, file: ImageFile, room: Room): Promise<Result | null> {
  const stamp = await stampOf($, file)
  if (stamp === null) return { error: 'it is gone' }
  const most = kit.typst ? PREVIEW_BYTES : MOST_BYTES
  const key = hashOf(['image 1', stamp, boxKey(kit, room), most].join('\n'))
  return resultOf($, e, key, () => makeImage($, { ...kit, room, key, most }, file), 0)
}

// ---- A fence of a reply

type Fence = RenderInput<'CodeBlock'>

// Every other language goes to `next`, and so does a drawing that cannot be shown. A drawer that needs no picture (Mermaid
// in characters) goes there: hand over, as `next`, a function of `e` that calls it with the engine's
export async function drawCodeBlock($: EngineInterface, e: Fence, next: Beneath<'CodeBlock'>): Promise<RenderElement> {
  const { language, source, isClosed } = e.props
  if (language === 'typst') return drawTypst($, e, next)
  if (language !== 'markdown' && language !== 'md') return next(e)
  if (!isClosed || source.trim() === '' || (await standsAside($))) return next(e)
  const { Box, Markdown } = $.ui.resolve(e)
  return (
    <Box borderStyle="round" borderDimColor paddingX={1} flexDirection="column">
      <Markdown text={source.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')} />
    </Box>
  )
}

async function drawTypst($: EngineInterface, e: Fence, next: Beneath<'CodeBlock'>): Promise<RenderElement> {
  const kit = await kitFor($, e).catch(() => null)
  if (!kit?.typst) return next(e)
  const { Box, Image, Text } = $.ui.resolve(e)
  if (!e.props.isClosed) return <Box />
  const { source } = e.props
  const look = await lookOf($)
  // in the key too, so an update of the mod makes the pictures anew
  const page = await $.fs.read(`${$.plugin.root}/render/draw.typ`)
  const key = hashOf([page, source, boxKey(kit, kit.room), JSON.stringify(look)].join('\n'))
  const result = await resultOf($, e, key, () => makeDrawing($, { ...kit, key, most: MOST_BYTES }, page, source, look))
  if (!result) return <Text dimColor>Drawing…</Text>
  if ('png' in result) return <Image source={{ png: result.png }} columns={result.columns} rows={result.rows} alt="drawing" />
  return (
    <Box flexDirection="column">
      {await next(e)}
      <Text dimColor wrap="truncate-end">{`Not drawn: ${result.error}`}</Text>
    </Box>
  )
}

// ---- Image files under a row

type Named = { file: ImageFile; alt: string }

// what a drawing file is known by: another file under the same name is another picture
async function stampOf($: EngineInterface, file: ImageFile): Promise<string | null> {
  if ('base64' in file) {
    // megabytes: its ends and its middle tell it from another of the same length
    const { base64: b, type } = file
    return `${type} ${b.length} ${b.slice(0, 2000)}${b.slice(b.length >> 1, (b.length >> 1) + 2000)}${b.slice(-2000)}`
  }
  const at = await $.fs.stat(file.path).catch(() => null)
  return at?.kind === 'file' && at.size > 0 ? `${file.path} ${at.size} ${at.mtimeMs}` : null
}

const isBlank = (row: RenderElement) => row.type === 'Box' && !((row as { children?: readonly unknown[] }).children ?? []).length

// the row as drawn beneath, with the pictures under it; the row alone where it is folded away or no file is there
async function withImages($: EngineInterface, e: At, row: RenderElement, isSmall: boolean, find: () => Promise<Named[]>): Promise<RenderElement> {
  if (isBlank(row)) return row
  try {
    const named = await find()
    const kit = named.length ? await kitFor($, e) : null
    if (!kit) return row
    const known = (await Promise.all(named.slice(0, MOST_IMAGES).map(async n => ({ ...n, stamp: await stampOf($, n.file) })))).filter(n => n.stamp !== null)
    if (known.length === 0) return row
    const { Box, Image, Text } = $.ui.resolve(e)
    // together they may be as many bytes as one, and each is less tall
    const room = isSmall
      ? { columns: Math.min(SMALL.columns, kit.room.columns), rows: Math.min(SMALL.rows, kit.room.rows) }
      : { ...kit.room, rows: Math.max(6, Math.floor(kit.room.rows / Math.min(2, known.length))) }
    const most = Math.floor(MOST_BYTES / known.length)
    const shown = await Promise.all(
      known.map(async ({ file, alt, stamp }) => {
        const key = hashOf(['image 1', stamp, boxKey(kit, room), most].join('\n'))
        return { alt, result: await resultOf($, e, key, () => makeImage($, { ...kit, room, key, most }, file)) }
      }),
    )
    return (
      <Box flexDirection="column">
        {row}
        <Box flexDirection={isSmall ? 'row' : 'column'} flexWrap={isSmall ? 'wrap' : 'nowrap'} paddingLeft={2} columnGap={2} rowGap={1}>
          {shown.map(({ alt, result }, i) =>
            !result ? <Text key={`image-${i}`} dimColor>Drawing…</Text>
            : 'png' in result ? <Image key={`image-${i}`} source={{ png: result.png }} columns={result.columns} rows={result.rows} alt={alt || 'image'} />
            : <Text key={`image-${i}`} dimColor wrap="truncate-end">{`Image not shown: ${result.error}`}</Text>,
          )}
        </Box>
      </Box>
    )
  } catch (err) {
    $.ui.log(`pictures: ${String(err)}`)
    return row
  }
}

// a reply that names image files of this computer: they stand below its text
export async function drawReplyImages($: EngineInterface, e: RenderInput<'AssistantMessage'>, next: Beneath<'AssistantMessage'>) {
  const row = await next(e)
  if (e.props.isSummary || !e.props.text.includes('](')) return row
  return withImages($, e, row, false, async () => {
    const home = await homeOf($)
    return imagesIn(e.props.text, home).map(({ path, alt }) => ({ file: { path }, alt }))
  })
}

// the image a call opened: the bytes Claude was shown, where Claude Code does not show them itself, or the file for an SVG,
// which it reads as text
function openedBy(output: unknown, isShown: boolean): Named[] {
  const o = output as { type?: unknown; file?: { base64?: unknown; type?: unknown; filePath?: unknown } } | null | undefined
  const { base64, type, filePath } = o?.file ?? {}
  if (o?.type === 'image' && typeof base64 === 'string' && bytesOf(base64) > 0) {
    const kind = /^image\/(png|jpe?g|gif|webp)$/.exec(String(type))?.[1]
    return kind && !isShown ? [{ file: { base64, type: kind }, alt: 'image' }] : []
  }
  return o?.type === 'text' && typeof filePath === 'string' && isSvg(filePath) && localPath(filePath, '') ? [{ file: { path: filePath }, alt: 'image' }] : []
}

function sentBy(output: unknown): Named[] {
  const list = (output as { attachments?: unknown } | null | undefined)?.attachments
  if (!Array.isArray(list)) return []
  return list.flatMap((a: { path?: unknown } | null) => (typeof a?.path === 'string' && isImage(a.path) && localPath(a.path, '') ? [{ file: { path: a.path }, alt: oneLine(a.path.replace(/^.*[\\/]/, '')) }] : []))
}

async function isShownBy($: EngineInterface, e: At): Promise<boolean> {
  return e.viewport?.isFullscreen !== false && (await (thumbnails ??= thumbnailsHere($)))
}

export async function drawResultImages($: EngineInterface, e: RenderInput<'ToolResult'>, next: Beneath<'ToolResult'>) {
  const row = await next(e)
  const { tool, output, isErrored } = e.props
  if (isErrored || (tool !== 'Read' && tool !== 'SendUserFile')) return row
  return withImages($, e, row, tool === 'Read', async () => (tool === 'Read' ? openedBy(output, await isShownBy($, e)) : sentBy(output)))
}

// Claude Code folds reads into one line, whose rows are then not drawn: the images stand under that line, once it is done
export async function drawGroupImages($: EngineInterface, e: RenderInput<'ToolGroup'>, next: Beneath<'ToolGroup'>) {
  const row = await next(e)
  if (e.props.isActive || e.props.isExpanded) return row
  return withImages($, e, row, true, async () => {
    const isShown = await isShownBy($, e)
    return (e.props.calls ?? []).flatMap(c => (c.tool === 'Read' && !c.isErrored && !c.isRunning ? openedBy(c.output, isShown) : []))
  })
}
