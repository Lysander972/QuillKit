import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'

import { test, vi, type MockInstance, type TestContext } from 'vitest'
import { Option } from 'effect'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import type { LogicalEntitySnapshot } from '../../../src/toolkit/project/LogicalEntities.ts'
import { DerivedViewPaths } from '../../../src/toolkit/project/DerivedViewPaths.ts'
import type { EntityCanvasResources } from '../../../src/toolkit/workspace/state/entities/sources/EntityCanvasResources.ts'
import type { CanvasKit, Image, Surface, Paint } from 'canvaskit-wasm'
import { CanvasConverter } from '@quillkit/host/canvas'
import pino from 'pino'
import { z } from 'zod'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { SdkDocument } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { CanvasRenderer } from '../../../src/toolkit/canvas/render/CanvasRenderer.ts'
import { CanvasPlayback } from '../../../src/toolkit/canvas/render/CanvasPlaybackData.ts'
import { CpuRenderSession } from '../../../src/toolkit/canvas/render/CpuRenderSession.ts'
import type {
  CanvasRenderInput,
  CanvasRenderResult,
} from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

/**
 * @anchor preview-service-contract
 * @anchor preview-cpu-render-boundary
 * @anchor preview-render-dependencies
 * @anchor host-preview-dispatch
 */
export class CanvasPreviewTest {
  private constructor() {}

  static {
    test('Host 从工程实体交付 PNG，纹理变化后刷新面板和 TSX 引用的图片', async ({
      signal,
    }: TestContext): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const textureGuid: string = 'b'.repeat(32)
      const canvasGuid: string = 'a'.repeat(32)
      const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
        `<Canvas name="展示"><UIRawImage name="图片" parentAnchor="UPPER_LEFT" anchor="UPPER_LEFT" size={[2,2,1]} fileGuid="${textureGuid}"></UIRawImage></Canvas>`,
      )
      const png: (color: Float32Array) => Uint8Array = (color: Float32Array): Uint8Array => {
        const surface: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(2, 2)))
        const paint: Paint = new backend.Paint()
        try {
          paint.setColor(color)
          surface.getCanvas().drawRect(backend.XYWHRect(0, 0, 2, 2), paint)
          const image: Image = surface.makeImageSnapshot()
          try {
            return Option.getOrThrow(
              Option.fromNullishOr(image.encodeToBytes(backend.ImageFormat.PNG)),
            )
          } finally {
            image.delete()
          }
        } finally {
          paint.delete()
          surface.dispose()
        }
      }
      const pixel: (bytes: Uint8Array) => number[] = (bytes: Uint8Array): number[] => {
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(bytes)),
        )
        try {
          return Array.from(
            Option.getOrThrow(
              Option.fromNullishOr(
                image.readPixels(0, 0, {
                  width: 1,
                  height: 1,
                  colorType: backend.ColorType.RGBA_8888,
                  alphaType: backend.AlphaType.Unpremul,
                  colorSpace: backend.ColorSpace.SRGB,
                }),
              ),
            ),
          )
        } finally {
          image.delete()
        }
      }
      try {
        await workspace.write('setting.json', 'guid: preview\nname: 预览\nmainMap: ""')
        await workspace.write('ui.canvas', CanvasConverter.toBinary(document))
        await workspace.write('ui.canvas.guid', canvasGuid)
        await workspace.write('duplicate.canvas', CanvasConverter.toBinary(document))
        await workspace.write('duplicate.canvas.guid', 'c'.repeat(32))
        await workspace.write('texture.png', png(backend.Color4f(1, 0, 0, 1)))
        await workspace.write('texture.png.guid', textureGuid)
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const snapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
          const resources: EntityCanvasResources = entities.canvasResources
          const [first, second]: readonly [
            Awaited<ReturnType<EntityCanvasResources['read']>>,
            Awaited<ReturnType<EntityCanvasResources['read']>>,
          ] = [resources.read(snapshot, textureGuid), resources.read(snapshot, textureGuid)]
          assert.equal(first, second)
          assert.equal(first.content, workspace.files.current.content('texture.png'))
          const cloned: Uint8Array = first.content.copyBytes()
          cloned.fill(0)
          assert.deepEqual(pixel(second.content.copyBytes()), [255, 0, 0, 255])
        })()
        const logs: string[] = []
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino(
            {},
            {
              write: (line: string): void => {
                logs.push(line)
              },
            },
          ),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
          Option.some({
            backend: (): Promise<typeof backend> => Promise.resolve(backend),
            fonts: [],
            player: Option.none(),
          }),
        )
        try {
          const startup: z.ZodType<{
            event: 'host-startup'
            performance: { work: { canvasFirstFrameCount: number } }
          }> = z.object({
            event: z.literal('host-startup'),
            performance: z.object({ work: z.object({ canvasFirstFrameCount: z.number() }) }),
          })
          const firstFrameCounts: number[] = logs.flatMap((line: string): number[] => {
            const event: z.ZodSafeParseResult<z.output<typeof startup>> = startup.safeParse(
              JSON.parse(line),
            )
            return event.success ? [event.data.performance.work.canvasFirstFrameCount] : []
          })
          assert.deepEqual(firstFrameCounts, [1])
          assert.deepEqual(
            await readFile(join(workspace.fullPath, DerivedViewPaths.viewsRelativePath, 'ui.png')),
            await readFile(
              join(workspace.fullPath, DerivedViewPaths.viewsRelativePath, 'duplicate.png'),
            ),
          )
          assert.equal(await host.canvasId('ui.canvas'), canvasGuid)
          const request: Parameters<Host['openPreview']>[0] = {
            sourceEntityId: canvasGuid,
            viewport: { width: 2, height: 2 },
            previousFingerprint: Option.none(),
          }
          const render: MockInstance<typeof CanvasRenderer.render> = vi.spyOn(
            CanvasRenderer,
            'render',
          )
          const display: Awaited<ReturnType<Host['openPreview']>> = await host.openPreview(
            request,
            signal,
          )
          try {
            const first: Option.Option.Value<Awaited<ReturnType<typeof display.take>>> =
              Option.getOrThrow(await display.take(signal))
            assert.equal(render.mock.calls.length, 1)
            const firstFrame: CanvasRenderResult = Option.getOrThrow(first.snapshot).firstFrame
            assert.deepEqual(pixel(firstFrame.png), [255, 0, 0, 255])
            assert.ok(Option.isNone(Option.getOrThrow(first.snapshot).playback))
            const same: typeof display = await host.openPreview(
              { ...request, previousFingerprint: Option.some(first.fingerprint) },
              signal,
            )
            try {
              const unchanged: typeof first = Option.getOrThrow(await same.take(signal))
              assert.equal(unchanged.fingerprint, first.fingerprint)
              assert.ok(Option.isNone(unchanged.snapshot))
              assert.equal(render.mock.calls.length, 1)
            } finally {
              await same.close()
            }
            assert.ok(
              first.baseline.files.some(
                (file: (typeof first.baseline.files)[number]): boolean =>
                  file.relativePath === 'texture.png.guid',
              ),
            )
            await workspace.write('texture.png', png(backend.Color4f(0, 1, 0, 1)))
            const refreshed: typeof first = Option.getOrThrow(await display.take(signal))
            assert.deepEqual(
              pixel(Option.getOrThrow(refreshed.snapshot).firstFrame.png),
              [0, 255, 0, 255],
            )
            assert.notEqual(refreshed.fingerprint, first.fingerprint)
            const htmlFullPath: string = join(workspace.fullPath, refreshed.view.viewRelativePath)
            const html: string = await readFile(htmlFullPath, 'utf8')
            assert.deepEqual(
              CanvasConverter.toBinary(CanvasTsx.read(html)),
              CanvasConverter.toBinary(document),
            )

            await workspace.write('texture.png', png(backend.Color4f(0, 0, 1, 1)))
            const updated: typeof first = Option.getOrThrow(await display.take(signal))
            assert.deepEqual(
              pixel(Option.getOrThrow(updated.snapshot).firstFrame.png),
              [0, 0, 255, 255],
            )

            const derivedFullPath: string = join(
              workspace.fullPath,
              refreshed.view.viewRelativePath,
            )
            const guidFullPath: string = join(workspace.fullPath, 'ui.canvas.guid')
            const repairGuid: () => Promise<void> = async (): Promise<void> => {
              await unlink(guidFullPath)
              await vi.waitFor(
                async (): Promise<void> => {
                  const generated: string = await readFile(guidFullPath, 'utf8')
                  assert.equal(generated.length, 32)
                  assert.equal(Buffer.from(generated, 'hex').toString('hex'), generated)
                  assert.notEqual(generated, canvasGuid)
                  assert.equal(await host.canvasId('ui.canvas'), generated)
                  assert.equal(
                    (await host.readView(refreshed.view.viewRelativePath, signal, Option.none()))
                      .text,
                    html,
                  )
                },
                { timeout: 10_000 },
              )
            }
            await repairGuid()
            assert.equal(await readFile(derivedFullPath, 'utf8'), html)
            await workspace.write('ui.canvas.guid', canvasGuid)
            await vi.waitFor(
              async (): Promise<void> => {
                assert.equal(
                  (await host.readView(refreshed.view.viewRelativePath, signal, Option.none()))
                    .text,
                  html,
                )
                assert.equal(await host.canvasId('ui.canvas'), canvasGuid)
              },
              { timeout: 10_000 },
            )

            assert.ok(Option.isNone(await display.take(signal)))
            const restoredDisplay: typeof display = await host.openPreview(request, signal)
            const restored: typeof first = Option.getOrThrow(await restoredDisplay.take(signal))
            assert.deepEqual(
              pixel(Option.getOrThrow(restored.snapshot).firstFrame.png),
              [0, 0, 255, 255],
            )
            await unlink(join(workspace.fullPath, 'ui.canvas'))
            await vi.waitFor(
              async (): Promise<void> => {
                await assert.rejects(readFile(derivedFullPath), { code: 'ENOENT' })
              },
              { timeout: 10_000 },
            )
            assert.ok(Option.isNone(await restoredDisplay.take(signal)))
          } finally {
            render.mockRestore()
            await display.close()
          }
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('Spine 首帧直接绘制，播放数据解码后逐字节复现首帧', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const textureGuid: string = 'b'.repeat(32)
      const spineGuid: string = 'c'.repeat(32)
      const atlasGuid: string = 'd'.repeat(32)
      const skeletonGuid: string = 'e'.repeat(32)
      const png: (color: Float32Array) => Uint8Array = (color: Float32Array): Uint8Array => {
        const surface: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(2, 2)))
        const paint: Paint = new backend.Paint()
        try {
          paint.setColor(color)
          surface.getCanvas().drawRect(backend.XYWHRect(0, 0, 2, 2), paint)
          const image: Image = surface.makeImageSnapshot()
          try {
            return Option.getOrThrow(
              Option.fromNullishOr(image.encodeToBytes(backend.ImageFormat.PNG)),
            )
          } finally {
            image.delete()
          }
        } finally {
          paint.delete()
          surface.dispose()
        }
      }
      try {
        await workspace.write('setting.json', 'guid: preview\nname: 播放\nmainMap: ""')
        await workspace.write('texture.png', png(backend.Color4f(1, 0, 0, 1)))
        await workspace.write('texture.png.guid', textureGuid)
        await workspace.write(
          'spine.canvas',
          CanvasConverter.toBinary(
            CanvasTsx.read(
              `<Canvas name="播放"><UISpine name="骨架" size={[8,8,1]} parentAnchor="MIDDLE_CENTER" anchor="MIDDLE_CENTER" atlasGuid="${atlasGuid}" jsonGuid="${skeletonGuid}" pngGuids={["${textureGuid}"]}/></Canvas>`,
            ),
          ),
        )
        await workspace.write('spine.canvas.guid', spineGuid)
        await workspace.write(
          'spine.atlas',
          [
            'texture.png',
            'size: 2,2',
            'format: RGBA8888',
            'filter: Nearest,Nearest',
            'repeat: none',
            'region',
            '  rotate: false',
            '  xy: 0,0',
            '  size: 2,2',
            '  orig: 2,2',
            '  offset: 0,0',
            '  index: -1',
          ].join('\n'),
        )
        await workspace.write('spine.atlas.guid', atlasGuid)
        await workspace.write(
          'spine.json',
          JSON.stringify({
            skeleton: { spine: '3.8.99', width: 8, height: 8 },
            bones: [{ name: 'root' }],
            slots: [{ name: 'slot', bone: 'root', attachment: 'region' }],
            skins: [
              { name: 'default', attachments: { slot: { region: { width: 4, height: 4 } } } },
            ],
            animations: { move: { bones: { root: { translate: [{ x: 0 }, { time: 1, x: 4 }] } } } },
          }),
        )
        await workspace.write('spine.json.guid', skeletonGuid)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.none(),
          Option.some({
            backend: (): Promise<typeof backend> => Promise.resolve(backend),
            fonts: [],
            player: Option.none(),
          }),
        )
        const render: MockInstance<typeof CanvasRenderer.render> = vi.spyOn(
          CanvasRenderer,
          'render',
        )
        const decode: MockInstance<typeof CanvasPlayback.input> = vi.spyOn(CanvasPlayback, 'input')
        try {
          const signal: AbortSignal = AbortSignal.timeout(10000)
          const display: Awaited<ReturnType<Host['openPreview']>> = await host.openPreview(
            {
              sourceEntityId: spineGuid,
              viewport: { width: 16, height: 16 },
              previousFingerprint: Option.none(),
            },
            signal,
          )
          try {
            const content: Option.Option.Value<Awaited<ReturnType<typeof display.take>>> =
              Option.getOrThrow(await display.take(signal))
            const { firstFrame: still, playback }: Option.Option.Value<typeof content.snapshot> =
              Option.getOrThrow(content.snapshot)
            assert.equal(render.mock.calls.length, 1)
            assert.equal(decode.mock.calls.length, 0)
            const input: CanvasRenderInput = CanvasPlayback.input(Option.getOrThrow(playback))
            const layout: ReturnType<typeof CpuRenderSession.layout> =
              CpuRenderSession.layout(input)
            const player: CpuRenderSession = CpuRenderSession.create(input, backend)
            try {
              player.drawFrame(layout, 0, false)
              assert.deepEqual(player.surface.encodePng(), still.png)
              player.drawFrame(layout, 0.5, false)
              assert.notDeepEqual(player.surface.encodePng(), still.png)
              player.drawFrame(layout, 1, false)
              assert.deepEqual(player.surface.encodePng(), still.png)
              assert.equal(render.mock.calls.length, 1)
            } finally {
              player.close()
            }
          } finally {
            await display.close()
          }
        } finally {
          decode.mockRestore()
          render.mockRestore()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}
