// the harness cases about the terminal, and those of shared/regress-cases.mjs
import './home.mjs'
import { boot, S, st } from '../engine.mjs'
import { file, three, create, glyphs, backOf, lum, LUM_MID, trackTint, backsOf, latestTrack, OMARCHY_LIGHT, OMARCHY_DARK, withMachine, unpadded, stateOf, wordsIn, release, contrast, over } from '../shared/harness.mjs'
import shared from '../shared/regress-cases.mjs'

const ENV_TOOLS = 'CLAUDE_CODE_ENABLE_TODO_TOOLS'
// the short line as the person reads it, '' while there is none
const shortLine = async (E, cols = 120) => {
  const row = (await E.terminal(cols)).find(n => n.props?.key === 'line')
  return row ? row.children.filter(Boolean).map(n => [n.children].flat(9).join('')).join(' ').replace(/ +/g, ' ').trim() : ''
}
const seconds = async (E, n) => {
  for (let i = 0; i < n; i++) (E.tick(1000), await E.everyTick())
}

const C = {
  async the_steps_tool_comes_and_goes_with_its_switch(E) {
    const has = async () => (await E.$.tool.list()).some(t => t.name.endsWith('__steps'))
    const seen = [await has()]
    const flip = async () => (await E.pane('settings', 'terminal'), E.press(await E.pane('settings', 'terminal'), 'flag-listSteps', 'terminal'))
    await E.command('better-clawd-settings')
    await flip()
    seen.push(await has())
    await flip()
    seen.push(await has())
    return [seen.join(), seen.join() === 'true,false,true']
  },
  async what_an_earlier_version_set_is_taken_back(E) {
    const seen = []
    for (const [value, mark] of [['1', '1'], ['0', '1'], ['1', undefined]]) {
      const own = await boot(file, new Map())
      own.env.clear()
      own.env.set(ENV_TOOLS, value)
      if (mark) own.env.set('MELS_BETTER_CLAWD_TODO_TOOLS', mark)
      await own.reload()
      seen.push(`${own.env.get(ENV_TOOLS)}/${own.env.get('MELS_BETTER_CLAWD_TODO_TOOLS')}`)
    }
    return [seen.join(), seen.join() === 'undefined/undefined,0/undefined,1/undefined']
  },
  async the_steps_tool_fills_the_bar(E) {
    await E.submit('composer', { text: 'Fix the login' })
    await E.turnStart({ text: 'Fix the login' })
    await seconds(E, 10)
    const said = await E.stepsTool({ steps: [{ title: 'Read the form', minutes: 0.5 }, { title: 'Edit it', minutes: 1 }, { title: 'Run the tests', minutes: 2 }] })
    const stateList = () => E.bar('tasks').stages[0].steps.map(s => s.status).join()
    const seen = [stateList()]
    const { lead } = E.bar('tasks')
    // a subagent's call is not about this bar
    await E.stepsTool({ at: 3 }, { agentId: 'a1' })
    seen.push(stateList())
    await E.stepsTool({ at: 3 })
    seen.push(stateList())
    await E.turnComplete()
    seen.push(stateList(), E.bar('tasks').state)
    return [`${seen.join(' | ')}; lead ${lead}, said ${JSON.stringify(said)}`, seen.join(' | ') === 'active,pending,pending | active,pending,pending | done,done,active | done,done,done | done' && lead === 10_000 && said.result === 'ok']
  },
  async a_question_from_the_last_step_waits_for_the_person(E) {
    await E.turnStart({ text: 'Ship it' })
    await E.stepsTool({ steps: [{ title: 'Build', minutes: 1 }, { title: 'Test', minutes: 1 }, { title: 'Deploy', minutes: 1 }] })
    await E.stepsTool({ at: 3 })
    await E.raw('turn.complete', { reason: 'answer', turnId: 't1', answer: 'All tests pass. Shall I deploy to production?' })
    const asked = E.bar('tasks').state
    await E.submit('composer', { text: 'Yes' })
    await E.turnStart({ text: 'Yes' })
    await E.raw('turn.complete', { reason: 'answer', turnId: 't2', answer: 'Deployed.' })
    return [`${asked}, then ${E.bar('tasks').state}`, asked === 'needs_input' && E.bar('tasks').state === 'done']
  },
  async a_turn_that_ends_early_leaves_the_list_open(E) {
    await E.turnStart({ text: 'Fix the login' })
    await E.stepsTool({ steps: [{ title: 'Read', minutes: 1 }, { title: 'Edit', minutes: 1 }, { title: 'Test', minutes: 1 }] })
    await E.stepsTool({ at: 2 })
    await E.turnComplete()
    return [E.bar('tasks').state, E.bar('tasks').state === 'running']
  },
  async no_task_tools_where_this_mod_does_not_run(E) {
    // claude -p and the desktop app: neither the variable nor the note
    const seen = []
    globalThis.TOOLS = ['TaskCreate']
    for (const surface of [null, 'desktop']) {
      E.env.clear()
      await E.sessionStart(surface)
      seen.push(`${E.env.size}/${(await E.submit('composer', { text: 'Fix it' })).length}`)
    }
    delete globalThis.TOOLS
    return [seen.join(), seen.join() === '0/0,0/0']
  },
  async the_notes_go_with_the_persons_prompts(E) {
    const kind = lines => lines.map(t => (t.startsWith('# Step list') ? 'steps' : t.startsWith('Step list') ? 'short' : t.startsWith('# Reply length') ? 'reply' : t.startsWith('# Diagrams') ? 'visuals' : '?')).join('+') || '-'
    const say = async (more = {}, from = 'composer') => kind(await E.submit(from, { text: 'Fix the login', ...more }))
    const seen = []
    for (let i = 0; i < 11; i++) seen.push(await say())
    const skipped = [await say({ command: 'review' }), await say({ isMeta: true }), await say({ turnId: 't1' }), await say({ text: ' ' }), await say({}, 'task-notification')]
    E.switchSession('next')
    const cleared = await say()
    const ok = seen.join() === ['steps+reply+visuals', ...Array(9).fill('short'), 'steps+reply+visuals'].join() && skipped.every(x => x === '-') && cleared === 'steps+reply+visuals'
    return [`${seen.join()}; skipped ${skipped.join()}; new session ${cleared}`, ok]
  },
  async no_list_note_while_the_bars_are_hidden(E) {
    await create(E)
    await E.command('better-clawd')
    const say = async () => (await E.submit('composer', { text: 'Fix it' })).map(t => t.split('\n')[0]).join('+')
    const hidden = await say()
    await E.command('better-clawd')
    const shown = await say()
    return [`hidden ${hidden}, shown ${shown}`, hidden === '# Reply length+# Diagrams' && shown === '# Step list (required)']
  },
  async a_job_without_a_list_has_a_line(E) {
    globalThis.SCOUT = () => JSON.stringify({ title: 'Renaming the login field' })
    await E.submit('composer', { text: 'Rename the login field' })
    await E.turnStart({ text: 'Rename the login field' })
    await seconds(E, 3)
    const seen = [await shortLine(E)]
    await E.work('Edit')
    seen.push(await shortLine(E))
    await E.work('Bash')
    await seconds(E, 12)
    await new Promise(r => setTimeout(r, 5))
    await seconds(E, 1)
    seen.push(await shortLine(E))
    const narrow = await shortLine(E, 34)
    const sounds = E.sounds.length
    await E.turnComplete()
    seen.push(await shortLine(E))
    delete globalThis.SCOUT
    const ok = seen[0] === '' && seen[1] === '● Editing 1 call · 3s' && seen[2] === '● Renaming the login field Running a command · 2 calls · 16s' && seen[3] === '' && E.sounds.length === sounds && narrow.includes('16s') && !narrow.includes('command')
    return [`${seen.map(s => JSON.stringify(s)).join(' -> ')}; narrow ${JSON.stringify(narrow)}`, ok]
  },
  async the_short_line_asks_for_a_title_sparingly(E) {
    let asks = 0
    globalThis.SCOUT = req => (JSON.stringify(req).includes('one small job') ? (asks++, '{}') : '{}')
    await E.submit('composer', { text: 'Rename the login field' })
    await E.turnStart({ text: 'Rename the login field' })
    await E.work('Edit')
    const seen = []
    for (const n of [8, 5, 40, 30, 200]) {
      await seconds(E, n)
      await new Promise(r => setTimeout(r, 2))
      seen.push(asks)
    }
    delete globalThis.SCOUT
    return [seen.join(), seen.join() === '0,1,1,2,2']
  },
  async a_list_made_midway_takes_the_line_over(E) {
    await E.submit('composer', { text: 'Fix the login' })
    await E.turnStart({ text: 'Fix the login' })
    await E.work('Read')
    await seconds(E, 20)
    const before = await shortLine(E)
    await E.taskTool('TaskCreate', { subject: 'Edit the form', metadata: { minutes: 1 } }, { task: { id: '1' } })
    await E.everyTick()
    const p = E.bar('tasks')
    const now = await E.$.clock.now()
    return [`before ${before}; after "${await shortLine(E)}", bar at ${(now - p.startedAt) / 1000} s, lead ${p.lead}`, before !== '' && (await shortLine(E)) === '' && now - p.startedAt === 20_000 && p.lead === 20_000]
  },
  async the_line_stands_back_for_agents(E) {
    await E.submit('composer', { text: 'Look into it' })
    await E.turnStart({ text: 'Look into it' })
    await E.work('Read')
    const before = await shortLine(E)
    await E.spawn('a1', 'Search the code')
    await seconds(E, 2)
    return [`before ${before}, with agents "${await shortLine(E)}"`, before !== '' && E.plans().length === 1 && (await shortLine(E)) === '']
  },
  async the_line_is_back_once_the_agents_are_over(E) {
    await E.submit('composer', { text: 'Look into it' })
    await E.turnStart({ text: 'Look into it' })
    await E.spawn('a1', 'Search the code')
    await E.work('Read')
    await seconds(E, 2)
    const during = await shortLine(E)
    await E.turnComplete('a1')
    await seconds(E, 60)
    const after = await shortLine(E)
    await E.turnComplete()
    const turns = (await E.$.store.get('past'))?.small?.length ?? 0
    return [`during "${during}", after ${after}, learnt ${turns}`, during === '' && after.includes('1 call') && turns === 0]
  },
  async a_wait_is_left_out_of_the_line_and_the_list(E) {
    await E.submit('composer', { text: 'Fix the login' })
    await E.turnStart({ text: 'Fix the login' })
    await E.work('Read')
    await seconds(E, 10)
    await E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    await seconds(E, 300)
    const held = await shortLine(E)
    await E.raw('session.state', { status: 'busy' })
    await seconds(E, 5)
    const after = await shortLine(E)
    await E.taskTool('TaskCreate', { subject: 'Edit the form' }, { task: { id: '1' } })
    const { lead } = E.bar('tasks')
    // a list that comes before the state says the wait is over
    await E.command('better-clawd-clear')
    await E.turnStart({ text: 'Fix the login' })
    await seconds(E, 10)
    await E.raw('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
    await seconds(E, 300)
    const wasLead = E.bar('tasks')?.lead
    await E.taskTool('TaskCreate', { subject: 'Edit it' }, { task: { id: '1' } })
    const early = E.bar('tasks').lead
    return [`held ${held}; after ${after}; lead ${lead}, early ${early}, ${wasLead}`, early === 10_000 && held.endsWith('10s') && after.endsWith('15s') && lead === 15_000]
  },
  async a_panel_the_person_opens_holds_nothing_up(E) {
    await E.submit('composer', { text: 'Fix the login' })
    await E.turnStart({ text: 'Fix the login' })
    await E.work('Read')
    await seconds(E, 10)
    const seen = []
    for (const waitingFor of ['dialog open', 'worker request']) {
      await E.raw('session.state', { status: 'waiting', waitingFor })
      await seconds(E, 10)
      seen.push(await shortLine(E))
      await E.raw('session.state', { status: 'busy' })
    }
    return [seen.join('; '), seen[0].endsWith('20s') && seen[1].endsWith('30s')]
  },
  async small_jobs_teach_the_line_its_range(E) {
    const job = async (n, more) => {
      await E.submit('composer', { text: 'Rename the login field' })
      await E.turnStart({ text: 'Rename the login field' })
      await E.work('Edit')
      await seconds(E, n)
      const said = await shortLine(E)
      await more?.()
      await E.turnComplete()
      return said
    }
    const first = await job(20)
    // a turn that waited for the person teaches nothing
    await job(500, () => E.ask())
    for (const n of [25, 30, 40, 45]) await job(n)
    const kept = (await E.$.store.get('past')).small.map(t => t.s)
    // the range goes by like titles, or by a dozen jobs of the model; none has a title here
    for (let i = 0; i < 7; i++) await job(30)
    const isClean = !JSON.stringify(await E.$.store.get('past')).includes('Rename')
    const later = await job(5)
    return [`first ${first}; learnt ${kept.join()}; later ${later}`, !first.includes('~') && kept.join() === '20,25,30,40,45' && isClean && /~\d+(-\d+)?s/.test(later)]
  },
  async reduce_motion_stills_the_bars(E) {
    // Claude Code's own setting: read at the start, followed as it changes; the bars keep their look
    const list = E.$.config.list
    E.$.config.list = async () => [...(await list()), { key: 'reduceMotion', kind: 'boolean', value: true }]
    await E.reload()
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.everyTick()
    const still = E.frameMs().join()
    await E.raw('config.set', { key: 'reduceMotion', value: false }, () => ({ value: false }))
    await E.terminal(120)
    await E.everyTick()
    return [`frame timers: reduced "${still}", then "${E.frameMs().join()}"`, still === '' && E.frameMs().includes(33)]
  },
  async terminal_bar_is_a_raster_that_fits(E) {
    await create(E)
    const out = []
    for (const cols of [120, 60]) {
      const nodes = await E.terminal(cols)
      const r = nodes.find(n => n.type === 'Raster' && n.props.key === 'track-t')
      const row = glyphs(r.props.cells)
      out.push({ cols, w: r.props.columns, row })
    }
    const fits = out.every(o => o.w + 'Task'.length + 13 <= o.cols)
    return [out.map(o => `${o.cols}: ${o.row.trim()}`).join(' | '), fits && out.every(o => o.row.includes(' 1 of 3 '))]
  },
  async terminal_animates_by_blits(E) {
    await E.turnStart()
    await create(E)
    await E.call({ id: 't', next: true })
    await E.terminal(120)
    const frames = []
    for (let i = 0; i < 10; i++) {
      E.tick(100)
      await E.everyTick()
      frames.push(E.blits.filter(b => b.key === 'track-t').at(-1)?.cells)
    }
    const distinct = new Set(frames.filter(Boolean)).size
    return [`${E.blits.length} blits, ${distinct} distinct frames`, distinct > 1]
  },
  async frame_clock_only_with_a_moving_terminal_bar(E) {
    await E.turnStart()
    await create(E)
    await E.svgs()
    await E.everyTick()
    const desktop = E.frameTimers()
    await E.terminal(120)
    await E.everyTick()
    const terminal = E.frameTimers()
    return [`desktop ${desktop}, terminal ${terminal}`, desktop === 0 && terminal === 1]
  },
  async terminal_bar_stands_still_after_the_turn(E) {
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.everyTick()
    const during = E.frameTimers()
    await E.turnComplete(undefined)
    E.tick(1000)
    await E.everyTick()
    const before = E.blits.length
    E.tick(100)
    await E.everyTick()
    const after = E.frameTimers()
    return [`timer during turn ${during}, after ${after}, blits after ${E.blits.length - before}`, during === 1 && after === 0 && E.blits.length === before]
  },
  async waiting_bar_stands_still(E) {
    await E.turnStart()
    await create(E)
    await E.call({ id: 't', state: 'needs_input', note: 'Pick one' })
    await E.terminal(120)
    E.tick(1000)
    await E.everyTick()
    const F = await boot(file)
    await F.turnStart()
    await create(F)
    await F.terminal(120)
    await F.everyTick()
    return [`frame timers ${E.frameTimers()}, running twin ${F.frameTimers()}`, E.frameTimers() === 0 && F.frameTimers() === 1]
  },
  async closed_bar_forgets_its_glide(E) {
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.call({ id: 't', next: true })
    await E.terminal(120)
    E.tick(1000)
    await E.terminal(120)
    await E.command('better-clawd-clear')
    await create(E)
    const row = (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t')
    // a fresh bar at step 1 has no fill, so its pill sits at the left edge instead of sliding back from the old head
    const first = glyphs(row.props.cells).indexOf('1 of 3')
    return [`pill text at column ${first}`, first >= 0 && first <= 2]
  },
  async strip_tool_sits_right_and_name_keeps_its_model(E) {
    await create(E)
    await E.spawn('ag1', 'Review Python backend architecture')
    await E.step('ag1', 'high')
    await E.agentTool('ag1', 'Read')
    const r = (await E.terminal(160)).find(n => n.type === 'Raster' && n.props.key === 'strips-t')
    const row = glyphs(r.props.cells).replace(/[⠀-⣿]/g, ' ')
    const term = /architecture \(haiku 4\.5 · high\)[ ━~<\dm%]+Read · \d+ steps? · \d+s/.test(row)
    return [`terminal ${term}`, term]
  },
  async terminal_bar_follows_the_system_appearance_after_the_turn(E) {
    // Terminal.app with the default "dark" theme: its stock profiles follow macOS, so the bar does too
    return withMachine({ TERM_PROGRAM: 'Apple_Terminal' }, async () => {
      await E.turnStart()
      await create(E)
      await E.terminal(120)
      await E.everyTick()
      await E.turnComplete(undefined)
      E.tick(1000)
      await E.everyTick()
      const light = await trackTint(E)
      const before = E.blits.length
      globalThis.DARK = true
      E.tick(5000)
      await E.everyTick()
      const fresh = E.blits.slice(before).filter(b => b.key === 'track-t')
      const dark = fresh.length ? backOf(fresh.at(-1).cells) : light
      return [`${fresh.length} repaint, track ${light.toString(16)} → ${dark.toString(16)}`, fresh.length > 0 && lum(light) > LUM_MID && lum(dark) < LUM_MID]
    })
  },
  async dark_terminal_keeps_the_dark_theme(E) {
    // a dark iTerm on a light Mac: the default "dark" theme stands, and the appearance is not read again
    return withMachine({ TERM_PROGRAM: 'iTerm.app' }, async () => {
      await create(E)
      await E.terminal(120)
      for (let i = 0; i < 12; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      const tint = await trackTint(E)
      const reads = E.procs.filter(c => c.startsWith('defaults')).length
      return [`track ${tint.toString(16)}, appearance read ${reads}x`, lum(tint) < LUM_MID && reads === 1]
    })
  },
  async picked_light_theme_wins_over_a_dark_mac(E) {
    return withMachine({ DARK: true, TERM_PROGRAM: 'Apple_Terminal' }, async () => {
      await E.setTheme('light')
      await create(E)
      await E.terminal(120)
      for (let i = 0; i < 6; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      const tint = await trackTint(E)
      const appearance = E.procs.filter(c => !c.includes('colors.toml')).length
      return [`track ${tint.toString(16)}, appearance commands run ${appearance}`, lum(tint) > LUM_MID && appearance === 0]
    })
  },
  async auto_theme_follows_the_mac_in_any_terminal(E) {
    return withMachine({ TERM_PROGRAM: 'iTerm.app' }, async () => {
      await E.setTheme('auto')
      await create(E)
      await E.terminal(120)
      E.tick(1000)
      await E.everyTick()
      const light = await trackTint(E)
      globalThis.DARK = true
      E.tick(5000)
      await E.everyTick()
      const dark = await trackTint(E)
      return [`track ${light.toString(16)} → ${dark.toString(16)}`, lum(light) > LUM_MID && lum(dark) < LUM_MID]
    })
  },
  async no_mac_no_more_reads(E) {
    // Windows or Linux: the command is missing once, then the theme setting decides and nothing runs again
    return withMachine({ MAC: false }, async () => {
      await E.setTheme('auto')
      await create(E)
      await E.terminal(120)
      for (let i = 0; i < 20; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      const tint = await trackTint(E)
      const appearance = E.procs.filter(c => !c.includes('colors.toml')).length
      const omarchy = E.procs.length - appearance
      return [`appearance commands run ${appearance}, Omarchy looked for ${omarchy}x, track ${tint.toString(16)}`, appearance === 2 && omarchy === 1 && lum(tint) < LUM_MID]
    })
  },
  async omarchy_accent_paints_a_running_bar(E) {
    // Linux with Omarchy and the "auto" theme: the pill takes the accent, the track the theme's light background
    return withMachine({ MAC: false, OMARCHY: OMARCHY_LIGHT }, async () => {
      await E.setTheme('auto')
      await create(E)
      await E.terminal(120)
      E.tick(1000)
      await E.everyTick()
      const backs = backsOf(await latestTrack(E))
      const hasAccent = backs.includes(0x3264eb)
      const track = backs.at(-1)
      return [`accent ${hasAccent}, track ${track.toString(16)}`, hasAccent && !backs.includes(0x7858ca) && lum(track) > LUM_MID]
    })
  },
  async omarchy_read_cut_short_is_tried_again(E) {
    // the first terminal draw reads the theme, and the engine abandons that draw: its read says nothing about the
    // machine, so the timer reads the file again and the bar takes the accent and the light track
    return withMachine({ MAC: false, OMARCHY: OMARCHY_LIGHT }, async () => {
      await E.setTheme('custom:omarchy')
      await create(E)
      globalThis.ABORTED = true
      try {
        await E.terminal(120)
      } finally {
        delete globalThis.ABORTED
      }
      await E.terminal(120)
      E.tick(5000)
      await E.everyTick()
      const backs = backsOf(await latestTrack(E))
      const hasAccent = backs.includes(0x3264eb)
      const track = backs.at(-1)
      return [`accent ${hasAccent}, track ${track.toString(16)}`, hasAccent && lum(track) > LUM_MID]
    })
  },
  async omarchy_theme_switch_follows(E) {
    // switching the Omarchy theme repaints the bar within one read: new accent, dark track
    return withMachine({ MAC: false, OMARCHY: OMARCHY_LIGHT }, async () => {
      await E.setTheme('auto')
      await create(E)
      await E.terminal(120)
      E.tick(1000)
      await E.everyTick()
      const before = E.blits.length
      globalThis.OMARCHY = OMARCHY_DARK
      E.tick(5000)
      await E.everyTick()
      const fresh = E.blits.slice(before).filter(b => b.key === 'track-t').at(-1)
      const backs = fresh ? backsOf(fresh.cells) : []
      const track = backs.at(-1) ?? 0xffffff
      const done = await (async () => {
        await E.call({ id: 't', state: 'done' })
        const drawn = (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t')
        return backsOf(drawn.props.cells).includes(0x18883a)
      })()
      return [`repaint ${!!fresh}, accent ${backs.includes(0xe75a50)}, track ${track.toString(16)}, done green ${done}`, !!fresh && backs.includes(0xe75a50) && lum(track) < LUM_MID && done]
    })
  },
  async omarchy_text_reads_on_every_theme() {
    // the theme's colours stay as given (the pill is the accent, the track sits on the background), and every text
    // cell picks a colour that reads at AA (4.5:1) as the engine paints it: a dark and a yellow theme, and a light one
    const themes = {
      tokyo: 'accent = "#7aa2f7"\nbackground = "#1a1b26"\nforeground = "#a9b1d6"\nmode = "dark"\n',
      latte: 'accent = "#1e66f5"\nbackground = "#eff1f5"\nforeground = "#4c4f69"\nmode = "light"\n',
      gruvbox: 'accent = "#d79921"\nbackground = "#282828"\nforeground = "#ebdbb2"\nmode = "dark"\n',
    }
    const q = c => c.map(v => Math.round(v / 17) * 17)
    const parts = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255]
    const out = []
    let ok = true
    for (const [name, toml] of Object.entries(themes)) {
      await withMachine({ MAC: false, OMARCHY: toml }, async () => {
        const F = await boot(file)
        await create(F)
        for (const [id, title] of [['g1', 'Run the tests'], ['g2', 'Ask first'], ['g3', 'Break'], ['g4', 'Old one'], ['g5', 'Old two'], ['g6', 'Old three'], ['g7', 'Last one']]) await F.spawn(id, title)
        await F.step('g1', 'high')
        await F.agentTool('g1', 'Bash')
        await F.hold('g2')
        await F.turnComplete('g3', 'error')
        for (const id of ['g4', 'g5', 'g6', 'g7']) await F.turnComplete(id)
        await F.terminal(120)
        F.tick(1000)
        await F.everyTick()
        const nodes = await F.terminal(120)
        let min = Infinity
        let hasAccent = false
        const accent = parseInt(/accent = "#(\w+)"/.exec(toml)[1], 16)
        for (const key of ['strips-t', 'track-t']) {
          const r = nodes.find(n => n.type === 'Raster' && n.props.key === key)
          const w = new Uint32Array(Uint8Array.from(Buffer.from(r?.props.cells ?? '', 'base64')).buffer)
          if (w.length === 0) min = 0
          for (let i = 0; i < w.length; i += 3) {
            if (w[i + 2] === accent) hasAccent = true
            const ch = String.fromCodePoint(w[i])
            if (ch === ' ' || ch === '●' || ch === '│' || ch === '━' || (w[i] >= 0x2800 && w[i] <= 0x28ff) || w[i + 1] & 0x01000000) continue
            min = Math.min(min, contrast(q(parts(w[i + 1])), q(parts(w[i + 2]))))
          }
        }
        out.push(`${name} ${min.toFixed(2)}${hasAccent ? '' : ' (no accent)'}`)
        if (!(min >= 4.5 && hasAccent)) ok = false
      })
    }
    return [`worst text: ${out.join(', ')}`, ok]
  },
  async standard_theme_keeps_its_text_colors(E) {
    // without Omarchy nothing changes: white on the violet pill, the dark scheme's tool word and dim text on strips
    return withMachine({ MAC: false }, async () => {
      await create(E)
      await E.spawn('g1', 'Run the tests')
      await E.agentTool('g1', 'Bash')
      const nodes = await E.terminal(120)
      const fgs = key => {
        const r = nodes.find(n => n.type === 'Raster' && n.props.key === key)
        const w = new Uint32Array(Uint8Array.from(Buffer.from(r.props.cells, 'base64')).buffer)
        const set = new Set()
        for (let i = 0; i < w.length; i += 3) if (String.fromCodePoint(w[i]).trim() && !(w[i] >= 0x2800 && w[i] <= 0x28ff)) set.add(w[i + 1])
        return set
      }
      const track = fgs('track-t')
      const strips = fgs('strips-t')
      const ok = track.has(0xffffff) && strips.has(0xe07b3c) && strips.has(0xa7a5ae)
      return [`pill white ${track.has(0xffffff)}, tool word #E07B3C ${strips.has(0xe07b3c)}, time #A7A5AE ${strips.has(0xa7a5ae)}`, ok]
    })
  },
  async without_omarchy_the_bar_stays_violet(E) {
    // no colors.toml: the default violet stays and the file is looked for once only
    return withMachine({ MAC: false }, async () => {
      await create(E)
      await E.terminal(120)
      for (let i = 0; i < 12; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      const backs = backsOf(await latestTrack(E))
      const reads = E.procs.filter(c => c.includes('colors.toml')).length
      return [`violet ${backs.includes(0x7858ca)}, file read ${reads}x`, backs.includes(0x7858ca) && reads === 1]
    })
  },
  async auto_theme_follows_the_linux_desktop(E) {
    // Linux with "auto": the desktop's color-scheme decides, and a change shows on the next read
    return withMachine({ MAC: false, SCHEME: 'prefer-light' }, async () => {
      await E.setTheme('auto')
      await create(E)
      await E.terminal(120)
      E.tick(1000)
      await E.everyTick()
      const light = await trackTint(E)
      globalThis.SCHEME = 'prefer-dark'
      E.tick(5000)
      await E.everyTick()
      const dark = await trackTint(E)
      const macReads = E.procs.filter(c => c.startsWith('defaults')).length
      return [`track ${light.toString(16)} → ${dark.toString(16)}, defaults run ${macReads}x`, lum(light) > LUM_MID && lum(dark) < LUM_MID && macReads === 1]
    })
  },
  async linux_desktop_without_a_preference_keeps_the_setting(E) {
    // 'default' says nothing: "auto" stays on the dark default, and a picked "dark" theme never reads the desktop
    const auto = await withMachine({ MAC: false, SCHEME: 'default' }, async () => {
      await E.setTheme('auto')
      await create(E)
      await E.terminal(120)
      E.tick(1000)
      await E.everyTick()
      return trackTint(E)
    })
    return [`track ${auto.toString(16)}`, lum(auto) < LUM_MID]
  },
  async linux_dark_theme_ignores_a_light_desktop(E) {
    return withMachine({ MAC: false, SCHEME: 'prefer-light' }, async () => {
      await E.setTheme('dark')
      await create(E)
      await E.terminal(120)
      for (let i = 0; i < 12; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      const tint = await trackTint(E)
      // the first read finds the desktop and stops there: a picked "dark" does not follow it
      const appearance = E.procs.filter(c => !c.includes('colors.toml')).length
      return [`track ${tint.toString(16)}, appearance commands run ${appearance}`, lum(tint) < LUM_MID && appearance === 2]
    })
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
    const terminal = (await F.terminal(120)).some(n => n.type === 'Raster')
    const said = (await F.command('better-clawd-autoclose'))?.text ?? ''
    return [`restored ${ids}; drawn: terminal ${terminal}; autoclose "${said.slice(0, 30)}"`, ids === 'g' && terminal && /leave/.test(said)]
  },
  async twinkle_off_terminal_fill_holds() {
    // the twinkle option off: a running bar's terminal fill is the same from one draw to the next, so a turn sends no
    // frames for it; a step that moves still glides, its frames started with it
    globalThis.OPTIONS = { twinkle: false }
    try {
      const F = await boot(file)
      await F.turnStart()
      await F.call({ id: 't', title: 'Task', stages: [S('One', st('A', 'done'), st('B', 'done'), st('C', 'active'), 'D')] })
      const cells = async () => (await F.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t').props.cells
      const first = await cells()
      F.tick(700)
      const later = await cells()
      await F.everyTick()
      const resting = F.frameTimers()
      await F.call({ id: 't', next: true })
      await F.terminal(120)
      const gliding = F.frameTimers()
      // an agent at work keeps the frames going for its strip; the bar's fill above it sends none once the glide is over
      F.tick(1000)
      await F.spawn('ag1', 'Scan tests')
      await F.terminal(120)
      await F.everyTick()
      const from = F.blits.length
      for (let i = 0; i < 30; i++) {
        F.tick(33)
        await F.frameTick()
      }
      const sent = F.blits.slice(from)
      const track = sent.filter(b => b.key === 'track-t').length
      const strips = sent.filter(b => b.key !== 'track-t').length
      return [
        `fill the same 700 ms on ${first === later}; frame clocks at rest ${resting}, on a glide ${gliding}; with an agent at work, 1 s of frames: track ${track}, strips ${strips}`,
        first === later && resting === 0 && gliding === 1 && track === 0 && strips > 0,
      ]
    } finally {
      delete globalThis.OPTIONS
    }
  },
  async plain_draws_still_simple_bars_in_the_terminal(E) {
    // the same in the terminal: no dots in the fill or the rows, a step that moves lands at once, and frames go only by
    // the half second, for an agent's clock; the pill's words are the ones the animated bar has
    await E.turnStart()
    await create(E)
    // a step done, so there is a fill to draw
    await E.call({ id: 't', next: true })
    await E.spawn('ag1', 'Scan tests')
    E.tick(1000)
    const cells = async key => (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === key)?.props.cells ?? ''
    const isDotted = s => /[\u2801-\u28ff]/.test(s)
    const words = s => s.replace(/[\u2800-\u28ff\s]+/g, ' ').trim()
    const fancy = glyphs(await cells('track-t'))
    const fancyRow = glyphs(await cells('strip-t-ag1'))
    await E.press(await E.pane('settings', 'terminal'), 'flag-plain', 'terminal')
    const plain = glyphs(await cells('track-t'))
    const row = glyphs(await cells('strip-t-ag1'))
    await E.call({ id: 't', next: true })
    const landed = await cells('track-t')
    E.tick(200)
    const later = await cells('track-t')
    await E.everyTick()
    const from = E.blits.length
    for (let i = 0; i < 5; i++) {
      E.tick(500)
      await E.frameTick()
    }
    const sent = E.blits.slice(from)
    const track = sent.filter(b => b.key === 'track-t').length
    const isPlain = isDotted(fancy) && isDotted(fancyRow) && !isDotted(plain) && !isDotted(row)
    const isSame = words(plain) === words(fancy)
    return [
      `dots gone ${isPlain}; same words ${isSame} ("${words(plain)}"); lands at once ${landed === later}; frames: track ${track}, rows ${sent.length - track}`,
      isPlain && isSame && landed === later && track === 0 && sent.length > 0,
    ]
  },
  async settings_window_names_seconds_it_has_no_button_for() {
    // /config takes any number of seconds: one the window has no cell for gets its own, in order, picked
    globalThis.OPTIONS = { doneBarSeconds: 45 }
    try {
      const F = await boot(file)
      const w = await F.pane('settings', 'terminal')
      const cells = w.filter(n => n.type === 'Button' && String(n.props.key).startsWith('stay-'))
      const picked = cells.filter(n => n.props.variant === 'primary').map(n => unpadded(n.props.label))
      const out = `${cells.map(n => unpadded(n.props.label)).join()} picked ${picked.join()}`
      return [out, out === '10 s,30 s,45 s,60 s picked 45 s']
    } finally {
      delete globalThis.OPTIONS
    }
  },
  async settings_window_leaves_closing_to_the_engine(E) {
    // the engine draws the pane's close control and Escape closes it (closeOnEscape), so the window has no Close of its
    // own. The focus ring starts on the tab shown: on a row further down,
    // the main screen opened scrolled past the tabs
    await E.command('better-clawd-settings')
    const term = await E.pane('settings', 'terminal')
    const closes = term.filter(n => n.type === 'Button' && (n.props.key === 'close' || n.props.label === 'Close')).length
    const focus = term.filter(n => n.props?.autoFocus).map(n => n.props.key).join()
    return [`Close buttons ${closes}; focus starts at "${focus}"`, closes === 0 && focus === 'tab-progress' && E.panes.get('settings')?.closeOnEscape === true]
  },
  async voice_button_comes_by_itself_when_the_command_does(E) {
    // /voice that was not there at the session's start: the clock finds it within a minute and writes the choices once,
    // which draws the buttons anew
    const writes = () => E.$.__get({ ref: { key: 'prefs' }, initial: null })?.rev ?? 0
    E.$.command.list = async () => [{ name: 'review' }]
    E.tick(61_000)
    await E.everyTick()
    const before = writes()
    E.$.command.list = async () => [{ name: 'voice' }]
    const seen = []
    for (let i = 0; i < 3; i++) {
      E.tick(61_000)
      await E.everyTick()
      seen.push(writes() - before)
    }
    return [`writes after it came: ${seen.join()}`, seen.join() === '1,1,1']
  },
  async settings_window_has_every_word_in_every_language() {
    // each of the 35 languages fills every word of the window: nothing empty or left unfilled, the seconds
    // put in, a state on every switch, none falling back to English, no two alike
    const LANGS = ['am', 'bn', 'bho', 'zh-CN', 'zh-TW', 'da', 'nl', 'en', 'fil', 'fi', 'fr', 'de', 'gu', 'ha', 'hi', 'id', 'it', 'ja', 'kn', 'ko', 'ml', 'mr', 'nb', 'pt-BR', 'ru', 'es-419', 'es', 'sw', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'vi']
    const F = await boot(file)
    const bad = []
    const lists = new Set()
    try {
      for (const lang of LANGS) {
        globalThis.LANGUAGE = lang
        await F.command('better-clawd-settings')
        const w = await F.pane('settings', 'terminal')
        const said = wordsIn(w)
        // four sections and the tab shown
        const heads = w.filter(n => n.type === 'Text' && n.props.bold).length
        const stays = w.filter(n => n.type === 'Button' && String(n.props.key).startsWith('stay-')).map(n => n.props.label)
        const states = ['twinkle', 'autoclose', 'sounds'].map(k => stateOf(w, k))
        const isFull =
          heads === 5 &&
          said.every(x => x.trim() !== '' && !/[{}|]|undefined/.test(x)) &&
          stays.length === 3 &&
          stays.every((x, i) => x.includes(String([10, 30, 60][i]))) &&
          states.every(x => x && !x.includes(':')) &&
          (lang === 'en' || !said.includes('Stays for'))
        // columns as the terminal draws them: combining marks take none, CJK, Hangul and fullwidth take two
        const columns = t => [...t.replace(/\p{M}|\p{Cf}/gu, '')].reduce((n, ch) => n + (/[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(ch) ? 2 : 1), 0)
        const drawnOf = k => (w.find(n => n.type === 'Button' && n.props.key === k)?.children ?? []).flat().map(c => (typeof c === 'string' ? c : (c?.children ?? []).join(''))).join('')
        const isEven = columns(drawnOf('twinkle')) === columns(drawnOf('autoclose'))
        if (!isFull || !isEven) bad.push(`${lang}${isEven ? '' : ` uneven "${drawnOf('twinkle')}" / "${drawnOf('autoclose')}"`}: ${said.join(' / ')}`)
        lists.add(said.join('/'))
      }
    } finally {
      delete globalThis.LANGUAGE
    }
    return [`${LANGS.length} languages, ${lists.size} different windows; short: ${bad.join('; ') || 'none'}`, bad.length === 0 && lists.size === LANGS.length]
  },
  async settings_window_draws_switches_and_seconds_per_surface(E) {
    // the terminal draws each switch as ━━● On / ●━━ Off and the seconds as [ 30 s ], the picked one primary. The
    // others are dim, so that the pick shows without its colour. The picked one stays lit, as the terminal draws a dim Button
    // grey whatever its variant (a pick made then showed nowhere in a real terminal)
    const term = await E.pane('settings', 'terminal')
    // the terminal's switch has no label, which it would draw in place of the glyph
    const glyph = k => {
      const b = term.find(n => n.type === 'Button' && n.props.key === k)
      const t = b?.children.find(c => c?.type === 'Text')
      return `${b?.props.label === undefined ? '' : 'labelled '}${t?.children.join('')}${t?.props.color ?? ''}`
    }
    const glyphs = ['twinkle', 'autoclose'].map(glyph).join()
    const stayButtons = w => w.filter(n => n.type === 'Button' && String(n.props.key).startsWith('stay-'))
    const isDimOff = stayButtons(term).length === 3 && stayButtons(term).every(n => !!n.props.dimColor === (n.props.variant !== 'primary'))
    const termPicked = stayButtons(term).filter(n => n.props.variant === 'primary').map(n => n.props.label).join()
    await E.press(term, 'autoclose', 'terminal')
    const termLit = stayButtons(await E.pane('settings', 'terminal')).filter(n => !n.props.dimColor).length
    return [`terminal ${glyphs}, picked ${termPicked}; dim beside the pick ${isDimOff}; lit once on ${termLit}`, glyphs === '━━●suggestion,●━━' && termPicked === '30 s' && isDimOff && termLit === 1]
  },
  async settings_window_gives_its_lines_a_row_on_a_narrow_terminal() {
    // the dock beside a 110-column transcript is 39 columns: a title, its line and [ 10 s ][ 30 s ][ 60 s ] on one row
    // cut the titles to "Auto-cl…" and "St…" in a real terminal. There the line takes a row of its own under the title;
    // a wide pane keeps one row each
    const layout = async cols => {
      globalThis.PANE_COLS = cols
      try {
        const w = await (await boot(file)).pane('settings', 'terminal')
        return ['twinkle', 'stays'].map(k => w.find(n => n.type === 'Box' && n.props.key === `row-${k}`)?.props.flexDirection).join('/')
      } finally {
        delete globalThis.PANE_COLS
      }
    }
    const narrow = await layout(39)
    const wide = await layout(118)
    return [`terminal at 39 columns ${narrow}, at 118 ${wide}`, narrow === 'column/column' && wide === 'row/row']
  },
  async appearance_read_at_most_every_five_seconds(E) {
    return withMachine({}, async () => {
      await E.setTheme('auto')
      await create(E)
      await E.terminal(120)
      for (let i = 0; i < 30; i++) {
        E.tick(1000)
        await E.everyTick()
      }
      const reads = E.procs.filter(c => c.startsWith('defaults')).length
      return [`appearance read ${reads}x in 30 s`, reads >= 5 && reads <= 7]
    })
  },
  async theme_picked_in_config_applies_at_once(E) {
    return withMachine({ TERM_PROGRAM: 'iTerm.app' }, async () => {
      await create(E)
      await E.terminal(120)
      E.tick(1000)
      await E.everyTick()
      const dark = await trackTint(E)
      await E.setTheme('light')
      const light = await trackTint(E)
      return [`track ${dark.toString(16)} → ${light.toString(16)}`, lum(dark) < LUM_MID && lum(light) > LUM_MID]
    })
  },
  async terminal_buttons_only_where_clicks_land(E) {
    await create(E)
    const band = async fs => (await E.terminal(120, fs)).filter(n => n.type === 'Button').length
    const foot = async fs => (await E.footer('terminal', fs)).filter(n => n.type === 'Button').length
    const r = [await band(false), await band(true), await foot(false), await foot(true)]
    // the footer's one button is the settings ⚙, drawn where a click reaches it
    return [`band ${r[0]}/${r[1]}, footer ${r[2]}/${r[3]}`, r.join() === '0,1,0,1']
  },
  async desktop_still_draws_svg(E) {
    // the terminal's half: its band holds no picture
    await create(E)
    const term = await E.terminal(120)
    const rasters = term.filter(n => n.type === 'Raster').length
    return [`${term.filter(n => n.type === 'Svg').length} svg in terminal, ${rasters} rasters`, rasters > 0 && !term.some(n => n.type === 'Svg')]
  },
  async wide_title_keeps_its_columns(E) {
    // the title is plain Text, where CJK and an emoji with its variation selector take two columns each: the box
    // must leave room for them (the widths Bun.stringWidth gives, as the engine measures Text)
    const widths = []
    const titles = [
      ['設定の確認', 10],
      ['⚠️ Fix login', 12],
      ['1️⃣ Setup', 8],
      ['👨‍💻 Dev setup', 12],
      ['🇷🇺 Russia', 9],
      ['éclair', 6],
      ['हिन्दी परीक्षण', 9],
      ['ทำงานต่อ', 7],
      ['প্রকল্প পরীক্ষা', 10],
      ['🈐 ok', 5],
    ]
    for (const [title, want] of titles) {
      const F = await boot(file)
      await F.call({ id: 't', title, stages: three() })
      const box = (await F.terminal(200)).find(n => n.props?.key === 'title-t')
      widths.push([title, box?.props.width, want])
    }
    const wrong = widths.filter(([, got, want]) => got !== want)
    return [wrong.length ? wrong.map(([t, g, w]) => `${t} ${g}≠${w}`).join(', ') : 'every title box as wide as its text', wrong.length === 0]
  },
  async raster_cells_take_only_one_column_characters(E) {
    // the engine refuses a Raster tree holding any cell that is not one printable column, and every bar vanishes
    await E.turnStart()
    await E.call({ id: 't', title: 'Task', stages: [S('✅ Tests', st('A', 'active'), 'B'), S('⚠️ Risks', 'C'), S('Re\u00adview e\u0301clair ส่งงาน', 'D')] })
    await E.spawn('ag1', 'Проверка ✅ тестов\u200b ' + 'x'.repeat(50) + '😀😀')
    const BAD = new Set([0x2705, 0xfe0f, 0xad, 0x301, 0xe48, 0x200b])
    const bad = []
    let tracks = 0
    // the pill names only the stage at work, so each stage is made the active one in turn
    for (const move of [null, { done: ['A', 'B'] }, { done: ['C'] }]) {
      if (move) await E.call({ id: 't', ...move })
      for (const r of (await E.terminal(120)).filter(n => n.type === 'Raster')) {
        if (r.props.key === 'track-t') tracks++
        const w = new Uint32Array(Uint8Array.from(Buffer.from(r.props.cells, 'base64')).buffer)
        for (let i = 0; i < w.length; i += 3) {
          const cp = w[i]
          if (cp > 0xffff || cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || (cp >= 0xd800 && cp <= 0xdfff) || BAD.has(cp)) bad.push(cp.toString(16))
        }
      }
    }
    return [bad.length ? `refused cells ${[...new Set(bad)].join(',')}` : `every cell one column in ${tracks} track frames`, bad.length === 0 && tracks === 3]
  },
  async letters_of_a_cluster_stay_in_the_line(E) {
    // a cluster of letters keeps every letter that fills a cell (Thai SARA AM, a Hindi conjunct's consonants)
    const shown = []
    for (const [name, want] of [['ทำงาน', 'ทำงาน'], ['प्रगति', 'परगत']]) {
      const F = await boot(file)
      await F.call({ id: 't', title: 'Task', stages: [S('One', st(name, 'active'), 'B')] })
      const r = (await F.terminal(200)).find(n => n.key === 'section-t' || n.props?.key === 'section-t')
      const pill = glyphs(r.props.cells).replace(/[⠀-⣿│▸]/g, ' ').trim()
      shown.push([name, pill, pill.startsWith(want)])
    }
    return [shown.map(([n, p]) => `${n} → ${p.split(' ')[0]}`).join(', '), shown.every(x => x[2])]
  },
  async still_bars_redraw_the_same(E) {
    // a redraw (the end of a turn is one) must not rewrite a bar that stands still: done, or open after the turn
    await E.turnStart()
    await E.call({ id: 'a', title: 'API review', stages: [S('One', st('A', 'done'), st('B', 'done'))] })
    await E.call({ id: 'c', title: 'Docs', stages: three() })
    await E.turnComplete()
    const cells = async () => Object.fromEntries((await E.terminal(120)).filter(n => n.type === 'Raster').map(n => [n.props.key, n.props.cells]))
    const a = await cells()
    E.tick(700)
    const b = await cells()
    const changed = Object.keys(a).filter(k => a[k] !== b[k])
    return [changed.length ? `rewritten ${changed.join(', ')}` : `no cell rewritten of ${Object.keys(a).join(', ')}`, changed.length === 0 && 'track-a' in a && 'track-c' in a]
  },
  async bar_keeps_its_last_frame_once_it_stops(E) {
    // a running bar twinkled through the turn; once the turn ends, the redraw shows its last frame, unchanged later
    await E.turnStart()
    await E.call({ id: 't', title: 'Task', stages: [S('One', st('A', 'done'), st('B', 'done'), st('C', 'active'), 'D')] })
    await E.terminal(120)
    for (let i = 0; i < 12; i++) {
      E.tick(33)
      await E.frameTick()
    }
    const last = E.blits.filter(b => b.key === 'track-t').at(-1)?.cells
    E.tick(20)
    await E.turnComplete()
    const cells = async () => (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t').props.cells
    const atEnd = await cells()
    E.tick(1500)
    const later = await cells()
    return [`turn-end redraw = last frame ${atEnd === last}, 1.5 s later the same ${later === atEnd}`, !!last && atEnd === last && later === atEnd]
  },
  async glide_lands_when_the_turn_ends(E) {
    // the last step finished just before the turn ended: its glide lands at the end of the turn instead of sending
    // frames through the engine's end-of-turn redraw
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.call({ id: 't', done: ['A', 'B', 'C'] })
    await E.terminal(120)
    E.tick(100)
    await E.turnComplete()
    await E.terminal(120)
    await E.everyTick()
    return [`state ${E.bar('t').state}, frame clock ${E.frameTimers()}`, E.bar('t').state === 'done' && E.frameTimers() === 0]
  },
  async redraw_starts_frames_for_its_glide(E) {
    // a bar standing still (in error) is finished: the redraw starts the glide, and the frames must carry it
    await E.turnStart()
    await E.call({ id: 't', title: 'Task', stages: [S('Build', st('A', 'active'), 'B', 'C', 'D')] })
    await E.call({ id: 't', failed: 'A', note: 'tests failed' })
    await E.terminal(120)
    E.tick(1000)
    await E.everyTick()
    await E.call({ id: 't', done: ['A', 'B', 'C', 'D'] })
    await E.terminal(120)
    const from = E.blits.length
    for (let i = 0; i < 20; i++) {
      E.tick(33)
      await E.frameTick()
    }
    const last = E.blits.slice(from).filter(b => b.key === 'track-t').at(-1)
    const filled = last ? [...glyphs(last.cells)].filter(c => c >= '\u2800' && c <= '\u28ff').length : 0
    return [`${E.blits.length - from} blits, last frame ${filled} braille cells`, filled > 60]
  },
  async refused_blits_stop_the_frames(E) {
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    const before = E.frameTimers()
    globalThis.BLIT_DENY = 'no Raster of its own is mounted'
    let once
    try {
      // one refused frame is let pass (sent between a redraw and its commit); six in a row stop the frames
      E.tick(33)
      await E.frameTick()
      once = E.frameTimers()
      for (let i = 0; i < 5; i++) {
        E.tick(33)
        await E.frameTick()
      }
    } finally {
      delete globalThis.BLIT_DENY
    }
    const after = E.frameTimers()
    await E.terminal(120)
    const again = E.frameTimers()
    const sized = E.blits.every(b => b.columns > 0 && b.rows > 0)
    return [`frames ${before} → one deny → ${once} → six → ${after} → redraw → ${again}, sizes named ${sized}`, before === 1 && once === 1 && after === 0 && again === 1 && sized]
  },
  async refused_frames_try_again_without_a_redraw(E) {
    // the band folded away and shown again comes back without a redraw: the frames must not stay stopped for good
    // (a step is done, so the fill has cells that move; frames send only cells that changed)
    await E.turnStart()
    await create(E)
    await E.call({ id: 't', next: true })
    await E.terminal(120)
    globalThis.BLIT_DENY = 'no Raster of its own is mounted'
    let refused
    try {
      for (let i = 0; i < 6; i++) {
        E.tick(33)
        await E.frameTick()
      }
      refused = E.frameTimers()
      E.tick(1000)
      await E.everyTick()
    } finally {
      delete globalThis.BLIT_DENY
    }
    E.tick(1000)
    await E.everyTick()
    const from = E.blits.length
    for (let i = 0; i < 5; i++) {
      E.tick(33)
      await E.frameTick()
    }
    const sent = E.blits.length - from
    return [`frames after deny ${refused}, then ${sent} blits with no redraw`, refused === 0 && sent >= 3]
  },
  async move_after_the_turn_lands_at_once(E) {
    // a bar moved after the turn ended (no agents at work) is drawn in place: no glide, no frames
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.everyTick()
    const during = E.frameTimers()
    await E.turnComplete()
    await E.terminal(120)
    await E.everyTick()
    await E.call({ id: 't', done: ['A', 'B'] })
    await E.terminal(120)
    await E.everyTick()
    return [`frame clock during the turn ${during}, after the move ${E.frameTimers()}`, during === 1 && E.frameTimers() === 0]
  },
  async stale_frame_after_a_redraw_is_dropped(E) {
    // a frame that read the clock before a redraw laid the band out at another width sends nothing
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    // the frames run (0.7.6 started them only on the 1 s tick), and the frame that tick sent has finished
    await E.everyTick()
    await new Promise(r => setTimeout(r, 0))
    const now = E.$.clock.now
    let release
    let isHeld = true
    E.$.clock.now = async () => {
      const t = await now()
      if (isHeld) {
        isHeld = false
        await new Promise(r => (release = r))
      }
      return t
    }
    E.tick(33)
    await E.frameTick()
    // only the frame's clock read is held; the redraw below must not wait on it
    const isFrameHeld = !isHeld
    isHeld = false
    const width = (await E.terminal(80)).find(n => n.type === 'Raster').props.columns
    const from = E.blits.length
    release?.()
    await new Promise(r => setTimeout(r, 10))
    E.$.clock.now = now
    const stale = E.blits.slice(from).filter(b => b.columns !== width).length
    return [`frame held over the redraw ${isFrameHeld}, stale blits ${stale}`, isFrameHeld && stale === 0]
  },
  async folded_bar_in_the_terminal(E) {
    // fullscreen: the button and every row keeping its cell; outside fullscreen no button; folded: no strips and no
    // strip blits, so the frames never hit a Raster that is gone
    await E.turnStart()
    // agents land on the newest open bar, so the bar that gets them is made last
    await create(E, 'u', three(), 'Docs')
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    const full = await E.terminal(120, true)
    const cells = full.filter(n => n.type === 'Box' && n.props.width === 1).length
    const button = full.find(n => n.props?.key === 'fold-t')
    const plain = (await E.terminal(120)).some(n => n.props?.key === 'fold-t')
    await button.props.onPress()
    const folded = await E.terminal(120)
    const from = E.blits.length
    for (let i = 0; i < 5; i++) {
      E.tick(33)
      await E.frameTick()
    }
    const stripBlits = E.blits.slice(from).filter(b => b.key.startsWith('strip-')).length
    const hasStrips = folded.some(n => n.type === 'Raster' && n.props.key === 'strips-t')
    const ok = cells === 2 && !!button && !plain && !hasStrips && stripBlits === 0 && E.blits.length > from
    return [`fold cells ${cells}, button ${!!button}, outside fullscreen ${plain}; folded: strips ${hasStrips}, strip blits ${stripBlits}`, ok]
  },
  async fold_keeps_the_rows_lined_up(E) {
    // every row keeps the fold cell; the terminal's tracks give it its room
    await E.turnStart()
    await create(E, 'u', three(), 'Docs')
    const plainColumns = (await E.terminal(120, true)).find(n => n.props?.key === 'track-u').props.columns
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    const terminal = await E.terminal(120, true)
    const columns = terminal.find(n => n.props?.key === 'track-u').props.columns
    return [`terminal track ${plainColumns} → ${columns}`, columns === plainColumns - 2]
  },
  async folded_agents_stay_out_of_the_pill(E) {
    // folded means folded: the pill keeps its own words and does not count the agents
    await E.turnStart()
    await create(E)
    await E.spawn('ag1', 'Scan routes')
    await E.spawn('ag2', 'Read cart store')
    await E.command('better-clawd-fold')
    const row = glyphs((await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t').props.cells).trim()
    return [`terminal ${row}`, !/·/.test(row) && row.includes('1 of 3')]
  },
  async fold_comes_back_after_a_restart(E) {
    // a restored bar keeps the choice but shows no button while it has no strips; its next agents arrive folded
    const kept = new Map()
    const A = await boot(file, kept)
    await A.turnStart()
    await create(A)
    await A.spawn('ag1', 'Scan routes')
    await A.command('better-clawd-fold')
    A.tick(1000)
    await A.everyTick()
    const B = await boot(file, kept)
    const before = (await B.terminal(120, true)).some(n => n.props?.key === 'fold-t')
    await B.turnStart()
    await B.spawn('ag2', 'Next batch')
    const after = await B.terminal(120, true)
    const button = after.find(n => n.props?.key === 'fold-t')?.props.label
    const strips = after.some(n => n.props?.key === 'strips-t')
    const ok = B.bar('t')?.isFolded === true && !before && button === '▸' && !strips
    return [`restored folded ${B.bar('t')?.isFolded}, button before agents ${before}, then ${button}, strips ${strips}`, ok]
  },
  async terminal_strip_text_reads_in_light_and_dark() {
    // issue #13 in the terminal: the name, its model, the tool word, the time and the pill's count read at AA in either
    // theme, as the engine paints them (4-bit colour)
    const q = c => c.map(v => Math.round(v / 17) * 17)
    const parts = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255]
    const worst = {}
    for (const theme of ['light', 'dark']) {
      await withMachine({ MAC: false, THEME: theme }, async () => {
        const F = await boot(file)
        await create(F)
        for (const [id, title] of [['g1', 'Run the tests'], ['g2', 'Ask first'], ['g3', 'Break'], ['g4', 'Old one'], ['g5', 'Old two'], ['g6', 'Old three'], ['g7', 'Last one']]) await F.spawn(id, title)
        await F.step('g1', 'high')
        await F.agentTool('g1', 'Bash')
        await F.hold('g2')
        await F.turnComplete('g3', 'error')
        for (const id of ['g4', 'g5', 'g6', 'g7']) await F.turnComplete(id)
        const nodes = await F.terminal(120)
        let min = Infinity
        for (const key of ['strips-t', 'track-t']) {
          const r = nodes.find(n => n.type === 'Raster' && n.props.key === key)
          const w = new Uint32Array(Uint8Array.from(Buffer.from(r?.props.cells ?? '', 'base64')).buffer)
          if (w.length === 0) min = 0
          for (let i = 0; i < w.length; i += 3) {
            const ch = String.fromCodePoint(w[i])
            if (ch === ' ' || ch === '●' || ch === '│' || ch === '━' || (w[i] >= 0x2800 && w[i] <= 0x28ff) || w[i + 1] & 0x01000000) continue
            min = Math.min(min, contrast(q(parts(w[i + 1])), q(parts(w[i + 2]))))
          }
        }
        worst[theme] = min
      })
    }
    return [`worst light ${worst.light.toFixed(2)}, dark ${worst.dark.toFixed(2)}`, worst.light >= 4.5 && worst.dark >= 4.5]
  },
  async bars_keep_what_is_drawn_under_them(E) {
    // issue #15: the host's own line above the prompt, and other plugins', stay under the bars
    let asked = 0
    globalThis.BELOW = () => (asked++, { type: 'Text', props: { key: 'host' }, children: ['host line'] })
    try {
      await create(E)
      const terminal = await E.terminal(120)
      const termHost = terminal.findIndex(n => n.props?.key === 'host')
      const termBar = terminal.findIndex(n => n.type === 'Raster')
      const ok = termBar >= 0 && termHost > termBar && asked === 1
      return [`terminal bar at ${termBar}, host at ${termHost}; next asked ${asked}x in 1 draw`, ok]
    } finally {
      delete globalThis.BELOW
    }
  },
  async empty_drawing_below_adds_no_gap(E) {
    // an empty Box from below would only leave the gap under the bars, so the band is taller at the bottom than the top
    globalThis.BELOW = () => ({ type: 'Box', props: {}, children: [] })
    try {
      await create(E)
      const t = await E.raw('ui.render', { component: 'AbovePrompt', surface: 'terminal', props: { bodyColumns: 120, hasSurvey: false } })
      const last = t?.children?.at(-1)
      const isGapped = Number(t?.props?.gap) > 0 && last?.type === 'Box' && (last.children ?? []).length === 0 && Object.keys(last.props ?? {}).length === 0
      const isDrawn = (t?.children ?? []).length > 1
      return [`gap over an empty drawing ${isGapped}, bars ${isDrawn}`, !isGapped && isDrawn]
    } finally {
      delete globalThis.BELOW
    }
  },
  async dotted_frame_goes_around_the_mod_and_its_notes(E) {
    // the frame holds this mod's row and Claude Code's You should know notes; another mod's row stands outside, and a
    // narrow or low band has no frame. The engine takes its drawing back in no Box with a size or a clip
    await create(E)
    const text = key => ({ type: 'Text', props: { key }, children: [key] })
    const host = rows => ({ type: 'Host', props: {}, children: rows.map(r => r.tree) })
    const under = (n, path = []) => (Array.isArray(n) ? n.flatMap(c => under(c, path)) : n && typeof n === 'object' ? [[n, path], ...under(n.children ?? [], [...path, n])] : [])
    const seen = []
    for (const [name, bodyColumns, maxRows, plugins, want] of [
      ['all', 120, 16, ['cc-plugin-you-should-know', 'ours', 'other'], { inside: ['track-t', 'cc-plugin-you-should-know'], lines: 3 }],
      ['ours', 121, 16, ['ours'], { inside: ['track-t'], lines: 2 }],
      ['note', 120, 16, ['cc-plugin-you-should-know@builtin'], { inside: ['cc-plugin-you-should-know@builtin'], lines: 2 }],
      ['other', 120, 16, ['other'], { inside: [], lines: 0 }],
      ['narrow', 47, 16, ['ours', 'cc-plugin-you-should-know'], { inside: [], lines: 0 }],
      ['low', 120, 9, ['ours'], { inside: [], lines: 0 }],
    ]) {
      const props = { bodyColumns, hasSurvey: false, maxRows }
      const ours = await E.raw('ui.render', { component: 'AbovePrompt', surface: 'terminal', props })
      const rows = plugins.map(plugin => (plugin === 'ours' ? { plugin: 'mels-better-clawd', tree: ours } : { plugin, tree: text(plugin) }))
      const nodes = under(await E.raw('ui.render', { component: 'AbovePromptList', surface: 'terminal', props: { ...props, rows } }, e => host(e.props.rows)))
      const framed = nodes.filter(([, path]) => path.some(n => n.props?.key === 'frame'))
      const keys = framed.map(([n]) => n.props?.key)
      const inside = ['track-t', ...plugins].filter(k => keys.includes(k)).sort()
      const lines = keys.filter(k => k === 'top' || k === 'bottom').length
      const isSized = nodes.some(([n, path]) => n.type === 'Host' && path.some(b => ['width', 'height', 'overflow', 'position'].some(k => b.props?.[k] !== undefined)))
      const isWhole = plugins.every(p => nodes.some(([n]) => n.props?.key === (p === 'ours' ? 'track-t' : p)))
      seen.push([name, isWhole && !isSized && lines === want.lines && inside.join() === [...want.inside].sort().join()])
    }
    return [seen.map(([n, ok]) => `${n} ${ok}`).join(', '), seen.every(([, ok]) => ok)]
  },
  async next_steps_take_one_line_each(E) {
    // the card's title, Other ideas and dismiss share a line of the frame
    const F = await boot(file, new Map([['nextSteps', JSON.stringify('everywhere')]]))
    F.$.session.surfaces = async () => ['terminal']
    F.$.model.fork = async () => ({ isAnswered: true, usage: {}, text: '*Run the tests\nRead sync.ts again\nWrite the changelog' })
    await F.submit()
    await F.turnStart()
    await F.raw('turn.complete', { reason: 'answer', turnId: 't1', answer: 'I changed the retry logic in sync.ts and added a test for the timeout case. All tests pass now.' })
    F.tick(5)
    await F.fireTimers()
    await new Promise(r => setTimeout(r, 20))
    void E
    const nodes = await F.terminal(120)
    const row = nodes.find(n => n.props?.key === 'mels-titled')
    // alone it begins the band: its title is the frame's top line, also over the engine's own empty place below
    const props = { bodyColumns: 120, hasSurvey: false, maxRows: 16 }
    globalThis.BELOW = { type: 'engine', props: {}, children: [] }
    const tree = await F.raw('ui.render', { component: 'AbovePrompt', surface: 'terminal', props }).finally(() => delete globalThis.BELOW)
    const band = JSON.stringify(await F.raw('ui.render', { component: 'AbovePromptList', surface: 'terminal', props: { ...props, rows: [{ plugin: 'mels-better-clawd', tree }] } }, e => e.props.rows[0].tree))
    const lines = ['"key":"top"', '"key":"head"', '"key":"bottom"'].map(k => band.split(k).length - 1).join()
    const inFlow = (row?.children ?? []).flat(9).filter(n => n?.props).map(n => n.props.key)
    const rows = nodes.filter(n => String(n.props?.key).startsWith('next-row-')).map(n => n.children.flat(9).filter(Boolean).length)
    return [`${inFlow.join(', ')}; lines per suggestion ${rows.join(', ')}; top, head, bottom ${lines}`, inFlow.join() === 'head,card' && rows.join() === '1,1,1' && lines === '0,1,1']
  },
  async drawing_below_without_children_stays(E) {
    // issue #15: what is drawn under the bars stays while they show. Another mod's divider is a Box that draws by
    // itself (a border, a background) with no children; it keeps its place under the bars, the gap above it
    const seen = []
    try {
      await create(E)
      for (const [name, props] of [['bordered rule', { key: 'host', borderStyle: 'single', borderTop: true, width: 40 }], ['coloured block', { key: 'host', backgroundColor: 'red', height: 1 }]]) {
        globalThis.BELOW = () => ({ type: 'Box', props, children: [] })
        const terminal = await E.raw('ui.render', { component: 'AbovePrompt', surface: 'terminal', props: { bodyColumns: 120, hasSurvey: false } })
        seen.push([name, terminal?.children?.at(-1)?.props?.key === 'host' && Number(terminal?.props?.gap) === 1])
      }
    } finally {
      delete globalThis.BELOW
    }
    return [seen.map(([n, t]) => `${n}: terminal ${t}`).join('; '), seen.every(([, t]) => t)]
  },
  async terminal_frames_send_only_changed_cells(E) {
    // during a turn a bar with no fill out from under its pill has nothing that moves: no frame is sent; one with a
    // fill sends its changes
    const sent = []
    for (const done of [0, 3]) {
      const T = await boot(file)
      await T.turnStart()
      const steps = Array.from({ length: 10 }, (_, i) => st(`Step ${i}`, i < done ? 'done' : i === done ? 'active' : 'pending'))
      await T.call({ id: 't', title: 'Task', stages: [S('Build', ...steps.slice(0, 5)), S('Ship', ...steps.slice(5))] })
      await T.terminal(120)
      T.tick(1000)
      await T.everyTick()
      const start = T.blits.length
      for (let i = 0; i < 30; i++) {
        T.tick(33)
        await T.frameTick()
      }
      const bl = T.blits.slice(start).filter(b => b.key === 'track-t')
      sent.push([done, bl.length, bl.filter((b, i) => i > 0 && b.cells === bl[i - 1].cells).length])
    }
    void E
    const [[, idleSent], [, movingSent, same]] = sent
    return [sent.map(([d, n, s]) => `${d}/10 done: ${n} frames, ${s} the same as the one before`).join('; '), idleSent === 0 && movingSent > 10 && same === 0]
  },
  async narrow_terminal_row_fits_the_band(E) {
    // under ~33 columns the row (glyph, title, track, percent) ran past the band: the title gives way first, then goes
    const seen = []
    for (const cols of [16, 20, 25, 29, 32, 40, 80]) {
      const T = await boot(file)
      await T.call({ id: 't', title: 'Refactor the auth module', stages: [S('One', st('A', 'active'), 'B'), S('Two', 'C')] })
      const nodes = await T.terminal(cols)
      const r = nodes.find(n => n.type === 'Raster' && n.props.key === 'track-t')
      const box = nodes.find(n => n.props?.key === 'title-t')
      // the room left for the dotted frame, where the band has it
      const around = nodes.some(n => n.props?.key === 'bars' && n.props.marginLeft) ? 4 : 0
      const title = box ? box.props.width + 1 : 0
      seen.push([cols, around + 1 + 1 + title + r.props.columns + 1 + 4, box?.props.width ?? 0])
    }
    void E
    const ok = seen.every(([cols, row]) => row <= cols) && seen.at(-1)[2] > 0
    return [seen.map(([c, row, t]) => `${c}: row ${row}${t ? '' : ' (no title)'}`).join(', '), ok]
  },
  async slow_hook_below_leaves_the_band_to_the_newest_draw(E) {
    // a hook below that answers late must not let an older terminal draw take the band after a newer one: the frames
    // would repaint the bar where it was
    let asked = 0
    globalThis.BELOW = () => (asked++ === 0 ? new Promise(r => setTimeout(() => r(null), 30)) : null)
    try {
      await E.turnStart()
      await create(E)
      const older = E.terminal(120)
      await new Promise(r => setTimeout(r, 0))
      await E.call({ id: 't', next: true })
      await E.call({ id: 't', next: true })
      const drawn = (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t')
      await older
      const before = E.blits.length
      E.tick(40)
      await E.frameTick()
      const frame = E.blits.slice(before).filter(b => b.key === 'track-t').at(-1)
      const shown = glyphs(drawn.props.cells)
      const painted = frame ? glyphs(frame.cells) : ''
      const ok = shown.includes('3 of 3') && painted.includes('3 of 3')
      return [`drawn "${shown.match(/\d of \d/)?.[0]}", frame paints "${painted.match(/\d of \d/)?.[0] ?? 'nothing'}"`, ok]
    } finally {
      delete globalThis.BELOW
    }
  },
  async pill_holds_no_names(E) {
    // the pill is small whatever the stage and the step are called: the time left, or the place in the count where no time
    // is to be told; the names stand in the line under the bar
    for (const [stage, step] of [['Audit', 'Crawl'], ['W'.repeat(40), 'Deploy'], ['Build', 'M'.repeat(60)]]) await E.call({ id: 'p', title: 'Pill', stages: [S(stage, st(step, 'active'), 'Next')] })
    const term = glyphs((await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-p').props.cells)
    return [`terminal ${term.trim()}`, term.includes('1 of 2') && !/Build|MMM/.test(term)]
  },
  async marks_show_in_the_light_theme() {
    // in a light theme the terminal's passed stage boundary stands out from the track at 3:1 (WCAG 1.4.11)
    const stages = () => [S('One', st('S0', 'done'), st('S1', 'done'), st('S2', 'done')), S('Two', st('S0', 'done'), st('S1', 'done'), st('S2', 'done')), S('Three', st('S0', 'done'), st('S1', 'active'), 'S2'), S('Four', 'S0', 'S1', 'S2')]
    const term = await withMachine({ MAC: false, THEME: 'light' }, async () => {
      const F = await boot(file)
      await F.call({ id: 't', title: 'Task', stages: stages() })
      const r = (await F.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t')
      const w = new Uint32Array(Uint8Array.from(Buffer.from(r.props.cells, 'base64')).buffer)
      const q = c => c.map(v => Math.round(v / 17) * 17)
      const parts = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255]
      let min = Infinity
      for (let i = 0; i < w.length; i += 3) if (String.fromCodePoint(w[i]) === '│') min = Math.min(min, contrast(q(parts(w[i + 1])), q(parts(w[i + 2]))))
      return min
    })
    return [`terminal light │ ${term.toFixed(2)}`, term >= 3 && term < Infinity]
  },
  // audit agent-text: B15, B05, B06
  async mcp_strip_word_names_the_action(E) {
    // an agent at work in the browser reads "browser_take_screenshot" on its strip, not "mcp__plugin_playwr…"
    await create(E)
    await E.spawn('ag1', 'Check the page')
    await E.agentTool('ag1', 'mcp__plugin_playwright_playwright__browser_take_screenshot')
    const r = (await E.terminal(170)).find(n => n.type === 'Raster' && n.props.key === 'strips-t')
    const row = glyphs(r.props.cells).replace(/[⠀-⣿]/g, ' ')
    return [`terminal ${row.trim()}`, /browser_take_screenshot · \d+ steps? · \d+s/.test(row) && !row.includes('mcp__')]
  },
  async bracket_in_agent_title_stays_bright(E) {
    // "Fix login (part 2) of the form" reads whole in the name's colour; only "(haiku 4.5)" after it takes the model's
    await create(E)
    await E.spawn('ag1', 'Fix login (part 2) of the form')
    const r = (await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'strips-t')
    const w = new Uint32Array(Uint8Array.from(Buffer.from(r.props.cells, 'base64')).buffer)
    const row = glyphs(r.props.cells)
    const fg = i => w[i * 3 + 1]
    const at = row.indexOf('Fix login')
    const isBright = fg(row.indexOf('part 2')) === fg(at) && fg(row.indexOf('form')) === fg(at)
    const isModelDim = fg(row.indexOf('haiku')) !== fg(at)
    return [`terminal title bright ${isBright}, model dim ${isModelDim}`, isBright && isModelDim]
  },
  // audit terminal: B04, B07
  async terminal_resize_draws_the_head_in_place(E) {
    // the window narrows (or a longer title beside it takes room) while Claude works: the bar is drawn at its share of
    // the new width at once, never first fuller and then sliding back as if progress was lost
    await E.turnStart()
    await E.call({ id: 't', title: 'Task', stages: [S('One', st('A', 'done'), st('B', 'done'), st('C', 'active')), S('Two', 'E', 'F', 'G')] })
    const filled = cells => {
      const backs = backsOf(cells)
      return backs.filter(c => c !== backs.at(-1)).length
    }
    const at = async cols => filled((await E.terminal(cols)).find(n => n.type === 'Raster' && n.props.key === 'track-t').props.cells)
    await at(200)
    E.tick(1500)
    const seen = [await at(80)]
    for (let i = 0; i < 14; i++) {
      E.tick(33)
      await E.frameTick()
      const b = E.blits.filter(b => b.key === 'track-t').at(-1)
      if (b) seen.push(filled(b.cells))
    }
    E.tick(1000)
    const settled = await at(80)
    return [`filled cells after narrowing ${[...new Set(seen)].join(' → ')}, settled ${settled}`, seen.every(n => n === settled)]
  },
  async light_terminal_first_bar_is_light(E) {
    // a light Mac with the "auto" theme, or a light Omarchy theme: the session's first bar shows light from its very
    // first frame, with no dark flash until the second timer repaints it
    const first = async (E, set) =>
      withMachine(set, async () => {
        await E.setTheme('auto')
        await create(E)
        return backOf((await E.terminal(120)).find(n => n.type === 'Raster' && n.props.key === 'track-t').props.cells)
      })
    const mac = await first(E, { TERM_PROGRAM: 'iTerm.app' })
    const omarchy = await first(await boot(file), { MAC: false, OMARCHY: OMARCHY_LIGHT })
    return [`first track on a light Mac ${mac.toString(16)}, on light Omarchy ${omarchy.toString(16)}`, lum(mac) > LUM_MID && lum(omarchy) > LUM_MID]
  },
  async agent_with_no_end_settles_by_the_list(E) {
    // a teammate in a terminal pane of its own sends no turn.complete here: once the engine's list says it waits for a
    // message its strip is done, but it is alive and may wake: the finished bar stays, with no frame clock running,
    // until the teammate shuts down, and then leaves with auto-close on instead of ticking for an hour
    await E.command('better-clawd-autoclose')
    await create(E, 't', [S('One', st('A', 'active'))])
    await E.spawn('reviewer@team', 'Reviewer teammate')
    await E.call({ id: 't', state: 'done' })
    await E.terminal(120)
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
    // the band redraws without the bar, and the 30 fps clock it no longer needs stops
    await E.terminal(120)
    E.tick(1000)
    await E.everyTick()
    const frames = E.frameTimers()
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
    return [`teammate bar kept while resting ${isKept}, gone after it shut down ${isGone}, ${frames} frame clocks, ${states}`, isKept && isGone && frames === 0 && states === 'lost:done wf:running']
  },
  // final review, drawing: #21
  // final review, drawing: #22
  async terminal_glide_is_drawn_again_once_over(E) {
    // a terminal bar that moves while frames can run glides there; a timer then bumps the tick once the glide is over,
    // so a band folded and shown again, which mounts its kept tree glide start and all, is drawn standing
    await E.turnStart()
    await create(E)
    await E.terminal(120)
    await E.call({ id: 't', next: true })
    E.tick(20)
    await E.terminal(120)
    const tick = () => E.$.__get({ ref: { key: 'tick' }, initial: 0 })
    const before = tick()
    E.tick(400)
    await E.fireTimers()
    const during = tick() - before
    E.tick(300)
    await E.fireTimers()
    const after = tick() - before
    return [`tick bumped ${during} times 0.4 s into the glide, ${after} by 0.7 s, once it is over`, during === 0 && after === 1]
  },
  async control_characters_never_reach_text_or_alt(E) {
    // an ANSI colour code's ESC, a bell, a C1 code or U+FFFF in a title, a note, a step or an agent's description never
    // reaches the terminal's text (it would run there as a command)
    const bad = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]/
    await E.call({ id: 't', title: 'Build \u001b[31mred\u001b[0m', state: 'needs_input', note: 'Pick \u0007one\u009b2J', stages: [S('Make\u0007', st('Compile \u001b[1mall\uFFFF', 'active'), 'Test')] })
    await E.spawn('ag', 'Scan \u001b[33mlogs\u0007')
    const strings = []
    const collect = v => {
      if (typeof v === 'string') strings.push(v)
      else if (Array.isArray(v)) v.forEach(collect)
      else if (v && typeof v === 'object') Object.values(v).forEach(collect)
    }
    collect(await E.terminal(120))
    const found = strings.filter(t => bad.test(t)).map(t => JSON.stringify(t.slice(0, 40)))
    const title = E.bar('t').title
    return [`${found.length} strings with a control character${found.length ? ` (${found.slice(0, 3).join(', ')})` : ''}; title ${JSON.stringify(title)}`, found.length === 0 && title === 'Build [31mred[0m' && strings.length > 0]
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
