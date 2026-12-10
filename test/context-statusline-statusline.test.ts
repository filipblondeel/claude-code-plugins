import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  insertStatusLine,
  keyMarker,
} from '../plugins/context-statusline/hooks/statusline.ts'

const GIT = 10
const CTX = 20

test('inserts into empty text as a single keyed line', () => {
  assert.equal(insertStatusLine('', CTX, 'ctx'), keyMarker(CTX) + 'ctx')
  assert.equal(insertStatusLine(undefined, CTX, 'ctx'), keyMarker(CTX) + 'ctx')
})

test('context (key 20) sorts below git (key 10) in both hook orders', () => {
  // git inserted first, then context.
  const a = insertStatusLine(insertStatusLine('', GIT, 'git'), CTX, 'ctx')
  // context inserted first, then git.
  const b = insertStatusLine(insertStatusLine('', CTX, 'ctx'), GIT, 'git')
  assert.equal(a, b)
  assert.equal(a, `${keyMarker(GIT)}git\n${keyMarker(CTX)}ctx`)
})

test("keeps a user's unmarked command output (key 0) on top", () => {
  const out = insertStatusLine('user command output', CTX, 'ctx')
  assert.equal(out, `user command output\n${keyMarker(CTX)}ctx`)
})

test('equal keys: a later line goes after an existing equal-key line', () => {
  const first = insertStatusLine('', CTX, 'first')
  const out = insertStatusLine(first, CTX, 'second')
  assert.equal(out, `${keyMarker(CTX)}first\n${keyMarker(CTX)}second`)
})
