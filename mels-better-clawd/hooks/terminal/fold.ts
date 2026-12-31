// A long reply cut to its beginning and its last lines for the screen. Claude's message stays whole: ctrl+o, /copy and the
// conversation have all of it. No engine import, so a plugin test can read it.

// rows kept before the mark
const HEAD_MAX = 14
// a cut that saves less than this only gets in the way
const SAVES_MIN = 8

const KEEPS = /[？؟]|\?(?=[\s*_`"')\]]|$)|error|\b(warn|fail|delet|crash|broken|blocked|unable|cannot|can['’]t|(could|did|does|would)(n['’]t| not)|un(tested|verified)|not (tested|verified|checked))/i

type Block = { text: string; rows: number; isFence: boolean }

const rowsOf = (text: string, columns: number) => text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / Math.max(20, columns))), 0)

// what blank lines part, a fence being one block whatever is in it
export function blocksOf(text: string, columns: number): Block[] {
  const blocks: Block[] = []
  let held: string[] = []
  let fence = ''
  let hadFence = false
  const flush = () => {
    if (held.length > 0) blocks.push({ text: held.join('\n'), rows: rowsOf(held.join('\n'), columns), isFence: hadFence })
    held = []
    hadFence = false
  }
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence !== '') {
      if (mark && mark[1]![0] === fence[0] && mark[1]!.length >= fence.length && mark[2]!.trim() === '') fence = ''
    } else if (mark && !(mark[1]![0] === '`' && mark[2]!.includes('`'))) {
      fence = mark[1]!
      hadFence = true
    } else if (line.trim() === '') {
      flush()
      continue
    }
    held.push(line)
  }
  flush()
  return blocks
}

// null: it is short enough as it is. A drawing says much in little text, so fences are kept, wherever they stand
export function folded(text: string, columns: number): { text: string; hidden: number } | null {
  const blocks = blocksOf(text, columns)
  const last = blocks.length - 1
  const keeps = new Set<number>()
  let rows = 0
  for (const [i, b] of blocks.entries()) {
    if (i > 0 && rows + b.rows > HEAD_MAX) break
    keeps.add(i)
    rows += b.rows
  }
  // a question stays, and what warns or failed, as far as English words tell
  for (const [i, b] of blocks.entries()) if (b.isFence || KEEPS.test(b.text)) keeps.add(i)
  // the end is where a reply says what it needs from the person: the last block, and with a list what leads up to it
  for (let i = last; i >= 0; i--) {
    keeps.add(i)
    if (!/^\s*([-*+]|\d+[.)])\s/.test(blocks[i]!.text)) break
  }
  const hidden = blocks.reduce((n, b, i) => n + (keeps.has(i) ? 0 : b.rows), 0)
  if (hidden < SAVES_MIN) return null
  const out: string[] = []
  let isMarked = false
  for (const [i, b] of blocks.entries()) {
    if (keeps.has(i)) out.push(b.text)
    else if (!isMarked) {
      isMarked = true
      out.push(`*… ${hidden} more lines, ctrl+o shows them*`)
    }
  }
  return { text: out.join('\n\n'), hidden }
}
