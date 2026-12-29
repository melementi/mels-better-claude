import { atom, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { DEFAULT_BACKDROP, asBackdrop } from './backdrop-names'
import { live } from './live'
import type { ViewPrefs, ViewProfile } from '../../types'

// The display profiles: what the terminal and the app surfaces (desktop, mobile) each show, and how they are read. The
// settings window, the render hooks (the view-hooks files) and the tests read one source. Hiding is drawing only: the stored
// conversation, permission dialogs and what the model reads are never touched, and ctrl+o still shows every row.

export type Preset = 'clean' | 'balanced' | 'full'

export const PRESETS: Record<Preset, ViewProfile> = {
  clean: { tools: 'hidden', failed: false, notes: false, notices: false, time: false, welcome: false, tips: false, status: true, bars: true, agents: true, speed: false, sudo: true },
  balanced: { tools: 'compact', failed: true, notes: true, notices: true, time: true, welcome: false, tips: false, status: true, bars: true, agents: true, speed: true, sudo: true },
  full: { tools: 'full', failed: true, notes: true, notices: true, time: true, welcome: true, tips: true, status: true, bars: true, agents: true, speed: true, sudo: true },
}

// nothing is hidden from a person who has not asked for it: a new install shows every call and failure
export const DEFAULT_VIEW: ViewPrefs = { terminal: PRESETS.full, app: PRESETS.full, backdrop: DEFAULT_BACKDROP }
const TOOLS = ['full', 'compact', 'hidden']

function asProfile(value: unknown, base: ViewProfile): ViewProfile {
  const held = (value !== null && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const out: Record<string, unknown> = { ...base }
  for (const key of Object.keys(base)) if (typeof held[key] === 'boolean' && typeof out[key] === 'boolean') out[key] = held[key]
  if (TOOLS.includes(held.tools as string)) out.tools = held.tools
  return out as ViewProfile
}

// a stored value of any age or shape: a missing or odd field takes its default
export function asView(value: unknown): ViewPrefs {
  const held = (value !== null && typeof value === 'object' ? value : {}) as Record<string, unknown>
  return { terminal: asProfile(held.terminal, DEFAULT_VIEW.terminal), app: asProfile(held.app, DEFAULT_VIEW.app), backdrop: asBackdrop(held.backdrop) }
}

export function presetOf(p: ViewProfile): Preset | null {
  // a mod without the speed figure has no switch for it, so it cannot make a profile Custom
  const keys = (Object.keys(p) as (keyof ViewProfile)[]).filter(k => k !== 'speed' || live.hasSpeed)
  for (const name of Object.keys(PRESETS) as Preset[]) if (keys.every(k => p[k] === PRESETS[name][k])) return name
  return null
}

// rows that are part of the conversation itself, or whose row is the thing the person asked to see: never hidden
const KEPT = new Set(['AskUserQuestion', 'ExitPlanMode', 'Artifact', 'SendUserFile', 'SendUserMessage', 'mcp__easel__chart', 'mcp__visualize__show_widget'])
export const isKeptTool = (tool: string) => KEPT.has(tool)

type Row = { tool: string; isErrored: boolean; isExpanded?: boolean; isInterrupted?: boolean }

export function hidesUse(p: ViewProfile, row: Row): boolean {
  if (p.tools !== 'hidden' || row.isExpanded || row.isInterrupted || isKeptTool(row.tool)) return false
  return !(row.isErrored && p.failed)
}

export function hidesResult(p: ViewProfile, row: Row): boolean {
  if (p.tools === 'full' || row.isExpanded || isKeptTool(row.tool)) return false
  return !(row.isErrored && p.failed)
}

// The messages to fold once a turn has its answer: those drawn this turn whose text a step wrote on its way (`notes`)
// and the answer does not hold. A turn that ended with no answer text folds nothing: its notes are all there is to read
export function foldable(drawn: ReadonlyMap<string, string>, notes: ReadonlySet<string>, answer: string): string[] {
  if (answer.trim() === '') return []
  return [...drawn].filter(([, text]) => notes.has(text.trim()) && !answer.includes(text.trim())).map(([id]) => id)
}

export const VIEW = 'view'
const view = atom({ plugin: 'mels-better-clawd', key: 'view' } as const, null as ViewPrefs | null)

// the stored profiles, read once: the logo and other rows are drawn before the session starts
let stored: Promise<ViewPrefs> | null = null
export function readStored($: EngineInterface): Promise<ViewPrefs> {
  return (stored ??= Promise.resolve()
    .then(() => $.store.get(VIEW))
    .catch(() => undefined)
    .then(asView))
}

// a choice made now is what a wiped session reads next, not the one at load
export const holdStored = (next: ViewPrefs) => void (stored = Promise.resolve(next))

// the store was filled anew under the mod (move-in.ts): what was read of it before says nothing
export const forgetStored = () => void (stored = null)

export async function profileOf($: EngineInterface, key: 'terminal' | 'app'): Promise<ViewProfile> {
  return ((await read($, view)) ?? (await readStored($)))[key]
}
