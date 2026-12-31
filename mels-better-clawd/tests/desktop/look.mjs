// draws the band for a browser, as the desktop lays it out: node -r ./b64-polyfill.cjs look.mjs writes look.html
import fs from 'node:fs'
import { boot } from '../engine.mjs'
const SAID = {
  job: { title: 'Progress bars rework', now: 'Drawing the lanes and testing both screens' },
  steps: ['Read the mod', 'Write the parser', 'Build the new bars', 'Test both screens', 'Review the code', 'Deploy it', 'Update the docs'],
  agents: { 'fix: parser': ['Parser fixes', 95], 'fix: settings page': ['Settings page fixes', 160], 'fix: page wiring': ['Page wiring', 40], 'review: parser again': ['Second look at the parser', 210] },
}
globalThis.SCOUT = req => {
  const b = JSON.parse(req.prompt)
  if (b.this === undefined) return JSON.stringify(SAID.job)
  const [title, seconds] = SAID.agents[b.this.task] ?? ['', 90 + 40 * SAID.steps.indexOf(b.this)]
  return JSON.stringify({ title, seconds })
}
const settle = () => new Promise(r => setTimeout(r, 5))
const wait = async (E, s) => { for (let i = 0; i < s; i++) { E.tick(1000); await E.everyTick(); if (i % 5 === 0) await settle() } }
const items = (n, names) => names.map((content, i) => ({ content, status: i < n ? 'completed' : i === n ? 'in_progress' : 'pending' }))
const NAMES = SAID.steps

async function busy() {
  const E = await boot('./built/register.mjs')
  await E.sessionStart(); await E.turnStart()
  await E.updatePlan({ scope: 'first_task', intro: 'I will rework the progress bars and deploy them.', items: items(0, NAMES) })
  await wait(E, 60); await E.updatePlan({ advance: true }); await wait(E, 110); await E.updatePlan({ advance: true })
  await E.spawn('a1', 'fix: parser', undefined, 'claude-opus-5-6')
  await wait(E, 40)
  await E.spawn('a2', 'fix: settings page', undefined, 'claude-opus-5-6'); await E.spawn('a3', 'fix: page wiring', undefined, 'claude-sonnet-5-6'); await E.spawn('a4', 'review: parser again', undefined, 'claude-haiku-5-5')
  for (const a of ['a1', 'a2', 'a3', 'a4']) for (const t of ['Read', 'Bash', 'Edit']) await E.agentTool(a, t)
  await wait(E, 70); await E.turnComplete('a1'); await wait(E, 2)
  return E
}
async function batch() {
  const E = await boot('./built/register.mjs')
  await E.sessionStart(); await E.turnStart()
  for (const [i, d] of Object.keys(SAID.agents).entries()) await E.spawn(`b${i}`, d, undefined, ['claude-opus-5-6', 'claude-sonnet-5-6'][i % 2])
  await wait(E, 45); await E.turnComplete('b0', 'error'); await wait(E, 3)
  return E
}
async function ended() {
  const E = await boot('./built/register.mjs')
  await E.sessionStart(); await E.turnStart()
  await E.updatePlan({ intro: 'Tidy the notes', items: items(1, ['Read', 'Write', 'Tell']) }); await wait(E, 95)
  await E.updatePlan({ items: items(3, ['Read', 'Write', 'Tell']) })
  return E
}
async function asking() {
  const E = await boot('./built/register.mjs')
  await E.sessionStart(); await E.turnStart()
  await E.updatePlan({ intro: 'Pick a design', items: items(1, NAMES.slice(0, 4)) }); await wait(E, 50)
  await E.stop('Which one?')
  return E
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const px = v => (typeof v === 'number' ? `${v * 8}px` : v)
function dom(n) {
  if (n === null || n === undefined || n === false) return ''
  if (Array.isArray(n)) return n.map(dom).join('')
  if (typeof n !== 'object') return esc(n)
  const p = n.props, kids = () => dom(n.children)
  // as the desktop: cut at the box's edge, and a drawing with a hover layer in a frame
  if (n.type === 'Svg' && p.isInteractive) return `<iframe sandbox="" srcdoc="${esc(p.source)}" style="display:block;border:0;max-width:100%;width:${p.width}px;height:${p.height}px"></iframe>`
  if (n.type === 'Svg') return `<img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(p.source)}" width="${p.width}" height="${p.height}" style="display:block;max-width:100%">`
  if (n.type === 'Text') return `<span style="${p.color ? `color:${p.color};` : ''}${p.dimColor ? 'opacity:.6;' : ''}white-space:pre;overflow:hidden;text-overflow:ellipsis;min-width:0">${kids()}</span>`
  if (n.type === 'Button') return `<button style="all:unset;font:inherit;padding:0 6px;opacity:.6;white-space:pre;overflow:hidden;text-overflow:ellipsis;max-width:100%;box-sizing:border-box">${esc(p.label)}</button>`
  if (p.display === 'none') return ''
  const abs = p.position === 'absolute' ? `position:absolute;${['top', 'left', 'right', 'bottom'].map(k => (p[k] === undefined ? '' : `${k}:0;`)).join('')}` : 'position:relative;'
  return `<div style="display:flex;min-width:0;${abs}flex-direction:${p.flexDirection ?? 'row'};gap:${px(p.gap ?? 0)};${p.flexGrow ? 'flex-grow:1;' : ''}${p.flexShrink === 0 ? 'flex-shrink:0;' : ''}${p.width ? `width:${px(p.width)};` : ''}align-items:${p.alignItems ?? 'stretch'};justify-content:${p.justifyContent ?? 'flex-start'}">${kids()}</div>`
}
let html = ''
// a band as the desktop has it: whole columns of 8.4 px, and most of one more
const bandPx = cols => Math.round((cols + 0.9) * 8.4)
const IS_LIGHT = process.env.LIGHT === '1'
if (IS_LIGHT) globalThis.THEME = 'light'
for (const [name, make] of Object.entries({ busy, batch, ended, asking })) {
  const E = await make()
  for (const cols of name === 'busy' ? [84, 130, 50] : [84]) html += `<h4>${name}, desktop ${bandPx(cols)} px</h4><div class="d" style="width:${bandPx(cols)}px">${dom(await E.tree('desktop', cols))}</div>`
}
fs.writeFileSync('look.html', `<!doctype html><html style="color-scheme:${IS_LIGHT ? 'light' : 'dark'}"><head><meta charset="utf-8"><style>body{background:${IS_LIGHT ? '#fff' : '#1f1e1d'};color:${IS_LIGHT ? '#222' : '#eee'};padding:10px}h4{font:11px sans-serif;opacity:.5;margin:14px 0 4px}.d{font:13px 'Segoe UI',system-ui,sans-serif;outline:1px dashed #8883}</style></head><body>${html}</body></html>`)
