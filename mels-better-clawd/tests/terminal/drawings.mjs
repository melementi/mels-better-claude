// The pictures of the conversation (hooks/terminal/drawings.tsx), compiled by compile.cjs and driven with a stand-in engine:
// a disk in memory and a Typst that does as each case says. Where the real Typst is on the PATH, render/draw.typ is tried
// with it too: both themes, a drawing that names no colour, and what a drawing must not reach.
import './home.mjs'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import '../engine.mjs'

const png = (w, h, bytes = 60) => {
  const b = Buffer.alloc(bytes)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b)
  b.writeUInt32BE(w, 16)
  b.writeUInt32BE(h, 20)
  return b.toString('base64')
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
async function test(name, body) {
  try {
    await body()
    console.log(`ok   ${name}`)
  } catch (err) {
    failed++
    console.log(`FAIL ${name}\n     ${err.message}`)
  }
}
const is = (got, want, what = '') => {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what} got ${JSON.stringify(got)?.slice(0, 300)}, want ${JSON.stringify(want)?.slice(0, 300)}`)
}

// typst: (argv, init) => { exitCode, stderr, png, ms }
async function boot({ typst = () => ({}), env = {}, root = '/plugin', commands = [], files = {}, cell, isLinked = false } = {}) {
  const mod = await import(`../built/terminal/drawings.mjs?n=${Math.random()}`)
  const disk = new Map(Object.entries({ '/bin/typst': 'x', '/proc/self': 'x', [`${root}/render/draw.typ`]: 'DRAW', [`${root}/render/image.typ`]: 'IMAGE', ...files }))
  const vars = { PATH: '/bin', HOME: '/home/me', TERM: 'xterm-256color', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1', ...env }
  const runs = []
  let [drawn, atOnce, most] = [0, 0, 0]
  const sizeOf = v => (typeof v === 'object' ? Buffer.from(v.base64, 'base64').length : v.length)
  const need = p => {
    if (!disk.has(p)) throw new Error('ENOENT')
    return disk.get(p)
  }
  const $ = {
    __get: async () => drawn,
    __update: async (_, fn) => void (drawn = fn(drawn)),
    plugin: { root, name: 'mels-better-clawd' },
    env: { get: async n => vars[n] },
    clock: {
      now: async () => Date.now(),
      sleep: ms => sleep(ms / 10),
      after: (ms, fn) => void setTimeout(fn, ms / 10),
    },
    command: { list: async () => commands },
    state: { get: async () => ({ value: cell }) },
    ui: { resolve: () => ({ Box: 'Box', Text: 'Text', Image: 'Image', Markdown: 'Markdown' }), log: () => {} },
    fs: {
      exists: async p => disk.has(p),
      read: async (p, o) => (o?.as === 'bytes' ? { base64: need(p).base64 } : need(p)),
      write: async (p, v) => void disk.set(p, v),
      remove: async p => void disk.delete(p),
      rename: async (a, b) => (disk.set(b, need(a)), disk.delete(a)),
      copy: async (a, b) => void disk.set(b, need(a)),
      // a folder is there once the mod has made it
      stat: async p => (/mels-better-clawd(\/empty)?$/.test(p) ? { kind: 'dir', size: 0, mtimeMs: 5, isLink: isLinked } : { kind: 'file', size: sizeOf(need(p)), mtimeMs: 5, isLink: false }),
      list: async d => [...disk.keys()].filter(p => p.startsWith(`${d}/`) && !p.slice(d.length + 1).includes('/')).map(p => ({ name: p.slice(d.length + 1), kind: 'file', size: 1, mtimeMs: Date.now(), isLink: false })),
    },
    process: {
      run: async (argv, init) => {
        if (!argv.includes('compile')) return { exitCode: 0, stdout: '', stderr: '' }
        runs.push({ argv, init, files: [...disk.keys()] })
        most = Math.max(most, ++atOnce)
        const r = typst(argv, init) ?? {}
        await sleep(r.ms ?? 0)
        atOnce--
        if (r.throws) throw new Error('timed out')
        if (!r.exitCode) disk.set(argv.at(-1), { base64: r.png ?? png(660, 360) })
        return { exitCode: r.exitCode ?? 0, stdout: '', stderr: r.stderr ?? '' }
      },
    },
  }
  const next = async () => ({ type: 'engine', ref: 1 })
  const base = { surface: 'terminal', requestId: 'r', viewport: { columns: 120, rows: 50, isFullscreen: true } }
  return {
    disk, runs,
    most: () => most,
    drawn: () => drawn,
    fence: (source, props = {}, beneath = next) => mod.drawCodeBlock($, { ...base, component: 'CodeBlock', props: { language: 'typst', isClosed: true, source, ...props } }, beneath),
    reply: (text, props = {}, beneath = next) => mod.drawReplyImages($, { ...base, component: 'AssistantMessage', props: { text, isFirstOfReply: true, ...props } }, beneath),
    result: (tool, output, props = {}) => mod.drawResultImages($, { ...base, component: 'ToolResult', props: { tool, output, isErrored: false, ...props } }, next),
    group: (calls, props = {}, view = {}) => mod.drawGroupImages($, { ...base, viewport: { ...base.viewport, ...view }, component: 'ToolGroup', props: { calls, isActive: false, isExpanded: false, ...props } }, next),
    can: () => mod.canDraw($),
  }
}
const ENGINE = { type: 'engine', ref: 1 }
const found = (n, type) => (n === null || typeof n !== 'object' ? [] : Array.isArray(n) ? n.flatMap(x => found(x, type)) : [...(n.type === type ? [n] : []), ...found(n.children ?? [], type)])
const said = n => found(n, 'Text').map(t => t.children.flat().join('')).join('|')

await test('a closed fence is a picture in whole cells, made once and kept', async () => {
  const s = await boot()
  const a = await s.fence('#rect[a]')
  is([a.type, a.props.columns, a.props.rows], ['Image', 33, 9])
  await s.fence('#rect[a]')
  is(s.runs.length, 1, 'runs')
  is([...s.disk.keys()].filter(p => /^\/home\/me\/\.cache\/mels-better-clawd\/[0-9a-f]{32}\.png$/.test(p)).length, 1, 'kept')
})
await test('an open fence is an empty box; other languages and an empty md fence are the engine\'s', async () => {
  const s = await boot()
  const open = await s.fence('', { isClosed: false })
  is([open.type, open.children.length], ['Box', 0])
  is(await s.fence('ls', { language: 'bash' }), ENGINE)
  is(await s.fence(' ', { language: 'md' }), ENGINE)
  is(s.runs.length, 0, 'runs')
})
await test('a markdown fence is drawn as markdown in a frame, without control characters', async () => {
  const s = await boot()
  const box = await s.fence('# A\x1b[2J\n- b', { language: 'markdown' })
  is([box.props.borderStyle, found(box, 'Markdown')[0].props.text], ['round', '# A[2J\n- b'])
})
await test('the source goes in by standard input, the root is empty and nothing is on the web', async () => {
  const s = await boot()
  await s.fence('#read("/etc/passwd") "quoted"')
  const [{ argv, init }] = s.runs
  is(argv.some(a => a.includes('passwd')), false, 'argv')
  is(init.stdin.includes('#show-drawing("#read(\\"/etc/passwd\\") \\"quoted\\"")'), true, 'stdin')
  is(argv[argv.indexOf('--root') + 1], '/home/me/.cache/mels-better-clawd/empty')
  is([init.env.HTTPS_PROXY, init.timeoutMs, argv[2].startsWith('ulimit -d 4194304')], ['http://127.0.0.1:9', 20000, true])
})
await test('a failure shows the source and one clean line; a timeout too', async () => {
  const bad = await boot({ typst: () => ({ exitCode: 1, stderr: '<stdin>:75:9: error: unknown \x1b[31mvariable: x\n' }) })
  const a = await bad.fence('#x')
  is([a.children[0], said(a)], [ENGINE, 'Not drawn: unknown  [31mvariable: x'])
  const none = await boot({ typst: () => ({ throws: true }) })
  is(said(await none.fence('#x')).includes('did not start'), true)
  // 21 s pass while it runs; a minute later it is not run again, where one that did not start is
  const { now } = Date
  let late = 0
  Date.now = () => now() + late
  try {
    const slow = await boot({ typst: () => ((late += 21_000), { throws: true }) })
    is(said(await slow.fence('#x')).includes('20 seconds'), true)
    late += 61_000
    await slow.fence('#x')
    await none.fence('#x')
    is([slow.runs.length, none.runs.length], [1, 2], 'runs')
  } finally {
    Date.now = now
  }
})
await test('a slow drawing leaves a line, then asks for one redraw; never more than two run at once', async () => {
  const s = await boot({ typst: () => ({ ms: 250 }) })
  const first = await Promise.all([1, 2, 3, 4].map(n => s.fence(`#rect[${n}]`)))
  is(first.map(said), ['Drawing…', 'Drawing…', 'Drawing…', 'Drawing…'])
  await sleep(700)
  is(s.most(), 2, 'at once')
  is(s.drawn() >= 1 && s.drawn() <= 2, true, 'redraws')
  is((await s.fence('#rect[3]')).type, 'Image')
  is(s.runs.length, 4, 'runs')
})
await test('another theme, width or cell is another picture', async () => {
  const s = await boot({ cell: { width: 9, height: 18 } })
  await s.fence('#rect[a]')
  const page = s.runs[0].init.stdin
  is(page.includes('true, rgb("#1f1f1f"), rgb("#f0f0f0")'), true, 'dark')
  is(s.runs[0].argv[s.runs[0].argv.indexOf('--ppi') + 1], '98.182')
})
await test('a picture past 2 MiB is made again with fewer pixels, in the same cells', async () => {
  const s = await boot({ typst: argv => (Number(argv[argv.indexOf('--ppi') + 1]) > 200 ? { png: png(660, 360, 3 << 20) } : { png: png(330, 180) }) })
  const a = await s.fence('#rect[a]')
  is([a.type, a.props.columns, a.props.rows, s.runs.length], ['Image', 33, 9, 2])
})
await test('without Typst, in another terminal, or while the add-on draws, the engine\'s own stands', async () => {
  const elsewhere = await boot({ env: { PATH: '/none:.' }, files: { '/usr/local/bin/typst': 'x' } })
  is((await elsewhere.fence('#x')).type, 'Image', 'a usual folder')
  const none = await boot({ env: { PATH: '', HOME: '/h' } })
  none.disk.delete('/bin/typst')
  is(await none.fence('#x'), ENGINE, 'no typst')
  is(await none.can(), false)
  const plain = await boot({ env: { CLAUDE_CODE_FORCE_TERMINAL_IMAGES: undefined } })
  is(await plain.fence('#x'), ENGINE, 'no pictures')
  const addOn = await boot({ commands: [{ name: 'iui', plugin: 'mels-intelligent-ui@mel-mods' }] })
  is([await addOn.fence('#x'), await addOn.reply('![a](/a.png)'), await addOn.can()], [ENGINE, ENGINE, false], 'add-on')
  is(await (await boot()).can(), true)
})
await test('images a reply names stand under its text; missing files, summaries and folded rows change nothing', async () => {
  const s = await boot({ files: { '/a b.png': { base64: png(320, 180) }, '/c.jpg': { base64: 'AAAA' } } })
  const tree = await s.reply('Look: ![The\u202e plan](/a b.png) ![x](/gone.png) ![y](/c.jpg)')
  is(tree.children[0], ENGINE)
  is(found(tree, 'Image').map(i => [i.props.alt, i.props.columns, i.props.rows]), [['The  plan', 32, 9], ['y', 33, 9]])
  is(s.runs.length, 1, 'only the JPEG goes through Typst')
  is(s.runs[0].files.some(f => /\/root-\w+\/image\.jpg$/.test(f)), true, 'a copy in a root of its own')
  is([...s.disk.keys()].some(f => f.includes('/root-')), false, 'root removed')
  is(await s.reply('![x](/gone.png)'), ENGINE)
  is(await s.reply('![x](/a b.png)', { isSummary: true }), ENGINE)
  const folded = { type: 'Box', props: {}, children: [] }
  is(await s.reply('![x](/a b.png)', {}, async () => folded), folded)
})
await test('a file past 20 MB is named, not shown', async () => {
  const s = await boot({ files: { '/big.webp': { length: 0, base64: Buffer.alloc((20 << 20) + 1).toString('base64') } } })
  is(said(await s.reply('![x](/big.webp)')), 'Image not shown: the image is larger than 20 MB')
})
await test('images Claude read are small, under the row or the folded line, and not where Claude Code shows them', async () => {
  const read = { type: 'image', file: { base64: png(1600, 900), type: 'image/png' } }
  const s = await boot({ files: { '/x.svg': '<svg/>' } })
  is(found(await s.result('Read', read), 'Image').map(i => i.props.rows), [10])
  is(await s.result('Read', read, { isErrored: true }), ENGINE)
  is(await s.result('Bash', read), ENGINE)
  const calls = [{ tool: 'Read', output: read }, { tool: 'Read', output: { type: 'text', file: { filePath: '/x.svg' } } }, { tool: 'Grep', output: read }]
  is(found(await s.group(calls), 'Image').length, 2)
  is(await s.group(calls, { isActive: true }), ENGINE)
  const kitty = await boot({ env: { TERM: 'xterm-kitty' }, files: { '/x.svg': '<svg/>' } })
  is(found(await kitty.group(calls), 'Image').length, 1, 'the SVG alone')
  is(found(await kitty.group(calls, {}, { isFullscreen: false }), 'Image').length, 2, 'main screen')
})
await test('files Claude sends show, a network share is never looked at', async () => {
  const s = await boot({ files: { '/out/chart.png': { base64: png(320, 180) }, '//srv/x.png': { base64: png(1, 1) } } })
  const tree = await s.result('SendUserFile', { attachments: [{ path: '/out/chart.png' }, { path: '//srv/x.png' }, { path: '/out/a.zip' }] })
  is(found(tree, 'Image').map(i => i.props.alt), ['chart.png'])
})
await test('on Windows no shell runs, and Typst goes by its full path', async () => {
  const s = await boot({ root: 'C:\\plugin', env: { PATH: '.;C:\\tools', LOCALAPPDATA: 'C:\\Local' }, files: { 'C:\\tools/typst.exe': 'x' } })
  is((await s.fence('#x')).type, 'Image')
  is(s.runs[0].argv.slice(0, 2), ['C:\\tools/typst.exe', 'compile'])
  const linked = await boot({ root: 'C:\\plugin', isLinked: true, env: { PATH: 'C:\\tools', LOCALAPPDATA: 'C:\\Local' }, files: { 'C:\\tools/typst.exe': 'x' } })
  is(await linked.fence('#x'), ENGINE, 'a folder that is a link is not used')
})

// ---- The page itself, with the real Typst

const here = path.dirname(fileURLToPath(import.meta.url))
const render = path.join(here, '../../render')
if (spawnSync('typst', ['--version']).status !== 0) console.log('skip the page itself: no typst on the PATH')
else {
  const dir = mkdtempSync(path.join(tmpdir(), 'drawings-'))
  const draw = (source, isDark = true) => {
    const [bg, fg] = isDark ? ['#1f1f1f', '#f0f0f0'] : ['#f7f7f5', '#1a1a1a']
    const page = `#let (room-w, room-h, cell-h, is-dark, bg, fg) = (660pt, 330pt, 13.2pt, ${isDark}, rgb("${bg}"), rgb("${fg}"))\n${readFileSync(path.join(render, 'draw.typ'), 'utf8')}\n#show-drawing("${source.replace(/[\\"]/g, '\\$&')}")\n`
    const none = 'http://127.0.0.1:9'
    const env = { ...process.env, HTTPS_PROXY: none, HTTP_PROXY: none, ALL_PROXY: none, NO_PROXY: '' }
    const out = path.join(dir, 'a.svg')
    rmSync(out, { force: true })
    const r = spawnSync('typst', ['compile', '--root', dir, '--package-path', path.join(render, 'packages'), '--package-cache-path', path.join(dir, 'none'), '--diagnostic-format', 'short', '-', out], { input: page, encoding: 'utf8', env })
    return { ok: r.status === 0, err: r.stderr.split('\n').find(l => l.includes('error: ')) ?? '', svg: existsSync(out) ? readFileSync(out, 'utf8') : '' }
  }
  const FLOW = '#import "@preview/fletcher:0.5.8" as fletcher: diagram, node, edge\n#diagram(node-stroke: 1pt, node((0,0), [a]), node((1,0), [b]), edge("->", [c]))'
  const PLOT = '#import "@preview/cetz:0.5.2"\n#import "@preview/cetz-plot:0.1.4": plot\n#cetz.canvas({ plot.plot(size: (6, 3), { plot.add(((0, 1), (2, 3)), label: [x]) }) })'
  for (const [name, source] of [['flow', FLOW], ['plot', PLOT], ['shapes', '#rect[a] #circle(radius: 3pt) #line(length: 9pt) #table([a])']]) {
    for (const isDark of [true, false]) {
      await test(`the ${name} names no colour and has none of paper on the ${isDark ? 'dark' : 'light'} theme`, async () => {
        const { ok, err, svg } = draw(source, isDark)
        is([ok, err], [true, ''])
        is([/"#000000"/.test(svg), /"#ffffff/.test(svg)], [false, false])
        is(svg.includes(isDark ? '#f0f0f0' : '#1a1a1a'), true, 'the text colour')
      })
    }
  }
  await test('a drawing cannot read files, leave its root, load other packages or set the page', async () => {
    const no = [['#read("/etc/passwd")', 'not found'], ['#read("../x")', 'escape'], ['#import "@preview/tablex:0.0.9": *', 'download'], ['#rect[#set page(width: 3cm)]', 'not allowed']]
    for (const [source, why] of no) {
      const { ok, err } = draw(source)
      is([source, ok, err.includes(why)], [source, false, true], err)
    }
    is(draw('a #pagebreak() b').ok, true, 'a page break is left out')
  })
  await test('a drawing too large is made smaller, to whole cells inside the room', async () => {
    const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(draw('#rect(width: 90cm, height: 40cm)').svg)
    is([w <= 660.01, h <= 330.01, Math.abs(w / 6.6 - Math.round(w / 6.6)) < 0.01, Math.abs(h / 13.2 - Math.round(h / 13.2)) < 0.01], [true, true, true, true], `${w} ${h}`)
  })
  rmSync(dir, { recursive: true, force: true })
}
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
