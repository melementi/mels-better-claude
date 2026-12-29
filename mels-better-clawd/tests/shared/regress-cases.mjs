// the harness cases that use only shared code, run by the regress.mjs of both mods
import { readFileSync } from 'node:fs'
import { boot, S, st } from '../engine.mjs'
import { bare, modFiles, onDeclarations } from '../source.mjs'
import { file, ENTRY, three, create, over } from './harness.mjs'

// a mod that sets live.hasSpeed false has no tokens-per-second figure: its main loop's stream writes none
const HAS_SPEED = !readFileSync(ENTRY, 'utf8').includes('live.hasSpeed = false')

export default {
  async T09_new_title_same_bar(E) {
    await E.exitPlan({ result: { plan: '# Fix login\n## A\n- One\n- Two\n## B\n- Three' } })
    await E.exitPlan({ result: { plan: '# Fix login flow\n## A\n- One\n- Two\n## B\n- Three' } })
    return [`${E.plans().map(p => `${p.id}:${p.title}`)}`, E.plans().length === 1 && E.bar('plan').title === 'Fix login flow']
  },
  async T10_ticked_boxes(E) {
    await E.exitPlan({ result: { plan: '# Ship\n- [x] Read code\n- [x] Find bug\n- [ ] Patch' } })
    return [E.steps('plan'), E.steps('plan') === 'Read code:done Find bug:done Patch:active']
  },
  async T16b_strips_survive_import(E) {
    await E.exitPlan({ result: { plan: '# P\n## A\n- One\n## B\n- Two' } })
    await E.spawn('ag1', 'Scan tests')
    await E.exitPlan({ result: { plan: '# P\n## A\n- One\n## B\n- Two\n- Three' } })
    return [`${E.bar('plan').agents?.map(a => a.title)}`, E.bar('plan').agents?.length === 1]
  },
  async T20_parallel_bars(E) {
    await Promise.all([create(E, 'x'), create(E, 'y')])
    return [E.plans().map(p => p.id).join(), E.plans().length === 2]
  },
  async T25b_shell_not_counted(E) {
    await E.turnStart()
    await create(E)
    let reminded = false
    for (let i = 0; i < 12; i++) if (((await E.work('Bash', false)).context ?? []).length) reminded = true
    return [`12 shell calls, reminder ${reminded}`, !reminded]
  },
  async T30_T31_no_import(E) {
    await E.exitPlan({ deny: 'no' })
    await E.exitPlan({ isError: true, result: { plan: '# X\n- a\n- b' } })
    await E.exitPlan({ result: { plan: null } })
    return [`${E.plans().length} bars`, E.plans().length === 0]
  },
  async N2_one_bar_one_block(E) {
    await E.turnStart()
    await E.exitPlan({ result: { plan: '# Fix login\n## A\n- One\n## B\n- Two' } })
    await E.work('Edit')
    await E.call({ id: 'plan', next: true })
    await E.call({ id: 'plan', next: true })
    const r = await E.stop('All set.')
    return [`${E.plans().length} bar, ${E.bar('plan').state}, stop ${r.block ? 'blocked' : 'passes'}`, E.plans().length === 1 && !r.block]
  },
  async bars_survive_a_restart(E) {
    const kept = new Map()
    const first = await boot(file, kept)
    await create(first)
    await first.spawn('ag1', 'Scan tests')
    await first.call({ id: 't', next: true })
    await first.everyTick()
    const second = await boot(file, kept)
    const bar = second.bar('t')
    const ok = !!bar && second.steps('t') === first.steps('t') && (bar.agents ?? []).length === 0
    return [`restored ${!!bar}, same steps ${bar ? second.steps('t') === first.steps('t') : false}, strips dropped ${bar ? (bar.agents ?? []).length === 0 : false}`, ok]
  },
  async auto_mode_ask_is_not_needs_approval(E) {
    // issue #4: the auto-mode classifier settles an ask by itself; no dialog, so nobody is asked
    await create(E)
    await E.spawn('ag1', 'Run the suite')
    const held = await E.hold('ag1', { dialog: false })
    E.tick(5000)
    await E.fireTimers()
    const strip = E.bar('t').agents.find(a => a.id === 'ag1')
    await held.release()
    return [`while the tool runs: ${strip.state} / ${strip.tool}`, strip.state === 'running' && strip.tool === 'Bash']
  },
  async needs_approval_only_while_the_dialog_is_up(E) {
    await create(E)
    await E.spawn('ag1', 'Run the suite')
    await E.agentTool('ag1', 'Read')
    const held = await E.hold('ag1')
    const asked = E.bar('t').agents.find(a => a.id === 'ag1')
    await E.deny('ag1')
    const denied = E.bar('t').agents.find(a => a.id === 'ag1')
    await held.release()
    const after = E.bar('t').agents.find(a => a.id === 'ag1')
    const shown = `${asked.state}/${asked.tool} → ${denied.state}/${denied.tool} → ${after.state}/${after.tool}`
    return [shown, asked.state === 'waiting' && asked.tool === 'Needs approval' && denied.state === 'running' && denied.tool === 'Bash' && after.tool === 'Bash']
  },
  async parallel_call_ending_keeps_the_dialog(E) {
    // one agent runs two calls at once; the quick one ends while the other's dialog is still up
    await create(E)
    await E.spawn('ag1', 'Run the suite')
    const asked = await E.hold('ag1')
    const quick = await E.hold('ag1', { dialog: false })
    await quick.release()
    const during = E.bar('t').agents.find(a => a.id === 'ag1')
    await E.deny('ag1')
    await asked.release()
    const after = E.bar('t').agents.find(a => a.id === 'ag1')
    const shown = `dialog up: ${during.state}/${during.tool}, after: ${after.state}/${after.tool}`
    return [shown, during.state === 'waiting' && during.tool === 'Needs approval' && after.state === 'running' && after.tool === 'Bash']
  },
  async two_dialogs_clear_one_by_one(E) {
    await create(E)
    await E.spawn('ag1', 'Run the suite')
    const first = await E.hold('ag1', { dialog: false })
    const second = await E.hold('ag1', { dialog: false })
    await E.raw('classic.PermissionRequest', { agent_id: 'ag1', tool_name: 'Bash', tool_input: {} })
    await E.raw('classic.PermissionRequest', { agent_id: 'ag1', tool_name: 'Bash', tool_input: {} })
    await E.deny('ag1')
    const one = E.bar('t').agents.find(a => a.id === 'ag1')
    await E.deny('ag1')
    const none = E.bar('t').agents.find(a => a.id === 'ag1')
    await first.release()
    await second.release()
    const shown = `one left: ${one.state}/${one.tool}, none left: ${none.state}/${none.tool}`
    return [shown, one.state === 'waiting' && one.tool === 'Needs approval' && none.state === 'running' && none.tool === 'Bash']
  },
  async agents_make_no_sounds(E) {
    // agents with no task bar open land on the mod's own Agents bar, whose state follows them
    await E.spawn('ag1', 'Scan tests')
    await E.spawn('ag2', 'Read docs')
    await E.agentTool('ag1', 'Read')
    // ag2 waits on an approval: its strip and the Agents bar turn amber
    const held = await E.hold('ag2')
    E.tick(700)
    await E.fireTimers()
    const waited = E.bar('agents:auto')?.state
    await held.release()
    await E.turnComplete('ag1', 'error')
    await E.turnComplete('ag2')
    E.tick(1000)
    await E.fireTimers()
    // and on a task bar: a failed agent
    await create(E)
    await E.spawn('ag3', 'Build')
    await E.turnComplete('ag3', 'error')
    return [`sounds ${E.sounds.length ? E.sounds.join(', ') : 'none'}; agents bar while waiting ${waited}`, E.sounds.length === 0 && waited === 'needs_input']
  },
  async finished_bar_stays_by_default(E) {
    // auto-close is off until the person turns it on: a finished bar stays until it is closed
    await create(E)
    await E.call({ id: 't', state: 'done' })
    for (let i = 0; i < 120; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    return [`shown after 2 min ${!!E.bar('t')}`, !!E.bar('t')]
  },
  async autoclose_is_on_by_default() {
    // shipped on: a finished bar leaves 30 s after it finished with nothing set, and the command turns it off
    globalThis.AUTOCLOSE_FRESH = true
    try {
      const F = await boot(file)
      await create(F)
      await F.call({ id: 't', state: 'done' })
      for (let i = 0; i < 29; i++) {
        F.tick(1000)
        await F.everyTick()
      }
      const at29 = !!F.bar('t')
      for (let i = 0; i < 3; i++) {
        F.tick(1000)
        await F.everyTick()
      }
      const at32 = !!F.bar('t')
      const off = (await F.command('progress-autoclose')).text
      return [`shown at 29 s ${at29}, at 32 s ${at32}; command: "${off}"`, at29 && !at32 && /stay until closed/.test(off)]
    } finally {
      delete globalThis.AUTOCLOSE_FRESH
    }
  },
  async mod_makes_no_network_call_and_adds_no_tokens() {
    // the source holds no request, no update machinery, no system prompt section, no edit gate and no reminder
    const files = modFiles(ENTRY)
    const banned = ['$.http', 'api.github.com', 'prompt.compose', 'WORK_BEFORE_PLAN', 'CALLS_BEFORE_NUDGE', 'checkVersion', 'fetchNewest', 'autoCheck', 'readInstall', 'updateCheck', 'VersionState', 'UPDATE_CHECK'].flatMap(w => files.filter(f => f.src.includes(w)).map(f => `${w} in ${f.name}`))
    return [`found: ${banned.join(', ') || 'none'}`, banned.length === 0]
  },
  async autoclose_command_turns_leaving_on_and_off(E) {
    // /progress-autoclose turns auto-close on, and off again; on, a finished bar leaves 30 s after it finished
    const ticks = async n => {
      for (let i = 0; i < n; i++) {
        E.tick(1000)
        await E.everyTick()
      }
    }
    const on = (await E.command('progress-autoclose')).text
    await create(E)
    await E.call({ id: 't', state: 'done' })
    await ticks(29)
    const at29 = !!E.bar('t')
    await ticks(2)
    const at31 = !!E.bar('t')
    const off = (await E.command('progress-autoclose')).text
    await create(E, 'u')
    await E.call({ id: 'u', state: 'done' })
    await ticks(60)
    const kept = !!E.bar('u')
    return [`on: "${on}"; shown at 29 s ${at29}, at 31 s ${at31}; off: "${off}"; kept a minute ${kept}`, /leave 30 s/.test(on) && at29 && !at31 && /stay until closed/.test(off) && kept]
  },
  async autoclose_choice_lasts_a_new_session(E) {
    // the choice is kept in the store, so the next session starts with auto-close on as well
    const kept = new Map()
    const A = await boot(file, kept)
    await A.command('progress-autoclose')
    const B = await boot(file, kept)
    await create(B)
    await B.call({ id: 't', state: 'done' })
    for (let i = 0; i < 40; i++) {
      B.tick(1000)
      await B.everyTick()
    }
    return [`stored ${kept.get('autoclose')}, bar after 40 s in the next session ${!!B.bar('t')}`, kept.get('autoclose') === 'true' && !B.bar('t')]
  },
  async broken_store_costs_only_the_saves() {
    // a store file the host cannot read (left as three zero bytes) throws on every call: the session still starts and
    // its clock runs, so bars work and auto-close turns on for the session; only the saves are lost
    class Broken extends Map {
      has() { return true }
      get() { return '\0\0\0' }
      set() { throw new Error('store file cannot be read') }
      delete() { throw new Error('store file cannot be read') }
      keys() { throw new Error('store file cannot be read') }
    }
    let F
    try {
      F = await boot(file, new Broken())
    } catch (err) {
      return [`the session start threw: ${err.message}`, false]
    }
    // an unreadable store says nothing about auto-close: the shipped default, on, holds; the command turns it off
    const made = (await F.call({ id: 't', title: 'Task', stages: three() })).result ?? ''
    await F.call({ id: 't', state: 'done' })
    for (let i = 0; i < 31; i++) {
      F.tick(1000)
      await F.everyTick()
    }
    return [`call: "${made}"; finished bar after 31 s ${!!F.bar('t')}`, made.startsWith('t: ') && !F.bar('t')]
  },
  async done_bar_seconds_comes_from_the_config() {
    // the doneBarSeconds option sets how long a finished bar stays
    globalThis.OPTIONS = { doneBarSeconds: 10 }
    try {
      const F = await boot(file)
      await F.command('progress-autoclose')
      await create(F)
      await F.call({ id: 't', state: 'done' })
      const ticks = async n => {
        for (let i = 0; i < n; i++) {
          F.tick(1000)
          await F.everyTick()
        }
      }
      await ticks(9)
      const at9 = !!F.bar('t')
      await ticks(2)
      const at11 = !!F.bar('t')
      return [`shown at 9 s ${at9}, at 11 s ${at11}`, at9 && !at11]
    } finally {
      delete globalThis.OPTIONS
    }
  },
  async failed_save_is_tried_again(E) {
    // a save the store refused (its delete went through, its write did not) is owed, even if the bars never change
    // again: the clock tries it again after a while, and session.end at once
    const saved = async () => ((await E.$.store.get('plans:session-1')) ?? []).map(p => `${p.id}:${p.stages.flatMap(g => g.steps).find(t => t.status === 'active')?.title}`).join()
    const ticks = async n => {
      for (let i = 0; i < n; i++) {
        E.tick(1000)
        await E.everyTick()
      }
    }
    const set = E.$.store.set
    const refuse = () => {
      E.$.store.set = async () => {
        throw new Error('locked')
      }
    }
    await create(E)
    await ticks(1)
    const first = await saved()
    refuse()
    await E.call({ id: 't', next: true })
    await ticks(1)
    E.$.store.set = set
    const lost = await saved()
    await ticks(5)
    const soon = await saved()
    await ticks(26)
    const later = await saved()
    refuse()
    await E.call({ id: 't', next: true })
    await ticks(1)
    E.$.store.set = set
    await E.sessionEnd('clear')
    const atEnd = await saved()
    return [
      `saved "${first}"; refused: "${lost}", 5 s on "${soon}", 31 s on "${later}"; refused again, then session.end "${atEnd}"`,
      first === 't:A' && lost === '' && soon === '' && later === 't:B' && atEnd === 't:C',
    ]
  },
  async on_is_never_declared_again(E) {
    // the engine refuses a module that declares `on` anywhere but as register's parameter ("on is declared again
    // (shadowed)"): a dev mod's reload fails and the old code stays on. A toggle's (on: boolean) did that once. So a
    // file may declare it once, as the first parameter of the register function it exports, and the entry does
    void E
    const registers = /export\s+(?:async\s+)?(?:function\s+register\w*\s*\(|const\s+register\w*\s*(?::\s*\w+\s*)?=\s*(?:async\s*)?\()\s*(?=on\b)/
    const stray = []
    let isEntryTaking = false
    const files = modFiles(ENTRY)
    for (const [i, f] of files.entries()) {
      const code = bare(f.src)
      const m = registers.exec(code)
      const taken = m ? m.index + m[0].length : -1
      for (const at of onDeclarations(f.src)) {
        if (at !== taken) stray.push(`${f.name}:${f.src.slice(0, at).split('\n').length}`)
        else if (i === 0) isEntryTaking = true
      }
    }
    // the pattern itself, both ways
    const declare = ['(on: boolean) => 1', 'f((on) => 1)', 'on => 1', 'function f(a, on) {}', 'function f({ on }) {}', '({ a: on }: P) => 1', 'const { on } = x', 'let [a, on] = x', 'const { a: { b: on } } = x', 'const on = 1', 'let on', 'var on', 'function on() {}', 'class on {}', 'x = `${f((on) => 1)}`']
    const pass = ['registerView(on)', 'registerView(on)\n}', 'f(a, on)', "on('tool.call', f)", 'if (on) {}', 'x = c ? f(on) : y', 'f({ a: on })', 'return { on }', 'x = { on: 1 }', 'e.on = 1', '// const on', "say('(on) => 1')", 'r = /\\(on: /']
    const wrong = [...declare.filter(t => !onDeclarations(t).length), ...pass.filter(t => onDeclarations(t).length)]
    return [`on declared outside a register parameter: ${stray.join(', ') || 'nowhere'}; entry takes it ${isEntryTaking}; ${files.length} files; samples judged wrong: ${wrong.join(' | ') || 'none'}`, stray.length === 0 && isEntryTaking && wrong.length === 0]
  },
  async failed_or_waiting_bar_stays(E) {
    await create(E, 'x')
    await create(E, 'y')
    await E.call({ id: 'x', state: 'error', note: 'broke' })
    await E.call({ id: 'y', state: 'needs_input', note: 'which one?' })
    for (let i = 0; i < 60; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    return [`after 60s: error ${!!E.bar('x')}, needs input ${!!E.bar('y')}`, !!E.bar('x') && !!E.bar('y')]
  },
  async finished_bar_waits_for_its_agents(E) {
    // with auto-close on, a finished bar still waits for its agents
    await E.command('progress-autoclose')
    await create(E)
    await E.spawn('ag1', 'Scan tests')
    await E.call({ id: 't', state: 'done' })
    for (let i = 0; i < 40; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const whileRunning = !!E.bar('t')
    await E.turnComplete('ag1')
    for (let i = 0; i < 31; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    return [`kept while its agent runs ${whileRunning}, gone after ${!E.bar('t')}`, whileRunning && !E.bar('t')]
  },
  async full_list_keeps_the_new_bar(E) {
    for (const id of ['a', 'b', 'c']) await create(E, id, three(), id)
    await E.call({ id: 'd', title: 'd', stages: [S('One', st('A', 'done'), st('B', 'done'))] })
    const ids = E.plans().map(p => p.id).join(',')
    return [ids, ids === 'b,c,d']
  },
  async agents_bar_spares_bars_waiting_on_the_person(E) {
    for (const id of ['a', 'b', 'c']) {
      await create(E, id, three(), id)
      await E.call({ id, state: 'needs_input', note: 'which one?' })
    }
    await E.spawn('x', 'Look around')
    const ids = E.plans().map(p => `${p.id}:${p.state}`).join(',')
    return [ids, ids === 'a:needs_input,b:needs_input,c:needs_input']
  },
  async store_cleanup_keeps_the_current_session(E) {
    const kept = new Map([['plans:session-1', '[]'], ...Array.from({ length: 20 }, (_, i) => [`plans:old${i}`, '[]'])])
    const F = await boot(file, kept)
    await create(F)
    await F.everyTick()
    const sessions = [...kept.keys()].filter(k => k.startsWith('plans:')).length
    return [`current kept ${kept.has('plans:session-1')}, ${sessions} sessions`, kept.has('plans:session-1') && sessions === 20]
  },
  async cut_title_keeps_whole_characters(E) {
    await E.call({ id: 't', title: 'a'.repeat(79) + '😀 tail', stages: [S('One', 'A')] })
    const title = E.bar('t').title
    const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(title)
    return [`length ${title.length}, lone surrogate ${lone}`, !lone]
  },
  async agent_title_cut_keeps_whole_characters(E) {
    await E.spawn('ag1', 'x'.repeat(59) + '😀 and more')
    const t = E.bar('agents:auto').agents[0].title
    const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(t)
    return [`title length ${t.length}, lone surrogate ${lone}`, !lone]
  },
  async child_sits_under_its_parent_only_where_the_parent_is(E) {
    // the parent's Agents bar was pushed out; its children land on a new Agents bar side by side, not one under another
    await E.turnStart()
    await E.spawn('P', 'Parent agent')
    for (const id of ['a', 'b', 'c']) await create(E, id, three(), id)
    await E.spawn('C1', 'First child', 'P')
    await E.spawn('C2', 'Second child', 'P')
    const depths = (E.bar('agents:auto')?.agents ?? []).map(a => `${a.id}:${a.depth}`).join(' ')
    return [depths || 'no agents bar', depths === 'C1:0 C2:0']
  },
  async progress_agents_folds_every_bar(E) {
    const none = await E.command('progress-agents')
    await E.turnStart()
    // agents land on the newest open bar: v gets none, u and t one each
    await create(E, 'v', three(), 'Notes')
    await create(E, 'u', three(), 'Docs')
    await E.spawn('a1', 'Scan routes')
    await create(E)
    await E.spawn('a2', 'Read cart store')
    const a = await E.command('progress-agents')
    const folded = E.plans().filter(p => p.isFolded).map(p => p.id).join(',')
    // an agent started on a folded bar keeps it folded
    await E.spawn('a3', 'Third')
    const still = E.bar('t').isFolded === true
    const b = await E.command('progress-agents')
    const shown = E.plans().every(p => !p.isFolded)
    const ok = /No agent strips/.test(none.text) && /folded/.test(a.text) && folded === 'u,t' && still && /shown/.test(b.text) && shown
    return [`${none.text} | ${a.text} [${folded}] | still folded ${still} | ${b.text}`, ok]
  },
  async restore_drops_the_agents_bar(E) {
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await A.spawn('ag1', 'Scan routes')
    await A.spawn('ag2', 'Read cart store')
    await A.turnComplete()
    A.tick(1000)
    await A.everyTick()
    const before = A.plans().map(p => p.id).join(',')
    const B = await boot(file, kept)
    const ids = B.plans().map(p => p.id).join(',')
    return [`before: ${before || 'nothing'}, restored: ${ids || 'nothing'}`, before.includes('agents:auto') && !ids.includes('agents:auto')]
  },
  async reload_keeps_following_running_agents(E) {
    await E.turnStart()
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    await E.reload()
    await E.agentTool('ag1', 'Read')
    await E.turnComplete('ag1')
    await E.turnComplete()
    E.tick(1000)
    await E.everyTick()
    const a = E.bar('t').agents[0]
    return [`agent ${a.state} ${a.tool}`, a.state === 'done']
  },
  async agent_heard_before_the_reload_rebuilt_its_map(E) {
    // the reloaded module's hooks are live before its session.start runs: a call and the finish that come first still
    // find the agent by its strip
    await E.turnStart()
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    const start = E.sessionStart
    E.sessionStart = async () => {
      // under way, not done: a hook sees from its first line that this mod runs the session
      const started = E.raw('session.start', { surface: E.surface })
      await E.agentTool('ag1', 'Read')
      await E.turnComplete('ag1')
      return started
    }
    try {
      await E.reload()
    } finally {
      E.sessionStart = start
    }
    const a = E.bar('t').agents[0]
    return [`agent ${a.state} ${a.tool}`, a.state === 'done']
  },
  async windows_sound_path_goes_through_env(E) {
    E.$.plugin.root = "C:/Users/O'Brien/.claude/plugins/cache/zycck-mods/plan-progress/0.7.7"
    await E.ask()
    await new Promise(r => setTimeout(r, 10))
    const at = E.procs.findIndex(p => p.startsWith('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'))
    const wav = E.procEnvs[at]?.MELS_BETTER_CLAUDE_WAV ?? ''
    const ok = at >= 0 && !E.procs[at].includes("O'Brien") && wav.includes("O'Brien") && wav.endsWith('decision.wav')
    return [`command quotes the path ${E.procs[at]?.includes("O'Brien")}, env ${wav.slice(-40)}`, ok]
  },
  async footer_speed_is_not_written_twice(E) {
    // response after response (an agent loop), the footer is written only when its figure changes, and the live
    // figure at most once a second across responses: a write redraws the footer and the pictures by it
    const writes = []
    const orig = E.$.__update.bind(E.$)
    E.$.__update = function (a, fn) {
      const v = orig(a, fn)
      if (a.ref.key === 'speed') writes.push({ at: performance.now(), v: JSON.stringify(v) })
      return v
    }
    const piece = { kind: 'text', index: 0, text: 'x'.repeat(36) }
    const resp = n => [[{ kind: 'engine', ref: 1 }, 0], ...Array.from({ length: n }, (_, i) => [piece, i === 0 ? 0 : 50])]
    for (let i = 0; i < 3; i++) await E.stream(resp(30), { outputTokens: 300 })
    const same = writes.filter((w, i) => i > 0 && w.v === writes[i - 1].v).length
    const live = writes.filter(w => JSON.parse(w.v).isLive)
    const quick = live.filter((w, i) => i > 0 && w.at - live[i - 1].at < 1000).length
    return [`${writes.length} writes, ${same} the same as the one before, ${quick} live ones under a second apart`, HAS_SPEED ? writes.length > 0 && same === 0 && quick === 0 : writes.length === 0]
  },
  async resting_teammate_survives_a_new_helper(E) {
    // a pane teammate resting between turns keeps its strip when the main loop starts another agent on that bar, so
    // its next turn still has a strip to wake
    await E.call({ id: 'main', title: 'Main', stages: [S('One', st('A', 'active'), 'B')] })
    await E.spawn('T', 'Pane teammate')
    E.tick(1000)
    await E.everyTick()
    E.agentRows.get('T').status = 'idle'
    E.tick(1000)
    await E.everyTick()
    await E.spawn('C', 'Helper')
    const strips = () => (E.bar('main').agents ?? []).map(a => `${a.id}:${a.state}`).join(' ')
    const withHelper = strips()
    E.agentRows.get('T').status = 'running'
    E.tick(1000)
    await E.everyTick()
    const woken = strips()
    return [`helper started: ${withHelper}; teammate at work again: ${woken}`, withHelper === 'T:done C:running' && woken === 'T:running C:running']
  },
  async footer_dims_when_a_wait_follows_a_write(E) {
    // a zero-size chunk (a block's end, a server tool starting) writes the live figure just before the wait clock sees
    // the wait: the dim figure still goes out on that tick, or the footer stays bright through the whole wait
    const text = { kind: 'text', index: 0, text: 'x'.repeat(36) }
    await E.stream([[{ kind: 'engine', ref: 1 }, 0], ...Array.from({ length: 30 }, (_, i) => [text, i ? 50 : 0])], { outputTokens: 300 })
    // when the last text piece and the chunk after it arrive: the chunk comes inside the second that still counts as
    // writing, the clock's tick just past it
    const seen = {}
    const marked = (name, chunk) => ({
      ...chunk,
      get kind() {
        seen[name] ??= performance.now()
        return chunk.kind
      },
    })
    const pieces = Array.from({ length: 23 }, (_, i) => [i === 22 ? marked('text', text) : text, i ? 50 : 0])
    const run = E.stream([[{ kind: 'engine', ref: 2 }, 0], ...pieces, [marked('chunk', { kind: 'engine', ref: 3 }), 900], [{ kind: 'engine', ref: 4 }, 800]], { outputTokens: 400 })
    while (seen.chunk === undefined || performance.now() < Math.max(seen.chunk + 20, seen.text + 1050)) await new Promise(r => setTimeout(r, 5))
    const speed = () => E.$.__get({ ref: { key: 'speed' }, initial: null })
    const written = speed()?.isLive
    await E.everyTick()
    const waiting = speed()?.isLive
    await run
    return [`after the chunk live ${written}; on the wait clock's tick live ${waiting}`, HAS_SPEED ? written === true && waiting === false : written === undefined && waiting === undefined]
  },
  async workflow_agent_loop_is_not_remote_and_counts_its_tokens(E) {
    // a workflow agent the list never shows: no loop heard of it in 6 s makes it remote; a response of its own loop
    // (turn.step) makes it a subagent again and its stop usage counts its tokens, summed, for the row
    await create(E, 't', [S('One', st('A', 'active'))])
    await E.spawn('wf', 'Workflow agent')
    E.agentRows.delete('wf')
    for (let i = 0; i < 7; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const before = E.bar('t').agents[0]
    await E.stream([[{ kind: 'text', index: 0, text: 'hi' }, 0]], { agentId: 'wf', outputTokens: 40, model: 'claude-haiku-4-5-20251001' })
    await E.stream([[{ kind: 'text', index: 0, text: 'again' }, 0]], { agentId: 'wf', outputTokens: 60, model: 'claude-haiku-4-5-20251001' })
    for (let i = 0; i < 7; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const after = E.bar('t').agents[0]
    // each stop's usage is 10 input + the output: 50 + 70
    return [`kind ${before.kind} → ${after.kind}, tokens ${before.tokens} → ${after.tokens}`, before.kind === 'remote' && after.kind === 'subagent' && after.tokens === 120]
  },
  async fold_waits_for_its_own_bar(E) {
    // finished strips fold 5 s after their own batch ends, though another bar's batch finishes in the meantime
    await create(E, 'a')
    await create(E, 'b')
    await E.spawn('x1', 'Scan')
    await create(E, 'c')
    await E.spawn('y1', 'Write')
    await E.turnComplete('x1')
    const redraws = []
    let last = E.$.__get({ ref: { key: 'tick' }, initial: 0 })
    for (let s = 1; s <= 12; s++) {
      E.tick(1000)
      if (s === 4) await E.turnComplete('y1')
      await E.everyTick()
      const t = E.$.__get({ ref: { key: 'tick' }, initial: 0 })
      if (t !== last) redraws.push(s)
      last = t
    }
    return [`fold redraws at ${redraws.join(', ')} s`, redraws[0] === 6 && redraws.includes(10)]
  },
  // audit plan-state: B29, B22, B30, B51, B33, B55, B17
  async turn_end_keeps_failed_and_waiting_bars(E) {
    // every step closed, then a failed deploy or a question: the bar stays red or amber when the turn (or an agent)
    // ends, with no success chime
    await E.call({ id: 'x', title: 'Deploy', stages: [S('Ship', 'Build', 'Deploy')] })
    await E.call({ id: 'x', done: ['Build', 'Deploy'], state: 'error', note: 'Deploy failed: 502' })
    await E.call({ id: 'y', title: 'Push', stages: [S('Ship', 'Commit')] })
    await E.call({ id: 'y', done: ['Commit'], state: 'needs_input', note: 'Push to main?' })
    const before = E.sounds.length
    await E.spawn('ag1', 'Scan tests')
    await E.turnComplete('ag1')
    await E.turnComplete(undefined)
    const states = `${E.bar('x').state}, ${E.bar('y').state}`
    const played = E.sounds.slice(before)
    return [`after the turn ${states}; sounds ${played.join(', ') || 'none'}`, states === 'error, needs_input' && played.length === 0]
  },
  async new_task_on_a_finished_bar_starts_fresh(E) {
    // a second plan approved after the first finished starts at 0% on its own clock
    await E.exitPlan({ result: { plan: '# Add login\n## Build\n- Add route\n- Run tests\n## Ship\n- Update docs' } })
    for (let i = 0; i < 3; i++) await E.call({ id: 'plan', next: true })
    const first = E.bar('plan').state
    E.tick(45 * 60_000)
    const at = await E.$.clock.now()
    await E.exitPlan({ result: { plan: '# Add logout\n## Build\n- Add button\n- Wire handler\n- Run tests\n## Ship\n- Update docs' } })
    const plan = `${E.steps('plan')}, started ${(at - E.bar('plan').startedAt) / 60_000} min before`
    const ok = first === 'done' && plan === 'Add button:active Wire handler:pending Run tests:pending Update docs:pending, started 0 min before'
    return [`plan ${plan}`, ok]
  },
  async answer_from_remote_control_clears_waiting(E) {
    // the person answers from the phone (Remote Control) or a claude -p host: the amber bar goes back to work and the
    // next turn's 4th edit is not refused; a background task's notice is no answer
    const seen = []
    await E.turnStart()
    await E.call({ id: 'db', title: 'Migrate DB', stages: [S('Schema', 'Add table', 'Backfill'), S('Check', 'Run tests')] })
    for (const kind of ['bridge', 'sdk', 'task-notification']) {
      await E.work('Edit')
      await E.work('Edit')
      await E.stop('Batches of 1000 or all at once?')
      await E.turnComplete(undefined)
      await E.raw('prompt.submit', { origin: { kind }, text: 'batches', context: [] })
      const state = E.bar('db').state
      if (kind === 'task-notification') {
        seen.push(`${kind}: ${state}`)
        break
      }
      await E.turnStart()
      let refused = 0
      for (let i = 0; i < 4; i++) if ((await E.work('Edit')).deny) refused++
      seen.push(`${kind}: ${state}, ${refused} refused`)
    }
    return [seen.join('; '), seen.join('; ') === 'bridge: running, 0 refused; sdk: running, 0 refused; task-notification: needs_input']
  },
  async question_colours_the_task_bar(E) {
    // agents started while the task bar showed an error sit on the Agents bar; Claude's question turns the task bar
    // amber, never the Agents bar, which stays amber only while an agent's own dialog is up
    await E.call({ id: 'fix', title: 'Fix login', stages: [S('Work', st('Reproduce', 'active'), 'Patch', 'Test')] })
    await E.call({ id: 'fix', state: 'error', note: 'repro failed' })
    await E.spawn('ag1', 'Find the crash')
    await E.call({ id: 'fix', state: 'running' })
    let open = ''
    let held
    await E.ask(undefined, async () => {
      await E.agentTool('ag1', 'Read')
      open = `fix ${E.bar('fix').state}, agents ${E.bar('agents:auto').state}`
      held = await E.hold('ag1')
      return { result: {} }
    })
    const answered = `fix ${E.bar('fix').state}, agents ${E.bar('agents:auto').state}`
    await held.release()
    return [`question open: ${open}; answered: ${answered}`, open === 'fix needs_input, agents running' && answered === 'fix running, agents needs_input']
  },
  async agents_bar_leaves_with_autoclose(E) {
    // with auto-close on, the Agents bar leaves 30 s after its last agent finished, like a finished task bar
    await E.command('progress-autoclose')
    await E.spawn('ag1', 'Scan tests')
    await E.spawn('ag2', 'Read docs')
    E.tick(10_000)
    await E.turnComplete('ag1')
    await E.turnComplete('ag2')
    const state = E.bar('agents:auto')?.state
    for (let i = 0; i < 10; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    const stays = !!E.bar('agents:auto')
    for (let i = 0; i < 30; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    return [`${state}; there after 10 s ${stays}, after 40 s ${!!E.bar('agents:auto')}`, state === 'done' && stays && !E.bar('agents:auto')]
  },
  async agents_bar_stays_while_a_new_batch_runs(E) {
    // a batch started after the last one finished makes the Agents bar run again, so it does not leave under it, and it
    // leaves 30 s after that batch ends (from #24)
    await E.command('progress-autoclose')
    const ticks = async n => {
      for (let i = 0; i < n; i++) {
        E.tick(1000)
        await E.everyTick()
      }
    }
    await E.spawn('ag1', 'Scan tests')
    await E.turnComplete('ag1')
    await ticks(20)
    await E.spawn('ag2', 'Scan docs')
    await ticks(40)
    const whileRunning = E.bar('agents:auto')?.state
    await E.turnComplete('ag2')
    await ticks(29)
    const at29 = !!E.bar('agents:auto')
    await ticks(2)
    const at31 = !!E.bar('agents:auto')
    return [`after 40 s of the second batch ${whileRunning}, shown 29 s after it ${at29}, 31 s after ${at31}`, whileRunning === 'running' && at29 && !at31]
  },
  async agents_bar_keeps_an_agent_that_lands_as_it_leaves(E) {
    // the clock lets the finished Agents bar go and takes it away a moment later: an agent landing on it in between runs
    // it again, so the bar stays with the agent's strip rather than taking it along for good
    await E.command('progress-autoclose')
    await E.spawn('ag1', 'Scan tests')
    await E.turnComplete('ag1')
    for (let i = 0; i < 29; i++) {
      E.tick(1000)
      await E.everyTick()
    }
    E.tick(1500)
    await Promise.all([E.everyTick(), E.spawn('ag2', 'Scan docs')])
    const strip = () => E.bar('agents:auto')?.agents?.find(a => a.id === 'ag2')?.state ?? 'gone'
    const landed = `${E.bar('agents:auto')?.state ?? 'no bar'}, ag2 ${strip()}`
    await E.agentTool('ag2', 'Read')
    await E.turnComplete('ag2')
    const finished = strip()
    return [`as the bar left: ${landed}; after its work ag2 ${finished}`, landed === 'running, ag2 running' && finished === 'done']
  },
  // audit gate: B53, B54
  async finished_bar_gets_no_reminder(E) {
    // once the bar reads 100% done, a few follow-up edits in the same turn bring no "the bar not updated" line
    await E.turnStart()
    await E.call({ id: 'rename-api', title: 'Rename API', stages: [S('Code', 'Rename calls', 'Update docs')] })
    for (let i = 0; i < 3; i++) await E.work('Edit')
    await E.call({ id: 'rename-api', next: true })
    await E.call({ id: 'rename-api', next: true })
    const state = E.plans().find(p => p.id === 'rename-api')?.state
    let reminders = 0
    let isRefused = false
    for (let i = 0; i < 12; i++) {
      const r = await E.work('Edit')
      if (r.deny) isRefused = true
      if ((r.context ?? []).some(c => c.includes('not updated'))) reminders++
    }
    return [`bar ${state}, 12 edits after: ${reminders} reminders${isRefused ? ', refused' : ''}`, state === 'done' && reminders === 0 && !isRefused]
  },
  // audit persist: B39, B57, B31
  async idle_bars_are_not_saved_again(E) {
    // a finished bar left alone, or no bars after /progress-clear, leaves the plugin's file on disk alone: it is
    // written when the bars change, not once a second
    const writes = []
    const { set, delete: drop } = E.$.store
    E.$.store.set = async (k, v) => (writes.push('set'), set(k, v))
    E.$.store.delete = async k => (writes.push('delete'), drop(k))
    const idle = async () => {
      writes.length = 0
      for (let i = 0; i < 60; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      return writes.length
    }
    await create(E)
    await E.call({ id: 't', state: 'done' })
    await E.everyTick()
    const saved = writes.length
    const done = await idle()
    await E.command('progress-clear')
    await E.everyTick()
    const cleared = await idle()
    return [`writes on the change ${saved}, in 60 s idle: done bar ${done}, after clear ${cleared}`, saved > 0 && done === 0 && cleared === 0]
  },
  async store_trim_drops_the_session_left_longest(E) {
    // a session saved long ago but worked in just now keeps its bars when a new session pushes the store past
    // 20 sessions; the one left alone longest goes instead
    const kept = new Map([['plans:session-1', JSON.stringify([])]])
    const A = await boot(file, kept)
    await create(A)
    await A.everyTick()
    for (let i = 1; i < 20; i++) kept.set(`plans:s${i}`, kept.get('plans:session-1'))
    const resumed = await boot(file, kept)
    await resumed.call({ id: 't', next: true })
    resumed.tick(1000)
    await resumed.everyTick()
    globalThis.SESSION = 'session-2'
    try {
      const fresh = await boot(file, kept)
      await create(fresh, 'u')
      await fresh.everyTick()
    } finally {
      delete globalThis.SESSION
    }
    const again = await boot(file, kept)
    const ok = kept.has('plans:session-1') && !kept.has('plans:s1') && again.steps('t') === resumed.steps('t')
    return [`worked-in session kept ${kept.has('plans:session-1')}, oldest untouched kept ${kept.has('plans:s1')}, resumed bar ${again.steps('t') || 'none'}`, ok]
  },
  async resume_inside_the_app_brings_its_bars_back(E) {
    // /resume to an older conversation without restarting shows that conversation's bars where it left them, and
    // neither its saved bars nor the ones of the session left behind are wiped; a /clear and a /resume back does too
    const kept = new Map()
    globalThis.SESSION = 'session-old'
    try {
      const old = await boot(file, kept)
      await create(old, 'mig', [S('Move', st('Schema', 'done'), st('Data', 'active'))], 'Migration')
      await old.everyTick()
    } finally {
      delete globalThis.SESSION
    }
    const F = await boot(file, kept)
    await create(F, 'today', three(), 'Today')
    await F.everyTick()
    await F.sessionEnd('resume')
    // a tick can come between the wipe and the new id
    F.tick(1000)
    await F.everyTick()
    F.switchSession('session-old')
    F.tick(1000)
    await F.everyTick()
    F.tick(1000)
    await F.everyTick()
    const shown = F.plans().map(p => p.id).join(',')
    const isSaved = kept.has('plans:session-old') && kept.has('plans:session-1')
    await F.sessionEnd('clear')
    F.switchSession('session-new')
    F.tick(1000)
    await F.everyTick()
    const cleared = F.plans().length
    await F.sessionEnd('resume')
    F.switchSession('session-1')
    F.tick(1000)
    await F.everyTick()
    const back = F.plans().map(p => p.id).join(',')
    const ok = shown === 'mig' && F.steps('today') !== '' && isSaved && cleared === 0 && back === 'today' && kept.has('plans:session-old')
    return [`after /resume: ${shown || 'none'}, both saved ${isSaved}; after /clear ${cleared} bars, /resume back: ${back || 'none'}`, ok]
  },
  // audit parse: B23, B26
  async plan_code_block_is_not_markup(E) {
    // a plan's code block stays code: its "# run the unit tests" is neither the bar's name nor a stage, and its diff
    // lines are not steps; the bar is "Plan" with the stages the plan wrote
    const plan = '## Steps\n1. Add refresh call\n2. Retry the request\n```diff\n- const old = a()\n+ const now = b()\n```\n## Verification\n```bash\n# run the unit tests\nnpm test\n# then the e2e suite\n```\n- Log in, wait 1 h, reload'
    await E.exitPlan({ result: { plan } })
    const p = E.bar('plan')
    const shape = `${p.title}: ${p.stages.map(s => `${s.name}[${s.steps.map(x => x.title)}]`).join(' ')}`
    return [shape, shape === 'Plan: Steps[Add refresh call,Retry the request] Verification[Log in, wait 1 h, reload]']
  },
  async plan_heading_steps_are_steps(E) {
    // steps written as "### 1. Add a token bucket" with prose under them are the bar's steps, so the pill reads
    // "Implementation | Add a token bucket", not the first path of the files list
    const plan = '# Add rate limiting\n## Context\nClients hammer /search.\n## Implementation\n### 1. Add a token bucket\nA bucket per key.\n### 2. Wire it into the router\nAnswer 429 when empty.\n### 3. Expose the limits in config\nRead RATE_LIMIT.\n## Files to change\n- src/limit/bucket.ts (new)\n## Verification\n- npm test'
    await E.exitPlan({ result: { plan } })
    const shape = E.bar('plan').stages.map(s => `${s.name}[${s.steps.map(x => x.title)}]`).join(' ')
    const want = 'Implementation[Add a token bucket,Wire it into the router,Expose the limits in config] Files to change[src/limit/bucket.ts (new)] Verification[npm test]'
    return [`${shape}; ${E.steps('plan').split(' ')[0]}`, shape === want && E.steps('plan').startsWith('Add a token bucket:active')]
  },
  // audit review
  async numbered_sections_with_prose_intro_stay_stages(E) {
    // numbered sections that carry lists stay stages when one of them ("1. Context") is prose only: their list items
    // are the steps the bar draws, and the prose section is left out, not made a step to work through
    const shapes = []
    for (const plan of [
      '# Add export\n## 1. Context\nUsers want CSV export.\n## 2. Backend\n- Add /export route\n- Stream rows as CSV\n## 3. Frontend\n- Add Export button\n- Show progress\n## 4. Verification\n- npm test\n- Export 10k rows by hand',
      '# Refresh tokens\n## Plan\n### 1. Summary\nTokens expire mid-session.\n### 2. Server\n- Add refresh endpoint\n- Rotate tokens\n### 3. Client\n- Call refresh on 401\n- Retry request',
      '# Fix cookie\n## 1. Root cause\nThe cookie is dropped on redirect.\n## 2. Fix\n- Set SameSite=Lax\n- Keep the cookie on 302\n## 3. Tests\n- Add e2e test',
    ]) {
      await E.exitPlan({ result: { plan } })
      shapes.push(E.bar('plan').stages.map(s => `${s.name}[${s.steps.map(x => x.title)}]`).join(' '))
    }
    const want = [
      'Backend[Add /export route,Stream rows as CSV] Frontend[Add Export button,Show progress] Verification[npm test,Export 10k rows by hand]',
      'Server[Add refresh endpoint,Rotate tokens] Client[Call refresh on 401,Retry request]',
      'Fix[Set SameSite=Lax,Keep the cookie on 302] Tests[Add e2e test]',
    ]
    return [shapes.join('; '), shapes.every((s, i) => s === want[i])]
  },
  async subagent_amber_is_not_the_question(E) {
    // a subagent set its own bar waiting, quietly; then the main loop asks the person: the question chimes and turns
    // the main bar amber, and the answer leaves the subagent's waiting bar and its note alone
    await E.turnStart()
    await E.call({ id: 'main', title: 'Main', stages: [S('Work', 'One', 'Two')] })
    await E.spawn('ag', 'Scan repo')
    await E.call({ agentId: 'ag', id: 'scan', title: 'Scan', stages: [S('Scan', 'P1', 'P2')] })
    await E.call({ agentId: 'ag', id: 'scan', state: 'needs_input', note: 'which folder?' })
    const before = E.sounds.length
    let during
    await E.ask(undefined, () => ((during = `main ${E.bar('main').state}, scan ${E.bar('scan').state}`), { result: {} }))
    const after = `main ${E.bar('main').state}, scan ${E.bar('scan').state} (${E.bar('scan').note})`
    const chimes = E.sounds.length - before
    const ok = chimes === 1 && during === 'main needs_input, scan needs_input' && after === 'main running, scan needs_input (which folder?)'
    return [`chimes ${chimes}; during: ${during}; after: ${after}`, ok]
  },
  async session_end_save_survives_a_cut(E) {
    // session.end runs under a short bound that can cut a store call: a save cut there leaves the last save in place
    // rather than no save at all, so the next --resume still finds the bars
    await create(E)
    await E.everyTick()
    await E.call({ id: 't', next: true })
    const set = E.$.store.set
    E.$.store.set = async () => {
      throw new Error('aborted')
    }
    try {
      await E.sessionEnd('exit')
    } catch {}
    E.$.store.set = set
    const saved = await E.$.store.get('plans:session-1')
    const kept = Array.isArray(saved) ? saved.map(p => p.id).join() : 'nothing'
    return [`after a cut save at session end, saved bars: ${kept}`, kept === 't']
  },
  async plan_mode_step_cut_keeps_whole_emoji(E) {
    // a plan-mode step longer than 120 is cut as the tool cuts titles: an emoji across the edge goes whole, never half
    await E.exitPlan({ result: { plan: `# Ship it\n## Build\n- ${'a'.repeat(119)}🚀 and the rest\n- Run tests\n## Check\n- npm test` } })
    const t = E.bar('plan')?.stages[0]?.steps[0]?.title ?? ''
    const isHalf = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(t)
    return [`step of ${t.length} units ends ${JSON.stringify(t.slice(-3))}, half an emoji ${isHalf}`, !isHalf && t === 'a'.repeat(119)]
  },
  async plan_mode_headings_are_capped(E) {
    // plan-mode headings are capped as the tool caps them: the H1 title at 80, a stage name (a heading may become a
    // step) at 120
    const h1 = 'Refactor ' + 'the session store '.repeat(8)
    const h2 = 'Move '.repeat(40)
    await E.exitPlan({ result: { plan: `# ${h1}\n## ${h2}\n- Add route\n- Run tests\n## Check\n- npm test` } })
    const b = E.bar('plan')
    const seen = `title ${b.title.length} of ${h1.trim().length}, stage ${b.stages[0].name.length} of ${h2.trim().length}`
    return [seen, b.title === h1.slice(0, 80).trimEnd() && b.stages[0].name === h2.slice(0, 120).trimEnd()]
  },
  async inline_code_line_opens_no_fence(E) {
    // a plan-mode line opening with inline code (```js``` ...) is not a fence and swallows nothing after it; the
    // shell comments and list lines of a real ``` or ~~~ block are still skipped
    const plan = [
      '# Speed up tests',
      '## Context',
      '```js``` files load the old config on every run.',
      '## Build',
      '- Cache deps',
      '- Split suites',
      '```bash',
      '# not a heading',
      '- not a step',
      '```',
      '## Check',
      '- Run CI',
      '~~~',
      '- not a step either',
      '~~~',
    ].join('\n')
    await E.exitPlan({ result: { plan } })
    const shape = (E.bar('plan')?.stages ?? []).map(s => `${s.name}[${s.steps.map(x => x.title)}]`).join(' ')
    return [shape, shape === 'Build[Cache deps,Split suites] Check[Run CI]']
  },
  async resumed_agent_gets_its_strip_back_after_the_next_batch(E) {
    // an agent resumed under the same id (a message sent to it, an in-process teammate's next turn) after the next
    // spawn cleared its finished batch gets its strip back on the main loop's bar, and its end shows there
    const strips = () => (E.bar('main').agents ?? []).map(a => `${a.id}:${a.state}`).join(' ')
    await E.call({ id: 'main', title: 'Main', stages: [S('Work', 'One', 'Two')] })
    await E.spawn('a1', 'Scan')
    await E.turnComplete('a1')
    await E.spawn('a2', 'Fix')
    const cleared = strips()
    await E.agentTool('a1', 'Grep')
    const back = strips()
    await E.turnComplete('a1')
    const ended = strips()
    return [`next batch: ${cleared}; a1 resumed: ${back}; a1 ends: ${ended}`, cleared === 'a2:running' && back === 'a2:running a1:running' && ended === 'a2:running a1:done']
  },
  async resting_teammate_survives_the_next_task(E) {
    // a pane teammate resting between turns keeps its strip when the bar gets its next task, so its next turn still has
    // a strip to wake
    const strips = () => (E.bar('session').agents ?? []).map(a => `${a.id}:${a.state}`).join(' ')
    await E.updatePlan({ intro: 'Fix login', items: [{ content: 'Patch', status: 'in_progress' }, { content: 'Test', status: 'pending' }], scope: 'first_task' })
    await E.spawn('T', 'Pane teammate')
    E.agentRows.get('T').status = 'idle'
    E.tick(1000)
    await E.everyTick()
    await E.updatePlan({ advance: true })
    await E.updatePlan({ intro: 'Add dark mode', items: [{ content: 'Tokens', status: 'in_progress' }, { content: 'Toggle', status: 'pending' }], scope: 'new_task' })
    const kept = strips()
    E.agentRows.get('T').status = 'running'
    E.tick(1000)
    await E.everyTick()
    const woken = strips()
    return [`next task: ${kept || 'no strips'}; teammate's next turn: ${woken || 'no strips'}`, kept === 'T:done' && woken === 'T:running']
  },
  async agents_bar_clock_starts_over_after_a_finished_batch(E) {
    // a resting teammate keeps the batch open (the clock runs on, the bar is not done); once it shuts down the batch is
    // over, and a helper spawned 20 minutes later counts from its own start, not from the first batch
    const clock = async () => ((await E.$.clock.now()) - E.bar('agents:auto').startedAt) / 1000
    await E.spawn('T', 'Pane teammate')
    await E.spawn('a1', 'First')
    E.agentRows.get('T').status = 'idle'
    E.tick(1000)
    await E.everyTick()
    await E.turnComplete('a1')
    const open = `${E.bar('agents:auto').state} ${E.bar('agents:auto').agentsDoneAt ?? 'open'}`
    E.tick(20 * 60_000)
    E.agentRows.get('T').status = 'running'
    E.tick(1000)
    await E.everyTick()
    const woken = `${E.bar('agents:auto').state} ${await clock()}s`
    E.agentRows.get('T').status = 'completed'
    E.tick(1000)
    await E.everyTick()
    const over = E.bar('agents:auto').state
    E.tick(20 * 60_000)
    await E.spawn('a2', 'Second')
    const spawned = `${E.bar('agents:auto').state} ${await clock()}s`
    const ok = open === 'running open' && woken === 'running 1202s' && over === 'done' && spawned === 'running 0s'
    return [`first batch with T resting: ${open}; teammate's next turn 20 min on: ${woken}; after it shut down ${over}; helper 20 min after that: ${spawned}`, ok]
  },
  async reload_keeps_the_fold_and_a_resting_teammate(E) {
    // the mod reloaded just after a helper finished beside a resting teammate: nothing folds (the batch is open), and the
    // pane teammate resting before the reload still wakes for its next turn
    const tick = () => E.$.__get({ ref: { key: 'tick' }, initial: 0 })
    await E.call({ id: 'main', title: 'Main', stages: [S('Work', 'One', 'Two')] })
    await E.spawn('T', 'Pane teammate')
    await E.spawn('a1', 'Helper')
    E.agentRows.get('T').status = 'idle'
    E.tick(1000)
    await E.everyTick()
    await E.turnComplete('a1')
    E.tick(1500)
    await E.reload()
    const before = tick()
    E.tick(4000)
    await E.everyTick()
    const redraws = tick() - before
    E.agentRows.get('T').status = 'running'
    E.tick(1000)
    await E.everyTick()
    const woken = E.bar('main').agents.find(a => a.id === 'T')?.state
    return [`redraws when no fold is due ${redraws}; teammate's next turn: T ${woken}`, redraws === 0 && woken === 'running']
  },
  async grandchild_sits_under_its_parent(E) {
    // a grandchild strip goes right under its parent, one level deeper, before the parent's later siblings; a second
    // grandchild follows the first, and a later child of the top agent goes after them all
    const order = () => E.bar('main').agents.map(a => `${a.id}/${a.depth}`).join(' ')
    await E.call({ id: 'main', title: 'Main', stages: [S('Work', 'One', 'Two')] })
    await E.spawn('P', 'Parent')
    await E.spawn('C1', 'Child one', 'P')
    await E.spawn('C2', 'Child two', 'P')
    await E.spawn('G', 'Grandchild', 'C1')
    const first = order()
    await E.spawn('G2', 'Grandchild two', 'C1')
    await E.spawn('C3', 'Child three', 'P')
    const second = order()
    return [`${first}; then ${second}`, first === 'P/0 C1/1 G/2 C2/1' && second === 'P/0 C1/1 G/2 G2/2 C2/1 C3/1']
  },
  async next_task_child_goes_under_its_nearest_kept_ancestor(E) {
    // the next task keeps the last one's strips still at work: a grandchild whose own parent finished moves up under
    // the grandparent still at work, and a child whose parent finished goes to the top
    await E.updatePlan({ intro: 'Fix login', items: [{ content: 'Patch', status: 'in_progress' }, { content: 'Test', status: 'pending' }], scope: 'first_task' })
    await E.spawn('P', 'Parent')
    await E.spawn('C', 'Child', 'P')
    await E.spawn('G', 'Grandchild', 'C')
    await E.spawn('Q', 'Other')
    await E.spawn('K', 'Kid', 'Q')
    await E.turnComplete('C')
    await E.turnComplete('Q')
    await E.updatePlan({ advance: true })
    await E.updatePlan({ advance: true })
    await E.updatePlan({ intro: 'Add dark mode', items: [{ content: 'Tokens', status: 'in_progress' }, { content: 'Toggle', status: 'pending' }], scope: 'new_task' })
    const kept = (E.bar('session').agents ?? []).map(a => `${a.id}:${a.state}:${a.depth}`).join(' ')
    return [`kept ${kept}`, kept === 'P:running:0 G:running:1 K:running:0']
  },
  async closing_a_bar_keeps_an_agent_end_written_meanwhile(E) {
    // two agents end together while their bar is finished but still running: one's turn.complete closes the bar from
    // the latest stored copy, so the other's end written meanwhile stays; so does Stop when it sets a bar waiting.
    // The second end runs inside the first one's await: its clock read in the close, Stop's read in waitingIds
    const strips = id => (E.bar(id).agents ?? []).map(a => `${a.id}:${a.state}`).join(' ')
    await E.turnStart()
    await E.call({ id: 'main', title: 'Main', stages: [S('Work', 'One', 'Two')] })
    for (const a of ['X', 'Y']) await E.spawn(a, `Helper ${a}`)
    // workflow agents: never listed, so nothing heals a strip left running
    E.agentRows.clear()
    await E.call({ id: 'main', next: true })
    await E.call({ id: 'main', next: true, state: 'running' })
    const now = E.$.clock.now
    let isFired = false
    E.$.clock.now = async () => {
      if (!isFired && E.bar('main').agents.find(a => a.id === 'X').state === 'done') {
        isFired = true
        await E.turnComplete('Y')
      }
      return now()
    }
    await E.turnComplete('X')
    E.$.clock.now = now
    E.tick(5000)
    await E.everyTick()
    const closed = `${E.bar('main').state}; ${strips('main')}`
    await E.call({ id: 'next', title: 'Next', stages: [S('Work', 'One', 'Two')] })
    for (const a of ['V', 'U']) await E.spawn(a, `Helper ${a}`)
    E.agentRows.clear()
    const get = E.$.__get
    let reads = 0
    E.$.__get = function (a) {
      if (a.ref.key === 'plans' && ++reads === 2) {
        E.$.__get = get
        return E.turnComplete('U').then(() => get.call(this, a))
      }
      return get.call(this, a)
    }
    await E.stop('Which one do you want?')
    E.$.__get = get
    const asked = `${E.bar('next').state}; ${strips('next')}`
    const ok = isFired && reads === 2 && closed === 'done; X:done Y:done' && asked === 'needs_input; V:running U:done'
    return [`Y ended inside X's close ${isFired}: ${closed}; U ended inside Stop ${reads === 2}: ${asked}`, ok]
  },
  async subagent_plan_leaves_the_main_bar(E) {
    // a subagent's or teammate's ExitPlanMode is its own plan: the main "plan" bar keeps its stages, no "shows this plan"
    // line, no chime. E.exitPlan names no agent, so the hooks loaded again over E.$ take the call; the main loop's call
    // through them, which does take the bar, shows they reach the hook
    await E.exitPlan({ result: { plan: '# Fix login\n## A\n- One\n- Two' } })
    await E.spawn('ag', 'Plan the cache')
    const hooks = []
    ;(await import(new URL(file, new URL('../engine.mjs', import.meta.url)).href + '?n=' + Math.random())).register((ev, m, fn) => hooks.push(fn ? { ev, m, fn } : { ev, m: null, fn: m }), {})
    // loaded anew, so told that the session started: a mod stands aside until then
    await hooks.find(h => h.ev === 'session.start').fn(E.$, { cwd: '/', surface: E.surface, isInteractive: true }, async () => ({ cwd: '/' }))
    const send = (e, plan) => {
      const chain = hooks.filter(h => h.ev === 'tool.call' && (!h.m || Object.entries(h.m).every(([k, v]) => e[k] === v)))
      const run = (i, x) => (i < chain.length ? chain[i].fn(E.$, x, y => run(i + 1, y)) : Promise.resolve({ result: { plan } }))
      return run(0, e)
    }
    const shown = () => `${E.bar('plan').title} [${E.steps('plan')}]`
    const lines = r => (r.context ?? []).filter(c => c.startsWith('mels-better-clawd')).length
    const before = E.sounds.length
    const theirs = await send({ tool: 'ExitPlanMode', agentId: 'ag', tool_use_id: 'x1' }, '# Add cache\n## B\n- Three\n- Four')
    const kept = shown()
    const chimes = E.sounds.length - before
    const ours = await send({ tool: 'ExitPlanMode', tool_use_id: 'x2' }, '# Add cache\n## B\n- Three\n- Four')
    const ok = kept === 'Fix login [One:active Two:pending]' && lines(theirs) === 0 && chimes === 0 && shown().startsWith('Add cache [') && lines(ours) === 0
    return [`after the agent's plan: ${kept}, lines ${lines(theirs)}, chimes ${chimes}; after the main loop's: ${shown()}, lines ${lines(ours)}`, ok]
  },
  async same_plan_approved_again_runs_again(E) {
    // the same plan approved twice in plan mode: the second is a new run from the start with its own clock, not
    // finished at once with the first run's time
    const md = '# Release\n## Build\n- Compile\n- Test\n## Ship\n- Deploy\n'
    await E.exitPlan({ result: { plan: md } })
    for (let i = 0; i < 3; i++) await E.call({ id: 'plan', next: true })
    const first = E.bar('plan')
    E.tick(3_600_000)
    await E.exitPlan({ result: { plan: md } })
    const approved = `${E.bar('plan').state} ${E.steps('plan')}`
    return [`approved again: ${approved}, new clock ${E.bar('plan').startedAt > first.endedAt}`, first.state === 'done' && approved === 'running Compile:active Test:pending Deploy:pending' && E.bar('plan').startedAt > first.endedAt]
  },
  async finished_plan_mode_plan_that_grows_keeps_its_steps(E) {
    // a plan-mode plan revised after it finished, under the same title: the finished steps stay done and the clock goes on
    await E.exitPlan({ result: { plan: '# Add export\n## Build\n- Add route\n- Run tests' } })
    for (let i = 0; i < 2; i++) await E.call({ id: 'plan', next: true })
    E.tick(5 * 60_000)
    await E.exitPlan({ result: { plan: '# Add export\n## Build\n- Add route\n- Run tests\n- Commit' } })
    const revised = `${E.steps('plan')}, started ${((await E.$.clock.now()) - E.bar('plan').startedAt) / 60_000} min before`
    return [`plan revised ${revised}`, revised === 'Add route:done Run tests:done Commit:active, started 5 min before']
  },
  async reopened_task_forgets_its_finish_time(E) {
    // a terminal task set back to pending (or in progress) after it was completed shows no stale finish time
    await E.taskTool('TaskCreate', { subject: 'A', description: 'a' }, { task: { id: '1', subject: 'A' } })
    await E.taskTool('TaskCreate', { subject: 'B', description: 'b' }, { task: { id: '2', subject: 'B' } })
    E.tick(5000)
    await E.taskTool('TaskUpdate', { taskId: '1', status: 'completed' })
    const doneAt = E.bar('tasks').stages[0].steps[0].doneAt
    E.tick(5000)
    await E.taskTool('TaskUpdate', { taskId: '1', status: 'in_progress' })
    const a = E.bar('tasks').stages[0].steps[0]
    return [`${a.title} ${a.status} doneAt ${a.doneAt}, was ${doneAt}`, doneAt !== undefined && a.status === 'active' && a.doneAt === undefined]
  },
  async agent_questions_are_silent(E) {
    // a subagent's question goes to Claude, not to the person: no sound, and the bar does not turn amber; the main
    // loop's own question chimes once and the bar goes back to running
    await create(E)
    await E.ask('ag1')
    const agentSounds = E.sounds.length
    const stateAfterAgentAsk = E.bar('t').state
    await E.ask()
    return [`agent ${agentSounds} sounds, bar after agent question ${stateAfterAgentAsk}; main ${E.sounds.join(', ')}`, agentSounds === 0 && stateAfterAgentAsk === 'running' && E.sounds.length === 1 && E.bar('t').state === 'running']
  },
  async question_in_any_script_marks_the_bar_waiting(E) {
    // a turn ending on a question waits on the person whatever mark asks it: the full-width one (zh, ja), the Arabic
    // one, or one closed by markdown; each turns the bar amber, a statement does not
    await create(E)
    const seen = []
    for (const msg of ['要先修复测试吗？', 'هل أتابع؟', 'Should I **drop the old cache?**', 'Done.']) {
      await E.stop(msg)
      seen.push(E.bar('t').state)
      await E.submit()
    }
    return [`？ ؟ ?** and a statement: ${seen.join(', ')}`, seen.join() === 'needs_input,needs_input,needs_input,running']
  },
  async question_waits_while_background_work_runs(E) {
    // a question at the end of a turn waits on the person even while a dev server or a build runs in the background:
    // the bar turns amber, and the turn is not sent back
    await E.turnStart()
    await create(E)
    await E.raw('tool.call', { tool: 'Bash', command: 'npm run dev', run_in_background: true, tool_use_id: 'b1' })
    const msg = 'The dev server is up on :5173. Which page should I check first?'
    const r = await E.stop(msg)
    return [`bar ${E.bar('t').state}, stop ${r.block ? 'sent back' : 'passes'}`, E.bar('t').state === 'needs_input' && !r.block]
  },
  async cleared_bars_stay_gone_after_a_reload(E) {
    // /progress-clear saves at once: a reload of the mod right after it, before the clock's next tick, does not bring
    // the session's saved bars back
    await create(E)
    await create(E, 'u')
    E.tick(1000)
    await E.everyTick()
    const saved = (await E.$.store.get('plans:session-1'))?.length ?? 0
    await E.command('progress-clear')
    await E.reload()
    const back = E.plans().map(p => p.id).join() || 'none'
    return [`saved ${saved} bars; after /progress-clear and a reload: ${back}`, saved === 2 && back === 'none']
  },
  async autoclosed_bar_stays_gone_after_a_reload(E) {
    // a finished bar leaving on its own is saved gone in the same tick: the tick does not save over it the list it read
    // before the bar left, so a reload right after does not bring the bar back
    await E.command('progress-autoclose')
    await create(E)
    await E.call({ id: 't', state: 'done' })
    E.tick(1000)
    await E.everyTick()
    const saved = (await E.$.store.get('plans:session-1'))?.length ?? 0
    E.tick(30_000)
    await E.everyTick()
    const left = !E.bar('t')
    const after = (await E.$.store.get('plans:session-1'))?.length ?? 0
    await E.reload()
    const back = E.plans().map(p => p.id).join() || 'none'
    return [`saved ${saved}; left at 31 s ${left}, saved then ${after}; after a reload: ${back}`, saved === 1 && left && after === 0 && back === 'none']
  },
  async cut_session_end_keeps_the_clock_off_the_wiped_state(E) {
    // a session.end whose save is cut short still marks the session ended: the clock's tick before the next id shows
    // keeps off the wiped state, so it does not delete the bars the session saved last, and a later resume finds them
    await create(E)
    E.tick(1000)
    await E.everyTick()
    await E.call({ id: 't', next: true })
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
    E.$.__update({ ref: { key: 'plans' } }, () => [])
    E.tick(1000)
    await E.everyTick()
    E.switchSession('session-2')
    E.tick(1000)
    await E.everyTick()
    const saved = await E.$.store.get('plans:session-1')
    const kept = Array.isArray(saved) ? saved.map(p => p.id).join() : 'nothing'
    return [`cut ${cut}; after a tick on the wiped state and the next id, session-1 keeps: ${kept}`, cut && kept === 't']
  },
  async empty_update_plan_clears_the_bar_like_an_empty_todowrite(E) {
    // a list sent with no items is an empty list, on the desktop as in the terminal: the bar goes. Before, update_plan
    // left the old steps on screen
    await E.updatePlan({ intro: 'Fix', items: [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'pending' }] })
    const had = !!E.bar('session')
    await E.updatePlan({ items: [] })
    const desktop = E.bar('session')
    await E.taskTool('TodoWrite', { todos: [{ content: 'A', status: 'in_progress' }] })
    const hadTasks = !!E.bar('tasks')
    await E.taskTool('TodoWrite', { todos: [] })
    const terminal = E.bar('tasks')
    // nothing to clear: no bar appears
    await E.updatePlan({ items: [] })
    return [`bar before ${had}/${hadTasks}, after an empty list: session ${desktop ? 'stays' : 'gone'}, tasks ${terminal ? 'stays' : 'gone'}; ${E.plans().length} bars`, had && hadTasks && !desktop && !terminal && E.plans().length === 0]
  },
  async refused_or_agent_task_calls_take_no_bar(E) {
    // the list is mirrored only from a call that went through and is the main loop's: a deny or an error result mirrors
    // nothing, and a subagent's update_plan or task tool is its own list and never the main bar
    const items = [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'pending' }]
    await E.updatePlan({ intro: 'x', items }, { deny: 'no' })
    await E.updatePlan({ intro: 'x', items }, { isError: true, result: {} })
    await E.taskTool('TodoWrite', { todos: items }, {}, { deny: 'no' })
    await E.taskTool('TaskCreate', { subject: 'A', description: 'a' }, {}, { isError: true, result: {} })
    const refused = E.plans().length
    await E.spawn('ag1', 'Helper')
    await E.updatePlan({ agentId: 'ag1', intro: 'x', items })
    await E.taskTool('TodoWrite', { agentId: 'ag1', todos: items })
    await E.taskTool('TaskCreate', { agentId: 'ag1', subject: 'A', description: 'a' }, { task: { id: '1' } })
    const kinds = E.plans().map(p => p.id).join(',')
    // a main bar already there is left alone by a subagent's list
    await E.updatePlan({ intro: 'Mine', items: [{ content: 'Own', status: 'in_progress' }] })
    await E.updatePlan({ agentId: 'ag1', intro: 'Theirs', items })
    await E.updatePlan({ agentId: 'ag1', advance: true }, { deny: 'no' })
    return [`after refused calls ${refused} bars; a subagent's lists leave ${kinds}; main bar ${E.steps('session')} "${E.bar('session')?.title}"`, refused === 0 && kinds === 'agents:auto' && E.steps('session') === 'Own:active' && E.bar('session').title === 'Mine']
  },
  async question_after_a_stop_question_chimes_once(E) {
    // a turn ending on "?" sets the bar waiting (one chime); an AskUserQuestion or ExitPlanMode while it waits is about
    // that bar: no second chime, and the person's answer takes the bar back to work (the askedIds branches)
    for (const [name, ask] of [['AskUserQuestion', () => E.ask()], ['ExitPlanMode', () => E.exitPlan({ result: {} })]]) {
      await E.updatePlan({ intro: 'Fix', items: [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'pending' }], scope: 'new_task' })
      E.sounds.length = 0
      await E.stop('Which one do you want?')
      const waiting = E.bar('session').state
      const first = E.sounds.length
      await ask()
      const after = E.bar('session').state
      if (waiting !== 'needs_input' || first !== 1 || E.sounds.length !== 1 || after !== 'running') return [`${name}: waiting ${waiting}, chimes ${first} → ${E.sounds.length}, after ${after}`, false]
      await E.call({ id: 'session', state: 'done' }).catch(() => {})
      await E.updatePlan({ items: [] })
    }
    return ['both: one chime, bar back to running after the answer', true]
  },
  async dollar_goes_only_to_top_level_functions(E) {
    // the engine scans a module before it loads it and refuses one that hands a hook's $ to anything but a function
    // declared at the top of the file, or keeps $ in a variable: a dev mod's reload fails and the old code stays on,
    // an install draws nothing. isToolMissing, declared inside register, was handed $ that way. Each file of the
    // source is judged by itself
    void E
    const handed = new Set()
    const stray = []
    const kept = []
    for (const { name, src } of modFiles(ENTRY)) {
      const top = new Set([...src.matchAll(/^(?:export )?(?:async )?function (\w+)|^(?:export )?const (\w+)\s*=\s*(?:async\s*)?(?:function\b|\()/gm)].map(m => m[1] ?? m[2]))
      // a function imported from a file of the mod counts as declared at the top of that file
      for (const m of src.matchAll(/^import \{([^}]*)\} from '\.\.?\/[\w./-]+'/gm)) for (const n of m[1].split(',')) top.add(n.trim().replace(/^.* as /, ''))
      for (const m of src.matchAll(/(?<![\w.$])(\w+)\(\$[,)]/g)) {
        if (m[1] === 'read' || m[1] === 'update') continue
        handed.add(m[1])
        if (!top.has(m[1])) stray.push(`${m[1]} in ${name}`)
      }
      for (const m of src.matchAll(/^.*[^=!<>]=\s*\$\s*[;\n].*$/gm)) kept.push(`${name}: ${m[0].trim()}`)
    }
    return [`$ handed to ${handed.size} functions, ${stray.length ? `not declared at the top: ${[...new Set(stray)].join(', ')}` : 'all declared at the top'}; $ kept in a variable ${kept.length ? kept.join(' | ') : 'nowhere'}`, handed.size > 0 && stray.length === 0 && kept.length === 0]
  },
  async N_a_move_cut_off_drops_what_was_read(E0) {
    // the store is read and cached, the session goes on under a wiped state, and the move to the mod's new name throws
    // (this stub has no $.fs.list) after the file changed: what was read before it is not used
    const kept = new Map()
    const E = await boot(file, kept)
    await E.sessionEnd()
    kept.set('view', JSON.stringify({ terminal: { agents: false, speed: false, notes: true, notices: true } }))
    globalThis.ROOT = '/u/.claude/plugins/cache/mel-mods/any/1.0.0'
    try {
      await E.sessionStart()
    } finally {
      delete globalThis.ROOT
    }
    const held = E.$.__get({ ref: { key: 'view' }, initial: null })?.terminal
    return [`the profile after the start: agents ${held?.agents}`, held?.agents === false]
  },
  async waiting_for_the_person_is_not_learnt_as_work(E) {
    // 30 s of work, a question, eight hours later a turn nobody typed (a task notification) finishes the list in one call
    await E.turnStart()
    const items = done => [{ content: 'Read the parser', status: 'completed' }, { content: 'Fix the parser', status: done }]
    await E.updatePlan({ scope: 'new_task', intro: 'Fix', items: items('in_progress') })
    for (let i = 0; i < 30; i++) (E.tick(1000), await E.everyTick())
    await E.stop('Shall I go on?')
    await E.everyTick()
    E.tick(8 * 3600_000)
    await E.everyTick()
    await E.updatePlan({ items: items('completed') })
    await E.everyTick()
    const s = (await E.$.store.get('past'))?.jobs?.[0]?.s
    return [`learnt ${s} s`, s >= 28 && s <= 32]
  },
  async forgotten_times_stay_forgotten(E0) {
    // another open session still holds the old times: Forget pressed here, it finishes a job and must not write them back
    const kept = new Map([['past', JSON.stringify({ jobs: [{ t: 'Secret client audit', s: 600, u: 60, i: 1 }], agents: [] })]])
    const A = await boot(file, kept)
    const B = await boot(file, kept)
    await A.command('progress-settings')
    await A.press(await A.pane('settings', A.surface), 'forget-now', A.surface)
    await B.turnStart()
    const items = done => ['Read it', 'Do it'].map(content => ({ content, status: done }))
    await B.updatePlan({ scope: 'new_task', items: items('pending') })
    B.tick(60_000)
    await B.updatePlan({ items: items('completed') })
    await B.everyTick()
    const jobs = JSON.parse(kept.get('past') ?? '{}').jobs ?? []
    return [`kept: ${jobs.map(j => j.t).join(' | ')}`, jobs.length === 1 && !jobs.some(j => j.t.includes('Secret'))]
  },
  async a_dialog_shows_where_classic_hooks_are_skipped(E) {
    // a managed computer: no classic.PermissionRequest comes, only the session's state
    await create(E)
    await E.spawn('ag1', 'Run the suite')
    const held = await E.hold('ag1', { dialog: false })
    const strip = () => E.bar('t').agents.find(a => a.id === 'ag1')
    await E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    const up = `${strip().state}/${strip().tool}`
    await E.raw('session.state', { status: 'busy' })
    const down = strip().state
    // two agents with a call each: nothing says whose the dialog is
    await E.spawn('ag2', 'Check the docs')
    const other = await E.hold('ag2', { dialog: false })
    await E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    const both = E.bar('t').agents.map(a => a.state).join()
    await held.release()
    await other.release()
    return [`${up}, then ${down}; two agents: ${both}`, up === 'waiting/Needs approval' && down === 'running' && both === 'running,running']
  },
  async a_dialog_is_not_put_on_a_call_that_runs(E) {
    // two Bash calls of one agent: the first is past its check and runs, the second asks
    await create(E)
    await E.spawn('ag1', 'Run the suite')
    let end
    const first = E.raw('tool.call', { tool: 'Bash', agentId: 'ag1', tool_use_id: 'one' }, async () => {
      await E.raw('tool.run', { tool: 'Bash', tool_use_id: 'one' })
      await new Promise(r => (end = r))
      return { result: {} }
    })
    await new Promise(r => setTimeout(r, 5))
    const second = E.raw('tool.call', { tool: 'Bash', agentId: 'ag1', tool_use_id: 'two' }, async () => {
      await E.raw('classic.PermissionRequest', { agent_id: 'ag1', tool_name: 'Bash' })
      await E.raw('tool.run', { tool: 'Bash', tool_use_id: 'two' })
      return { result: {} }
    })
    await second
    const state = E.bar('t').agents[0].state
    end()
    await first
    return [`after the approval: ${state}`, state === 'running']
  },
  async a_branch_takes_the_bars_along(E) {
    await E.turnStart()
    await E.updatePlan({ scope: 'new_task', intro: 'Fix', items: [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'pending' }] })
    await E.spawn('bg', 'Background job')
    await E.agentTool('bg', 'Grep')
    await E.everyTick()
    await E.turnComplete()
    const swap = id => async () => (await E.sessionEnd('resume'), E.switchSession(id), { id })
    await E.raw('session.load', { messages: [{ role: 'user', text: 'hi', toolUses: [], handle: 'h1' }] }, swap('branched'))
    await E.everyTick()
    await E.agentTool('bg', 'Read')
    await E.updatePlan({ advance: true })
    const branch = `${E.steps('session')} ${E.bar('session')?.agents?.map(a => `${a.id}:${a.state}:${a.tool}`)}`
    const calls = E.$.__get({ ref: { key: 'details' }, initial: {} }).bg?.steps
    // a new session that begins with new words alone
    await E.raw('session.load', { messages: [{ role: 'user', text: 'Plan B', toolUses: [] }] }, swap('fresh'))
    await E.everyTick()
    const fresh = E.plans().length
    // a session resumed that has no bars gets none, and a clear neither
    await E.raw('session.load', { id: 'older' }, swap('older'))
    await E.everyTick()
    const older = E.plans().length
    await E.raw('session.load', { id: 'session-1' }, swap('session-1'))
    await E.everyTick()
    const back = E.steps('session')
    await E.raw('session.load', { messages: [] }, swap('cleared'))
    await E.everyTick()
    return [`branch ${branch}; older ${older}; back ${back}; cleared ${E.plans().length}; fresh ${fresh}; calls ${calls}`, fresh === 0 && calls === 2 && branch === 'A:done B:active bg:running:Read' && older === 0 && back === 'A:active B:pending' && E.plans().length === 0]
  },
  async a_reload_in_a_turn_keeps_the_clock(E) {
    // the mod is loaded again while Claude writes: no turn.start comes, the engine says the session's state again
    await E.turnStart()
    await E.updatePlan({ scope: 'new_task', intro: 'Fix', items: [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'pending' }] })
    await E.everyTick()
    await E.reload()
    await E.raw('session.state', { status: 'busy' })
    for (let i = 0; i < 60; i++) (E.tick(1000), await E.everyTick())
    const running = E.bar('session').pausedAt ?? null
    await E.raw('session.state', { status: 'idle' })
    await E.everyTick()
    const rest = E.bar('session').pausedAt ?? null
    // from the first turn heard on, the turns alone say
    await E.turnStart()
    await E.raw('session.state', { status: 'idle' })
    await E.everyTick()
    return [`paused ${running} at work, ${rest !== null} at rest, ${E.bar('session').pausedAt ?? null} in the next turn`, running === null && rest !== null && (E.bar('session').pausedAt ?? null) === null]
  },
  async a_branch_keeps_its_bars_when_the_clock_ticks_in_the_swap(E) {
    // the timer sees the new id before the swap is over, and its look at the store outlasts the swap
    await create(E)
    await E.everyTick()
    const { get } = E.$.store
    let ticking
    await E.raw('session.load', { messages: [{ role: 'user', text: 'hi', toolUses: [], handle: 'h1' }] }, async () => {
      await E.sessionEnd('resume')
      E.switchSession('branched')
      E.$.store.get = async k => (await new Promise(r => setTimeout(r, 5)), get(k))
      ticking = E.everyTick()
      await new Promise(r => setTimeout(r, 0))
      return { id: 'branched' }
    })
    await ticking
    E.$.store.get = get
    return [`bars ${E.plans().map(p => p.id)}`, E.bar('t') !== undefined]
  },
  async a_dialog_is_guessed_only_where_one_agent_can_ask(E) {
    await create(E)
    await E.spawn('ag1', 'Run the suite')
    const state = () => E.bar('t').agents[0].state
    const dialog = () => E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    const seen = []
    // an agent no bar shows has a call held as well: it may be the one
    const calls = []
    const call = (agentId, id, tool = 'Bash') => {
      let end
      const over = new Promise(r => (end = r))
      calls.push(E.raw('tool.call', { tool, agentId, tool_use_id: id }, async () => (await over, { result: {} })))
      return end
    }
    const one = call('ag1', 'c1')
    const other = call('stranger', 'c2')
    await new Promise(r => setTimeout(r, 5))
    await dialog()
    seen.push(state())
    // that one begins to run: the dialog may have been its own, just answered
    await E.raw('tool.run', { tool: 'Bash', tool_use_id: 'c2' })
    seen.push(state())
    await E.raw('session.state', { status: 'busy' })
    seen.push(state())
    // two calls of one agent: the first runs, the dialog is the second's
    const two = call('ag1', 'c3', 'Read')
    await new Promise(r => setTimeout(r, 5))
    await dialog()
    await E.raw('tool.run', { tool: 'Bash', tool_use_id: 'c1' })
    seen.push(state())
    for (const end of [one, two, other]) end()
    await Promise.all(calls)
    seen.push(state())
    return [seen.join(), seen.join() === 'running,running,running,waiting,running']
  },
  async a_state_at_rest_starts_no_clock(E) {
    // loaded again between turns: an open dialog, or agents at work alone, is no turn of the main loop
    await E.turnStart()
    await create(E, 'session')
    await E.turnComplete()
    await E.everyTick()
    await E.reload()
    await E.raw('session.state', { status: 'waiting', waitingFor: 'dialog open' })
    await E.everyTick()
    const rest = (E.bar('session').pausedAt ?? null) !== null
    E.$.session.info = async () => ({ state: { status: 'busy' } })
    await E.reload()
    await E.everyTick()
    return [`paused ${rest} at a dialog, ${(E.bar('session').pausedAt ?? null) !== null} when the session says busy at the start`, rest && (E.bar('session').pausedAt ?? null) === null]
  },
  async every_end_of_a_bar_leaves_the_wait_out(E) {
    // an answer finishes a bar whose steps are all done, and so does the end of a turn: the hour it stood is no work
    const took = p => Math.round((p.endedAt - p.startedAt - (p.pausedMs ?? 0)) / 1000)
    const seen = []
    for (const end of ['answer', 'turn']) {
      await E.turnStart()
      await create(E, 'session', [S('One', st('A', 'done'), st('B', 'active'))])
      const from = E.bar('session')
      for (let i = 0; i < 20; i++) (E.tick(1000), await E.everyTick())
      const done = [S('One', st('A', 'done'), st('B', 'done'))]
      E.$.__update({ ref: { key: 'plans' }, initial: [] }, l => l.map(p => ({ ...p, stages: done, state: end === 'answer' ? 'needs_input' : 'running', pausedAt: from.startedAt + 20_000 })))
      E.tick(3600_000)
      if (end === 'answer') await E.submit()
      else await E.turnComplete()
      seen.push(`${E.bar('session').state} ${took(E.bar('session'))} s`)
      await E.command('progress-clear')
    }
    return [seen.join(', '), seen.join() === 'done 20 s,done 20 s']
  },
  async only_an_answer_asks(E) {
    await create(E)
    await E.turnComplete(undefined, 'aborted', 'Shall I go on?')
    const cut = E.bar('t').state
    await E.turnComplete(undefined, 'answer', 'Shall I go on?')
    return [`cut off ${cut}, answered ${E.bar('t').state}`, cut === 'running' && E.bar('t').state === 'needs_input' && E.sounds.length === 1]
  },
  async a_list_takes_the_plans_place(E) {
    // nothing tells how far an approved plan is; the list Claude makes of it does
    await E.turnStart()
    await E.exitPlan({ result: { plan: '# Login\n\n1. Read the form\n2. Change it\n3. Test it' } })
    const before = E.plans().map(p => p.id).join()
    await E.spawn('ag1', 'Look around')
    await E.taskTool('TaskCreate', { subject: 'Read the form' }, { task: { id: '1' } })
    await E.agentTool('ag1', 'Grep')
    await E.everyTick()
    const after = E.plans()
    return [`${before} -> ${after.map(p => p.id)}; agents ${after[0].agents?.map(a => `${a.id}:${a.tool}`)}`, before === 'plan' && after.map(p => p.id).join() === 'tasks' && after[0].agents?.[0]?.tool === 'Grep']
  },
  async a_step_keeps_what_claude_said_of_it(E) {
    await E.turnStart()
    const make = (id, minutes, description) => E.taskTool('TaskCreate', { subject: `Step ${id}`, description, metadata: { minutes } }, { task: { id } })
    await make('1', 0.2, 'Set API_KEY=sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789 in the file')
    await make('2', 'soon')
    await make('3', 100000)
    await make('4', -1)
    await E.taskTool('TaskUpdate', { taskId: '4', metadata: { minutes: 2 } })
    const steps = E.bar('tasks').stages.flatMap(s => s.steps)
    return [`${steps.map(s => s.said)}; ${steps[0].about}`, steps.map(s => String(s.said)).join() === '12,undefined,14400,120' && !steps[0].about.includes('abcdefghij')]
  },
  async steps_teach_their_own_times(E) {
    await E.turnStart()
    for (const id of ['1', '2', '3', '4']) await E.taskTool('TaskCreate', { subject: `Step number ${id}`, metadata: { minutes: 1 } }, { task: { id } })
    const run = async (ids, n) => {
      for (const id of ids) await E.taskTool('TaskUpdate', { taskId: id, status: 'in_progress' })
      for (let i = 0; i < n; i++) (E.tick(1000), await E.everyTick())
      for (const id of ids) await E.taskTool('TaskUpdate', { taskId: id, status: 'completed' })
    }
    await run(['1'], 15)
    // the last two are checked off together: neither says how long it took
    await run(['2'], 30)
    await run(['3', '4'], 20)
    await E.turnComplete()
    await E.everyTick()
    const past = await E.$.store.get('past')
    const job = past?.jobs?.[0]
    return [`${past?.steps?.map(s => `${s.t} ${s.s}/${s.c}`)}; job ${job?.s}, guesses ${job?.o}/${job?.n}`, past?.steps?.map(s => `${s.s}/${s.c}`).join() === '15/60,30/60' && job.o > 0 && job.n > 0]
  },
  async a_permission_dialog_is_no_time_of_a_step(E) {
    await E.turnStart()
    for (const id of ['1', '2']) await E.taskTool('TaskCreate', { subject: `Step number ${id}`, metadata: { minutes: 1 } }, { task: { id } })
    const run = async n => {
      for (let i = 0; i < n; i++) (E.tick(1000), await E.everyTick())
    }
    await run(15)
    let end
    const call = E.raw('tool.call', { tool: 'Bash', tool_use_id: 'c1' }, async () => (await new Promise(r => (end = r)), { result: {} }))
    await new Promise(r => setTimeout(r, 2))
    await E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    await run(600)
    await E.raw('session.state', { status: 'busy' })
    await E.raw('tool.run', { tool: 'Bash', tool_use_id: 'c1' })
    end()
    await call
    await E.taskTool('TaskUpdate', { taskId: '1', status: 'completed' })
    await run(20)
    await E.taskTool('TaskUpdate', { taskId: '2', status: 'completed' })
    await E.turnComplete()
    await E.everyTick()
    const past = await E.$.store.get('past')
    return [`steps ${past?.steps?.map(s => s.s)}, job ${past?.jobs?.[0]?.s}`, past?.steps?.map(s => s.s).join() === '15,20' && past.jobs[0].s === 35]
  },
  async agents_brought_from_a_plan_fold_away(E) {
    await E.turnStart()
    await E.exitPlan({ result: { plan: '# Login\n\n1. Read the form\n2. Change it' } })
    await E.spawn('ag1', 'Look around')
    await E.turnComplete('ag1')
    await E.everyTick()
    await E.taskTool('TaskCreate', { subject: 'Read the form' }, { task: { id: '1' } })
    await E.everyTick()
    const p = E.bar('tasks')
    return [`agents ${p.agents?.map(a => a.state)}, done at ${p.agentsDoneAt}`, p.agents?.[0]?.state === 'done' && Boolean(p.agentsDoneAt)]
  },
  async no_wait_for_the_person_is_learnt(E) {
    // each kind of wait; a panel the person opened holds nothing up
    const seen = []
    for (const waitingFor of ['input needed', 'sandbox request', 'goal proposal', 'dialog open']) {
      await E.turnStart()
      await create(E, 'session')
      const from = E.bar('session').startedAt
      const run = async n => {
        for (let i = 0; i < n; i++) (E.tick(1000), await E.everyTick())
      }
      await run(10)
      await E.raw('session.state', { status: 'waiting', waitingFor })
      await run(100)
      await E.raw('session.state', { status: 'busy' })
      await run(10)
      seen.push(Math.round(((await E.$.clock.now()) - from - (E.bar('session').pausedMs ?? 0)) / 10_000) * 10)
      await E.command('progress-clear')
    }
    return [seen.join(), seen.join() === '20,20,20,120']
  },
  async an_agents_dialog_is_no_work(E) {
    // the main loop waits for its agent, the agent for the person
    await E.turnStart()
    await create(E, 'session')
    const from = E.bar('session').startedAt
    const ends = []
    const hold = e => E.raw('tool.call', e, async () => (await new Promise(r => ends.push(r)), { result: {} }))
    const main = hold({ tool: 'Agent', tool_use_id: 'm1' })
    await new Promise(r => setTimeout(r, 2))
    await E.raw('tool.run', { tool: 'Agent', tool_use_id: 'm1' })
    await E.spawn('ag1', 'Run the suite')
    const run = async n => {
      for (let i = 0; i < n; i++) (E.tick(1000), await E.everyTick())
    }
    const call = hold({ tool: 'Bash', agentId: 'ag1', tool_use_id: 'c1' })
    await new Promise(r => setTimeout(r, 2))
    await run(10)
    await E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    await run(600)
    await E.raw('session.state', { status: 'busy' })
    await E.raw('tool.run', { tool: 'Bash', tool_use_id: 'c1' })
    await run(20)
    for (const end of ends) end()
    await Promise.all([main, call])
    await E.turnComplete('ag1')
    await run(2)
    const p = E.bar('session')
    const worked = Math.round(((await E.$.clock.now()) - from - (p.pausedMs ?? 0)) / 1000)
    const agents = (await E.$.store.get('past'))?.agents ?? []
    return [`worked ${worked} s, agents learnt ${agents.map(a => a.s)}`, worked >= 30 && worked <= 34 && agents.length === 0]
  },
  async a_refused_call_holds_no_clock(E) {
    await E.turnStart()
    await create(E, 'session')
    await E.raw('tool.call', { tool: 'Bash', tool_use_id: 'm1' }, () => ({ deny: 'no' }))
    await E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    for (let i = 0; i < 5; i++) (E.tick(1000), await E.everyTick())
    return [`paused ${E.bar('session').pausedAt}`, (E.bar('session').pausedAt ?? null) === null]
  },
  async the_clock_goes_on_after_a_reload_with_an_agent(E) {
    await E.turnStart()
    await create(E, 'session')
    await E.spawn('ag1', 'Run the suite')
    await E.reload()
    await E.raw('session.state', { status: 'busy' })
    await E.everyTick()
    await E.turnComplete('ag1')
    for (let i = 0; i < 3; i++) (E.tick(1000), await E.everyTick())
    return [`paused ${E.bar('session').pausedAt}`, (E.bar('session').pausedAt ?? null) === null]
  },
  async request_words_of_an_older_version_go_at_the_start(E0) {
    const kept = new Map([['past', JSON.stringify({ jobs: [{ t: 'A job', s: 60 }], agents: [], turns: [{ t: 'my private request', s: 9 }] })]])
    await boot(file, kept)
    return [kept.get('past'), !kept.get('past').includes('private') && kept.get('past').includes('A job')]
  },
}
