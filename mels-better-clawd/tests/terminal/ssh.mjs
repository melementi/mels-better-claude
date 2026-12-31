// the terminal mod over SSH (and in Ghostty): shade, frames, notifications, copy, settings, reconnect, width
import './home.mjs'
import assert from 'node:assert/strict'
import { boot } from '../engine.mjs'
import { file, create, glyphs, backOf, lum, LUM_MID, wordsIn, MACHINE, OMARCHY_DARK, OMARCHY_LIGHT } from '../shared/harness.mjs'

const SSH = { SSH_CONNECTION: '10.0.0.2 50000 10.0.0.1 22' }
const KNOBS = [...MACHINE, 'ENV', 'ROOT', 'FILES', 'COPY', 'NOTIFY_FAILS']
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r))
}
const reset = set => {
  for (const k of KNOBS) delete globalThis[k]
  Object.assign(globalThis, { ENV: SSH, ...set })
}
const items = (done, n = 3) => Array.from({ length: n }, (_, i) => ({ content: `Step ${i + 1}`, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending' }))
const plan = (E, done = 0) => E.updatePlan({ intro: 'Do the job', items: items(done) })
const raster = (nodes, key) => nodes.find(n => n.type === 'Raster' && String(n.props.key).startsWith(key))
const track = async (E, cols = 120) => raster(await E.terminal(cols), 'track-').props.cells
const isLight = async E => lum(backOf(await track(E))) > LUM_MID
const probes = E => E.procs.filter(p => /^defaults |^gsettings |colors\.toml|TERM_PROGRAM/.test(p))
const tab = async (E, name) => {
  await E.raw('command.run', { command: 'better-clawd-settings', args: name })
  return E.pane('settings', 'terminal')
}
const KEY = 'plans:session-1'
// a saved list with its first step done at `at`
const doneAt = (text, at) => {
  const list = JSON.parse(text)
  Object.assign(list[0].stages[0].steps[0], { status: 'done', doneAt: at })
  return JSON.stringify(list)
}
const said = (E, via) => E.notices.filter(n => n.via === via).map(n => n.text)

const C = {
  async theme_over_ssh_probes_nothing_and_follows_the_setting() {
    for (const [theme, light] of [['light', true], ['light-ansi', true], ['dark', false], ['auto', false]]) {
      // a server whose desktop and Omarchy theme would both say otherwise
      reset({ THEME: theme, SCHEME: light ? 'prefer-dark' : 'prefer-light', DARK: light, OMARCHY: OMARCHY_DARK })
      const E = await boot(file)
      await E.turnStart()
      await create(E)
      await E.terminal(120)
      E.tick(6000)
      await E.everyTick()
      assert.equal(await isLight(E), light, theme)
      assert.deepEqual(probes(E), [], theme)
    }
    reset({ ENV: { SSH_TTY: '/dev/pts/0' }, THEME: 'light', SCHEME: 'prefer-dark', MAC: false })
    const E = await boot(file)
    await create(E)
    assert.equal(await isLight(E), true, 'SSH_TTY alone')
    assert.deepEqual(probes(E), [])
  },
  async a_picked_shade_wins() {
    for (const env of [SSH, {}]) {
      for (const [shade, theme] of [['light', 'dark'], ['dark', 'light']]) {
        reset({ ENV: env, THEME: theme, OMARCHY: OMARCHY_DARK, MAC: false })
        const E = await boot(file, new Map([['shade', JSON.stringify(shade)]]))
        await create(E)
        await E.terminal(120)
        E.tick(6000)
        await E.everyTick()
        assert.equal(await isLight(E), shade === 'light', `${shade} over ${theme}`)
        assert.deepEqual(probes(E), [])
      }
    }
  },
  async picking_a_shade_repaints_and_is_kept() {
    reset({ ENV: {}, THEME: 'dark', MAC: false })
    const kept = new Map()
    const E = await boot(file, kept)
    await create(E)
    await E.terminal(120)
    assert.ok(await E.press(await tab(E, 'progress'), 'shade-light', 'terminal'))
    assert.ok(lum(backOf(E.blits.filter(b => b.key === 'track-t').at(-1).cells)) > LUM_MID, 'repainted at once')
    assert.equal(kept.get('shade'), '"light"')
    assert.ok(await E.press(await tab(E, 'progress'), 'shade-auto', 'terminal'))
    assert.equal(await isLight(E), false, 'auto again')
  },
  async frames_are_slow_over_ssh() {
    for (const [env, ms] of [[SSH, 500], [{}, 33]]) {
      reset({ ENV: env })
      const E = await boot(file)
      await E.turnStart()
      await create(E)
      await E.terminal(120)
      await E.everyTick()
      assert.deepEqual(E.frameMs(), [ms])
    }
  },
  async a_step_is_drawn_at_once_over_ssh() {
    reset()
    const E = await boot(file)
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.call({ id: 't', next: true })
    E.tick(10)
    const at = glyphs(await track(E)).indexOf('of 3')
    E.tick(2000)
    assert.equal(at, glyphs(await track(E)).indexOf('of 3'))
  },
  async nothing_is_sent_after_the_turn() {
    reset()
    const E = await boot(file)
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.everyTick()
    await E.turnComplete(undefined)
    E.tick(1000)
    await E.everyTick()
    const before = E.blits.length
    for (let i = 0; i < 20; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    assert.deepEqual(E.frameMs(), [])
    assert.equal(E.blits.length, before)
  },
  async chimes_are_notifications_over_ssh() {
    for (const root of [undefined, 'C:\\x']) {
      reset({ ROOT: root })
      const E = await boot(file)
      await E.turnStart()
      await plan(E)
      await E.ask()
      await settle()
      assert.deepEqual(said(E, 'notify'), ['Claude needs you'])
      await plan(E, 3)
      await settle()
      assert.deepEqual(said(E, 'notify'), ['Claude needs you', 'A bar is done'])
      assert.deepEqual(E.sounds, [])
      assert.deepEqual(E.procs.filter(p => /powershell|afplay/i.test(p)), [])
    }
  },
  async chime_switches_hold_and_a_refusal_is_quiet() {
    for (const [off, want] of [['sounds', []], ['flag-chimeAsk', ['A bar is done']], ['flag-chimeDone', ['Claude needs you']]]) {
      reset({ NOTIFY_FAILS: true })
      const E = await boot(file)
      assert.ok(await E.press(await tab(E, 'progress'), off, 'terminal'), off)
      await E.turnStart()
      await plan(E)
      await E.ask()
      await plan(E, 3)
      await settle()
      assert.deepEqual(said(E, 'notify'), want, off)
      assert.deepEqual(E.sounds, [])
    }
  },
  async without_ssh_the_chimes_are_sounds() {
    reset({ ENV: {} })
    const E = await boot(file)
    await E.turnStart()
    await plan(E)
    await E.ask()
    await plan(E, 3)
    assert.deepEqual(E.sounds, ['sounds/decision.wav', 'sounds/done.wav'])
    assert.deepEqual(said(E, 'notify'), [])
  },
  async copy_goes_to_the_terminal() {
    for (const [env, answer, toast] of [
      [SSH, undefined, 'Sent to your terminal'],
      [{}, undefined, 'Copied'],
      [SSH, { isCopied: false, reason: 'no-surface' }, 'This screen did not take the copy'],
    ]) {
      reset({ ENV: env, COPY: answer })
      const E = await boot(file, new Map([['nextSteps', JSON.stringify('everywhere')]]))
      E.$.session.surfaces = async () => ['terminal']
      E.$.model.fork = async () => ({ isAnswered: true, usage: {}, text: '1. Run the tests again' })
      await E.submit()
      await E.turnStart()
      await E.raw('turn.complete', { reason: 'answer', turnId: 't1', answer: 'I changed the retry logic in sync.ts and added a test for the timeout case. All tests pass now.' })
      E.tick(5)
      await E.fireTimers()
      await settle()
      assert.ok(await E.press(await E.terminal(120), 'next-1-menu', 'terminal'), 'the card is drawn')
      const before = E.procs.length
      assert.ok(await E.press(await E.terminal(120), 'next-1-copy', 'terminal'))
      assert.deepEqual(E.copies, [{ text: 'Run the tests again', surface: 'terminal' }])
      assert.equal(said(E, 'toast').at(-1), toast)
      assert.equal(E.procs.length, before)
    }
  },
  async settings_say_how_it_is_over_ssh() {
    for (const env of [SSH, {}]) {
      reset({ ENV: env })
      const E = await boot(file)
      const progress = wordsIn(await tab(E, 'progress')).join(' | ')
      for (const word of ['Bar shade', 'Auto', 'Light', 'Dark']) assert.ok(progress.includes(word), word)
      assert.equal(progress.includes('Over SSH: a notification'), env === SSH)
    }
  },
  async an_old_process_does_not_overwrite_the_resumed_session() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await plan(A)
    await A.everyTick()
    const B = await boot(file, kept)
    await B.turnStart()
    await B.updatePlan({ advance: true })
    await B.everyTick()
    const after = kept.get('plans:session-1')
    A.tick(5000)
    await A.everyTick()
    await A.sessionEnd('other')
    assert.equal(kept.get('plans:session-1'), after)
  },
  async newer_bars_win_over_an_older_write() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await plan(A)
    await A.everyTick()
    const older = kept.get(KEY)
    const B = await boot(file, kept)
    await B.turnStart()
    B.tick(60_000)
    await B.updatePlan({ advance: true })
    await B.everyTick()
    const newer = kept.get(KEY)
    // the old process writes its bars once more, over the newer ones
    kept.set(KEY, older)
    await B.sessionEnd('other')
    assert.equal(kept.get(KEY), newer)
  },
  async closed_bars_do_not_come_back() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await plan(A)
    await A.everyTick()
    const B = await boot(file, kept)
    B.tick(60_000)
    await B.command('better-clawd-clear')
    assert.equal(kept.get(KEY), undefined)
    await A.sessionEnd('other')
    assert.equal(kept.get(KEY), undefined)
  },
  async a_bar_closed_elsewhere_stays_closed() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await create(A, 'one')
    A.tick(5000)
    await create(A, 'two')
    await A.everyTick()
    const B = await boot(file, kept)
    B.tick(60_000)
    // the closed bar held the latest activity
    assert.ok(await B.press(await B.terminal(120, true), 'close-two', 'terminal'))
    const rest = kept.get(KEY)
    assert.deepEqual(JSON.parse(rest).map(p => p.id), ['one'])
    await A.sessionEnd('other')
    assert.equal(kept.get(KEY), rest)
  },
  async winning_over_another_write_closes_nothing() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await create(A, 'one')
    await A.everyTick()
    const B = await boot(file, kept)
    B.tick(1000)
    await create(B, 'two')
    await B.everyTick()
    A.tick(120_000)
    await A.call({ id: 'one', next: true })
    await A.sessionEnd('other')
    assert.deepEqual(JSON.parse(kept.get(KEY)).map(p => p.id), ['one'])
    assert.equal(kept.get('closed'), undefined)
  },
  async trimmed_bars_are_saved_again() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await plan(A)
    await A.everyTick()
    const saved = kept.get(KEY)
    kept.delete(KEY)
    await A.sessionEnd('other')
    assert.equal(kept.get(KEY), saved)
  },
  async restored_bars_do_not_overwrite_a_later_write() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await plan(A)
    await A.everyTick()
    const B = await boot(file, kept)
    // written by another process after B restored, before B's first save
    const newer = doneAt(kept.get(KEY), 2_000_000)
    kept.set(KEY, newer)
    await B.sessionEnd('other')
    assert.equal(kept.get(KEY), newer)
  },
  async the_rule_holds_after_the_other_mods_bars_were_taken() {
    for (const isWrittenOver of [false, true]) {
      reset({ ROOT: '/u/.claude/plugins/cache/mel-mods/mels-better-clawd/1.0.0' })
      const kept = new Map()
      const A = await boot(file, new Map())
      await A.turnStart()
      await plan(A)
      await A.everyTick()
      const own = (await A.$.store.get(KEY))
      // this mod's own bars are old, those in the store of its earlier name were worked on later
      kept.set(KEY, JSON.stringify(own))
      const theirs = doneAt(JSON.stringify(own), 3_000_000)
      const name = 'mels-better-clawd-cli_mel-mods-0123456789ab.json'
      globalThis.FILES = { [`/u/.claude/plugins/store/${name}`]: JSON.stringify({ [KEY]: JSON.parse(theirs) }) }
      const B = await boot(file, kept, { isStarted: false })
      B.$.fs.list = async () => [{ name, kind: 'file' }]
      await B.sessionStart()
      assert.equal(B.bar('session').stages[0].steps[0].status, 'done', 'their bars are taken')
      const newer = doneAt(theirs, 4_000_000)
      if (isWrittenOver) kept.set(KEY, newer)
      await B.sessionEnd('other')
      if (isWrittenOver) assert.equal(kept.get(KEY), newer)
      else assert.match(kept.get(KEY), /"doneAt":3000000/)
    }
  },
  async the_only_writer_saves_at_the_end() {
    reset()
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await plan(A)
    await A.everyTick()
    await A.updatePlan({ advance: true })
    await A.sessionEnd('other')
    assert.match(kept.get('plans:session-1'), /"title":"Step 1","status":"done"/)
    // resumed: what was restored is this process's to write over, before and after a reload
    const B = await boot(file, kept)
    await B.turnStart()
    await B.updatePlan({ advance: true })
    await B.reload()
    await B.updatePlan({ advance: true })
    await B.sessionEnd('other')
    assert.match(kept.get('plans:session-1'), /"title":"Step 3","status":"done"/)
  },
  async a_resumed_session_has_bars_fold_and_shade() {
    reset({ THEME: 'dark' })
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await plan(A, 1)
    await A.spawn('a1', 'Look around')
    await A.command('better-clawd-fold')
    assert.ok(await A.press(await tab(A, 'progress'), 'shade-light', 'terminal'))
    await A.everyTick()
    await A.sessionEnd('other')
    const B = await boot(file, kept)
    assert.equal(B.plans().length, 1)
    assert.equal(B.plans()[0].isFolded, true)
    assert.equal(await isLight(B), true)
  },
  async no_row_is_wider_than_the_band() {
    // the cells a node takes in a row, a text its whole length unless a box of set width holds it
    const width = n => {
      if (Array.isArray(n)) return Math.max(0, ...n.map(width))
      if (n === null || n === undefined || n === false) return 0
      if (typeof n !== 'object') return [...String(n)].length
      const p = n.props ?? {}
      const kids = (n.children ?? []).flat(Infinity).filter(c => c !== null && c !== undefined && c !== false)
      if (n.type === 'Raster') return p.columns
      if (n.type === 'Button') return [...String(p.label ?? '')].length
      if (n.type === 'Text') return kids.reduce((s, c) => s + width(c), 0)
      const inner = p.width ?? (p.flexDirection === 'column' ? Math.max(0, ...kids.map(width)) : kids.reduce((s, c) => s + width(c), 0) + (p.gap ?? 0) * Math.max(0, kids.length - 1))
      return inner + (p.marginLeft ?? 0)
    }
    for (const theme of ['light', 'dark']) {
      for (const cols of [50, 80, 130]) {
        reset({ THEME: theme, OMARCHY: theme === 'light' ? OMARCHY_DARK : OMARCHY_LIGHT, MAC: false })
        const E = await boot(file)
        await E.turnStart()
        await E.call({ id: 't', title: 'A long task with a title that has to give way', stages: [{ name: 'One', steps: [{ title: 'A very long step title that cannot fit in a narrow band at all', status: 'active' }, { title: 'B', status: 'pending' }] }] })
        await E.spawn('a1', 'Review the whole of the backend architecture and report')
        await E.step('a1', 'high')
        await E.agentTool('a1', 'Read')
        const tree = await E.tree('terminal', cols)
        assert.ok(width(tree) > cols / 2 && width(tree) <= cols, `${theme} ${cols}: ${width(tree)}`)
        assert.equal(await isLight(E), theme === 'light', theme)
      }
    }
  },
}

let failed = 0
for (const [name, run] of Object.entries(C)) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue
  try {
    await run()
    console.log(`ok ${name}`)
  } catch (err) {
    failed++
    console.log(`FAIL ${name}: ${String(err.message).split('\n').slice(0, 6).join(' ')}`)
  }
}
for (const k of KNOBS) delete globalThis[k]
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
