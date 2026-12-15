import assert from 'node:assert/strict'
import * as files from 'node:fs'
import * as asyncFiles from 'node:fs/promises'
import { readFileSync as readSource } from 'node:fs'
import { expect } from 'vitest'

function sourceText(expectedBytes, parse) {
  const text = files.readFileSync('src/toolkit/canvas/render/CanvasRender.ts', 'utf8')
  let assigned = ''
  assigned = text
  // ruleid: toolkit-source-text-assertion
  expect(assigned).toContain('drawSprite')
  const found = assigned.includes('drawSprite')
  // ruleid: toolkit-source-text-assertion
  assert.ok(found)
  // ok: toolkit-source-text-assertion
  assert.equal(assigned, expectedBytes)
  // ok: toolkit-source-text-assertion
  expect(parse(assigned).commands).toContain('draw')
}

async function asyncSourceText() {
  const text = await asyncFiles.readFile(new URL('../../../src/entry.ts', import.meta.url), 'utf8')
  // ruleid: toolkit-source-text-assertion
  assert.match(text, /drawSprite/)
}

function namedSourceText(expectedBytes) {
  const text = readSource('tools/governance/coding/eslint/StructuralRules.ts', 'utf8')
  const found = text.includes('testQuality')
  // ruleid: toolkit-source-text-assertion
  expect(found).toBe(true)
  // ok: toolkit-source-text-assertion
  expect(text).toBe(expectedBytes)
}

function fixtureText(render) {
  const text = files.readFileSync('test/data/example.ts', 'utf8')
  // ok: toolkit-source-text-assertion
  expect(text).toContain('drawSprite')
  // ok: toolkit-source-text-assertion
  expect(render().visibleNodes).toContain('sprite')
}
