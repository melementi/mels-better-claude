import type { EngineInterface } from 'claude-code'
import { live } from '../shared/live'
import { isWindows } from '../shared/machine'
import { fromStore } from '../shared/saved'
import { holdChoices } from '../shared/choices'
import { parseOmarchy } from '../shared/colour'
import { blitPlans, syncFrames } from './frames'
import { term } from './live'

// ---------- terminal tint ----------
// the track's light or dark tint: a theme the person picked wins; "auto", and the default "dark" inside Terminal.app
// (whose stock profiles follow macOS), take the macOS appearance. Over SSH the theme setting alone decides, as this
// computer's looks are not the person's; a shade picked in the settings window wins over all. Off a Mac, "auto" takes the desktop's
// color-scheme (GNOME and the desktops that share its setting). The appearance is read only while a terminal bar
// is on screen, at most every APPEARANCE_MS, and never again once neither command is there
const APPEARANCE_MS = 5000
// a session may stand open for days: ten minutes after the last turn it looks once a minute
let workedAt: number | null = null
function appearanceGap(now: number): number {
  if (live.isTurnLive || workedAt === null) workedAt = now
  return now - workedAt > 10 * 60_000 ? 60_000 : APPEARANCE_MS
}
let themeSetting = 'dark'
let system: 'unknown' | 'mac' | 'gnome' | 'none' = 'unknown'
let termProgram = ''
let isSystemDark: boolean | null = null
let appearanceAt = -Infinity
let isProbing = false
// the Bar shade row of the settings window, kept in the store
export const SHADES = ['auto', 'light', 'dark'] as const
export type Shade = (typeof SHADES)[number]
let shade: Shade = 'auto'
export const heldShade = () => shade
// whether this computer's own looks (the appearance, an Omarchy theme) say anything about the person's screen
const readsMachine = () => shade === 'auto' && !live.isRemote

const followsSystem = () =>
  system !== 'none' &&
  (themeSetting === 'auto' || (themeSetting === 'dark' && (system === 'unknown' || (system === 'mac' && termProgram === 'Apple_Terminal'))))
// an Omarchy theme paints the terminal itself, so its mode wins over the setting and the macOS appearance
export const tintIsLight = () => {
  if (shade !== 'auto') return shade === 'light'
  if (live.omarchy) return live.omarchy.isLight
  return readsMachine() && followsSystem() && isSystemDark !== null ? !isSystemDark : /light/i.test(themeSetting)
}

// the Omarchy theme is read like the appearance: while a terminal bar is on screen, at most every APPEARANCE_MS, so a
// theme switch follows within seconds; a machine without the file (or a file without an accent) is never read again.
// A read cut short with the draw that asked for it (signal aborted) says nothing about the machine: it is tried again
const OMARCHY_COLORS = 'cat "${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/current/theme/colors.toml"'
let hasOmarchy = true
let omarchyAt = -Infinity

async function readOmarchy($: EngineInterface, now: number, signal?: AbortSignal) {
  if (isWindows($)) hasOmarchy = false
  if (!hasOmarchy || now - omarchyAt < appearanceGap(now)) return
  omarchyAt = now
  const r = await $.process.run(['/bin/sh', '-c', OMARCHY_COLORS], { timeoutMs: 2000 }).catch(() => null)
  if (!r && signal?.aborted) return void (omarchyAt = -Infinity)
  const found = r && r.exitCode === 0 ? parseOmarchy(r.stdout) : null
  if (!found) {
    hasOmarchy = false
    live.omarchy = null
    return
  }
  const was = live.omarchy
  if (was && was.accent === found.accent && was.isLight === found.isLight && String(was.background) === String(found.background) && String(was.foreground) === String(found.foreground)) return
  live.omarchy = found
}

// the macOS appearance: the key is missing in light mode, so anything but "Dark" reads as light; null off a Mac
async function readMac($: EngineInterface) {
  const r = await $.process.run(['defaults', 'read', '-g', 'AppleInterfaceStyle'], { timeoutMs: 2000 }).catch(() => null)
  return r ? /dark/i.test(r.stdout) : null
}

// the desktop's color-scheme: 'prefer-dark' or 'prefer-light'; 'default' says nothing, so the theme setting decides
async function readGnome($: EngineInterface) {
  const r = await $.process.run(['gsettings', 'get', 'org.gnome.desktop.interface', 'color-scheme'], { timeoutMs: 2000 }).catch(() => null)
  if (!r || r.exitCode !== 0) return undefined
  return /prefer-dark/.test(r.stdout) ? true : /prefer-light/.test(r.stdout) ? false : null
}

async function probeAppearance($: EngineInterface, now: number, signal?: AbortSignal) {
  if (isWindows($)) system = 'none'
  if (isProbing || !followsSystem() || now - appearanceAt < appearanceGap(now)) return
  isProbing = true
  appearanceAt = now
  try {
    if (system !== 'gnome') {
      const dark = await readMac($)
      if (dark !== null) {
        if (system === 'unknown') {
          const t = await $.process.run(['/bin/sh', '-c', 'printf %s "$TERM_PROGRAM"'], { timeoutMs: 2000 }).catch(() => null)
          termProgram = t?.stdout.trim() ?? ''
          system = 'mac'
        }
        isSystemDark = dark
        return
      }
    }
    const dark = await readGnome($)
    if (dark === undefined && signal?.aborted) return void (appearanceAt = -Infinity)
    if (dark === undefined) {
      // neither command: the theme setting alone decides from here on
      system = 'none'
      return
    }
    system = 'gnome'
    isSystemDark = dark
  } finally {
    isProbing = false
  }
}

async function readTint($: EngineInterface, now: number, signal?: AbortSignal) {
  if (!readsMachine()) return void (live.omarchy = null)
  await readOmarchy($, now, signal)
  if (!live.omarchy) await probeAppearance($, now, signal)
}

// the first terminal draw of the module's life waits for the appearance: drawn on a guess, a light terminal would show
// a dark bar until the second timer repainted it
let firstTint: Promise<void> | null = null

// reads the appearance when due and repaints the bars at once if the tint changed
async function syncTint($: EngineInterface, now: number) {
  const before = live.omarchy
  if (term.band) await readTint($, now)
  const next = tintIsLight()
  if (next === live.isLight && live.omarchy === before) return
  live.isLight = next
  const b = term.band
  if (b) await blitPlans($, b, b.list, now)
}

// the theme as it was just set
export const holdTheme = (value: unknown) => void (themeSetting = String(value ?? 'dark'))

export async function loadShade($: EngineInterface) {
  const held = await fromStore($, 'shade')
  shade = SHADES.find(s => s === held) ?? 'auto'
}

// a shade picked in the window: drawn at once, kept after
export async function setShade($: EngineInterface, value: Shade) {
  shade = value
  omarchyAt = -Infinity
  appearanceAt = -Infinity
  await syncTint($, await $.clock.now())
  await holdChoices($)
  await Promise.resolve()
    .then(() => $.store.set('shade', value))
    .catch(() => {})
}

// another theme was chosen: the tint follows at once
export async function themeChanged($: EngineInterface, value: unknown) {
  themeSetting = String(value)
  appearanceAt = -Infinity
  await syncTint($, await $.clock.now())
}

export function firstTintRead($: EngineInterface, now: number, signal?: AbortSignal) {
  return (firstTint ??= readTint($, now, signal).then(() => void (live.isLight = tintIsLight())))
}

// the terminal's own part of the second timer
export async function terminalSecond($: EngineInterface, now: number) {
  syncFrames($, now)
  await syncTint($, now)
}
