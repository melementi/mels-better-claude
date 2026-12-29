import type { EngineInterface } from 'claude-code'

// The app's own side panes, opened through the app's `ccd_view` tools, which its documents do not promise to mods: what
// calls this says what happens where nothing opens. No surface but the desktop asks, or a press on a phone would open the
// pane on the computer.
// The reply counts, not its flag alone: a session in no window (no `views`) opens nothing and still brings no error
export async function showPane($: EngineInterface, pane: 'plan' | 'tasks'): Promise<boolean> {
  try {
    const said = await $.mcp.call('ccd_view', 'show_pane', { pane })
    const words = JSON.stringify(said.content ?? '').replaceAll('\\', '')
    if (!said.isError && !/"views":\s*\[\]/.test(words)) return true
    $.ui.log(`${pane} pane: ${words}`, { to: 'debug' })
  } catch (err) {
    $.ui.log(`${pane} pane: ${String(err)}`, { to: 'debug' })
  }
  return false
}

// the approved plan in full, where its bar shows the steps alone
export async function openPlan($: EngineInterface) {
  if (!(await showPane($, 'plan'))) $.ui.toast('The Plan pane did not open')
}
