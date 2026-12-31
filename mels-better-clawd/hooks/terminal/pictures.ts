// The older picture add-on, mels-intelligent-ui (our fork of Intelligent UI by razorback16, MIT), a plugin of its own that
// turns whole replies into pictures. While it is on, this mod draws no pictures (drawings.tsx), so nothing stands there
// twice. Whether it is on is read from its store file, and it is switched off through its own /iui command.
import type { EngineInterface } from 'claude-code'

import { heldIn, storePlace } from '../shared/move-in'

export const PLUGIN = 'mels-intelligent-ui'
export type Pictures = { isOn: boolean; theme: string; size: number; width: string; height: string; editor: string; grid: boolean; select: boolean }

const word = (v: unknown, or: string) => (typeof v === 'string' || typeof v === 'number' ? String(v) : or)
export function asPictures(held: Record<string, unknown>): Pictures {
  return {
    isOn: held.enabled !== false,
    theme: word(held['theme-name'], 'claude-code'),
    size: typeof held.size === 'number' ? held.size : 100,
    width: word(held.width, 'full'),
    height: word(held.height, 'half'),
    editor: word(held.editor, 'auto'),
    grid: held.grid !== false,
    select: held.select !== false,
  }
}

// what was changed here and may not be in its file yet: /iui waits until the session is idle
let changed: Partial<Pictures> = {}

async function storeText($: EngineInterface): Promise<string> {
  const place = storePlace($.plugin.root)
  if (!place) return ''
  const names = (await $.fs.list(place.folder)).map(f => f.name).filter(n => n.startsWith(`${PLUGIN}_`) && n.endsWith('.json'))
  const name = names.find(n => n.startsWith(`${PLUGIN}_${place.market}-`)) ?? names[0]
  return name ? $.fs.read(`${place.folder}/${name}`) : ''
}

// the add-on as this session has it: `other` where another plugin (the original, say) holds /iui, null where none does
export async function readPictures($: EngineInterface): Promise<Pictures | { other: string } | null> {
  const list = await Promise.resolve().then(() => $.command.list()).catch(() => [])
  const mine = list.find(c => c.name === 'iui')
  if (!mine) return null
  if (mine.plugin !== undefined && mine.plugin.split('@')[0] !== PLUGIN) return { other: mine.plugin }
  const text = await storeText($).catch(() => '')
  return { ...asPictures(Object.fromEntries(heldIn(text))), ...changed }
}

export async function setPictures($: EngineInterface, args: string, change: Partial<Pictures>, redraw: () => Promise<unknown>) {
  changed = { ...changed, ...change }
  await redraw()
  // not waited for: it runs once Claude is idle
  void Promise.resolve()
    .then(() => $.command.run({ command: 'iui', args }))
    .catch((err: unknown) => void $.ui.toast(`Pictures: ${err instanceof Error ? err.message : String(err)}`))
    // from here its file says how it stands, whether the command took it or not; a later press keeps its own
    .then(async () => {
      // with no file to read, what was picked here is all there is to go by
      if ((await storeText($).catch(() => '')) === '') return
      changed = Object.fromEntries(Object.entries(changed).filter(([k, v]) => (change as Record<string, unknown>)[k] !== v))
      await redraw()
    })
    .catch(() => {})
}
