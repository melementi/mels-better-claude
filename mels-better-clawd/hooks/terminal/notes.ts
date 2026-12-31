// What Claude is told beside the person's prompts. Each note goes whole with the first prompt it applies to and every tenth
// after it: a compaction drops it, and nothing tells of one (Claude Code skips session.compact on a managed computer, as it
// does a mod's part of the system prompt).
import type { EngineInterface, Events } from 'claude-code'
import { tuned } from '../shared/tuned'
import { REPLY_NOTE } from './reply-note'
import { visualsNote } from './visuals'
import { NOTE, SHORT_NOTE, isPersonsPrompt, wantsSteps } from './steps'

const EVERY = 10
const sent = new Map<string, number>()
let session = ''

export async function notesFor($: EngineInterface, e: Parameters<Events['prompt.submit']>[1]): Promise<string[]> {
  if (!isPersonsPrompt(e)) return []
  const id = await $.session.id()
  if (id !== session) {
    session = id
    sent.clear()
  }
  // a note not wanted now starts over when it is again
  const due = (key: string, isWanted: boolean) => {
    const n = sent.get(key) ?? 0
    if (isWanted) sent.set(key, n + 1)
    else sent.delete(key)
    return isWanted && n % EVERY === 0
  }
  const hasSteps = await wantsSteps($)
  const visuals = await visualsNote($).catch(() => null)
  return [
    due('steps', hasSteps) ? NOTE : hasSteps ? SHORT_NOTE : null,
    due('replies', tuned().flags.shortReplies) ? REPLY_NOTE : null,
    visuals && due(visuals.key, true) ? visuals.text : null,
  ].filter(note => note !== null)
}
