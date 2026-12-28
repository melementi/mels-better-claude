// the computer the session runs on, and its sounds
import type { EngineInterface } from 'claude-code'
import type { PlanState } from '../../types'
import { live } from './live'
import { tuned } from './tuned'

// a Windows computer: none of the looks below is for it, and a bare program name there could find one that lies in the
// folder Claude works in, so what runs there is named by its full path
export function isWindows($: EngineInterface) {
  return /^([A-Za-z]:|\\\\)/.test($.plugin.root)
}
export async function system32($: EngineInterface, program: string) {
  const root = await $.env.get('SYSTEMROOT').catch(() => undefined)
  return `${root && /^[A-Za-z]:\\[\w\\ .-]*$/.test(root) ? root : 'C:\\Windows'}\\System32\\${program}`
}
// over SSH a notification; else the engine's player first (afplay on macOS); PowerShell where it cannot play
export function play($: EngineInterface, name: 'decision' | 'done') {
  // turned off in the settings window
  if (!live.isSoundOn || !tuned().flags[name === 'decision' ? 'chimeAsk' : 'chimeDone']) return
  // over SSH this computer's speakers are not the person's: a notification goes to their terminal instead
  if (live.isRemote) {
    void $.ui.notify(name === 'decision' ? 'Claude needs you' : 'A bar is done').catch(() => {})
    return
  }
  const file = `${$.plugin.root}/sounds/${name}.wav`.replace(/\//g, '\\')
  // the path goes in through the environment: written into the command, a quote in it (C:\Users\O'Brien) ends the string
  const viaPowerShell = async () =>
    $.process
      .run([isWindows($) ? await system32($, 'WindowsPowerShell\\v1.0\\powershell.exe') : 'powershell', '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', '(New-Object Media.SoundPlayer $env:MELS_BETTER_CLAUDE_WAV).PlaySync()'], {
        env: { MELS_BETTER_CLAUDE_WAV: file },
        timeoutMs: 5000,
      })
      .catch(() => undefined)
  // on Windows the engine's player can report success and stay silent, so the system player plays it directly
  if (isWindows($)) {
    void viaPowerShell()
    return
  }
  void $.audio.play({ asset: `sounds/${name}.wav` }).catch(viaPowerShell)
}

export function chime($: EngineInterface, prev: PlanState | undefined, next: PlanState) {
  if (next === prev) return
  if (next === 'needs_input') play($, 'decision')
  if (next === 'done') play($, 'done')
}
