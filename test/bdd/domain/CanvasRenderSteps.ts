import assert from 'node:assert/strict'
import type { CanvasKit, Image, ImageInfo } from 'canvaskit-wasm'
import { Array as EffectArray, Option } from 'effect'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { CanvasRenderer } from '../../../src/toolkit/canvas/render/CanvasRenderer.ts'
import type {
  CanvasFont,
  CanvasRenderDiagnostic,
  CanvasRenderInput,
  CanvasRenderResult,
  CanvasResource,
  CanvasViewport,
} from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { CanvasResourceKind } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { CanvasPreviewBackend } from '../../../src/toolkit/workspace/compute/CanvasPreviewBackend.ts'
import { CanvasPreviewFont } from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreviewInputs.ts'
import type { DataTable, supportCodeLibraryBuilder } from '@cucumber/cucumber'
import type { DomainStepRegistration } from './ScriptRequirementsSteps.ts'
import { ArchivedCanvasSteps } from './ArchivedCanvasSteps.ts'
import { ImageSlice, type ImageSlices } from '../../../src/toolkit/canvas/ImageSlice.ts'
import { GuidMetadataParser } from '../../../src/toolkit/project/FileEntities.ts'

interface CanvasTexture {
  readonly guid: string
  readonly viewport: CanvasViewport
  readonly maxSize: number
  readonly rgba: Uint8Array
  imageSlices: ImageSlices
}

interface CanvasRenderWorld {
  backend: CanvasKit
  frame: CanvasRenderResult
  textures: CanvasTexture[]
  fonts: readonly CanvasFont[]
}

interface CanvasStepRegistration extends DomainStepRegistration {
  readonly Before: typeof supportCodeLibraryBuilder.methods.Before
}

export class CanvasRenderSteps {
  private constructor() {}

  public static register(this: void, steps: CanvasStepRegistration): void {
    ArchivedCanvasSteps.register(steps)
    steps.Before(function (this: CanvasRenderWorld): void {
      this.textures = []
      this.fonts = []
    })
    steps.When(
      '准备 GUID {string} 的 {int} × {int} RGBA 纹理 {string}，导入上限为 {int}',
      function (
        this: CanvasRenderWorld,
        guid: string,
        width: number,
        height: number,
        rgbaHex: string,
        maxSize: number,
      ): void {
        const rgba: Buffer = Buffer.from(rgbaHex, 'hex')
        assert.equal(rgba.length, width * height * 4)
        this.textures.push({
          guid,
          viewport: { width, height },
          maxSize,
          rgba,
          imageSlices: ImageSlice.empty(),
        })
      },
    )
    steps.When(
      '图片 GUID {string} 的元数据为',
      function (this: CanvasRenderWorld, guid: string, source: string): void {
        const texture: CanvasTexture = Option.getOrThrow(
          Option.fromUndefinedOr(
            this.textures.find((entry: CanvasTexture): boolean => entry.guid === guid),
          ),
        )
        assert.equal(GuidMetadataParser.parse(source), guid)
        texture.imageSlices = GuidMetadataParser.imageSlices(source)
      },
    )
    steps.When(
      '使用随应用分发的 Medium 字体',
      async function (this: CanvasRenderWorld): Promise<void> {
        this.fonts = [await CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf')]
      },
    )
    steps.When('Canvas 字体文件只含 Git LFS 指针', function (this: CanvasRenderWorld): void {
      this.fonts = [
        {
          name: 'ToolkitAlibabaPuHuiTiMedium',
          revision: 'bundled',
          bytes: Buffer.from(
            'version https://git-lfs.github.com/spec/v1\n' +
              `oid sha256:${'0'.repeat(64)}\n` +
              'size 1\n',
          ),
        },
      ]
    })
    steps.Then(
      '字体校验和渲染以下 Canvas TSX 的首帧均报告 {string}',
      async function (this: CanvasRenderWorld, message: string, source: string): Promise<void> {
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        assert.throws(
          (): void => {
            CanvasRenderer.validateFonts(this.fonts, backend)
          },
          {
            message,
          },
        )
        await assert.rejects(
          CanvasRenderer.render(
            {
              document: CanvasTsx.read(source),
              viewport: { width: 64, height: 64 },
              resources: [],
              palette: new Map(),
              fonts: this.fonts,
              timeSeconds: 0,
            },
            backend,
          ),
          (error: Error): boolean =>
            error.cause instanceof Error && error.cause.message === message,
        )
      },
    )
    steps.When(
      '在 {int} × {int} 视口渲染以下 Canvas TSX 的首帧',
      async function (
        this: CanvasRenderWorld,
        width: number,
        height: number,
        source: string,
      ): Promise<void> {
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        this.backend = backend
        const input: CanvasRenderInput = {
          document: CanvasTsx.read(source),
          viewport: { width, height },
          resources: this.textures.map((texture: CanvasTexture): CanvasResource =>
            CanvasRenderSteps.image(backend, texture),
          ),
          palette: new Map(),
          fonts: this.fonts,
          timeSeconds: 0,
        }
        this.frame = await CanvasRenderer.render(input, backend)
      },
    )
    steps.Then(
      'Canvas PNG 的像素符合下表',
      function (this: CanvasRenderWorld, table: DataTable): void {
        const image: Image = CanvasRenderSteps.decode(this)
        try {
          assert.equal(image.width(), this.frame.width)
          assert.equal(image.height(), this.frame.height)
          for (const row of table.rows()) {
            const [x, y, ...expected]: readonly number[] = row.map(Number)
            assert.ok(typeof x === 'number' && typeof y === 'number')
            const rgba: ReturnType<typeof image.readPixels> = image.readPixels(
              x,
              y,
              CanvasRenderSteps.imageInfo(this.backend, { width: 1, height: 1 }),
            )
            assert.deepEqual(rgba, Uint8Array.from(expected), `像素 ${String(x)}, ${String(y)}`)
          }
        } finally {
          image.delete()
        }
      },
    )
    steps.Then('Canvas PNG 含可见文字像素', function (this: CanvasRenderWorld): void {
      const { width, height }: CanvasRenderResult = this.frame
      const rgba: Uint8Array = CanvasRenderSteps.read(this, 0, 0, { width, height })
      assert.ok(rgba.some((value: number, index: number): boolean => index % 4 === 3 && value > 0))
    })
    steps.Then(
      'PNG 从横坐标 {int} 开始的 {int} 列内，两个文字行的首个可见像素相距 {int} 行',
      function (this: CanvasRenderWorld, left: number, width: number, expected: number): void {
        const height: number = this.frame.height
        const pixels: Uint8Array = CanvasRenderSteps.read(this, left, 0, { width, height })
        const starts: number[] = []
        const stride: number = width * 4
        let previous: boolean = false
        for (let row: number = 0; row < height; row += 1) {
          const visible: boolean = pixels
            .subarray(row * stride, (row + 1) * stride)
            .some((value: number, index: number): boolean => index % 4 === 3 && value > 0)
          if (visible && !previous) starts.push(row)
          previous = visible
        }
        assert.equal(starts.length, 2)
        assert.equal(EffectArray.getUnsafe(starts, 1) - EffectArray.getUnsafe(starts, 0), expected)
      },
    )
    steps.Then(
      'PNG 下半区两个字的跨度比上半区增加 {int} 像素，允许 1 像素栅格误差',
      function (this: CanvasRenderWorld, expected: number): void {
        const width: number = this.frame.width
        const height: number = this.frame.height / 2
        const viewport: CanvasViewport = { width, height }
        const original: number = CanvasRenderSteps.opaqueSpan(
          CanvasRenderSteps.read(this, 0, 0, viewport),
          width,
        )
        const spaced: number = CanvasRenderSteps.opaqueSpan(
          CanvasRenderSteps.read(this, 0, height, viewport),
          width,
        )
        assert.ok(Math.abs(spaced - original - expected) <= 1)
      },
    )
    steps.Then(
      'Canvas PNG 交付 {int} × {int} 的画布与 {int} 个节点',
      function (this: CanvasRenderWorld, width: number, height: number, nodes: number): void {
        assert.deepEqual(
          [this.frame.width, this.frame.height, this.frame.nodes.length],
          [width, height, nodes],
        )
      },
    )
    steps.Then(
      'Canvas 首帧的第 {int} 个节点为 {string}',
      function (this: CanvasRenderWorld, index: number, name: string): void {
        assert.equal(EffectArray.getUnsafe(this.frame.nodes, index - 1).name, name)
      },
    )
    steps.Then(
      'Canvas 首帧第 {int} 个节点的左上角为 {float}, {float}',
      function (this: CanvasRenderWorld, index: number, x: number, y: number): void {
        assert.deepEqual(EffectArray.getUnsafe(this.frame.nodes, index - 1).corners[0], { x, y })
      },
    )
    steps.Then(
      'Canvas 首帧报告图片 {string} 在节点 {int} 缺失',
      function (this: CanvasRenderWorld, guid: string, nodeIndex: number): void {
        const diagnostic: CanvasRenderDiagnostic = {
          code: 'load-image-fallback-white',
          message: 'Canvas 图片 GUID 未命中，使用白图：' + guid,
          nodeIndices: [nodeIndex],
          resourceGuid: Option.some(guid),
          sourceRelativePath: Option.none(),
        }
        assert.deepEqual(this.frame.diagnostics, [diagnostic])
      },
    )
    steps.Then(
      'Canvas 首帧只在节点 {int} 报告文字不可见',
      function (this: CanvasRenderWorld, nodeIndex: number): void {
        assert.deepEqual(
          this.frame.diagnostics.map(
            ({
              code,
              nodeIndices,
            }: CanvasRenderDiagnostic): readonly [string, readonly number[]] => [code, nodeIndices],
          ),
          [['LINT-CANVAS-TEXT-INVISIBLE', [nodeIndex]]],
        )
      },
    )
    steps.Then('Canvas 首帧未报告诊断且无可播放动画', function (this: CanvasRenderWorld): void {
      assert.deepEqual(this.frame.diagnostics, [])
      assert.equal(this.frame.animated, false)
    })
  }

  private static decode({ backend, frame }: CanvasRenderWorld): Image {
    const image: ReturnType<CanvasKit['MakeImageFromEncoded']> = backend.MakeImageFromEncoded(
      frame.png,
    )
    assert.ok(image !== null, 'Canvas PNG 无法解码')
    return image
  }

  private static imageInfo(backend: CanvasKit, viewport: CanvasViewport): ImageInfo {
    return {
      ...viewport,
      alphaType: backend.AlphaType.Unpremul,
      colorType: backend.ColorType.RGBA_8888,
      colorSpace: backend.ColorSpace.SRGB,
    }
  }

  private static read(
    world: CanvasRenderWorld,
    left: number,
    top: number,
    viewport: CanvasViewport,
  ): Uint8Array {
    const image: Image = CanvasRenderSteps.decode(world)
    try {
      const rgba: ReturnType<Image['readPixels']> = image.readPixels(
        left,
        top,
        CanvasRenderSteps.imageInfo(world.backend, viewport),
      )
      assert.ok(rgba instanceof Uint8Array)
      return rgba
    } finally {
      image.delete()
    }
  }

  private static opaqueSpan(pixels: Uint8Array, width: number): number {
    let left: number = width
    let right: number = -1
    for (let index: number = 3; index < pixels.length; index += 4) {
      if (pixels[index] !== 255) continue
      const x: number = Math.floor(index / 4) % width
      left = Math.min(left, x)
      right = Math.max(right, x)
    }
    assert.ok(right > left)
    return right - left
  }

  private static image(backend: CanvasKit, texture: CanvasTexture): CanvasResource {
    const image: ReturnType<CanvasKit['MakeImage']> = backend.MakeImage(
      CanvasRenderSteps.imageInfo(backend, texture.viewport),
      texture.rgba,
      texture.viewport.width * 4,
    )
    assert.ok(image !== null)
    try {
      const bytes: ReturnType<typeof image.encodeToBytes> = image.encodeToBytes()
      assert.ok(bytes !== null)
      return {
        guid: texture.guid,
        kind: CanvasResourceKind.Image,
        sourceRelativePath: texture.guid + '.png',
        revision: 'bdd',
        bytes: Uint8Array.from(bytes),
        textureMaxSize: Option.some(texture.maxSize),
        imageSlices: texture.imageSlices,
      }
    } finally {
      image.delete()
    }
  }
}
