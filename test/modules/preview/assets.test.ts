import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { test } from 'vitest'
import { Option } from 'effect'
import { readSheet } from 'read-excel-file/node'
import type { Row } from 'read-excel-file/node'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { CanvasAssets } from '../../../src/preview/build/CanvasAssets.ts'
import type { PreparedCanvas } from '../../../src/preview/build/CanvasAssets.ts'
import { SiteFiles } from '../../../src/preview/build/SiteFiles.ts'
import { CanvasPreviewBackend } from '../../../src/toolkit/workspace/compute/CanvasPreviewBackend.ts'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import { CanvasPaletteReader } from '../../../src/toolkit/canvas/render/CanvasPalette.ts'
import { CanvasResourceKind } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import type { CanvasColor } from '../../../src/toolkit/canvas/render/CanvasTypesBase.ts'

/** @anchor preview-assets */
interface AssetCase {
  readonly name: string
  readonly extension: string
  readonly metadata: boolean
  readonly color: string
  readonly error: Option.Option<string>
}

/** @anchor preview-assets */
export class PreviewAssetsTest {
  private constructor() {}

  static {
    test('统一调色板入口固定目标色缺失语义', (): void => {
      const colors: ReadonlyMap<string, CanvasColor> = new Map([
        ['现有', { r: 1, g: 0, b: 0, a: 1, palette: Option.none() }],
      ])
      assert.deepEqual(CanvasPaletteReader.require(colors, Option.none()), colors)
      assert.throws(
        (): void => {
          CanvasPaletteReader.require(colors, Option.some(new Set(['缺失'])))
        },
        { message: '展示颜色未命中：缺失' },
      )
    })

    test('显式工程导出从引用图片生成 PNG 与可读回的 TSX', async (): Promise<void> => {
      await mkdir(resolve('_build/tests'), { recursive: true })
      const directoryFullPath: string = await mkdtemp(resolve('_build/tests/preview-export-'))
      try {
        const projectFullPath: string = join(directoryFullPath, 'project')
        const outputFullPath: string = join(directoryFullPath, 'output')
        const project: SiteFiles = new SiteFiles(projectFullPath)
        const guid: string = 'e'.repeat(32)
        const bytes: Uint8Array = CanvasConverter.toBinary(
          CanvasTsx.read(
            `<Canvas name="导出"><UIRawImage name="纹理" parentAnchor={TextAnchor.UPPER_LEFT} anchor={TextAnchor.UPPER_LEFT} size={[432, 640, 1]} fileGuid="${guid}" /></Canvas>`,
          ),
        )
        await Promise.all([
          project.copy('texture.png', 'res/frontend/icons/quillkit.png'),
          project.write('texture.png.guid', guid),
          project.bytes('UI_Menu.canvas', bytes),
          project.bytes('UI_GameOver.canvas', bytes),
        ])
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        await new CanvasAssets(projectFullPath).build(new SiteFiles(outputFullPath), backend)
        for (const name of ['menu', 'game_over']) {
          const tsx: string = await readFile(join(outputFullPath, 'canvas', name + '.tsx'), 'utf8')
          assert.deepEqual(CanvasConverter.toBinary(CanvasTsx.read(tsx)), bytes)
          const png: Buffer = await readFile(join(outputFullPath, 'canvas', name + '.png'))
          const image: Image = Option.getOrThrow(
            Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
          )
          try {
            assert.equal(image.width(), 1080)
            assert.equal(image.height(), 2160)
            const pixel: Uint8Array | Float32Array = Option.getOrThrow(
              Option.fromNullishOr(
                image.readPixels(216, 320, {
                  width: 1,
                  height: 1,
                  colorType: backend.ColorType.RGBA_8888,
                  alphaType: backend.AlphaType.Unpremul,
                  colorSpace: backend.ColorSpace.SRGB,
                }),
              ),
            )
            assert.deepEqual(Array.from(pixel), [17, 34, 66, 255])
          } finally {
            image.delete()
          }
        }
      } finally {
        await rm(directoryFullPath, { recursive: true })
      }
    })

    test('Canvas 资源最小集合、GUID 元数据、调色板与严格失败路径', async (): Promise<void> => {
      // @non-manual-path 只读颜色表夹具，用于验证真实 XLSX 列与通道解析。
      const paletteFullPath: string = resolve('test/data/projects/水果切切切/表格/颜色表.xlsx')
      const rows: readonly Row[] = await readSheet(paletteFullPath, 1, { trim: false })
      const header: Row = Option.getOrThrow(Option.fromNullishOr(rows[0]))
      const row: Row = Option.getOrThrow(Option.fromNullishOr(rows[3]))
      const color: string = String(row[header.indexOf('name')])
      const channels: number[] = String(row[header.indexOf('color')]).split(';').map(Number)
      const buddyGuid: string = 'a'.repeat(32)
      const atlasGuid: string = 'b'.repeat(32)
      const skeletonGuid: string = 'c'.repeat(32)
      const imageGuid: string = 'd'.repeat(32)
      const paletteGuid: string = 'e'.repeat(32)
      const spineFiles: readonly (readonly [string, string])[] = [
        ['hero.atlas', atlasGuid],
        ['hero.skel', skeletonGuid],
        ['buddy.json', buddyGuid],
      ]
      const cases: readonly AssetCase[] = [
        { name: 'string', extension: '.png', metadata: true, color, error: Option.none() },
        { name: 'object', extension: '.png', metadata: true, color, error: Option.none() },
        {
          name: 'missing-guid',
          extension: '.png',
          metadata: false,
          color,
          error: Option.some('展示资源 GUID 未命中：' + imageGuid),
        },
        {
          name: 'format',
          extension: '.txt',
          metadata: true,
          color,
          error: Option.some('展示资源格式不受支持：image.txt'),
        },
        {
          name: 'color',
          extension: '.png',
          metadata: true,
          color: 'missing-preview-color',
          error: Option.some('展示颜色未命中：missing-preview-color'),
        },
      ]
      await mkdir(resolve('_build/tests'), { recursive: true })
      for (const scenario of cases) {
        const directoryFullPath: string = await mkdtemp(resolve('_build/tests/preview-assets-'))
        const input: SiteFiles = new SiteFiles(join(directoryFullPath, 'project'))
        try {
          await input.copy('palette.xlsx', paletteFullPath)
          await input.write('palette.xlsx.guid', paletteGuid)
          await input.write('setting.json', JSON.stringify({ paletteExcel: paletteGuid }))
          await input.write('unused.png', 'unused asset')
          await input.write('unused.png.guid', 'f'.repeat(32))
          await input.write('image' + scenario.extension, 'selected asset')
          for (const [file, guid] of spineFiles) {
            await input.write(file, file)
            await input.write(file + '.guid', guid)
          }
          if (scenario.metadata)
            await input.write(
              'image' + scenario.extension + '.guid',
              scenario.name === 'object'
                ? JSON.stringify({ guid: imageGuid, maxSize: 256 })
                : imageGuid,
            )
          const bytes: Uint8Array = CanvasConverter.toBinary(
            CanvasTsx.read(
              `<Canvas name="preview"><UIRawImage name="image" fileGuid="${imageGuid}" /><UIRect name="color" color={palette("${scenario.color}")} /><UISpine name="hero" atlasGuid="${atlasGuid}" skelGuid="${skeletonGuid}" pngGuids={["${imageGuid}"]} /><UISpine name="buddy" atlasGuid="${atlasGuid}" jsonGuid="${buddyGuid}" pngGuids={["${imageGuid}"]} /><UISpine name="bundle" nameInBundle="effect" /></Canvas>`,
            ),
          )
          for (const name of ['UI_Menu.canvas', 'UI_GameOver.canvas'])
            await input.bytes(name, bytes)
          const prepared: Promise<readonly PreparedCanvas[]> = new CanvasAssets(
            join(directoryFullPath, 'project'),
          ).prepare()
          if (Option.isSome(scenario.error)) {
            await assert.rejects(prepared, { message: scenario.error.value })
          } else {
            const canvases: readonly PreparedCanvas[] = await prepared
            assert.deepEqual(
              canvases.map((canvas: PreparedCanvas): string => canvas.outputRelativePath),
              ['menu', 'game_over'],
            )
            for (const canvas of canvases) {
              assert.deepEqual(canvas.input.viewport, { width: 1080, height: 2160 })
              assert.equal(canvas.input.timeSeconds, 0)
              assert.deepEqual(
                canvas.input.resources.map(
                  (resource: (typeof canvas.input.resources)[number]): readonly string[] => [
                    resource.guid,
                    resource.kind,
                    Buffer.from(resource.bytes).toString(),
                  ],
                ),
                [
                  [buddyGuid, 'spine-json', 'buddy.json'],
                  [atlasGuid, 'spine-atlas', 'hero.atlas'],
                  [skeletonGuid, 'spine-binary', 'hero.skel'],
                  [imageGuid, 'image', 'selected asset'],
                ],
              )
              const resource: (typeof canvas.input.resources)[number] = Option.getOrThrow(
                Option.fromNullishOr(
                  canvas.input.resources.find(
                    (entry: (typeof canvas.input.resources)[number]): boolean =>
                      entry.kind === CanvasResourceKind.Image,
                  ),
                ),
              )
              assert.equal(resource.guid, imageGuid)
              assert.equal(resource.sourceRelativePath, 'image.png')
              assert.deepEqual(
                resource.textureMaxSize,
                scenario.name === 'object' ? Option.some(256) : Option.none(),
              )
              assert.equal(Buffer.from(resource.bytes).toString(), 'selected asset')
              assert.deepEqual(
                [...canvas.input.palette],
                [
                  [
                    color,
                    {
                      r: Option.getOrThrow(Option.fromNullishOr(channels[0])) / 255,
                      g: Option.getOrThrow(Option.fromNullishOr(channels[1])) / 255,
                      b: Option.getOrThrow(Option.fromNullishOr(channels[2])) / 255,
                      a: Option.getOrThrow(Option.fromNullishOr(channels[3])) / 255,
                      palette: Option.none(),
                    },
                  ],
                ],
              )
              assert.deepEqual(CanvasConverter.toBinary(CanvasTsx.read(canvas.tsx)), bytes)
              assert.equal(canvas.input.fonts.length, 1)
              assert.equal(
                Option.getOrThrow(Option.fromNullishOr(canvas.input.fonts[0])).name,
                'ToolkitAlibabaPuHuiTiMedium',
              )
              assert.ok(
                Option.getOrThrow(Option.fromNullishOr(canvas.input.fonts[0])).bytes.byteLength > 0,
              )
            }
          }
        } finally {
          input.report()
          await rm(directoryFullPath, { recursive: true })
        }
      }
    })
  }
}
