// a bar and its steps: where it stands, how a plan is read, how long its steps took
import { str, AGENTS_ID } from './tasklist'
import { lookOf, isLiveLook } from './rows'
import type { StepStatus, Plan, PlanStage, PlanStep, AgentRun } from '../../types'

export const isFinished = (s: StepStatus) => s === 'done' || s === 'skipped'

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// a whole plan sent to a finished bar: another task when it has another title or leaves out a step the last one
// finished. One that keeps the title and every finished step is the plan grown after it finished ("also commit it"),
// (an approved plan revised). The same plan sent again with no statuses (at most its
// first step active), bringing no step the bar did not have, is a new run of it ("deploy again", the plan approved a
// second time): carried over, it would be finished from the start, its time counting the first run and the gap. A
// later step sent active, or any sent done, is a redo of that step and carries over
export function isNextTask(prev: Plan, title: string, stages: PlanStage[]): boolean {
  if (prev.state !== 'done') return false
  // a title is stored cut at 80, and a plan-mode one without its markdown, links and list marker, cut after that: the
  // same title resent either way, with them or without, is still the same plan
  const sentAs = [str(title, 80), str(clean(title), 80)]
  const keptAs = [prev.title, clean(prev.title)]
  if (title && !sentAs.some(a => keptAs.some(b => same(a, b)))) return true
  const key = (st: PlanStep) => st.title.trim().toLowerCase()
  const steps = stages.flatMap(s => s.steps)
  const sent = new Set(steps.map(key))
  const finished = prev.stages.flatMap(s => s.steps).filter(st => isFinished(st.status))
  if (finished.length === 0 || finished.some(st => !sent.has(key(st)))) return true
  const left = new Map<string, number>()
  for (const st of prev.stages.flatMap(s => s.steps)) left.set(key(st), (left.get(key(st)) ?? 0) + 1)
  const isGrown = steps.some(st => {
    const n = left.get(key(st)) ?? 0
    left.set(key(st), n - 1)
    return n <= 0
  })
  return !isGrown && steps.length > 0 && steps.every((st, i) => st.status === 'pending' || (st.status === 'active' && i === 0))
}
// what the next task under a finished bar's id keeps of the last one's strips: only agents still at work (a failed
// strip of the last task would otherwise stay under the new one for good); the fold starts over. A teammate resting
// between its turns stays too, and with nothing at work beside it, it folds away when its batch did
export function afresh(prev: Plan): Pick<Plan, 'agents' | 'agentsDoneAt' | 'isFolded'> {
  const agents = keepStrips(prev.agents ?? [], a => a.state === 'running' || a.state === 'waiting' || resting.has(a.id))
  const isOver = agents.length > 0 && agents.every(a => a.state === 'done' || a.state === 'error')
  return { agents, agentsDoneAt: isOver ? (prev.agentsDoneAt ?? null) : null, isFolded: false }
}
// the strips that stay, in order: one whose parent strip goes moves up under its nearest ancestor that stays, or to
// the top, never drawn under a row that is no longer there
export function keepStrips(agents: readonly AgentRun[], isKept: (a: AgentRun) => boolean): AgentRun[] {
  // the depth a child of the latest strip at each depth goes to: under it, or where it stood when it goes itself
  const childAt: number[] = []
  return agents.flatMap(a => {
    const depth = a.depth > 0 ? (childAt[a.depth - 1] ?? 0) : 0
    const keep = isKept(a)
    childAt.length = a.depth
    childAt[a.depth] = keep ? depth + 1 : depth
    return keep ? [depth === a.depth ? a : { ...a, depth }] : []
  })
}

// a resent plan keeps what is finished: a step sent as pending under a title that was done stays done
// a title used twice: each finished step carries over to one resent step of that title, in order
export function carryDone(stages: PlanStage[], before: PlanStage[]): PlanStage[] {
  const finished = new Map<string, PlanStep[]>()
  for (const st of before.flatMap(s => s.steps).filter(st => isFinished(st.status))) {
    const key = st.title.trim().toLowerCase()
    finished.set(key, [...(finished.get(key) ?? []), st])
  }
  return stages.map(s => ({
    ...s,
    steps: s.steps.map(st => {
      const queue = finished.get(st.title.trim().toLowerCase())
      const was = queue?.[0]
      if (!queue || !was || !(st.status === 'pending' || st.status === was.status)) return st
      queue.shift()
      return { ...st, status: was.status, doneAt: was.doneAt }
    }),
  }))
}

// with nothing in progress, the first open step is the current one
export function pointAt(stages: PlanStage[]): PlanStage[] {
  const steps = stages.flatMap(s => s.steps)
  if (steps.some(st => st.status === 'active' || st.status === 'error')) return stages
  const first = steps.find(st => st.status === 'pending')
  return stages.map(s => ({ ...s, steps: s.steps.map(st => (st === first ? { ...st, status: 'active' as const } : st)) }))
}

// the bar an approved plan-mode plan lands on; a revised plan updates it instead of opening a second one
export const PLAN_ID = 'plan'

// far more than a title shows; the first pattern takes the square of a hostile line's length
const LINE_MAX = 2000
const clean = (s: string) =>
  s
    .slice(0, LINE_MAX)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/^\s*(\d+[.)]|[-*+]|\[[ xX]\])\s+/, '')
    .replace(/^(\d+[.)]|\[[ xX]\])\s+/, '')
    .trim()

export function parsePlan(markdown: string, now: number): Plan | null {
  let title = ''
  const headed: PlanStage[] = []
  const heads: { level: number; isNumbered: boolean }[] = []
  const items: { depth: number; text: string; status: StepStatus }[] = []
  let fence = ''
  for (const line of markdown.split(/\r?\n/)) {
    // a code block's shell comments and diff lines only look like headings and list items
    // a backtick run closed on its own line is inline code, not a fence (a backtick fence's info string has no backtick)
    const f = line.match(/^\s*(`{3,})([^`]*)$/) ?? line.match(/^\s*(~{3,})(.*)$/)
    const mark = f?.[1] ?? ''
    if (fence) {
      if (mark[0] === fence[0] && mark.length >= fence.length && !f?.[2]?.trim()) fence = ''
      continue
    }
    if (mark) {
      fence = mark
      continue
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    if (h) {
      // capped: a heading may become a step (120), the title 80, which isNextTask compares
      const text = str(clean(h[2] ?? ''))
      if (h[1] === '#' && !title) title = str(text, 80)
      else {
        headed.push({ name: text, steps: [] })
        heads.push({ level: (h[1] ?? '').length, isNumbered: /^(\d+[.):]|step\s+\d+[.):]?)\s/i.test(h[2] ?? '') })
      }
      continue
    }
    const li = line.match(/^(\s*)(\d+[.)]|[-*+])\s+(.*)$/)
    if (!li) continue
    const depth = Math.floor((li[1] ?? '').replace(/\t/g, '  ').length / 2)
    const text = str(clean(li[3] ?? ''))
    if (!text) continue
    // a ticked box is a step the plan already counts as done
    const status: StepStatus = /^\[[xX]\]\s/.test(li[3] ?? '') ? 'done' : 'pending'
    items.push({ depth, text, status })
    const stage = headed[headed.length - 1]
    if (!stage) continue
    const step = stage.steps[stage.steps.length - 1]
    if (depth === 0 || !step) stage.steps.push({ title: text, status, substeps: [] })
    else step.substeps.push({ title: text, status })
  }
  // steps written as numbered headings with prose under them ("### 1. Add X" under "## Implementation") have no list
  // and would be dropped as empty stages: when most of a section's numbered headings are such ones, they all become
  // that section's steps, their list items its substeps; deepest first, and a top level with no section gets "Steps".
  // Numbered sections that mostly carry lists ("1. Context" in prose, then "2. Changes" with a list) stay stages
  const folded = new Set<number>()
  const root: PlanStage = { name: 'Steps', steps: [] }
  let rootAt = -1
  for (let level = 4; level >= 1; level--) {
    for (let p = -1; p < headed.length; p++) {
      if (p >= 0 && (heads[p]?.level ?? 0) >= level) continue
      const kids: number[] = []
      for (let i = p + 1; i < headed.length && (heads[i]?.level ?? 0) >= level; i++) if (heads[i]?.level === level && heads[i]?.isNumbered && !folded.has(i)) kids.push(i)
      if (kids.filter(i => headed[i]?.steps.length === 0).length * 2 <= kids.length) continue
      if (p < 0 && rootAt < 0) rootAt = kids[0] ?? -1
      const into = headed[p] ?? root
      for (const i of kids) {
        const kid = headed[i]
        if (!kid) continue
        into.steps.push({ title: kid.name, status: 'pending', substeps: kid.steps.map(s => ({ title: s.title, status: s.status })) })
        folded.add(i)
      }
    }
  }
  let stages = headed.flatMap((s, i) => (i === rootAt ? [root] : folded.has(i) ? [] : [s])).filter(s => s.steps.length > 0)
  if (stages.length === 0) {
    if (items.some(i => i.depth > 0)) {
      for (const item of items) {
        const stage = stages[stages.length - 1]
        if (item.depth === 0 || !stage) stages.push({ name: item.text, steps: [] })
        else stage.steps.push({ title: item.text, status: item.status, substeps: [] })
      }
      stages = stages.map(s => (s.steps.length ? s : { ...s, steps: [{ title: s.name, status: 'pending', substeps: [] }] }))
    } else if (items.length > 0) {
      stages = [{ name: 'Tasks', steps: items.map(i => ({ title: i.text, status: i.status, substeps: [] })) }]
    }
  }
  if (stages.length === 0) return null

  return { id: PLAN_ID, title: title || 'Plan', kind: stages.length === 1 ? 'todo' : 'plan', stages, state: 'running', note: null, startedAt: now }
}

// ---------- drawing ----------

export type Where = { pos: number; total: number; stage: number; step: number; stageSize: number }

// pos counts the finished steps wherever they are; the current step is the active one, else the first still open
function where(p: Plan): Where {
  const steps = p.stages.flatMap((s, i) => s.steps.map((step, j) => ({ i, j, step })))
  const pos = p.state === 'done' ? steps.length : steps.filter(x => isFinished(x.step.status)).length
  const cur = p.state === 'done' ? undefined : (steps.find(x => x.step.status === 'active') ?? steps.find(x => !isFinished(x.step.status)))
  const stage = (cur ?? steps[steps.length - 1])?.i ?? 0

  return { pos, total: steps.length, stage, step: cur ? cur.j + 1 : (p.stages[stage]?.steps.length ?? 0), stageSize: p.stages[stage]?.steps.length ?? 0 }
}

// what the pill shows: the stage its place on the track falls in (the finished share), so its name never runs ahead
// of the pill or lags behind it when steps finish out of order; the step counts within that stage. where() names
// the step actually in progress
export function atHead(p: Plan): Where {
  const w = where(p)
  if (p.state === 'done') return w
  let start = 0
  for (let i = 0; i < p.stages.length; i++) {
    const size = p.stages[i]?.steps.length ?? 0
    if (w.pos < start + size || i === p.stages.length - 1) return { ...w, stage: i, step: Math.max(1, Math.min(size, w.pos - start + 1)), stageSize: size }
    start += size
  }
  return w
}

// how long each finished step took (from the previous finish, or the plan's start) and each finished stage
export function stepTimes(p: Plan): { steps: Map<PlanStep, number>; stages: (number | undefined)[] } {
  const ends = p.stages.flatMap(s => s.steps).flatMap(st => (st.doneAt === undefined ? [] : [st.doneAt])).sort((a, b) => a - b)
  const startOf = (at: number) => Math.max(p.startedAt, ...ends.filter(t => t < at))
  const steps = new Map<PlanStep, number>()
  const stages = p.stages.map(s => {
    for (const st of s.steps) if (st.doneAt !== undefined) steps.set(st, st.doneAt - startOf(st.doneAt))
    const times = s.steps.map(st => st.doneAt)
    if (times.some(t => t === undefined)) return undefined
    const done = times as number[]
    return Math.max(...done) - Math.min(...done.map(startOf))
  })
  return { steps, stages }
}

export const hasRunningAgents = (p: Plan) => (p.agents ?? []).some(a => isLiveLook(lookOf(a)))

// the agents bar is the mod's own; the model never owes it an update
export const AGENTS = AGENTS_ID
// strips ended because the list said idle: a teammate between turns, done only for now
export const resting = new Set<string>()
