// the audit's cases after the fixes: each check states the behaviour the mod should have now. The cases that use only
// shared code are in shared/regress-cases.mjs
import { boot, S, st } from './engine.mjs'
import { file, EXPECTED_STAYS_WIDTHS, three, create, withMachine, pct, labelOf, FIG, unpadded, stateOf, wordsIn, hasFigure, toRgb, luminance, contrast, over, walkAll, streamOf, waveAt, onBeat } from './shared/harness.mjs'
import shared from './shared/regress-cases.mjs'

const C = {
  async T16_T17_strips_survive(E) {
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    await E.call({ id: 't', next: true })
    await E.call({ id: 't', stages: [S('One', 'A', 'B', 'X'), S('Two', 'C')] })
    await E.agentTool('ag1', 'Grep')
    const src = (await E.view('t')).source
    return [`strip ${src.includes('Scan tests')}, tool ${src.includes('Grep')}`, src.includes('Scan tests') && src.includes('Grep')]
  },
  async track_still_strip_clock_follows_now(E) {
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    // the track picture stays as it was but for its animations' offset; that offset and a strip's clock follow the
    // time passed, since the desktop rebuilds the band on every redraw and a reused offset would restart them from the
    // earlier draw
    const delay = v => v.strips.join('').match(/--d:-([\d.]+)s/)?.[1]
    const flow = v => [v.track.match(/--f:-([\d.]+)s/)?.[1], v.track.match(/--w:-([\d.]+)s/)?.[1]].join('/')
    const still = v => v.track.replace(/--[fw]:-[\d.]+s/g, '')
    const a = await E.view('t')
    E.tick(7000)
    const b = await E.view('t')
    const ok = still(a) === still(b) && flow(a) === '0.000/0.000' && flow(b) === '7.000/7.000' && delay(a) === '0.000' && delay(b) === '7.000'
    return [`track same ${still(a) === still(b)}, its offset ${flow(a)}s → ${flow(b)}s, strip clock ${delay(a)}s → ${delay(b)}s`, ok]
  },
  async strip_clock_counts_through_foreign_redraws(E) {
    // issue #6: another plugin invalidates ui.render every second while the strip's markup stays the same
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    E.tick(3500)
    const seen = []
    for (let i = 0; i < 10; i++) {
      seen.push((await E.view('t')).strips.join('').match(/--d:-([\d.]+)s/)?.[1])
      E.tick(1000)
    }
    const ok = seen.every((d, i) => d === (3.5 + i).toFixed(3))
    return [seen.join(' '), ok]
  },
  async running_pill_has_live_clock(E) {
    await create(E)
    E.tick(83_000)
    await E.call({ id: 't', next: true })
    const src = (await E.view('t')).clock
    const delay = src.match(/--d:-([\d.]+)s/)?.[1]
    return [`clock ${src.includes('class="kc0 ')}, delay ${delay}s`, src.includes('class="kc0 ') && delay === '83.000' && !src.includes('{{T:')]
  },
  async done_pill_static_time(E) {
    await create(E)
    E.tick(125_000)
    await E.call({ id: 't', state: 'done' })
    const src = (await E.view('t')).source
    return [`2m 5s ${src.includes('2m 5s')}, no clock ${!src.includes('class="kc0 ')}`, src.includes('2m 5s') && !src.includes('class="kc0 ')]
  },
  async strips_clock_live_then_static(E) {
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    E.tick(12_000)
    const live = (await E.view('t')).source.includes('class="sc ')
    await E.turnComplete('ag1')
    const src = (await E.view('t')).source
    return [`live ${live}, finished shows 12s ${src.includes('>12s<')}`, live && src.includes('>12s<') && !src.includes('class="sc ')]
  },
  async agent_change_redraws_only_its_strip(E) {
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    await E.spawn('ag2', 'Read docs')
    const a = await E.view('t')
    await E.agentTool('ag1', 'Grep')
    const b = await E.view('t')
    const same = a.track === b.track && a.strips[1] === b.strips[1]
    return [`track and other strip kept ${same}, own strip redrawn ${a.strips[0] !== b.strips[0]}`, same && a.strips[0] !== b.strips[0]]
  },
  async strip_names_model_and_effort(E) {
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    const before = (await E.view('t')).strips[0]
    await E.step('ag1', 'low')
    const after = (await E.view('t')).strips[0]
    return [`model ${before.includes('(haiku 4.5)')}, effort ${after.includes('(haiku 4.5 · low)')}`, before.includes('(haiku 4.5)') && after.includes('(haiku 4.5 · low)')]
  },
  async done_bar_streams_at_half_speed(E) {
    // a bar at rest (waiting, failed, done) streams and flickers like a running one, its wave at half the speed
    await create(E)
    const loop = src => Number(src.match(/\.wm\{animation:wm ([\d.]+)s steps\(\d+\)/)?.[1])
    // all 24 flicker classes laid over the fill and timed, not just defined
    const flickers = src => {
      const s = streamOf(src)
      return s.laid.length === 24 && new Set(s.laid.map(r => r.k)).size === 24 && s.timelines.length === 24
    }
    const first = (await E.view('t')).track
    const running = loop(first)
    const rest = []
    for (const state of ['needs_input', 'error', 'done']) {
      await E.call({ id: 't', state })
      const src = (await E.view('t')).track
      rest.push([state, loop(src), flickers(src)])
    }
    const ok = running > 0 && flickers(first) && rest.every(([, s, f]) => Math.abs(s - running * 2) < 0.02 && f)
    return [`running ${running}s a loop, flickers ${flickers(first)}; ${rest.map(([st, s, f]) => `${st} ${s}s, flickers ${f}`).join('; ')}`, ok]
  },
  async wave_goes_on_when_the_bar_comes_to_rest(E) {
    // the wave is timed from its last change of speed: a bar coming to rest, or set going again, streams on from the
    // column it was at instead of jumping to wherever the new speed would have brought it since the start
    await create(E)
    E.tick(100_000)
    const at = async () => waveAt((await E.view('t')).track)
    const seen = []
    const a = await at()
    await E.call({ id: 't', state: 'needs_input' })
    const b = await at()
    E.tick(5000)
    const c = await at()
    await E.call({ id: 't', state: 'running' })
    const d = await at()
    E.tick(2000)
    const e = await at()
    for (const [x, y, cols] of [[b, a, 0], [c, b, 50], [d, c, 0], [e, d, 40]]) {
      const off = (((x.col - y.col - cols) % x.n) + x.n) % x.n
      seen.push(off <= 1 || off >= x.n - 1)
    }
    const ok = seen.every(Boolean) && b.speed === a.speed / 2 && e.speed === a.speed
    return [`running at column ${a.col}; at rest ${b.col}, 5 s later ${c.col}; running again ${d.col}, 2 s later ${e.col}; speeds ${a.speed}/${b.speed}/${e.speed}`, ok]
  },
  async fill_stream_still_grid_wave_and_flicker(E) {
    // the dots stand still; brightness streams over them: a stepped wave mask slides left one column per step, every
    // dot of the flicker tile in exactly one flicker class, both fading towards the start. Every animation is set back
    // by --f or --w, so a rebuild picks the stream up where it was, and reduced motion stops all of them
    await create(E)
    await E.call({ id: 't', next: true })
    E.tick(1000)
    const src = (await E.view('t')).track
    const H = Number(src.match(/<svg[^>]* height="(\d+)"/)?.[1])
    const fx = Number(src.match(/<linearGradient id="fadeg" x1="0" x2="([\d.]+)"/)?.[1])
    const s = streamOf(src)
    const dgY = src.match(/<pattern id="dg" width="3" height="3" y="([\d.]+)"[^>]*><rect width="2" height="2"/)?.[1]
    const grid = dgY !== undefined && /<g mask="url\(#fade\)"><g mask="url\(#wave\)"><rect width="[\d.]+" height="21" fill="url\(#dg\)"\/>/.test(src)
    const [, cols, shift] = src.match(/steps\((\d+)\) infinite;animation-delay:calc\(var\(--w\) - [\d.]+s\)\}\s*@keyframes wm\{to\{transform:translateX\(-(\d+)px\)\}\}/) ?? []
    // the wave: its pattern as long as one loop's slide, a step of brightness at every column, the runs of its steps
    // covering the pattern end to end once, at a few distinct levels, the track's full height
    const oneColumn = Number(shift) === Number(cols) * 3 && s.wpW === Number(shift)
    const tiled = s.runs.length > 0 && s.runs[0][0] === 0 && s.runs.at(-1)[1] === s.wpW && s.runs.every(([a, b], i) => b > a && a % 3 === 0 && b % 3 === 0 && (i === 0 || s.runs[i - 1][1] === a))
    const wave = tiled && new Set(s.levels).size === s.levels.length && s.levels.length >= 3 && s.levels.every(o => o > 0 && o <= 1) && s.strokeW === H
    const maskW = Number(src.match(/<rect class="wm" width="([\d.]+)"/)?.[1])
    const covers = maskW >= fx + Number(shift)
    // the flicker: 24 class patterns of one tile on the grid's rows, each laid over the whole fill under its own fade
    const tile = (s.patterns[0]?.w ?? 0) / 3
    const laid = s.laid.length === 24 && new Set(s.laid.map(r => r.k)).size === 24 && s.laid.every(r => r.w >= fx)
    const classes = s.patterns.length === 24 && s.patterns.every(p => p.w === tile * 3 && p.y === dgY && p.cls === p.k)
    // every dot of the tile, gathered from the 24 class patterns, once and only once, each on the grid
    const exact = s.dots.size === tile * 7 && [...s.dots.values()].every(n => n === 1) && [...s.dots.keys()].every(k => {
      const [x, y] = k.split(',').map(Number)
      return x % 3 === 0 && x >= 0 && x < tile * 3 && y % 3 === 0 && y >= 0 && y <= 18
    })
    // each class steps (no easing) through a few lifts from 0% on, changing on the wave's 50 ms beat
    const timed = s.timelines.length === 24 && s.timelines.every(t => t.frames[0]?.[0] === 0 && new Set(t.frames.map(f => f[1])).size >= 2 && t.frames.every(f => f[1] >= 0 && f[1] <= 1) && Math.max(...t.frames.map(f => f[1])) > 0)
    const beat = s.timelines.every(t => onBeat(t.length) && onBeat(t.delay) && t.frames.every(([pct]) => onBeat((pct / 100) * t.length)))
    const stops = id => [...(src.match(new RegExp(`<linearGradient id="${id}"[^>]*>(.*?)</linearGradient>`))?.[1] ?? '').matchAll(/offset="([\d.]+)" stop-color="#fff" stop-opacity="([\d.]+)"/g)].map(m => [Number(m[1]), Number(m[2])])
    const lastZero = id => Math.max(...stops(id).filter(([, o]) => o === 0).map(([at]) => at))
    // both fade in from nothing at the start; the flicker later, so it sparkles at the head
    const fades = stops('fadeg')[0]?.[1] === 0 && stops('fadeg').at(-1)?.[1] === 1 && stops('kfadeg')[0]?.[1] === 0 && stops('kfadeg').at(-1)?.[1] === 1 && lastZero('kfadeg') > lastZero('fadeg')
    const anims = [...src.matchAll(/animation:[^;}]+;animation-delay:([^}]+)\}/g)]
    const offsetAll = anims.length >= 25 && anims.every(m => m[1].includes('var(--f)') || m[1].includes('var(--w)'))
    const offset = [src.match(/--f:-([\d.]+)s/)?.[1], src.match(/--w:-([\d.]+)s/)?.[1]].join('/')
    const reduced = /@media \(prefers-reduced-motion:reduce\)\{\.wm,\[class\^="q"\]\{animation:none\}/.test(src)
    const ok = grid && oneColumn && wave && covers && laid && classes && exact && timed && beat && fades && offsetAll && offset === '1.000/1.000' && reduced
    return [`still grid ${grid}, wave ${cols} columns sliding ${shift}px over a ${s.wpW}px pattern (one column a step ${oneColumn}; ${s.runs.length} runs at ${s.levels.length} levels covering it once ${wave}; mask ${maskW} covers ${covers}), flicker laid ${laid}, ${s.patterns.length} classes on the grid ${classes}, tile ${tile} columns with ${s.dots.size} dots each in one class ${exact}, timelines ${timed}, on the 50 ms beat ${beat}, fades ${fades}, ${anims.length} animations all set back ${offsetAll}, offsets ${offset}s, reduced motion ${reduced}`, ok]
  },
  async fill_stream_same_size_at_any_width(E) {
    // the stream is patterns and masks: a wide track's picture is no bigger than a narrow one's but for its marks
    await create(E)
    const sizes = []
    try {
    for (const cols of [60, 240]) {
      globalThis.COLS = cols
      await E.call({ id: 't', state: 'done' })
      const src = (await E.svgs()).map(x => x.source).find(x => x.includes('clip-path="url(#fill)"')) ?? ''
      sizes.push([Number(src.match(/<svg[^>]* width="(\d+)"/)?.[1]), src.length])
    }
    } finally {
      delete globalThis.COLS
    }
    const [[w1, n1], [w2, n2]] = sizes
    const ok = w2 > w1 * 2 && Math.abs(n2 - n1) < 2000 && n2 < 60000
    return [`width ${w1}: ${n1} chars, width ${w2}: ${n2} chars`, ok]
  },
  async fill_stream_reaches_the_fill_during_a_glide_back(E) {
    // a plan that grows moves its fill back, and the fill's edge glides from where it was: the stream is drawn as far
    // as that, so the shrinking fill is never left without dots
    await E.call({ id: 't', title: 'Task', stages: [S('One', st('A', 'done'), st('B', 'done'), st('C', 'active'))] })
    await E.view('t')
    E.tick(2000)
    await E.view('t')
    await E.call({ id: 't', stages: [S('One', st('A', 'done'), st('B', 'active'), 'C', 'D', 'E', 'F', 'G', 'H')] })
    const src = (await E.view('t')).track
    const [, from, to] = src.match(/<clipPath id="fill">.*?<animate [^>]*from="([\d.]+)" to="([\d.]+)"/) ?? []
    const s = streamOf(src)
    const grid = Number(src.match(/<rect width="([\d.]+)" height="21" fill="url\(#dg\)"\/>/)?.[1])
    const maskW = Number(src.match(/<rect class="wm" width="([\d.]+)"/)?.[1])
    const back = Number(from) > Number(to)
    const reaches = grid >= Number(from) && s.laid.length === 24 && s.laid.every(r => r.w >= Number(from)) && maskW - s.wpW >= Number(from)
    return [`fill glides back ${from} → ${to} ${back}; grid ${grid}, flicker ${s.laid[0]?.w}, wave mask past its slide ${(maskW - s.wpW).toFixed(1)}: reach it ${reaches}`, back && reaches]
  },
  async pill_covers_checkpoints(E) {
    await create(E)
    const src = (await E.view('t')).overlay
    const hit = src.indexOf('class="h'), pill = src.indexOf('class="kb"'), tip = src.indexOf('class="tp')
    return [`hit ${hit} < pill ${pill} < tip ${tip}`, hit > 0 && hit < pill && pill < tip]
  },
  async pill_clock_is_the_desktops_own_hover(E) {
    // a frame built anew under a still pointer is not hovered until the pointer moves, and the desktop builds the band
    // anew on every write (the footer's figure, once a second while a response streams): the clock that lived in the
    // hover frame went out each time. It is a plain picture now, under the frame, shown by the desktop's own hover of
    // the track's keyed Box, which a rebuild keeps. Its Box is not placed itself, or the desktop would lift it out as a
    // hover card; a finished bar has none
    await create(E)
    const kidsOf = n => [n?.children ?? []].flat(Infinity).filter(c => c && typeof c === 'object')
    let track = null
    const find = n => {
      if (n?.type === 'Box' && n.props?.key === 'track-t') track = n
      kidsOf(n).forEach(find)
    }
    ;[await E.band()].flat(Infinity).forEach(find)
    const kids = kidsOf(track)
    const holder = kids.findIndex(k => k.type === 'Box' && kidsOf(k).some(c => c.props?.display === 'none'))
    const frame = kids.findIndex(k => k.type === 'Box' && kidsOf(k).some(c => c.type === 'Svg' && c.props.isInteractive))
    const reveal = kidsOf(kids[holder]).find(c => c.props?.display === 'none')
    const pic = kidsOf(reveal).find(c => c.type === 'Svg')
    const v = await E.view('t')
    const shape =
      kids[holder]?.props.position === 'absolute' && reveal?.props.hover?.display === 'flex' && reveal.props.position !== 'absolute' &&
      pic?.props.isInteractive !== true && pic.props.source.includes('class="kc0 ') && holder > 0 && holder < frame
    // a key makes a Box a hover scope of its own: on the holder or the reveal it would answer to its own hover, not the track's
    const unkeyed = kids[holder]?.props.key === undefined && reveal?.props.key === undefined
    const frameClean = v.overlay !== '' && !v.overlay.includes('kc0') && !v.overlay.includes(':hover .kv')
    await E.call({ id: 't', state: 'done' })
    const doneClock = (await E.view('t')).clock
    return [
      `track Box ${track ? 'keyed' : 'missing'}; clock at ${holder}, frame at ${frame}, shown by hover ${reveal?.props.hover?.display}, placed itself ${reveal?.props.position ?? 'no'}, keyed ${!unkeyed}; frame without the clock ${frameClean}; finished bar's clock "${doneClock}"`,
      shape && unkeyed && frameClean && doneClock === '',
    ]
  },
  async pill_clock_lies_on_the_pill(E) {
    // the clock is a copy laid over the pill: at its place and in its color while it stands, and gliding with it, the
    // same glide from the same offset, while it moves, so the copy never waits at the new place for the pill to come
    await create(E)
    const places = src => [...src.matchAll(/<(?:g|use) (?:class="[ms]v" )?(?:href="#kn" )?transform="translate\(([\d.]+) 0\)"/g)].map(m => m[1])
    const face = src => src.match(/<rect x="-[\d.]+" y="0" width="[\d.]+" height="\d+" rx="[\d.]+" fill="[^"]+"\/>/)?.[0]
    const glideOf = src => src.match(/<animateTransform[^>]*\/>/)?.[0]
    const standing = await E.view('t')
    const kx = places(standing.track).at(-1)
    const area = standing.overlay.match(/<rect class="kb" x="([\d.]+)" y="0" width="([\d.]+)"/)
    const stands = places(standing.clock).join() === kx && face(standing.clock) === face(standing.track) && Math.abs(Number(area?.[1]) + Number(area?.[2]) / 2 - Number(kx)) < 0.06
    await E.call({ id: 't', next: true })
    await E.view('t')
    E.tick(120)
    const mid = await E.view('t')
    const glide = glideOf(mid.track)
    const to = places(mid.track).at(-1)
    const glides =
      glide !== undefined && glideOf(mid.clock) === glide && glide.includes('begin="-0.120s"') && places(mid.track).join() === `${to},${to}` && places(mid.clock).join() === `${to},${to}` &&
      mid.clock.includes('class="mv"') && mid.clock.includes('class="sv"') && mid.clock.includes('@media (prefers-reduced-motion:reduce){.mv{display:none}.sv{display:inline}}')
    E.tick(1000)
    const after = await E.view('t')
    const settles = !after.clock.includes('<animateTransform') && places(after.clock).join() === places(after.track).at(-1) && places(after.track).at(-1) !== kx
    return [`standing at ${kx}: clock at ${places(standing.clock)}, same face, hover area centred ${stands}; mid-glide the same glide ${glides}; standing after at ${places(after.clock)} ${settles}`, stands && glides && settles]
  },
  async pill_clock_on_every_open_bar(E) {
    // a bar waiting for an answer or stopped by an error still runs its clock; two bars each have their own, under their
    // own track
    await create(E, 'a', three(), 'Alpha')
    await create(E, 'b', three(), 'Beta')
    const kidsOf = n => [n?.children ?? []].flat(Infinity).filter(c => c && typeof c === 'object')
    const tracks = {}
    const find = n => {
      if (n?.type === 'Box' && String(n.props?.key ?? '').startsWith('track-')) tracks[n.props.key] = n
      kidsOf(n).forEach(find)
    }
    ;[await E.band()].flat(Infinity).forEach(find)
    const clockOf = id => {
      const reveal = kidsOf(tracks[`track-${id}`]).flatMap(kidsOf).find(c => c.props?.display === 'none')
      return kidsOf(reveal).find(c => c.type === 'Svg')?.props.alt ?? ''
    }
    const own = clockOf('a').startsWith('Alpha has run for') && clockOf('b').startsWith('Beta has run for')
    const states = []
    for (const [id, state] of [['a', 'needs_input'], ['b', 'error']]) {
      await E.call({ id, state, note: 'why' })
      states.push(`${state} ${(await E.view(id))?.clock.includes('class="kc0 ')}`)
    }
    const ok = own && states.every(s => s.endsWith('true'))
    return [`two bars: "${clockOf('a')}", "${clockOf('b')}"; ${states.join(', ')}`, ok]
  },
  async strip_tool_sits_right_and_name_keeps_its_model(E) {
    await create(E)
    await E.spawn('ag1', 'Review Python backend architecture')
    await E.step('ag1', 'high')
    await E.agentTool('ag1', 'Read')
    const desk = (await E.view('t')).strips[0]
    const full = desk.includes('Review Python backend architecture<tspan class="m-haiku"> (haiku 4.5 · high)</tspan>')
    const anchored = /text-anchor="end"[^>]*>Read</.test(desk)
    return [`desktop full name ${full}, tool at right ${anchored}`, full && anchored]
  },
  async junk_saved_bars_are_left_out() {
    // a store holding junk among a session's saved bars (a file written over by hand): the good bars come back, the rest
    // is left out, and the session starts with its clock and draws
    const good = { id: 'g', title: 'Good', kind: 'plan', stages: [{ name: 'One', steps: [{ title: 'A', status: 'active', substeps: [] }] }], state: 'running', note: null, startedAt: 1 }
    const junk = [null, 5, { title: 'x' }, { id: 'b', title: 'B', state: 'running', stages: [null] }, { id: 'c', title: 'C', state: 'running', stages: [{ name: 'S', steps: [null] }] }]
    const kept = new Map([['plans:session-1', JSON.stringify([...junk, good])]])
    let F
    try {
      F = await boot(file, kept)
    } catch (err) {
      return [`the session start threw: ${err.message}`, false]
    }
    const ids = F.plans().map(p => p.id).join() || 'none'
    const desktop = (await F.svgs()).length
    const said = (await F.command('progress-autoclose'))?.text ?? ''
    return [`restored ${ids}; drawn: desktop ${desktop} pictures; autoclose "${said.slice(0, 30)}"`, ids === 'g' && desktop > 0 && /leave/.test(said)]
  },
  async twinkle_off_draws_the_fill_still() {
    // the twinkle option off (#23): the track's fill has no flicker and no sliding wave, its grid and the wave's bands
    // stay; the strips' dots stand while their status dot still pulses; a glide and the clocks still move
    globalThis.OPTIONS = { twinkle: false }
    try {
      const F = await boot(file)
      await create(F)
      await F.spawn('ag1', 'Scan tests')
      await F.agentTool('ag1', 'Read')
      await F.view('t')
      await F.call({ id: 't', next: true })
      const v = await F.view('t')
      const t = v.track
      const flicker = /@keyframes q\d/.test(t) || t.includes('id="fp') || t.includes('url(#kfade)')
      const wave = /\.wm\{animation/.test(t) || t.includes('@keyframes wm')
      const kept = t.includes('fill="url(#dg)"') && t.includes('mask="url(#wave)"') && t.includes('<animateTransform')
      const strip = v.strips[0] ?? ''
      const dots = /class="t\d"/.test(strip) && !strip.includes('animation:tw')
      const moving = strip.includes('.sd{animation') && /class="sc ck/.test(strip) && v.clock.includes('class="kc0 ')
      return [`flicker ${flicker}, wave ${wave}; grid, bands and glide ${kept}; strip dots still ${dots}; status dot and clocks move ${moving}; track ${t.length} chars`, !flicker && !wave && kept && dots && moving && t.length < 8000]
    } finally {
      delete globalThis.OPTIONS
    }
  },
  async plain_draws_still_simple_bars_on_the_desktop(E) {
    // Performance mode (off by default): a solid fill with no dots, wave, flicker or glide, and agent rows with no
    // dots, pulse or morph. What the bar says stays: its pill, its marks and their tips, the clocks that count, the
    // buttons. Off again, the bar is drawn as before
    const settings = () => E.pane('settings')
    const before = stateOf(await settings(), 'flag-plain')
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    await E.agentTool('ag1', 'Read')
    const fancy = await E.view('t')
    await E.press(await settings(), 'flag-plain')
    const isOn = stateOf(await settings(), 'flag-plain')
    const still = await E.view('t')
    await E.call({ id: 't', next: true })
    await E.agentTool('ag1', 'Grep')
    const v = await E.view('t')
    const strip = v.strips[0] ?? ''
    const words = svg => [...svg.matchAll(/<text[^>]*>([^<]+)</g)].map(m => m[1]).join('|')
    const marks = svg => (svg.match(/class="m[pa]"/g) ?? []).length
    const isStill = !/<animate|@keyframes|url\(#(dg|fp|wave|base)/.test(v.track) && !/<animate/.test(v.clock)
    const isRowStill = !/class="(t\d|sd|[^"]*\bm[io]\b)/.test(strip) && !strip.includes('<animate')
    const isSame = words(still.track) === words(fancy.track) && marks(still.track) === marks(fancy.track) && marks(fancy.track) > 0
    const counts = v.clock.includes('class="kc0 ') && /class="sc ck/.test(strip)
    await E.press(await settings(), 'flag-plain')
    const back = (await E.view('t')).track.includes('url(#dg)')
    return [
      `switch ${before} → ${isOn}; track still ${isStill}, row still ${isRowStill}; same words and marks ${isSame}; clocks count ${counts}; dots back once off ${back}`,
      before === 'Off' && isOn === 'On' && isStill && isRowStill && isSame && counts && back,
    ]
  },
  async settings_gear_opens_the_window(E) {
    // the ⚙ beside the footer's figure opens the settings window, and /progress-settings does anywhere: a press or
    // a command is the person asking, so the pane is placed at any width; one the session cannot place says why, and so
    // does one another plugin's hook refuses
    const isRegistered = E.commands.has('progress-settings')
    const pressed = await E.press(await E.footer('desktop', undefined), 'settings')
    const asked = E.panes.get('settings')
    const isAsked = asked?.title === 'Progress' && asked.focus === true && asked.closeOnEscape === true && asked.rows === 18
    await E.$.ui.close({ id: 'settings' })
    const said = (await E.command('progress-settings')).text
    const isOpen = E.panes.has('settings')
    globalThis.PANE_WAIT = 'the terminal is 90 columns wide'
    let waits
    try {
      waits = (await E.command('progress-settings')).text
    } finally {
      delete globalThis.PANE_WAIT
    }
    const open = E.$.ui.open
    E.$.ui.open = async () => {
      throw new Error('mels-better-clawd: $.ui.open: another plugin keeps the screen')
    }
    let refused
    try {
      refused = (await E.command('progress-settings')).text
    } finally {
      E.$.ui.open = open
    }
    return [
      `command registered ${isRegistered}; gear pressed ${pressed}, window asked ${JSON.stringify(asked)}; command "${said}", open ${isOpen}; unplaced "${waits}"; refused "${refused}"`,
      isRegistered && pressed && isAsked && said === 'Settings are open.' && isOpen && /wait for room: the terminal is 90/.test(waits) && /^Settings did not open: mels-better-clawd: \$\.ui\.open: another plugin keeps the screen$/.test(refused),
    ]
  },
  async settings_window_switches_at_once(E) {
    // auto-close, the sounds and the footer's figure are kept in the store and hold at once, with no reload: each
    // press turns its button over in the window and does what it says
    const choices = nodes => ['autoclose', 'sounds', 'speed'].map(k => stateOf(nodes, k)).join()
    const w = await E.pane('settings')
    const before = choices(w)
    for (const key of ['sounds', 'speed', 'autoclose']) await E.press(w, key)
    const after = choices(await E.pane('settings'))
    // sounds off: a question, a bar waiting on the person and a finish play nothing
    await create(E)
    await E.ask()
    await E.stop('Which one?')
    await E.updatePlan({ intro: 'List', items: [{ content: 'Only', status: 'in_progress' }], scope: 'first_task' })
    await E.updatePlan({ advance: true })
    const played = E.sounds.length
    // the figure off: the footer keeps its ⚙ alone
    const foot = await E.footer('desktop', undefined)
    const isGearOnly = !hasFigure(foot) && labelOf(foot, 'settings') === '⚙\uFE0E'
    // auto-close on: the finished bar leaves 30 s after it finished
    for (let i = 0; i < 31; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const isGone = !E.bar('session')
    const kept = (await Promise.all(['autoclose', 'sounds', 'speedShown'].map(k => E.$.store.get(k)))).join()
    // and the sounds on again play the next finish
    await E.press(await E.pane('settings'), 'sounds')
    await E.updatePlan({ intro: 'Again', items: [{ content: 'Only', status: 'completed' }], scope: 'new_task' })
    const playedAgain = E.sounds.length
    return [
      `buttons ${before} -> ${after}; question, waiting and finish played ${played}; footer ⚙ alone ${isGearOnly}; finished bar gone after 31 s ${isGone}; store ${kept}; sounds on again played ${playedAgain}`,
      before === 'Off,On,On' && after === 'On,Off,Off' && played === 0 && isGearOnly && isGone && kept === 'true,false,false' && playedAgain === 1,
    ]
  },
  async settings_choice_redraws_footer_and_window(E) {
    // the engine draws a component again only when a key its last draw read was written: the footer and the window
    // read the key every choice writes, /progress-autoclose's included, so a change shows at once on both
    const readBy = async draw => {
      E.$.__reads = new Set()
      try {
        await draw()
        return [...E.$.__reads]
      } finally {
        E.$.__reads = null
      }
    }
    const footer = await readBy(() => E.footer('desktop', undefined))
    const window = await readBy(() => E.pane('settings'))
    const rev = () => E.$.__get({ ref: { key: 'prefs' }, initial: null })?.rev ?? 0
    const moved = []
    for (const key of ['sounds', 'autoclose', 'speed']) {
      const before = rev()
      await E.press(await E.pane('settings'), key)
      moved.push(`${key} ${rev() > before}`)
    }
    const before = rev()
    await E.command('progress-autoclose')
    moved.push(`the command ${rev() > before}`)
    return [`footer reads ${footer.join()}; window reads ${window.join()}; prefs written by ${moved.join(', ')}`, footer.includes('prefs') && window.includes('prefs') && moved.every(m => m.endsWith('true'))]
  },
  async settings_choices_survive_an_options_reload() {
    // an option set in the window reloads the mod, whose choices start over at the defaults: session.start takes them
    // back first thing, from $.state even when the store cannot keep them, and has the footer and the window drawn
    // again. Drawn while that session.start is still at work, they already show the choices
    class Broken extends Map {
      has() { return true }
      get() { return '\0\0\0' }
      set() { throw new Error('store file cannot be read') }
      delete() { throw new Error('store file cannot be read') }
      keys() { throw new Error('store file cannot be read') }
    }
    const out = []
    let ok = true
    for (const [name, store, expected] of [['store', new Map(), 'On,Off,Off no figure'], ['unreadable store', new Broken(), 'Off,Off,Off no figure']]) {
      const F = await boot(file, store)
      for (const key of ['autoclose', 'sounds', 'speed']) await F.press(await F.pane('settings'), key)
      const rev = () => F.$.__get({ ref: { key: 'prefs' }, initial: null })?.rev ?? 0
      const shown = async () => {
        const w = await F.pane('settings')
        return `${['autoclose', 'sounds', 'speed'].map(k => stateOf(w, k)).join()} ${hasFigure(await F.footer('desktop', undefined)) ? 'figure' : 'no figure'}`
      }
      const before = rev()
      // a draw lands while session.start runs: at its tool registration
      const register = F.$.command.register
      let during = ''
      F.$.command.register = async spec => {
        during = await shown()
        return register(spec)
      }
      try {
        await F.reload()
      } finally {
        F.$.command.register = register
      }
      const after = await shown()
      const isRedrawn = rev() > before
      ok &&= during === expected && after === during && isRedrawn
      out.push(`${name}: drawn during the reload "${during}", after "${after}", redrawn ${isRedrawn}`)
    }
    return [out.join('; '), ok]
  },
  async settings_window_sets_options_the_config_way(E) {
    // twinkle and doneBarSeconds stay options of /config: the window sets them as the menu does, typed as the manifest
    // declares them, and the mod comes back with them (a reload, the window still open). A second press while a set is
    // on its way is dropped; a set the engine refuses is said in a toast
    await E.command('progress-settings')
    const w = await E.pane('settings')
    await Promise.all([E.press(w, 'twinkle'), E.press(w, 'twinkle')])
    await E.press(w, 'stay-10')
    const sets = JSON.stringify(E.configSets)
    globalThis.OPTIONS = { twinkle: false, doneBarSeconds: 10 }
    let after
    try {
      await E.reload()
      const v = await E.pane('settings')
      const stay = v.filter(n => n.type === 'Button' && n.props.variant === 'primary' && String(n.props.key).startsWith('stay-')).map(n => n.props.key)
      after = `${stateOf(v, 'twinkle')} ${stay.join()}`
    } finally {
      delete globalThis.OPTIONS
    }
    globalThis.CONFIG_DENY = 'a policy holds this setting'
    try {
      await E.press(await E.pane('settings'), 'stay-60')
    } finally {
      delete globalThis.CONFIG_DENY
    }
    const isTold = E.notices.some(n => n.via === 'toast' && n.text.includes('a policy holds this setting'))
    return [
      `sets ${sets}; after the reload ${after}, window open ${E.panes.has('settings')}; a refused set told ${isTold}`,
      sets === '[{"key":"mels-better-clawd.twinkle","value":false},{"key":"mels-better-clawd.doneBarSeconds","value":10}]' && after === 'Off stay-10' && E.panes.has('settings') && isTold,
    ]
  },
  async settings_window_tries_an_option_again_when_its_row_is_missing() {
    // a real terminal refused Effects a few seconds after the session started, "no /config row with key
    // plan-progress.twinkle": the engine's plugin list was being reloaded. Such a refusal is tried again, up to three
    // times, a little later each, before it is shown; any other refusal is shown at once
    const E = await boot(file)
    const w = await E.pane('settings')
    globalThis.CONFIG_MISSING = 2
    try {
      await E.press(w, 'twinkle')
    } finally {
      delete globalThis.CONFIG_MISSING
    }
    const twice = { sets: E.configSets.length, sleeps: E.sleeps.join(), told: E.notices.filter(n => n.via === 'toast').length }
    globalThis.CONFIG_MISSING = 9
    try {
      await E.press(await E.pane('settings'), 'stay-60')
    } finally {
      delete globalThis.CONFIG_MISSING
    }
    const always = { sets: E.configSets.length - twice.sets, told: E.notices.some(n => n.via === 'toast' && n.text.includes('no /config row')) }
    const before = E.configSets.length
    globalThis.CONFIG_DENY = 'a policy holds this setting'
    try {
      await E.press(await E.pane('settings'), 'stay-10')
    } finally {
      delete globalThis.CONFIG_DENY
    }
    const other = E.configSets.length - before
    return [
      `missing twice: ${twice.sets} sets after waits ${twice.sleeps}, ${twice.told} told; missing for good: ${always.sets} sets, told ${always.told}; another refusal: ${other} set`,
      twice.sets === 3 && twice.sleeps === '400,800' && twice.told === 0 && always.sets === 4 && always.told && other === 1,
    ]
  },
  async settings_window_names_seconds_it_has_no_button_for() {
    // /config takes any number of seconds: one the window has no cell for gets its own, in order, picked
    globalThis.OPTIONS = { doneBarSeconds: 45 }
    try {
      const F = await boot(file)
      const out = []
      for (const surface of ['desktop']) {
        const w = await F.pane('settings', surface)
        const cells = w.filter(n => n.type === 'Button' && String(n.props.key).startsWith('stay-'))
        const picked = cells.filter(n => n.props.variant === 'primary').map(n => unpadded(n.props.label))
        out.push(`${surface}: ${cells.map(n => unpadded(n.props.label)).join()} picked ${picked.join()}`)
      }
      return [out.join('; '), out.join() === 'desktop: 10 s,30 s,45 s,60 s picked 45 s']
    } finally {
      delete globalThis.OPTIONS
    }
  },
  async settings_choices_last_a_new_session() {
    // the window's choices are kept in the store: the next session starts silent and without the figure
    const kept = new Map()
    const A = await boot(file, kept)
    const w = await A.pane('settings')
    await A.press(w, 'sounds')
    await A.press(w, 'speed')
    const B = await boot(file, kept)
    await create(B)
    await B.call({ id: 't', state: 'done' })
    const figure = hasFigure(await B.footer('desktop', undefined))
    return [`next session: sounds played ${B.sounds.length}, figure in the footer ${figure}`, B.sounds.length === 0 && !figure]
  },
  async settings_window_leaves_closing_to_the_engine(E) {
    // the engine draws the pane's close control on every surface and Escape closes it (closeOnEscape), so the window
    // has no Close of its own. The window starts with no focus ring of its own
    await E.command('progress-settings')
    const desk = await E.pane('settings', 'desktop')
    const closes = [desk].map(w => w.filter(n => n.type === 'Button' && (n.props.key === 'close' || n.props.label === 'Close')).length)
    const focus = [desk].map(w => w.filter(n => n.props?.autoFocus).map(n => n.props.key).join())
    return [
      `Close buttons: desktop ${closes[0]}; focus starts on the desktop at "${focus[0]}"`,
      closes.join() === '0' && focus[0] === '' && E.panes.get('settings')?.closeOnEscape === true,
    ]
  },
  async speed_off_writes_only_the_final_figure(E) {
    // the figure turned off in the window: a streaming response writes the footer's key at its stop only, not every
    // second, since on the desktop every write draws each component anew
    const piece = { kind: 'text', index: 0, text: 'x'.repeat(36) }
    const pieces = [[{ kind: 'engine', ref: 1 }, 0], ...Array.from({ length: 30 }, (_, i) => [piece, i === 0 ? 0 : 50])]
    const writes = async outputTokens => {
      const write = E.$.__update
      let n = 0
      E.$.__update = function (a, fn) {
        if (a.ref.key === 'speed') n++
        return write.call(this, a, fn)
      }
      try {
        await E.stream(pieces, { outputTokens })
      } finally {
        E.$.__update = write
      }
      return n
    }
    const shown = await writes(300)
    await E.press(await E.pane('settings'), 'speed')
    const hidden = await writes(600)
    const last = E.$.__get({ ref: { key: 'speed' }, initial: null })
    return [`writes of the figure over 1.5 s of streaming: shown ${shown}, turned off ${hidden}; last ${JSON.stringify(last)}`, shown >= 2 && hidden === 1 && last?.isLive === false && last.rate > 0]
  },
  async autoclose_command_and_window_agree(E) {
    // /progress-autoclose and the window's button turn the same choice
    await E.command('progress-autoclose')
    const shown = stateOf(await E.pane('settings'), 'autoclose')
    await E.press(await E.pane('settings'), 'autoclose')
    const said = (await E.command('progress-autoclose')).text
    return [`after the command the window says ${shown}; after the window turned it off the command says "${said}"`, shown === 'On' && /leave 30 s/.test(said)]
  },
  async settings_window_speaks_the_persons_language() {
    // the window speaks the language Claude answers in (/config language: a name in English or in the language itself,
    // or a tag), read again each time it opens; with none set, the system's; English when neither is one of its 35. A
    // name every object has as a property is no language
    const intl = Intl.DateTimeFormat
    const F = await boot(file)
    const cases = [
      ['Russian', 'en-US', 'Время показа', '30 с'],
      ['日本語', 'en-US', '表示時間', '30秒'],
      ['Spanish (Latin America)', 'en-US', 'Cuánto tiempo queda una barra terminada', '30 s'],
      ['spanish', 'en-US', 'Cuánto se queda una barra terminada', '30 s'],
      ['Chinese (Traditional)', 'en-US', '停留時間', '30 秒'],
      ['pt', 'en-US', 'Fica por', '30 s'],
      ['', 'zh-Hant-HK', '停留時間', '30 秒'],
      ['', 'es-MX', 'Cuánto tiempo queda una barra terminada', '30 s'],
      ['', 'xx-YY', 'Stays for', '30 s'],
      ['Klingon', 'de-DE', 'Anzeigedauer', '30 s'],
      ['constructor', 'fr-FR', 'Reste affichée', '30 s'],
      ['Chinese', 'zh-TW', '停留時間', '30 秒'],
      ['中文', 'zh-CN', '停留时间', '30 秒'],
      ['Chinese (Taiwan)', 'en-US', '停留時間', '30 秒'],
      ['Simplified Chinese', 'zh-TW', '停留时间', '30 秒'],
      ['zh', 'zh-Hant-HK', '停留時間', '30 秒'],
      ['', 'zh-Hans-TW', '停留时间', '30 秒'],
    ]
    const out = []
    let ok = true
    try {
      for (const [language, locale, phrase, picked] of cases) {
        globalThis.LANGUAGE = language
        Intl.DateTimeFormat = function () {
          return { resolvedOptions: () => ({ locale }) }
        }
        await F.command('progress-settings')
        const w = await F.pane('settings')
        const label = unpadded(w.find(n => n.type === 'Button' && n.props.key === 'stay-30')?.props.label)
        const isSaid = wordsIn(w).includes(phrase) && label === picked
        ok &&= isSaid
        out.push(`"${language}" on ${locale}: ${isSaid ? 'ok' : `missed "${phrase}" / "${picked}", got ${wordsIn(w).slice(0, 4).join(' / ')} and "${label}"`}`)
      }
    } finally {
      delete globalThis.LANGUAGE
      Intl.DateTimeFormat = intl
    }
    return [out.join('; '), ok]
  },
  async settings_window_keeps_its_language_over_a_reload() {
    // Effects or the seconds set in the window reload the mod, the window still open: the language is kept with the
    // choices in $.state, so a window drawn while session.start is still at work already speaks it, and one found
    // changed (here on the next open) is written with them, which draws the window again
    globalThis.LANGUAGE = 'Russian'
    try {
      const F = await boot(file)
      await F.command('progress-settings')
      await F.press(await F.pane('settings'), 'twinkle')
      globalThis.OPTIONS = { twinkle: false }
      const register = F.$.command.register
      let during = ''
      F.$.command.register = async spec => {
        during = stateOf(await F.pane('settings'), 'twinkle')
        return register(spec)
      }
      try {
        await F.reload()
      } finally {
        F.$.command.register = register
      }
      const w = await F.pane('settings')
      const state = stateOf(w, 'twinkle')
      const isNamed = wordsIn(w).includes('Эффекты: Выкл')
      const rev = () => F.$.__get({ ref: { key: 'prefs' }, initial: null })?.rev ?? 0
      const before = rev()
      await F.command('progress-settings')
      const same = rev() === before
      globalThis.LANGUAGE = 'Japanese'
      await F.command('progress-settings')
      const isRedrawn = rev() > before && F.$.__get({ ref: { key: 'prefs' }, initial: null })?.lang === 'ja'
      return [
        `drawn during the reload "${during}", after it "${state}", its picture named so ${isNamed}; the same language opened again writes nothing ${same}; another one is written ${isRedrawn}`,
        during === 'Выкл' && state === 'Выкл' && isNamed && same && isRedrawn,
      ]
    } finally {
      delete globalThis.LANGUAGE
      delete globalThis.OPTIONS
    }
  },
  async settings_window_follows_the_apps_language() {
    // with no /config language (its row then reads "Default (English)") the window speaks the desktop app's own (the "locale" its settings keep in config.json,
    // under APPDATA on Windows, under HOME on a Mac or Linux), else the system's: the locale variables, else Windows'
    // setting read with reg (the engine's Intl says en-US there whatever the system speaks)
    const cases = [
      ['app on Windows', { ENV: { APPDATA: 'C:/Users/x/AppData/Roaming' }, FILES: { 'C:/Users/x/AppData/Roaming/Claude/config.json': '{"locale":"ru","other":1}' } }, 'Время показа'],
      ['app on a Mac', { ENV: { HOME: '/Users/x' }, FILES: { '/Users/x/Library/Application Support/Claude/config.json': '{"locale":"ko"}' } }, '표시 시간'],
      ['app on Linux', { ENV: { HOME: '/home/x' }, FILES: { '/home/x/.config/Claude/config.json': '{"locale":"es-419"}' } }, 'Cuánto tiempo queda una barra terminada'],
      ['a language set for Claude wins', { LANGUAGE: 'Japanese', ENV: { APPDATA: 'C:/a' }, FILES: { 'C:/a/Claude/config.json': '{"locale":"ru"}' } }, '表示時間'],
      ['the unset row reads "Default (English)"', { LANGUAGE: 'Default (English)', ENV: { APPDATA: 'C:/a' }, FILES: { 'C:/a/Claude/config.json': '{"locale":"ru"}' } }, 'Время показа'],
      ['an app config that is no JSON', { ENV: { APPDATA: 'C:/a', LANG: 'de_DE.UTF-8' }, FILES: { 'C:/a/Claude/config.json': '{not json' } }, 'Anzeigedauer'],
      ['LANG', { ENV: { LANG: 'uk_UA.UTF-8' } }, 'Час показу'],
      ['LC_ALL over LANG', { ENV: { LC_ALL: 'fi_FI.UTF-8', LANG: 'uk_UA.UTF-8' } }, 'Näkyy'],
      ['LANG=C is no language', { ENV: { LANG: 'C.UTF-8' }, INTL: 'it-IT' }, 'Resta per'],
      ['LANG=C on Windows leaves it to its setting', { ENV: { LANG: 'C' }, ROOT: 'C:/plugins/plan-progress', REG_LOCALE: 'tr-TR', INTL: 'en-US' }, 'Kalma süresi'],
      ['Windows setting', { ROOT: 'C:/plugins/plan-progress', REG_LOCALE: 'tr-TR', INTL: 'en-US' }, 'Kalma süresi'],
      ['nothing anywhere', { INTL: 'en-US' }, 'Stays for'],
    ]
    const intl = Intl.DateTimeFormat
    const out = []
    let ok = true
    for (const [name, c, phrase] of cases) {
      globalThis.LANGUAGE = c.LANGUAGE ?? ''
      globalThis.ENV = c.ENV
      globalThis.FILES = c.FILES
      globalThis.REG_LOCALE = c.REG_LOCALE
      Intl.DateTimeFormat = function () {
        return { resolvedOptions: () => ({ locale: c.INTL ?? 'en-US' }) }
      }
      try {
        globalThis.ROOT = c.ROOT
        const F = await boot(file)
        await F.command('progress-settings')
        const said = wordsIn(await F.pane('settings'))
        const isSaid = said.includes(phrase)
        ok &&= isSaid
        out.push(`${name}: ${isSaid ? 'ok' : `missed "${phrase}", got ${said.slice(0, 4).join(' / ')}`}`)
      } finally {
        for (const k of ['LANGUAGE', 'ENV', 'FILES', 'REG_LOCALE', 'ROOT']) delete globalThis[k]
        Intl.DateTimeFormat = intl
      }
    }
    return [out.join('; '), ok]
  },
  async settings_window_takes_a_press_anywhere_on_a_control() {
    // the desktop's button collapses a run of plain spaces into one, so a blank Button over a switch took a press only at
    // its centre: the labels of the Buttons over the pictures are widened with figure spaces, which it keeps (it draws
    // the label, never the children)
    const F = await boot(file)
    const w = await F.pane('settings', 'desktop')
    const drawn = key => w.find(n => n.type === 'Button' && n.props.key === key)?.props.label
    const switches = ['twinkle', 'speed', 'autoclose', 'sounds', 'promptButtons'].map(drawn)
    const seconds = [10, 30, 60].map(n => drawn(`stay-${n}`))
    const isWide = switches.every(x => x === FIG.repeat(4)) && ['off', 'everywhere'].every(m => drawn(`next-${m}`)?.startsWith(FIG)) && seconds.every((x, i) => x === `${FIG}${[10, 30, 60][i]} s${FIG}`)
    // and it cuts a label wider than the box it sits in with an ellipsis: four figure spaces over the 36 px switch drew
    // "…", the pane's text being 13 px with 4 px of padding a side. So each picture is as wide as the Button over it, in
    // every language, counted with a face's wider letters; the switch sits at the picture's right edge, the Button
    // there too, and covers it
    const LANGS = ['am', 'bn', 'bho', 'zh-CN', 'zh-TW', 'da', 'nl', 'en', 'fil', 'fi', 'fr', 'de', 'gu', 'ha', 'hi', 'id', 'it', 'ja', 'kn', 'ko', 'ml', 'mr', 'nb', 'pt-BR', 'ru', 'es-419', 'es', 'sw', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'vi']
    const em = ch =>
      /\p{M}|\p{Cf}/u.test(ch) ? 0
      : /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(ch) ? 1
      : ch === ' ' ? 0.28
      : /[0-9\u2007]/.test(ch) ? 0.56
      : 0.6
    const buttonPx = label => [...label].reduce((n, ch) => n + em(ch), 0) * 13 + 8
    const cut = []
    let isCovered = true
    try {
      for (const lang of LANGS) {
        globalThis.LANGUAGE = lang
        await F.command('progress-settings')
        const nodes = await F.pane('settings', 'desktop')
        for (const [at, n] of nodes.entries()) {
          if (n.type !== 'Button' || !n.props.plain) continue
          const picture = nodes.slice(0, at).reverse().find(x => x.type === 'Svg')
          const room = picture?.props.width ?? 0
          if (buttonPx(n.props.label) > room) cut.push(`${lang} ${n.props.key} ${Math.round(buttonPx(n.props.label))} > ${room}`)
          const knob = picture?.props.source.match(/<rect class="sw" x="([\d.]+)" width="([\d.]+)"/)
          if (!knob) continue
          const holder = nodes.find(x => x.type === 'Box' && (x.children ?? []).includes(n))
          const isAtRight = Number(knob[1]) + Number(knob[2]) === room && holder?.props.justifyContent === 'flex-end'
          if (!isAtRight || buttonPx(n.props.label) < Number(knob[2])) isCovered = false
        }
      }
    } finally {
      delete globalThis.LANGUAGE
    }
    return [
      `switch Buttons draw ${JSON.stringify(switches)}, seconds ${JSON.stringify(seconds)}; cut ${cut.slice(0, 6).join(', ') || 'none'}${cut.length > 6 ? ` and ${cut.length - 6} more` : ''}; the switch under its Button ${isCovered}`,
      isWide && cut.length === 0 && isCovered,
    ]
  },
  async settings_stays_for_cells_keep_their_2_1_widths() {
    // the "Stays for" track is sized from its seconds labels alone, as in 2.1; the Next steps words are sized apart
    const LANGS = ['am', 'bn', 'bho', 'zh-CN', 'zh-TW', 'da', 'nl', 'en', 'fil', 'fi', 'fr', 'de', 'gu', 'ha', 'hi', 'id', 'it', 'ja', 'kn', 'ko', 'ml', 'mr', 'nb', 'pt-BR', 'ru', 'es-419', 'es', 'sw', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'vi']
    const F = await boot(file)
    const got = {}
    try {
      for (const lang of LANGS) {
        globalThis.LANGUAGE = lang
        await F.command('progress-settings')
        const nodes = await F.pane('settings', 'desktop')
        const widths = nodes.filter(n => n.type === 'Svg' && /^(?!Shortest answer|How many|Agent rows).*: \d/.test(String(n.props.alt)) && n.props.source.includes('class="tr"')).map(n => n.props.width)
        got[lang] = [...new Set(widths)].join()
      }
    } finally {
      delete globalThis.LANGUAGE
    }
    if (process.env.PRINT_WIDTHS) console.log(JSON.stringify(got))
    const bad = LANGS.filter(l => got[l] !== EXPECTED_STAYS_WIDTHS[l])
    return [`Stays for cell widths unchanged in ${LANGS.length} languages; differ: ${bad.map(l => `${l} ${got[l]} vs ${EXPECTED_STAYS_WIDTHS[l]}`).join(', ') || 'none'}`, bad.length === 0]
  },
  async settings_window_has_every_word_in_every_language() {
    // each of the 35 languages fills every word of the window: nothing empty or left unfilled, the
    // footer's figure and the seconds put in, a state on every switch, none falling back to English, no two alike
    const LANGS = ['am', 'bn', 'bho', 'zh-CN', 'zh-TW', 'da', 'nl', 'en', 'fil', 'fi', 'fr', 'de', 'gu', 'ha', 'hi', 'id', 'it', 'ja', 'kn', 'ko', 'ml', 'mr', 'nb', 'pt-BR', 'ru', 'es-419', 'es', 'sw', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'vi']
    const F = await boot(file)
    const bad = []
    const lists = new Set()
    try {
      for (const lang of LANGS) {
        globalThis.LANGUAGE = lang
        await F.command('progress-settings')
        for (const surface of ['desktop']) {
          const w = await F.pane('settings', surface)
          const said = wordsIn(w)
          const heads = w.filter(n => n.type === 'Text' && n.props.bold).length
          const stays = w.filter(n => n.type === 'Button' && String(n.props.key).startsWith('stay-')).map(n => n.props.label)
          const states = ['twinkle', 'speed', 'autoclose', 'sounds'].map(k => stateOf(w, k))
          const isFull =
            heads === 8 &&
            said.every(x => x.trim() !== '' && !/[{}|]|undefined/.test(x)) &&
            said.some(x => x.includes('tok/s')) &&
            stays.length === 3 &&
            stays.every((x, i) => x.includes(String([10, 30, 60][i]))) &&
            states.every(x => x && !x.includes(':')) &&
            (lang === 'en' || !said.includes('Stays for'))
          if (!isFull) bad.push(`${lang} ${surface}: ${said.join(' / ')}`)
          lists.add(said.join('/'))
        }
      }
    } finally {
      delete globalThis.LANGUAGE
    }
    return [`${LANGS.length} languages, ${lists.size} different windows; short: ${bad.join('; ') || 'none'}`, bad.length === 0 && lists.size === LANGS.length]
  },
  async settings_window_draws_switches_and_seconds_per_surface(E) {
    // the desktop draws each switch and the seconds as pictures that follow its theme (a switch blue when on, grey when
    // off; one track cut into cells, the picked one raised) under plain Buttons that take the presses. The seconds dim
    // while auto-close is off, still pressable
    const desk = await E.pane('settings', 'desktop')
    const pictures = (w, mark) => w.filter(n => n.type === 'Svg' && n.props.source.includes(mark))
    const switches = pictures(desk, 'class="sw"')
    const blue = switches.filter(n => n.props.source.includes('#2C84DB')).map(n => n.props.alt)
    const isThemed = [...switches, ...pictures(desk, 'class="tr"')].every(n => n.props.source.includes('prefers-color-scheme:light'))
    // plain and blank, their hover plate cleared: the desktop draws a Button's label, never its children
    const isPlainOver = [...['twinkle', 'speed', 'context', 'autoclose', 'sounds', 'promptButtons'], 'stay-10', 'stay-30', 'stay-60', 'next-off', 'next-everywhere'].every(k => {
      const b = desk.find(n => n.type === 'Button' && n.props.key === k)
      return b?.props.plain === true && b.props.hover?.backgroundColor === '#0000' && (b.children ?? []).length === 0
    })
    const cells = pictures(desk, 'class="tr"')
    const raised = cells.filter(n => n.props.source.includes('class="th"')).map(n => n.props.alt)
    const stayButtons = w => w.filter(n => n.type === 'Button' && String(n.props.key).startsWith('stay-'))
    const isDimOff = stayButtons(desk).every(n => n.props.dimColor)
    await E.press(desk, 'autoclose')
    const lit = stayButtons(await E.pane('settings', 'desktop')).filter(n => !n.props.dimColor).map(n => unpadded(n.props.label)).join()
    return [
      `blue switches ${blue.join()}; themed ${isThemed}; plain Buttons over them ${isPlainOver}; seconds and next-steps cells ${cells.length}, raised ${raised.join()}; dim while off ${isDimOff}; lit once on: ${lit}`,
      blue.join() === 'Effects: On,Model colours: On,Step at work: On,Amber on a question: On,Speed: On,Context bar: On,Prompt cache: On,Prompt buttons: On,Agents bar: On,Sounds: On,Chime on a question: On,Chime on the finish: On,Haiku titles and time estimates: On,Learn from past work: On,Buttons on the card: On,First one in the box: On,Suggest commands: On,Side chat: On,You should know: On' && switches.length === 21 && isThemed && isPlainOver && cells.length === 21 && raised.join() === 'Settings tab: Progress,Agent rows: 5,Stays for: 30 s,Next steps: Off,How many: 3,Shortest answer: 80' && isDimOff && lit === '30 s',
    ]
  },
  async settings_window_gives_its_lines_a_row_on_a_narrow_terminal() {
    // the desktop keeps a switch beside its words however narrow the pane; a track that leaves them no room goes under them
    const layout = async (surface, cols) => {
      globalThis.PANE_COLS = cols
      try {
        const w = await (await boot(file)).pane('settings', surface)
        return ['twinkle', 'stays'].map(k => w.find(n => n.type === 'Box' && n.props.key === `row-${k}`)?.props.flexDirection).join('/')
      } finally {
        delete globalThis.PANE_COLS
      }
    }
    const desk = await layout('desktop', 39)
    return [`desktop at 39 ${desk}`, desk === 'row/column']
  },
  async desktop_never_reads_the_appearance(E) {
    return withMachine({ TERM_PROGRAM: 'Apple_Terminal' }, async () => {
      await create(E)
      const pics = (await E.svgs()).length
      for (let i = 0; i < 20; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      return [`commands run ${E.procs.length}, pictures ${pics}`, E.procs.length === 0 && pics > 0]
    })
  },
  async terminal_buttons_only_where_clicks_land(E) {
    await create(E)
    const foot = async fs => (await E.footer('mobile', fs)).filter(n => n.type === 'Button').length
    const desk = (await E.footer('desktop', undefined)).filter(n => n.type === 'Button').length
    const r = [await foot(false), await foot(true), desk]
    // the footer's one button is the settings ⚙, drawn where a click reaches it
    return [`mobile footer ${r[0]}/${r[1]}, desktop ${r[2]}`, r.join() === '0,1,1']
  },
  async footer_reads_tokens_per_second(E) {
    // the footer is no button but a reading: a gauge and the main conversation's tokens per second. While a response
    // streams the figure is live; at its stop it is the API's output_tokens over the time from the first piece
    const label = async surface => {
      const nodes = await E.footer(surface, true)
      const text = nodes.filter(n => n.type === 'Text').flatMap(n => n.children).join('')
      const dim = nodes.find(n => n.type === 'Text')?.props?.dimColor
      return { text, dim }
    }
    const before = await label('desktop')
    // 36 characters every 50 ms is about 200 tokens a second at 3.6 characters a token
    const piece = { kind: 'text', index: 0, text: 'x'.repeat(36) }
    const pieces = [[{ kind: 'engine', ref: 1 }, 0], ...Array.from({ length: 30 }, (_, i) => [piece, i === 0 ? 0 : 50])]
    let live = null
    // a read that throws fails the case instead of the whole run, and the timer stops even when the stream throws
    let lost
    const watch = setInterval(() => label('desktop').then(l => {
      if (!l.dim && live === null) live = l.text
    }, err => (lost ??= err)), 120)
    const started = performance.now()
    let passed
    try {
      passed = await E.stream(pieces, { outputTokens: 300 })
    } finally {
      clearInterval(watch)
    }
    if (lost) throw lost
    const took = (performance.now() - started) / 1000
    const after = await label('desktop')
    const rate = Number(after.text.replace(/[^\d.]/g, ''))
    // an agent's stream on another model leaves the figure alone
    await E.stream([[piece, 0], [piece, 600]], { agentId: 'ag1', outputTokens: 999 })
    const untouched = (await label('desktop')).text === after.text
    const liveRate = Number(String(live).replace(/[^\d.]/g, ''))
    const ok =
      before.text.startsWith('⚡') && before.text.includes('– tok/s') && before.dim && passed.length === 32 &&
      live !== null && liveRate > 120 && liveRate < 300 &&
      after.dim && rate >= 300 / took - 1 && rate < 300 / (took - 0.2) && untouched
    return [`before "${before.text}"; live "${live}"; after "${after.text}" (≈${Math.round(300 / took)} over the whole stream); agent leaves it ${untouched}`, ok]
  },
  async hidden_thinking_counts_from_the_response_start(E) {
    // thinking arrives as empty pieces while its tokens are generated: the clock starts at the response's first piece,
    // and no live figure is shown while the model thinks out of sight
    const label = async () => {
      const t = (await E.footer('desktop', true)).find(n => n.type === 'Text')
      return { text: t.children.join(''), dim: t.props.dimColor }
    }
    const think = { kind: 'thinking', index: 0, text: '' }
    const pieces = [[{ kind: 'engine', ref: 1 }, 0], [think, 0], [think, 300], [think, 300], [think, 300], [{ kind: 'tool', index: 1, id: 'x', name: 'Read' }, 300], [{ kind: 'input', index: 1, json: '{"a":1}' }, 50]]
    let isBrightWhileThinking = false
    let lost
    const watch = setInterval(() => label().then(l => {
      if (!l.dim) isBrightWhileThinking = true
    }, err => (lost ??= err)), 100)
    const started = performance.now()
    try {
      await E.stream(pieces, { outputTokens: 120 })
    } finally {
      clearInterval(watch)
    }
    if (lost) throw lost
    const took = (performance.now() - started) / 1000
    const rate = Number((await label()).text.replace(/[^\d.]/g, ''))
    // counted from the first visible piece it would read 120 / 0.05 s
    const ok = !isBrightWhileThinking && rate >= 120 / took - 1 && rate < 120 / (took - 0.2)
    return [`${rate} tok/s over ${took.toFixed(2)} s (≈${Math.round(120 / took)}); bright while thinking ${isBrightWhileThinking}`, ok]
  },
  async speed_is_an_average_over_time(E) {
    // the figure is all the tokens over all the time of the recent responses, not a mean of their speeds: 200 tokens in
    // 1 s and 200 in 2 s read 400 / 3 s ≈ 133, not (200 + 100) / 2 = 150. Another model starts it over.
    // The meter reads performance.now() and the stream's waits are real timers, which fire a millisecond early or late
    // (999 ms makes 50 tokens read 50.05, over the "<= 50" bound), so the case runs on a virtual clock: a wait moves
    // the clock by exactly its length and nothing else does
    const realNow = performance.now
    const realSleep = E.sleep
    let clock = 1000
    performance.now = () => clock
    E.sleep = async ms => void (clock += ms)
    try {
      const text = async () => (await E.footer('desktop', true)).find(n => n.type === 'Text').children.join('')
      const rate = s => Number(s.replace(/[^\d.]/g, ''))
      const response = ms => [[{ kind: 'engine', ref: 1 }, 0], [{ kind: 'text', index: 0, text: 'x'.repeat(40) }, ms]]
      await E.stream(response(1000), { outputTokens: 200 })
      await E.stream(response(2000), { outputTokens: 200 })
      const both = rate(await text())
      await E.stream(response(1000), { outputTokens: 50, model: 'claude-haiku-5-5' })
      const other = rate(await text())
      // 400 tokens / 3 s = 133.3 shown as 133; a mean of the two speeds would read 150
      const ok = both === 133 && other === 50
      return [`two responses ${both} (time-weighted 133.3, mean of speeds would be 150); another model ${other}`, ok]
    } finally {
      performance.now = realNow
      E.sleep = realSleep
    }
  },
  async pill_glide_is_not_replayed(E) {
    // the desktop rebuilds the bar's picture when something near it redraws; a glide kept in it would play again and
    // the pill would jump back and slide forward each time, so once the glide has run the bar is drawn standing
    await create(E)
    await E.view('t')
    await E.call({ id: 't', next: true })
    const first = (await E.view('t')).track
    const gliding = first.includes('<animateTransform') && first.includes('begin="-0.000s"')
    E.tick(120)
    // drawn again mid-glide, it starts 0.12 s into its run, not from the old place
    const mid = (await E.view('t')).track
    const resumes = mid.includes('<animateTransform') && (mid.match(/begin="-0\.120s"/g) ?? []).length === 2
    E.tick(1000)
    const after = await E.view('t')
    const standing = !after.track.includes('<animateTransform')
    return [`glide drawn ${gliding}, drawn again mid-glide resumes at 0.12 s ${resumes}, drawn standing after ${standing}`, gliding && resumes && standing]
  },
  async finished_bar_is_drawn_standing_after_its_glide(E) {
    // a bar that jumps to done glides to the end; with nothing else to redraw it, the desktop would keep that picture
    // and replay the glide from the old place on a rebuild, so it is drawn once more, standing, after the glide
    await create(E)
    await E.view('t')
    const tickBefore = E.$.__get({ ref: { key: 'tick' }, initial: 0 })
    await E.call({ id: 't', state: 'done' })
    const gliding = (await E.view('t')).track.includes('<animateTransform')
    E.tick(700)
    await E.fireTimers()
    const redrawn = E.$.__get({ ref: { key: 'tick' }, initial: 0 }) > tickBefore
    const standing = !(await E.view('t')).track.includes('<animateTransform')
    return [`glide to done ${gliding}, redrawn after it ${redrawn}, standing ${standing}`, gliding && redrawn && standing]
  },
  async desktop_still_draws_svg(E) {
    await create(E)
    const svgs = await E.svgs()
    return [`${svgs.length} svg`, svgs.length > 0]
  },
  async live_clock_has_an_hours_face(E) {
    // past 99m the minutes-and-seconds face wrapped to 0m; from an hour on the clock reads "1h 05m"
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    const src = (await E.view('t')).strips.join('')
    const ok = /class="ph1"/.test(src) && /class="ph2"/.test(src) && />h<\/text>/.test(src) && /\.ph2\{animation:hm 3600s/.test(src)
    return [`minutes face ${/class="ph1"/.test(src)}, hours face ${/class="ph2"/.test(src)}`, ok]
  },
  async clock_last_letter_fits_its_window(E) {
    // the hours face ended in a wide "m" past its window's right side: "1h 21m" lost the m's last stem, on the pill
    // and on an agent's strip. Every unit letter needs its own width (wide in SF Pro) inside the window
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    E.tick(81 * 60_000)
    const v = await E.view('t')
    const need = { m: 11, s: 7, h: 7 }
    // and the space after "h" in "1h 21m" is the one after "m" in "12m 05s" (letters as wide as the mod's own table)
    const wide = { m: 9.6, h: 6.3 }
    const seen = []
    for (const [where, src] of [['pill', v.clock], ['strip', v.strips.join('')]]) {
      for (const [, id, x, w] of src.matchAll(/<clipPath id="(ck[^"]+)"><rect x="(-?[\d.]+)" y="[\d.]+" width="([\d.]+)"/g)) {
        const right = Number(x) + Number(w)
        const clock = src.slice(src.indexOf(`<clipPath id="${id}"`)).split('<clipPath id="ck')[1] ?? ''
        const unitAt = [...clock.matchAll(/<text x="(-?[\d.]+)" y="[\d.]+" class="[^"]*">([msh])<\/text>/g)].map(([, ux, u]) => [u, Number(ux)])
        const units = unitAt.map(([u, ux]) => [u, right - ux])
        const reel = cls => Number(clock.match(new RegExp(`<g class="${cls}"><text[^>]*><tspan x="(-?[\\d.]+)"`))?.[1])
        const after = (u, cls) => reel(cls) - ((unitAt.find(([l]) => l === u)?.[1] ?? NaN) + wide[u])
        seen.push([where, units, after('m', 'rs10'), after('h', 'rm6')])
      }
    }
    const ok = seen.length === 2 && seen.every(([, units, m, h]) => units.length === 4 && units.every(([u, room]) => room >= need[u]) && Math.abs(m - h) <= 1)
    return [seen.map(([where, units, m, h]) => `${where}: ${units.map(([u, room]) => `${u} ${room.toFixed(1)}px`).join(', ')}, space after m ${m.toFixed(1)} / after h ${h.toFixed(1)}`).join('; '), ok]
  },
  async unfinished_bar_never_reads_100(E) {
    const steps = Array.from({ length: 200 }, (_, i) => st(`S${i}`, i < 199 ? 'done' : 'active'))
    await E.call({ id: 't', title: 'Big', stages: [S('N', ...steps)] })
    const p = await pct(E, 't')
    return [`${p}, ${E.bar('t').state}`, p === '99%']
  },
  async resize_does_not_glide(E) {
    await E.call({ id: 't', title: 'R', stages: [S('One', 'A', 'B', 'C', 'D')] })
    await E.call({ id: 't', next: true })
    await E.call({ id: 't', next: true })
    const fill = async () => (await E.svgs()).map(p => p.source).find(x => x.includes('clip-path="url(#fill)"')) ?? ''
    globalThis.COLS = 120
    await fill()
    globalThis.COLS = 60
    const after = await fill()
    delete globalThis.COLS
    const glides = /<animate attributeName="width"/.test(after)
    return [`glide after resize ${glides}`, after !== '' && !glides]
  },
  async fold_button_folds_a_bars_agent_strips(E) {
    // issue #11: the chevron before ✕ folds the strips away and keeps the bar; ▸ shows them again
    await E.turnStart()
    // agents land on the newest open bar, so the bar that gets them is made last
    await create(E, 'u', three(), 'Docs')
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    await E.spawn('ag2', 'Read cart store')
    const desktop = async () => {
      const nodes = walkAll(await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } }))
      const chip = nodes.find(n => n.props?.key === 'foldchip-t')
      const icon = walkAll(chip?.children ?? []).find(n => n.type === 'Svg')?.props.source ?? ''
      return { fold: nodes.find(n => n.props?.key === 'fold-t'), arrow: icon.includes('m6 9 6 6 6-6') ? 'down' : icon.includes('m18 15-6-6-6 6') ? 'up' : 'none', foldU: nodes.find(n => n.props?.key === 'fold-u'), strips: nodes.filter(n => String(n.props?.key ?? '').startsWith('strip-t-')).length }
    }
    const a = await desktop()
    await a.fold.props.onPress()
    const b = await desktop()
    await b.fold.props.onPress()
    const c = await desktop()
    const ok = a.strips === 2 && a.arrow === 'up' && !a.foldU && b.strips === 0 && b.arrow === 'down' && !!E.bar('t') && c.strips === 2
    return [`strips ${a.strips} → fold → ${b.strips} (arrow ${a.arrow} → ${b.arrow}) → unfold → ${c.strips}; bar without agents has a button ${!!a.foldU}`, ok]
  },
  async fold_lasts_through_bar_updates(E) {
    // Claude moves a bar after every step: the fold must not come undone with it
    await E.turnStart()
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    await E.command('progress-agents')
    for (const op of [{ next: true }, { done: ['B'] }, { note: 'checking' }, { stages: three() }]) await E.call({ id: 't', ...op })
    const nodes = walkAll(await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } }))
    const strips = nodes.filter(n => String(n.props?.key ?? '').startsWith('strip-t-')).length
    return [`folded ${E.bar('t').isFolded}, strips ${strips}`, E.bar('t').isFolded === true && strips === 0]
  },
  async fold_keeps_the_rows_lined_up(E) {
    // every row keeps the fold cell; the desktop's tracks lie under the line that has it
    await E.turnStart()
    await create(E, 'u', three(), 'Docs')
    const plainDesktop = walkAll(await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } }))
    const plainTrack = plainDesktop.find(n => n.type === 'Svg' && /^Docs:/.test(n.props.alt)).props.width
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    const desktop = walkAll(await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } }))
    const cells = desktop.filter(n => n.type === 'Box' && n.props.width === 5 && !n.props.key).length
    const track = desktop.find(n => n.type === 'Svg' && /^Docs:/.test(n.props.alt)).props.width
    const ok = cells === 2 && track === plainTrack
    return [`desktop cells ${cells}, track ${plainTrack} → ${track}`, ok]
  },
  async folded_agents_stay_out_of_the_pill(E) {
    // folded means folded: the pill keeps its own words and does not count the agents
    await E.turnStart()
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    await E.spawn('ag2', 'Read cart store')
    await E.command('progress-agents')
    const track = (await E.svgs()).find(s => /^Task:/.test(s.alt)).source
    const counted = /running|\d done/.test(track)
    return [`desktop counts ${counted}`, !counted]
  },
  async strip_dots_stay_inside_and_sit_close(E) {
    // the running strip's dots stay inside its rounded ends, and with one-digit numbers the strip starts close to them
    await E.turnStart()
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    const src = (await E.view('t')).strips[0]
    const strip = src.match(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="16" rx="8" fill="#/)
    const [x0, y0, w] = strip.slice(1, 4).map(Number)
    const inside = (x, y) => Math.hypot(x - Math.max(x0 + 8, Math.min(x0 + w - 8, x)), y - (y0 + 8)) <= 8
    let dots = 0
    let out = 0
    for (const d of src.matchAll(/class="t\d" fill="[^"]+" fill-opacity="\.32" d="([^"]+)"/g))
      for (const m of d[1].matchAll(/M([\d.]+) ([\d.]+)/g)) {
        const [x, y] = [Number(m[1]), Number(m[2])]
        dots++
        if (![[x, y], [x + 2, y], [x, y + 2], [x + 2, y + 2]].every(([a, b]) => inside(a, b))) out++
      }
    return [`strip at x ${x0}, ${dots} dots, ${out} outside`, dots > 50 && out === 0 && x0 <= 30]
  },
  async fold_comes_back_after_a_restart(E) {
    // on the desktop (the terminal mod has its own): a restored bar keeps the choice but shows no button while it has no strips; its next agents arrive folded
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await create(A)
    await A.spawn('ag1', 'Scan routes')
    await A.command('progress-agents')
    A.tick(1000)
    await A.everyTick()
    const B = await boot(file, kept)
    const band = async () => walkAll(await B.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } }))
    const before = (await band()).some(n => n.props?.key === 'fold-t')
    await B.turnStart()
    await B.spawn('ag2', 'Next batch')
    const after = await band()
    const chip = walkAll(after.find(n => n.props?.key === 'foldchip-t')?.children ?? []).find(n => n.type === 'Svg')?.props.source ?? ''
    // the chevron points down while the strips are folded away
    const button = chip.includes('m6 9 6 6 6-6')
    const strips = after.some(n => String(n.props?.key ?? '').startsWith('strip-t-'))
    const ok = B.bar('t')?.isFolded === true && !before && button && !strips
    return [`restored folded ${B.bar('t')?.isFolded}, button before agents ${before}, then folded chevron ${button}, strips ${strips}`, ok]
  },
  async spawn_after_its_bar_closed_finds_the_agents_bar(E) {
    await E.turnStart()
    await create(E)
    await E.spawn('P', 'Parent agent')
    const tree = await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 120, hasSurvey: false } })
    let press
    const walk = n => {
      if (Array.isArray(n)) return n.forEach(walk)
      if (!n || typeof n !== 'object') return
      if (n.props?.key === 'close-t') press = n.props.onPress
      ;(n.children ?? []).forEach(walk)
    }
    walk(tree)
    await press()
    await E.spawn('C', 'Child agent', 'P')
    await E.turnComplete('C')
    E.tick(1000)
    await E.everyTick()
    const c = E.bar('agents:auto')?.agents.find(a => a.id === 'C')
    return [`child on ${c ? 'agents bar' : 'nothing'}: ${c?.state}, depth ${c?.depth}`, c?.state === 'done' && c.depth === 0]
  },
  async desktop_strip_text_reads_in_light_and_dark(E) {
    // issue #13: on the desktop a strip is a picture over a background the plugin is never told; every word on it
    // reads at WCAG AA in either scheme its media query picks, over the strip's own backing
    await create(E)
    for (const [id, title] of [['g1', 'Run the tests'], ['g2', 'Ask first'], ['g3', 'Break'], ['g4', 'Old one'], ['g5', 'Old two'], ['g6', 'Old three'], ['g7', 'Last one']]) await E.spawn(id, title)
    await E.step('g1', 'high')
    await E.agentTool('g1', 'Bash')
    await E.hold('g2')
    await E.turnComplete('g3', 'error')
    for (const id of ['g4', 'g5', 'g6', 'g7']) await E.turnComplete(id)
    const v = await E.view('t')
    const sheet = v.strips[0]?.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? ''
    // the sheet as a browser applies it in each scheme: the rules outside any @media, then those under the scheme's query
    const blocks = []
    let flat = ''
    for (let i = 0; i < sheet.length; ) {
      const at = sheet.indexOf('@media', i)
      if (at < 0) {
        flat += sheet.slice(i)
        break
      }
      flat += sheet.slice(i, at)
      const open = sheet.indexOf('{', at)
      let depth = 1
      let end = open + 1
      for (; end < sheet.length && depth > 0; end++) depth += sheet[end] === '{' ? 1 : sheet[end] === '}' ? -1 : 0
      blocks.push({ query: sheet.slice(at + 6, open).trim(), body: sheet.slice(open + 1, end - 1) })
      i = end
    }
    const rules = css => Object.fromEntries([...css.matchAll(/\.([\w-]+)\{(?:fill|color):(#[0-9A-Fa-f]{6})\}/g)].map(m => [m[1], toRgb(m[2])]))
    const under = q => rules(blocks.filter(b => b.query === q).map(b => b.body).join(''))
    const schemes = { dark: { ...rules(flat), ...under('(prefers-color-scheme:dark)') }, light: { ...rules(flat), ...under('(prefers-color-scheme:light)') } }
    // the gutter sits on the app's own background, not on the strip's backing
    const PAGES = { dark: ['#1F1E1D', '#262624'], light: ['#FFFFFF', '#FAF9F5'] }
    const worst = {}
    const seen = new Set()
    const isDark = c => c !== undefined && luminance(c) < 0.05
    const isLight = c => c !== undefined && luminance(c) > 0.7
    if (!(isDark(schemes.dark.sb) && isLight(schemes.dark.sn))) seen.add('the dark scheme is not light text on a dark backing')
    if (!(isLight(schemes.light.sb) && isDark(schemes.light.sn))) seen.add('the light scheme is not dark text on a light backing')
    for (const [name, k] of Object.entries(schemes)) {
      let min = Infinity
      const check = (fg, bg, what) => {
        if (!fg || !bg) {
          seen.add(`${name} ${what} unpaired`)
          min = 0
          return
        }
        min = Math.min(min, contrast(fg, bg))
      }
      for (const src of v.strips) {
        const sb = src.indexOf('class="sb"')
        if (sb < 0) seen.add('no backing')
        else if ([src.search(/class="g[um]"/), src.search(/fill-opacity="\.1\d"/)].some(x => x >= 0 && x < sb)) seen.add('backing drawn over the gutter or the tint')
        if (/style="fill:/.test(src)) seen.add('inline fill')
        const tint = src.match(/fill="(#[0-9A-Fa-f]{6})" fill-opacity="(\.\d+)"/)
        const back = tint && k.sb ? over(k.sb, toRgb(tint[1]), Number(tint[2])) : null
        if (src.includes('class="sn"')) check(k.sn, back, 'name')
        if (/class="(?:sn )?st"/.test(src)) check(k.st, back, 'dim')
        for (const m of src.matchAll(/ w-(\w+)/g)) check(k[`w-${m[1]}`], back, `word ${m[1]}`)
        for (const page of PAGES[name]) {
          if (src.includes('class="gu"')) check(k.gu, toRgb(page), 'gutter')
          if (src.includes('class="gm"')) check(k.gm, toRgb(page), 'more gutter')
        }
      }
      worst[name] = min
    }
    const words = new Set([...v.strips.join('').matchAll(/class="sn w-(\w+)/g)].map(m => m[1]))
    const kc = v.track.match(/\.kc\{[^}]*\}/)?.[0] ?? ''
    const ok = worst.dark >= 4.5 && worst.light >= 4.5 && seen.size === 0 && words.has('running') && words.has('waiting') && v.strips.some(s => s.includes('class="gm"')) && !kc.includes('opacity')
    return [`worst dark ${worst.dark.toFixed(2)}, light ${worst.light.toFixed(2)}; words ${[...words]}; ${[...seen].join(', ') || 'backed, no inline fills'}; pill count ${kc}`, ok]
  },
  async bars_keep_what_is_drawn_under_them(E) {
    // issue #15: the host's own line above the prompt, and other plugins', stay under the bars on the desktop
    let asked = 0
    globalThis.BELOW = () => (asked++, { type: 'Text', props: { key: 'host' }, children: ['host line'] })
    try {
      await create(E)
      const desktop = walkAll(await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } }))
      const deskHost = desktop.findIndex(n => n.props?.key === 'host')
      const deskBar = desktop.findIndex(n => n.type === 'Svg')
      const ok = deskBar >= 0 && deskHost > deskBar && asked === 1
      return [`desktop bar at ${deskBar}, host at ${deskHost}; next asked ${asked}x in 1 draw`, ok]
    } finally {
      delete globalThis.BELOW
    }
  },
  async empty_drawing_below_adds_no_gap(E) {
    // an empty Box from below would only leave the gap under the bars, so the band is taller at the bottom than the top
    globalThis.BELOW = () => ({ type: 'Box', props: {}, children: [] })
    try {
      await create(E)
      const desktop = await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } })
      const gapped = [desktop].filter(t => { const last = t?.children?.at(-1); return Number(t?.props?.gap) > 0 && last?.type === 'Box' && (last.children ?? []).length === 0 && Object.keys(last.props ?? {}).length === 0 })
      const drawn = [desktop].filter(t => (t?.children ?? []).length > 1).length
      return [`gap over an empty drawing on ${gapped.length} surface(s), bars on ${drawn}`, gapped.length === 0 && drawn === 1]
    } finally {
      delete globalThis.BELOW
    }
  },
  async drawing_below_without_children_stays(E) {
    // issue #15: what is drawn under the bars stays while they show. Another mod's divider is a Box that draws by
    // itself (a border, a background) with no children; it keeps its place under the bars, the gap above it
    const seen = []
    try {
      await create(E)
      for (const [name, props] of [['bordered rule', { key: 'host', borderStyle: 'single', borderTop: true, width: 40 }], ['coloured block', { key: 'host', backgroundColor: 'red', height: 1 }]]) {
        globalThis.BELOW = () => ({ type: 'Box', props, children: [] })
        const desktop = await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 140, hasSurvey: false } })
        const kept = [desktop].map(t => t?.children?.at(-1)?.props?.key === 'host' && Number(t?.props?.gap) === 1)
        seen.push([name, ...kept])
      }
    } finally {
      delete globalThis.BELOW
    }
    return [seen.map(([n, d]) => `${n}: desktop ${d}`).join('; '), seen.every(([, d]) => d)]
  },
  async cut_labels_keep_emoji_whole(E) {
    // a step title with emoji, cut to fit the pill or a tip, loses whole characters: half an emoji shows as "�" and
    // the picture's source no longer encodes
    const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
    let total = 0
    const broken = []
    try {
      for (const cols of [60, 75, 95, 130]) {
        for (const n of [4, 6, 10, 20]) {
          globalThis.COLS = cols
          await E.call({ id: 'e', title: 'Emoji', stages: [S('Build', st('A', 'done'), st('Ship 🚀 '.repeat(n).trim(), 'active'), 'B'), S('Two', 'C')] })
          for (const s of await E.svgs()) {
            total++
            let encodes = true
            try {
              encodeURIComponent(s.source)
            } catch {
              encodes = false
            }
            if (lone.test(s.source) || !encodes) broken.push(`${cols}/${n}`)
          }
        }
      }
    } finally {
      delete globalThis.COLS
    }
    return [`${broken.length} of ${total} pictures with half an emoji${broken.length ? `: ${broken.slice(0, 4).join(', ')}` : ''}`, total > 0 && broken.length === 0]
  },
  async long_tips_are_cut_in_one_pass(E) {
    // a narrow track with many long step titles: each tip was cut a letter at a time, measuring the whole title again,
    // so a redraw after a plan change took ~70 times as long as the same plan with short titles; one pass takes ~10
    // times. The two are timed in turn, so the ratio holds on a busy machine (~20 there), unlike a time in ms
    const long = i => `Step ${i}: update the request handler and all of its tests so that the new contract holds in every single caller`
    const short = i => `Step ${i}`
    const plan = title => Array.from({ length: 10 }, (_, s) => S(`Stage ${s + 1}`, ...Array.from({ length: 30 }, (_, j) => title(s * 30 + j))))
    const ratios = []
    let drawn = 0
    const Short = await boot(file)
    try {
      await E.call({ id: 'b', title: 'B', stages: plan(long) })
      await Short.call({ id: 'b', title: 'B', stages: plan(short) })
      globalThis.COLS = 60
      drawn = (await E.svgs()).length
      await Short.svgs()
      const redraw = async (T, title, k) => {
        await T.call({ id: 'b', active: title(k + 1) })
        T.tick(1000)
        const t0 = performance.now()
        await T.svgs()
        return performance.now() - t0
      }
      for (let k = 0; k < 5; k++) ratios.push((await redraw(E, long, k)) / (await redraw(Short, short, k)))
    } finally {
      delete globalThis.COLS
    }
    const median = [...ratios].sort((a, b) => a - b)[2]
    return [`redraw with long titles ${ratios.map(r => r.toFixed(1)).join('/')}x the short ones, median ${median.toFixed(1)}x, pictures ${drawn}`, drawn > 0 && median < 40]
  },
  async next_task_leaves_the_last_ones_strips(E) {
    // the next task under a finished bar's id starts without the last task's strips: a failed one would stay for good
    await E.updatePlan({ intro: 'Fix login', items: [{ content: 'Patch', status: 'in_progress' }, { content: 'Test', status: 'pending' }], scope: 'first_task' })
    await E.spawn('ag1', 'Run e2e suite')
    await E.agentTool('ag1', 'Bash')
    await E.turnComplete('ag1', 'error')
    await E.updatePlan({ advance: true })
    await E.updatePlan({ advance: true })
    E.tick(3_600_000)
    await E.updatePlan({ intro: 'Add dark mode', items: [{ content: 'Tokens', status: 'in_progress' }, { content: 'Toggle', status: 'pending' }], scope: 'new_task' })
    const v = await E.view('session')
    const ok = (E.bar('session').agents ?? []).length === 0 && v.strips.length === 0
    return [`agents ${(E.bar('session').agents ?? []).length}, strips ${v.strips.length}`, ok]
  },
  async pane_teammate_strip_wakes_for_its_next_turn(E) {
    // a teammate in a pane of its own sends nothing here: the list says idle between its turns, which ends its strip
    // for now, and running again when its next turn starts, which sets the strip going again
    await E.call({ id: 'main', title: 'Main', stages: [S('One', st('A', 'active'), 'B')] })
    await E.spawn('T', 'Pane teammate')
    E.tick(1000)
    await E.everyTick()
    E.agentRows.get('T').status = 'idle'
    E.tick(1000)
    await E.everyTick()
    const idle = E.bar('main').agents.find(a => a.id === 'T')?.state
    E.agentRows.get('T').status = 'running'
    E.tick(1000)
    await E.everyTick()
    const again = E.bar('main').agents.find(a => a.id === 'T')?.state
    E.tick(15_000)
    await E.everyTick()
    const strips = (await E.view('main')).strips.length
    return [`idle → ${idle}, running again → ${again}, strips 15 s later ${strips}`, idle === 'done' && again === 'running' && strips === 1]
  },
  async next_task_child_without_its_parent_is_on_top(E) {
    // the next task keeps the last one's strips still at work; a child whose parent finished is drawn at the top, not
    // under an arrow pointing at a row that is no longer there
    await E.updatePlan({ intro: 'Fix login', items: [{ content: 'Patch', status: 'in_progress' }, { content: 'Test', status: 'pending' }], scope: 'first_task' })
    await E.spawn('P', 'Parent')
    await E.spawn('K', 'Child', 'P')
    await E.turnComplete('P')
    await E.updatePlan({ advance: true })
    await E.updatePlan({ advance: true })
    await E.updatePlan({ intro: 'Add dark mode', items: [{ content: 'Tokens', status: 'in_progress' }, { content: 'Toggle', status: 'pending' }], scope: 'new_task' })
    const kept = (E.bar('session').agents ?? []).map(a => `${a.id}:${a.state}:${a.depth}`).join(' ')
    const v = await E.view('session')
    const arrows = v.strips.filter(x => x.includes('\u21b3')).length
    return [`kept ${kept}, strips ${v.strips.length}, with an arrow ${arrows}`, kept === 'K:running:0' && v.strips.length === 1 && arrows === 0]
  },
  async footer_speed_comes_back_after_a_clear(E) {
    // /clear wipes the footer's figure with the state; the next response writes it again even when it reads the same
    const text = { kind: 'text', index: 0, text: 'x'.repeat(36) }
    const label = async () => (await E.footer('desktop', false)).filter(n => n.type === 'Text').map(n => (n.children ?? []).join('')).join(' ')
    await E.stream([[{ kind: 'engine', ref: 1 }, 0], ...Array.from({ length: 30 }, (_, i) => [text, i ? 50 : 0])], { outputTokens: 300 })
    const before = await label()
    await E.sessionEnd('clear')
    E.switchSession('session-2')
    const wiped = await label()
    await E.stream([[{ kind: 'engine', ref: 2 }, 0], [text, 0], [text, 50]], { outputTokens: 10 })
    const after = await label()
    const figure = x => x.match(/\d+ tok\/s/)?.[0] ?? null
    return [`before "${before.trim()}", wiped "${wiped.trim()}", after a short reply "${after.trim()}"`, figure(before) !== null && figure(wiped) === null && figure(after) === figure(before)]
  },
  async line_names_the_stage_of_its_step(E) {
    // Claude finishes steps out of order: a step ahead marked done with the old one left active, or a jump to a later
    // step over open ones. The line under the bar names the step at work with the stage that step belongs to
    const stages = [S('Audit', 'Crawl', 'Check live', 'List issues'), S('Fix', 'Meta', 'Images'), S('Ship', 'Deploy', 'Verify')]
    const line = async title => {
      const app = (await E.svgs()).filter(s => s.alt.startsWith('now: ')).map(s => s.source.match(/class="sn sg">([^<]*)/)?.[1])
      return app[title === 'Site' ? 0 : 1]
    }
    await E.call({ id: 't', title: 'Site', stages })
    await E.call({ id: 't', done: ['Check live', 'List issues', 'Meta'] })
    await E.call({ id: 'q', title: 'Jump', stages })
    await E.call({ id: 'q', active: 'Deploy' })
    const [ahead, jump] = [await line('Site'), await line('Jump')]
    return [`done ahead: ${ahead}; jump to Deploy: ${jump}`, ahead === 'Audit: Crawl' && jump === 'Ship: Deploy']
  },
  async mark_ahead_names_what_starts_there(E) {
    // a mark the bar has passed names what ended there; one still ahead names what starts there
    await E.call({ id: 'p', title: 'Site', stages: [S('Audit', 'Crawl', 'Check live'), S('Fix', 'Meta', 'Images')] })
    await E.call({ id: 'p', next: true })
    const tips = [...(await E.view('p')).overlay.matchAll(/class="tt">([^<]*)</g)].map(m => m[1].replace('&gt;', '>'))
    const ok = tips[0]?.startsWith('Crawl') && tips[1] === 'Fix' && tips[2] === 'Images'
    return [tips.join(' | '), ok]
  },
  async pill_holds_no_names(E) {
    // the pill is small whatever the stage and the step are called: the time left, or the place in the count where no time
    // is to be told; the names stand in the line under the bar
    const seen = []
    globalThis.COLS = 200
    try {
      for (const [stage, step] of [['Audit', 'Crawl'], ['W'.repeat(40), 'Deploy'], ['Build', 'M'.repeat(60)]]) {
        await E.call({ id: 'p', title: 'Pill', stages: [S(stage, st(step, 'active'), 'Next')] })
        const track = (await E.svgs()).find(s => !s.isInteractive && s.alt.startsWith('Pill:')).source
        const w = Math.max(...[...track.matchAll(/<rect x="-[\d.]+" y="0" width="([\d.]+)" height="22" rx="11"/g)].map(m => Number(m[1])))
        seen.push([track.match(/class="kt">([^<]*)/)?.[1], w])
      }
    } finally {
      delete globalThis.COLS
    }
    return [`${seen.map(([t, w]) => `"${t}" ${w} px`).join(', ')}`, seen.every(([t, w]) => t === '1 of 2' && w <= 72)]
  },
  async tip_fits_its_words(E) {
    // a tip's box is sized from a measured guess of its words (spaces, the dot and narrow letters count narrow), and its
    // text is centred in it, so "Crawl · 8s" gets no long empty tail on the right
    await E.call({ id: 't', title: 'Site', stages: [S('Audit', 'Crawl', 'Check live', 'List issues'), S('Fix', 'Meta')] })
    E.tick(8000)
    await E.call({ id: 't', next: true })
    const ov = (await E.view('t')).overlay
    const tip = ov.match(/<g class="tp p1"><rect x="[\d.]+" y="2" width="([\d.]+)"[^>]*\/><text[^>]*text-anchor="middle"[^>]*>([^<]*)</)
    const width = Number(tip?.[1])
    // Segoe UI draws "Crawl · 8s" at 11px about 46px wide; 8px of padding each side
    const ok = tip?.[2] === 'Crawl · 8s' && width >= 60 && width <= 70
    return [`"${tip?.[2]}" in a ${width}px box`, ok]
  },
  // audit render-cache: B40, B50, B38
  async pill_glide_goes_on_through_an_agent_event(E) {
    // the bar moves on and an agent calls a tool a moment later: the pill keeps gliding from where it set off instead
    // of jumping to its new place, and the agent's strip keeps its change of word when the band is drawn again
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    await E.view('t')
    await E.call({ id: 't', next: true })
    const from = (await E.view('t')).track.match(/<animateTransform[^>]*from="([\d.]+) 0"/)?.[1]
    E.tick(100)
    await E.agentTool('ag1', 'Grep')
    const mid = await E.view('t')
    const goesOn = from !== undefined && mid.track.match(/<animateTransform[^>]*from="([\d.]+) 0"[^>]*begin="-0\.100s"/)?.[1] === from
    const morphs = mid.strips[0]?.includes(' mo ') ?? false
    E.tick(50)
    const kept = (await E.view('t')).strips[0]?.includes(' mo ') ?? false
    return [`glide from ${from}, 0.1 s later after an agent's tool it goes on ${goesOn}, word morph ${morphs}, kept on a redraw ${kept}`, goesOn && morphs && kept]
  },
  async reduced_motion_stills_glides_and_flows(E) {
    // with "reduce motion" on, the pill and the fill stand at their new place at once and a strip takes its new colour
    // without a flow: every SMIL animation sits in an element that reduced motion hides, a still copy shown instead
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    await E.view('t')
    await E.call({ id: 't', next: true })
    await E.turnComplete('ag1', 'error')
    const v = await E.view('t')
    const check = src => {
      const at = src.indexOf('@media (prefers-reduced-motion:reduce){')
      let end = src.indexOf('{', at) + 1
      for (let depth = 1; at >= 0 && depth > 0 && end < src.length; end++) depth += src[end] === '{' ? 1 : src[end] === '}' ? -1 : 0
      const reduced = at >= 0 ? src.slice(at, end) : ''
      const outside = at >= 0 ? src.slice(0, at) + src.slice(end) : src
      const hidden = new Set([...reduced.matchAll(/\.([\w-]+)\{display:none\}/g)].map(m => m[1]))
      const still = new Set([...outside.matchAll(/\.([\w-]+)\{display:none\}/g)].map(m => m[1]).filter(c => new RegExp(`\\.${c}\\{display:(?!none)`).test(reduced)))
      const classes = attrs => (attrs.match(/class="([^"]*)"/)?.[1] ?? '').split(' ')
      const moving = [...src.matchAll(/<\w+([^<>]*)><animate/g)].map(m => classes(m[1]))
      const copies = [...src.matchAll(/<\w+([^<>]*?)\/?>/g)].filter(m => classes(m[1]).some(c => still.has(c))).length
      return { animations: moving.length, isHidden: moving.length > 0 && moving.every(cs => cs.some(c => hidden.has(c))), copies }
    }
    const track = check(v.track)
    const strip = check(v.strips[0] ?? '')
    const ok = track.isHidden && track.copies >= track.animations && strip.isHidden && strip.copies >= strip.animations
    return [`track: ${track.animations} animations, hidden under reduced motion ${track.isHidden}, ${track.copies} still copies; strip: ${strip.animations}, ${strip.isHidden}, ${strip.copies}`, ok]
  },
  async long_plan_keeps_every_bar_drawn(E) {
    // a plan of 360 steps with ordinary titles next to a small bar: past 131072 characters in one picture the engine
    // draws none of the bars, so every picture stays under it, and the long bar keeps its tips where they fit
    const title = i => `Step ${i}: update the handler and its tests so the new contract holds in every caller`
    const stages = [0, 1, 2, 3, 4].map(s => S(`Stage ${s + 1}`, ...Array.from({ length: 72 }, (_, j) => title(s * 72 + j))))
    await E.call({ id: 'big', title: 'Big', stages })
    await create(E, 's', three(), 'Small')
    globalThis.COLS = 200
    let svgs
    try {
      svgs = await E.svgs()
    } finally {
      delete globalThis.COLS
    }
    const longest = Math.max(...svgs.map(s => s.source.length))
    const bigAt = svgs.findIndex(s => s.alt.startsWith('Big:'))
    const tips = (svgs.slice(bigAt + 1).find(s => s.isInteractive)?.source.match(/class="tp p/g) ?? []).length
    const hasSmall = svgs.some(s => s.alt.startsWith('Small:'))
    return [`longest picture ${longest} characters, ${tips} tips on the long bar, small bar drawn ${hasSmall}`, longest <= 131072 && tips > 50 && hasSmall]
  },
  // audit look: B44, B45, B48, B47
  async russian_and_wide_names_fit_their_tip() {
    // a stage and step named in Russian, Korean or with emoji stay inside the tip over their mark,
    // as Segoe UI really draws them (whole labels measured in Chromium: the stage at 12px 500, the step at 11px 400)
    const STEP_W = { 'Пишем шаблоны': 86.7, 'Щупаем мышью': 83.3, 'Сжимаем шрифты': 92.7, '스키마 작성': 58.0, '✅ Check 🔥': 65.6 }
    const seen = []
    let ok = true
    for (const [stage, step] of [['Сборка', 'Пишем шаблоны'], ['Фиксы', 'Щупаем мышью'], ['Шаблоны', 'Сжимаем шрифты'], ['데이터베이스', '스키마 작성'], ['🚀 Deploy', '✅ Check 🔥']]) {
      const F = await boot(file)
      await F.call({ id: 't', title: 'Task', stages: [S('One', st('x', 'active'), step, 'z'), S('Two', 'c')] })
      const tw = Number((await F.view('t')).overlay.match(/<g class="tp p1"><rect x="[\d.]+" y="2" width="([\d.]+)"/)?.[1])
      const tip = (tw - STEP_W[step]) / 2
      if (!(tip >= 4)) ok = false
      seen.push(`${stage} | ${step}: tip ${tip.toFixed(1)}`)
    }
    return [seen.join('; '), ok]
  },
  async marks_show_in_the_light_theme() {
    // in a light theme the stage capsules and step dots behind and ahead of the pill stand out from the track at 3:1
    // (WCAG 1.4.11), as in the dark theme
    const steps = n => Array.from({ length: n }, (_, i) => `S${i}`)
    const stages = () => [S('One', st('S0', 'done'), st('S1', 'done'), st('S2', 'done')), S('Two', st('S0', 'done'), st('S1', 'done'), st('S2', 'done')), S('Three', st('S0', 'done'), st('S1', 'active'), 'S2'), S('Four', ...steps(3))]
    const color = c => (c.startsWith('rgb') ? c.match(/\d+/g).map(Number) : toRgb(c))
    const E = await boot(file)
    await E.call({ id: 't', title: 'Task', stages: stages() })
    const t = (await E.view('t')).track
    const fx = Number(t.match(/<clipPath id="fill"><rect width="([\d.]+)"/)[1])
    const grad = [...t.matchAll(/stop-color="(rgb\([^)]*\))" stop-opacity="([.\d]+)"/g)].map(m => ({ c: color(m[1]), a: Number(m[2]) }))
    const lightCss = t.match(/@media \(prefers-color-scheme:light\)\{((?:\.[\w-]+\{[^}]*\})*)\}/)?.[1] ?? ''
    const rules = Object.fromEntries([...lightCss.matchAll(/\.([\w-]+)\{([^}]*)\}/g)].map(m => [m[1], Object.fromEntries(m[2].split(';').map(d => d.split(':')))]))
    const worst = { light: Infinity, dark: Infinity }
    let marks = 0
    for (const [theme, page] of [['light', [255, 255, 255]], ['dark', [31, 30, 29]]]) {
      const track = over(page, [128, 128, 128], 0.16)
      for (const m of t.matchAll(/<(rect|circle)(?: class="([\w-]+)")? (?:x|cx)="([\d.]+)"[^>]*?fill="([^"]+)" opacity="([.\d]+)"\/>/g)) {
        const x = Number(m[3]) + (m[1] === 'rect' ? 1.5 : 0)
        const rule = theme === 'light' ? (rules[m[2]] ?? {}) : {}
        const g = grad[0].a + (grad[1].a - grad[0].a) * Math.min(1, x / fx)
        const under = x < fx ? over(track, grad[0].c, g) : track
        const mark = over(under, color(rule.fill ?? m[4]), Number(rule.opacity ?? m[5]))
        worst[theme] = Math.min(worst[theme], contrast(mark, under))
        if (theme === 'light') marks++
      }
    }
    const ok = marks >= 10 && worst.light >= 3 && worst.dark >= 3
    return [`${marks} marks: worst light ${worst.light.toFixed(2)}, dark ${worst.dark.toFixed(2)}`, ok]
  },
  async words_read_on_the_amber_pill(E) {
    // a bar waiting for an answer turns its pill amber and says so in its line, and the words on the pill read at AA (4.5:1)
    await E.call({ id: 'p', title: 'Site', stages: [S('Audit', 'Crawl', 'Check live'), S('Fix', 'Meta')] })
    await E.call({ id: 'p', next: true })
    await E.call({ id: 'p', state: 'needs_input', note: 'Which pages?' })
    const track = (await E.view('p')).track
    const pill = track.match(/<rect x="[-\d.]+" y="0" width="[\d.]+" height="22" rx="11" fill="(#[0-9A-F]{6})"/i)?.[1]
    const op = 1
    const line = (await E.svgs()).find(s => s.alt.startsWith('now: '))?.source ?? ''
    const step = track.match(/class="kt">([^<]*)</)?.[1]
    const c = contrast(over(toRgb(pill), [255, 255, 255], op), toRgb(pill))
    return [`"${step}" white at ${op} on ${pill}: ${c.toFixed(2)}:1`, pill === '#AD6400' && step === '2 of 3' && line.includes('waiting for you') && c >= 4.5]
  },
  async alt_says_failed_or_waiting(E) {
    // a screen reader hears that a bar waits for an answer or failed (and where), note or not, and the hover layer
    // reads the step times instead of asking for a mouse
    await E.call({ id: 't', title: 'Deploy', stages: [S('Audit', 'Crawl', 'Check live'), S('Fix', 'Meta')] })
    E.tick(8000)
    await E.call({ id: 't', next: true })
    const alts = async () => (await E.svgs()).filter(s => s.alt.startsWith('Deploy:')).map(s => s.alt)
    const running = await alts()
    await E.call({ id: 't', state: 'needs_input' })
    const waiting = await alts()
    await E.call({ id: 't', failed: 'Check live' })
    const failed = await alts()
    const ok =
      !/waiting|failed/.test(running[0]) && waiting[0]?.includes('waiting for your answer') && failed[0]?.includes('failed at Check live') &&
      [running, waiting, failed].every(a => a.length === 2 && !/hover/.test(a[1])) && running[1] === 'Deploy: Crawl took 8s'
    return [[running, waiting, failed].map(a => a.join(' / ')).join(' | '), ok]
  },
  // audit agent-text: B15, B05, B06
  async mcp_strip_word_names_the_action(E) {
    // an agent at work in the browser reads "browser_take_screenshot" on its strip, not "mcp__plugin_playwr…"
    await create(E)
    await E.spawn('ag1', 'Check the page')
    await E.agentTool('ag1', 'mcp__plugin_playwright_playwright__browser_take_screenshot')
    const desk = (await E.view('t')).strips[0]
    const word = desk.match(/text-anchor="end" class="sn w-running[^"]*">([^<]*)</)?.[1]
    const ok = word === 'browser_take_screenshot'
    return [`desktop "${word}"`, ok]
  },
  async long_tool_word_leaves_the_name_alone(E) {
    // in a half-screen window a long tool name is cut short before the clock, so it never lies over the agent's name
    await create(E)
    await E.spawn('ag1', 'Check the checkout page in the browser')
    await E.agentTool('ag1', 'mcp__plugin_playwright_playwright__a_very_long_tool_name_for_the_browser_screenshot')
    globalThis.COLS = 80
    let strip
    try {
      strip = (await E.svgs()).find(s => s.alt?.startsWith('agent '))
    } finally {
      delete globalThis.COLS
    }
    const tw = s => [...s].reduce((w, ch) => w + (/[ilI.,:;'|!]/.test(ch) ? 3.4 : /[mwMW]/.test(ch) ? 9.5 : 6.2), 0)
    const word = strip.source.match(/<text x="([\d.]+)" y="[\d.]+" text-anchor="end" class="sn w-running[^"]*">([^<]*)</)
    const name = strip.source.match(/<text x="([\d.]+)" y="[\d.]+" class="sn">(.*?)<\/text>/)
    const nameText = name[2].replace(/<[^>]*>/g, '')
    const nameEnd = Number(name[1]) + tw(nameText)
    const wordStart = Number(word[1]) - tw(word[2])
    const ok = wordStart > nameEnd && word[2].endsWith('…') && nameText.length > 10
    return [`name "${nameText}" ends x=${nameEnd.toFixed(0)}, word "${word[2]}" starts x=${wordStart.toFixed(0)}`, ok]
  },
  async bracket_in_agent_title_stays_bright(E) {
    // "Fix login (part 2) of the form" reads whole in the name's colour; only "(haiku 4.5)" after it takes the model's
    await create(E)
    await E.spawn('ag1', 'Fix login (part 2) of the form')
    const desk = (await E.view('t')).strips[0]
    const dim = desk.match(/<tspan class="m-haiku">([^<]*)</)?.[1]
    const ok = dim === ' (haiku 4.5)'
    return [`desktop dim "${dim}"`, ok]
  },
  // audit agents: B09, B11, B16, B19
  async resumed_agent_shows_its_new_work(E) {
    // an agent that finished and is sent another message works again under the same id: its strip runs again,
    // stays in view while it works and shows how the new run ended, instead of a green "Done" that folds away
    await create(E)
    await E.spawn('ag1', 'Scan imports')
    await E.agentTool('ag1', 'Grep')
    await E.turnComplete('ag1')
    const first = E.bar('t').agents[0]
    await E.agentTool('ag1', 'Bash')
    const again = E.bar('t').agents[0]
    for (let i = 0; i < 7; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const strips = (await E.view('t')).strips.length
    await E.turnComplete('ag1', 'error')
    const last = E.bar('t').agents[0]
    const shown = `${first.state}/${first.tool} → ${again.state}/${again.tool}, ${strips} strips after 7 s → ${last.state}/${last.tool}`
    return [shown, first.state === 'done' && again.state === 'running' && again.tool === 'Bash' && strips === 1 && last.state === 'error' && last.tool === 'Failed']
  },
  async agent_with_no_end_settles_by_the_list(E) {
    // a teammate in a terminal pane of its own sends no turn.complete here: once the engine's list says it waits for a
    // message its strip is done, but it is alive and may wake: the finished bar stays, with no frame clock running,
    // until the teammate shuts down, and then leaves with auto-close on instead of ticking for an hour
    await E.command('progress-autoclose')
    await create(E, 't', [S('One', st('A', 'active'))])
    await E.spawn('reviewer@team', 'Reviewer teammate')
    await E.call({ id: 't', state: 'done' })
    await E.svgs()
    E.tick(1000)
    await E.everyTick()
    E.agentRows.get('reviewer@team').status = 'idle'
    for (let i = 0; i < 60; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const isKept = !!E.bar('t')
    E.agentRows.get('reviewer@team').status = 'completed'
    for (let i = 0; i < 60; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const isGone = !E.bar('t')
    // the band redraws without the bar
    const drawn = (await E.svgs()).length
    // an agent whose row the engine dropped after it was listed has ended; a workflow's, never listed, waits for its end
    await create(E, 'u', [S('One', st('A', 'active'))])
    await E.spawn('lost', 'Lost finish')
    await E.spawn('wf', 'Workflow agent')
    E.agentRows.delete('wf')
    E.tick(1000)
    await E.everyTick()
    E.agentRows.delete('lost')
    E.tick(1000)
    await E.everyTick()
    const states = E.bar('u').agents.map(a => `${a.id}:${a.state}`).join(' ')
    return [`teammate bar kept while resting ${isKept}, gone after it shut down ${isGone}, ${drawn} pictures drawn, ${states}`, isKept && isGone && drawn === 0 && states === 'lost:done wf:running']
  },
  async answer_on_a_finished_bar_closes_it(E) {
    // all steps done, Claude asks "Publish now?" and the person answers: the bar is done with its tick, not running
    // at 99%, and with auto-close on it leaves
    await E.command('progress-autoclose')
    await E.call({ id: 'rel', title: 'Release', stages: [S('Ship', st('Publish', 'active'))] })
    await E.call({ id: 'rel', next: true })
    await E.call({ id: 'rel', state: 'needs_input', note: 'Publish to npm now?' })
    await E.raw('prompt.submit', { origin: { kind: 'composer' }, text: 'yes', context: [] })
    const after = `${E.bar('rel')?.state} ${(await E.view('rel'))?.alt}`
    for (let i = 0; i < 40; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    return [`after the answer: ${after}; there after 40 s ${!!E.bar('rel')}`, after.startsWith('done Release: done') && !E.bar('rel')]
  },
  // audit meter: B01
  async server_tool_wait_is_not_writing(E) {
    // a response that waits mid-way on a tool the API runs itself (the advisor) reads its writing speed, not 3x less:
    // the figure dims through the wait instead of standing bright and frozen, and does not drop once the text resumes
    const label = async () => {
      const t = (await E.footer('desktop', true)).find(n => n.type === 'Text')
      return { text: t.children.join(''), dim: Boolean(t.props.dimColor) }
    }
    const rate = s => Number(s.replace(/[^\d.]/g, ''))
    // when the last piece before the wait and the one that ends it really arrive: a busy machine delays both
    const seen = {}
    const marked = (name, chunk) => ({
      ...chunk,
      get kind() {
        seen[name] ??= performance.now()
        return chunk.kind
      },
    })
    // 18 characters every 60 ms is about 83 tokens a second at 3.6 characters a token
    const piece = () => ({ kind: 'text', index: 0, text: 'x'.repeat(18) })
    const run = n => Array.from({ length: n }, () => [piece(), 60])
    const before = [...run(19), [marked('last', piece()), 60]]
    const pieces = [[{ kind: 'engine', ref: 1 }, 0], ...before, [{ kind: 'engine', ref: 2 }, 0], [marked('back', { kind: 'engine', ref: 3 }), 2500], ...run(25)]
    const serverToolUses = [{ id: 'a1', name: 'advisor', input: {}, startedAt: 1000, endedAt: 3500 }]
    const started = performance.now()
    const samples = []
    const ticks = []
    // the engine's clock goes on while no piece comes; the footer is read as the person would see it
    // a tick or a read that throws fails the case instead of the whole run, and the timers stop even when the stream throws
    let lost
    const clock = setInterval(() => {
      const at = performance.now()
      E.everyTick().then(() => ticks.push({ at, done: performance.now() }), err => (lost ??= err))
    }, 500)
    const watch = setInterval(() => label().then(l => samples.push({ at: performance.now(), ...l }), err => (lost ??= err)), 100)
    try {
      await E.stream(pieces, { outputTokens: 225, serverToolUses })
    } finally {
      clearInterval(clock)
      clearInterval(watch)
    }
    if (lost) throw lost
    const took = (performance.now() - started) / 1000
    const after = rate((await label()).text)
    // the wait is seen on the first clock tick a second past the last piece; from then until the text resumes
    const seenAt = ticks.find(k => k.at >= seen.last + 1000)?.done ?? Infinity
    const waiting = samples.filter(s => s.at >= seenAt && s.at < seen.back)
    const resumed = samples.filter(s => s.at > seen.back && !s.dim).at(-1)
    const writing = 225 / (took - 2.5)
    const whole = 225 / took
    const ok = waiting.length > 0 && waiting.every(s => s.dim) && resumed !== undefined && rate(resumed.text) > (writing + whole) / 2 && Math.abs(after - writing) <= 4
    const shown = waiting.map(s => `${s.text}${s.dim ? ' dim' : ' BRIGHT'}`).join(', ')
    return [`during the wait: ${shown}; after it "${resumed?.text}"; final ${after} (writing ≈${Math.round(writing)}, whole stream ≈${Math.round(whole)})`, ok]
  },
  async strip_morph_plays_once(E) {
    // a strip's change of word or colour morphs once: a redraw inside the morph's 0.2 s goes on with it from where it
    // got to, and later redraws, for another agent's work, show the strip standing, no word blurring in again
    await E.call({ id: 't', title: 'Task', stages: [S('A', 'a1', 'a2'), S('B', 'b1')] })
    await E.spawn('ag1', 'Scan tests')
    await E.spawn('ag2', 'Read docs')
    await E.agentTool('ag1', 'Read')
    await E.view('t')
    await E.agentTool('ag1', 'Grep')
    const has = s => ({ mo: s.includes(' mo '), mi: /class="[^"]* mi"/.test(s), flow: s.includes('<animate attributeName="fill"') })
    const changed = has((await E.view('t')).strips[0])
    E.tick(100)
    const mid = (await E.view('t')).strips[0]
    const goesOn = mid.includes(' mo ') && mid.includes('animation-delay:-0.100s')
    const later = []
    for (let i = 0; i < 2; i++) {
      E.tick(5000)
      await E.agentTool('ag2', 'Bash')
      later.push(has((await E.view('t')).strips[0]))
    }
    await E.turnComplete('ag2', 'error')
    const done = has((await E.view('t')).strips[1])
    E.tick(5000)
    await E.agentTool('ag1', 'Edit')
    const settled = has((await E.view('t')).strips[1])
    const isStill = m => !m.mo && !m.mi && !m.flow
    const ok = changed.mo && changed.mi && goesOn && later.every(isStill) && done.flow && isStill(settled)
    const shown = later.map(m => (isStill(m) ? 'still' : JSON.stringify(m))).join(', ')
    return [`change ${JSON.stringify(changed)}, 0.1 s on ${goesOn}, later ${shown}; done ${JSON.stringify(done)}, 5 s on ${JSON.stringify(settled)}`, ok]
  },
  async long_plan_keeps_its_stage_marks(E) {
    // thinning a long plan's marks and tips keeps every stage capsule and its stage-name tip, whatever the stage size;
    // the step dots give way first
    const seen = []
    let ok = true
    for (const [n, per] of [[300, 2], [5, 72], [20, 20]]) {
      const stages = Array.from({ length: n }, (_, s) => S(`Stage ${s + 1}`, ...Array.from({ length: per }, (_, j) => `Step ${s * per + j}: update the handler and its tests`)))
      await E.call({ id: `big${n}`, title: `Big ${n}`, stages })
      const v = await E.view(`big${n}`)
      const capsules = (v.track.match(/<rect class="m[pa]"/g) ?? []).length
      const tips = (v.overlay.match(/>Stage \d+</g) ?? []).length
      seen.push(`${n}x${per}: capsules ${capsules}/${n - 1}, stage tips ${tips}, source ${v.track.length + v.overlay.length}`)
      ok &&= capsules === n - 1 && tips === n - 1 && v.track.length < 131072 && v.overlay.length < 131072
      await E.command('progress-clear')
    }
    return [seen.join('; '), ok]
  },
  async agent_resumed_after_the_fold_comes_back_alone(E) {
    // a batch finished and folded away; one agent resumed later comes back alone, not with the batch's other Done
    // strips and their old times, and a second one resumed after it comes back next to it
    const strips = () => (E.bar('main').agents ?? []).map(a => `${a.id}:${a.state}`).join(' ')
    await E.call({ id: 'main', title: 'Main', stages: [S('Work', 'One', 'Two')] })
    for (const a of ['a1', 'a2', 'a3']) await E.spawn(a, `Helper ${a}`)
    for (const a of ['a1', 'a2', 'a3']) await E.turnComplete(a)
    E.tick(6000)
    const folded = (await E.view('main')).strips.length
    await E.agentTool('a2', 'Read')
    const one = `${strips()} (${(await E.view('main')).strips.length} drawn)`
    await E.agentTool('a3', 'Grep')
    const two = `${strips()} (${(await E.view('main')).strips.length} drawn)`
    const ok = folded === 0 && one === 'a2:running (1 drawn)' && two === 'a2:running a3:running (2 drawn)'
    return [`folded ${folded} drawn; a2 resumed: ${one}; a3 too: ${two}`, ok]
  },
  async closed_bar_stays_gone_after_a_reload(E) {
    // closing the last bar with its ✕ saves at once: a reload right after, before the clock's next tick, does not bring
    // it back from the session's save
    await create(E)
    E.tick(1000)
    await E.everyTick()
    const saved = (await E.$.store.get('plans:session-1'))?.length ?? 0
    let press
    const walk = n => {
      if (Array.isArray(n)) return n.forEach(walk)
      if (!n || typeof n !== 'object') return
      if (n.props?.key === 'close-t') press = n.props.onPress
      ;(n.children ?? []).forEach(walk)
    }
    walk(await E.raw('ui.render', { component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 120, hasSurvey: false } }))
    await press()
    const closed = E.plans().length
    await E.reload()
    const back = E.plans().map(p => p.id).join() || 'none'
    return [`saved ${saved} bar; bars after ✕ ${closed}; after a reload: ${back}`, saved === 1 && closed === 0 && back === 'none']
  },
  async cut_session_end_still_rewrites_the_footer(E) {
    // a session.end whose save is cut short still notes the end: the host wipes the footer's figure with the state, and
    // the next session's first short reply writes the same figure again rather than leaving the footer blank
    const text = { kind: 'text', index: 0, text: 'x'.repeat(36) }
    const label = async () => (await E.footer('desktop', false)).filter(n => n.type === 'Text').map(n => (n.children ?? []).join('')).join(' ').trim()
    await E.stream([[{ kind: 'engine', ref: 1 }, 0], [text, 0], [text, 520], [text, 520]], { outputTokens: 300 })
    const before = await label()
    await create(E)
    // the save is cut at the bound: the session's last read of its bars rejects, and the handler goes on to its finally
    const get = E.$.__get
    let cut = false
    E.$.__get = function (a) {
      if (a.ref.key === 'plans' && !cut) {
        cut = true
        throw new Error('aborted')
      }
      return get.call(this, a)
    }
    try {
      await E.sessionEnd('clear')
    } catch {
      // the cut handler rejects, as it does at the bound
    } finally {
      E.$.__get = get
    }
    // the host wipes the state after a cut session.end as well
    E.$.__update({ ref: { key: 'speed' } }, () => ({ rate: null, isLive: false }))
    E.$.__update({ ref: { key: 'plans' } }, () => [])
    E.switchSession('session-2')
    const wiped = await label()
    await E.stream([[{ kind: 'engine', ref: 2 }, 0], [text, 0], [text, 50]], { outputTokens: 10 })
    const after = await label()
    const figure = x => x.match(/\d+ tok\/s/)?.[0] ?? null
    return [`cut ${cut}; before "${before}", wiped "${wiped}", after a short reply "${after}"`, cut && figure(before) !== null && figure(wiped) === null && figure(after) === figure(before)]
  },
  // final review, drawing: #17/#45
  async wave_goes_on_from_a_whole_column(E) {
    // a bar that changes state (running, waiting, running, done) sets its wave on from a whole column: the .wm delay
    // times its speed is an integer, so the wave's steps stay on the flicker's 50 ms beat
    await E.call({ id: 'w', title: 'Wave', stages: [S('A', st('One', 'active'), 'Two'), S('B', 'Three')] })
    await E.view('w')
    const seen = []
    for (const [ms, state] of [[1234, 'needs_input'], [2345, 'running'], [777, 'done']]) {
      E.tick(ms)
      await E.call({ id: 'w', state })
      const [, dur, delay] = (await E.view('w')).track.match(/\.wm\{animation:wm ([\d.]+)s steps\(\d+\) infinite;animation-delay:calc\(var\(--w\) - ([\d.]+)s\)/) ?? []
      const speed = Math.round(233 / Number(dur))
      seen.push([E.bar('w').state, Number(delay), speed, Number(delay) * speed])
    }
    const ok = seen.length === 3 && seen.every(([, d, , cols]) => d > 0 && Math.abs(cols - Math.round(cols)) < 1e-6)
    return [seen.map(([s, d, v, cols]) => `${s} ${d}s x ${v}/s = ${+cols.toFixed(4)} cols`).join('; '), ok]
  },
  // final review, drawing: #18
  async hover_words_count_steps_without_times(E) {
    // the hover layer's words for steps finished with no time to read (the Agents bar's agents, steps sent done, a bar
    // closed by its state) count them instead of saying no step finished yet, which stays for a bar with none
    await E.spawn('a1', 'Scan')
    await E.spawn('a2', 'Read')
    await E.turnComplete('a1')
    await E.call({ id: 's', title: 'Sent', stages: [S('A', st('One', 'done'), st('Two', 'done'), st('Three', 'active'))] })
    await E.call({ id: 'c', title: 'Closed', stages: [S('A', 'x', 'y')] })
    const alts = async () => (await E.svgs()).filter(s => s.isInteractive && /^(Agents|Sent|Closed):/.test(s.alt)).map(s => s.alt)
    const open = (await alts()).at(-1)
    await E.call({ id: 'c', state: 'done' })
    const shown = await alts()
    const want = 'Agents: 1 of 2 steps finished, no times|Sent: 2 of 3 steps finished, no times|Closed: 2 of 2 steps finished, no times'
    return [`${shown.join('; ')}; before the close "${open}"`, shown.join('|') === want && open === 'Closed: no step finished yet']
  },
  // final review, drawing: #19
  async control_characters_never_reach_a_picture(E) {
    // an ANSI colour code's ESC, a bell or U+FFFE in a title, a step, an agent's description or a plan-mode line never
    // lands in a picture: XML has no place for them, escaped or not, and the whole picture would draw as broken
    const bad = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/
    await E.call({ id: 't', title: 'Build \u001b[31mred\u001b[0m', stages: [S('Make\u0007', st('Compile \u001b[1mall\uFFFE', 'active'), 'Test\u0007 it'), S('Ship\uFFFE', 'Deploy \u001b[32mnow')] })
    await E.spawn('ag', 'Scan \u001b[33mlogs\u0007\uFFFE')
    await E.exitPlan({ result: { plan: '# Fix \u001b[31mcolour\u001b[0m\n## Steps\n1. Strip \u0007bells\n2. Keep \uFFFEtext' } })
    const svgs = await E.svgs()
    const all = svgs.map(s => s.source).join('')
    const broken = svgs.filter(s => bad.test(s.source)).map(s => s.alt.split(':')[0])
    const words = ['Make', 'Compile [1mall', 'Scan [33mlogs', 'Strip bells'].filter(w => all.includes(w))
    return [`${broken.length} of ${svgs.length} pictures carry a control character${broken.length ? ` (${broken.join(', ')})` : ''}; words drawn ${words.join(', ')}`, svgs.length >= 5 && broken.length === 0 && words.length === 4]
  },
  // final review, drawing: #20
  async korean_agent_name_fits_a_narrow_strip(E) {
    // in a narrow window (50-60 columns) an agent's Korean name is cut to its strip, ellipsis and all: measured as
    // Latin letters it was cut about half as short as it needed and ran past the strip's end
    await E.call({ id: 't', title: 'T', stages: [S('A', st('One', 'active'), 'Two')] })
    await E.spawn('ag', '데이터베이스 마이그레이션 스크립트를 검토하고 모든 테스트를 실행합니다')
    // the strip's 11.5 px regular face: a Hangul syllable an em wide, a space and the ellipsis as the mod measures them
    const width = s => (([...s].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 12 : ch === '…' ? 10.8 : 3.3), 0) * 11.5) / 12) * 0.96 * 1.06
    const seen = []
    let ok = true
    try {
      for (const cols of [50, 55, 60]) {
        globalThis.COLS = cols
        const strip = (await E.svgs()).find(s => s.alt?.startsWith('agent '))
        const [, x, name] = strip.source.match(/<text x="([\d.]+)" y="[\d.]+" class="sn">(.*?)<\/text>/)
        const end = Number(x) + width(name)
        seen.push(`${cols} cols "${name}" ends at ${end.toFixed(1)} of ${strip.width}`)
        ok &&= name.endsWith('…') && name.length > 4 && end <= strip.width - 5 + 0.01
      }
    } finally {
      delete globalThis.COLS
    }
    return [seen.join('; '), ok]
  },
  async more_agents_line_fits_a_narrow_strip(E) {
    // the "+N more agents" line of a big batch in a narrow window (50-60 columns, a long title beside the bar) ends
    // inside its strip: the done count gives way first, then the words are cut with an ellipsis
    await E.call({ id: 't', title: 'Refactor the payment service and all of its tests', stages: [S('A', st('One', 'active'), 'Two')] })
    for (let i = 1; i <= 8; i++) await E.spawn(`a${i}`, `Agent ${i}`)
    await E.turnComplete('a1')
    await E.turnComplete('a2')
    // the strip's text as the mod measures it (textWidth at 6.2 px): narrow and wide Latin letters, the rest 6.2
    const tw = s => [...s].reduce((w, ch) => w + (/[ilI.,:;'|!]/.test(ch) ? 3.4 : /[mwMW]/.test(ch) ? 9.5 : 6.2), 0)
    const seen = []
    let ok = true
    try {
      for (const cols of [50, 60]) {
        globalThis.COLS = cols
        const more = (await E.svgs()).find(s => s.alt.endsWith('more agents'))
        const [, x, text] = more.source.match(/<text x="([\d.]+)" y="[\d.]+" class="sn st">(.*?)<\/text>/)
        const end = Number(x) + tw(text)
        seen.push(`${cols} cols "${text}" ends at ${end.toFixed(1)} of ${more.width}`)
        ok &&= text.startsWith('4 more') && end <= more.width - 4 + 0.01
      }
    } finally {
      delete globalThis.COLS
    }
    return [seen.join('; '), ok]
  },
  // final review, drawing: #23
  async agent_model_name_drops_its_date(E) {
    // an agent's model, read from its first turn step, says "sonnet 4" for claude-sonnet-4-20250514 (a date is no minor
    // version) and still "haiku 4.5" for claude-haiku-4-5-20251001
    await create(E)
    await E.spawn('s', 'Sonnet helper')
    await E.stream([], { agentId: 's', model: 'claude-sonnet-4-20250514' })
    await E.spawn('h', 'Haiku helper')
    await E.step('h')
    const names = (await E.view('t')).strips.map(src => (src.match(/class="sn">(.*?)<\/text>/)?.[1] ?? '').replace(/<[^>]*>/g, ''))
    return [names.join('; '), names.join('|') === 'Sonnet helper (sonnet 4)|Haiku helper (haiku 4.5)']
  },
  async live_speed_learns_a_character_by_time(E) {
    // a short tool call pays ~120 tokens no character shows, written before its first piece: what a character is worth
    // is learned by time, so the long text after it reads bright within a quarter of its final figure, not half again
    // as high as the tokens over characters had it (#29). performance.now plays a clock the pieces move
    const was = Object.getOwnPropertyDescriptor(globalThis, 'performance')
    let T = 5000
    Object.defineProperty(globalThis, 'performance', { value: { now: () => T }, configurable: true, writable: true })
    // pieces as [chunk, ms after the one before]: the clock moves as the engine pulls each one
    const timed = ps => (function* () { for (const [c, ms] of ps) { T += ms; yield [c, 0] } })()
    const size = ps => ps.reduce((n, [c]) => n + (c.text ?? c.json ?? c.name ?? '').length, 0)
    const writes = []
    const orig = E.$.__update.bind(E.$)
    E.$.__update = (a, fn) => { const v = orig(a, fn); if (a.ref.key === 'speed') writes.push(v); return v }
    try {
      // 27 characters every 50 ms: 150 tokens a second at 3.6 characters a token, the call's overhead too (0.8 s)
      const x = { kind: 'text', index: 0, text: 'x'.repeat(27) }
      const call = [[{ kind: 'engine', ref: 1 }, 0], [x, 800], [{ kind: 'tool', index: 1, id: 'r', name: 'Read' }, 50], ...Array.from({ length: 21 }, () => [{ kind: 'input', index: 1, json: 'a'.repeat(27) }, 50])]
      await E.stream(timed(call), { outputTokens: 120 + Math.round(size(call) / 3.6) })
      const from = writes.length
      const long = [[{ kind: 'engine', ref: 2 }, 0], ...Array.from({ length: 301 }, (_, i) => [x, i ? 50 : 0])]
      await E.stream(timed(long), { outputTokens: Math.round(size(long) / 3.6) })
      const bright = writes.slice(from).filter(w => w.isLive).map(w => Math.round(w.rate))
      const t = (await E.footer('desktop', true)).find(n => n.type === 'Text')
      const final = Number(t.children.join('').replace(/[^\d.]/g, ''))
      const off = Math.max(...bright.map(r => Math.abs(r / final - 1)))
      return [`15 s of text after the call: bright ${Math.min(...bright)}..${Math.max(...bright)} in ${bright.length} writes, final ${final}${t.props.dimColor ? ' dim' : ' BRIGHT'}, up to ${Math.round(off * 100)}% off`, bright.length >= 3 && off <= 0.25 && t.props.dimColor === true]
    } finally {
      Object.defineProperty(globalThis, 'performance', was)
    }
  },
  async live_speed_takes_the_lower_median(E) {
    // of an even count of learned factors the live estimate takes the lower one: after a short reply worth 0.4 token a
    // character and a long one worth 0.25, the next long text reads bright near its final figure, not 0.4/0.25 as high
    const was = Object.getOwnPropertyDescriptor(globalThis, 'performance')
    let T = 5000
    Object.defineProperty(globalThis, 'performance', { value: { now: () => T }, configurable: true, writable: true })
    const timed = ps => (function* () { for (const [c, ms] of ps) { T += ms; yield [c, 0] } })()
    const writes = []
    const orig = E.$.__update.bind(E.$)
    E.$.__update = (a, fn) => { const v = orig(a, fn); if (a.ref.key === 'speed') writes.push(v); return v }
    try {
      // 27 characters every 50 ms; a reply of n pieces runs (n - 1) x 50 ms, its first piece not timed
      const x = { kind: 'text', index: 0, text: 'x'.repeat(27) }
      const reply = n => timed([[{ kind: 'engine', ref: 1 }, 0], ...Array.from({ length: n }, (_, i) => [x, i ? 50 : 0])])
      await E.stream(reply(23), { outputTokens: Math.round(0.4 * 22 * 27) })
      await E.stream(reply(61), { outputTokens: Math.round(0.25 * 60 * 27) })
      const from = writes.length
      await E.stream(reply(601), { outputTokens: Math.round(0.25 * 600 * 27) })
      const bright = writes.slice(from).filter(w => w.isLive).map(w => Math.round(w.rate))
      const t = (await E.footer('desktop', true)).find(n => n.type === 'Text')
      const final = Number(t.children.join('').replace(/[^\d.]/g, ''))
      const off = Math.max(...bright.map(r => Math.abs(r / final - 1)))
      return [`30 s of text: bright from ${bright[0]} to ${bright.at(-1)} in ${bright.length} writes, final ${final}${t.props.dimColor ? ' dim' : ' BRIGHT'}, up to ${Math.round(off * 100)}% off`, bright.length >= 5 && off <= 0.25 && Math.abs(bright.at(-1) / final - 1) <= 0.05 && t.props.dimColor === true]
    } finally {
      Object.defineProperty(globalThis, 'performance', was)
    }
  },
  async retried_response_is_timed_from_the_retry(E) {
    // an engine piece, then 1.5 s of backoff and the new request's wait, then the response: the marker does not start
    // its clock, so 210 tokens written in 1 s read 210 tok/s, not 210 over the 2.5 s from the marker (#30)
    const was = Object.getOwnPropertyDescriptor(globalThis, 'performance')
    let T = 5000
    Object.defineProperty(globalThis, 'performance', { value: { now: () => T }, configurable: true, writable: true })
    const timed = ps => (function* () { for (const [c, ms] of ps) { T += ms; yield [c, 0] } })()
    try {
      const x = { kind: 'text', index: 0, text: 'x'.repeat(36) }
      await E.stream(timed([[{ kind: 'engine', ref: 1 }, 0], [{ kind: 'engine', ref: 2 }, 1500], ...Array.from({ length: 21 }, (_, i) => [x, i ? 50 : 0])]), { outputTokens: 210 })
      const t = (await E.footer('desktop', true)).find(n => n.type === 'Text')
      const text = t.children.join('').trim()
      return [`"${text}"${t.props.dimColor ? ' dim' : ' BRIGHT'} (210 tokens: 1 s from the retry = 210, 2.5 s from the marker = 84)`, text.replace(/\s+/g, ' ') === '⚡ 210 tok/s' && t.props.dimColor === true]
    } finally {
      Object.defineProperty(globalThis, 'performance', was)
    }
  },
  async server_tool_gap_is_no_retry(E) {
    // a 1.2 s gap before the text that the API spent running a tool itself (the advisor) looks like a retry, but its
    // wait is taken off already: the clock is not started over too, so 480 tokens in 2.4 s of writing read 200, not 400
    const was = Object.getOwnPropertyDescriptor(globalThis, 'performance')
    let T = 5000
    Object.defineProperty(globalThis, 'performance', { value: { now: () => T }, configurable: true, writable: true })
    const timed = ps => (function* () { for (const [c, ms] of ps) { T += ms; yield [c, 0] } })()
    try {
      const x = { kind: 'text', index: 0, text: 'x'.repeat(36) }
      const serverToolUses = [{ id: 'a1', name: 'advisor', input: {}, startedAt: 1000, endedAt: 2200 }]
      await E.stream(timed([[{ kind: 'engine', ref: 1 }, 0], [{ kind: 'engine', ref: 2 }, 1200], ...Array.from({ length: 49 }, (_, i) => [x, i ? 50 : 0])]), { outputTokens: 480, serverToolUses })
      const t = (await E.footer('desktop', true)).find(n => n.type === 'Text')
      const text = t.children.join('').trim()
      return [`"${text}"${t.props.dimColor ? ' dim' : ' BRIGHT'} (480 tokens in 2.4 s of writing = 200; the wait taken off twice = 400)`, text.replace(/\s+/g, ' ') === '⚡ 200 tok/s' && t.props.dimColor === true]
    } finally {
      Object.defineProperty(globalThis, 'performance', was)
    }
  },
  // final review, follow-ups found while writing its tests
  async resting_teammate_kept_by_the_next_task_folds_after_it_shuts_down(E) {
    // a pane teammate resting between its turns keeps its Done strip under the next task, and nothing folds it while it
    // lives; once it shuts down its batch is over and the strip folds away
    await E.updatePlan({ intro: 'Fix login', items: [{ content: 'Patch', status: 'in_progress' }, { content: 'Test', status: 'pending' }], scope: 'first_task' })
    await E.spawn('T', 'Pane teammate')
    E.agentRows.get('T').status = 'idle'
    E.tick(1000)
    await E.everyTick()
    await E.updatePlan({ advance: true })
    await E.updatePlan({ advance: true })
    await E.updatePlan({ intro: 'Add dark mode', items: [{ content: 'Tokens', status: 'in_progress' }, { content: 'Toggle', status: 'pending' }], scope: 'new_task' })
    const kept = (E.bar('session').agents ?? []).map(a => `${a.id}:${a.state}`).join(' ')
    const drawn = []
    for (const s of [0, 6, 60]) {
      E.tick(s * 1000)
      await E.everyTick()
      drawn.push(`${s}s:${(await E.view('session')).strips.length}`)
    }
    E.agentRows.get('T').status = 'completed'
    E.tick(1000)
    await E.everyTick()
    for (const s of [0, 6]) {
      E.tick(s * 1000)
      await E.everyTick()
      drawn.push(`${s}s:${(await E.view('session')).strips.length}`)
    }
    return [`kept ${kept}; strips drawn ${drawn.join(' ')}`, kept === 'T:done' && drawn.join(' ') === '0s:1 6s:1 60s:1 0s:1 6s:0']
  },
  async control_characters_never_reach_text_or_alt(E) {
    // an ANSI colour code's ESC, a bell, a C1 code or U+FFFF in a title, a note, a step or an agent's description never
    // reaches a picture's alt text (the terminal's case is the CLI mod's)
    const bad = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]/
    await E.call({ id: 't', title: 'Build \u001b[31mred\u001b[0m', state: 'needs_input', note: 'Pick \u0007one\u009b2J', stages: [S('Make\u0007', st('Compile \u001b[1mall\uFFFF', 'active'), 'Test')] })
    await E.spawn('ag', 'Scan \u001b[33mlogs\u0007')
    const strings = []
    const collect = v => {
      if (typeof v === 'string') strings.push(v)
      else if (Array.isArray(v)) v.forEach(collect)
      else if (v && typeof v === 'object') Object.values(v).forEach(collect)
    }
    const alts = (await E.svgs()).map(s => s.alt)
    collect(alts)
    const found = strings.filter(t => bad.test(t)).map(t => JSON.stringify(t.slice(0, 40)))
    const title = E.bar('t').title
    return [`${found.length} strings with a control character${found.length ? ` (${found.slice(0, 3).join(', ')})` : ''}; title ${JSON.stringify(title)}`, found.length === 0 && title === 'Build [31mred[0m' && alts.length > 0]
  },
  // the pill jumping back as a bar finishes: the desktop shows the picture as an image and, rebuilt from the very same
  // source, starts its glide over; rebuilt from a new one, puts it where the source says
  async glide_offset_is_to_the_millisecond(E) {
    // a picture drawn again in the glide's steep start puts the pill where its time has got to: at a tenth of a second
    // the pill sat up to 40% of the way back, and two draws within the same tenth were the very same source
    await create(E)
    await E.view('t')
    await E.call({ id: 't', next: true })
    const begins = s => (s.match(/begin="-([\d.]+)s"/g) ?? []).join(' ')
    const first = (await E.view('t')).track
    E.tick(37)
    const mid = (await E.view('t')).track
    E.tick(3)
    const next = (await E.view('t')).track
    const ok = begins(first) === 'begin="-0.000s" begin="-0.000s"' && begins(mid) === 'begin="-0.037s" begin="-0.037s"' && mid !== next
    return [`at the move ${begins(first)}; 37 ms on ${begins(mid)}; 3 ms later a new source ${mid !== next}`, ok]
  },
  async footer_figure_change_redraws_a_gliding_bar(E) {
    // the footer's figure changes 120 ms into the finishing glide and the desktop asks the band again. Drawn anew, the
    // glide goes on from 0.12 s; handed back as drawn at the move, that very source rebuilt would play the glide over
    // (the pill back where it set off, then sliding again). With nothing written, the last answer comes back as it was
    await create(E)
    await E.reask()
    await E.call({ id: 't', state: 'done' })
    const track = svgs => svgs.find(s => s.alt.startsWith('Task:') && !s.isInteractive)?.source ?? ''
    const begin = s => s.match(/<animateTransform[^>]*begin="-([\d.]+)s"/)?.[1]
    const atMove = track(await E.reask())
    E.tick(120)
    E.$.__update({ ref: { key: 'speed' }, initial: { rate: null, isLive: false } }, s => ({ ...s, rate: 142, isLive: true }))
    const after = track(await E.reask())
    E.tick(40)
    const quiet = track(await E.reask())
    const ok = begin(atMove) === '0.000' && begin(after) === '0.120' && quiet === after
    return [`at the move ${begin(atMove)} s; after the footer's change ${begin(after)} s; with nothing written ${quiet === after ? 'handed back' : 'drawn anew'}`, ok]
  },
  async standing_picture_comes_as_the_glide_ends(E) {
    // the .3 s glide is drawn standing from .25 s on, timed from the move, with the pill all but there: a draw late in
    // the glide does not hold the gliding picture on, where a rebuild from that source would play the glide again,
    // and the picture is asked for then, so it is in place about as the glide ends
    await create(E)
    await E.view('t')
    const tickOf = () => E.$.__get({ ref: { key: 'tick' }, initial: 0 })
    await E.call({ id: 't', next: true })
    const gliding = (await E.view('t')).track.includes('<animateTransform')
    E.tick(200)
    const late = (await E.view('t')).track.includes('<animateTransform')
    const before = tickOf()
    E.tick(60)
    await E.fireTimers()
    const redrawn = tickOf() > before
    const standing = !(await E.view('t')).track.includes('<animateTransform')
    return [`glide ${gliding}, still at 200 ms ${late}, redrawn by 260 ms ${redrawn}, standing ${standing}`, gliding && late && redrawn && standing]
  },
  async sooner_end_is_drawn_first(E) {
    // an agent's strip changes its word, and 100 ms on the bar moves: the strip's .2 s morph ends before the glide is
    // drawn standing, and the band is drawn again at the morph's end, not held for the glide's
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    await E.agentTool('ag1', 'Read')
    await E.view('t')
    E.tick(1000)
    await E.fireTimers()
    await E.agentTool('ag1', 'Grep')
    await E.view('t')
    E.tick(100)
    await E.call({ id: 't', next: true })
    const moved = await E.view('t')
    const morphing = moved.strips[0]?.includes(' mo ') ?? false
    const gliding = moved.track.includes('<animateTransform')
    const tickOf = () => E.$.__get({ ref: { key: 'tick' }, initial: 0 })
    const before = tickOf()
    E.tick(110)
    await E.fireTimers()
    const redrawn = tickOf() > before
    const then = await E.view('t')
    const still = !(then.strips[0]?.includes(' mo ') ?? true)
    const glidesOn = then.track.includes('<animateTransform')
    return [`morph ${morphing}, glide ${gliding}, drawn again by the morph's end (210 ms) ${redrawn}, strip standing then ${still}, glide still on ${glidesOn}`, morphing && gliding && redrawn && still && glidesOn]
  },
  async failed_agent_turns_the_agents_bar_to_error(E) {
    // the error state is reachable through the mod's own Agents bar: a finished batch with a failed agent is red,
    // a clean one is done; no sound (an agent's failure is Claude's to handle, not a question for the person)
    await E.spawn('ag1', 'One')
    await E.spawn('ag2', 'Two')
    await E.turnComplete('ag1')
    const running = E.bar('agents:auto').state
    await E.turnComplete('ag2', 'error')
    const failed = E.bar('agents:auto').state
    const view = (await E.view('agents:auto')).alt
    // the next batch starts clean and ends done
    await E.spawn('ag3', 'Three')
    await E.turnComplete('ag3')
    const clean = E.bar('agents:auto').state
    return [`while one runs ${running}; one failed ${failed} (${view}); next batch clean ${clean}; sounds ${E.sounds.length}`, running === 'running' && failed === 'error' && clean === 'done' && E.sounds.length === 0 && /failed/.test(view)]
  },
}

let failed = 0
for (const [id, fn] of Object.entries({ ...shared, ...C })) {
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(id)) continue
  const E = await boot(file)
  let observed, ok
  try {
    ;[observed, ok] = await fn(E)
  } catch (err) {
    ;[observed, ok] = ['THREW ' + (err?.stack ?? err), false]
  }
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id.padEnd(32)} ${observed}`)
}
console.log(failed ? `${failed} failed` : 'all passed')
process.exitCode = failed ? 1 : 0
