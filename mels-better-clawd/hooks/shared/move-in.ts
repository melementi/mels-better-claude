// The engine keeps a plugin's store in a file under its name, so a mod under a new name starts empty. Once, it takes over
// what the store of an earlier name held (choices, notes, the times learnt, saved bars). The old file is only read. The
// options of /config are Claude Code's to move, by the marketplace's renames.
import type { EngineInterface } from 'claude-code'

import { CLI_NAME } from '../name'
import { joined } from './join-cli'

// what has been moved over, so each move happens once: a choice made later is not taken back
const MOVED = 'moved'
// cli: the terminal mod's store was joined to this one (join-cli.ts)
// next: its file could not be read yet, and Next steps was settled without it
type Moved = { store?: true; cli?: true; next?: true }

// <config folder>/plugins/cache/<marketplace>/<plugin>/<version> -> where the stores are, and the marketplace
export function storePlace(root: string): { folder: string; market: string } | null {
  const m = /^(.*[\\/]plugins)[\\/]cache[\\/]([^\\/]+)[\\/][^\\/]+/.exec(root)
  return m ? { folder: `${m[1]}/store`, market: m[2] ?? '' } : null
}

// the object a file's text holds, else null: the file is damaged
function objectIn(text: string): object | null {
  try {
    const all: unknown = JSON.parse(text)
    return all !== null && typeof all === 'object' && !Array.isArray(all) ? all : null
  } catch {
    return null
  }
}

export function heldIn(text: string): [string, unknown][] {
  return Object.entries(objectIn(text) ?? {}).filter(([, v]) => v !== undefined && v !== null)
}

async function movedSoFar($: EngineInterface): Promise<Moved> {
  const held = (await $.store.get(MOVED)) as Moved | null | undefined
  return typeof held === 'object' && held !== null ? held : {}
}

// where the store file of a mod of this marketplace is, null for a mod without one: one listing of the folder serves
// every name asked
export async function storePaths($: EngineInterface): Promise<(mod: string) => string | null> {
  const place = storePlace($.plugin.root)
  if (!place) return () => null
  // no folder yet on a new computer: no store either
  const all = await $.fs.list(place.folder).catch((err: unknown) => {
    if (/ENOENT/.test(String(err))) return []
    throw err
  })
  const files = all.filter(f => f.kind === 'file').map(f => f.name)
  return mod => {
    const name = files.find(n => n.startsWith(`${mod}_${place.market}-`) && n.endsWith('.json'))
    return name ? `${place.folder}/${name}` : null
  }
}

// the store of the first of these names that has one: its text, or null where none has
async function storeOf($: EngineInterface, from: readonly string[]): Promise<string | null> {
  const path = from.map(await storePaths($)).find(p => p !== null)
  return path ? $.fs.read(path) : null
}

// what a store holds besides choices: saved bars and marks
const isChoice = (key: string) => key !== MOVED && key !== 'noticeOff' && key !== 'closed' && !key.startsWith('plans:')

// true when something was taken over. A key this store already has stays. With the old file damaged nothing is marked,
// so the next start tries again
export async function moveIn($: EngineInterface, from: readonly string[]): Promise<boolean> {
  if (!storePlace($.plugin.root)) return false
  const have = new Set(await $.store.keys())
  // choices without a mark: a version that never got to mark them, or a first move cut off half way
  if ((await movedSoFar($)).store || [...have].some(isChoice)) return joinCli($, from)
  const text = await storeOf($, from)
  if (text !== null && !objectIn(text)) return false
  const isTaken = await takeMissing($, text, have)
  await $.store.set(MOVED, { store: true, cli: true })
  return isTaken
}

async function takeMissing($: EngineInterface, text: string | null, have: ReadonlySet<string>): Promise<boolean> {
  let isTaken = false
  for (const [key, value] of heldIn(text ?? '{}')) {
    if (key === MOVED || have.has(key)) continue
    // only while unset: a choice made meanwhile is already there
    const { isSet } = await $.store.set(key, value as never, { ifVersion: 0 })
    isTaken ||= isSet
  }
  return isTaken
}

// a store with choices from before the terminal's part came back to the mod: the terminal mod's are laid over it, once
async function joinCli($: EngineInterface, from: readonly string[]): Promise<boolean> {
  const moved = await movedSoFar($)
  if (moved.cli) return false
  const isTaken = moved.store ? false : await takeMissing($, await storeOf($, from.filter(mod => mod !== CLI_NAME)), new Set(await $.store.keys()))
  const text = await storeOf($, [CLI_NAME])
  const cli = text === null ? null : objectIn(text)
  // a damaged file is tried again at the next start; where Next steps was on goes by this store alone meanwhile, once
  const isDamaged = text !== null && !cli
  if (isDamaged && moved.next) return isTaken
  const own: Record<string, unknown> = {}
  for (const key of await $.store.keys()) if (!key.startsWith('plans:')) own[key] = await $.store.get(key)
  const next = joined(own, cli as Record<string, unknown> | null)
  for (const [key, value] of next) await $.store.set(key, value as never)
  // a choice about a row that is gone: whether the one that offered the terminal mod was put away
  await $.store.delete('noticeOff')
  await $.store.set(MOVED, { store: true, ...(isDamaged ? { next: true } : { cli: true }) })
  return isTaken || next.length > 0
}
