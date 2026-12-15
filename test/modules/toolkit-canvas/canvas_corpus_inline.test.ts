import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { Option } from 'effect'
import assert from 'node:assert/strict'
import { test } from 'vitest'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { CanvasCorpusFixtures, InlineCanvasFormat } from '../toolkit-file-support/CanvasCorpus.ts'
import type { InlineCanvasFixture } from '../toolkit-file-support/CanvasCorpus.ts'

/** @anchor canvas-convert */
export class CanvasCorpusInlineTest {
  private constructor() {}

  static {
    const fixtures: readonly InlineCanvasFixture[] = CanvasCorpusFixtures.inlineCanvasFixtures()
    test.each(fixtures)(
      '内联 Canvas 四向无损: $relativePath#$occurrence',
      (fixture: InlineCanvasFixture): void => {
        const document: ReturnType<typeof CanvasConverter.fromInline> = CanvasConverter.fromInline(
          fixture.text,
        )
        const expectedBytes: Uint8Array = CanvasConverter.toBinary(document)
        const base64: string = CanvasConverter.toInlineBase64(document)
        if (fixture.format === InlineCanvasFormat.Base64) assert.equal(base64, fixture.text)
        assert.deepEqual(
          CanvasConverter.toBinary(CanvasConverter.fromInline(base64)),
          expectedBytes,
        )

        const hjson: string = CanvasConverter.toInlineHjson(document)
        assert.deepEqual(CanvasConverter.toBinary(CanvasConverter.fromInline(hjson)), expectedBytes)

        const tsx: string = CanvasTsx.write(document, Option.none())
        assert.deepEqual(CanvasConverter.toBinary(CanvasTsx.read(tsx)), expectedBytes)
      },
    )
  }
}
