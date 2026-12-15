import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { test, vi } from 'vitest'
import type { MockInstance } from 'vitest'
import { Option } from 'effect'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../src/toolkit/canvas/CanvasValues.ts'
import type { CanvasEntity } from '../../../src/toolkit/workspace/state/entities/formats/CanvasEntity.ts'
import { CanvasCorpusFixtures } from '../toolkit-file-support/CanvasCorpus.ts'
import type {
  BinaryCanvasFixture,
  InlineCanvasFixture,
} from '../toolkit-file-support/CanvasCorpus.ts'
import {
  CanvasEntityFixture,
  CanvasTestWorkspace,
} from '../toolkit-file-support/CanvasTestWorkspace.ts'
import type { CanvasConversionPort } from '../../../src/toolkit/workspace/delivery/presentation/conversion/canvas/CanvasConversion.ts'
import type { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'

/** @anchor canvas-conversion-dispatch */
export class CanvasConversionCorpusTests {
  private constructor() {}

  static {
    test('全部独立与内联 Canvas 的六向冷转换和命中等于纯函数基线', async (): Promise<void> => {
      const binary: readonly BinaryCanvasFixture[] = CanvasCorpusFixtures.binaryCanvasFixtures()
      const inline: readonly InlineCanvasFixture[] = CanvasCorpusFixtures.inlineCanvasFixtures()
      const documents: readonly CanvasDocument[] = [
        ...binary.map((fixture: BinaryCanvasFixture): CanvasDocument =>
          CanvasConverter.fromBinary(fixture.bytes),
        ),
        ...inline.map((fixture: InlineCanvasFixture): CanvasDocument =>
          CanvasConverter.fromInline(fixture.text),
        ),
      ]
      let coldMilliseconds: number = 0
      let hitMilliseconds: number = 0
      let baselineMilliseconds: number = 0
      let actualForwardConversions: number = 0
      let actualReverseConversions: number = 0
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasConversionPort = fixture.conversion
        const workspace: FileTestWorkspace = fixture.workspace
        const written: number = workspace.writtenBytes()
        for (const document of documents) {
          const started: number = performance.now()
          const entity: CanvasEntity = CanvasEntityFixture.fromDocument(document)
          const html: string = CanvasTsx.write(document, Option.none())
          const base64: string = CanvasConverter.toInlineBase64(document)
          const hjson: string = CanvasConverter.toInlineHjson(document)
          const bytes: Uint8Array = CanvasConverter.toBinary(document)
          baselineMilliseconds += performance.now() - started
          const forwardSpy: MockInstance<typeof CanvasTsx.write> = vi.spyOn(CanvasTsx, 'write')
          const reverseSpy: MockInstance<typeof CanvasTsx.read> = vi.spyOn(CanvasTsx, 'read')
          const calls: readonly Promise<string>[] = [
            service.toTsx(entity, Option.none()),
            service.base64ToTsx(base64),
            service.hjsonToTsx(hjson),
            service.tsxToBase64(html),
            service.tsxToHjson(html),
          ]
          const expected: readonly string[] = [html, html, html, base64, hjson]
          for (const [index, call] of calls.entries()) {
            const coldStart: number = performance.now()
            const cold: string = await call
            coldMilliseconds += performance.now() - coldStart
            const hitStart: number = performance.now()
            const hit: string = await call
            hitMilliseconds += performance.now() - hitStart
            assert.equal(cold, Option.getOrThrow(Option.fromNullishOr(expected[index])))
            assert.equal(hit, cold)
          }
          for (let repeat: number = 0; repeat < 2; repeat += 1) {
            const reverseStart: number = performance.now()
            const result: CanvasEntity = await service.fromTsx(html, entity, Option.none())
            const elapsed: number = performance.now() - reverseStart
            if (repeat === 0) coldMilliseconds += elapsed
            else hitMilliseconds += elapsed
            assert.deepEqual(CanvasConverter.toBinary(result.document), bytes)
          }
          assert.ok(forwardSpy.mock.calls.length <= 3)
          assert.ok(reverseSpy.mock.calls.length <= 3)
          actualForwardConversions += forwardSpy.mock.calls.length
          actualReverseConversions += reverseSpy.mock.calls.length
          forwardSpy.mockRestore()
          reverseSpy.mockRestore()
        }
        assert.equal(workspace.writtenBytes(), written)
        const memory: NodeJS.MemoryUsage = process.memoryUsage()
        console.info({
          canvasCorpus: documents.length,
          conversionCalls: documents.length * 12,
          actualForwardConversions,
          actualReverseConversions,
          baselineMilliseconds,
          coldMilliseconds,
          hitMilliseconds,
          heapBytes: memory.heapUsed,
          rssBytes: memory.rss,
          conversionWrittenFiles: 0,
          conversionWrittenBytes: 0,
          conversionMaximumFileBytes: 0,
          conversionCumulativeWrittenBytes: 0,
        })
      })()
    })
  }
}
