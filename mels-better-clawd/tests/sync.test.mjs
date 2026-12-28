// scripts/sync-shared.mjs on temporary folders. The script finds its source from its own place, so each case
// builds a small repo around a copy of it.
//   node --test tests/sync.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../scripts/sync-shared.mjs')
const ATOM = "atom({ plugin: 'mels-better-clawd', key: 'a' })\n// mels-better-clawd, \"mels-better-clawd\", ~/.claude/mels-better-clawd.json\n"
const WAV = Buffer.from([82, 73, 70, 70, 0, 13, 10, 255, 13, 10])

const write = (root, name, data) => {
  fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
  fs.writeFileSync(path.join(root, name), data)
}
const read = (root, name) => fs.readFileSync(path.join(root, name), 'utf8')
const exists = (root, name) => fs.existsSync(path.join(root, name))
const manifest = (root, name) => write(root, '.claude-plugin/plugin.json', JSON.stringify({ name }))
const sha = data => createHash('sha256').update(data).digest('hex')

// every file under a folder with its bytes and time, to see that nothing was written
const state = root => fs.readdirSync(root, { recursive: true }).sort().map(name => {
  const file = path.join(root, name)
  const info = fs.statSync(file)
  return info.isFile() ? [name, info.mtimeMs, sha(fs.readFileSync(file))] : [name]
})

function fixture(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const repo = path.join(tmp, 'repo')
  const source = path.join(repo, 'mels-better-clawd')
  const target = path.join(tmp, 'cli')
  write(repo, 'scripts/sync-shared.mjs', fs.readFileSync(SCRIPT))
  manifest(source, 'mels-better-clawd')
  write(source, 'hooks/shared/state.ts', ATOM)
  write(source, 'hooks/shared/deep/words.ts', 'one\ntwo\n')
  write(source, 'hooks/desktop/band.tsx', 'not shared\n')
  write(source, 'tests/shared/runs.test.ts', 'runs\n')
  write(source, 'types/shared.d.ts', 'type A = 1\n')
  write(source, 'types/index.d.ts', 'not shared\n')
  write(source, 'sounds/done.wav', WAV)
  manifest(target, 'mels-better-clawd-cli')
  write(target, 'hooks/register.tsx', 'own\n')
  const run = (...args) => spawnSync(process.execPath, [path.join(repo, 'scripts/sync-shared.mjs'), ...args], { encoding: 'utf8' })
  const copy = () => {
    const r = run(target)
    assert.equal(r.status, 0, r.stderr + r.stdout)
  }
  const check = () => {
    const r = run('--check', target)
    return { status: r.status, out: r.stdout + r.stderr }
  }
  return { tmp, repo, source, target, run, copy, check }
}

test('a copy then --check passes, and only the shared places are copied', t => {
  const f = fixture(t)
  f.copy()
  assert.equal(f.check().status, 0, f.check().out)
  assert.equal(read(f.target, 'hooks/shared/deep/words.ts'), 'one\ntwo\n')
  assert.equal(read(f.target, 'tests/shared/runs.test.ts'), 'runs\n')
  assert.equal(read(f.target, 'types/shared.d.ts'), 'type A = 1\n')
  assert.deepEqual(fs.readFileSync(path.join(f.target, 'sounds/done.wav')), WAV)
  assert.equal(exists(f.target, 'hooks/desktop'), false)
  assert.equal(exists(f.target, 'types/index.d.ts'), false)
  assert.equal(read(f.target, 'hooks/register.tsx'), 'own\n')
})

test('COPY.json lists the copy, sorted, with forward slashes', t => {
  const f = fixture(t)
  f.copy()
  const record = JSON.parse(read(f.target, 'hooks/shared/COPY.json'))
  assert.equal(record.source, 'uncommitted')
  assert.deepEqual(Object.keys(record.files), [
    'hooks/shared/deep/words.ts', 'hooks/shared/state.ts', 'sounds/done.wav', 'tests/shared/runs.test.ts', 'types/shared.d.ts',
  ])
  for (const [name, hash] of Object.entries(record.files)) assert.equal(hash, sha(fs.readFileSync(path.join(f.target, name))), name)
})

test('the source is a commit when the copied paths are committed', t => {
  const f = fixture(t)
  const git = (...args) => execFileSync('git', ['-C', f.repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8', stdio: 'pipe' }).trim()
  // commit-tree instead of commit: no hooks and no signing from the machine's own settings
  const commit = () => {
    git('add', '-A')
    const parent = spawnSync('git', ['-C', f.repo, 'rev-parse', '-q', '--verify', 'HEAD'], { encoding: 'utf8' }).stdout.trim()
    const made = git('commit-tree', git('write-tree'), '-m', 'x', ...(parent ? ['-p', parent] : []))
    git('update-ref', 'HEAD', made)
    return made
  }
  const source = () => (f.copy(), JSON.parse(read(f.target, 'hooks/shared/COPY.json')).source)
  git('init', '-q')
  const first = commit()
  assert.equal(source(), first)

  // neither an unrelated change nor an unrelated commit moves it
  write(f.source, 'hooks/desktop/band.tsx', 'changed\n')
  assert.equal(source(), first)
  commit()
  assert.equal(source(), first)

  write(f.source, 'hooks/shared/new.ts', 'new\n')
  assert.equal(source(), 'uncommitted')
  const second = commit()
  assert.equal(source(), second)
  fs.rmSync(path.join(f.source, 'hooks/shared/new.ts'))
  assert.equal(source(), 'uncommitted')
})

for (const [what, change, line] of [
  ['edited', t => write(t, 'hooks/shared/state.ts', 'other\n'), 'edited hooks/shared/state.ts'],
  ['edited sound', t => write(t, 'sounds/done.wav', Buffer.from(WAV.toString('latin1').replaceAll('\r\n', '\n'), 'latin1')), 'edited sounds/done.wav'],
  ['missing', t => fs.rmSync(path.join(t, 'types/shared.d.ts')), 'missing types/shared.d.ts'],
  ['extra', t => write(t, 'tests/shared/more.test.ts', 'x\n'), 'extra tests/shared/more.test.ts'],
  ['edited record', t => write(t, 'hooks/shared/COPY.json', '{}\n'), 'edited hooks/shared/COPY.json'],
]) {
  test(`--check fails and names the file: ${what}`, t => {
    const f = fixture(t)
    f.copy()
    change(f.target)
    const before = state(f.target)
    const r = f.check()
    assert.equal(r.status, 1, r.out)
    assert.ok(r.out.includes(line), r.out)
    assert.deepEqual(state(f.target), before)
    f.copy()
    assert.equal(f.check().status, 0, f.check().out)
  })
}

test("only plugin: 'mels-better-clawd' changes", t => {
  const f = fixture(t)
  f.copy()
  assert.equal(read(f.target, 'hooks/shared/state.ts'), ATOM.replace("plugin: 'mels-better-clawd'", "plugin: 'mels-better-clawd-cli'"))
})

test('a CRLF checkout on either side still matches', t => {
  const f = fixture(t)
  f.copy()
  const hash = read(f.target, 'hooks/shared/COPY.json')
  for (const root of [f.source, f.target]) {
    for (const name of ['hooks/shared/state.ts', 'types/shared.d.ts']) write(root, name, read(root, name).replaceAll('\n', '\r\n'))
    assert.equal(f.check().status, 0, f.check().out)
  }
  const before = state(f.target)
  f.copy()
  assert.deepEqual(state(f.target), before)
  assert.equal(read(f.target, 'hooks/shared/COPY.json'), hash)
})

test('a file deleted at the source is deleted in the copy', t => {
  const f = fixture(t)
  f.copy()
  fs.rmSync(path.join(f.source, 'hooks/shared/deep'), { recursive: true })
  fs.rmSync(path.join(f.source, 'sounds'), { recursive: true })
  assert.match(f.check().out, /extra hooks\/shared\/deep\/words\.ts/)
  f.copy()
  assert.equal(exists(f.target, 'hooks/shared/deep'), false)
  assert.equal(exists(f.target, 'sounds'), false)
  assert.equal(exists(f.target, 'hooks/register.tsx'), true)
  assert.equal(f.check().status, 0, f.check().out)
})

test('a second run writes nothing', t => {
  const f = fixture(t)
  f.copy()
  const before = state(f.target)
  f.copy()
  assert.deepEqual(state(f.target), before)
})

test('refuses a target that is not the CLI mod, and the source', t => {
  const f = fixture(t)
  const refused = (target, why) => {
    for (const args of [[target], ['--check', target]]) {
      const r = f.run(...args)
      assert.equal(r.status, 2, r.stdout + r.stderr)
      assert.match(r.stderr, why)
    }
  }
  const other = path.join(f.tmp, 'other')
  write(other, 'hooks/shared/keep.ts', 'keep\n')
  refused(other, /not the mels-better-clawd-cli folder/)
  manifest(other, 'something-else')
  refused(other, /not the mels-better-clawd-cli folder/)
  write(other, '.claude-plugin/plugin.json', 'not json')
  refused(other, /not the mels-better-clawd-cli folder/)
  refused(path.join(f.tmp, 'nowhere'), /not the mels-better-clawd-cli folder/)
  assert.equal(read(other, 'hooks/shared/keep.ts'), 'keep\n')

  // even if its manifest claims to be the CLI mod
  manifest(f.source, 'mels-better-clawd-cli')
  refused(f.source, /is the source/)
  refused(path.join(f.source, 'hooks', '..'), /is the source/)
  assert.equal(read(f.source, 'hooks/shared/state.ts'), ATOM)
})

test('refuses when the source has no shared code, and leaves the copy', t => {
  const f = fixture(t)
  f.copy()
  fs.rmSync(path.join(f.source, 'hooks/shared'), { recursive: true })
  const before = state(f.target)
  assert.equal(f.run(f.target).status, 2)
  assert.deepEqual(state(f.target), before)
})

test('wrong arguments only print the usage', t => {
  const f = fixture(t)
  for (const args of [[], ['--check'], ['--chek', f.target], [f.target, f.target]]) {
    assert.equal(f.run(...args).status, 2, args.join(' '))
  }
  assert.equal(exists(f.target, 'hooks/shared'), false)
})

// a junction needs no rights on Windows; elsewhere the type is ignored
for (const place of ['hooks', 'hooks/shared', 'sounds', 'tests/shared/inside']) {
  test(`does not follow a link out of the target: ${place}`, t => {
    const f = fixture(t)
    const outside = path.join(f.tmp, 'outside')
    write(outside, 'keep.ts', 'keep\n')
    write(outside, 'shared/keep.ts', 'keep\n')
    fs.mkdirSync(path.dirname(path.join(f.target, place)), { recursive: true })
    fs.rmSync(path.join(f.target, place), { recursive: true, force: true })
    fs.symlinkSync(outside, path.join(f.target, place), 'junction')
    const before = state(outside)
    for (const args of [[f.target], ['--check', f.target]]) {
      const r = f.run(...args)
      assert.equal(r.status, 2, r.stdout + r.stderr)
      assert.match(r.stderr, /is a link/)
    }
    assert.deepEqual(state(outside), before)
  })
}

test('a hard link out of the target is replaced, not written through', t => {
  const f = fixture(t)
  write(f.tmp, 'outside.ts', 'keep\n')
  fs.mkdirSync(path.join(f.target, 'hooks/shared'), { recursive: true })
  fs.linkSync(path.join(f.tmp, 'outside.ts'), path.join(f.target, 'hooks/shared/state.ts'))
  f.copy()
  assert.equal(read(f.tmp, 'outside.ts'), 'keep\n')
})

test('a file with a NUL byte or bad UTF-8 is copied as it is, wherever it is', t => {
  const f = fixture(t)
  const literal = "plugin: 'mels-better-clawd'\r\n"
  const binaries = {
    'hooks/shared/nul.bin': Buffer.from(`${literal}\0`),
    'tests/shared/latin1.bin': Buffer.concat([Buffer.from(literal), Buffer.from([255])]),
  }
  for (const [name, data] of Object.entries(binaries)) write(f.source, name, data)
  f.copy()
  const record = JSON.parse(read(f.target, 'hooks/shared/COPY.json'))
  for (const [name, data] of Object.entries(binaries)) {
    assert.deepEqual(fs.readFileSync(path.join(f.target, name)), data)
    assert.equal(record.files[name], sha(data))
  }
  write(f.target, 'hooks/shared/nul.bin', Buffer.from(`${literal.replace('\r', '')}\0`))
  assert.match(f.check().out, /edited hooks\/shared\/nul\.bin/)
})

test('text that already ends in -cli stays', t => {
  const f = fixture(t)
  const text = "atom({ plugin: 'mels-better-clawd-cli', key: 'a' })\n"
  write(f.source, 'hooks/shared/state.ts', text)
  f.copy()
  assert.equal(read(f.target, 'hooks/shared/state.ts'), text)
})

test('the name of each deleted file is printed', t => {
  const f = fixture(t)
  f.copy()
  write(f.target, 'hooks/shared/old.ts', 'x\n')
  write(f.target, 'sounds/old.wav', 'x\n')
  const out = f.run(f.target).stdout
  assert.match(out, /^deleted hooks\/shared\/old\.ts$/m)
  assert.match(out, /^deleted sounds\/old\.wav$/m)
})

// the path that is now the wrong kind, and what is written there
for (const [what, place, file] of [
  ['a folder with a file where a file is wanted', 'types/shared.d.ts', 'types/shared.d.ts/x'],
  ['a folder with a file where COPY.json goes', 'hooks/shared/COPY.json', 'hooks/shared/COPY.json/x'],
  ['a file where a folder inside a copied place is wanted', 'hooks/shared/deep', 'hooks/shared/deep'],
  ['a file where a copied place is wanted', 'hooks/shared', 'hooks/shared'],
]) {
  test(`swapped, and replaced: ${what}`, t => {
    const f = fixture(t)
    f.copy()
    fs.rmSync(path.join(f.target, place), { recursive: true })
    write(f.target, file, 'x\n')
    f.copy()
    assert.equal(f.check().status, 0, f.check().out)
  })
}

for (const [what, place, make] of [
  ['an empty folder where a file is wanted', 'types/shared.d.ts', at => fs.mkdirSync(at)],
  ['a folder with an empty folder in it', 'types/shared.d.ts', at => fs.mkdirSync(path.join(at, 'empty'), { recursive: true })],
  ['an empty folder where COPY.json goes', 'hooks/shared/COPY.json', at => fs.mkdirSync(at)],
  ['a file for types', 'types', at => fs.writeFileSync(at, 'x')],
  ['a file for hooks', 'hooks', at => fs.writeFileSync(at, 'x')],
  ['a file for tests', 'tests', at => fs.writeFileSync(at, 'x')],
]) {
  test(`swapped, and refused before anything changes: ${what}`, t => {
    const f = fixture(t)
    f.copy()
    write(f.target, 'sounds/extra.wav', 'x')
    fs.rmSync(path.join(f.target, place), { recursive: true })
    make(path.join(f.target, place))
    const before = state(f.target)
    for (const args of [[f.target], ['--check', f.target]]) {
      const r = f.run(...args)
      assert.equal(r.status, 2, r.stdout + r.stderr)
      assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr)
      assert.ok(r.stderr.includes(path.join(f.target, place)), r.stderr)
    }
    assert.deepEqual(state(f.target), before)
  })
}

test('a name that differs only in case is renamed', t => {
  const f = fixture(t)
  f.copy()
  fs.renameSync(path.join(f.target, 'hooks/shared/state.ts'), path.join(f.target, 'hooks/shared/State.ts'))
  assert.equal(f.check().status, 1)
  f.copy()
  assert.deepEqual(fs.readdirSync(path.join(f.target, 'hooks/shared')).sort(), ['COPY.json', 'deep', 'state.ts'])
})

test('two names that differ only in case are both copied', t => {
  const f = fixture(t)
  write(f.source, 'hooks/shared/State.ts', 'upper\n')
  if (read(f.source, 'hooks/shared/state.ts') === 'upper\n') return t.skip('this file system ignores case')
  f.copy()
  assert.equal(read(f.target, 'hooks/shared/State.ts'), 'upper\n')
  assert.equal(f.check().status, 0, f.check().out)
})

test('refuses a link in the source', t => {
  const f = fixture(t)
  f.copy()
  write(f.tmp, 'outside/x.ts', 'x\n')
  fs.symlinkSync(path.join(f.tmp, 'outside'), path.join(f.source, 'hooks/shared/linked'), 'junction')
  const before = state(f.target)
  const r = f.run(f.target)
  assert.equal(r.status, 2, r.stdout + r.stderr)
  assert.match(r.stderr, /is a link/)
  assert.deepEqual(state(f.target), before)
})

test('a record whose name differs only in case is written again', t => {
  const f = fixture(t)
  f.copy()
  fs.renameSync(path.join(f.target, 'hooks/shared/COPY.json'), path.join(f.target, 'hooks/shared/copy.json'))
  f.copy()
  assert.equal(f.check().status, 0, f.check().out)
  assert.ok(fs.readdirSync(path.join(f.target, 'hooks/shared')).includes('COPY.json'))
})

test('the name of each overwritten file is printed', t => {
  const f = fixture(t)
  f.copy()
  write(f.target, 'hooks/shared/state.ts', 'edited by hand\n')
  const out = f.run(f.target).stdout
  assert.match(out, /^overwritten hooks\/shared\/state\.ts$/m)
  assert.doesNotMatch(f.run(f.target).stdout, /overwritten/)
})
