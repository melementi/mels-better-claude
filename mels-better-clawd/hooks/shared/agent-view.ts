// which agent rows show under a bar, and what a press on one opens
import type { EngineInterface } from 'claude-code'
import { NAME } from '../name'
import { openAgentPane } from './agent-pane'
import { tuned } from './tuned'
import { lookOf } from './rows'
import type { AgentRun, Plan } from '../../types'
import { named } from './shown'

export const STRIP_H = 16
export const STRIP_GAP = 2
// rows of strips per bar, the "+N more" row included: the band above the prompt has room for about 300 px
export const stripBudget = (bars: number) => {
  const most = tuned().rowCount
  return bars >= 3 ? Math.min(3, most) : bars === 2 ? Math.max(3, most - 1) : most
}
export const FOLD_MS = 5000 // finished strips stay this long, failed ones stay until the bar closes

// which rows show: all of a small batch; in a big one the unfinished first, the rest folded into one line. A team of
// teammates sits together under its header row, which takes a row of the budget like an agent does
export type AgentView = { shown: AgentRun[]; hidden: AgentRun[]; rows: ViewRow[] }
type ViewRow = { kind: 'agent'; a: AgentRun } | { kind: 'team'; team: string; members: AgentRun[] }
export const teamOf = (a: AgentRun) => (a.kind === 'teammate' && a.team ? a.team : null)

// the teammates of a team together, at the place of the team's first; every other agent where it was
function grouped(list: AgentRun[]): AgentRun[] {
  const out: AgentRun[] = []
  for (const a of list) {
    const t = teamOf(a)
    if (t === null) out.push(a)
    else if (!out.some(o => teamOf(o) === t)) out.push(...list.filter(o => teamOf(o) === t))
  }
  return out
}

function viewRows(shown: AgentRun[], all: AgentRun[]): ViewRow[] {
  const rows: ViewRow[] = []
  const seen = new Set<string>()
  for (const a of shown) {
    const t = teamOf(a)
    if (t !== null && !seen.has(t)) {
      seen.add(t)
      rows.push({ kind: 'team', team: t, members: all.filter(o => teamOf(o) === t) })
    }
    rows.push({ kind: 'agent', a })
  }
  return rows
}

function visibleAgents(p: Plan, now: number, max: number): AgentView | null {
  const list = (p.agents ?? []).map(named)
  if (list.length === 0) return null
  const hasError = list.some(a => a.state === 'error')
  if (p.agentsDoneAt && now - p.agentsDoneAt > FOLD_MS && !hasError) return null
  const ordered = grouped(list)
  if (ordered.length + new Set(ordered.map(teamOf).filter(t => t !== null)).size <= max) return { shown: ordered, hidden: [], rows: viewRows(ordered, list) }
  // the "+N more" row takes one; each agent costs a row, and the first of a team a row more for its header
  const keep = new Set<string>()
  const teams = new Set<string>()
  let used = 0
  const rest = ordered.filter(a => lookOf(a) !== 'done')
  for (const a of [...rest, ...[...ordered].reverse().filter(a => lookOf(a) === 'done')]) {
    const t = teamOf(a)
    const cost = 1 + (t !== null && !teams.has(t) ? 1 : 0)
    if (used + cost > max - 1) continue
    used += cost
    keep.add(a.id)
    if (t !== null) teams.add(t)
  }
  const shown = ordered.filter(a => keep.has(a.id))
  return { shown, hidden: ordered.filter(a => !keep.has(a.id)), rows: viewRows(shown, list) }
}

// what a press on each row opens, in the order the rows are drawn: an agent's own pane, a team header's first teammate,
// nothing for the "+N more" line. The Button keys are the agent's id on every surface
type RowTarget = { id: string; key: string } | null
// the terminal's rows carry their number in a gutter beside the cells, not in them
export const NO_NUMBERS = new Map<string, number>()
export function rowTargets(v: AgentView): RowTarget[] {
  const rows = v.rows.map((row): RowTarget => {
    if (row.kind === 'agent') return { id: row.a.id, key: `agent-${row.a.id}` }
    const first = row.members[0]
    return first ? { id: first.id, key: `team-open-${row.team}` } : null
  })
  return v.hidden.length > 0 ? [...rows, null] : rows
}

export async function pressRow($: EngineInterface, agentId: string) {
  await openAgentPane($, agentId).catch((err: unknown) => $.ui.log(`${NAME}: ${String(err)}`))
}

// the strips drawn under a bar: none while the person has folded them away (the pill does not count them either)
export const shownAgents = (p: Plan, now: number, max: number) => (p.isFolded ? null : visibleAgents(p, now, max))
// a bar gets a fold button while it has strips to show or fold; folded with none left (the batch over, or after a
// restart) it keeps the choice for its next agents but shows no button that would do nothing
export const canFold = (p: Plan, now: number, max: number) => visibleAgents(p, now, max) !== null

// where the small progress bar of a row lies, the same for the section's line and every agent, so they read as one
// column: the name left of it, the share right of it, then the details. None on a narrow band, where the words come first
export type Lane = { x: number; w: number; end: number }
