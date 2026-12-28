import { expect, test } from 'claude-code/testing'

import { cellText, columnsOf } from '../../hooks/shared/columns'

// only a terminal draws these measures into cells, so the drawn cases are the CLI mod's; the code is shared and edited
// here, so what those cases pin is pinned on the functions too

test('a title takes the columns the engine gives its Text, wide characters and emoji two', () => {
  const titles = [
    ['設定の確認', 10],
    ['⚠️ Fix login', 12],
    ['1️⃣ Setup', 8],
    ['👨‍💻 Dev setup', 12],
    ['🇷🇺 Russia', 9],
    ['éclair', 6],
    ['हिन्दी परीक्षण', 9],
    ['ทำงานต่อ', 7],
    ['প্রকল্প পরীক্ষা', 10],
    ['🈐 ok', 5],
  ] as const
  for (const [title, want] of titles) expect([title, columnsOf(title)]).toEqual([title, want])
})

test('the text of a Raster holds one-column characters only', () => {
  for (const s of ['✅ Tests', '⚠️ Risks', 'Re\u00adview e\u0301clair ส่งงาน', `Проверка ✅ тестов\u200b ${'x'.repeat(50)}😀😀`]) {
    const bad = [...cellText(s)].map(c => c.codePointAt(0) ?? 0).filter(cp => cp > 0xffff || cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || [0x2705, 0xfe0f, 0xad, 0x301, 0xe48, 0x200b].includes(cp))
    expect([s, bad]).toEqual([s, []])
  }
})

test('a cluster of letters keeps every letter that fills a cell', () => {
  expect(cellText('ทำงาน')).toBe('ทำงาน')
  expect(cellText('प्रगति')).toBe('परगत')
})
