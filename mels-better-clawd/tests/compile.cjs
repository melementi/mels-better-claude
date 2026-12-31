// transpiles the real register.tsx (and the files of the mod it imports) into ES modules that import a stub engine library
const fs = require('fs')
const path = require('path')
const esbuild = require('esbuild')
const [src, out] = process.argv.slice(2)
// the stub lies beside the first output, else beside this script: the tests compile into a folder of its own (built/), as
// a compiled hooks/terminal/x.mjs would else be written over a script tests/terminal/x.mjs
const stub = [path.dirname(out), __dirname].map(dir => path.resolve(dir, 'stub.mjs')).find(f => fs.existsSync(f)) ?? path.resolve(path.dirname(out), 'stub.mjs')
const done = new Set()
// each file is written where it lies from the first one, so a file in a subfolder stays in that subfolder
const outputOf = from => (path.resolve(from) === path.resolve(src) ? out : path.join(path.dirname(out), path.relative(path.dirname(src), from).replace(/\.tsx?$/, '.mjs')))
const importPath = (from, to) => {
  const rel = path.relative(path.resolve(path.dirname(from)), path.resolve(to)).split(path.sep).join('/')
  return rel.startsWith('../') ? rel : `./${rel}`
}
function build(from) {
  const to = outputOf(from)
  if (done.has(to)) return
  done.add(to)
  let js = esbuild.transformSync(fs.readFileSync(from, 'utf8'), {
    // a .ts file is no JSX: a generic arrow in it reads as a tag otherwise
    loader: from.endsWith('.tsx') ? 'tsx' : 'ts',
    sourcefile: from,
    format: 'esm',
    target: 'es2022',
    jsx: 'transform',
    jsxFactory: 'h',
  }).code
  // the engine library becomes the stub; a file of the mod is built too, and its import named with its extension
  js = js.replace(/^((?:import|export)\b(?:[^;'"]*?\bfrom)?\s*)["'](claude-code|\.\.?\/[^'"]+)["']/gm, (_, head, name) => {
    if (name === 'claude-code') return `${head}'${importPath(to, stub)}'`
    const file = ['.ts', '.tsx'].map(x => path.join(path.dirname(from), name + x)).find(f => fs.existsSync(f))
    if (!file) throw new Error(`no file for ${name} beside ${from}`)
    build(file)
    return `${head}'${importPath(to, outputOf(file))}'`
  })
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.writeFileSync(to, js)
  console.log('compiled', to, js.length)
}
build(src)
