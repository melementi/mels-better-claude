import { read, atom } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { live } from '../../hooks/shared/live'
import { restorePlans, saveNow } from '../../hooks/shared/saved'
import type { Plan } from '../../types'
import { NAME } from '../../hooks/name'

const FOLDER = '/u/.claude/plugins/store'
const OTHER = `${NAME}-cli`
const FILE = `${OTHER}_mel-mods-0123456789ab.json`
const OLD_FILE = 'mels-better-claude_mel-mods-0123456789ab.json'
const plans = atom({ plugin: 'mels-better-clawd', key: 'plans' } as const, [])

// a bar last worked on at `at`; the fake clock reads 1_000_000, so that is when a bar is closed here
const NOW = 1_000_000
const bar = (id: string, at = 1, more: Record<string, unknown> = {}): Plan => ({
  id, title: id, kind: 'plan', state: 'done', note: null, startedAt: 1,
  stages: [{ name: 'One', steps: [{ title: 'A', status: 'done', substeps: [], doneAt: at }] }],
  ...more,
}) as never

// one mod in one session: its state, its store (shared by the mod's sessions), and the older store's file
function fake(store = new Map<string, unknown>(), files: Record<string, string> = {}) {
  const state = new Map<string, { value: unknown; version: number }>()
  const writes: string[] = []
  const listed: string[] = []
  const $ = {
    plugin: { root: `/u/.claude/plugins/cache/mel-mods/${NAME}/1.0.0` },
    clock: { now: async () => NOW },
    state: {
      get: async (ref: { key: string }) => state.get(ref.key) ?? { value: undefined, version: 0 },
      set: async (ref: { key: string }, value: unknown) => {
        const version = (state.get(ref.key)?.version ?? 0) + 1
        state.set(ref.key, { value, version })
        return { isSet: true, version }
      },
    },
    store: {
      get: async (k: string) => store.get(k),
      set: async (k: string, v: unknown) => void store.set(k, v),
      delete: async (k: string) => void store.delete(k),
      keys: async () => [...store.keys()],
    },
    fs: {
      list: async (path: string) => (listed.push(path), path === FOLDER ? Object.keys(files).map(name => ({ name, kind: 'file' })) : []),
      read: async (path: string) => files[path.slice(FOLDER.length + 1)],
      write: async (path: string) => void writes.push(path),
    },
  }
  const show = async (list: Plan[]) => void (await $.state.set({ key: 'plans' }, list))
  const shown = async () => ((await read($ as never, plans)) as Plan[]).map(p => p.id)
  return { $: $ as never, store, files, writes, listed, show, shown }
}

const theirs = (id: string, list: unknown) => ({ [FILE]: JSON.stringify({ [`plans:${id}`]: list }) })

test('a session with no bars of its own takes the older store\'s, and only reads its file', async () => {
  const files = theirs('s1', [bar('t'), { id: 'junk' }])
  const text = files[FILE]
  const m = fake(new Map(), files)
  await restorePlans(m.$, 's1')
  expect(await m.shown()).toEqual(['t'])
  await saveNow(m.$)
  expect((m.store.get('plans:s1') as Plan[]).map(p => p.id)).toEqual(['t'])
  expect([m.files[FILE], m.writes]).toEqual([text, []])
})

// restores the session in a mod whose store holds `own`, beside the older store's file holding `other`
async function restored(id: string, own: Plan[] | null, other: Plan[] | string) {
  const files = typeof other === 'string' ? { [FILE]: other } : theirs(id, other)
  const m = fake(new Map(own ? [[`plans:${id}`, own]] : []), files)
  await restorePlans(m.$, id)
  return m.shown()
}

test('when both stores hold the session, the later activity wins; a tie or no time goes to its own', async () => {
  expect(await restored('s5', [bar('mine', 5)], [bar('t', 9)])).toEqual(['t'])
  expect(await restored('s6', [bar('mine', 9)], [bar('t', 5)])).toEqual(['mine'])
  expect(await restored('s7', [bar('mine', 5)], [bar('t', 5)])).toEqual(['mine'])
  // the latest of any bar's times counts: a start, an end, a pause, a step done
  for (const more of [{ startedAt: 9 }, { endedAt: 9 }, { pausedAt: 9 }]) expect(await restored('s8', [bar('mine', 5)], [bar('a', 2), bar('t', 2, more)])).toEqual(['a', 't'])
  const timeless = bar('t', 9, { startedAt: undefined, stages: [] })
  expect(await restored('s9', [bar('mine', 5)], [timeless])).toEqual(['mine'])
  expect(await restored('s10', [bar('mine', 5, { startedAt: undefined, stages: [] })], [bar('t', 9)])).toEqual(['mine'])
  expect(await restored('s11', [bar('mine', 5)], '{"plans:s11":')).toEqual(['mine'])
})

// the session in a mod that closed all its bars at NOW, then starts it again with `other` in the older store's file
async function closedThen(id: string, other: Plan[]) {
  const m = fake(new Map([[`plans:${id}`, [bar('mine', 5)]]]))
  await restorePlans(m.$, id)
  await saveNow(m.$)
  await m.show([])
  await saveNow(m.$)
  expect(m.store.has(`plans:${id}`)).toBe(false)
  const again = fake(m.store, theirs(id, other))
  await restorePlans(again.$, id)
  return again.shown()
}

test('bars closed here stay closed, until an earlier name of the mod has worked on the session since', async () => {
  expect(await closedThen('s2', [bar('t', 9)])).toEqual([])
  expect(await closedThen('s12', [bar('t', NOW)])).toEqual([])
  expect(await closedThen('s13', [bar('t', NOW + 1)])).toEqual(['t'])
})

test('closing the newest bar alone does not bring it back from the older store\'s older copy', async () => {
  const both = [bar('a', 5), bar('b', 9)]
  const m = fake(new Map([['plans:s14', both]]), theirs('s14', both))
  await restorePlans(m.$, 's14')
  await saveNow(m.$)
  await m.show([bar('a', 5)])
  await saveNow(m.$)
  const again = fake(m.store, m.files)
  await restorePlans(again.$, 's14')
  expect(await again.shown()).toEqual(['a'])
  const later = fake(m.store, theirs('s14', [bar('a', 5), bar('b', 9), bar('c', NOW + 1)]))
  await restorePlans(later.$, 's14')
  expect(await later.shown()).toEqual(['a', 'b', 'c'])
})

test('the other copy must be later than both the own bars and the closing', async () => {
  const closed = [{ id: 's15', at: NOW }]
  const m = fake(new Map<string, unknown>([['plans:s15', [bar('mine', NOW + 5)]], ['closed', closed]]), theirs('s15', [bar('t', NOW + 3)]))
  await restorePlans(m.$, 's15')
  expect(await m.shown()).toEqual(['mine'])
})

test('restored and unchanged, or taken from an earlier name of the mod, notes no closing', async () => {
  for (const [own, other] of [[[bar('a', 9), bar('b', 9)], [bar('a', 5)]], [null, [bar('t')]]] as const) {
    const m = fake(new Map(own ? [['plans:s16', own]] : []), theirs('s16', other))
    await restorePlans(m.$, 's16')
    await saveNow(m.$)
    expect([...m.store.keys()]).toEqual(['plans:s16'])
  }
})

test('a session closed again moves to the end of the list, which holds 200', async () => {
  const old = Array.from({ length: 200 }, (_, i) => ({ id: `c${i}`, at: 1 }))
  const m = fake(new Map([['closed', old]]))
  for (const id of ['c5', 'new']) {
    live.shownSession = id
    await m.show([bar('a')])
    await saveNow(m.$)
    await m.show([])
    await saveNow(m.$)
  }
  const held = m.store.get('closed') as { id: string; at: number }[]
  expect([held.length, held[0]?.id, held.at(-2), held.at(-1)]).toEqual([200, 'c1', { id: 'c5', at: NOW }, { id: 'new', at: NOW }])
})

// the older store after it closed bars of the session at `at`: what is left, and the closing
const closedThere = (id: string, left: Plan[], at = NOW) => ({ [FILE]: JSON.stringify({ closed: [{ id, at }], ...(left.length > 0 ? { [`plans:${id}`]: left } : {}) }) })
const old = (id: string, list: Plan[]) => ({ [OLD_FILE]: JSON.stringify({ [`plans:${id}`]: list }) })

async function restoredFrom(id: string, own: Plan[] | null, files: Record<string, string>, closedAt?: number) {
  const store = new Map<string, unknown>(own ? [[`plans:${id}`, own]] : [])
  if (closedAt !== undefined) store.set('closed', [{ id, at: closedAt }])
  const m = fake(store, files)
  await restorePlans(m.$, id)
  return m.shown()
}

test('bars closed under an earlier name do not come back from this store\'s older copy', async () => {
  const two = [bar('a', 5), bar('b', 9)]
  expect(await restoredFrom('c1', two, closedThere('c1', []))).toEqual([])
  expect(await restoredFrom('c2', two, closedThere('c2', [bar('a', 5)]))).toEqual(['a'])
  // a closing older than the work done here since changes nothing
  expect(await restoredFrom('c3', [bar('mine', NOW + 5)], closedThere('c3', []))).toEqual(['mine'])
  // the later closing wins, and bars with no times here are kept
  expect(await restoredFrom('c4', [bar('a', 5)], closedThere('c4', [], NOW - 5), NOW)).toEqual(['a'])
  expect(await restoredFrom('c5', [bar('mine', 5, { startedAt: undefined, stages: [] })], closedThere('c5', []))).toEqual(['mine'])
})

test('a session that worked on in the old mod after the move gets those bars', async () => {
  const moved = [bar('a', 5)]
  const files = old('o1', [bar('a', 5), bar('new', 9)])
  const text = files[OLD_FILE]
  const m = fake(new Map([['plans:o1', moved]]), files)
  await restorePlans(m.$, 'o1')
  expect(await m.shown()).toEqual(['a', 'new'])
  await saveNow(m.$)
  expect([m.files[OLD_FILE], m.writes]).toEqual([text, []])
  expect(await restoredFrom('o2', null, old('o2', [bar('new')]))).toEqual(['new'])
  // the same rule as for an earlier name of the mod: a tie keeps its own, and a closing later than the old bars holds
  expect(await restoredFrom('o3', moved, old('o3', [bar('t', 5)]))).toEqual(['a'])
  expect(await restoredFrom('o4', null, old('o4', [bar('t', 9)]), NOW)).toEqual([])
  expect(await restoredFrom('o5', null, { ...old('o5', [bar('t', 9)]), ...closedThere('o5', []) })).toEqual([])
  // of the three, the latest
  expect(await restoredFrom('o6', [bar('mine', 5)], { ...theirs('o6', [bar('other', 7)]), ...old('o6', [bar('old', 9)]) })).toEqual(['old'])
  expect(await restoredFrom('o7', [bar('mine', 5)], { ...theirs('o7', [bar('other', 9)]), ...old('o7', [bar('old', 7)]) })).toEqual(['other'])
})

test('without the old store a restore lists the folder once', async () => {
  for (const files of [{}, theirs('s1', [bar('t')])] as Record<string, string>[]) {
    const m = fake(new Map(), files)
    await restorePlans(m.$, 's1')
    expect(m.listed).toEqual([FOLDER])
  }
})

test('a closing taken from an earlier name of the mod and then trimmed here does not hide its bars', async () => {
  const left = [bar('a', 5)]
  const files = closedThere('t1', left)
  const m = fake(new Map(), files)
  await restorePlans(m.$, 't1')
  // other sessions trim this one's bars; the closing stays
  m.store.delete('plans:t1')
  const again = fake(m.store, files)
  await restorePlans(again.$, 't1')
  expect(await again.shown()).toEqual(['a'])
})

test('nothing found marks nothing: what an earlier name of the mod saves later is still taken', async () => {
  const early = fake()
  await restorePlans(early.$, 's3')
  early.files[FILE] = theirs('s3', [bar('late')])[FILE] as string
  await restorePlans(early.$, 's3')
  expect(await early.shown()).toEqual(['late'])
})

test('no file, a damaged one or a damaged entry gives no bars and no error', async () => {
  for (const files of [{}, { [FILE]: '{"plans:s4":' }, theirs('s4', 'nonsense'), theirs('other', [bar('t')])]) {
    const m = fake(new Map(), files as Record<string, string>)
    await restorePlans(m.$, 's4')
    expect(await m.shown()).toEqual([])
    expect(m.store.size).toBe(0)
  }
})

// each session is a process of its own over the mod's one store; here they take turns at it, as one process has one
// shown session
test('two sessions saving at once keep each other\'s bars', async () => {
  const store = new Map<string, unknown>()
  const a = fake(store)
  const b = fake(store)
  const save = async (m: typeof a, session: string, id: string, at = 1) => {
    await m.show([bar(id, at)])
    live.shownSession = session
    await saveNow(m.$)
  }
  await save(a, 'sa', 'a')
  await save(b, 'sb', 'b')
  await save(a, 'sa', 'a', 2)
  expect([...store.keys()].sort()).toEqual(['plans:sa', 'plans:sb'])
  expect((store.get('plans:sa') as Plan[]).map(p => p.stages[0]?.steps[0]?.doneAt)).toEqual([2])
  expect((store.get('plans:sb') as Plan[]).map(p => p.id)).toEqual(['b'])
})
