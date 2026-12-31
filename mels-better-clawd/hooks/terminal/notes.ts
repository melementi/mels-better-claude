// What Claude is told beside the person's prompts in a terminal; shared/due.ts says when.
import type { EngineInterface, Events } from 'claude-code'
import { countFor, isDue } from '../shared/due'
import { isPersonsPrompt } from '../shared/prompts'
import { tuned } from '../shared/tuned'
import { REPLY_NOTE } from '../shared/reply-note'
import { visualsNote } from './visuals'
import { NOTE, SHORT_NOTE, wantsSteps } from './steps'

export async function notesFor($: EngineInterface, e: Parameters<Events['prompt.submit']>[1]): Promise<string[]> {
  if (!isPersonsPrompt(e)) return []
  await countFor($)
  const hasSteps = await wantsSteps($)
  const visuals = await visualsNote($).catch(() => null)
  return [
    isDue('steps', hasSteps) ? NOTE : hasSteps ? SHORT_NOTE : null,
    isDue('replies', tuned().flags.shortReplies) ? REPLY_NOTE : null,
    visuals && isDue(visuals.key, true) ? visuals.text : null,
  ].filter(note => note !== null)
}
