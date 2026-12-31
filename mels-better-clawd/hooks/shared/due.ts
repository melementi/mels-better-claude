// Which notes go with a prompt of the person: whole with the first prompt a note applies to and every tenth after it, as a
// compaction drops it and nothing tells of one (Claude Code skips session.compact on a managed computer, as it does a
// mod's part of the system prompt)
import type { EngineInterface } from 'claude-code'

const EVERY = 10
const sent = new Map<string, number>()
let session = ''

// a new session starts over
export async function countFor($: EngineInterface) {
  const id = await $.session.id()
  if (id === session) return
  session = id
  sent.clear()
}

// a note not wanted now starts over when it is again
export function isDue(key: string, isWanted: boolean) {
  const n = sent.get(key) ?? 0
  if (isWanted) sent.set(key, n + 1)
  else sent.delete(key)
  return isWanted && n % EVERY === 0
}
