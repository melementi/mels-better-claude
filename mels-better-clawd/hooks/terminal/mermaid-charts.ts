// Sequence diagrams, and the charts: xychart and pie, both as bars that go across, a row for each value, which fits
// any width and shows the number. Pure: no engine import.
import { columnsOf } from '../shared/columns'
import { Canvas, dataRole, wrap } from './mermaid-canvas'
import type { Span } from './mermaid-canvas'
import { clean } from './mermaid-parse'

type Message = { from: number; to: number; text: string; isDotted: boolean; tip: string }

export function drawSequence(lines: string[], labelWidth: number): Span[][] | null {
  const ids: string[] = [], names: string[] = []
  const see = (id: string, name?: string) => {
    let i = ids.indexOf(id)
    if (i < 0) i = ids.push(id) - 1, (names[i] = id)
    if (name !== undefined) names[i] = clean(name)
    return i
  }
  const messages: Message[] = []
  for (const line of lines) {
    let m
    if ((m = /^(?:participant|actor)\s+([\p{L}\p{N}_]+)(?:\s+as\s+(.+))?$/u.exec(line))) see(m[1]!, m[2])
    else if ((m = /^([\p{L}\p{N}_]+)\s*(--?)(>>|>|\)|x)\s*[+-]?\s*([\p{L}\p{N}_]+)\s*:(.*)$/u.exec(line)))
      messages.push({ from: see(m[1]!), to: see(m[4]!), text: clean(m[5]!), isDotted: m[2] === '--', tip: m[3]! })
    // notes, loops and the like are not drawn yet; a `;` would begin another message
    else if (!/^(activate|deactivate)\s+[\p{L}\p{N}_]+$/u.test(line)) return null
  }
  if (lines.some(line => line.includes(';'))) return null
  if (!ids.length || ids.length > 8 || !messages.length || messages.length > 60) return null
  const heads = names.map(n => wrap(n, labelWidth))
  const widths = heads.map(h => Math.max(...h.map(columnsOf)) + 4)
  const at = [Math.floor(widths[0]! / 2)]
  for (let i = 1; i < ids.length; i++) {
    let need = Math.ceil(widths[i - 1]! / 2) + Math.ceil(widths[i]! / 2) + 1
    for (const msg of messages) {
      const room = Math.min(columnsOf(msg.text), labelWidth)
      if (msg.from === msg.to && msg.from === i - 1) need = Math.max(need, room + 7)
      else if (Math.max(msg.from, msg.to) === i && Math.abs(msg.from - msg.to) === 1) need = Math.max(need, room + 4)
    }
    at[i] = at[i - 1]! + need
  }
  const texts = messages.map(msg => wrap(msg.text, msg.from === msg.to ? labelWidth : Math.min(labelWidth * 2, Math.abs(at[msg.to]! - at[msg.from]!) - 3)))
  const headH = Math.max(...heads.map(h => h.length)) + 2
  const height = headH + messages.reduce((n, msg, i) => n + (msg.from === msg.to ? Math.max(2, texts[i]!.length) : texts[i]!.length + 1), 0) + 1
  const width = Math.max(at[at.length - 1]! + Math.ceil(widths[widths.length - 1]! / 2), ...messages.map((msg, i) => (msg.from === msg.to ? at[msg.from]! + 5 + Math.max(...texts[i]!.map(columnsOf)) : 0)))
  if (width > 400) return null
  const cv = new Canvas(width, height)
  // lifelines and messages are lines of their own owners, so that one passing another shows no join
  ids.forEach((_, i) => {
    const w = widths[i]!, x = at[i]! - Math.floor(w / 2)
    cv.line(x, 0, x + w - 1, 0), cv.line(x, headH - 1, x + w - 1, headH - 1)
    cv.line(x, 0, x, headH - 1), cv.line(x + w - 1, 0, x + w - 1, headH - 1)
    heads[i]!.forEach((t, j) => cv.put(x + Math.floor((w - columnsOf(t)) / 2), 1 + j, t, 'label'))
    cv.line(at[i]!, headH - 1, at[i]!, height - 1, { owner: i })
  })
  let y = headH
  messages.forEach((msg, i) => {
    const a = at[msg.from]!, b = at[msg.to]!
    const text = texts[i]!
    const o = { owner: ids.length + i, isDotted: msg.isDotted }
    const tip = (glyph: string) => (msg.tip === 'x' ? 'x' : msg.tip === '>' ? null : glyph)
    if (a === b) {
      cv.line(a, y, a + 3, y, o), cv.line(a + 3, y, a + 3, y + 1, o), cv.line(a + (tip('◄') ? 1 : 0), y + 1, a + 3, y + 1, o)
      const head = tip('◄')
      if (head) cv.put(a + 1, y + 1, head, 'frame')
      text.forEach((t, j) => cv.put(a + 5, y + j, t, 'edgeLabel'))
      y += Math.max(2, text.length)
    } else {
      text.forEach((t, j) => cv.put(Math.min(a, b) + Math.max(1, Math.floor((Math.abs(b - a) - columnsOf(t) + 1) / 2)), y + j, t, 'edgeLabel'))
      y += text.length
      const head = tip(b > a ? '►' : '◄')
      const end = head ? b - Math.sign(b - a) : b
      cv.line(a, y, end, y, o)
      if (head) cv.put(end, y, head, 'frame')
      y++
    }
  })
  return cv.rows()
}

const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']
const pad = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - columnsOf(s)))
const bar = (units: number) => '█'.repeat(units >> 3) + EIGHTHS[units & 7]

// a name on one row
const flat1 = (s: string) => clean(s).replace(/\s*\n\s*/g, ' ')

type Row = { name: string; units: number; value: string; series: number; isPoint: boolean }

// names, an upright axis, a bar and its number; `room` columns stand for the whole range
function bars(title: string, rows: Row[], nameW: number, room: number, columns: number): Span[][] {
  const out: Span[][] = title ? wrap(title, columns).map(t => [{ text: t, role: 'label' }]) : []
  for (const r of rows) {
    const mark = r.isPoint ? ' '.repeat(Math.max(0, Math.round(r.units / 8) - 1)) + '*' : bar(r.units)
    out.push([
      { text: pad(r.name ? wrap(r.name, nameW)[0]! : '', nameW), role: 'label' },
      { text: ' │', role: 'axis' },
      { text: pad(mark, room), role: dataRole(r.series) },
      { text: ` ${r.value}`, role: 'label' },
    ])
  }
  return out
}

export function drawXyChart(lines: string[], columns: number): Span[][] | null {
  let title = '', axis = '', across = '', names: string[] | null = null, range: [number, number] | null = null
  const series: { name: string; isPoint: boolean; values: number[] }[] = []
  const list = (s: string) => (s.match(/"[^"]*"|[^,]+/g) ?? []).map(flat1)
  for (const line of lines) {
    let m
    if ((m = /^title\s+(.+)$/.exec(line))) title = clean(m[1]!)
    else if ((m = /^x-axis\s+(?:("[^"]*"|[\w-]+)\s+)?\[(.*)\]$/.exec(line))) (across = flat1(m[1] ?? '')), (names = list(m[2]!))
    else if ((m = /^y-axis(?:\s+("[^"]*"|[^\s\d"-][^\s]*))?(?:\s+(-?[\d.]+)\s*-->\s*(-?[\d.]+))?$/.exec(line))) {
      axis = clean(m[1] ?? '')
      if (m[2] !== undefined) range = [Number(m[2]), Number(m[3])]
    } else if ((m = /^(bar|line)\s+(?:("[^"]*"|[\w-]+)\s+)?\[(.*)\]$/.exec(line))) series.push({ name: flat1(m[2] ?? ''), isPoint: m[1] === 'line', values: list(m[3]!).map(v => (v === '' ? NaN : Number(v))) })
    else return null
  }
  const count = series[0]?.values.length ?? 0
  if (!count || count > 40 || series.length > 6 || series.some(s => s.values.length !== count || s.values.some(v => !Number.isFinite(v) || v < 0))) return null
  if ((names && names.length !== count) || (range && !(range[1] > range[0]))) return null
  const labels = names ?? Array.from({ length: count }, (_, i) => String(i + 1))
  const flat = series.flatMap(s => s.values)
  // a value outside the range given would be cut off, so the range grows to hold it
  const min = Math.min(range?.[0] ?? 0, ...flat), max = Math.max(range?.[1] ?? 0, ...flat, min + 1)
  const nameW = Math.max(...labels.map(columnsOf))
  const room = Math.min(60, columns - nameW - Math.max(...flat.map(v => String(v).length)) - 3)
  if (nameW > 24 || room < 10) return null
  const rows = labels.flatMap((name, i) => series.map((s, k) => ({ name: k ? '' : name, units: Math.round(((s.values[i]! - min) / (max - min)) * room * 8), value: String(s.values[i]), series: k, isPoint: s.isPoint })))
  const out: Span[][] = title ? wrap(title, columns).map(t => [{ text: t, role: 'label' }]) : []
  // which colour is which: only where the source names them
  if (series.some(s => s.name)) out.push(series.flatMap((s, k): Span[] => [{ text: `${k ? '  ' : ''}${s.isPoint ? '*' : '█'} `, role: dataRole(k) }, { text: s.name || String(k + 1), role: 'label' }]))
  if (across) out.push([{ text: across, role: 'axis' }])
  out.push(...bars('', rows, nameW, room, columns))
  const ends = pad(String(min), room - String(max).length) + max
  out.push([{ text: `${' '.repeat(nameW)} └${'─'.repeat(room)}`, role: 'axis' }])
  out.push([{ text: `${' '.repeat(nameW + 2)}${ends}`, role: 'axis' }])
  if (axis) out.push(...wrap(axis, columns).map(t => [{ text: t, role: 'axis' as const }]))
  return out
}

export function drawPie(head: string, lines: string[], columns: number): Span[][] | null {
  let title = /\btitle\s+(.+)$/.exec(head)?.[1] ?? ''
  const slices: { name: string; value: number; raw: string }[] = []
  for (const line of lines) {
    let m
    if ((m = /^title\s+(.+)$/.exec(line))) title = m[1]!
    else if ((m = /^"([^"]*)"\s*:\s*(\d+(?:\.\d+)?)$/.exec(line))) slices.push({ name: flat1(m[1]!), value: Number(m[2]), raw: m[2]! })
    else return null
  }
  const total = slices.reduce((n, s) => n + s.value, 0)
  if (!slices.length || slices.length > 20 || !(total > 0)) return null
  const values = slices.map(s => `${s.raw} (${Math.round((s.value / total) * 100)}%)`)
  const nameW = Math.max(...slices.map(s => columnsOf(s.name)))
  const room = Math.min(40, columns - nameW - Math.max(...values.map(columnsOf)) - 3)
  if (nameW > 24 || room < 10) return null
  const most = Math.max(...slices.map(s => s.value))
  return bars(clean(title), slices.map((s, i) => ({ name: s.name, units: Math.round((s.value / most) * room * 8), value: values[i]!, series: i, isPoint: false })), nameW, room, columns)
}
