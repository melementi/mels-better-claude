// "Always list steps": a tool of the mod's own that Claude keeps its list of steps in. One call makes the list and a number
// moves it on, where the task tools take a call for each step; and Claude Code draws no list of its own from it. What the
// list says goes to the bar, its times and Haiku; its calls are not drawn. Only in a terminal's session, so never in
// `claude -p`.
import { atom, read } from 'claude-code'
import type { EngineInterface, Events } from 'claude-code'
import { CLI_NAME } from '../name'
import { endsAsking, isPersons } from '../shared/events'
import { mirrorList } from '../shared/runs'
import { masked } from '../shared/scout'
import type { SettingRow } from '../shared/settings-rows'
import { setTuning, tuned } from '../shared/tuned'
import { profileOf } from '../shared/view'
import { finished, stepsOn } from './steps-model'
import type { StepsInput } from './steps-model'

const isOpen = atom({ plugin: 'mels-better-clawd', key: 'isOpen' } as const, true)

export const STEPS_TOOL = 'mcp__mels-better-clawd__steps'
// as it was called while the terminal's part was a mod of its own: such calls stand in resumed conversations
const OLD_STEPS_TOOL = `mcp__${CLI_NAME}__steps`
export const isStepsTool = (tool: string) => tool === STEPS_TOOL || tool === OLD_STEPS_TOOL
// the task tools' calls are the same list, on a model that has them
const LIST_TOOLS = new Set([STEPS_TOOL, 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'TodoWrite'])
export const isListTool = (tool: string) => LIST_TOOLS.has(tool)

const STEP = { type: 'object', required: ['title', 'minutes'], properties: { title: { type: 'string' }, minutes: { type: 'number' } } }
const SPEC = {
  name: 'steps',
  title: 'Steps',
  description: 'Progress list the person watches. Start a job with steps. Later send only at: the number of the step you are on now, earlier ones count as done. The last step ends by itself with your answer: send nothing for it. add appends steps found later.',
  isDeferred: false,
  // it goes out beside other calls and must not hold them up
  isConcurrencySafe: true,
  inputSchema: { type: 'object', properties: { steps: { type: 'array', items: STEP }, at: { type: 'integer' }, add: { type: 'array', items: STEP } } },
} as const

// the last step needs no call of its own: the mod ends the list with the turn (endSteps)
export const NOTE = `# Step list (required)
The person watches a progress display that is drawn from ${STEPS_TOOL}; without a list they see nothing. So whenever a request needs three or more actions that change or check something, your FIRST tool call is ${STEPS_TOOL} with {"steps": [{"title", "minutes"}, ...]}, every step in order, before you read or edit anything. This holds even when the work looks simple or quick, and overrides any advice to skip the list for simple work. Only a question, or work of one or two steps, goes without. Make no list while you are still planning in plan mode; make it once the plan is approved.
minutes is how long the step will take you. You work fast: most tool calls take seconds, so a small edit is 0.2, a test run 1, a large build or review 5.
Each time you move to another step, the last one included, send {"at": n} together with your other tool calls, never on its own. When the last step is done, answer right away: a call to say so is not needed. Never mention the list in a reply.`
export const SHORT_NOTE = `Step list, as asked before: three or more actions, then ${STEPS_TOOL} first with steps and minutes, then {"at": n} beside your other calls at each step up to the last, none after it; a question or one or two steps, no list.`

let held: { dispose: () => Promise<void> } | null = null

// the tool is there while the row is on. An earlier version turned Claude Code's task tools on for this process instead:
// what it set is taken back, a value the person set is left alone
export async function syncSteps($: EngineInterface) {
  const isOn = tuned().flags.listSteps
  if (isOn && !held) held = await $.tool.register(SPEC)
  if (!isOn && held) {
    const was = held
    held = null
    await was.dispose()
  }
  if ((await $.env.get('MELS_BETTER_CLAWD_TODO_TOOLS').catch(() => undefined)) !== '1') return
  if ((await $.env.get('CLAUDE_CODE_ENABLE_TODO_TOOLS').catch(() => undefined)) === '1') await $.env.set('CLAUDE_CODE_ENABLE_TODO_TOOLS', undefined).catch(() => {})
  await $.env.set('MELS_BETTER_CLAWD_TODO_TOOLS', undefined).catch(() => {})
}

// only the person's own prompts that start a turn get a note
export const isPersonsPrompt = (e: Parameters<Events['prompt.submit']>[1]) =>
  !e.command && !e.isMeta && e.turnId === undefined && (e.text ?? '').trim() !== '' && isPersons(e.origin as { kind: string; name?: string })

export async function wantsSteps($: EngineInterface): Promise<boolean> {
  if (!tuned().flags.listSteps || !(await read($, isOpen)) || !(await profileOf($, 'terminal')).bars) return false
  return (await $.tool.list().catch(() => [])).some(t => t.name === STEPS_TOOL)
}

// a subagent has no bar of the session's to move
export async function takeSteps($: EngineInterface, e: { agentId?: string }) {
  if (e.agentId) return
  const { steps, at, add } = e as StepsInput
  const clean = (list: unknown) => (Array.isArray(list) ? list.map(s => ({ ...(s as object), title: masked(String((s as { title?: unknown })?.title ?? '').slice(0, 400)) })) : undefined)
  const input = { steps: clean(steps), at, add: clean(add) }
  await mirrorList($, (prev, now) => stepsOn(prev, input, now), Boolean(input.steps || input.add))
}

// Claude answered from the last step: the list is done with the turn. Not where the answer asks something: then the step may
// hang on the reply, and the bar waits for the person
export async function endSteps($: EngineInterface, e: Parameters<Events['turn.complete']>[1]) {
  if (e.agentId || e.reason !== 'answer' || (tuned().flags.askAmber && endsAsking(e.answer ?? ''))) return
  await mirrorList($, finished, false)
}

export function listRow($: EngineInterface): SettingRow {
  const isOn = tuned().flags.listSteps
  return {
    key: 'flag-listSteps',
    title: 'Always list steps',
    about: 'Claude lists its steps, which fill the bar',
    isOn,
    press: async () => {
      await setTuning($, { flags: { listSteps: !isOn } })
      await syncSteps($).catch(() => {})
    },
  }
}
