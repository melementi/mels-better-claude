// The one look of the desktop's cards: the settings window, the note, the Next steps card and the side chat.

// a card's plate and edge: grey let through, so it stands off a light page and a dark one alike
export const PLATE = '#80808012'
export const EDGE = '#80808040'
// what takes a bar or a card away: a Button has no colour of its own, so a Text in it carries this one, the theme's red
export const CLOSE = 'error'
// what stands out on a card: the recommended row, the person's own words in the side chat
export const PICKED = '#2C84DB1F'
export const PICKED_EDGE = '#2C84DB66'
export const CARD = { flexDirection: 'column', paddingX: 2, paddingY: 1, borderStyle: 'round', borderColor: EDGE, backgroundColor: PLATE } as const
