import {
  CanvasPreviewService,
  type PreviewFrame,
} from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreview.ts'
import pino from 'pino'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { test } from 'vitest'
import { Option } from 'effect'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../src/toolkit/canvas/CanvasValues.ts'
import type { CanvasConversionPort } from '../../../src/toolkit/workspace/delivery/presentation/conversion/canvas/CanvasConversion.ts'
import { CanvasTestWorkspace } from '../toolkit-file-support/CanvasTestWorkspace.ts'

/**
 * @anchor canvas-conversion-cache
 * @anchor workspace-canvas-cache-inventory
 * @anchor workspace-canvas-computation-shortcuts
 */
export class CanvasCacheTests {
  private constructor() {}

  static {
    test('同路径首帧的并发请求共享一次绘制并隔离可写副本', async (): Promise<void> => {
      await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
      await using preview: CanvasPreviewService = await CanvasPreviewService.open(
        fixture.entities,
        pino({ enabled: false }),
      )
      let draws: number = 0
      const read: () => Promise<PreviewFrame> = (): Promise<PreviewFrame> =>
        preview.firstFrame('ui.png', 'same', (): Promise<PreviewFrame> =>
          Promise.resolve({ png: Uint8Array.of(++draws), warnings: [] }),
        )
      const [first, second]: [PreviewFrame, PreviewFrame] = await Promise.all([read(), read()])
      first.png.fill(0)
      assert.deepEqual(second.png, Uint8Array.of(1))
      assert.equal(draws, 1)
    })
    test('预览按访问顺序淘汰超过 128 条的路径，不跨工作区复用', async (): Promise<void> => {
      await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
      await using first: CanvasPreviewService = await CanvasPreviewService.open(
        fixture.entities,
        pino({ enabled: false }),
      )
      await using second: CanvasPreviewService = await CanvasPreviewService.open(
        fixture.entities,
        pino({ enabled: false }),
      )
      const read: (
        preview: CanvasPreviewService,
        id: number,
        value: number,
      ) => Promise<Uint8Array> = async (
        preview: CanvasPreviewService,
        id: number,
        value: number,
      ): Promise<Uint8Array> =>
        (
          await preview.firstFrame(String(id) + '.png', 'same', (): Promise<PreviewFrame> =>
            Promise.resolve({ png: Uint8Array.of(value), warnings: [] }),
          )
        ).png
      for (let index: number = 0; index < 128; index++) await read(first, index, 1)
      assert.deepEqual(await read(first, 0, 2), Uint8Array.of(1))
      await read(first, 128, 2)
      assert.deepEqual(await read(first, 1, 3), Uint8Array.of(3))
      assert.deepEqual(await read(first, 0, 4), Uint8Array.of(1))
      assert.deepEqual(await read(second, 0, 5), Uint8Array.of(5))
    })
  }
}

/** @anchor canvas-conversion-cache */
export class CanvasBudgetTests {
  private constructor() {}

  static {
    test('大输入和需要转义的大输出完整返回且不驻留', async (): Promise<void> => {
      const largeInput: string = ' '.repeat(1048576) + '<Canvas name="大输入"></Canvas>'
      const expectedInput: string = CanvasConverter.toInlineBase64(CanvasTsx.read(largeInput))
      const document: CanvasDocument = CanvasConverter.fromInline(
        `==hjson:大输出:\n[{"type":"UILabel","name":"文本","text":"${'\\u0001'.repeat(210000)}"}]==`,
      )
      const source: string = CanvasConverter.toInlineBase64(document)
      const expectedOutput: string = CanvasTsx.write(document, Option.none())
      assert.ok(Buffer.byteLength(source) < 1048576)
      await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
      const service: CanvasConversionPort = fixture.conversion
      assert.ok(Buffer.byteLength(expectedOutput) > 1048576)
      for (let repeat: number = 0; repeat < 2; repeat += 1) {
        assert.equal(await service.tsxToBase64(largeInput), expectedInput)
        assert.equal(fixture.compute.completed, repeat * 2 + 1)
        assert.equal(await service.base64ToTsx(source), expectedOutput)
        assert.equal(fixture.compute.completed, repeat * 2 + 2)
      }
    })
  }
}
