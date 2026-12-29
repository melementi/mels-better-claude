import { atom, update, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import { NAME } from './name'
import { agentsText, agentCommand, AGENT_PANE, renderAgentPane } from './shared/agent-pane'
import { UPDATE_PLAN_TOOL, WRAP_UP_TOOL } from './shared/tasklist'
import { recheckVoice, renderButtons, pressButton } from './shared/prompt-buttons'
import { resetKnow, startWatch, watchTurn, KNOW_PANE, renderKnowPane, renderNote } from './desktop/should-know-card'
import { SIDE_PANE, renderSide } from './shared/side-chat'
import { readTuning } from './shared/tuned'
import { moveIn } from './shared/move-in'
import { profileOf, forgetStored } from './shared/view'
import type { SettingsTab, Plan, Speed, Prefs } from '../types'
import { live } from './shared/live'
import { runs } from './shared/runner'
import { AGENTS } from './shared/plan-model'
import { shownAgents, stripBudget, canFold } from './shared/agent-view'
import { readWords } from './shared/words'
import { startSession, resumeSession, everySecond, sessionEnded, startTurn, endTurn, afterTurn, submitted, received, sessionState, sessionLoads, toolStarted, toolEnded, callOver, messageSent, planUpdated, wrappedUp, asked, planApproved, agentSpawned, permissionAsked, toolRunning, permissionDenied, watchStep } from './shared/events'
import { heldBy, dropPlan, mirrorTasks, foldDue, syncModel } from './shared/runs'
import { holdChoices, loadChoices } from './shared/choices'
import { saveNow } from './shared/saved'
import { resetNext, suggestFirst } from './shared/suggest'
import { cardAbove, drawCardAlone } from './shared/above-prompt'
import { registerCommands, toggleBars, foldStrips, toggleAutoClose, showSettings, askAside, clearBars } from './shared/commands'
import { SETTINGS, openSettings, claudeSections, progressSections, shownTab } from './shared/settings-rows'
import { startNotes, loadView, noteStep, foldNotes, drawToolUse, drawToolResult, drawToolGroup, drawUserMessage, drawAssistantMessage } from './shared/view-hooks'
import { showBackdrop, appShade, drawBackdrop, holdTheme } from './desktop/view-hooks'
import { pruneDesktop, drawDesktopBand } from './desktop/band'
import { refreshContext, desktopSecond, measured, drawContextPane, paneClosed, CONTEXT_PANE, drawDesktopFooter } from './desktop/context-bar'
import { drawDesktopSettings, appSections, backdropSections, desktopOnlyRows, hasLists } from './desktop/settings'
import { appPage, backdropPage, claudePage, modelPage, progressPage } from './desktop/settings-cards'
import { registerNotice, noticeStarted, renderNotice, runMelCli } from './desktop/notice'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const isOpen = atom({ plugin: 'mels-better-clawd', key: 'isOpen' } as const, true)
const tick = atom({ plugin: 'mels-better-clawd', key: 'tick' } as const, 0)
// the settings window's tab
const settingsTab = atom({ plugin: 'mels-better-clawd', key: 'settingsTab' } as const, 'progress' as SettingsTab)
const speed = atom({ plugin: 'mels-better-clawd', key: 'speed' } as const, { rate: null, isLive: false } as Speed)
// the settings window's choices as the session holds them (null until the session starts)
const prefs = atom({ plugin: 'mels-better-clawd', key: 'prefs' } as const, null as Prefs | null)
// the main loop's model as last read ('' before a first read): the colour of the session's own bars (hooks/shared/models.ts)
const mainModel = atom({ plugin: 'mels-better-clawd', key: 'mainModel' } as const, '')

// the display profile a surface reads
const keyOf = (surface: string): 'terminal' | 'app' => (surface === 'terminal' ? 'terminal' : 'app')

// the profile of the surface that leads the session: the terminal under the REPL, else the first app attached
async function leading($: EngineInterface) {
  const first = (await Promise.resolve().then(() => $.session.surfaces()).catch(() => []))[0]
  return first === undefined ? null : { profile: await profileOf($, keyOf(first)), tab: first === 'terminal' ? ('terminal' as const) : ('desktop' as const) }
}

// the settings window asks for a row more where the desktop is drawn
async function windowRows($: EngineInterface): Promise<16 | 18> {
  const isDesk = await Promise.resolve()
    .then(() => $.session.surfaces())
    .then(list => list.some(x => x === 'desktop'))
    .catch(() => false)
  return isDesk ? 18 : 16
}

// what Claude Code's own settings rows do with a value the engine took
async function claudeChanged($: EngineInterface, key: string, value: boolean | string) {
  if (key === 'theme') holdTheme(value)
}

function pruneDrawings(list: readonly Plan[]) {
  pruneDesktop(heldBy(list))
}

// the call it follows has already run: a failed read only leaves the maps to the timer
async function pruneHeld($: EngineInterface) {
  await read($, plans)
    .then(pruneDrawings)
    .catch(() => {})
}

// a bar's ✕
async function closeBar($: EngineInterface, id: string) {
  await dropPlan($, id)
  await pruneHeld($)
}

export const register: Register = (on, options) => {
  const seconds = Number(options?.doneBarSeconds ?? 30)
  live.doneStaysMs = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 30_000
  live.isTwinkling = options?.twinkle !== false
  const minChars = Number(options?.minAnswerChars ?? 80)
  live.minAnswerChars = Number.isFinite(minChars) && minChars >= 0 ? minChars : 80
  live.isSuggestingSkills = options?.suggestSkills !== false
  live.tabs = [['progress', 'Progress'], ['models', 'Models'], ['app', 'Desktop'], ['claude', 'Claude Code']]
  live.plainStill = ', a still backdrop'
  live.nextModes = ['off', 'everywhere']

  // the terminal is the other mod's: nothing is drawn there but the notice below
  on('ui.render', { component: 'ToolUse' }, ($, e, next) => (e.surface === 'terminal' ? next(e) : drawToolUse($, e, next, 'app')))
  on('ui.render', { component: 'ToolResult' }, ($, e, next) => (e.surface === 'terminal' ? next(e) : drawToolResult($, e, next, 'app')))
  on('ui.render', { component: 'ToolGroup' }, ($, e, next) => (e.surface === 'terminal' ? next(e) : drawToolGroup($, e, next, 'app')))
  on('ui.render', { component: 'UserMessage' }, ($, e, next) => (e.surface === 'terminal' ? next(e) : drawUserMessage($, e, next, 'app')))
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => (e.surface === 'terminal' ? next(e) : drawAssistantMessage($, e, next, 'app', false)))
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => drawBackdrop($, e, next))
  on('turn.start', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    if (!e.agentId) startNotes()
    await startTurn($, e)
    if (!e.agentId) await startWatch($, live.turnByPerson).catch(() => {})
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    await submitted($, e)
    return next(e)
  })

  on('tool.call', { tool: 'SendMessage' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const ran = await next(e)
    await messageSent($, e, ran)
    return ran
  })

  on('session.receive', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    await received($, e)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const call = await toolStarted($, e)
    if (!e.agentId) await watchTurn($, live.isKnowOn, e.tool).catch(() => {})
    let ran: Awaited<ReturnType<typeof next>> | undefined
    try {
      ran = await next(e)
      return ran
    } finally {
      if (call) await toolEnded($, e, call, ran)
      else callOver(e)
    }
  })

  // observed only; on a managed computer it stands in for the classic.* hooks Claude Code skips there
  on('session.state', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    await sessionState($, e).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
    return next(e)
  })

  on('session.load', ($, e, next) => {
    if (!live.isRunner) return next(e)
    return sessionLoads($, e, () => next(e))
  })

  on('config.set', { key: 'theme' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const r = await next(e)
    if (r.deny === undefined) holdTheme(r.value)

    return r
  })

  on('session.start', async ($, e, next) => {
    // first, as every hook that does not draw stands aside until then: with both mods installed one runs the session
    live.isRunner = runs(e.surface, 'apps')
    // the terminal's one row (hooks/desktop/notice.tsx) is this mod's in the sessions it does not run
    await registerNotice($, e.surface)
    if (!live.isRunner) {
      // once every other hook's start is over, the terminal mod's too, whichever of the two runs first
      const started = await next(e)
      if (e.surface === 'terminal') await noticeStarted($)
      return started
    }
    // the window's choices before anything else: a reload starts from the defaults, and the footer and the window may
    // be drawn with them meanwhile
    resetNext()
    resetKnow()
    // a mod under a new name brings its choices and what it learnt along
    // cut off half way it may have written some, so what was read of the store is dropped then as well
    if (await moveIn($, ['mels-better-claude', 'mel-progress']).catch(() => true)) forgetStored()
    await loadView($).catch(() => {})
    await startSession($)
    await showBackdrop($).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`, { to: 'debug' }))
    await loadChoices($)
    await resumeSession($)
    const rows = await $.config.list().catch(() => [])
    const theme = rows.find(row => row.key === 'theme')
    holdTheme(theme?.value)
    if (await readWords($, rows)) await holdChoices($)
    await syncModel($).catch(() => {})
    await refreshContext($).catch(() => {})
    $.clock.every(1000, async () => {
      await desktopSecond($)
      pruneDrawings(await everySecond($, keyOf))
      const now = await $.clock.now()
      // from the latest list: everySecond may have dropped a bar
      await saveNow($)
      // clocks count inside the frame, so the only timed redraw is folding finished strips away
      if (foldDue(now) && (await read($, isOpen))) await update($, tick, n => n + 1)
    })
    await registerCommands($)

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    resetKnow()
    await sessionEnded($, e)
    return next(e)
  })

  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    // a subagent's question goes to Claude, not to the person: no sound, no waiting bar
    if (e.agentId) return next(e)
    return asked($, () => next(e))
  })

  on('tool.call', { tool: UPDATE_PLAN_TOOL }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const ran = await next(e)
    await planUpdated($, e, ran)
    await pruneHeld($)
    return ran
  })

  on('tool.call', { tool: WRAP_UP_TOOL }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const ran = await next(e)
    await wrappedUp($, e, ran)
    await pruneHeld($)
    return ran
  })

  on('tool.call', { tool: 'TodoWrite' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const ran = await mirrorTasks($, 'TodoWrite', e, await next(e))
    await pruneHeld($)
    return ran
  })
  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const ran = await mirrorTasks($, 'TaskCreate', e, await next(e))
    await pruneHeld($)
    return ran
  })
  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const ran = await mirrorTasks($, 'TaskUpdate', e, await next(e))
    await pruneHeld($)
    return ran
  })

  on('tool.call', { tool: 'ExitPlanMode' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    // a subagent's or teammate's plan (a teammate's still goes to its lead for approval) is its own work: it never
    // takes the main loop's bar, nor plays the person's sound
    if (e.agentId) return next(e)
    const ran = await asked($, () => next(e))
    await planApproved($, ran)
    return ran
  })

  on('command.run', { command: 'progress' }, ($, e, next) => {
    if (!live.isRunner) return next(e)
    return toggleBars($, () => leading($))
  })
  // folds every bar's agent strips at once, or shows them all again: the terminal outside fullscreen has no buttons
  on('command.run', { command: 'progress-agents' }, ($, e, next) => {
    if (!live.isRunner) return next(e)
    return foldStrips($, () => leading($))
  })
  on('command.run', { command: 'progress-autoclose' }, ($, e, next) => {
    if (!live.isRunner) return next(e)
    return toggleAutoClose($)
  })
  // the footer's ⚙ opens the same window; the terminal takes clicks only in fullscreen
  on('command.run', { command: 'progress-settings' }, ($, e, next) => {
    if (!live.isRunner) return next(e)
    return showSettings($, e.args, async () => openSettings($, await windowRows($)))
  })

  // the agents, numbered as /mel-agent takes them (the numbers their rows carry), and the side pane of one
  on('command.run', { command: 'mel-agents' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    return { text: await agentsText($, await read($, plans)) }
  })
  on('command.run', { command: 'mel-agent' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    return { text: await agentCommand($, await read($, plans), e.args) }
  })

  on('command.run', { command: 'side' }, ($, e, next) => {
    if (!live.isRunner) return next(e)
    return askAside($, e.args)
  })
  on('ui.render', { component: 'Pane', requestId: SIDE_PANE }, ($, e, next) => (e.surface === 'terminal' ? next(e) : renderSide($, e)))

  // the agent's pane: follows its record while it works and after it ends
  on('ui.render', { component: 'Pane', requestId: AGENT_PANE }, async ($, e, next) => (e.surface === 'terminal' ? next(e) : renderAgentPane($, e, await read($, plans), await appShade($))))

  on('ui.render', { component: 'Pane', requestId: KNOW_PANE }, ($, e, next) => (e.surface === 'terminal' ? next(e) : renderKnowPane($, e)))

  on('command.run', { command: 'progress-clear' }, async ($, e, next) => {
    if (!live.isRunner) return next(e)
    return clearBars($)
  })

  on('session.measure', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    await measured($, e)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: CONTEXT_PANE }, ($, e, next) => (e.surface === 'terminal' ? next(e) : drawContextPane($, e, () => appShade($))))
  on('ui.close', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    paneClosed(e.id)
    return next(e)
  })

  // the footer reads how fast the model writes: bright while a response streams, dim with the last exact figure after it
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    return e.surface === 'terminal' ? next(e) : drawDesktopFooter($, e, next, () => openSettings($, e.surface === 'desktop' ? 18 : 16))
  })

  // the settings window: cards of rows, each a title and a line on what it does with its control at the right, in the
  // person's language where the words table has it. The desktop builds the window anew at every redraw, which an open
  // list would not survive. The first tab is drawn once a second while a response streams (the footer's figure), so
  // its controls are all Buttons over a picture (switchSvg, segSvg); the Models and Claude Code tabs are drawn again
  // only at a choice, and have lists
  on('ui.render', { component: 'Pane', requestId: SETTINGS }, async ($, e, next) => {
    if (e.surface === 'terminal') return next(e)
    // the screen's profile may hide the speed figure whatever its own switch says
    const isSpeedDrawn = (await profileOf($, 'app')).speed
    await read($, prefs)
    const t0 = await readTuning($)
    const tab = shownTab(await read($, settingsTab))
    // the figure is on the first tab alone; the others need no redraw for it
    const s = tab === 'progress' ? await read($, speed) : { rate: null, isLive: false }
    const page =
      tab === 'progress' ? progressPage(progressSections($, t0, s, isSpeedDrawn, 'Desktop', e.surface === 'desktop' ? desktopOnlyRows($) : { footer: [], looks: [] }, () => showBackdrop($).catch(() => {})))
      : tab === 'models' ? modelPage($, hasLists(e.surface) ? 'Same as this chat' : 'This chat', e.surface === 'desktop')
      : tab === 'claude' ? claudePage(await claudeSections($, (key, value) => claudeChanged($, key, value)))
      : tab === 'backdrop' ? backdropPage(await backdropSections($), () => update($, settingsTab, () => 'app' as const))
      : appPage(await appSections($))
    return drawDesktopSettings($, e, tab, page)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface === 'terminal') return next(e)
    // read, so the window's switch redraws the buttons at once
    await read($, prefs)
    if (!live.isPromptButtonsOn) return next(e)
    await recheckVoice($)
    return renderButtons($, e, e.props.maxColumns, live.isVoiceShown && (await readTuning($)).flags.voice) ?? next(e)
  })

  on('ui.message', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    if (e.component === 'BesidePrompt' && live.isPromptButtonsOn) pressButton($, e.element)
    return next(e)
  })

  // first, so outermost: the row stands above whatever else is drawn there
  on('ui.render', { component: 'AbovePrompt', surface: 'terminal' }, ($, e, next) => renderNotice($, e, next))
  on('command.run', { command: 'mel-cli' }, runMelCli)

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'terminal') return next(e)
    const { flags } = await readTuning($)
    const list = (await read($, plans)).filter(p => flags.agentsBar || p.id !== AGENTS)
    // read, so another model colours the bars at once
    live.sessionModel = await read($, mainModel)
    const profile = await profileOf($, 'app')
    // with the agent rows off a bar has none to draw or fold
    const rowsOf = (p: Plan, now: number) => (profile.agents ? shownAgents(p, now, stripBudget(list.length)) : null)
    const isFoldable = (p: Plan, now: number) => profile.agents && canFold(p, now, stripBudget(list.length))
    const card = await cardAbove($, e, () => renderNote($, e, live.isKnowOn), false)
    if (list.length === 0 || !profile.bars || e.props.hasSurvey || !(await read($, isOpen))) {
      return drawCardAlone($, e, next, card)
    }
    return drawDesktopBand($, e, next, { list, card, rowsOf, isFoldable, close: (id: string) => closeBar($, id) })
  })

  on('agent.spawn', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const started = await next(e)
    await agentSpawned($, e, started)
    return started
  })

  on('classic.PermissionRequest', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    return permissionAsked($, e, () => next(e))
  })

  on('tool.run', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    await toolRunning($, e)
    return next(e)
  })

  on('classic.PermissionDenied', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    await permissionDenied($, e)
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (!live.isRunner) return yield* next(e)
    return yield* watchStep($, e, () => next(e), noteStep)
  })

  on('turn.complete', async ($, e, next) => {
    if (!live.isRunner) return next(e)
    const agentId = e.agentId
    if (!agentId && e.reason === 'answer') await foldNotes($, e.answer).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
    await endTurn($, e)

    const result = await next(e)
    if (!agentId && e.reason === 'answer') await watchTurn($, live.isKnowOn).catch(() => {})
    await afterTurn($, e)
    return result
  })

  on('prompt.suggest', ($, e, next) => {
    if (!live.isRunner) return next(e)
    return suggestFirst($, e, next)
  })
}
