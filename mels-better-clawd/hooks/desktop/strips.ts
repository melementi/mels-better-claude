import { modelName, familyOf, MODEL_WORD } from '../shared/models'
import type { ModelFamily } from '../shared/models'
import { SEP, teamText, lookOf, rowTail, isLiveLook } from '../shared/rows'
import type { Look } from '../shared/rows'
import { shortLeft } from '../shared/progress'
import type { Plan } from '../../types'
import { isPlain } from '../shared/state'
import { planColor, INK, SCHEMES, rowColor, rowFamily, hash, LOOK_ICON } from '../shared/colour'
import type { Scheme } from '../shared/colour'
import { atHead } from '../shared/plan-model'
import { shownProgress, share, sectionCount, sectionText, shownShare, laneFace, plural, hiddenText } from '../shared/shown'
import { STRIP_H, STRIP_GAP, teamOf } from '../shared/agent-view'
import type { Lane, AgentView } from '../shared/agent-view'
import { esc, labelWidth, stripW, fitStrip, textWidth, addDot, CLOCK_W, liveClock, withStill, classAttr, CLOCK_CSS, STILL_CSS, STILL_REDUCED } from './svg-text'

// The desktop's agent rows and the line of the step at work, each an SVG strip.

// what each strip showed last time it was drawn, so a change morphs from the old status instead of jumping
export const lastStrip = new Map<string, { tool: string; color: string; state: Look }>()
const MORPH = '.2s'
const MORPH_MS = 200

// a strip's markup per agent, with what it showed: drawn once per change and reused while the agent stays the same.
// The desktop rebuilds a strip on every redraw of the band, so a morph begins where its time has got to ({{T:at}},
// as the glide does), and until says when it has run: the next draw after that is the strip standing, without it.
// Kept by the agent's id, as $.state hands back a fresh copy of every agent on each read
export const drawnRows = new Map<string, { key: string; html: string; until: number }>()

// one tinted strip per agent: state colour, name, what it does now and for how long; not a progress bar
// Lucide "bot", drawn at 12 px in the gutter before each strip
const BOT = '<rect width="16" height="12" x="4" y="8" rx="2"/><path d="M12 8V4H8M2 14h2M20 14h2M15 13v2M9 13v2"/>'

// the agent's name, its model and effort in a parenthesis of the model's colour (dim when none is known); the parenthesis starts where the title ends,
// since a title may hold a " (" of its own
const nameMarkup = (name: string, at: number, family: ModelFamily | null) =>
  at > 0 && name.startsWith(' (', at) ? `${esc(name.slice(0, at))}<tspan class="${family ? `m-${family}` : 'st'}">${esc(name.slice(at))}</tspan>` : esc(name)

// one tinted strip per agent behind a bot icon and its number: the colour says how it went,
// the word says what it does now (only while it runs or waits), the time how long it took
type StripRow = { key: string; html: string; height: number; until: number }
const laneAt = (W: number): Lane | null => (W < 440 ? null : { x: Math.round(W * 0.4), w: Math.round(W * 0.23), end: Math.round(W * 0.4) + Math.round(W * 0.23) + 38 })
// a track 6 px high, filled to the share, and at the head of the fill a pill with the time left
function laneSvg(l: Lane, y: number, frac: number, color: string, face: string): string {
  const mid = y + STRIP_H / 2
  const fx = l.w * frac
  const kw = face ? Math.max(18, labelWidth(face, 10) + 12) : 0
  const kx = Math.max(kw / 2, Math.min(l.w - kw / 2, fx))
  return (
    `<rect x="${l.x}" y="${mid - 3}" width="${l.w}" height="6" rx="3" fill="#808080" fill-opacity=".3"/>` +
    (fx >= 1 ? `<rect x="${l.x}" y="${mid - 3}" width="${Math.max(6, fx).toFixed(1)}" height="6" rx="3" fill="${color}"/>` : '') +
    (face
      ? `<rect x="${(l.x + kx - kw / 2).toFixed(1)}" y="${y + 1}" width="${kw.toFixed(1)}" height="${STRIP_H - 2}" rx="${(STRIP_H - 2) / 2}" fill="${color}"/>` +
        `<text x="${(l.x + kx).toFixed(1)}" y="${y + 11.6}" text-anchor="middle" class="lk">${esc(face)}</text>`
      : '')
  )
}
const laneShare = (l: Lane, y: number, frac: number) => `<text x="${l.end - 4}" y="${y + 11.5}" text-anchor="end" class="sn st sg">${share(frac)}</text>`
// the line of the step at work: what is being done now, how far that step is and its place in the list
export function sectionSvg(p: Plan, W: number, now: number): { html: string; height: number } {
  const y = 5
  const { step } = shownProgress(p, now)
  const w = atHead(p)
  const color = planColor(p)
  const lane = laneAt(W)
  const count = sectionCount(p, w)
  const tail = lane || !step ? count : `${share(step.frac)} · ${count}`
  const nameX = 20
  const room = (lane ? lane.x : W - 9 - stripW(tail)) - 10 - nameX
  return {
    height: y + STRIP_H,
    html:
      `<rect class="sb" y="${y}" width="${W}" height="${STRIP_H}" rx="${STRIP_H / 2}"/><rect y="${y}" width="${W}" height="${STRIP_H}" rx="${STRIP_H / 2}" fill="${color}" fill-opacity=".22"/>` +
      `<path d="M8 ${y + 4.5}l4 3.5-4 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="gu"/>` +
      `<text x="${nameX}" y="${y + 11.5}" class="sn sg">${esc(fitStrip(sectionText(p), room))}</text>` +
      (lane && step ? laneSvg(lane, y, step.frac, color, p.state === 'needs_input' ? '?' : shortLeft(step.left)) + laneShare(lane, y, step.frac) : '') +
      `<text x="${W - 9}" y="${y + 11.5}" text-anchor="end" class="sn st">${tail}</text>`,
  }
}

// each strip is its own drawing, so a change to one agent redraws that strip alone. A row reads, left to right, the
// name, the moving strip behind it, then "tool · N steps · 42s · 18k" at the right edge: the pieces are placed from the
// right, each one's width taken from its text, and rowTail drops the tokens, then the tool, when the row is too narrow
export function stripsSvg(v: AgentView, nums: Map<string, number>, W: number, now: number): StripRow[] {
  // the icon and the widest number, left of the strips: as wide as the numbers need, so the strips sit close to them
  const widest = Math.max(1, ...v.shown.map(a => String(nums.get(a.id) ?? 0).length), v.hidden.length > 0 ? String(v.hidden.length).length + 1 : 0)
  const GUTTER = Math.round(16 + widest * 6.4 + 7)
  const SW = W - GUTTER
  const R = STRIP_H / 2
  // a dot shows only where all of it lies inside the rounded strip, so none pokes past the round ends
  const isInside = (x: number, y: number) => {
    const cx = Math.max(GUTTER + R, Math.min(GUTTER + SW - R, x))
    return Math.hypot(x - cx, y - R) <= R - 0.5
  }
  const dotFits = (x: number, y: number) => isInside(x, y) && isInside(x + 2, y) && isInside(x, y + 2) && isInside(x + 2, y + 2)
  const rows: StripRow[] = []
  // the icon and number take their colour from the scheme's class (gu for an agent, gm for the more line)
  const gutter = (y: number, label: string, cls: string) =>
    `<g class="${cls}"><g transform="translate(1 ${y + 2}) scale(.5)" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${BOT}</g>` +
    `<text x="16" y="${y + 11.5}" class="sn sg">${label}</text></g>`
  // the scheme's page under a tint, so the tint and the text over it look the same on any background; drawn first, so
  // a "+N" wider than the gutter still shows whole
  const backing = (y: number) => `<rect class="sb" x="${GUTTER}" y="${y}" width="${SW}" height="${STRIP_H}" rx="${STRIP_H / 2}"/>`
  const SEP_W = 12
  const lane = laneAt(W)
  const measure = (t: string) => (t === SEP ? SEP_W : textWidth(t, 6.2))
  v.rows.forEach(row => {
    // the first strip keeps a little room from the track above it
    const y = rows.length === 0 ? 5 : STRIP_GAP
    if (row.kind === 'team') {
      const text = teamText(row.team, row.members)
      rows.push({
        key: `team-${row.team}`,
        height: y + STRIP_H,
        until: 0,
        html:
          backing(y) +
          `<rect x="${GUTTER}" y="${y}" width="${SW}" height="${STRIP_H}" rx="${STRIP_H / 2}" fill="#808080" fill-opacity=".14"/>` +
          `<text x="${GUTTER + 10}" y="${y + 11.5}" class="sn">${esc(fitStrip(text, SW - 14))}</text>`,
      })
      return
    }
    const a = row.a
    const i = nums.get(a.id) ?? 0
    const at0 = shownShare(a, now)
    const rowKey = `${isPlain()}|${W}|${y}|${GUTTER}|${i}|${at0 ? `${at0.frac} ${shortLeft(at0.left)}` : ''}|${JSON.stringify(a)}`
    const cachedRow = drawnRows.get(a.id)
    if (cachedRow?.key === rowKey && (cachedRow.until === 0 || now < cachedRow.until)) {
      rows.push({ key: a.id, html: cachedRow.html, height: y + STRIP_H, until: cachedRow.until })
      return
    }
    const look = lookOf(a)
    const isLive = isLiveLook(look)
    const c = rowColor(a, look)
    const family = rowFamily(a, look)
    const indent = a.depth > 0 || teamOf(a) ? 10 : 0
    const dots = new Map<string, string>()
    if (look === 'running' && !isPlain()) {
      for (let col = 0; col * 3 < SW; col++) {
        for (let r = 0; r < 4; r++) {
          const dy = Math.round((2.5 + r * 3.2) * 10) / 10
          const dx = GUTTER + col * 3
          if (hash(col + i * 41, r, 5) > 0.2 || !dotFits(dx, dy) || (lane && dx > lane.x - 6 && dx < lane.end)) continue
          addDot(dots, `t${Math.floor(hash(col, r, 6) * 4)}`, GUTTER + col * 3, Math.round((y + dy) * 10) / 10)
        }
      }
    }
    const px = [...dots].map(([cls, d]) => `<path class="${cls}" fill="${c}" fill-opacity=".32" d="${d}"/>`).join('')
    const edge = W - 9
    const nameX = GUTTER + 19 + indent
    const spec = [a.model ? modelName(a.model) : '', a.effort ?? ''].filter(Boolean).join(' · ')
    const title = (a.depth > 0 ? '↳ ' : '') + a.title
    const tail = rowTail({ ...a, title }, now, lane ? edge - lane.end - 6 : edge - nameX, lane ? 0 : stripW(title), measure, isLive ? CLOCK_W - 3 : undefined)
    // a status change: the old word blurs out while the new one blurs in, and the tint flows to the new colour
    const word = tail.tool
    const was = isPlain() ? undefined : lastStrip.get(a.id)
    lastStrip.set(a.id, { tool: word, color: c, state: look })
    const isWordChanged = was !== undefined && was.tool !== word
    const begin = `-{{T:${Math.round(now)}}}s`
    const flow = was && was.color !== c ? `<animate attributeName="fill" from="${was.color}" to="${c}" dur="${MORPH}" begin="${begin}" fill="freeze"/>` : ''
    const delay = ` style="animation-delay:${begin}"`
    let until = isWordChanged || flow ? now + MORPH_MS : 0
    // the clock face shows the seconds alone for the first minute: the row is laid out again as it turns to minutes
    const isSecondsFace = isLive && now - a.startedAt < 60_000
    if (isSecondsFace) until = until > 0 ? Math.min(until, a.startedAt + 60_000) : a.startedAt + 60_000
    // the pieces from the right edge: tokens, time, steps, tool, each with a dot between it and the next
    let at = edge
    let right = ''
    const items = [tail.tokens ? 'tokens' : '', tail.time ? 'time' : '', tail.steps ? 'steps' : '', tail.tasks ? 'tasks' : '', word ? 'tool' : ''].filter(Boolean)
    items.forEach((item, k) => {
      let w = 0
      if (item === 'tokens') {
        w = textWidth(tail.tokens, 6.2)
        right += `<text x="${at}" y="${y + 11.5}" text-anchor="end" class="sn st">${esc(tail.tokens)}</text>`
      } else if (item === 'time') {
        if (isLive) {
          // the face is 45 wide and draws the seconds alone on its right 14 while under a minute
          const x = at - 45
          right += liveClock(x, y, a.startedAt, 'sc', 'sn st')
          w = isSecondsFace ? 14 : 45
        } else {
          w = textWidth(tail.time, 6.2)
          right += `<text x="${at}" y="${y + 11.5}" text-anchor="end" class="sn st">${tail.time}</text>`
        }
      } else if (item === 'tasks') {
        w = textWidth(tail.tasks, 6.2)
        right += `<text x="${at}" y="${y + 11.5}" text-anchor="end" class="sn st">${esc(tail.tasks)}</text>`
      } else if (item === 'steps') {
        w = textWidth(tail.steps, 6.2)
        right += `<text x="${at}" y="${y + 11.5}" text-anchor="end" class="sn st">${tail.steps}</text>`
      } else {
        w = textWidth(word, 6.2)
        right +=
          (isWordChanged && was.tool ? `<text x="${at}" y="${y + 11.5}" text-anchor="end" class="sn mo w-${was.state}"${delay}>${esc(was.tool)}</text>` : '') +
          `<text x="${at}" y="${y + 11.5}" text-anchor="end" class="sn w-${look}${family ? ` m-${family}` : ''}${isWordChanged ? ' mi' : ''}"${isWordChanged ? delay : ''}>${esc(word)}</text>`
      }
      at -= w
      if (k < items.length - 1) {
        right += `<text x="${at - SEP_W / 2}" y="${y + 11.5}" text-anchor="middle" class="sn st">·</text>`
        at -= SEP_W
      }
    })
    const nameRoom = (lane ? lane.x - 10 : items.length > 0 ? at - 8 : edge) - nameX
    const name = fitStrip(title + (spec ? ` (${spec})` : ''), nameRoom)
    const html =
      backing(y) +
      gutter(y, String(i), 'gu') +
      withStill((anim, cls) => `<rect${classAttr(cls)} x="${GUTTER}" y="${y}" width="${SW}" height="${STRIP_H}" rx="${STRIP_H / 2}" fill="${c}" fill-opacity=".15">${anim}</rect>`, flow) +
      px +
      (LOOK_ICON[look]
        ? `<path d="${LOOK_ICON[look]}" transform="translate(${GUTTER + 5 + indent} ${y + 3}) scale(${10 / 24})" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" class="i-${family ?? look}"/>`
        : withStill((anim, cls) => `<circle cx="${GUTTER + 10 + indent}" cy="${y + STRIP_H / 2}" r="3" fill="${c}"${classAttr([look === 'running' && !isPlain() ? 'sd' : '', cls].filter(Boolean).join(' '))}>${anim}</circle>`, flow)) +
      `<text x="${nameX}" y="${y + 11.5}" class="sn">${nameMarkup(name, title.length, familyOf(a.model))}</text>` +
      (lane ? laneSvg(lane, y, at0?.frac ?? 0, c, laneFace(look, at0)) + (at0 ? laneShare(lane, y, at0.frac) : '') : '') +
      right
    drawnRows.set(a.id, { key: rowKey, html, until })
    rows.push({ key: a.id, html, height: y + STRIP_H, until })
  })
  if (v.hidden.length > 0) {
    const y = rows.length === 0 ? 5 : STRIP_GAP
    const more = plural(v.hidden.length, 'more agent')
    const full = `${more} · ${hiddenText(v.hidden)}`
    const moreText = stripW(full) <= SW - 14 ? full : fitStrip(more, SW - 14)
    rows.push({
      key: '+',
      height: y + STRIP_H,
      until: 0,
      html:
        backing(y) +
        gutter(y, `+${v.hidden.length}`, 'gm') +
        `<rect x="${GUTTER}" y="${y}" width="${SW}" height="${STRIP_H}" rx="${STRIP_H / 2}" fill="#808080" fill-opacity=".14"/>` +
        `<text x="${GUTTER + 10}" y="${y + 11.5}" class="sn st">${esc(moreText)}</text>`,
    })
  }
  return rows
}

// a scheme's colours as the strip's classes; in the stylesheet the light set follows the dark one, so it wins where
// its query holds, and the dim and tool word follow the name they colour over
const schemeCss = (s: Scheme, models: Record<ModelFamily, string>) =>
  `.sb{fill:${s.page}}.sn{fill:${s.ink}}.st{fill:${s.dim}}.gu{color:${s.gutter}}.gm{color:${s.more}}` +
  Object.entries(s.word).map(([state, c]) => `.w-${state}{fill:${c}}.i-${state}{color:${c}}`).join('') +
  // after the states: a row at work or finished says its words in its model's colour
  Object.entries(models).map(([family, c]) => `.m-${family}{fill:${c}}.i-${family}{color:${c}}`).join('')
const STRIP_TWINKLE = `.t0,.t1,.t2,.t3{animation:tw 2.2s ease-in-out infinite}.t1{animation-duration:2.8s;animation-delay:-.7s}.t2{animation-duration:1.9s;animation-delay:-1.3s}.t3{animation-duration:3.3s;animation-delay:-.4s}
@keyframes tw{0%,100%{opacity:1}50%{opacity:.45}}
`
const stripStyle = (twinkle: string) => `<style>.sn{font:400 11.5px 'Anthropic Sans',ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}.sg{font-weight:500;font-variant-numeric:tabular-nums}.lk{font:600 10px 'Anthropic Sans',ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;fill:${INK}}
${schemeCss(SCHEMES.dark, MODEL_WORD.dark)}@media (prefers-color-scheme:light){${schemeCss(SCHEMES.light, MODEL_WORD.light)}}.gu .sn,.gm .sn{fill:currentColor}
.sd{animation:sp 1.1s ease-in-out infinite}@keyframes sp{50%{opacity:.3}}
.mi{animation:mi ${MORPH} ease-out both}@keyframes mi{from{opacity:0;filter:blur(3px)}}
.mo{animation:mo ${MORPH} ease-in both}@keyframes mo{to{opacity:0;filter:blur(3px)}}
${twinkle}${CLOCK_CSS}
${STILL_CSS}@media (prefers-reduced-motion:reduce){.sd,.mi,.mo,.t0,.t1,.t2,.t3{animation:none}.mo{opacity:0}${STILL_REDUCED}}</style>`
export const STRIP_STYLE = stripStyle(STRIP_TWINKLE)
export const STRIP_STILL = stripStyle('')
