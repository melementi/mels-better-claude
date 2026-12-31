import { expect, test } from 'claude-code/testing'

import { joined } from '../../hooks/shared/join-cli'
import { moveIn } from '../../hooks/shared/move-in'
import { NAME } from '../../hooks/name'

const FOLDER = '/u/.claude/plugins/store'
const OLD = ['mels-better-claude', 'mel-progress']
const fileOf = (mod: string) => `${mod}_mel-mods-0123456789ab.json`

type Given = { own?: Record<string, unknown>; files?: Record<string, string> }

// an engine as far as moving in asks one
function fake({ own = {}, files = {} }: Given = {}) {
  const store = new Map<string, unknown>(Object.entries(own))
  // the write the next reload cuts the mod off at, and a key chosen just before it is written
  const trouble = { keys: 0, meanwhile: '' }
  const $ = {
    plugin: { root: `/u/.claude/plugins/cache/mel-mods/${NAME}/1.0.0` },
    store: {
      get: async (k: string) => store.get(k),
      set: async (k: string, v: unknown, condition?: { ifVersion: number }) => {
        if (trouble.keys > 0 && --trouble.keys === 0) throw new Error('the mod reloaded')
        // a choice another session makes just before this write lands
        if (k === trouble.meanwhile) store.set(k, 'chosen meanwhile')
        if (condition?.ifVersion === 0 && store.has(k)) return { isSet: false, version: 1 }
        store.set(k, v)
        return condition && { isSet: true, version: 1 }
      },
      delete: async (k: string) => void store.delete(k),
      keys: async () => [...store.keys()],
    },
    fs: {
      list: async (path: string) => (path === FOLDER ? Object.keys(files).map(name => ({ name, kind: 'file' })) : []),
      read: async (path: string) => files[path.slice(FOLDER.length + 1)],
    },
  }
  return { $: $ as never, store, files, trouble }
}

const held = (o: unknown) => JSON.stringify(o)

test('the first old store that exists is taken, mels-better-claude before mel-progress', async () => {
  const both = fake({ files: { [fileOf('mel-progress')]: held({ autoclose: false, older: 1 }), [fileOf('mels-better-claude')]: held({ autoclose: true }) } })
  expect(await moveIn(both.$, OLD)).toBe(true)
  expect(both.store.get('autoclose')).toBe(true)
  expect(both.store.has('older')).toBe(false)
  expect(both.store.get('moved')).toEqual({ store: true, cli: true })
  const one = fake({ files: { [fileOf('mel-progress')]: held({ older: 1, 'plans:s1': [] }) } })
  expect(await moveIn(one.$, OLD)).toBe(true)
  expect(one.store.get('older')).toBe(1)
})

test('it happens once, by the marker and not by the store being empty', async () => {
  const f = fake({ own: { mine: 1 }, files: { [fileOf('mels-better-claude')]: held({ theirs: 2 }) } })
  expect(await moveIn(f.$, OLD)).toBe(true)
  expect(f.store.get('theirs')).toBe(2)
  f.store.delete('theirs')
  expect(await moveIn(f.$, OLD)).toBe(false)
  expect(f.store.has('theirs')).toBe(false)
  // a first start with no old store takes none later, so a stale one cannot arrive months on
  const fresh = fake()
  expect(await moveIn(fresh.$, OLD)).toBe(false)
  fresh.files[fileOf('mel-progress')] = held({ stale: 1 })
  expect(await moveIn(fresh.$, OLD)).toBe(false)
  expect(fresh.store.has('stale')).toBe(false)
})

test('a key the new store has is not overwritten, and a move cut off half way goes on', async () => {
  const f = fake({ own: { a: 'mine' }, files: { [fileOf('mels-better-claude')]: held({ a: 'old', b: 2, c: 3, moved: { options: ['twinkle'] } }) } })
  // the second write is cut
  f.trouble.keys = 2
  await expect(moveIn(f.$, OLD)).rejects.toThrow()
  expect(f.store.has('moved')).toBe(false)
  f.store.set('b', 'chosen since')
  expect(await moveIn(f.$, OLD)).toBe(true)
  expect([f.store.get('a'), f.store.get('b'), f.store.get('c')]).toEqual(['mine', 'chosen since', 3])
  expect(f.store.get('moved')).toEqual({ store: true, cli: true })
})

test('a choice made while moving is not overwritten', async () => {
  const f = fake({ files: { [fileOf('mels-better-claude')]: held({ a: 'old' }) } })
  f.trouble.meanwhile = 'a'
  expect(await moveIn(f.$, OLD)).toBe(false)
  expect(f.store.get('a')).toBe('chosen meanwhile')
  expect(f.store.get('moved')).toEqual({ store: true, cli: true })
})

test('a damaged old file gives defaults and no error, and is tried again', async () => {
  for (const bad of ['', '{"a":', '[1]', 'null']) {
    const f = fake({ files: { [fileOf('mels-better-claude')]: bad, [fileOf('mel-progress')]: held({ stale: 1 }) } })
    expect(await moveIn(f.$, OLD)).toBe(false)
    expect([...f.store.keys()]).toEqual([])
    f.files[fileOf('mels-better-claude')] = held({ a: 1 })
    expect(await moveIn(f.$, OLD)).toBe(true)
    expect(f.store.get('a')).toBe(1)
  }
})

test('two computers\' stores take the same file, which is only read', async () => {
  const text = held({ autoclose: false })
  const files = { [fileOf('mels-better-claude')]: text }
  const first = fake({ files })
  const second = fake({ files })
  expect([await moveIn(first.$, OLD), await moveIn(second.$, OLD)]).toEqual([true, true])
  expect([first.store.get('autoclose'), second.store.get('autoclose')]).toEqual([false, false])
  expect(files).toEqual({ [fileOf('mels-better-claude')]: text })
})

// ---------- the terminal mod's store, joined to one this mod had before ----------
const CLI = 'mels-better-clawd-cli'
const NAMES = [CLI, ...OLD]

test('a computer that had only the terminal mod keeps all it held', async () => {
  const held_ = { nextSteps: 'everywhere', shade: 'light', autoclose: false, 'plans:s1': [], moved: { store: true } }
  const f = fake({ files: { [fileOf(CLI)]: held(held_), [fileOf('mels-better-claude')]: held({ autoclose: true }) } })
  expect(await moveIn(f.$, NAMES)).toBe(true)
  expect(Object.fromEntries(f.store)).toEqual({ ...held_, moved: { store: true, cli: true } })
  expect(await moveIn(f.$, NAMES)).toBe(false)
})

test('with both, each screen keeps its own choices, once', async () => {
  const own = {
    moved: { store: true }, noticeOff: true, nextSteps: 'off', autoclose: true, sounds: false,
    view: { terminal: { tools: 'full' }, app: { tools: 'compact' }, backdrop: 'koi-pond' },
    tuning2: { v: 2, pace: 'calm', rowCount: 5, duties: { next: { model: 'opus', effort: 'low' }, chat: { model: 'auto', effort: 'auto' } }, flags: { motion: true, shortReplies: true, learn: false } },
    past: { jobs: [{ t: 'b', s: 2, i: 20 }], agents: [] },
  }
  const cli = {
    moved: { store: true }, nextSteps: 'terminal', autoclose: false, sounds: true, shade: 'dark', promptButtons: false, 'plans:s9': [{}], closed: [],
    view: { terminal: { tools: 'hidden' }, app: { tools: 'hidden' } },
    tuning2: { v: 2, pace: 'often', rowCount: 8, duties: { next: { model: 'haiku', effort: 'low' }, chat: { model: 'sonnet', effort: 'low' } }, flags: { motion: false, shortReplies: false, learn: true } },
    past: { jobs: [{ t: 'a', s: 1, i: 10 }, { t: 'b', s: 2, i: 20 }], agents: [] },
  }
  const f = fake({ own, files: { [fileOf(CLI)]: held(cli) } })
  expect(await moveIn(f.$, NAMES)).toBe(true)
  const now = Object.fromEntries(f.store) as Record<string, any>
  expect([now.nextSteps, now.autoclose, now.sounds, now.shade, now.promptButtons]).toEqual(['terminal', false, false, 'dark', false])
  expect([now.view.terminal.tools, now.view.app.tools, now.view.backdrop]).toEqual(['hidden', 'compact', 'koi-pond'])
  // changed in both: this store's; changed in one: that one's; a feature of one screen: that screen's
  expect([now.tuning2.pace, now.tuning2.duties.next.model, now.tuning2.rowCount, now.tuning2.duties.chat.model]).toEqual(['calm', 'opus', 8, 'sonnet'])
  expect([now.tuning2.flags.motion, now.tuning2.flags.shortReplies, now.tuning2.flags.learn]).toEqual([true, false, false])
  expect(now.past.jobs.map((p: { t: string }) => p.t)).toEqual(['a', 'b'])
  // bars are looked up in the other store when their session is opened (saved.ts)
  expect([f.store.has('plans:s9'), f.store.has('closed'), f.store.has('noticeOff')]).toEqual([false, false, false])
  expect(now.moved).toEqual({ store: true, cli: true })
  // once: a choice made later stays
  f.store.set('shade', 'auto')
  expect(await moveIn(f.$, NAMES)).toBe(false)
  expect(f.store.get('shade')).toBe('auto')
})

test('a computer with the desktop mod alone: next steps stay with the app, so no terminal session starts to cost', async () => {
  const f = fake({ own: { moved: { store: true }, nextSteps: 'everywhere', autoclose: false } })
  expect(await moveIn(f.$, NAMES)).toBe(true)
  expect([f.store.get('nextSteps'), f.store.get('autoclose')]).toEqual(['apps', false])
})

test('next steps after the joining, by where they were on', () => {
  const after = (own: unknown, cli: unknown) => Object.fromEntries(joined({ nextSteps: own }, { nextSteps: cli })).nextSteps
  expect([after('everywhere', 'terminal'), after('everywhere', 'off'), after('off', 'everywhere'), after('off', 'off'), after(undefined, 'terminal')]).toEqual(['everywhere', 'apps', 'terminal', 'off', 'terminal'])
})

test('a joining cut off half way comes to the same, and a damaged terminal store is tried again', async () => {
  const own = { moved: { store: true }, nextSteps: 'everywhere', view: { app: { tools: 'compact' } } }
  const files = { [fileOf(CLI)]: held({ nextSteps: 'off', shade: 'dark', view: { terminal: { tools: 'hidden' } } }) }
  const whole = fake({ own, files })
  await moveIn(whole.$, NAMES)
  for (const at of [1, 2, 3, 4]) {
    const f = fake({ own, files })
    f.trouble.keys = at
    await expect(moveIn(f.$, NAMES)).rejects.toThrow()
    f.trouble.keys = 0
    await moveIn(f.$, NAMES)
    expect(Object.fromEntries([...f.store].sort())).toEqual(Object.fromEntries([...whole.store].sort()))
  }
  // meanwhile Next steps already stays with the app, and a choice made since holds
  const bad = fake({ own, files: { [fileOf(CLI)]: '{"a":' } })
  await moveIn(bad.$, NAMES)
  expect([bad.store.get('nextSteps'), bad.store.get('moved')]).toEqual(['apps', { store: true, next: true }])
  bad.store.set('nextSteps', 'everywhere')
  expect(await moveIn(bad.$, NAMES)).toBe(false)
  expect(bad.store.get('nextSteps')).toBe('everywhere')
  bad.files[fileOf(CLI)] = held({ nextSteps: 'terminal', shade: 'dark' })
  expect(await moveIn(bad.$, NAMES)).toBe(true)
  expect([bad.store.get('nextSteps'), bad.store.get('shade'), bad.store.get('moved')]).toEqual(['everywhere', 'dark', { store: true, cli: true }])
})

test('what the terminal mod still held of an app\'s switches does not come back', async () => {
  const f = fake({ own: { moved: { store: true }, tuning2: { v: 2, flags: { motion: false, cache: true } } }, files: { [fileOf(CLI)]: held({ tuning2: { v: 2, flags: { motion: true, cache: false } } }) } })
  await moveIn(f.$, NAMES)
  const { flags } = f.store.get('tuning2') as { flags: Record<string, boolean> }
  expect([flags.motion, flags.cache]).toEqual([false, true])
})

test('choices that were never marked are joined all the same', async () => {
  const f = fake({ own: { nextSteps: 'everywhere', view: { app: { tools: 'compact' } } }, files: { [fileOf(CLI)]: held({ nextSteps: 'off', view: { terminal: { tools: 'hidden' } } }), [fileOf('mels-better-claude')]: held({ autoclose: false }) } })
  expect(await moveIn(f.$, NAMES)).toBe(true)
  const view = f.store.get('view') as Record<string, { tools: string }>
  expect([f.store.get('nextSteps'), view.terminal!.tools, view.app!.tools, f.store.get('autoclose')]).toEqual(['apps', 'hidden', 'compact', false])
})

test('a new computer without a store folder is marked at once, so what is chosen there stays as chosen', async () => {
  const f = fake()
  ;(f.$ as unknown as { fs: { list: unknown } }).fs.list = async () => { throw new Error('ENOENT: no such file or directory') }
  expect(await moveIn(f.$, NAMES)).toBe(false)
  f.store.set('nextSteps', 'everywhere')
  expect(await moveIn(f.$, NAMES)).toBe(false)
  expect(f.store.get('nextSteps')).toBe('everywhere')
})
