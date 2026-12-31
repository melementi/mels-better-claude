import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import { isWindows } from '../shared/machine'
import { imagePicture, picturesHere } from './drawings'
import { bytesOf, cellsOf, pngSize } from './drawing-text'
import { fitTiles, GAP, labelOf, MADE, roomIn, sizeOf, tagsIn } from './pasted-text'
import type { Pasted } from './pasted-text'
import { MOST_BYTES } from './typst'
import { hasVisuals } from './visuals'

// A small preview of each image pasted into the draft, by the number of its tag, in the frame above the prompt: a picture
// where the terminal shows them, its number and size elsewhere. The images are the files Claude Code writes at the paste.

const pasted = atom({ plugin: 'mels-better-clawd', key: 'pasted' } as const, [] as Pasted[])

// the file may come a moment after its tag, or be half written
const LOOK_AGAIN_MS = [250, 250, 800, 2000]
const AT_ONCE = 64
// an image says its size at its start
const HEAD_BYTES = 256 * 1024

const env = (get: () => Promise<string | undefined>) => Promise.resolve().then(get).catch(() => undefined)

// Claude Code's folder for temporary files: claude-<uid> under /tmp, claude under Windows' own
let place: Promise<string | null> | null = null
async function findPlace($: EngineInterface): Promise<string | null> {
  const set = (await env(() => $.env.get('CLAUDE_CODE_TMPDIR')))?.replace(/[\\/]+$/, '')
  if (isWindows($)) {
    const base = set || (await env(() => $.env.get('TEMP')))
    return base ? `${base}/claude` : null
  }
  const uid = (await $.process.run(['id', '-u'], { timeoutMs: 5000 })).stdout.trim()
  return /^\d+$/.test(uid) ? `${set || '/tmp'}/claude-${uid}` : null
}

// where this session's pastes are: <place>/<project>/<session>/images. The project's folder is named after a path that may
// have moved, so it is looked for. It is made at the first paste
let folder = { id: '', dir: '' }
async function folderFor($: EngineInterface): Promise<string | null> {
  const id = await $.session.id()
  if (folder.id === id) return folder.dir
  const top = await (place ??= findPlace($).catch(() => null))
  if (!top) return null
  const isThere = (dir: string) => $.fs.exists(dir).catch(() => false)
  // /clear begins another session of the same project
  const beside = folder.dir && folder.dir.replace(/[^\\/]+[\\/]images$/, `${id}/images`)
  if (beside && (await isThere(beside))) return (folder = { id, dir: beside }).dir
  // there may be a folder for each of a thousand projects
  const all = (await $.fs.list(top).catch(() => [])).filter(f => f.kind === 'dir').map(f => `${top}/${f.name}/${id}/images`)
  for (let i = 0; i < all.length; i += AT_ONCE) {
    const some = all.slice(i, i + AT_ONCE)
    const found = await Promise.all(some.map(isThere))
    const dir = some[found.indexOf(true)]
    if (dir) return (folder = { id, dir }).dir
  }
  return null
}

// null before the first look
let numbers: number[] | null = null
// a newer draft ends the search of an older one
let turn = 0

// a reload finds the draft as it stands
export async function startPasted($: EngineInterface) {
  numbers = null
  turn++
  place = null
  folder = { id: '', dir: '' }
  const box = await Promise.resolve().then(() => $.prompt.read()).catch(() => null)
  notePasted($, box?.text ?? '')
}

// The draft as it now stands. A key that leaves its tags as they are costs a look at the text and no more
export function notePasted($: EngineInterface, text: string) {
  const now = tagsIn(text)
  if (now.join() === numbers?.join()) return
  numbers = now
  const mine = ++turn
  // from a timer: what an edit's hook began ends with that hook
  $.clock.after(1, () => void look($, mine, now, 0).catch(() => {}))
}

async function look($: EngineInterface, mine: number, now: readonly number[], tries: number): Promise<void> {
  const held = new Map((await read($, pasted)).filter(p => p.size).map(p => [p.n, p]))
  const dir = await folderFor($)
  const files = dir ? await $.fs.list(dir).catch(() => []) : []
  const list = await Promise.all(
    now.map(async (n): Promise<Pasted> => {
      const known = held.get(n)
      const file = files.find(f => f.kind === 'file' && f.size > 0 && f.name.startsWith(`${n}.`))
      if (!dir || !file) return known ?? { n, path: null, size: null, bytes: 0 }
      if (known?.bytes === file.size) return known
      const path = `${dir}/${file.name}`
      const head = await $.fs.read(path, { as: 'bytes', length: HEAD_BYTES }).catch(() => null)
      return { n, path, size: head && sizeOf(head.base64), bytes: file.size }
    }),
  )
  if (mine !== turn) return
  if (JSON.stringify(list) !== JSON.stringify(await read($, pasted))) await update($, pasted, () => list)
  const wait = LOOK_AGAIN_MS[tries]
  // once more in any case: a file whose size is known may not be whole yet
  if (wait !== undefined && list.length > 0 && (tries === 0 || list.some(p => !p.size))) $.clock.after(wait, () => void (mine === turn && look($, mine, now, tries + 1).catch(() => {})))
}

// the Claude Image View mod shows the same images in a row of its own
async function isShownElsewhere($: EngineInterface): Promise<boolean> {
  const held = await Promise.resolve()
    .then(() => $.state.get({ plugin: 'image-view', key: 'images' } as never) as Promise<{ value?: unknown }>)
    .catch(() => null)
  return Array.isArray(held?.value) && held.value.length > 0
}

// `taken`: the rows the bars take of the band. null where nothing is to be shown
export async function drawPasted($: EngineInterface, e: RenderInput<'AbovePrompt'>, taken: number): Promise<RenderElement | null> {
  const list = await read($, pasted)
  if (list.length === 0 || e.props.hasSurvey || !(await hasVisuals($)) || (await isShownElsewhere($))) return null
  const { Box, Image, Text } = $.ui.resolve(e)
  const words = (
    <Text key="pasted" dimColor wrap="truncate-end">
      {list.map(labelOf).join('   ')}
    </Text>
  )
  const here = await picturesHere($, e)
  if (here === 'aside') return null
  // the frame has a line above and below
  const fit = here ? fitTiles(list, here.cell, e.props.bodyColumns, (e.props.maxRows ?? 0) - taken - 2) : null
  if (!here || !fit) return words
  const shown = list.slice(0, fit.columns.length)
  const pictures = await Promise.all(shown.map((p, i) => (p.path ? imagePicture($, e, here, { path: p.path }, MADE) : null)))
  // together they may be as many bytes as one picture: the words stand for what is over
  let bytes = 0
  const isShown = pictures.map(r => {
    const more = r !== null && 'png' in r ? bytesOf(r.png) : Infinity
    if (bytes + more > MOST_BYTES) return false
    bytes += more
    return true
  })
  // not one of them can be shown: a line says as much
  if (pictures.every((r, i) => r !== null && !isShown[i])) return words
  return (
    <Box key="pasted" flexDirection="row" columnGap={GAP}>
      {shown.map((p, i) => {
        const r = pictures[i]
        return (
          <Box key={`pasted-${p.n}`} flexDirection="row" columnGap={1}>
            <Text dimColor>{r && !isShown[i] ? labelOf(p) : `#${p.n}`}</Text>
            {r && 'png' in r && isShown[i] ? <Image source={{ png: r.png }} {...cellsOf(pngSize(r.png) ?? here.cell, here.cell, roomIn(fit, i, p))} alt={`[Image #${p.n}]`} /> : null}
          </Box>
        )
      })}
      {fit.hidden > 0 ? <Text dimColor>{`+${fit.hidden}`}</Text> : null}
    </Box>
  )
}
