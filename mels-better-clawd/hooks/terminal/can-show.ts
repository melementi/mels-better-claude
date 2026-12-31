// Whether this terminal can show pictures, from its variables alone. Claude Code draws them by itself in kitty, Ghostty and
// (in fullscreen) iTerm2. Any other terminal with kitty's Unicode placeholders (Rio since 0.5.32) shows them once
// CLAUDE_CODE_FORCE_TERMINAL_IMAGES is set where Claude Code runs, on Windows too.
import type { EngineInterface } from 'claude-code'

import { isWindows } from '../shared/machine'
import { findTypst } from './typst'

// every variable by its name in full: the engine takes no other
async function readEnv($: EngineInterface) {
  const got = (read: () => Promise<string | undefined>) => Promise.resolve().then(read).catch(() => undefined)
  const [TERM, TERM_PROGRAM, KITTY_WINDOW_ID, TMUX, STY, SSH_CONNECTION, SSH_TTY, CLAUDE_CODE_SESSION_KIND, CLAUDE_CODE_FORCE_TERMINAL_IMAGES, IUI_FORCE, CLAUDE_CODE_IMAGE_THUMBNAILS] = await Promise.all([
    got(() => $.env.get('TERM')),
    got(() => $.env.get('TERM_PROGRAM')),
    got(() => $.env.get('KITTY_WINDOW_ID')),
    got(() => $.env.get('TMUX')),
    got(() => $.env.get('STY')),
    got(() => $.env.get('SSH_CONNECTION')),
    got(() => $.env.get('SSH_TTY')),
    got(() => $.env.get('CLAUDE_CODE_SESSION_KIND')),
    got(() => $.env.get('CLAUDE_CODE_FORCE_TERMINAL_IMAGES')),
    got(() => $.env.get('IUI_FORCE')),
    got(() => $.env.get('CLAUDE_CODE_IMAGE_THUMBNAILS')),
  ])
  const [HERDR_ENV, ITERM_PROFILE, ITERM_SESSION_ID, LC_TERMINAL, WT_SESSION, TERMINAL_EMULATOR, KONSOLE_VERSION, ALACRITTY_WINDOW_ID, VTE_VERSION] = await Promise.all([
    got(() => $.env.get('HERDR_ENV')),
    got(() => $.env.get('ITERM_PROFILE')),
    got(() => $.env.get('ITERM_SESSION_ID')),
    got(() => $.env.get('LC_TERMINAL')),
    got(() => $.env.get('WT_SESSION')),
    got(() => $.env.get('TERMINAL_EMULATOR')),
    got(() => $.env.get('KONSOLE_VERSION')),
    got(() => $.env.get('ALACRITTY_WINDOW_ID')),
    got(() => $.env.get('VTE_VERSION')),
  ])
  return {
    TERM, TERM_PROGRAM, KITTY_WINDOW_ID, TMUX, STY, SSH_CONNECTION, SSH_TTY, CLAUDE_CODE_SESSION_KIND, CLAUDE_CODE_FORCE_TERMINAL_IMAGES, IUI_FORCE, CLAUDE_CODE_IMAGE_THUMBNAILS,
    HERDR_ENV, ITERM_PROFILE, ITERM_SESSION_ID, LC_TERMINAL, WT_SESSION, TERMINAL_EMULATOR, KONSOLE_VERSION, ALACRITTY_WINDOW_ID, VTE_VERSION,
  }
}
export type TerminalEnv = Partial<Awaited<ReturnType<typeof readEnv>>>

// `why` stands beside the switch, so it is short; `help` is what to do about it, for the toast of a press
export type Unfit = { why: string; help: string }

const isSet = (v: string | undefined) => !!v && !/^(0|false|no|off)$/i.test(v.trim())
const FORCE = 'CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1'
const HELP = 'Start Claude Code in kitty, Ghostty or iTerm2 for pictures'

// the terminals known by name that show none. TERM_PROGRAM goes first: the others can be left from the terminal this one
// was started in
const PROGRAMS: Record<string, string> = { apple_terminal: 'Apple Terminal', vscode: 'The VS Code terminal', warpterminal: 'Warp', wezterm: 'WezTerm', hyper: 'Hyper', tabby: 'Tabby', rio: 'Rio' }
function nameOf(env: TerminalEnv): string | undefined {
  const program = env.TERM_PROGRAM ?? ''
  if (program) return PROGRAMS[program.toLowerCase()]
  if (env.WT_SESSION) return 'Windows Terminal'
  if (/jetbrains/i.test(env.TERMINAL_EMULATOR ?? '')) return 'The JetBrains terminal'
  if (/^alacritty/i.test(env.TERM ?? '') || env.ALACRITTY_WINDOW_ID) return 'Alacritty'
  if (/^foot/i.test(env.TERM ?? '')) return 'foot'
  if (env.KONSOLE_VERSION) return 'Konsole'
  if (env.VTE_VERSION) return 'GNOME Terminal'
  return undefined
}

// null where pictures can show. isMain: the main screen, not fullscreen
export function unfitIn(env: TerminalEnv, isWindowsHere = false, isMain = false): Unfit | null {
  const [term, program] = [env.TERM ?? '', env.TERM_PROGRAM ?? '']
  const [isForced, isTried] = [isSet(env.CLAUDE_CODE_FORCE_TERMINAL_IMAGES), isSet(env.IUI_FORCE)]
  if (env.CLAUDE_CODE_SESSION_KIND === 'bg') return isForced && isTried ? null : { why: 'Background sessions cannot show pictures', help: 'Start a session in the terminal itself for pictures' }
  if (isWindowsHere) return isForced ? null : { why: 'Pictures on Windows need Rio and one setting', help: `In Rio 0.5.32 or later, set ${FORCE} before you start Claude Code. No other Windows terminal is known to show pictures` }
  // Claude Code can in tmux 3.3 or later with two of its settings on; nothing tells here whether they are
  if (env.TMUX || env.STY || /^(tmux|screen)/i.test(term)) {
    if (isTried) return null
    const mux = env.TMUX || /^tmux/i.test(term) ? 'tmux' : 'screen'
    return { why: `No pictures inside ${mux} yet`, help: `Start Claude Code outside ${mux}, in kitty, Ghostty or iTerm2, for pictures` }
  }
  if (isForced || isTried) return null
  if (/ghostty|kitty/i.test(term)) return null
  const isRemote = !!env.SSH_CONNECTION || !!env.SSH_TTY
  if (!isRemote && (/ghostty/i.test(program) || (env.KITTY_WINDOW_ID && /^(kitty)?$/i.test(program) && !nameOf(env)))) return null
  // no TERM_PROGRAM: herdr's and iTerm2's own variables tell
  const isHerdr = program ? /^herdr$/i.test(program) : isSet(env.HERDR_ENV)
  const isITerm = program ? /^iTerm/i.test(program) : !!env.ITERM_PROFILE || !!env.ITERM_SESSION_ID || /^iTerm2$/i.test(env.LC_TERMINAL ?? '')
  if (isITerm && !isHerdr && !isRemote) return isMain ? { why: 'iTerm2 shows pictures only in fullscreen', help: 'Type /tui fullscreen for pictures' } : null
  if (isHerdr || isITerm) return { why: `${isHerdr ? 'herdr' : 'iTerm2'} needs one setting to show pictures`, help: `Set ${FORCE} on the computer that runs Claude Code, before you start it` }
  if (isRemote) return { why: 'Pictures over SSH may need one setting', help: `This terminal says it is ${term || 'unknown'}. From Rio 0.5.32 or later, set ${FORCE} on the computer that runs Claude Code, before you start it. kitty and Ghostty need no setting` }
  const name = nameOf(env)
  if (name === 'Rio') return { why: 'Rio needs one setting to show pictures', help: `With Rio 0.5.32 or later, set ${FORCE} before you start Claude Code` }
  return name ? { why: `${name} cannot show pictures`, help: HELP } : { why: 'This terminal cannot show pictures', help: HELP }
}

// the screen as last drawn: only a drawing is told of it
let isMainScreen = false
export function noteScreen(viewport: { isFullscreen?: boolean } | undefined): boolean {
  if (viewport?.isFullscreen !== undefined) isMainScreen = !viewport.isFullscreen
  return isMainScreen
}

export async function unfitHere($: EngineInterface): Promise<Unfit | null> {
  return unfitIn(await readEnv($), isWindows($), isMainScreen)
}

// Claude Code shows small pictures of the images Claude reads by itself, in fullscreen in kitty, Ghostty and iTerm2, or
// wherever its setting says so. Not of an SVG
export function hasThumbnails(env: TerminalEnv): boolean {
  if (env.CLAUDE_CODE_IMAGE_THUMBNAILS) return isSet(env.CLAUDE_CODE_IMAGE_THUMBNAILS)
  return !!env.KITTY_WINDOW_ID || /kitty|ghostty|iterm/i.test(`${env.TERM ?? ''} ${env.TERM_PROGRAM ?? ''}`)
}
export async function thumbnailsHere($: EngineInterface): Promise<boolean> {
  return hasThumbnails(await readEnv($))
}

// Typst makes the pictures of the mod's own drawings
export async function lacksTypst($: EngineInterface): Promise<Unfit | null> {
  if (await findTypst($)) return null
  const how = isWindows($) ? 'winget install Typst.Typst' : 'brew install typst, cargo install typst-cli, or a release from github.com/typst/typst'
  return { why: 'Typst is not installed', help: `Drawings need Typst on the computer that runs Claude Code: ${how}` }
}

// why the mod's own drawings cannot show here, null where they can
export async function unfitToDraw($: EngineInterface): Promise<Unfit | null> {
  return (await unfitHere($)) ?? lacksTypst($)
}
