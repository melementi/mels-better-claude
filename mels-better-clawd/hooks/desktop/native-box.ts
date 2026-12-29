// The app's own next-step box comes before the Next steps card. A mod cannot see that box, so the wrap_up call that fills
// it stands for it: from the moment the call is made nothing of the card is asked for or drawn until the next turn.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import { live } from '../shared/live'
import { asksInBox } from '../shared/next-card'
import { hideCard } from '../shared/suggest'

// beside live.isBoxUp, which a reload of the mod in the middle of the turn would lose
const nativeBox = atom({ plugin: 'mels-better-clawd', key: 'nativeBox' } as const, false)

type Ran = { deny?: unknown; isError?: boolean }
// a call that was refused or failed fills no box, and the app says so where it drew none for another reason
const isDrawn = (ran: Ran) => ran.deny === undefined && ran.isError !== true && !/draws no box/i.test(JSON.stringify(ran) ?? '')

async function setBox($: EngineInterface, isUp: boolean) {
  live.isBoxUp = isUp
  if ((await read($, nativeBox)) !== isUp) await update($, nativeBox, () => isUp)
}

export async function guardBox<R extends Ran>($: EngineInterface, e: { agentId?: string }, run: () => Promise<R>): Promise<R> {
  if (e.agentId || !asksInBox(e as Record<string, unknown>)) return run()
  // a box already up stays up whatever a second call says
  const wasUp = live.isBoxUp
  await setBox($, true)
  await hideCard($)
  let isUp = wasUp
  try {
    const ran = await run()
    isUp ||= isDrawn(ran)
    return ran
  } finally {
    if (!isUp) {
      live.isHandedOver = false
      await setBox($, false)
    }
  }
}

// the shared start of a turn clears live.isBoxUp
export async function clearBox($: EngineInterface) {
  await setBox($, false)
}
export async function restoreBox($: EngineInterface) {
  live.isBoxUp = (await read($, nativeBox)) === true
}
