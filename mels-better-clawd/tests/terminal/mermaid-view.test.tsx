import { expect, test } from 'claude-code/testing'

import { drawTextDiagram, MERMAID_NOTE } from '../../hooks/terminal/mermaid-view'

// The hook itself, on stand-ins for the engine: what it holds, what it draws and what it leaves to Claude Code.

const $ = { ui: { resolve: () => ({ Box: 'Box', Text: 'Text' }), log: () => {} } } as never
const next = (async () => 'source') as never
const ask = (over: Record<string, unknown>, surface = 'terminal') =>
  drawTextDiagram($, { surface, viewport: { columns: 80 }, props: { language: 'mermaid', source: 'graph LR\n  A --> B', isClosed: true, ...over } } as never, next)

test('an open fence is held, a closed one drawn', async () => {
  expect(JSON.stringify(await ask({ isClosed: false, source: '' }))).not.toContain('source')
  const drawn = JSON.stringify(await ask({}))
  expect(drawn).toContain('►')
  expect(drawn).toContain('inactive')
})

test('other fences, other apps and what cannot be drawn are left as they are', async () => {
  expect(await ask({ language: 'ts' })).toBe('source')
  expect(await ask({}, 'desktop')).toBe('source')
  expect(await ask({ source: 'classDiagram' })).toBe('source')
})

test('the note stays short', () => {
  expect(MERMAID_NOTE.length).toBeLessThan(620)
})
