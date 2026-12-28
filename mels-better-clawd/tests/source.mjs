// reads the mod's source for the cases that check it: the files reachable from an entry, and where a text declares `on`
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// every .ts and .tsx file reached from the entry by relative imports, except the scenes (drawings, no hooks)
export function modFiles(entry) {
  const start = fileURLToPath(entry)
  const root = path.dirname(start)
  const found = new Map()
  const visit = file => {
    const name = path.relative(root, file).split(path.sep).join('/')
    if (found.has(name) || /(^|\/)scenes\//.test(name)) return
    const src = readFileSync(file, 'utf8')
    found.set(name, src)
    for (const m of src.matchAll(/^(?:import|export)\b(?!\s+type\b)(?:[^;'"]*?\bfrom)?\s*['"](\.\.?\/[^'"]+)['"]/gm)) {
      const next = ['.ts', '.tsx'].map(x => path.resolve(path.dirname(file), m[1] + x)).find(f => existsSync(f))
      if (!next) throw new Error(`no file for ${m[1]}, imported by ${name}`)
      visit(next)
    }
  }
  visit(start)
  return [...found].map(([name, src]) => ({ name, src }))
}

// the text with comments, strings and regular expressions blanked, the code inside ${} kept: what is left has the
// brackets and names of the code, at the same places
export function bare(src) {
  const out = src.split('')
  const blank = (from, to) => {
    for (let i = from; i < to; i++) if (out[i] !== '\n') out[i] = ' '
  }
  // a quote after a letter is an apostrophe in JSX text, and `/>` closes a tag
  const skip = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|(?<![\w])'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|(?<=(?:^|[(,=:[!&|?{};]|\breturn)\s*)\/(?![*/>])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//y
  // the braces open inside each ${} being read
  const open = []
  const template = i => {
    const from = i
    for (; i < src.length; i++) {
      if (src[i] === '\\') i++
      else if (src[i] === '`') break
      else if (src[i] === '$' && src[i + 1] === '{') {
        open.push(0)
        blank(from, i)
        return i + 2
      }
    }
    blank(from, i)
    return i + 1
  }
  for (let i = 0; i < src.length; ) {
    skip.lastIndex = i
    const m = skip.exec(src)
    if (m) {
      blank(i, i + m[0].length)
      i += m[0].length
      continue
    }
    const c = src[i]
    if (c === '`') {
      i = template(i + 1)
      continue
    }
    if (open.length && c === '}' && open.at(-1) === 0) {
      open.pop()
      i = template(i + 1)
      continue
    }
    if (open.length && c === '{') open[open.length - 1]++
    if (open.length && c === '}') open[open.length - 1]--
    i++
  }
  return out.join('')
}

// the places a text declares `on`: a variable, function, class or import of that name, a parameter, or a name taken
// apart from an object or array in one of those. Passing `on` to a call is none of these
export function onDeclarations(src) {
  const code = bare(src)
  const opener = new Map()
  const closer = new Map()
  const parent = []
  const stack = []
  for (let i = 0; i < code.length; i++) {
    parent[i] = stack.at(-1)
    if ('([{'.includes(code[i])) stack.push(i)
    else if (')]}'.includes(code[i]) && stack.length) {
      const from = stack.pop()
      parent[i] = stack.at(-1)
      opener.set(i, from)
      closer.set(from, i)
    }
  }
  const before = i => code.slice(Math.max(0, i - 80), i).trimEnd()
  // is the group opened by the ( at i a parameter list: an arrow or a body follows it, perhaps after a return type
  const isParameters = i => {
    if (code[i] !== '(' || /\b(?:if|while|for|switch|with)$/.test(before(i))) return false
    return /^\s*(?::\s*[\w.<>[\]| &]+?\s*)?(?:=>|\{)/.test(code.slice((closer.get(i) ?? code.length) + 1, (closer.get(i) ?? code.length) + 200))
  }
  const isDeclared = at => {
    const head = before(at)
    const tail = code.slice(at + 2, at + 40).trimStart()
    if (/(?<![.$])\b(?:const|let|var|function\*?|class|import|as)$/.test(head) || tail.startsWith('=>')) return true
    let group = parent[at]
    if (group === undefined) return false
    if (code[group] === '(') {
      if (!/(?:\(|,|\.\.\.)$/.test(head)) return false
      return /^\??:/.test(tail) || (/^(?:[,)?]|=(?![=>]))/.test(tail) && isParameters(group))
    }
    if (!/(?:[[{,:]|\.\.\.)$/.test(head) || !/^(?:[,}\]]|=(?![=>]))/.test(tail)) return false
    // out to the whole pattern, then: is it declared, or a parameter
    while (parent[group] !== undefined && '[{'.includes(code[parent[group]]) && /[[{,:]$/.test(before(group))) group = parent[group]
    if (/\b(?:const|let|var|import)$/.test(before(group))) return true
    return parent[group] !== undefined && /[(,]$/.test(before(group)) && isParameters(parent[group])
  }
  return [...code.matchAll(/(?<![\w$.]|\.\s)on(?![\w$])/g)].map(m => m.index).filter(isDeclared)
}
