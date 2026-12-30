// "You should know" on the desktop: when a turn is looked at, the one fork that looks, the note above the prompt and the
// explanation that opens in it. The prompts and the reading of replies are in should-know.ts; register.tsx only wires the hooks.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { ask } from '../shared/ask'
import { draftSuggestion } from '../shared/next-card'
import { openSide } from '../shared/side-chat'
import { tuned } from '../shared/tuned'
import { asTopics, explainPrompt, isDue, isRepeat, lookPrompt, newWatch, parseNote, surfacesAllow, withTopic } from './should-know'
import { cleanPage } from '../shared/next-steps'
import { CARD, CLOSE } from './look'
import { CARD_MARGINS } from './margins'
import type { Watch } from './should-know'
import { UPDATE_PLAN_TOOL, WRAP_UP_TOOL } from '../shared/tasklist'
import type { KnowNote, KnowPage } from '../../types'

const SEEN = 'knowSeen'
const KNOWN = 'knowKnown'

const knowNote = atom({ plugin: 'mels-better-clawd', key: 'knowNote' } as const, null as KnowNote | null)
const knowPage = atom({ plugin: 'mels-better-clawd', key: 'knowPage' } as const, null as KnowPage | null)

type Drawing = Parameters<EngineInterface['ui']['resolve']>[0]

// bookkeeping of the session itself, and the calls that hand the floor to the person: no work to look at
const NOT_WORK = new Set([UPDATE_PLAN_TOOL, WRAP_UP_TOOL, 'AskUserQuestion', 'TodoWrite', 'TaskCreate', 'TaskUpdate', 'ToolSearch'])

let watch: Watch | null = null
let isLooking = false
let lastLookAt = -Infinity
// moves on when the person starts a turn or the session changes: a look that comes back later is dropped
let round = 0
// the look and the explanation still out: cut once nobody will read them
let looking: AbortController | null = null
let explaining: AbortController | null = null
const cutBoth = () => {
  looking?.abort()
  explaining?.abort()
  looking = explaining = null
}

export function resetKnow() {
  watch = null
  isLooking = false
  round++
  cutBoth()
}

// a reload cut the request of an explanation that was still being written: the note offers to ask again
export async function settleKnow($: EngineInterface) {
  if ((await read($, knowPage))?.state === 'loading') await update($, knowPage, held => (held ? { ...held, state: 'failed' as const } : held))
}

export async function startWatch($: EngineInterface, isByPerson: boolean) {
  watch = newWatch(await $.clock.now())
  if (!isByPerson) return
  round++
  // the look still out is dropped by its round, and would leave this set for good
  isLooking = false
  cutBoth()
  await hideNote($)
}

async function topics($: EngineInterface, key: string): Promise<string[]> {
  return asTopics(
    await Promise.resolve()
      .then(() => $.store.get(key))
      .catch(() => undefined),
  )
}
async function keepTopic($: EngineInterface, key: string, text: string) {
  const held = await topics($, key)
  await Promise.resolve()
    .then(() => $.store.set(key, withTopic(held, text)))
    .catch(() => {})
}

// one call of the main thread's own; at the turn's end `tool` is absent
export async function watchTurn($: EngineInterface, isOn: boolean, tool?: string) {
  const now = await $.clock.now()
  // a reload of the mod in the middle of a turn hears no turn.start
  const w = (watch ??= newWatch(now))
  if (tool !== undefined && !NOT_WORK.has(tool)) w.calls++
  if (!isOn || isLooking || !isDue(w, now, lastLookAt, tool === undefined)) return
  // taken before the first wait, so calls that run side by side start one look
  isLooking = true
  const mine = round
  const surfaces = await Promise.resolve().then(() => $.session.surfaces()).catch(() => [])
  if (mine !== round) return
  if (!surfacesAllow(surfaces)) return void (isLooking = false)
  w.looks++
  w.callsAtLook = w.calls
  lastLookAt = now
  // off the call's own path: nothing waits for it
  $.clock.after(1, () =>
    look($, w, mine)
      .catch((err: unknown) => $.ui.log(`you should know: ${String(err)}`, { to: 'debug' }))
      .finally(() => {
        if (mine === round) isLooking = false
      }),
  )
}

async function look($: EngineInterface, w: Watch, mine: number) {
  const session = await $.session.id().catch(() => '')
  const [seen, known] = [await topics($, SEEN), await topics($, KNOWN)]
  if (mine !== round) return
  const cut = (looking = new AbortController())
  const reply = await ask($, 'know', lookPrompt(seen, known), cut.signal)
  if (!reply.isAnswered) return
  const note = parseNote(reply.text)
  if (!note || isRepeat(note.text, [...seen, ...known])) return
  if (mine !== round || (await $.session.id().catch(() => '')) !== session) return
  w.isNoted = true
  // it takes the place of the note held, and of the explanation being written for that one
  explaining?.abort()
  explaining = null
  await update($, knowNote, () => note)
  await keepTopic($, SEEN, note.text)
}

async function hideNote($: EngineInterface) {
  explaining?.abort()
  explaining = null
  if ((await read($, knowNote)) !== null) await update($, knowNote, () => null)
  if ((await read($, knowPage)) !== null) await update($, knowPage, () => null)
}

// Learn more: the explanation opens under the note. It is asked for once; after that the button folds and shows it
async function learnMore($: EngineInterface, note: KnowNote) {
  const page = await read($, knowPage)
  if (page?.note === note.text && page.state !== 'failed') return void (await update($, knowPage, held => (held ? { ...held, isFolded: !held.isFolded } : held)))
  explaining?.abort()
  const cut = (explaining = new AbortController())
  await update($, knowPage, () => ({ note: note.text, body: '', state: 'loading' as const }))
  const reply = await ask($, 'know', explainPrompt(note.text), cut.signal).catch(() => null)
  const body = reply?.isAnswered ? cleanPage(reply.text) : ''
  // the note went meanwhile, or another took its place
  if (explaining !== cut) return
  explaining = null
  await update($, knowPage, held => (held?.note !== note.text ? held : { ...held, body, state: body === '' ? ('failed' as const) : ('ready' as const) }))
}

// the note as the band draws it, or null: only on the app surfaces, the terminal has Claude Code's own
export async function renderNote($: EngineInterface, e: Drawing, isOn: boolean) {
  const note = await read($, knowNote)
  if (!note || !isOn || e.surface === 'terminal') return null
  const { Box, Button, Markdown, Text } = $.ui.resolve(e)
  const fail = (err: unknown) => void $.ui.log(`you should know: ${String(err)}`)
  const held = await read($, knowPage)
  const page = held?.note === note.text ? held : null
  const isOpen = page !== null && page.isFolded !== true
  return (
    <Box key="know" {...CARD} {...(e.surface === 'desktop' ? CARD_MARGINS : {})} gap="xs">
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Text size="footnote" weight="semibold" color={note.tag === 'Heads up' ? 'warning' : 'suggestion'}>{note.tag}</Text>
        <Box flexGrow={1} />
        <Button key="know-known" plain dimColor label="Knew this" onPress={() => void keepTopic($, KNOWN, note.text).then(() => hideNote($)).catch(fail)} />
        {e.surface === 'desktop' ? (
          <Button key="know-away" plain label="Dismiss" onPress={() => void hideNote($).catch(fail)}>
            <Box paddingLeft={1}>
              <Text color={CLOSE}>Dismiss</Text>
            </Box>
          </Button>
        ) : (
          <Button key="know-away" plain dimColor label="Dismiss" onPress={() => void hideNote($).catch(fail)} />
        )}
      </Box>
      <Text wrap="wrap">{note.text}</Text>
      {isOpen && page.state === 'ready' ? (
        <Box flexDirection="column" marginTop={1}>
          <Markdown text={page.body} />
        </Box>
      ) : null}
      {isOpen && page.state === 'failed' ? <Text color="warning" wrap="wrap">The explanation did not come through.</Text> : null}
      <Box flexDirection="row" flexWrap="wrap" alignItems="center" gap={1} marginTop={1}>
        <Button key="know-more" label={!isOpen ? 'Learn more' : page.state === 'loading' ? 'Explaining…' : page.state === 'failed' ? 'Try again' : 'Show less'} onPress={() => void learnMore($, note).catch(fail)} />
        {tuned().flags.sideChat ? <Button key="know-side" label="Ask in side chat" onPress={() => void openSide($, `Tell me more about this: ${note.text}`, note).catch(fail)} /> : null}
        {isOpen ? <Button key="know-ask" plain dimColor label="Ask in chat" onPress={() => void askInChat($, note.text).catch(fail)} /> : null}
      </Box>
    </Box>
  )
}

async function askInChat($: EngineInterface, note: string) {
  if (!(await draftSuggestion($, `About your note "${note}": `))) await $.ui.toast('Send or clear the message box first')
}
