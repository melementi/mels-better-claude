import { expect, test } from 'claude-code/testing'

import { moveIn, moveOptions } from '../../hooks/shared/move-in'
import { NAME } from '../../hooks/name'

const FOLDER = '/u/.claude/plugins/store'
const OLD = ['mels-better-claude', 'mel-progress']
const ENTRIES = ['mels-better-clawd', 'mels-better-claude']
const fileOf = (mod: string) => `${mod}_mel-mods-0123456789ab.json`

type Given = { own?: Record<string, unknown>; files?: Record<string, string>; configs?: Record<string, { options?: Record<string, unknown> }> }

// an engine as far as moving in asks one
function fake({ own = {}, files = {}, configs = {} }: Given = {}) {
  const store = new Map<string, unknown>(Object.entries(own))
  const sets: [string, unknown][] = []
  // the option the next reload cuts the mod off at, and the option the engine refuses
  const trouble = { cut: '', deny: '', keys: 0, meanwhile: '' }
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
    settings: { read: async ({ key }: { key: string }) => (key === 'pluginConfigs' ? configs : undefined) },
    config: {
      set: async ({ key, value }: { key: string; value: unknown }) => {
        if (key === `${NAME}.${trouble.deny}`) return { deny: 'no /config row' }
        sets.push([key.slice(NAME.length + 1), value])
        const mine = (configs[`${NAME}@mel-mods`] ??= { options: {} })
        ;(mine.options ??= {})[key.slice(NAME.length + 1)] = value
        if (key === `${NAME}.${trouble.cut}`) throw new Error('the mod reloaded')
        return { value }
      },
    },
  }
  return { $: $ as never, store, sets, files, configs, trouble }
}

const held = (o: unknown) => JSON.stringify(o)

test('the first old store that exists is taken, mels-better-claude before mel-progress', async () => {
  const both = fake({ files: { [fileOf('mel-progress')]: held({ autoclose: false, older: 1 }), [fileOf('mels-better-claude')]: held({ autoclose: true }) } })
  expect(await moveIn(both.$, OLD)).toBe(true)
  expect(both.store.get('autoclose')).toBe(true)
  expect(both.store.has('older')).toBe(false)
  expect(both.store.get('moved')).toEqual({ store: true })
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
  expect(f.store.get('moved')).toEqual({ store: true })
})

test('a choice made while moving is not overwritten', async () => {
  const f = fake({ files: { [fileOf('mels-better-claude')]: held({ a: 'old' }) } })
  f.trouble.meanwhile = 'a'
  expect(await moveIn(f.$, OLD)).toBe(false)
  expect(f.store.get('a')).toBe('chosen meanwhile')
  expect(f.store.get('moved')).toEqual({ store: true })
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

test('both mods take the same file, which is only read', async () => {
  const text = held({ autoclose: false })
  const files = { [fileOf('mels-better-claude')]: text }
  const first = fake({ files })
  const second = fake({ files })
  expect([await moveIn(first.$, OLD), await moveIn(second.$, OLD)]).toEqual([true, true])
  expect([first.store.get('autoclose'), second.store.get('autoclose')]).toEqual([false, false])
  expect(files).toEqual({ [fileOf('mels-better-claude')]: text })
})

const OPTIONS = { twinkle: false, doneBarSeconds: 90, minAnswerChars: 0, suggestSkills: false }
const ALL = Object.entries(OPTIONS)

// only the terminal mod moves options: Claude Code moves the desktop mod's with the rename, and its own entry there has
// one of the old names
if (NAME.endsWith('-cli')) {
  test('the four options are read from the mels-better-clawd entry, else the mels-better-claude one', async () => {
    const clawd = fake({ configs: { 'mels-better-claude@mel-mods': { options: { twinkle: true } }, 'mels-better-clawd@mel-mods': { options: OPTIONS } } })
    await moveOptions(clawd.$, ENTRIES)
    expect(clawd.sets).toEqual(ALL)
    expect(clawd.store.get('moved')).toEqual({ options: Object.keys(OPTIONS) })
    const claude = fake({ configs: { 'mels-better-claude@other': { options: OPTIONS } } })
    await moveOptions(claude.$, ENTRIES)
    expect(claude.sets).toEqual(ALL)
    // once
    claude.configs[`${NAME}@mel-mods`] = { options: {} }
    await moveOptions(claude.$, ENTRIES)
    expect(claude.sets).toEqual(ALL)
  })

  test('no old entry leaves the defaults, for good; a value of the wrong kind is not set', async () => {
    const none = fake({ configs: { 'another@mel-mods': { options: OPTIONS } } })
    await moveOptions(none.$, ENTRIES)
    expect([none.sets, none.store.get('moved')]).toEqual([[], { options: Object.keys(OPTIONS) }])
    // set on the old mod's successor months on: not copied here
    none.configs['mels-better-clawd@mel-mods'] = { options: OPTIONS }
    await moveOptions(none.$, ENTRIES)
    expect(none.sets).toEqual([])
    const odd = fake({ configs: { 'mels-better-claude@mel-mods': { options: { twinkle: 'no', doneBarSeconds: 5 } } } })
    await moveOptions(odd.$, ENTRIES)
    expect(odd.sets).toEqual([['doneBarSeconds', 5]])
  })

  test('each option is marked when done, so a reload goes on with the next; a refused one is tried again', async () => {
    const f = fake({ configs: { 'mels-better-claude@mel-mods': { options: OPTIONS } }, own: { moved: { store: true } } })
    f.trouble.cut = 'doneBarSeconds'
    await expect(moveOptions(f.$, ENTRIES)).rejects.toThrow()
    expect(f.store.get('moved')).toEqual({ store: true, options: ['twinkle'] })
    f.trouble.cut = ''
    f.trouble.deny = 'minAnswerChars'
    await moveOptions(f.$, ENTRIES)
    // doneBarSeconds was written before the cut, so it is not set twice
    expect(f.sets).toEqual([['twinkle', false], ['doneBarSeconds', 90], ['suggestSkills', false]])
    expect(f.store.get('moved')).toEqual({ store: true, options: ['twinkle', 'doneBarSeconds', 'suggestSkills'] })
    f.trouble.deny = ''
    await moveOptions(f.$, ENTRIES)
    expect(f.sets.at(-1)).toEqual(['minAnswerChars', 0])
  })

  test('an option the person set on the new mod stays', async () => {
    const f = fake({ configs: { 'mels-better-claude@mel-mods': { options: OPTIONS }, [`${NAME}@mel-mods`]: { options: { doneBarSeconds: 7 } } } })
    await moveOptions(f.$, ENTRIES)
    expect(f.sets).toEqual(ALL.filter(([k]) => k !== 'doneBarSeconds'))
    expect(f.configs[`${NAME}@mel-mods`]?.options?.doneBarSeconds).toBe(7)
  })
}
