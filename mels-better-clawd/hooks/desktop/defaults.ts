// The desktop's own defaults, where they differ from the shared ones, and the one change they make to choices kept before
import type { EngineInterface } from 'claude-code'
import { DEFAULT_TUNING } from '../shared/tuning'
import { setTuning, tuned } from '../shared/tuned'
import type { Tuning } from '../../types'

export const DESKTOP_TUNING: Tuning = { ...DEFAULT_TUNING, duties: { ...DEFAULT_TUNING.duties, chat: { model: 'session', effort: 'low' } } }

const LOWERED = 'sideChatLow'

// The choices are kept whole, so one kept before still names the side chat's old default, Auto. It is taken over once; an
// Auto picked after that, and any other model or effort, stands
export async function lowerSideChat($: EngineInterface) {
  if ((await $.store.get(LOWERED)) === true) return
  const { model, effort } = tuned().duties.chat
  if (model === 'session' && effort === 'auto') await setTuning($, { duties: { chat: DESKTOP_TUNING.duties.chat } })
  await $.store.set(LOWERED, true)
}
