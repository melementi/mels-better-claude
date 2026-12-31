import type { Events } from 'claude-code'
import { isPersons } from './events'

// only the person's own prompts that start a turn get a note
export const isPersonsPrompt = (e: Parameters<Events['prompt.submit']>[1]) =>
  !e.command && !e.isMeta && e.turnId === undefined && (e.text ?? '').trim() !== '' && isPersons(e.origin as { kind: string; name?: string })
