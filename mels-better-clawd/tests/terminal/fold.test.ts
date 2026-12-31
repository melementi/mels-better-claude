import { expect, test } from 'claude-code/testing'

import { blocksOf, folded } from '../../hooks/terminal/fold'

// A long reply cut for the screen: what stays, and when nothing is cut.

const para = (name: string, lines: number) => Array.from({ length: lines }, (_, i) => `${name} ${i + 1}`).join('\n')

test('a short reply is left as it is', () => {
  expect(folded('Done.\n\nNothing else.', 100)).toBe(null)
  // over the head, but the cut would save too little
  expect(folded([para('a', 12), para('b', 6), 'Which one?'].join('\n\n'), 100)).toBe(null)
})

test('the beginning and a short last block stay, with one mark between them', () => {
  const cut = folded([para('a', 5), para('b', 10), para('c', 9), 'Which one?'].join('\n\n'), 100)
  expect(cut?.hidden).toBe(19)
  expect(cut?.text).toBe([para('a', 5), '*… 19 more lines, ctrl+o shows them*', 'Which one?'].join('\n\n'))
})

test('a fence is one block and is never cut nor hidden', () => {
  const fence = ['```typst', 'a', '', 'b', '```'].join('\n')
  expect(blocksOf(`x\n\n${fence}\n\ny`, 100).map(b => b.text)).toEqual(['x', fence, 'y'])
  const cut = folded([para('a', 14), para('b', 20), fence, para('c', 20), 'End.'].join('\n\n'), 100)
  expect(cut?.hidden).toBe(40)
  expect(cut?.text.includes(fence)).toBe(true)
})

test('a first block over the limit stays whole, and long lines count by the rows they take', () => {
  expect(folded(para('a', 60), 100)).toBe(null)
  expect(folded(['Short.', 'word '.repeat(300), 'End.'].join('\n\n'), 100)?.hidden).toBe(15)
})

test('what the person must decide or know is never cut', () => {
  const options = '- one\n- two\n- three\n- four\n- five\n- six'
  const cut = folded([para('a', 14), para('b', 20), 'Choose before I go on:', options].join('\n\n'), 100)
  expect(cut?.hidden).toBe(20)
  expect(cut?.text.endsWith(`Choose before I go on:\n\n${options}`)).toBe(true)
  const warned = folded([para('a', 14), para('b', 20), 'Two tests failed.', para('c', 9), 'End.'].join('\n\n'), 100)
  expect(warned?.text).toContain('Two tests failed.')
  for (const line of ['Should I deploy it now? It takes five minutes.', '部署吗？', 'The build crashed with a TypeError.', 'I could not run the tests.', 'The login test is broken.', 'This is untested on macOS.'])
    expect(folded([para('a', 14), para('b', 20), line, para('c', 9), 'End.'].join('\n\n'), 100)?.text).toContain(line)
})
