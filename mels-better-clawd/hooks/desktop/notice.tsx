// The one thing this mod draws in a terminal once the terminal bars are in a mod of their own: a row that says so, with
// a button that installs it. It needs nothing the running mod sets up: a few `$` calls of its own, else next(e).
import type { CommandRunInput, EngineInterface, Next, RenderElement, RenderInput, RenderSurface } from 'claude-code'

import { installPlugin } from '../shared/install'
import { hasContent } from '../shared/redraw'

const CLI = 'mels-better-clawd-cli'
const ID = `${CLI}@mel-mods`
// stored, so Not now holds in every later session
const OFF = 'noticeOff'

type Install = { step: 'none' | 'busy' | 'done' } | { step: 'failed'; why: string }
let install: Install = { step: 'none' }
// The terminal mod registers /better-clawd during its own session.start, which may not be over when this mod's row is
// first drawn: the row waits for the start. A reload gives session.start again
let isStarted = false
// seen once, the terminal mod is taken to be there until this mod reloads: when it alone reloads (an option was set),
// its /better-clawd is gone for a moment, and a row drawn then would stay
let hasSeenCli = false
// another plugin may hold the name: what is typed then is that plugin's
let hasCommand = false

export async function noticeStarted($: EngineInterface) {
  hasSeenCli = await hasCli($)
  isStarted = true
  $.ui.invalidate('ui.render')
}

// /better-clawd is the terminal mod's own once it is installed and on; /progress in a version from before the new names
async function hasCli($: EngineInterface) {
  return Promise.resolve()
    .then(() => $.command.list())
    // the name may come with its marketplace (name@marketplace)
    .then(list => list.some(c => (c.name === 'better-clawd' || c.name === 'progress') && c.plugin?.split('@')[0] === CLI))
    .catch(() => false)
}

async function isOff($: EngineInterface) {
  return Promise.resolve()
    .then(() => $.store.get(OFF))
    .then(v => v === true)
    .catch(() => false)
}

// the one command this mod has in a terminal
export async function registerNotice($: EngineInterface, surface: RenderSurface | null) {
  if (surface !== 'terminal') return
  // a name another plugin holds refuses it: the rest of the session's start goes on
  const command = { name: 'better-clawd-cli', description: `Install ${CLI}, the bars for the terminal`, argumentHint: '[hide|show]' }
  hasCommand = await Promise.resolve()
    .then(() => $.command.register({ ...command, aliases: ['mel-cli'] }))
    // the name before this one is another plugin's: without it
    .catch(() => $.command.register(command))
    .then(() => true)
    .catch(() => false)
}

// /better-clawd-cli installs the terminal mod, on every system and where the row's buttons cannot be clicked. hide and show are
// for the row
export async function runCliCommand($: EngineInterface, e: CommandRunInput, next: Next<'command.run'>) {
  if (!hasCommand) return next(e)
  const word = e.args.trim().toLowerCase()
  if (word !== '' && word !== 'hide' && word !== 'show') return { text: `/better-clawd-cli installs ${CLI}. /better-clawd-cli hide hides the row about it, /better-clawd-cli show brings it back.` }
  if (await hasCli($)) {
    hasSeenCli = true
    return { text: `${CLI} is installed.` }
  }
  // it was there and is gone: an install before that says nothing now, and the row may show again
  if (hasSeenCli && install.step !== 'busy') install = { step: 'none' }
  hasSeenCli = false
  if (word === '') return { text: await installCli($) }
  if (word === 'hide') await $.store.set(OFF, true)
  else await $.store.delete(OFF)
  $.ui.invalidate('ui.render')
  return { text: word === 'hide' ? `The row about ${CLI} is hidden. /better-clawd-cli show brings it back.` : `The row about ${CLI} is shown above the prompt. /better-clawd-cli hide hides it.` }
}

// from the button or the command, one at a time; the answer is the command's
async function installCli($: EngineInterface): Promise<string> {
  if (install.step === 'busy') return `${CLI} is being installed.`
  if (install.step !== 'done') {
    install = { step: 'busy' }
    $.ui.invalidate('ui.render')
    const why = await installPlugin($, ID)
    install = why === null ? { step: 'done' } : { step: 'failed', why }
    $.ui.invalidate('ui.render')
    if (why !== null) return `${CLI} was not installed: ${why}`
  }
  return `${CLI} is installed. Type /reload-plugins to start it.`
}

async function pressNotNow($: EngineInterface) {
  await $.store.set(OFF, true)
  $.ui.invalidate('ui.render')
}

export async function renderNotice<E extends RenderInput<'AbovePrompt'>>($: EngineInterface, e: E, next: (e: E) => Promise<RenderElement>) {
  if (e.surface !== 'terminal' || !isStarted || hasSeenCli || e.props.hasSurvey || (await isOff($))) return next(e)
  if ((hasSeenCli = await hasCli($))) return next(e)
  const { Box, Text, Button } = $.ui.resolve(e)
  // a click reaches a Button in fullscreen alone
  const hasClicks = e.viewport?.isFullscreen === true
  const row = (
    <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
      <Text wrap="wrap">Terminal bars are now their own mod: {CLI}</Text>
      {install.step === 'done' ? (
        <Text wrap="wrap">Installed. Type /reload-plugins</Text>
      ) : !hasClicks ? (
        <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
          <Text wrap="wrap">{install.step === 'busy' ? 'Installing…' : 'To install, type: /better-clawd-cli'}</Text>
          <Text wrap="wrap">/better-clawd-cli hide hides this row</Text>
        </Box>
      ) : (
        <Box flexDirection="row" gap={2}>
          <Button key="better-clawd-cli-install" label={install.step === 'busy' ? 'Installing…' : 'Install'} onPress={async () => void (await installCli($))} />
          <Button key="better-clawd-cli-notnow" label="Not now" onPress={() => pressNotNow($)} />
        </Box>
      )}
      {install.step === 'failed' ? <Text wrap="wrap">Not installed: {install.why}</Text> : null}
    </Box>
  )
  const under = await next(e)
  return under ? (
    <Box flexDirection="column" gap={hasContent(under) ? 1 : 0}>
      {row}
      {under}
    </Box>
  ) : (
    row
  )
}
