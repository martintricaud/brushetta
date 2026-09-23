#!/usr/bin/env node
// Fails when a file's comments outweigh its code, or when two files share a comment.
// Budget: comment characters <= max(RATIO * code characters, FLOOR).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const RATIO = 0.1
const FLOOR = 120
const COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|<!--[\s\S]*?-->/g
const squash = (s) => s.replace(/\s+/g, ' ').trim()

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return walk(path)
    return ['.ts', '.svelte'].includes(extname(path)) ? [path] : []
  })

const seen = new Map()
const over = []
const shared = []

for (const path of walk('src')) {
  const source = readFileSync(path, 'utf8')
  const comments = source.match(COMMENT) ?? []
  const commentChars = comments.reduce((n, c) => n + squash(c).length, 0)
  const codeChars = squash(source.replace(COMMENT, '')).length
  if (codeChars === 0) continue

  const budget = Math.max(RATIO * codeChars, FLOOR)
  if (commentChars > budget)
    over.push({ path, commentChars, codeChars, budget: Math.round(budget) })

  for (const comment of comments) {
    const key = squash(comment)
    if (key.length < 40) continue
    const first = seen.get(key)
    if (first !== undefined && first !== path) shared.push({ first, second: path, key })
    else seen.set(key, path)
  }
}

for (const { path, commentChars, codeChars, budget } of over)
  console.error(
    `${path}: ${commentChars} comment chars over ${codeChars} code chars ` +
      `(ratio ${(commentChars / codeChars).toFixed(2)}, budget ${budget})`,
  )
for (const { first, second, key } of shared)
  console.error(`${first} and ${second} share a comment: "${key.slice(0, 60)}…"`)

if (over.length || shared.length) {
  console.error(
    `\ncomment budget failed: ${over.length} file(s) over, ${shared.length} duplicate(s).\n` +
      `A comment says what the code cannot. It does not restate a name, ` +
      `explain a native element, or repeat itself in a sibling file.`,
  )
  process.exit(1)
}
console.log(`comment budget: ${walk('src').length} files within budget`)
