import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

// the row a terminal with only the desktop mod gets (hooks/desktop/notice.tsx)

const SAYS = 'Terminal bars are now their own mod: mels-better-clawd-cli'
const ID = 'mels-better-clawd-cli@mel-mods'

let kept = new Map<string, unknown>()
let commands: { name: string; plugin?: string }[] = []
let registered: string[] = []
let described = ''
let isUnder = false
let isNameTaken = false
let isOldNameTaken = false
let ran: string[][] = []
let answers: (() => Promise<{ exitCode: number; stdout: string; stderr: string }>)[] = []

function engine(on: On, store: Record<string, unknown> = {}) {
  kept = new Map(Object.entries(store))
  commands = []
  registered = []
  described = ''
  isUnder = false
  isNameTaken = false
  isOldNameTaken = false
  ran = []
  answers = []
  mock.env(on, {})
  mock.clock(on, { now: 1_000_000 })
  on('store.get', (_, e) => ({ value: kept.get((e as { key: string }).key) as never }))
  on('store.set', (_, e) => {
    const { key, value } = e as { key: string; value: unknown }
    kept.set(key, value)
    return { value: undefined } as never
  })
  on('store.delete', (_, e) => {
    kept.delete((e as { key: string }).key)
    return { value: undefined } as never
  })
  on('store.keys', () => ({ value: [...kept.keys()] }))
  on('command.list', () => ({ value: commands.map(c => ({ description: '', source: 'plugin', ...c })) as never }))
  on('command.register', (_, e) => {
    const { name, description } = e as { name: string; description: string }
    if (isNameTaken && name === 'better-clawd-cli') throw new Error('the name is taken')
    if (isOldNameTaken && (e as { aliases?: string[] }).aliases?.includes('mel-cli')) throw new Error('the name is taken')
    registered.push(name)
    described = description.toLowerCase()
    return { value: { command: 'x' } }
  })
  on('process.run', (_, e) => {
    const argv = (e as { argv: string[] }).argv
    if (!argv.includes('plugin')) return { value: { exitCode: 1, stdout: '', stderr: '' } } as never
    ran.push(argv)
    const answer = answers.shift() ?? (async () => ({ exitCode: 0, stdout: '{"ok":true}\n', stderr: '' }))
    return answer().then(value => ({ value })) as never
  })
  on('tool.list', () => ({ value: [] }))
  on('config.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.log', () => ({ value: undefined }) as never)
  // what stands beneath the mod's row
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    return isUnder ? (
      <Box>
        <Text>under the row</Text>
      </Box>
    ) : (
      <Box />
    )
  })
  on('command.run', () => ({ text: '' }))
}

const start = ($: Engine, surface: 'terminal' | 'desktop' = 'terminal') => $.session.start({ cwd: '/', surface, isInteractive: true } as never)
const band = ($: Engine, { surface = 'terminal', columns = 100, isFullscreen = true, hasSurvey = false }: { surface?: 'terminal' | 'desktop' | 'mobile'; columns?: number; isFullscreen?: boolean; hasSurvey?: boolean } = {}) =>
  $.ui.mount({ plugin: 'mels-better-clawd', surface, component: 'AbovePrompt', props: { hasSurvey, isCollapsed: false, isWorking: false, maxRows: 40, bodyColumns: columns }, viewport: { columns, rows: 40, isFullscreen } } as never)
type Ui = Awaited<ReturnType<typeof band>>
const words = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map(t => String(t.text ?? '')).join('\n')
const cliCommand = async ($: Engine, args = '') => ((await $.command.run({ command: 'better-clawd-cli', args } as never)) as { text?: string }).text
const buttons = async (ui: Ui) => (await ui.findAll({ type: 'Button' })).map(b => String(b.props?.label))
async function shown($: Engine, more: Parameters<typeof band>[1] = {}) {
  const ui = await band($, more)
  const said = await words(ui)
  await ui.unmount()
  return said
}

test('a terminal without the terminal mod gets one row with Install and Not now', async ($, on) => {
  engine(on)
  await start($)
  const ui = await band($)
  expect(await words(ui)).toBe(SAYS)
  expect(await buttons(ui)).toEqual(['Install', 'Not now'])
  await ui.unmount()
  expect(ran).toEqual([])
  expect([...kept.keys()]).not.toContain('noticeOff')
})

test('the desktop app and mobile do not get it, nor a survey', async ($, on) => {
  engine(on)
  await start($, 'desktop')
  for (const surface of ['desktop', 'mobile'] as const) expect(await shown($, { surface })).not.toContain(SAYS)
  expect(await shown($, { hasSurvey: true })).not.toContain(SAYS)
  expect(registered).not.toContain('better-clawd-cli')
})

test('no row when /better-clawd belongs to the terminal mod, one when it is another plugin\'s', async ($, on) => {
  engine(on)
  await start($)
  commands = [{ name: 'better-clawd', plugin: 'mels-better-clawd' }]
  expect(await shown($)).toContain(SAYS)
  commands = [{ name: 'better-clawd', plugin: 'mels-better-clawd-cli' }]
  expect(await shown($)).not.toContain(SAYS)
})

test('installed during the session, the row ends and stays away while the terminal mod reloads; taken away, /better-clawd-cli installs it anew', async ($, on) => {
  engine(on)
  await start($)
  const ui = await band($)
  await ui.press({ key: 'better-clawd-cli-install' })
  expect(await words(ui)).toContain('Installed. Type /reload-plugins')
  await ui.unmount()
  commands = [{ name: 'better-clawd', plugin: 'mels-better-clawd-cli' }]
  expect(await shown($)).not.toContain(SAYS)
  commands = []
  expect(await shown($)).not.toContain(SAYS)
  expect(await cliCommand($, 'show')).toContain('is shown')
  expect(await shown($)).toBe(SAYS)
  expect(await cliCommand($)).toContain('Type /reload-plugins')
  expect(ran).toHaveLength(2)
})

test('the engine may name the plugin with its marketplace', async ($, on) => {
  engine(on)
  await start($)
  commands = [{ name: 'better-clawd', plugin: 'mels-better-clawd-cli@mel-mods' }]
  expect(await shown($)).not.toContain(SAYS)
})

test('no row before the session start is over, as the terminal mod registers /better-clawd during its own', async ($, on) => {
  engine(on)
  expect(await shown($)).not.toContain(SAYS)
  await start($)
  expect(await shown($)).toContain(SAYS)
})

test('what stands under the row is kept below it, a line apart', async ($, on) => {
  engine(on)
  isUnder = true
  await start($)
  const ui = await band($)
  expect(await words(ui)).toBe(`${SAYS}\nunder the row`)
  expect((await ui.findAll({ type: 'Box' })).some(b => b.props?.gap === 1 && b.props?.flexDirection === 'column')).toBe(true)
  await ui.unmount()
})

test('/better-clawd-cli installs the terminal mod, in fullscreen or not, and the row says so', async ($, on) => {
  engine(on)
  await start($)
  expect(described).toContain('install')
  expect(await cliCommand($)).toBe('mels-better-clawd-cli is installed. Type /reload-plugins to start it.')
  expect(ran.map(a => a.slice(1))).toEqual([['plugin', 'install', ID, '--json']])
  expect(await shown($, { isFullscreen: false })).toBe(`${SAYS}\nInstalled. Type /reload-plugins`)
  // typed again before the reload: nothing more to install
  expect(await cliCommand($)).toContain('Type /reload-plugins')
  expect(ran).toHaveLength(1)
  expect(kept.has('noticeOff')).toBe(false)
})

test('/better-clawd-cli says why it could not install, and can be typed again', async ($, on) => {
  engine(on)
  await start($)
  answers.push(async () => ({ exitCode: 1, stdout: '{"ok":false,"message":"no network"}\n', stderr: '' }))
  expect(await cliCommand($)).toBe('mels-better-clawd-cli was not installed: no network')
  expect(await shown($, { isFullscreen: false })).toContain('Not installed: no network')
  expect(await cliCommand($)).toContain('Type /reload-plugins')
  expect(ran).toHaveLength(2)
})

test('/better-clawd-cli typed while the button installs starts no second install', async ($, on) => {
  engine(on)
  await start($)
  let release = () => {}
  answers.push(() => new Promise(r => (release = () => r({ exitCode: 0, stdout: '{"ok":true}\n', stderr: '' }))))
  const ui = await band($)
  const first = ui.press({ key: 'better-clawd-cli-install' })
  await new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, n: number) => void }).setTimeout(r, 20))
  expect(await cliCommand($)).toBe('mels-better-clawd-cli is being installed.')
  expect(await shown($, { isFullscreen: false })).toContain('Installing…')
  release()
  await first
  expect(ran).toHaveLength(1)
  await ui.unmount()
})

test('a /better-clawd-cli that is another plugin\'s installs nothing', async ($, on) => {
  engine(on)
  isNameTaken = true
  await start($)
  expect(await cliCommand($)).toBe('')
  expect(ran).toEqual([])
})

test('the command is there without its old name where another plugin holds that', async ($, on) => {
  engine(on)
  isOldNameTaken = true
  await start($)
  expect(registered).toContain('better-clawd-cli')
  expect(await cliCommand($, 'hide')).toContain('is hidden')
})

test('/better-clawd-cli hide and show are for the row and install nothing; another word is explained', async ($, on) => {
  engine(on)
  await start($)
  expect(await cliCommand($, 'hide')).toBe('The row about mels-better-clawd-cli is hidden. /better-clawd-cli show brings it back.')
  expect(kept.get('noticeOff')).toBe(true)
  expect(await shown($, { isFullscreen: false })).not.toContain(SAYS)
  expect(await cliCommand($, 'hide')).toContain('is hidden')
  expect(await cliCommand($, ' Show ')).toBe('The row about mels-better-clawd-cli is shown above the prompt. /better-clawd-cli hide hides it.')
  expect(await shown($, { isFullscreen: false })).toContain('/better-clawd-cli hide hides this row')
  expect(await cliCommand($, 'remove')).toContain('/better-clawd-cli installs mels-better-clawd-cli.')
  expect(ran).toEqual([])
})

test('Not now hides it for good and /better-clawd-cli show brings it back', async ($, on) => {
  engine(on)
  await start($)
  expect(registered).toContain('better-clawd-cli')
  const ui = await band($)
  await ui.press({ key: 'better-clawd-cli-notnow' })
  expect(await words(ui)).not.toContain(SAYS)
  await ui.unmount()
  expect(kept.get('noticeOff')).toBe(true)
  await start($)
  expect(await shown($)).not.toContain(SAYS)
  expect(await cliCommand($, 'show')).toContain('is shown')
  expect(kept.has('noticeOff')).toBe(false)
  expect(await shown($)).toContain(SAYS)
})

test('/better-clawd-cli says so when the terminal mod is installed', async ($, on) => {
  engine(on)
  await start($)
  commands = [{ name: 'better-clawd', plugin: 'mels-better-clawd-cli' }]
  expect(await cliCommand($)).toBe('mels-better-clawd-cli is installed.')
  expect(ran).toEqual([])
})

test('at 40 columns nothing is cut', async ($, on) => {
  engine(on)
  await start($)
  const ui = await band($, { columns: 40 })
  const texts = await ui.findAll({ type: 'Text' })
  expect(texts.map(t => String(t.text))).toEqual([SAYS])
  for (const t of texts) expect(String(t.props?.wrap ?? 'wrap')).toBe('wrap')
  expect(await buttons(ui)).toEqual(['Install', 'Not now'])
  expect((await ui.findAll({ type: 'Box' })).some(b => b.props?.flexWrap === 'wrap')).toBe(true)
  await ui.unmount()
})

test('outside fullscreen the row names the command to type', async ($, on) => {
  engine(on)
  await start($)
  const ui = await band($, { isFullscreen: false })
  expect(await words(ui)).toBe(`${SAYS}\nTo install, type: /better-clawd-cli\n/better-clawd-cli hide hides this row`)
  expect(await buttons(ui)).toEqual([])
  await ui.unmount()
  expect(ran).toEqual([])
})

test('drawing the row installs nothing, a press does; a failure shows why and the button works again', async ($, on) => {
  engine(on)
  await start($)
  answers.push(async () => ({ exitCode: 1, stdout: '{"ok":false,"message":"no network"}\n', stderr: '' }))
  const ui = await band($)
  expect(ran).toEqual([])
  await ui.press({ key: 'better-clawd-cli-install' })
  expect(ran.map(a => a.slice(1))).toEqual([['plugin', 'install', ID, '--json']])
  expect(await words(ui)).toContain('Not installed: no network')
  expect(await buttons(ui)).toEqual(['Install', 'Not now'])
  await ui.press({ key: 'better-clawd-cli-install' })
  expect(ran).toHaveLength(2)
  expect(await words(ui)).toContain('Installed. Type /reload-plugins')
  expect(await words(ui)).not.toContain('Not installed')
  expect(await buttons(ui)).toEqual([])
  await ui.unmount()
})

test('a second press while it runs does nothing', async ($, on) => {
  engine(on)
  await start($)
  let release = () => {}
  answers.push(() => new Promise(r => (release = () => r({ exitCode: 0, stdout: '{"ok":true}\n', stderr: '' }))))
  const ui = await band($)
  const first = ui.press({ key: 'better-clawd-cli-install' })
  await new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, n: number) => void }).setTimeout(r, 20))
  expect(await buttons(ui)).toContain('Installing…')
  await ui.press({ key: 'better-clawd-cli-install' })
  release()
  await first
  expect(ran).toHaveLength(1)
  expect(await words(ui)).toContain('Installed. Type /reload-plugins')
  await ui.unmount()
})
