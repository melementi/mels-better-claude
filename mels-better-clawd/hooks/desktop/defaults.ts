// The one change the desktop makes to choices kept before
import type { EngineInterface } from 'claude-code'
import { DEFAULT_TUNING } from '../shared/tuning'
import { setTuning, tuned } from '../shared/tuned'

const LOWERED = 'sideChatLow'
const TO_AUTO = 'sideChatAuto'

// The choices are kept whole, so one kept before still names the side chat's last default, low effort: it becomes Auto,
// once. No effort was the default before that and is read as Auto (tuning.ts), but where low had been taken over already
// (LOWERED) it was picked, and stays so
export async function sideChatToAuto($: EngineInterface) {
  if ((await $.store.get(TO_AUTO)) === true) return
  if ((await $.store.get(LOWERED)) === true) {
    const { model, effort } = tuned().duties.chat
    const held = (await $.store.get('tuning')) as { v?: unknown; duties?: { chat?: { model?: unknown; effort?: unknown } } } | null | undefined
    const was = held?.duties?.chat
    if (model === 'session' && effort === 'low') await setTuning($, { duties: { chat: DEFAULT_TUNING.duties.chat } })
    else if (held?.v !== 2 && was?.model === 'session' && was.effort === 'auto') await setTuning($, { duties: { chat: { model: 'session', effort: 'session' } } })
  }
  await $.store.set(TO_AUTO, true)
}
