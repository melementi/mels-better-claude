// next steps: the card's state, its buttons and the fork that fills it
import { atom, update, read } from 'claude-code'
import type { EngineInterface, RenderElement } from 'claude-code'
import { resetFork, renderCard, fetchSuggestions } from './next-card'
import type { Card, CardActions } from './next-card'
import { resetSide } from './side-chat'
import { clearNotes } from './scout'
import { tuned } from './tuned'
import { live } from './live'
import type { NextStepsCard } from './state'

const nextSteps = atom({ plugin: 'mels-better-clawd', key: 'nextSteps' } as const, null as NextStepsCard | null)

// the card as the band draws it, and what its buttons change
export function cardFor($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], card: NonNullable<Awaited<ReturnType<typeof readCard>>>, isWordsOnly: boolean, draw?: (card: Card, columns: number, act: CardActions) => RenderElement) {
  const columns = Math.max(1, ('props' in e ? (e.props as { bodyColumns?: number }).bodyColumns : 0) || 100)
  const act: CardActions = {
    away: () => hideCard($),
    drop: text => update($, nextSteps, held => {
      const items = held?.items.filter(x => x.text !== text) ?? []
      return held && items.length > 0 ? { ...held, items, open: undefined } : null
    }),
    toggle: text => update($, nextSteps, held => (held ? { ...held, open: held.open === text ? undefined : text } : held)),
    more: () => otherIdeas($),
  }
  return draw ? draw(card, columns, act) : renderCard($, e, card, columns, act, isWordsOnly)
}

const readCard = ($: EngineInterface) => read($, nextSteps)

// the card goes, and with it a request for other ideas
export async function hideCard($: EngineInterface) {
  resetFork()
  if ((await read($, nextSteps)) !== null) await update($, nextSteps, () => null)
}

// the answer the card is about, and what was offered for it so far: Other ideas asks again without them
let lastAnswer = ''
let offered: string[] = []

async function otherIdeas($: EngineInterface) {
  const held = await read($, nextSteps)
  if (!held || held.isBusy) return
  const seq = live.turnSeq
  await update($, nextSteps, x => (x ? { ...x, isBusy: true } : x))
  const items = await fetchSuggestions($, { answer: lastAnswer, isHandedOver: false, mode: live.nextStepsMode, minChars: 0, withSkills: live.isSuggestingSkills, avoid: offered })
  // a new turn, or the card put away meanwhile
  if (seq !== live.turnSeq || (await read($, nextSteps)) === null) return
  offered = [...offered, ...items.map(x => x.text)]
  await update($, nextSteps, x => (x ? { ...x, items: items.length > 0 ? items : x.items, isBusy: false, open: undefined } : x))
  if (items.length === 0) $.ui.toast('No other ideas for now')
}

// the per-turn state of next steps starts over with the session (register.tsx resets You should know's with it); turnSeq moves on so a fork still out is dropped
export function resetNext() {
  live.isHandedOver = false
  live.isBoxUp = false
  live.submitByPerson = true
  live.turnByPerson = true
  live.turnSeq++
  resetFork()
  resetSide()
  clearNotes()
}

// one fork for a turn that ended on the main thread, kept off the turn's own end: nothing here waits for it
// seq, wasHandedOver and session are read in the hook at the turn's end, not here a moment later
export async function suggestNext($: EngineInterface, answer: string, turnId: string, seq: number, wasHandedOver: boolean, session: string) {
  const items = await fetchSuggestions($, { answer, isHandedOver: wasHandedOver, mode: live.nextStepsMode, minChars: live.minAnswerChars, withSkills: live.isSuggestingSkills })
  // the person already began another turn: the suggestions are for one that is over
  if (items.length === 0 || seq !== live.turnSeq || live.isBoxUp || live.nextStepsMode === 'off') return
  // a /clear or a session switch meanwhile: these suggestions belong to the old session
  if ((await $.session.id().catch(() => '')) !== session) return
  // the wait above may have let a turn or the app's own box in
  if (seq !== live.turnSeq || live.isBoxUp) return
  lastAnswer = answer
  offered = items.map(x => x.text)
  await update($, nextSteps, () => ({ items, turnId }))
  if (tuned().flags.nextGhost && seq === live.turnSeq && !live.isBoxUp) await $.prompt.suggest({ text: items[0]!.text }).catch(() => {})
}

// while the card is up its first row is also the box's dim suggestion: the engine's own guess after the turn gives way
export async function suggestFirst<E extends { text: string; origin: { kind: string } }, R>($: EngineInterface, e: E, next: (e: E) => R | Promise<R>): Promise<R> {
  const shown = await read($, nextSteps)
  const first = shown?.items[0]?.text
  // only the engine's own guess gives way; another plugin's deliberate suggestion and ours stay
  if (!first || live.isBoxUp || !tuned().flags.nextGhost || e.origin.kind !== 'suggestion') return next(e)
  return next({ ...e, text: first })
}
