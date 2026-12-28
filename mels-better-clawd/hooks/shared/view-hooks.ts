import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput, Next, TurnStepResult } from 'claude-code'

import { asView, foldable, hidesResult, hidesUse, profileOf, readStored, holdStored, VIEW } from './view'
import type { ViewPrefs, ViewProfile } from '../../types'

// The keeping of the display profiles (view.ts), and what hides calls and folds notes in the conversation.

type Key = 'terminal' | 'app'

const FOLDED_KEPT = 400

const view = atom({ plugin: 'mels-better-clawd', key: 'view' } as const, null as ViewPrefs | null)
const folded = atom({ plugin: 'mels-better-clawd', key: 'folded' } as const, [] as string[])
// the ctrl+o transcript is on screen: folded notes show there too
const expanded = atom({ plugin: 'mels-better-clawd', key: 'expanded' } as const, false)

export async function loadView($: EngineInterface) {
  // the session's own first: a reload of the mod finds it there even when the store cannot keep it
  if ((await read($, view)) !== null) return
  const kept = await readStored($)
  await update($, view, () => kept)
}
// the one change laid over what the store holds by now, so a choice made in another open session is not taken back
export async function keep($: EngineInterface, whole: ViewPrefs, change: (held: ViewPrefs) => ViewPrefs) {
  await Promise.resolve()
    .then(async () => {
      const held = await $.store.get(VIEW).catch(() => undefined)
      await $.store.set(VIEW, held === undefined ? whole : change(asView(held)))
    })
    .catch(() => {})
}

export async function setProfile($: EngineInterface, key: 'terminal' | 'app', change: Partial<ViewProfile>) {
  const kept = await readStored($)
  let next = kept
  await update($, view, held => {
    const all = held ?? kept
    next = { ...all, [key]: { ...all[key], ...change } }
    return next
  })
  if (change.tips !== undefined) $.ui.invalidate('ui.offer')
  // a /clear or a /resume wipes the session's own copy: what is read then is the choice made now, not the one at load
  holdStored(next)
  await keep($, next, held => ({ ...held, [key]: { ...held[key], ...change } }))
}


// this turn's step texts written on the way to the answer, and the messages drawn meanwhile (row id to text)
const notes = new Set<string>()
const drawn = new Map<string, string>()

// The main thread's turn, called from register.tsx's turn hooks (an event takes one hook without a matcher)
export function startNotes() {
  notes.clear()
  drawn.clear()
}

// a step that calls tools was on its way; the last one, with none, is the answer
export function noteStep(blocks: ReadonlyMap<number, string>, result: TurnStepResult) {
  if (result.toolUses.length > 0) for (const text of blocks.values()) if (text.trim() !== '') notes.add(text.trim())
}

export async function foldNotes($: EngineInterface, answer: string) {
  const gone = foldable(drawn, notes, answer)
  if (gone.length === 0) return
  const list = [...new Set([...(await read($, folded)), ...gone])].slice(-FOLDED_KEPT)
  // kept with the conversation, so a resumed one folds the same rows
  await $.state.set({ plugin: 'mels-better-clawd', key: 'folded' } as const, list, { lasts: 'transcript' })
}

export async function drawToolUse($: EngineInterface, e: RenderInput<'ToolUse'>, next: Next<'ui.render', RenderInput<'ToolUse'>>, key: Key) {
  if (!hidesUse(await profileOf($, key), e.props)) return next(e)
  return $.ui.resolve(e).Box({})
}

export async function drawToolResult($: EngineInterface, e: RenderInput<'ToolResult'>, next: Next<'ui.render', RenderInput<'ToolResult'>>, key: Key) {
  if (!hidesResult(await profileOf($, key), e.props)) return next(e)
  return $.ui.resolve(e).Box({})
}

export async function drawToolGroup($: EngineInterface, e: RenderInput<'ToolGroup'>, next: Next<'ui.render', RenderInput<'ToolGroup'>>, key: Key) {
  const p = await profileOf($, key)
  // an interrupted call is never hidden, nor is a group that holds more than calls
  const isNews = e.props.isCallsOnly === false || e.props.calls?.some(c => c.isInterrupted || (p.failed && c.isErrored))
  if (p.tools !== 'hidden' || e.props.isExpanded || isNews) return next(e)
  return $.ui.resolve(e).Box({})
}

export async function drawUserMessage($: EngineInterface, e: RenderInput<'UserMessage'>, next: Next<'ui.render', RenderInput<'UserMessage'>>, key: Key) {
  const p = await profileOf($, key)
  if (p.notices || e.props.isExpanded || e.props.origin.kind !== 'task-notification') return next(e)
  return $.ui.resolve(e).Box({})
}

// followsExpanded: the screen has the ctrl+o transcript, where folded notes show
export async function drawAssistantMessage($: EngineInterface, e: RenderInput<'AssistantMessage'>, next: Next<'ui.render', RenderInput<'AssistantMessage'>>, key: Key, followsExpanded: boolean) {
  drawn.set(e.requestId, e.props.text)
  const p = await profileOf($, key)
  if (p.notes || (followsExpanded && (await read($, expanded)))) return next(e)
  if (!(await read($, folded)).includes(e.requestId)) return next(e)
  return $.ui.resolve(e).Box({})
}
