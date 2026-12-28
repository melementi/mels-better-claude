// what the harness cases of both mods are written with (regress.mjs)
import { S, st } from '../engine.mjs'

// the build the cases run on, relative to engine.mjs
export const file = process.argv[2] ?? './register.mjs'
// the cases that read the source read these, whatever build the cases run on
export const ENTRY = new URL('../../hooks/register.tsx', import.meta.url)
// the widths the 2.1 formula gave the Stays for cells, by language (measured on 2.1's build)
export const EXPECTED_STAYS_WIDTHS = {'am': '63', 'bn': '100', 'bho': '63', 'zh-CN': '62', 'zh-TW': '62', 'da': '55', 'nl': '55', 'en': '55', 'fil': '55', 'fi': '55', 'fr': '55', 'de': '55', 'gu': '63', 'ha': '55', 'hi': '63', 'id': '68', 'it': '55', 'ja': '58', 'kn': '63', 'ko': '58', 'ml': '63', 'mr': '63', 'nb': '55', 'pt-BR': '55', 'ru': '55', 'es-419': '55', 'es': '55', 'sw': '55', 'sv': '55', 'ta': '63', 'te': '63', 'th': '63', 'tr': '63', 'uk': '55', 'vi': '74'}
export const three = () => [S('One', st('A', 'active'), 'B'), S('Two', 'C')]
export const create = (E, id = 't', stages = three(), title = 'Task') => E.call({ id, title, stages })
export const res = r => r.deny ?? r.result
export const glyphs = cells => {
  const w = new Uint32Array(Uint8Array.from(Buffer.from(cells, 'base64')).buffer)
  let out = ''
  for (let i = 0; i < w.length; i += 3) out += String.fromCodePoint(w[i])
  return out
}
// the track's unfilled background, read from the last cell of its latest frame
export const backOf = cells => new Uint32Array(Uint8Array.from(Buffer.from(cells, 'base64')).buffer).at(-1)
export const lum = c => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255)
export const LUM_MID = 384
// the latest track frame: a repaint if there was one, else the raster of the last render
export const trackTint = async E => {
  const blit = E.blits.filter(b => b.key === 'track-t').at(-1)
  if (blit) return backOf(blit.cells)
  const r = (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t')
  return backOf(r.props.cells)
}
export const MACHINE = ['MAC', 'DARK', 'TERM_PROGRAM', 'THEME', 'SCHEME', 'OMARCHY']
// every cell's background in a track frame, and the colors.toml of two Omarchy themes
export const backsOf = cells => {
  const w = new Uint32Array(Uint8Array.from(Buffer.from(cells, 'base64')).buffer)
  const out = []
  for (let i = 2; i < w.length; i += 3) out.push(w[i])
  return out
}
export const latestTrack = async E => {
  const blit = E.blits.filter(b => b.key === 'track-t').at(-1)
  if (blit) return blit.cells
  return (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t').props.cells
}
export const OMARCHY_LIGHT = 'mode = "light"\naccent = "#3264eb"\nbackground = "#fafafa"\nforeground = "#212121"\n'
export const OMARCHY_DARK = 'accent = "#e75a50"\nforeground = "#efebdc"\nbackground = "#1B1B1B"\n'
// the tint tests play a machine through globals; each run starts from a light Mac and cleans up after itself
export async function withMachine(set, run) {
  for (const k of MACHINE) delete globalThis[k]
  Object.assign(globalThis, set)
  try {
    return await run()
  } finally {
    for (const k of MACHINE) delete globalThis[k]
  }
}
export const pct = async (E, id) => (await E.view(id)).alt.match(/\d+%/)?.[0]
// what a drawn Button keyed `key` reads, and whether the footer shows the tokens-per-second figure
export const labelOf = (nodes, key) => nodes.find(n => n.type === 'Button' && n.props?.key === key)?.props.label
// the desktop pads the Buttons over its pictures with figure spaces; the words are what is left
export const FIG = String.fromCharCode(0x2007)
export const unpadded = label => label?.replaceAll(FIG, '')
// a switch's state: on the desktop as the picture under its blank Button says it ("Sounds: On"), on the terminal as
// the Button's children draw it ("━━● On")
export const stateOf = (nodes, key) => {
  const at = nodes.findIndex(n => n.type === 'Button' && n.props?.key === key)
  if (at < 0) return undefined
  const drawn = (nodes[at].children ?? []).flat().map(c => (typeof c === 'string' ? c : (c?.children ?? []).join(''))).join('').trim()
  if (drawn) return drawn.split(/\s+/).pop()
  return nodes.slice(0, at).reverse().find(n => n.type === 'Svg')?.props.alt.split(': ').pop()
}
// every word the window draws: its texts, its Buttons' labels and children, its pictures' alts; a blank Button over a
// picture says nothing of its own
export const wordsIn = nodes =>
  nodes.flatMap(n =>
    n.type === 'Text'
      ? [(n.children ?? []).flat().join('')]
      : n.type === 'Button'
        ? [unpadded(n.props.label ?? '')].filter(x => x !== '')
        : n.type === 'Svg'
          ? [n.props.alt]
          : [],
  )
// the version row's world: a marketplace install of plan-progress at version v (its manifest, and installed_plugins.json
// under CLAUDE_CONFIG_DIR /cfg listing it at the copy's root), the releases GitHub lists, and what the row draws
export const installAs = (v, root = `/cfg/plugins/cache/mods/plan-progress/${v}`) => {
  globalThis.ROOT = root
  globalThis.ENV = { ...(globalThis.ENV ?? {}), CLAUDE_CONFIG_DIR: '/cfg' }
  globalThis.FILES = {
    [`${root}/.claude-plugin/plugin.json`]: JSON.stringify({ name: 'plan-progress', version: v }),
    '/cfg/plugins/installed_plugins.json': JSON.stringify({ version: 2, plugins: { 'plan-progress@mods': [{ scope: 'user', installPath: root, version: v }] } }),
  }
}
export const release = (tag, extra = {}) => ({ tag_name: tag, draft: false, prerelease: false, html_url: `https://example.test/releases/tag/${tag}`, ...extra })
export const releasesAre = list => (globalThis.HTTP = async () => ({ status: 200, ok: true, headers: {}, text: JSON.stringify(list) }))
export const clearVersion = () => ['ROOT', 'ENV', 'FILES', 'HTTP', 'CLI', 'COMMAND_RUN'].forEach(k => delete globalThis[k])
export const versionRow = async (E, surface = 'desktop') => {
  const w = await E.pane('settings', surface)
  const said = wordsIn(w)
  // the row's line: the text after its title, Version
  const texts = w.filter(n => n.type === 'Text').map(n => (n.children ?? []).flat().join(''))
  return { w, label: labelOf(w, 'version'), said: said.join(' / '), line: texts[texts.lastIndexOf('Version') + 1], link: w.find(n => n.type === 'Link')?.props, buttons: w.filter(n => n.type === 'Button').map(n => n.props.key) }
}
// the claude CLI's answers: the marketplace pulled (its exit code says), then `update --json` for the plugin
export const cliAnswers = (calls, update) => argv => {
  calls.push(argv.slice(1).join(' '))
  if (argv[2] === 'marketplace') return { exitCode: 0, stdout: `Refreshing…\n${JSON.stringify({ command: 'marketplace-update', outcome: 'ok', message: 'Successfully updated marketplace: mods' })}\n`, stderr: '' }
  return { exitCode: 0, stdout: JSON.stringify(update), stderr: '' }
}
export const UPDATED = { command: 'update', outcome: 'ok', updateOutcome: 'updated', oldVersion: '1.0.0', newVersion: '1.0.1', message: 'Plugin "plan-progress" updated from 1.0.0 to 1.0.1 for scope user. Restart to apply changes.' }
// the settings window open on a booted copy, its version pressed (and Update after it when asked), the press's timers run
export async function pressVersion(F, ...keys) {
  for (const key of keys) await F.press((await versionRow(F)).w, key)
  F.tick(300)
  await F.fireTimers()
  return versionRow(F)
}
// the footer's news mark: on the desktop a blue diamond emoji in the ⚙ chip's label, on the terminal a ● inside the ⚙ Button
export const dotOf = async (E, surface) => {
  const foot = await E.footer(surface, true)
  if (surface === 'desktop') return foot.find(n => n.type === 'Button' && n.props.key === 'settings')?.props.label === '⚙\uFE0E \u{1F539}'
  const gear = foot.find(n => n.type === 'Button' && n.props.key === 'settings')
  return (gear?.children ?? []).flat().some(c => c?.type === 'Text' && c.props.color === 'suggestion' && (c.children ?? []).join('') === '●')
}
// the session's first check: 15 s after it starts
export const firstCheck = async E => {
  E.tick(15_000)
  await E.fireTimers()
  // the timer starts the check and returns; the check runs on
  for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0))
}
export const hasFigure = nodes => nodes.some(n => n.type === 'Text' && (n.children ?? []).join('').includes('tok/s'))
// every element of a drawn tree, flat
// WCAG 2.x contrast of two colours, and a colour laid over another at some opacity, as a browser paints them
export const toRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const luminance = c => {
  const l = c.map(v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
}
export const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)
export const over = (back, c, a) => back.map((v, i) => Math.round(v + (c[i] - v) * a))
export const walkAll = (n, out = []) => {
  if (Array.isArray(n)) n.forEach(c => walkAll(c, out))
  else if (n && typeof n === 'object') {
    out.push(n)
    ;(n.children ?? []).forEach(c => walkAll(c, out))
  }
  return out
}

// the stream's parts in a track picture: the wave's pattern and its runs of columns, the flicker's patterns, the rects
// that lay them over the fill, every dot of the tile and every class's timeline
export const streamOf = src => {
  const [, wpW, wpBody = ''] = src.match(/<pattern id="wp" width="(\d+)" height="\d+"[^>]*>(.*?)<\/pattern>/) ?? []
  const levels = []
  const runs = []
  for (const [, o, d] of wpBody.matchAll(/<path stroke-opacity="([\d.]+)" d="([^"]+)"\/>/g)) {
    levels.push(Number(o))
    let x = 0
    for (const [, cmd, a, w] of d.matchAll(/([Mm])(-?[\d.]+) -?[\d.]+h([\d.]+)/g)) {
      x = cmd === 'M' ? Number(a) : x + Number(a)
      runs.push([x, x + Number(w)])
      x += Number(w)
    }
  }
  runs.sort((a, b) => a[0] - b[0])
  const kfade = src.match(/<g mask="url\(#kfade\)">(.*?)<\/g>/)?.[1] ?? ''
  const laid = [...kfade.matchAll(/<rect width="([\d.]+)" height="\d+" fill="url\(#fp(\d+)\)"\/>/g)].map(m => ({ k: Number(m[2]), w: Number(m[1]) }))
  const patterns = [...src.matchAll(/<pattern id="fp(\d+)" width="(\d+)" height="\d+" y="([\d.]+)"[^>]*><path class="q(\d+)" fill="[^"]+" d="([^"]+)"\/><\/pattern>/g)].map(m => ({ k: Number(m[1]), w: Number(m[2]), y: m[3], cls: Number(m[4]), d: m[5] }))
  const dots = new Map()
  for (const p of patterns) {
    let x = 0
    let y = 0
    for (const [, cmd, a, b] of p.d.matchAll(/([Mm])(-?\d+) (-?\d+)h2v2h-2z/g)) {
      x = cmd === 'M' ? Number(a) : x + Number(a)
      y = cmd === 'M' ? Number(b) : y + Number(b)
      dots.set(`${x},${y}`, (dots.get(`${x},${y}`) ?? 0) + 1)
    }
  }
  const timelines = [...src.matchAll(/\.q(\d+)\{opacity:0;animation:q\1 ([\d.]+)s step-end infinite;animation-delay:calc\(var\(--f\) - ([\d.]+)s\)\}@keyframes q\1\{(.*?)\}\}/g)].map(m => ({
    k: Number(m[1]),
    length: Number(m[2]),
    delay: Number(m[3]),
    frames: [...m[4].matchAll(/([\d.]+)%\{opacity:([\d.]+)/g)].map(f => [Number(f[1]), Number(f[2])]),
  }))
  return { wpW: Number(wpW), strokeW: Number(wpBody.match(/<g stroke="#fff" stroke-width="([\d.]+)">/)?.[1]), levels, runs, laid, patterns, dots, timelines }
}
// the wave's column at the moment of drawing: the columns gone since its last change of speed plus those it had by then
export const waveAt = src => {
  const [, loop, n] = src.match(/\.wm\{animation:wm ([\d.]+)s steps\((\d+)\)/) ?? []
  const since = Number(src.match(/--w:-([\d.]+)s/)?.[1])
  const ahead = Number(src.match(/animation-delay:calc\(var\(--w\) - ([\d.]+)s\)/)?.[1])
  return { col: Math.floor((since + ahead) * (Number(n) / Number(loop)) + 1e-6) % Number(n), n: Number(n), speed: Number(n) / Number(loop) }
}
export const onBeat = (t, beat = 0.05) => Math.abs(t / beat - Math.round(t / beat)) < 0.04
