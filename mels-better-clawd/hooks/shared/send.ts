import type { EngineInterface } from 'claude-code'

// one text as the person's own message, or as the command it names; why it was not sent, '' once it was
export async function sendText($: EngineInterface, text: string, command: string | null, args: string): Promise<string> {
  let why = ''
  try {
    if (command !== null) await $.command.run({ command, args })
    else {
      const r = await $.prompt.submit({ text, asUser: true })
      if (r && 'drop' in r && r.drop !== undefined) why = String(r.drop) || 'dropped'
    }
  } catch (err) {
    why = err instanceof Error ? err.message : String(err)
    $.ui.log(`send: ${why}`)
  }
  return why
}
