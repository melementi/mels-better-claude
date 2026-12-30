import type { AgentInfo, SessionContextBreakdown } from 'claude-code'

import { formatTokens } from '../shared/rows'
import type { CtxReading } from '../shared/state'
import type { CtxBreakdown, CtxGroup, CtxItem } from '../../types'

// What the context bar and its pane say, apart from how they are drawn: no engine import, so a plugin test can read it.

export type CtxLevel = 'normal' | 'amber' | 'red'
export type { CtxReading }
export type CtxAgentRow = { id: string; name: string; tokens: string; share: string; level: CtxLevel; model?: string }

// normal under 70 %, amber 70-89, red from 90
export function ctxLevel(percent: number): CtxLevel {
  return percent >= 90 ? 'red' : percent >= 70 ? 'amber' : 'normal'
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const clampPct = (p: number) => Math.max(0, Math.min(100, Math.round(p)))

// what full means: the auto-compact window where it is known, else the model's; 0 when neither is
export function ctxMax(r: CtxReading): number {
  const window = isNum(r.window) ? r.window : 0
  const limit = isNum(r.limit) ? r.limit : 0
  return limit > 0 && window > 0 ? Math.min(limit, window) : limit || window
}

// the tokens in use, and their share of ctxMax with its level
export function ctxFigure(r: CtxReading): { hasBar: boolean; fill: number; text: string; level: CtxLevel } {
  const max = ctxMax(r)
  const text = isNum(r.tokens) ? formatTokens(r.tokens) : ''
  if (max === 0) return { hasBar: false, fill: 0, text, level: 'normal' }
  if (!isNum(r.tokens)) return { hasBar: true, fill: 0, text, level: 'normal' }
  // the engine's own percent is of the model's window, so it only serves when that is the measure
  const fill = clampPct(max === r.window && isNum(r.percent) ? r.percent : (r.tokens / max) * 100)
  return { hasBar: true, fill, text, level: ctxLevel(fill) }
}

export function ctxAgentRows(list: readonly AgentInfo[]): CtxAgentRow[] {
  return list
    .filter((a) => a.status === 'running' || a.status === 'waiting' || a.status === 'idle')
    .map((a) => {
      const w = a.contextWindowSize
      const hasTokens = isNum(a.tokenCount)
      const pct = isNum(w) && w > 0 && hasTokens ? clampPct((a.tokenCount / w) * 100) : undefined
      return {
        id: a.id,
        name: a.name ?? a.description ?? a.type,
        tokens: hasTokens ? formatTokens(a.tokenCount) : '—',
        share: pct === undefined ? '' : `${pct}%`,
        level: pct === undefined ? 'normal' : ctxLevel(pct),
        ...(a.model ? { model: a.model } : {}),
      }
    })
}

export function ctxMainLine(r: CtxReading): string {
  if (!isNum(r.tokens)) return '—'
  const f = ctxFigure(r)
  if (!f.hasBar) return f.text
  return `${f.text} / ${formatTokens(ctxMax(r))} (${f.fill}%)`
}

// the desktop footer's one chip: the tokens in use against what full means. A Button's label has no colour of its own, so
// a mark says how full it is: none, ▲ from 70 %, ⚠ from 90 %; '' while the tokens are unknown. isShort: without the limit
const CTX_MARK: Record<CtxLevel, string> = { normal: '', amber: '▲ ', red: '⚠\uFE0E ' }
export function ctxChip(r: CtxReading, isShort = false): string {
  const f = ctxFigure(r)
  if (f.text === '') return ''
  return f.hasBar ? `${CTX_MARK[f.level]}${f.text}${isShort ? '' : ` / ${formatTokens(ctxMax(r))}`}` : f.text
}

// ---------- what /context shows ----------

const WINDOW_FROM: Record<SessionContextBreakdown['autocompactSource'], string> = {
  env: 'from CLAUDE_CODE_AUTO_COMPACT_WINDOW',
  settings: 'from your settings',
  clientdata: 'from your account',
  experiment: 'from an experiment',
  'model-default': "the model's default",
  'unknown-model': 'for a model Claude Code does not know',
  auto: "the model's own limit",
}

const sum = (items: readonly { tokens: number }[]) => items.reduce((n, x) => n + x.tokens, 0)
// heaviest first; `tokens` and `count` where the engine tells them for more than it lists
const group = (key: string, title: string, items: readonly CtxItem[] | undefined, tokens?: number, count?: number): CtxGroup[] =>
  items === undefined || (items.length === 0 && !count) ? [] : [{ key, title, tokens: tokens ?? sum(items), count: count ?? items.length, items: [...items].sort((a, b) => b.tokens - a.tokens) }]

// the engine's breakdown as the pane keeps it: the rows of /context and the lists under them, without its grid
export function ctxBreakdown(b: SessionContextBreakdown, isExact: boolean): CtxBreakdown {
  const m = b.messageBreakdown
  const loaded = (isLoaded: boolean) => (isLoaded ? 'loaded' : 'on demand')
  return {
    state: isExact ? 'exact' : 'counting',
    model: b.modelLabel ?? b.model,
    max: b.rawMaxTokens,
    compact: b.isAutoCompactEnabled
      ? `Auto-compact window ${formatTokens(b.rawMaxTokens)}, ${WINDOW_FROM[b.autocompactSource] ?? b.autocompactSource}${b.autoCompactThreshold === undefined ? '' : ` · compacts at ${formatTokens(b.autoCompactThreshold)}`}`
      : 'Auto-compact is off',
    rows: b.categories.map(c => ({ name: c.name, tokens: c.tokens, color: c.color, kind: c.kind })),
    groups: [
      ...group('messages', 'Messages', m && [
        { name: 'Tool results', tokens: m.toolResultTokens },
        { name: 'Tool calls', tokens: m.toolCallTokens },
        { name: 'Claude', tokens: m.assistantMessageTokens },
        { name: 'You', tokens: m.userMessageTokens },
        { name: 'Attachments', tokens: m.attachmentTokens },
        { name: 'Redirected context', tokens: m.redirectedContextTokens },
        { name: 'Other', tokens: m.unattributedTokens },
      ].filter(x => x.tokens > 0)),
      ...group('by-tool', 'Messages by tool', m?.toolCallsByType.map(t => ({ name: t.name, tokens: t.callTokens + t.resultTokens, note: `calls ${formatTokens(t.callTokens)}, results ${formatTokens(t.resultTokens)}` }))),
      ...group('attachments', 'Attachments', m?.attachmentsByType),
      ...group('mcp', 'MCP tools', b.mcpTools.map(t => ({ name: t.name, tokens: t.tokens, note: `${t.serverName}, ${loaded(t.isLoaded)}` }))),
      ...group('memory', 'Memory files', b.memoryFiles.map(f => ({ name: f.path, tokens: f.tokens, note: f.type }))),
      ...group('skills', 'Skills', b.skills?.skillFrontmatter.map(k => ({ name: k.name, tokens: k.tokens, note: k.pluginName ?? String(k.source) })), b.skills?.tokens, b.skills?.totalSkills),
      ...group('commands', 'Slash commands', b.slashCommands && [], b.slashCommands?.tokens, b.slashCommands?.totalCommands),
      ...group('agents', 'Custom agents', b.agents.map(a => ({ name: a.agentType, tokens: a.tokens, note: a.source }))),
      ...group('system-tools', 'System tools', b.systemTools),
      ...group('deferred', 'System tools on demand', b.deferredBuiltinTools?.map(t => ({ name: t.name, tokens: t.tokens, note: loaded(t.isLoaded) }))),
      ...group('prompt', 'System prompt', b.systemPromptSections),
    ],
  }
}

export const ctxShare = (tokens: number, max: number) => (max > 0 ? `${((tokens / max) * 100).toFixed(1)}%` : '')
