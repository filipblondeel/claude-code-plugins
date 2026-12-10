import { test } from 'node:test'
import assert from 'node:assert/strict'
import { insertStatusLine, keyMarker, osc8 } from '../plugins/git-statusline/hooks/statusline.ts'

const GIT = 10
const CTX = 20

test('inserts into empty text as a single keyed line', () => {
  assert.equal(insertStatusLine('', GIT, 'git'), keyMarker(GIT) + 'git')
  assert.equal(insertStatusLine(undefined, GIT, 'git'), keyMarker(GIT) + 'git')
})

test('both hook orders give the same result', () => {
  // git inserted first, then context.
  const a1 = insertStatusLine('', GIT, 'git')
  const a2 = insertStatusLine(a1, CTX, 'ctx')
  // context inserted first, then git.
  const b1 = insertStatusLine('', CTX, 'ctx')
  const b2 = insertStatusLine(b1, GIT, 'git')
  assert.equal(a2, b2)
  assert.equal(a2, `${keyMarker(GIT)}git\n${keyMarker(CTX)}ctx`)
})

test('keeps an unmarked line (key 0) above a keyed line', () => {
  const out = insertStatusLine('user command output', GIT, 'git')
  assert.equal(out, `user command output\n${keyMarker(GIT)}git`)
})

test('equal keys: a later line goes after an existing equal-key line', () => {
  const first = insertStatusLine('', GIT, 'first')
  const out = insertStatusLine(first, GIT, 'second')
  assert.equal(out, `${keyMarker(GIT)}first\n${keyMarker(GIT)}second`)
})

test('osc8 wraps label in a hyperlink escape', () => {
  assert.equal(osc8('https://x/y', 'y'), '\x1b]8;;https://x/y\x07y\x1b]8;;\x07')
})
