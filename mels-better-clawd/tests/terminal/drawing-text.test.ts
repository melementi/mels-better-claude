import { expect, test } from 'claude-code/testing'

import { hasThumbnails, unfitIn } from '../../hooks/terminal/can-show'
import { DRAW_NOTE } from '../../hooks/terminal/draw-note'
import { cellOf, cellsOf, firstError, hashOf, imagesIn, localPath, oneLine, pngSize, roomOf, typstString, withoutPage } from '../../hooks/terminal/drawing-text'
import { typstCall } from '../../hooks/terminal/typst'

// The pure parts of the pictures in the conversation: sizes, the text for Typst, its errors, and the files a reply names.

test('a picture stays inside the reply and a share of the screen, whatever the terminal says of itself', () => {
  expect(roomOf({ columns: 120, rows: 50 })).toEqual({ columns: 116, rows: 35 })
  // a small resize makes nothing anew
  expect(roomOf({ columns: 122, rows: 50 })).toEqual(roomOf({ columns: 120, rows: 50 }))
  expect(roomOf({ columns: 400, rows: 900 })).toEqual({ columns: 120, rows: 255 })
  expect(roomOf({ columns: 10, rows: 3 })).toEqual({ columns: 16, rows: 6 })
  expect(cellOf({ width: 9, height: 19 })).toEqual({ width: 9, height: 19, scale: 1 })
  for (const none of [undefined, null, { width: 0, height: 0 }, { width: NaN, height: 20 }, { width: 5000, height: 20 }]) expect(cellOf(none)).toEqual({ width: 10, height: 20, scale: 2 })
})

test('the cells keep the shape of the picture and never make it larger', () => {
  const cell = { width: 10, height: 20 }
  const room = { columns: 100, rows: 30 }
  expect(cellsOf({ width: 330, height: 180 }, cell, room)).toEqual({ columns: 33, rows: 9 })
  expect(cellsOf({ width: 16, height: 16 }, cell, room)).toEqual({ columns: 2, rows: 1 })
  expect(cellsOf({ width: 1, height: 1 }, cell, room)).toEqual({ columns: 1, rows: 1 })
  for (const size of [{ width: 4000, height: 900 }, { width: 900, height: 4000 }, { width: 1600, height: 901 }]) {
    const { columns, rows } = cellsOf(size, cell, room)
    expect(columns <= 100 && rows <= 30).toBe(true)
    expect(Math.abs((columns * 10) / (rows * 20) / (size.width / size.height) - 1)).toBeLessThan(0.1)
  }
})

test('a PNG says its size; anything else is none', () => {
  expect(pngSize('iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0CAIAAABqhmJG')).toEqual({ width: 320, height: 180 })
  for (const bad of ['', 'AAAA', '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgH', '%%%', 'iVBORw0KGgo=']) expect(pngSize(bad)).toBe(null)
})

test('a drawing goes into the page as one string, and cannot end it', () => {
  expect(typstString('a"b\\c\n#d')).toBe('"a\\"b\\\\c\n#d"')
  expect(withoutPage('#set page(width: auto, margin: (x: 3pt))\n#rect[a]')).toBe('\n#rect[a]')
  expect(withoutPage('#rect[#set page(width: 3pt)]')).toBe('#rect[#set page(width: 3pt)]')
  expect(hashOf('a') !== hashOf('b')).toBe(true)
  expect(hashOf('a')).toMatch(/^[0-9a-f]{32}$/)
})

test('the command holds none of the text and the shell only on Linux', () => {
  const o = { typst: '/bin/typst', root: '/c/empty', packages: '/p', none: '/c/none', ppi: 109.09, out: '/c/a.png' }
  const bare = typstCall({ ...o, isLinux: false })
  expect(bare[0]).toBe('/bin/typst')
  expect(bare).toContain('-')
  const limited = typstCall({ ...o, isLinux: true })
  expect(limited.slice(0, 2)).toEqual(['/bin/sh', '-c'])
  expect(limited[2]).toBe('ulimit -d 4194304 2>/dev/null; exec "$@"')
  expect(limited.slice(4)).toEqual(bare)
})

test('an error is one short line without control characters or paths of the computer', () => {
  expect(firstError('/home/x/<stdin>:3:4: warning: unknown font family: inter\n/home/x/<stdin>:75:9: error: unknown variable: cetz\n')).toBe('unknown variable: cetz')
  expect(firstError('<stdin>:1:1: error: file not found (searched at /home/someone/.cache/x.txt)')).toBe('file not found')
  expect(firstError('<stdin>:1:1: error: failed to download package (https://packages.typst.org/x: refused)')).toContain('only the packages')
  expect(firstError('')).toBe('Typst stopped without saying why')
  expect(oneLine('a\x1b]52;c;x\x07b\u202ec\u009b2J')).toBe('a ]52;c;x b c 2J')
  expect(firstError(`<stdin>:1:1: error: ${'x'.repeat(900)}`).length).toBe(160)
})

test('a path is a file of this computer or nothing', () => {
  const cases: [string, string | null][] = [
    ['/a/b c.png', '/a/b c.png'],
    ['pics/a.png', 'pics/a.png'],
    ['~/a.png', '/home/me/a.png'],
    ['C:\\Users\\me\\a.png', 'C:\\Users\\me\\a.png'],
    ['file:///a/b%20c.png', '/a/b c.png'],
    ['file:///C:/a.png', 'C:/a.png'],
    ['file://server/share/a.png', null],
    ['\\\\server\\share\\a.png', null],
    ['//server/share/a.png', null],
    ['\\??\\UNC\\server\\share\\a.png', null],
    ['/??/UNC/server/share/a.png', null],
    ['https://example.com/a.png', null],
    ['data:image/png', null],
    ['file:///a/%E0%A4%A.png', null],
    ['a\x07.png', null],
    ['', null],
  ]
  for (const [written, path] of cases) expect([written, localPath(written, '/home/me')]).toEqual([written, path])
})

test('a reply names its images in order, each once, and none out of code', () => {
  const found = (text: string) => imagesIn(text, '/home/me').map(i => i.path)
  expect(imagesIn('See ![The plan](/a/plan.png).', '')).toEqual([{ path: '/a/plan.png', alt: 'The plan' }])
  expect(found('![a](<my photo.jpg>) ![b](my other photo.jpg) ![c](a (1).png "title") ![d](C:\\My Pics\\x.PNG)')).toEqual(['my photo.jpg', 'my other photo.jpg', 'a (1).png', 'C:\\My Pics\\x.PNG'])
  expect(found('![a](x.png) ![b](x.png) [link](y.png) ![c](z.txt) ![d](https://e.com/z.png)')).toEqual(['x.png'])
  expect(found('```md\n![a](x.png)\n```\n`![b](y.png)` ![c](z.svg)')).toEqual(['z.svg'])
  expect(found('~~~\n![a](x.png)\nnever closed')).toEqual([])
  expect(found('![cut off](x.pn')).toEqual([])
  expect(found('![a](/tmp/my%20file.png) ![b](/tmp/100%.png) ![c](%5C%5Chost%5Cshare%5Cx.png) ![d](%2F%2Fhost/x.png)')).toEqual(['/tmp/my file.png', '/tmp/100%.png'])
})

test('where pictures show: Windows with the variable set, Rio and SSH with a fix that names it', () => {
  expect(unfitIn({ CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }, true)).toBe(null)
  const cases = [unfitIn({ TERM: 'xterm-256color' }, true), unfitIn({ TERM_PROGRAM: 'rio' }), unfitIn({ SSH_CONNECTION: '1', TERM: 'xterm-256color' })]
  for (const unfit of cases) {
    expect(unfit?.help).toContain('CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1')
    expect(unfit?.help).toContain('Rio 0.5.32')
    expect((unfit?.why ?? '').length).toBeLessThanOrEqual(44)
  }
  expect(unfitIn({ SSH_CONNECTION: '1', TERM: 'xterm-256color', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' })).toBe(null)
})

test('Claude Code shows the images Claude reads by itself in some terminals', () => {
  expect(hasThumbnails({ TERM: 'xterm-kitty' })).toBe(true)
  expect(hasThumbnails({ TERM: 'xterm-kitty', CLAUDE_CODE_IMAGE_THUMBNAILS: '0' })).toBe(false)
  expect(hasThumbnails({ TERM: 'xterm-256color', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' })).toBe(false)
  expect(hasThumbnails({ TERM: 'xterm-256color', CLAUDE_CODE_IMAGE_THUMBNAILS: '1' })).toBe(true)
})

test('the note stays short', () => {
  expect(DRAW_NOTE.length).toBeLessThan(1400)
})
