// which of the two mods runs a session, where both are installed: the terminal mod a terminal session, the desktop mod
// every other one. `surface` is what session.start reports; null is a -p or SDK run, or an app that attaches a moment
// later
import type { RenderSurface } from 'claude-code'

export function runs(surface: RenderSurface | null, mine: 'terminal' | 'apps'): boolean {
  return (surface === 'terminal') === (mine === 'terminal')
}
