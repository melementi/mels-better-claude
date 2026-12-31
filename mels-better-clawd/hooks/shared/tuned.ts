// The finer choices (tuning.ts) as this session holds them: read at the start, changed by the settings window.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { DEFAULT_TUNING, asTuning, isCurrent } from './tuning'
import type { Duty } from './tuning'
import type { Tuning } from '../../types'

// a key of its own since version 2 (tuning.ts): a session still open on an older version writes the first one, and would
// turn Auto into something else
const TUNING = 'tuning2'
const BEFORE_AUTO = 'tuning'
// set by the desktop's last version once it had moved the side chat to low effort
const LOWERED = 'sideChatLow'
const tuning = atom({ plugin: 'mels-better-clawd', key: 'tuning' } as const, null as Tuning | null)

// what the code outside a drawing goes by
let live: Tuning = DEFAULT_TUNING
export const tuned = (): Tuning => live

// in a drawing: a change of a choice then draws it again
export async function readTuning($: EngineInterface): Promise<Tuning> {
  return (await read($, tuning)) ?? live
}

async function stored($: EngineInterface): Promise<Tuning | undefined> {
  const get = (key: string) =>
    Promise.resolve()
      .then(() => $.store.get(key))
      .catch(() => undefined)
  const held = await get(TUNING)
  if (held !== undefined && held !== null) return asTuning(held)
  const old = await get(BEFORE_AUTO)
  return old === undefined || old === null ? undefined : asTuning(old, (await get(LOWERED)) === true)
}

export async function loadTuning($: EngineInterface) {
  // the session's own first: a reload of the mod finds it there even when the store cannot keep it. One left by an older
  // version comes last, as only the store tells what it meant
  const own = await read($, tuning)
  const next = own && isCurrent(own) ? asTuning(own) : ((await stored($)) ?? asTuning(own))
  live = next
  await update($, tuning, () => next)
}

export type Change = Partial<Pick<Tuning, 'pace' | 'nextCount' | 'rowCount'>> & { flags?: Partial<Tuning['flags']>; duties?: Partial<Record<Duty, Partial<Tuning['duties'][Duty]>>> }
export function changed(t: Tuning, c: Change): Tuning {
  const duties = { ...t.duties }
  for (const [k, v] of Object.entries(c.duties ?? {}) as [Duty, Partial<Tuning['duties'][Duty]>][]) duties[k] = { ...duties[k], ...v }
  return { ...t, ...c, flags: { ...t.flags, ...c.flags }, duties }
}
export async function setTuning($: EngineInterface, c: Change) {
  live = changed(live, c)
  const now = live
  await update($, tuning, () => now)
  // laid over what the store holds by now, so a choice made in another open session is not taken back
  const held = await stored($)
  const next = held === undefined ? now : changed(held, c)
  await Promise.resolve()
    .then(() => $.store.set(TUNING, next))
    .catch(() => {})
}
