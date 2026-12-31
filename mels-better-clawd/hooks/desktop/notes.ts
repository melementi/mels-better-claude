// what Claude is told beside the person's prompts in the apps: "Short replies", off until it is switched on
import type { EngineInterface, Events } from 'claude-code'
import { countFor, isDue } from '../shared/due'
import { APP_REPLY_NOTE } from '../shared/reply-note'
import { isPersonsPrompt } from '../shared/prompts'
import { tuned } from '../shared/tuned'

export async function appNotesFor($: EngineInterface, e: Parameters<Events['prompt.submit']>[1]): Promise<string[]> {
  if (!isPersonsPrompt(e)) return []
  await countFor($)
  // a -p or SDK run shows its replies to a program
  const isWanted = tuned().flags.appShortReplies && (await $.session.surfaces()).length > 0
  return isDue('replies', isWanted) ? [APP_REPLY_NOTE] : []
}
