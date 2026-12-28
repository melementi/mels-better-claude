// Adding a plugin with Claude Code's own `claude plugin` command.
import type { EngineInterface } from 'claude-code'

import { heldIn } from './move-in'

// what `claude plugin ... --json` says went wrong, on one short line
export function whyNot(r: { stdout: string; stderr: string }): string {
  const last = r.stdout.trim().split('\n').at(-1) ?? ''
  const said = Object.fromEntries(heldIn(last))
  const text = [said.message, said.error, r.stderr, r.stdout].find((t): t is string => typeof t === 'string' && t.trim() !== '') ?? 'no reason given'
  return text.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 160)
}

// installs it, and turns on again one that is there but off. null when done, else why not
export async function installPlugin($: EngineInterface, id: string): Promise<string | null> {
  // the program this session runs, so it is added where this session reads its plugins
  const own = await $.env.get('CLAUDE_CODE_EXECPATH').catch(() => undefined)
  // by its bare name Windows may look in the folder it is run from first: the mod's own, never the open project
  const [claude, where] = own ? [own, {}] : ['claude', { cwd: $.plugin.root }]
  try {
    const r = await $.process.run([claude, 'plugin', 'install', id, '--json'], { timeoutMs: 300_000, ...where })
    return r.exitCode === 0 ? null : whyNot(r)
  } catch (err) {
    return whyNot({ stdout: '', stderr: err instanceof Error ? err.message : String(err) })
  }
}
