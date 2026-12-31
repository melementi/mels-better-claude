import { atom, update, read } from 'claude-code'
import type { EngineInterface, Register, RenderInput } from 'claude-code'
import { CLI_NAME, NAME, OLD_NAME } from './name'
import { agentsText, agentCommand, AGENT_PANE, renderAgentPane } from './shared/agent-pane'
import { UPDATE_PLAN_TOOL, WRAP_UP_TOOL } from './shared/tasklist'
import { resetKnow, settleKnow, startWatch, watchTurn, renderNote } from './desktop/should-know-card'
import { recheckVoice, renderButtons, pressButton } from './shared/prompt-buttons'
import { SIDE_PANE, renderSide } from './shared/side-chat'
import { drawSidePanel, forgetClosed, sideClosed } from './desktop/side-panel'
import { drawNextCard } from './desktop/next-card'
import { appTookList, keepsList, listAnswer, refusedMove } from './desktop/app-list'
import { appNotesFor } from './desktop/notes'
import { clearBox, guardBox, restoreBox } from './desktop/native-box'
import { readTuning } from './shared/tuned'
import { moveIn } from './shared/move-in'
import { profileOf, forgetStored } from './shared/view'
import type { SettingsTab, Plan, Prefs } from '../types'
import { live, lead } from './shared/live'
import { tintShade } from './shared/colour'
import { AGENTS } from './shared/plan-model'
import { shownAgents, stripBudget, canFold } from './shared/agent-view'
import { hasSection } from './shared/shown'
import { readWords } from './shared/words'
import { startSession, resumeSession, everySecond, sessionEnded, startTurn, endTurn, afterTurn, submitted, received, sessionState, sessionLoads, toolStarted, toolEnded, callOver, messageSent, planUpdated, wrappedUp, asked, planApproved, agentSpawned, permissionAsked, toolRunning, permissionDenied, watchStep } from './shared/events'
import { heldBy, dropPlan, mirrorTasks, foldDue, syncModel } from './shared/runs'
import { holdChoices, loadChoices } from './shared/choices'
import { saveNow } from './shared/saved'
import { resetNext, suggestFirst } from './shared/suggest'
import { cardAbove, drawCardAlone } from './shared/above-prompt'
import { registerCommands, toggleBars, foldStrips, toggleAutoClose, showSettings, askAside, clearBars } from './shared/commands'
import { SETTINGS, TABS, openSettings, claudeSections, modelSections, nextSections, progressSections, shownTab } from './shared/settings-rows'
import { DUTIES } from './shared/tuning'
import { startNotes, loadView, noteStep, foldNotes, drawToolUse, drawToolResult, drawToolGroup, drawUserMessage, drawAssistantMessage } from './shared/view-hooks'
import { showBackdrop, appShade, drawBackdrop, holdTheme as holdAppTheme } from './desktop/view-hooks'
import { pruneDesktop, drawDesktopBand } from './desktop/band'
import { hug } from './desktop/margins'
import { refreshContext, desktopSecond, measured, drawContextPane, paneClosed, settleCount, CONTEXT_PANE, drawDesktopFooter } from './desktop/context-bar'
import { drawDesktopSettings, appSections, backdropSections, appListRow, desktopOnlyRows, hasLists } from './desktop/settings'
import { appPage, backdropPage, claudePage, modelPage, progressPage } from './desktop/settings-cards'
import { pruneTerminal, dropBand, drawTerminalBand, drawTerminalFooter, footerCells } from './terminal/band'
import { dropGlides, landGlides } from './terminal/cells'
import { themeChanged, holdTheme as holdTint, loadShade, tintIsLight, terminalSecond } from './terminal/tint'
import { noteExpanded, resetExpanded, drawTurnDuration, drawInfoNotice, drawWelcome, drawStatusLine, hidesTips, showsOffers, foldedReply, hidesList } from './terminal/view-hooks'
import { STEPS_TOOL, endSteps, syncSteps, takeSteps } from './terminal/steps'
import { notesFor } from './terminal/notes'
import { drawBand, drawRow, frameOf, insideOf } from './terminal/frame'
import type { Card } from './terminal/frame'
import { drawNext } from './terminal/next-rows'
import { drawLine, endLine, lineSecond, noteLineCall, noteLineState, startLine } from './terminal/short-line'
import { drawCodeBlock, drawGroupImages, drawReplyImages, drawResultImages, redrawDrawings } from './terminal/drawings'
import { drawPasted, notePasted, startPasted } from './terminal/pasted'
import { drawTextDiagram } from './terminal/mermaid-view'
import { hasVisuals } from './terminal/visuals'
import { noteScreen } from './terminal/can-show'
import { drawTerminalSettings, repliesSections, terminalProgress, terminalSections } from './terminal/settings'

const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])
const isOpen = atom({ plugin: 'mels-better-clawd', key: 'isOpen' } as const, true)
const tick = atom({ plugin: 'mels-better-clawd', key: 'tick' } as const, 0)
// the settings window's tab
const settingsTab = atom({ plugin: 'mels-better-clawd', key: 'settingsTab' } as const, 'progress' as SettingsTab)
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
  if (key === 'theme') await newTheme($, value)
  if (key === 'reduceMotion' && live.isTerminal) live.isMotionReduced = value === true
}

// the terminal's shade may follow the computer and not the theme; the app's is the theme's
async function newTheme($: EngineInterface, value: unknown) {
  if (!live.isTerminal) return holdAppTheme(value)
  await themeChanged($, value)
  await redrawDrawings($)
}

function pruneDrawings(list: readonly Plan[]) {
  const held = heldBy(list)
  pruneDesktop(held)
  pruneTerminal(held)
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
  resetExpanded()

  // a drawing goes by the screen that asks for it, not by the one the session runs in: an app may show a terminal's session
  on('ui.render', { component: 'ToolUse' }, ($, e, next) => (e.surface !== 'terminal' ? drawToolUse($, e, next, 'app') : hidesList($, e) ?? drawToolUse($, e, next, 'terminal')))
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return drawToolResult($, e, next, 'app')
    const row = (x: RenderInput<'ToolResult'>) => drawToolResult($, x, next, 'terminal')
    return hidesList($, e) ?? (live.isStarted && (await hasVisuals($)) ? drawResultImages($, e, row) : row(e))
  })
  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return drawToolGroup($, e, next, 'app')
    const row = (x: RenderInput<'ToolGroup'>) => drawToolGroup($, x, next, 'terminal')
    return hidesList($, e) ?? (live.isStarted && (await hasVisuals($)) ? drawGroupImages($, e, row) : row(e))
  })
  on('ui.render', { component: 'TurnDuration' }, ($, e, next) => (e.surface !== 'terminal' ? next(e) : drawTurnDuration($, e, next, 'terminal')))
  on('ui.render', { component: 'InfoNotice' }, ($, e, next) => (e.surface !== 'terminal' ? next(e) : drawInfoNotice($, e, next, 'terminal')))
  on('ui.render', { component: 'Welcome' }, ($, e, next) => (e.surface !== 'terminal' ? next(e) : drawWelcome($, e, next, 'terminal')))
  on('ui.render', { component: 'StatusLine' }, ($, e, next) => (e.surface !== 'terminal' ? next(e) : drawStatusLine($, e, next, 'terminal')))
  on('ui.render', { component: 'UserMessage' }, ($, e, next) => {
    if (e.surface !== 'terminal') return drawUserMessage($, e, next, 'app')
    noteExpanded($, e)
    return drawUserMessage($, e, next, 'terminal')
  })
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return drawAssistantMessage($, e, next, 'app', false)
    // cut beneath the profile's hook, which knows a note by its whole text
    const cut = (async (x: RenderInput<'AssistantMessage'>) => next(await foldedReply($, x))) as typeof next
    const row = (x: RenderInput<'AssistantMessage'>) => drawAssistantMessage($, x, cut, 'terminal', true)
    return live.isStarted && (await hasVisuals($)) ? drawReplyImages($, e, row) : row(e)
  })
  // the one place a drawing comes from: the text around a fence never passes here
  on('ui.render', { component: 'CodeBlock' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || !live.isStarted || !(await hasVisuals($))) return next(e)
    return drawCodeBlock($, e, x => drawTextDiagram($, x, next))
  })
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => drawBackdrop($, e, next))
  on('ui.tip', async ($, e, next) => {
    if (!live.isStarted || !live.isTerminal) return next(e)
    return hidesTips(await leading($)) ? { id: null } : next(e)
  })
  // the terminal's own upsell and hint toasts; the engine's guess at the next prompt has a setting of its own
  on('ui.offer', async ($, e, next) => {
    if (!live.isStarted || !live.isTerminal) return next(e)
    return e.kind === 'suggestion' || (await showsOffers($)) ? next(e) : { isShown: false }
  })

  on('turn.start', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    if (!e.agentId) startNotes()
    await startTurn($, e)
    if (live.isTerminal) await startLine($, e).catch(() => {})
    else if (!e.agentId) {
      await clearBox($).catch(() => {})
      await startWatch($, live.turnByPerson).catch(() => {})
    }
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    await submitted($, e)
    const notes = await (live.isTerminal ? notesFor($, e) : appNotesFor($, e)).catch(() => [])
    return next(notes.length === 0 ? e : { ...e, context: [...(e.context ?? []), ...notes] })
  })

  on('tool.call', { tool: 'SendMessage' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const ran = await next(e)
    await messageSent($, e, ran)
    return ran
  })

  on('session.receive', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    await received($, e)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    // the list is no work: it is neither counted nor named to Haiku
    if (e.tool === STEPS_TOOL) return next(e)
    const call = await toolStarted($, e)
    if (!e.agentId) await (live.isTerminal ? noteLineCall($, e.tool) : watchTurn($, live.isKnowOn, e.tool)).catch(() => {})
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
    if (!live.isStarted) return next(e)
    // a panel the person opened, or a teammate's request, holds nothing up
    if (live.isTerminal) await noteLineState($, e.status === 'waiting' && e.waitingFor !== 'dialog open' && e.waitingFor !== 'worker request').catch(() => {})
    await sessionState($, e).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
    return next(e)
  })

  on('session.load', ($, e, next) => {
    if (!live.isStarted) return next(e)
    return sessionLoads($, e, () => next(e))
  })

  on('config.set', { key: 'theme' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const r = await next(e)
    if (r.deny === undefined) await newTheme($, r.value)

    return r
  })

  on('config.set', { key: 'reduceMotion' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const r = await next(e)
    if (r.deny === undefined && live.isTerminal) live.isMotionReduced = r.value === true
    return r
  })

  on('session.start', async ($, e, next) => {
    // first, as every hook that does not draw stands aside until then. No surface is a -p or SDK run, or an app that
    // attaches a moment later
    lead(e.surface === 'terminal')
    live.isStarted = true
    // before anything is drawn or sounds: over SSH the person's screen and speakers are not this computer's
    live.isRemote = live.isTerminal && Boolean((await $.env.get('SSH_CONNECTION').catch(() => undefined)) || (await $.env.get('SSH_TTY').catch(() => undefined)))
    // the window's choices before anything else: a reload starts from the defaults, and the footer and the window may
    // be drawn with them meanwhile
    resetNext()
    if (!live.isTerminal) {
      resetKnow()
      // a reload in the middle of a turn finds the app's own next-step box again
      await restoreBox($).catch(() => {})
      await settleKnow($).catch(() => {})
      await settleCount($).catch(() => {})
    }
    // a mod under a new name brings its choices and what it learnt along
    // cut off half way it may have written some, so what was read of the store is dropped then as well
    if (await moveIn($, [CLI_NAME, OLD_NAME, 'mel-progress']).catch(() => true)) forgetStored()
    await loadView($).catch(() => {})
    await startSession($)
    if (!live.isTerminal) await showBackdrop($).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`, { to: 'debug' }))
    await loadChoices($)
    if (live.isTerminal) {
      // before next: the first prompt waits for it, and so has the tool
      await syncSteps($).catch((err: unknown) => $.ui.log(`${NAME}: no steps tool (${String(err)})`, { to: 'debug' }))
      await loadShade($)
    }
    await resumeSession($)
    const rows = await $.config.list().catch(() => [])
    const theme = rows.find(row => row.key === 'theme')
    if (live.isTerminal) {
      holdTint(theme?.value)
      live.isMotionReduced = rows.find(row => row.key === 'reduceMotion')?.value === true
    } else holdAppTheme(theme?.value)
    if (await readWords($, rows)) await holdChoices($)
    if (live.isTerminal) live.isLight = tintIsLight()
    await syncModel($).catch(() => {})
    if (!live.isTerminal) await refreshContext($).catch(() => {})
    $.clock.every(1000, async () => {
      if (!live.isTerminal) await desktopSecond($)
      pruneDrawings(await everySecond($, keyOf))
      const now = await $.clock.now()
      if (live.isTerminal) {
        await terminalSecond($, now)
        await lineSecond($).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
        // nothing else draws the buttons anew where /voice came after the session's start
        if (live.isPromptButtonsOn && !live.isVoiceShown) {
          await recheckVoice($)
          if (live.isVoiceShown) await holdChoices($)
        }
      }
      // from the latest list: everySecond may have dropped a bar
      await saveNow($)
      // clocks count inside the frame, so the only timed redraw is folding finished strips away
      if (foldDue(now) && (await read($, isOpen))) await update($, tick, n => n + 1)
    })
    if (live.isTerminal) await startPasted($)
    await registerCommands($)

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    if (!live.isTerminal) {
      resetKnow()
      forgetClosed()
      await settleCount($).catch(() => {})
    }
    await sessionEnded($, e)
    return next(e)
  })

  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    // a subagent's question goes to Claude, not to the person: no sound, no waiting bar
    if (e.agentId) return next(e)
    return asked($, () => next(e))
  })

  on('tool.call', { tool: UPDATE_PLAN_TOOL }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    if (!live.isTerminal && (await keepsList($, e).catch(() => false))) {
      const refused = await refusedMove($, e).catch(() => null)
      if (refused) return refused
      await planUpdated($, e, { result: undefined })
      await pruneHeld($)
      return listAnswer($, e)
    }
    const ran = await next(e)
    await appTookList($, e, ran).catch(() => {})
    await planUpdated($, e, ran)
    await pruneHeld($)
    return ran
  })

  on('tool.call', { tool: WRAP_UP_TOOL }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const ran = live.isTerminal ? await next(e) : await guardBox($, e, () => next(e))
    await wrappedUp($, e, ran)
    await pruneHeld($)
    return ran
  })

  on('tool.call', { tool: 'TodoWrite' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const ran = await mirrorTasks($, 'TodoWrite', e, await next(e))
    await pruneHeld($)
    return ran
  })
  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const ran = await mirrorTasks($, 'TaskCreate', e, await next(e))
    await pruneHeld($)
    return ran
  })
  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const ran = await mirrorTasks($, 'TaskUpdate', e, await next(e))
    await pruneHeld($)
    return ran
  })

  on('tool.call', { tool: 'ExitPlanMode' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    // a subagent's or teammate's plan (a teammate's still goes to its lead for approval) is its own work: it never
    // takes the main loop's bar, nor plays the person's sound
    if (e.agentId) return next(e)
    const ran = await asked($, () => next(e))
    await planApproved($, ran)
    return ran
  })

  on('command.run', { command: 'better-clawd' }, ($, e, next) => {
    if (!live.isStarted) return next(e)
    return toggleBars($, () => leading($))
  })
  // folds every bar's agent strips at once, or shows them all again: the terminal outside fullscreen has no buttons
  on('command.run', { command: 'better-clawd-fold' }, ($, e, next) => {
    if (!live.isStarted) return next(e)
    return foldStrips($, () => leading($))
  })
  on('command.run', { command: 'better-clawd-autoclose' }, ($, e, next) => {
    if (!live.isStarted) return next(e)
    return toggleAutoClose($)
  })
  // the footer's ⚙ opens the same window; the terminal takes clicks only in fullscreen
  on('command.run', { command: 'better-clawd-settings' }, ($, e, next) => {
    if (!live.isStarted) return next(e)
    return showSettings($, e.args, async () => openSettings($, await windowRows($)))
  })

  // the agents, numbered as /better-clawd-agent takes them (the numbers their rows carry), and the side pane of one
  on('command.run', { command: 'better-clawd-agents' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    return { text: await agentsText($, await read($, plans)) }
  })
  on('command.run', { command: 'better-clawd-agent' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    return { text: await agentCommand($, await read($, plans), e.args) }
  })

  on('command.run', { command: 'side' }, ($, e, next) => {
    if (!live.isStarted) return next(e)
    return askAside($, e.args)
  })
  on('ui.render', { component: 'Pane', requestId: SIDE_PANE }, ($, e, next) => (e.surface === 'terminal' ? renderSide($, e) : drawSidePanel($, e)))

  // the agent's pane: follows its record while it works and after it ends
  on('ui.render', { component: 'Pane', requestId: AGENT_PANE }, async ($, e) => renderAgentPane($, e, await read($, plans), e.surface === 'terminal' ? tintShade() : await appShade($)))

  on('command.run', { command: 'better-clawd-clear' }, async ($, e, next) => {
    if (!live.isStarted) return next(e)
    dropGlides()
    return clearBars($)
  })

  on('session.measure', async ($, e, next) => {
    if (!live.isStarted || live.isTerminal) return next(e)
    await measured($, e)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: CONTEXT_PANE }, ($, e, next) => (e.surface === 'terminal' ? next(e) : drawContextPane($, e, () => appShade($))))
  on('ui.close', async ($, e, next) => {
    if (!live.isStarted || live.isTerminal) return next(e)
    const done = await next(e)
    await paneClosed($, e.id)
    // a reload of the mod closes it too, and keeps the chat
    if (e.id === SIDE_PANE && e.origin?.kind !== 'unload') await sideClosed($)
    return done
  })

  // the footer's row: sudo and the ⚙, in an app the prompt cache and the context figure too
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    return e.surface === 'terminal' ? drawTerminalFooter($, e, next) : drawDesktopFooter($, e, next, () => openSettings($, e.surface === 'desktop' ? 18 : 16))
  })

  // the settings window: rows of a title, a line on what it does and its control at the right, in the person's language
  // where the words table has it; characters in the terminal, cards in an app. The desktop builds the window anew at every
  // redraw, which an open list would not survive. Every tab is drawn again only at a choice, so the Models and Claude Code
  // tabs have lists
  on('ui.render', { component: 'Pane', requestId: SETTINGS }, async ($, e) => {
    await read($, prefs)
    const t0 = await readTuning($)
    const tab = shownTab(await read($, settingsTab), TABS[keyOf(e.surface)])
    const claude = () => claudeSections($, (key, value) => claudeChanged($, key, value))
    if (e.surface === 'terminal') {
      const sections =
        tab === 'progress' ? terminalProgress($, t0)
        // You should know is the desktop's, and so is its model
        : tab === 'models' ? modelSections($, DUTIES.filter(d => d !== 'know'))
        : tab === 'replies' ? await repliesSections($, t0)
        : tab === 'claude' ? await claude()
        : await terminalSections($)
      return drawTerminalSettings($, e, tab, sections)
    }
    const page =
      tab === 'progress' ? progressPage([...progressSections($, t0, { looks: e.surface === 'desktop' ? desktopOnlyRows($) : [], lists: [appListRow($)], still: ', a still backdrop' }, () => showBackdrop($).catch(() => {})), ...nextSections($, t0)])
      : tab === 'models' ? modelPage($, hasLists(e.surface) ? 'Same as this chat' : 'This chat', e.surface === 'desktop')
      : tab === 'claude' ? claudePage(await claude())
      : tab === 'backdrop' ? backdropPage(await backdropSections($), () => update($, settingsTab, () => 'app' as const))
      : appPage(await appSections($))
    return drawDesktopSettings($, e, tab, page)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    // read, so the window's switch redraws the buttons at once
    await read($, prefs)
    if (!live.isPromptButtonsOn) return next(e)
    await recheckVoice($)
    // the buttons float on the footer's row: they stand left of the sudo figure SessionMode draws there
    const footer = await footerCells($)
    return renderButtons($, e, e.props.maxColumns, live.isVoiceShown && (await readTuning($)).flags.voice, footer) ?? next(e)
  })

  on('ui.message', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    if (e.component === 'BesidePrompt' && live.isPromptButtonsOn) pressButton($, e.element)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'terminal') noteScreen(e.viewport)
    const { flags } = await readTuning($)
    const list = (await read($, plans)).filter(p => flags.agentsBar || p.id !== AGENTS)
    // read, so another model colours the bars at once
    live.sessionModel = await read($, mainModel)
    const profile = await profileOf($, keyOf(e.surface))
    // with the agent rows off a bar has none to draw or fold
    const rowsOf = (p: Plan, now: number) => (profile.agents ? shownAgents(p, now, stripBudget(list.length)) : null)
    const isFoldable = (p: Plan, now: number) => profile.agents && canFold(p, now, stripBudget(list.length))
    if (e.surface === 'terminal') {
      const frame = frameOf(e)
      const inside = insideOf(e, frame)
      let card: Card | null = null
      let cardRows = 0
      await cardAbove($, inside, async () => null, true, (held, columns, act) => {
        // the open row's actions take two more
        cardRows = held.items.length + 1 + (held.open ? 2 : 0)
        return (card = drawNext($, inside, held, columns, act)).rows
      })
      const hasBars = list.length > 0 && profile.bars && !e.props.hasSurvey && (await read($, isOpen))
      const small = await drawLine($, inside)
      // nearest to the prompt but for the card, which has a line of the frame between
      const now = await $.clock.now()
      const barRows = hasBars ? list.reduce((n, p) => n + 1 + (p.note && p.state !== 'running' ? 1 : 0) + (hasSection(p) ? 1 : 0) + (rowsOf(p, now)?.rows.length ?? 0), 0) : 0
      const images = await drawPasted($, inside, barRows + cardRows + (small ? 1 : 0))
      const line = small && images ? $.ui.resolve(e).Box({ flexDirection: 'column', children: [small, images] }) : (small ?? images)
      if (!hasBars) {
        dropBand()
        return drawCardAlone($, e, next, line || card ? drawRow($, e, frame, line, card) : null)
      }
      const parts = { list, line, card, frame, rowsOf, isFoldable, close: (id: string) => closeBar($, id), hasRows: profile.agents }
      return drawTerminalBand($, e, next, parts)
    }
    const card = await cardAbove($, e, () => renderNote($, e, live.isKnowOn), false, e.surface === 'desktop' ? (held, columns, act) => drawNextCard($, e, held, columns, act) : undefined)
    if (list.length === 0 || !profile.bars || e.props.hasSurvey || !(await read($, isOpen))) {
      return card ? hug($, e, await drawCardAlone($, e, next, card, e.surface === 'desktop'), false) : next(e)
    }
    return drawDesktopBand($, e, next, { list, card, rowsOf, isFoldable, close: (id: string) => closeBar($, id) })
  })

  // the draft, for the images pasted into it: a key comes as an edit, a paste, a recall and what sending leaves as a change
  on('prompt.edit', async ($, e, next) => {
    if (!live.isStarted || !live.isTerminal) return next(e)
    const box = await next(e)
    notePasted($, box.text)
    return box
  })

  on('prompt.change', ($, e, next) => {
    if (!live.isStarted || !live.isTerminal) return next(e)
    notePasted($, e.text)
    return next(e)
  })

  on('ui.render', { component: 'AbovePromptList' }, ($, e, next) => (e.surface === 'terminal' ? drawBand($, e, next) : next(e)))

  on('agent.spawn', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const started = await next(e)
    await agentSpawned($, e, started)
    return started
  })

  on('classic.PermissionRequest', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    return permissionAsked($, e, () => next(e))
  })

  // it changes nothing but the bar, so nobody is asked about it; a rule of the person's on it stands
  on('tool.check', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const said = await next(e)
    return e.tool === STEPS_TOOL && said.decision === 'ask' && !said.rule ? { ...said, decision: 'allow' as const } : said
  })

  on('tool.run', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    if (e.tool === STEPS_TOOL) {
      await takeSteps($, e).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
      await pruneHeld($)
      return { result: 'ok' }
    }
    await toolRunning($, e)
    return next(e)
  })

  on('classic.PermissionDenied', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    await permissionDenied($, e)
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (!live.isStarted) return yield* next(e)
    return yield* watchStep($, e, () => next(e), noteStep)
  })

  on('turn.complete', async ($, e, next) => {
    if (!live.isStarted) return next(e)
    const agentId = e.agentId
    if (!agentId && e.reason === 'answer') await foldNotes($, e.answer).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
    // a glide still under way lands now: frames running on would go out with the engine's end-of-turn redraw
    if (!agentId) landGlides()
    if (live.isTerminal) await endSteps($, e).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
    await endTurn($, e)
    if (live.isTerminal) await endLine($, e).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))

    const result = await next(e)
    if (!live.isTerminal && !agentId && e.reason === 'answer') await watchTurn($, live.isKnowOn).catch(() => {})
    await afterTurn($, e)
    return result
  })

  on('prompt.suggest', ($, e, next) => {
    if (!live.isStarted) return next(e)
    return suggestFirst($, e, next)
  })
}
