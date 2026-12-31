// each audit claim replayed through the real hooks; holds = the behaviour the audit describes happened. The claims about
// shared code are in shared/scenario-cases.mjs; these read the desktop's pictures
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { boot, S, st } from '../engine.mjs'
import shared, { GONE } from '../shared/scenario-cases.mjs'

const file = process.argv[2] ?? './built/register.mjs'
const three = () => [S('One', st('A', 'active'), 'B'), S('Two', 'C')]
const create = (E, id = 't', stages = three(), title = 'Task') => E.call({ id, title, stages })
const res = r => r.deny ?? r.result

const T = {
  ...shared,
  async T03(E) {
    await create(E)
    await E.call({ id: 't', next: true })
    await E.call({ id: 't', next: true })
    const a = (await E.view('t')).alt
    await E.call({ id: 't', stages: [S('One', st('A', 'done'), st('B', 'done')), S('Two', st('C', 'active'), 'D')] })
    const b = (await E.view('t')).alt
    return { observed: `${a.match(/\d+%/)} → ${b.match(/\d+%/)}; ${E.steps('t')}`, holds: a.includes('67%') && b.includes('50%') }
  },
  async T22(E) {
    await create(E)
    await E.call({ id: 't', state: 'done' })
    const a = `${E.bar('t').state} ${(await E.view('t')).alt}`
    await E.call({ id: 't' })
    const b = `${E.bar('t').state} ${(await E.view('t')).alt}`
    return { observed: `${a} → ${b}`, holds: a.startsWith('done') && b.startsWith('running') && b.includes('0%') }
  },
  async T27(E) {
    await E.call({ id: 't', title: 'Task', stages: [{ name: 'One', steps: [{ title: 'A', status: 'active', substeps: [{ title: 'x', status: 'pending' }] }, { title: 'B', status: 'pending' }] }] })
    await E.call({ id: 't', done: ['x'] })
    const sub = E.bar('t').stages[0].steps[0].substeps[0].status
    const drawn = (await E.view('t')).source.includes('>x<')
    return { observed: `substep x: ${sub}; drawn anywhere: ${drawn}`, holds: sub === 'pending' }
  },
}

const only = process.argv[3]
const out = []
for (const [id, fn] of Object.entries(T).sort(([a], [b]) => (a < b ? -1 : 1))) {
  if (only && !id.startsWith(only)) continue
  const E = await boot(file)
  try {
    out.push({ id, ...(await fn(E)) })
  } catch (err) {
    out.push({ id, holds: false, observed: 'THREW ' + (err?.stack ?? err) })
  }
}
for (const r of out) console.log(`${r.holds ? 'HOLDS ' : GONE[r.id] ? 'GONE  ' : 'NO    '} ${r.id.padEnd(32)} ${r.holds || !GONE[r.id] ? r.observed : GONE[r.id]}`)
// next to the build that was loaded, resolved as boot resolves it, so a file:/// URL works and any cwd does
fs.writeFileSync(fileURLToPath(new URL(file, new URL('../engine.mjs', import.meta.url))).replace(/\.mjs$/, '') + '.results.json', JSON.stringify(out, null, 2))
