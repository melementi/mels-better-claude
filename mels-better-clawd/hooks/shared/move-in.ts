// The engine keeps a plugin's store in a file under its name, so a mod under a new name starts empty. Once, it takes over
// what the store of an earlier name held (choices, notes, the times learnt, saved bars) and, where Claude Code does not
// move them itself, the options of /config. The old file and the old settings entry are only read.
import type { EngineInterface } from 'claude-code'

import { NAME } from '../name'

// what has been moved over, so each move happens once: a choice made later is not taken back
const MOVED = 'moved'
type Moved = { store?: true; options?: string[] }

const OPTIONS = ['twinkle', 'doneBarSeconds', 'minAnswerChars', 'suggestSkills'] as const
const KINDS: Record<(typeof OPTIONS)[number], 'boolean' | 'number'> = { twinkle: 'boolean', doneBarSeconds: 'number', minAnswerChars: 'number', suggestSkills: 'boolean' }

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
  if (!storePlace($.plugin.root) || (await movedSoFar($)).store) return false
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
  await $.store.set(MOVED, { ...(await movedSoFar($)), store: true })
  return isTaken
}

type Options = Record<string, unknown>

// the options of one mod's entry in the settings, this marketplace's before another's
function optionsOf($: EngineInterface, configs: unknown, mod: string): Options | undefined {
  const all = (typeof configs === 'object' && configs !== null ? configs : {}) as Record<string, { options?: Options } | undefined>
  const market = storePlace($.plugin.root)?.market
  return (all[`${mod}@${market}`] ?? all[Object.keys(all).find(k => k.startsWith(`${mod}@`)) ?? ''])?.options
}

// the options kept in Claude Code's settings, from the entry of the first of these names that has one. Each is set as
// /config sets it, which reloads the mod, so each is marked when done and the next run goes on with the rest
export async function moveOptions($: EngineInterface, from: readonly string[]): Promise<void> {
  const configs = await $.settings.read({ key: 'pluginConfigs' })
  const old = from.map(mod => optionsOf($, configs, mod)).find(o => o !== undefined)
  // nothing to bring, now or later: an option set on the other app's mod months on stays there
  if (!old) return void (await $.store.set(MOVED, { ...(await movedSoFar($)), options: [...OPTIONS] }))
  const mine = optionsOf($, configs, NAME) ?? {}
  for (const field of OPTIONS) {
    const moved = await movedSoFar($)
    if (moved.options?.includes(field)) continue
    const value = old[field]
    // one set here already, by the person or by a run the reload cut off, stays
    if (mine[field] === undefined && typeof value === KINDS[field]) {
      const set = await $.config.set({ key: `${NAME}.${field}`, value: value as boolean | number })
      // refused: not marked, so the next start tries again
      if (set.deny !== undefined) continue
    }
    await $.store.set(MOVED, { ...moved, options: [...(moved.options ?? []), field] })
  }
}
