import { expect, test } from 'claude-code/testing'

import { dimOn, hex, inkOn, parseOmarchy, planColor, planWord, rowColor, wordOn } from '../../hooks/shared/colour'
import { live } from '../../hooks/shared/live'
import type { AgentRun, Plan } from '../../types'

// only a terminal reads an Omarchy theme, so the drawn cases are the CLI mod's; the code is shared and edited here,
// so what those cases pin is pinned on the functions too

const theme = (accent: string, background: string, foreground: string, mode: string) => `accent = "${accent}"\nbackground = "${background}"\nforeground = "${foreground}"\nmode = "${mode}"\n`
const DARK = theme('#D79921', '#282828', '#ebdbb2', 'dark')
const LIGHT = theme('#1e66f5', '#eff1f5', '#4c4f69', 'light')

// WCAG 2.x contrast on the 4-bit colour a Raster cell is painted in
const lum = (c: number[]) => {
  const l = c.map(v => Math.round(v / 17) * 17 / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * l[0]! + 0.7152 * l[1]! + 0.0722 * l[2]!
}
const contrast = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)

const under = (toml: string | null, run: () => void) => {
  live.omarchy = toml === null ? null : parseOmarchy(toml)
  try {
    run()
  } finally {
    live.omarchy = null
  }
}

test('an Omarchy colors.toml gives its accent, page colours and mode; without an accent it gives nothing', () => {
  expect(parseOmarchy(DARK)).toEqual({ accent: '#d79921', background: [40, 40, 40], foreground: [235, 219, 178], isLight: false })
  expect(parseOmarchy(LIGHT)).toEqual({ accent: '#1e66f5', background: [239, 241, 245], foreground: [76, 79, 105], isLight: true })
  // no mode: the background says; no background or foreground: the dark defaults
  expect(parseOmarchy('accent = "#e75a50"\nbackground = "#fafafa"\n')?.isLight).toBe(true)
  expect(parseOmarchy("accent = '#e75a50'")).toEqual({ accent: '#e75a50', background: [27, 27, 27], foreground: [224, 224, 224], isLight: false })
  expect(parseOmarchy('background = "#000000"\n')).toBe(null)
})

const plan = (state: Plan['state']): Plan => ({ id: 'p', title: 'T', kind: 'todo', state, note: null, startedAt: 0, stages: [] })
const agent = { id: 'a', title: 'A', state: 'running' } as AgentRun

test('a running bar and agent take the theme accent; a finished one keeps its state colour', () => {
  under(null, () => expect(planColor(plan('running'))).toBe('#7858CA'))
  under(DARK, () => {
    expect([planColor(plan('running')), planWord(plan('running')), rowColor(agent, 'running')]).toEqual(['#d79921', '#d79921', '#d79921'])
    expect(planColor(plan('done'))).toBe('#18883A')
  })
})

test('text on a pill is white where it reads, else a theme colour that does', () => {
  const yellow = hex('#d79921')
  under(null, () => expect(inkOn(yellow)).toEqual([255, 255, 255]))
  under(DARK, () => {
    expect(inkOn(hex('#1e1e1e'))).toEqual([255, 255, 255])
    expect(inkOn(yellow)).toEqual(hex('#282828'))
    // nothing reads at 4.5 on a middle grey: the best of them, not the first
    expect(inkOn([128, 128, 128])).toEqual(hex('#282828'))
  })
})

test('a word keeps its own colour where it reads, else moves toward the theme text', () => {
  const bg = hex('#282828')
  const faint = hex('#3a2f6b')
  under(null, () => expect(wordOn(bg, faint)).toEqual(faint))
  under(DARK, () => {
    expect(wordOn(bg, hex('#d79921'))).toEqual(hex('#d79921'))
    const word = wordOn(bg, faint)
    expect(word).not.toEqual(faint)
    expect(contrast(word, bg)).toBeGreaterThanOrEqual(4.5)
  })
})

test('dim text is dimmer than the theme text and still reads', () => {
  const given = [1, 2, 3]
  under(null, () => expect(dimOn([40, 40, 40], given)).toEqual(given))
  for (const toml of [DARK, LIGHT]) {
    under(toml, () => {
      const { background, foreground } = live.omarchy!
      const dim = dimOn(background, given)
      expect(contrast(dim, background)).toBeGreaterThanOrEqual(4.5)
      // a light theme's text may have no room to dim
      expect(contrast(dim, background)).toBeLessThanOrEqual(contrast(foreground, background))
      if (toml === DARK) expect(dim).not.toEqual(foreground)
    })
  }
})
