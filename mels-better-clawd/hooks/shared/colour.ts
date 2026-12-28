// colour: the maths, and the colours of states and models
import { tuned } from './tuned'
import { sharedFamily, familyOf, MODEL_COLOR, MODEL_WORD } from './models'
import type { ModelFamily } from './models'
import type { Look } from './rows'
import type { PlanState, Plan, AgentRun } from '../../types'
import { live } from './live'
import { AGENTS } from './plan-model'

// one lightness for every state (OKLCH L .55, hues of the desktop's violet, amber, red and green), so no state
// shouts louder than another, and white on each reads at 4.5:1 or better
const STATE_COLOR: Record<PlanState, string> = { running: '#7858CA', needs_input: '#AD6400', error: '#C5353E', done: '#18883A' }
// the shade of the terminal's own page
export const tintShade = (): 'light' | 'dark' => (live.isLight ? 'light' : 'dark')

export const INK = '#FFFFFF'

// the Omarchy theme in use, read from its colors.toml: a running bar takes its accent, the terminal track its
// background and foreground, and its mode says light or dark. Null anywhere else, where the defaults above stay
export type Omarchy = { accent: string; background: number[]; foreground: number[]; isLight: boolean }
const stateColor = (s: PlanState) => (s === 'running' && live.omarchy ? live.omarchy.accent : STATE_COLOR[s])
// a bar's model family: the one its agents share on the mod's own Agents bar, else the model it was worked on with
const planFamily = (p: Plan): ModelFamily | null =>
  !tuned().flags.modelColors ? null : (p.id === AGENTS ? sharedFamily((p.agents ?? []).map(a => a.model)) : null) ?? familyOf(p.model ?? live.sessionModel)
// a bar at work or finished wears its model's colour; one that waits or failed the state's, which its icon names too
export function planColor(p: Plan): string {
  const f = p.state === 'running' || p.state === 'done' ? planFamily(p) : null
  return f ? MODEL_COLOR[f] : stateColor(p.state)
}
// the same as a word on the terminal's own background
export function planWord(p: Plan): string {
  const f = p.state === 'running' || p.state === 'done' ? planFamily(p) : null
  if (f) return MODEL_WORD[live.isLight ? 'light' : 'dark'][f]
  return live.omarchy ? stateColor(p.state) : scheme().word[p.state === 'needs_input' ? 'waiting' : p.state]
}

export function parseOmarchy(toml: string): Omarchy | null {
  const color = (key: string) => new RegExp(`^\\s*${key}\\s*=\\s*["'](#[0-9a-fA-F]{6})["']`, 'm').exec(toml)?.[1]?.toLowerCase()
  const accent = color('accent')
  if (!accent) return null
  const background = hex(color('background') ?? '#1b1b1b')
  const foreground = hex(color('foreground') ?? '#e0e0e0')
  const mode = /^\s*mode\s*=\s*["'](light|dark)["']/m.exec(toml)?.[1]
  return { accent, background, foreground, isLight: mode ? mode === 'light' : luminance(background) > 0.5 }
}

const luminance = (c: number[]) => (0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0)) / 255

// WCAG 2.x contrast, measured on the 4-bit colour the engine paints a Raster cell in
const q17 = (c: number[]) => c.map(v => Math.round(v / 17) * 17)
const relLum = (c: number[]) => {
  const l = q17(c).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * (l[0] ?? 0) + 0.7152 * (l[1] ?? 0) + 0.0722 * (l[2] ?? 0)
}
const contrast = (a: number[], b: number[]) => (Math.max(relLum(a), relLum(b)) + 0.05) / (Math.min(relLum(a), relLum(b)) + 0.05)
// text over a theme's colours: the first candidate that reads at AA (4.5:1) on bg, else the one that reads best. The
// theme's own colours are never changed; the text only picks among them
function readable(bg: number[], ...candidates: number[][]): number[] {
  const ok = candidates.find(c => contrast(c, bg) >= 4.5)
  return ok ?? candidates.reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a))
}
// text on a pill: white, else the theme's background, else its foreground (a yellow or a pastel accent)
export const inkOn = (c: number[]) => (live.omarchy ? readable(c, [255, 255, 255], live.omarchy.background, live.omarchy.foreground) : [255, 255, 255])
// a word in a colour of its own on a strip: that colour, else it mixed toward the theme's text, else the text
export const wordOn = (bg: number[], c: number[]) =>
  live.omarchy ? readable(bg, c, mix(c, live.omarchy.foreground, 0.3), mix(c, live.omarchy.foreground, 0.6), live.omarchy.foreground) : c
// the model and the time: the theme's text dimmed toward the strip as far as AA allows
export const dimOn = (bg: number[], c: number[]) =>
  live.omarchy ? readable(bg, mix(live.omarchy.foreground, bg, 0.4), mix(live.omarchy.foreground, bg, 0.25), live.omarchy.foreground) : c
export const STATE_GLYPH: Record<PlanState, string> = { running: '●', needs_input: '?', error: '!', done: '✓' }


export const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const mix = (a: number[], b: number[], m: number) => a.map((v, i) => Math.round(v + ((b[i] ?? 0) - v) * m))
export const rgb = (c: number[]) => `rgb(${c.join(',')})`
export const hash = (a: number, b: number, k: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453
  return x - Math.floor(x)
}

const AGENT_COLOR: Record<AgentRun['state'], string> = {
  running: STATE_COLOR.running,
  waiting: STATE_COLOR.needs_input,
  done: STATE_COLOR.done,
  error: STATE_COLOR.error,
}
const agentColor = (s: AgentRun['state']) => (s === 'running' ? stateColor('running') : AGENT_COLOR[s])
// a teammate between its turns rests in grey; the scheme's word colours stay for the other looks. The word's own
// "rest" colour (SCHEMES.word.rest) is the same grey tuned for contrast on a light and a dark page: this one is the dot's
const REST_COLOR = '#8A8A8A'
// an agent's row, as its bar: the model's colour at work and finished, the state's while it waits or once it failed
export const rowFamily = (a: AgentRun, look: Look): ModelFamily | null => (tuned().flags.modelColors && (look === 'running' || look === 'done') ? familyOf(a.model) : null)
export function rowColor(a: AgentRun, look: Look): string {
  if (look === 'rest') return REST_COLOR
  const f = rowFamily(a, look)
  return f ? MODEL_COLOR[f] : agentColor(look)
}
// what stands before the name: a dot while it works or rests, and a mark for every state that asks for no colour to read
export const LOOK_ICON: Partial<Record<Look, string>> = { done: 'm4 12 5 5L20 6', error: 'M6 6l12 12M18 6 6 18', waiting: 'M8.5 8.5a3.6 3.6 0 1 1 5 3.6c-1 .5-1.5 1.2-1.5 2.4M12 19v.1' }
export const LOOK_GLYPH: Record<Look, string> = { running: '●', rest: '●', waiting: '?', done: '✓', error: '✕' }

// strip text that reads at WCAG AA (4.5:1) on its tint, in a dark and a light scheme (issue #13). The desktop draws
// a strip as a picture over the app's background, which no event tells the plugin: the picture carries both sets,
// its media query picks one, and it lays its own opaque page under the tint, so a wrong guess still pairs the text
// with its backing. The terminal picks by isLight
export type Scheme = { page: string; ink: string; dim: string; gutter: string; more: string; word: Record<Look, string> }
export const SCHEMES: Record<'dark' | 'light', Scheme> = {
  dark: { page: '#1F1E1D', ink: '#F0EEFC', dim: '#A7A5AE', gutter: '#A8A69E', more: '#9A9993', word: { running: '#9C85D8', waiting: '#C0883B', done: '#4FA569', error: '#D67278', rest: '#9A9993' } },
  light: { page: '#FFFFFF', ink: '#222226', dim: '#5B5B5E', gutter: '#5F5E59', more: '#6F6D66', word: { running: '#6A4DB2', waiting: '#905300', done: '#157632', error: '#B13038', rest: '#66645E' } },
}
export const scheme = () => SCHEMES[live.isLight ? 'light' : 'dark']
