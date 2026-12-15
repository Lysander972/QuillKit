import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { Option } from 'effect'
import type { CanvasKit, Image, Paint, Surface } from 'canvaskit-wasm'
import { expect, test } from 'vitest'
import {
  AssetCandidateStorage,
  type AssetCandidates,
} from '../../../src/toolkit/assets/delivery/candidate_lifecycle/candidates/AssetCandidates.ts'
import {
  WorkspaceAssetProcessing,
  ImageRequirement,
  type AssetProcessing,
} from '../../../src/toolkit/assets/delivery/image_processing/processing/AssetProcessing.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { ImageFormat } from '../../../src/toolkit/assets/delivery/image_processing/processing/AssetProcessing.ts'
import { WorkspaceFailure } from '../../../src/toolkit/foundation/failures/Failure.ts'

/** @anchor asset-candidates-contract */
export class AssetCandidatesTest {
  private constructor() {}

  static {
    test('暂存支持多次独立读取且释放实际文件', async (): Promise<void> => {
      const candidates: AssetCandidates = await AssetCandidateStorage.open()
      const signal: AbortSignal = new AbortController().signal
      const bytes: Buffer = Buffer.from([1, 2, 3])
      try {
        const storageId: string = await candidates.store(
          { content: Readable.from([bytes]) },
          signal,
        )
        try {
          assert.deepEqual(await buffer(candidates.read(storageId, signal)), bytes)
          assert.deepEqual(await buffer(candidates.read(storageId, signal)), bytes)
        } finally {
          await candidates.release(storageId)
        }
        await expect(buffer(candidates.read(storageId, signal))).rejects.toThrow('ENOENT')
      } finally {
        await candidates.close()
      }
    })
  }
}

/**
 * @anchor asset-processing-contract
 * @anchor asset-inspection-requirements
 */
export class AssetProcessingTest {
  private constructor() {}

  static {
    test('静态图片候选按解码后的尺寸、格式和 alpha 验收', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const bytes: Uint8Array = AssetProcessingTest.asymmetricPng(backend)
      const processing: AssetProcessing = WorkspaceAssetProcessing
      const signal: AbortSignal = new AbortController().signal
      const inspect: (
        requirement: ImageRequirement,
      ) => Promise<Awaited<ReturnType<AssetProcessing['inspect']>>> = (
        requirement: ImageRequirement,
      ): Promise<Awaited<ReturnType<AssetProcessing['inspect']>>> =>
        processing.inspect(
          [{ name: 'icon.png', content: Readable.from([bytes]) }],
          requirement,
          backend,
          signal,
        )
      const result: Awaited<ReturnType<typeof inspect>> = await inspect(
        new ImageRequirement(ImageFormat.Png, 12, 10, true),
      )
      assert.deepEqual(result.memberNames, ['icon.png'])
      assert.deepEqual(Option.getOrThrow(result.image), {
        width: 12,
        height: 10,
        transparentPixels: 65,
        translucentPixels: 0,
      })
      await expect(inspect(new ImageRequirement(ImageFormat.Png, 12, 11, true))).rejects.toThrow(
        '图片尺寸与要求不符',
      )
      await expect(inspect(new ImageRequirement(ImageFormat.Jpeg, 12, 10, false))).rejects.toThrow(
        '图片实际格式与要求不符',
      )
    })

    test('图片内容流的非 Error 失败保留原始原因', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const source: AsyncIterable<Uint8Array> = {
        [Symbol.asyncIterator](): AsyncIterator<Uint8Array> {
          return {
            next: (): Promise<IteratorResult<Uint8Array>> => {
              const rejection: PromiseWithResolvers<IteratorResult<Uint8Array>> =
                Promise.withResolvers<IteratorResult<Uint8Array>>()
              rejection.reject('源读取失败')
              return rejection.promise
            },
          }
        },
      }
      await assert.rejects(
        WorkspaceAssetProcessing.inspect(
          [{ name: 'icon.png', content: source }],
          new ImageRequirement(ImageFormat.Png, 1, 1, false),
          backend,
          new AbortController().signal,
        ),
        (cause: unknown): boolean =>
          cause instanceof WorkspaceFailure && cause.cause === '源读取失败',
      )
    })

    test('九宫格在多种主体尺寸下保留偏置的主体、越界角饰和透明留白', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const bytes: Uint8Array = AssetProcessingTest.asymmetricPng(backend)
      const request: Parameters<AssetProcessing['renderSlice']>[0] = {
        file: { name: 'frame.png', content: Readable.from([bytes]) },
        slice: {
          slicedBorderLB: { x: 3, y: 2, z: 0 },
          slicedBorderRT: { x: 4, y: 3, z: 0 },
          slicedRectLB: { x: 0, y: 0, z: 0 },
          slicedRectRT: { x: 12, y: 10, z: 0 },
          sourceBody: { left: 2, bottom: 1, right: 9, top: 8 },
        },
        sizes: [
          { width: 7, height: 7 },
          { width: 19, height: 13 },
        ],
      }
      const processing: AssetProcessing = WorkspaceAssetProcessing
      const signal: AbortSignal = new AbortController().signal
      const previews: Awaited<ReturnType<AssetProcessing['renderSlice']>> =
        await processing.renderSlice(request, backend, signal)
      assert.deepEqual(
        previews.images.map(
          (preview: (typeof previews.images)[number]): readonly [number, number] => [
            preview.width,
            preview.height,
          ],
        ),
        [
          [12, 10],
          [24, 16],
        ],
      )
      for (const preview of previews.images) {
        assert.deepEqual(preview.nodes[1]?.corners, [
          { x: 2, y: 2 },
          { x: preview.width - 3, y: 2 },
          { x: preview.width - 3, y: preview.height - 1 },
          { x: 2, y: preview.height - 1 },
        ])
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(preview.png)),
        )
        try {
          const info: Parameters<Image['readPixels']>[2] = {
            width: 1,
            height: 1,
            alphaType: backend.AlphaType.Unpremul,
            colorType: backend.ColorType.RGBA_8888,
            colorSpace: backend.ColorSpace.SRGB,
          }
          assert.deepEqual(image.readPixels(0, 0, info), Uint8Array.of(0, 0, 0, 0))
          assert.deepEqual(image.readPixels(1, 0, info), Uint8Array.of(255, 0, 0, 255))
          assert.deepEqual(
            image.readPixels(preview.width - 1, preview.height - 1, info),
            Uint8Array.of(0, 0, 255, 255),
          )
          assert.deepEqual(image.readPixels(5, 5, info), Uint8Array.of(0, 255, 0, 255))
        } finally {
          image.delete()
        }
      }
      await expect(
        processing.renderSlice(
          {
            ...request,
            file: { name: 'frame.png', content: Readable.from([bytes]) },
            sizes: [{ width: 2, height: 4 }],
          },
          backend,
          signal,
        ),
      ).rejects.toThrow('目标主体太小')
    })
  }

  private static asymmetricPng(backend: CanvasKit): Uint8Array {
    const surface: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(12, 10)))
    const paint: Paint = new backend.Paint()
    try {
      const canvas: ReturnType<Surface['getCanvas']> = surface.getCanvas()
      canvas.clear(backend.TRANSPARENT)
      paint.setColor(backend.GREEN)
      canvas.drawRect(backend.XYWHRect(2, 2, 7, 7), paint)
      paint.setColor(backend.RED)
      canvas.drawRect(backend.XYWHRect(1, 0, 2, 2), paint)
      paint.setColor(backend.BLUE)
      canvas.drawRect(backend.XYWHRect(10, 9, 2, 1), paint)
      const image: Image = surface.makeImageSnapshot()
      try {
        return Option.getOrThrow(Option.fromNullishOr(image.encodeToBytes(backend.ImageFormat.PNG)))
      } finally {
        image.delete()
      }
    } finally {
      paint.delete()
      surface.delete()
    }
  }
}
