import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appendJsonl, readJsonl, writeJsonl } from '../jsonl'

test('writeJsonl then readJsonl round-trips rows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jsonl-'))
  const file = join(dir, 'nested', 'rows.jsonl')
  writeJsonl(file, [{ a: 1 }, { a: 2 }])
  assert.deepEqual(readJsonl<{ a: number }>(file), [{ a: 1 }, { a: 2 }])
  appendJsonl(file, { a: 3 })
  assert.deepEqual(readJsonl<{ a: number }>(file), [{ a: 1 }, { a: 2 }, { a: 3 }])
  rmSync(dir, { recursive: true, force: true })
})

test('readJsonl returns an empty array for a missing file', () => {
  assert.deepEqual(readJsonl('/nonexistent/path/rows.jsonl'), [])
})
