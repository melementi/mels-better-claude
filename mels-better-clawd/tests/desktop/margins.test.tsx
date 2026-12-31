// The margins of what stands above the message box: MARGIN px on every side, from the app's own padding (12 px at the sides,
// 14 px above and below) and its units. How it looks is measured in the app's renderer by hand; this holds the sums
import { expect, test } from 'claude-code/testing'
import { APP_SIDE, BUTTON_OUT, CARD_MARGINS, COLUMN, MARGIN, OVER_TEXT, hug } from '../../hooks/desktop/margins'

type Node = { type?: string; props: Record<string, number>; children?: Node[] }
const $ = { ui: { resolve: () => ({ Box: (p: Record<string, unknown>) => ({ type: 'Box', props: p, children: p.children }) }) } } as never
const drawn = (surface: string, isTextFirst: boolean) => hug($, { surface } as never, { type: 'Text', props: {}, children: ['x'] } as never, isTextFirst) as unknown as Node
const kids = (n: Node) => (n.children ?? (n.props.children as unknown as Node[]) ?? []) as Node[]

for (const isTextFirst of [true, false]) {
  test(`the band has the same margin on all four sides (${isTextFirst ? 'words' : 'an edge'} first)`, () => {
    const all = drawn('desktop', isTextFirst)
    const [over, , under] = kids(all)
    expect(kids(all)).toHaveLength(3)
    // with no gap at all the app adds room of its own round filled buttons
    expect(all.props.gap).toBeGreaterThan(0)
    expect(Math.abs(APP_SIDE + all.props.marginX! * COLUMN - MARGIN)).toBeLessThan(0.1)
    expect(Math.abs(14 + over!.props.marginTop! * 10 + (isTextFirst ? OVER_TEXT : 0) - MARGIN)).toBeLessThan(0.1)
    expect(Math.abs(14 + under!.props.marginBottom! * 10 - MARGIN)).toBeLessThan(0.1)
  })
}

test('a card has the same margin inside, and mobile keeps its own', () => {
  expect(Math.abs(CARD_MARGINS.paddingX * COLUMN - MARGIN)).toBeLessThan(0.1)
  expect(Math.abs(CARD_MARGINS.paddingTop * 10 + OVER_TEXT - MARGIN)).toBeLessThan(0.1)
  expect(Math.abs(CARD_MARGINS.paddingBottom * 10 - BUTTON_OUT - MARGIN)).toBeLessThan(0.1)
  expect(drawn('mobile', false).type).toBe('Text')
})
