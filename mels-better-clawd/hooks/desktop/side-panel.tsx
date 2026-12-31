// The side chat's pane as the desktop app draws it, and what closing it does. Questions and answers are asked and kept by
// shared/side-chat.tsx. Nothing here moves, has a timer or draws a picture: the pane is drawn anew only as an answer grows.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput } from 'claude-code'
import { SIDE_PANE, askSide, clearSide, noteTyped, stopAnswer, toChat, typedSoFar } from '../shared/side-chat'
import { live } from '../shared/live'
import { modelName } from '../shared/models'
import { capital } from '../shared/settings-rows'
import { tuned } from '../shared/tuned'
import { levelOf, modelOf } from '../shared/tuning'
import type { SideTurn } from '../../types'
import { CARD, EDGE, PLATE } from './look'

const turns = atom({ plugin: 'mels-better-clawd', key: 'sideChat' } as const, [] as SideTurn[])

// the chat last closed, for Reopen; gone with the session or a reload
let closed: SideTurn[] = []

// the pane was closed: the app's own side chat stops its answer and ends, and the next one starts empty
export async function sideClosed($: EngineInterface) {
  await stopAnswer($)
  const held = await read($, turns)
  if (held.length > 0) closed = [...held]
  await clearSide($)
}

export const forgetClosed = () => void (closed = [])


export async function drawSidePanel($: EngineInterface, e: RenderInput<'Pane'>) {
  const list = await read($, turns)
  const { Box, Button, Input, Markdown, Text } = $.ui.resolve(e)
  const fail = (err: unknown) => void $.ui.log(`side chat: ${String(err)}`, { to: 'debug' })
  const latest = list.at(-1)
  const isWriting = latest?.state === 'writing'
  const model = modelOf(tuned(), 'chat')
  const level = levelOf(tuned(), 'chat', live.sessionModel)
  const effort = level === null ? (model === 'session' ? 'Session effort' : 'Default effort') : `${level === 'xhigh' ? 'X-high' : capital(level)} effort`
  const runsOn = [model === 'session' ? (live.sessionModel ? modelName(live.sessionModel) : 'Session model') : capital(model), effort].join(' · ')
  const send = async (q: string, about?: SideTurn['about']) => {
    const asking = askSide($, q, about)
    void Promise.resolve().then(() => $.ui.scroll({ in: SIDE_PANE, to: 'end' })).catch(() => {})
    await asking
  }
  // the last question once more, in place of the answer that failed
  const again = async (t: SideTurn) => {
    await update($, turns, held => held.slice(0, -1))
    await send(t.q, t.about)
  }
  const copy = async (t: SideTurn) => {
    const r = await $.ui.copy({ text: t.a, surface: e.surface })
    await $.ui.toast(r.isCopied ? 'Copied' : 'This screen did not take the copy')
  }
  const question = (t: SideTurn) =>
    t.about ? (
      <Box {...CARD}>
        <Text size="footnote" weight="semibold" color={t.about.tag === 'Heads up' ? 'warning' : 'suggestion'}>{t.about.tag}</Text>
        <Text wrap="wrap">{t.about.text}</Text>
      </Box>
    ) : (
      <Box flexDirection="row" justifyContent="flex-end">
        <Box marginLeft={4} flexShrink={1} paddingX={2} paddingY="xs" borderStyle="round" borderColor={EDGE} backgroundColor={PLATE}>
          <Text wrap="wrap">{t.q}</Text>
        </Box>
      </Box>
    )
  const answer = (t: SideTurn) => (
    <Box flexDirection="column" gap="sm">
      {t.a === '' ? (
        <Text dimColor>{t.state === 'writing' ? 'Thinking…' : 'Stopped before an answer came'}</Text>
      ) : t.state === 'failed' ? (
        <Text color="warning" wrap="wrap">{t.a}</Text>
      ) : (
        <Markdown text={t.a} />
      )}
      {t !== latest || t.state === 'writing' ? null : (
        <Box flexDirection="row" alignItems="center" gap={1}>
          {t.state === 'failed' ? <Button key="side-retry" label="Try again" onPress={() => again(t).catch(fail)} /> : null}
          {t.state === 'done' && t.a !== '' ? <Button key="side-use" label="Put in the message box" onPress={() => toChat($, t)} /> : null}
          {t.state === 'done' && t.a !== '' ? <Button key="side-copy" plain dimColor label="Copy" onPress={() => copy(t)} /> : null}
        </Box>
      )}
    </Box>
  )
  return (
    <Box flexDirection="column" gap={1}>
      {list.length === 0 ? (
        <Box flexDirection="column" gap="xs">
          <Text size="heading" weight="semibold">Ask on the side</Text>
          <Text dimColor wrap="wrap">{`Claude answers from this conversation. Nothing here reaches it, and no tool runs.${live.isTerminal ? '' : ' Closing the pane ends the side chat.'}`}</Text>
          {closed.length > 0 ? (
            <Box flexDirection="row" marginTop={1}>
              <Button key="side-reopen" label="Reopen the last side chat" onPress={() => {
                const held = closed
                closed = []
                return update($, turns, () => held)
              }} />
            </Box>
          ) : null}
        </Box>
      ) : null}
      {list.map((t, i) => (
        <Box key={`side-${i}`} flexDirection="column" gap={1}>
          {question(t)}
          {answer(t)}
        </Box>
      ))}
      <Box flexDirection="column" gap="xs" marginTop={1}>
        <Input key="side-ask" rows={2} autoFocus placeholder={list.length === 0 ? 'Ask a question' : 'Ask a follow-up'} submitLabel="ask" value={typedSoFar()} onInput={noteTyped} onSubmit={v => void send(v).catch(fail)} />
        <Box flexDirection="row" alignItems="center" gap={1}>
          <Text dimColor size="footnote" wrap="truncate">{runsOn}</Text>
          <Box flexGrow={1} />
          {isWriting ? <Button key="side-stop" label="Stop" onPress={() => stopAnswer($)} /> : null}
          {latest && !isWriting ? <Button key="side-clear" plain dimColor label="Clear" onPress={() => clearSide($)} /> : null}
        </Box>
      </Box>
    </Box>
  )
}
