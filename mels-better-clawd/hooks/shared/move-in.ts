// The engine keeps a plugin's store in a file under its name, so a mod under a new name starts empty. Once, it takes over
// what the store of an earlier name held (choices, notes, the times learnt, saved bars). The old file is only read. The
// options of /config are Claude Code's to move, by the marketplace's renames.
import type { EngineInterface } from 'claude-code'

import { CLI_NAME } from '../name'
import { joined } from './join-cli'

// what has been moved over, so each move happens once: a choice made later is not taken back
const MOVED = 'moved'
// cli: the terminal mod's store was joined to this one (join-cli.ts)
type Moved = { store?: true; cli?: true }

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
  const files = (await $.fs.list(place.folder)).filter(f => f.kind === 'file').map(f => f.name)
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

// true when something was taken over. A key this store already has stays. With the old file damaged nothing is marked,
// so the next start tries again
export async function moveIn($: EngineInterface, from: readonly string[]): Promise<boolean> {
  if (!storePlace($.plugin.root)) return false
  if ((await movedSoFar($)).store) return joinCli($)
  const text = await storeOf($, from)
  if (text !== null && !objectIn(text)) return false
  const have = new Set(await $.store.keys())
  let isTaken = false
  for (const [key, value] of heldIn(text ?? '{}')) {
    if (key === MOVED || have.has(key)) continue
    // only while unset: a choice made meanwhile is already there
    const { isSet } = await $.store.set(key, value as never, { ifVersion: 0 })
    isTaken ||= isSet
  }
  await $.store.set(MOVED, { store: true, cli: true })
  return isTaken
}

// a store this mod had before the terminal's part came back to it: the terminal mod's choices are laid over it, once
async function joinCli($: EngineInterface): Promise<boolean> {
  if ((await movedSoFar($)).cli) return false
  const text = await storeOf($, [CLI_NAME])
  const cli = text === null ? null : objectIn(text)
  if (text !== null && !cli) return false
  const own: Record<string, unknown> = {}
  for (const key of await $.store.keys()) if (!key.startsWith('plans:')) own[key] = await $.store.get(key)
  const next = joined(own, cli as Record<string, unknown> | null)
  for (const [key, value] of next) await $.store.set(key, value as never)
  // a choice about a row that is gone: whether the one that offered the terminal mod was put away
  await $.store.delete('noticeOff')
  await $.store.set(MOVED, { store: true, cli: true })
  return next.length > 0
}
