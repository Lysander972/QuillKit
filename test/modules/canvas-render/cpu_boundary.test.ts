import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { expect, beforeAll, test, vi, type MockInstance } from 'vitest'
import { Array as EffectArray, Option } from 'effect'
import { ZodError } from 'zod'
import type { CanvasKit, Surface, Canvas, Image, Paint, ImageInfo } from 'canvaskit-wasm'
import { TextureAtlas } from '@pixi-spine/base'
import { AtlasAttachmentLoader, Skeleton, SkeletonJson } from '@pixi-spine/runtime-3.8'
import type { Bone, SkeletonData } from '@pixi-spine/runtime-3.8'
import { CanvasConverter } from '@quillkit/host/canvas'
import {
  CanvasDocument,
  CanvasNode,
  LongVar,
  StringVar,
  Vector3Var,
} from '@quillkit/host/canvas/model'
import { CanvasRenderer } from '../../../src/toolkit/canvas/render/CanvasRenderer.ts'
import { CpuRenderSession } from '../../../src/toolkit/canvas/render/CpuRenderSession.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import type { CanvasRenderInput } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { CanvasResourceKind } from '../../../src/toolkit/canvas/render/RenderContracts.ts'

/**
 * @anchor canvas-render-test-baseline
 * @anchor canvas-render-persistence-engine-convergence
 * @anchor asset-editing-capabilities
 */
export class CpuBoundaryTest {
  private static backend: Option.Option<CanvasKit> = Option.none()

  private constructor() {}

  static {
    test('同一测试 worker 复用 CanvasKit 后端实例', async (): Promise<void> => {
      const [first, second]: readonly [CanvasKit, CanvasKit] = await Promise.all([
        CpuTestBackend.initialize(),
        CpuTestBackend.initialize(),
      ])
      assert.strictEqual(first, second)
    })

    beforeAll(async (): Promise<void> => {
      CpuBoundaryTest.backend = Option.some(await CpuTestBackend.initialize())
    })

    test.each([
      { field: 'parentAnchor', nodeType: 'UIRect', value: 9n },
      { field: 'widthExtend', nodeType: 'UIRect', value: 4n },
      { field: 'fillMethod', nodeType: 'UIRect', value: -2n },
      { field: 'contentType', nodeType: 'UIInput', value: 4n },
    ])(
      '渲染拒绝原生 $field 的枚举域外值',
      async ({
        field,
        nodeType,
        value,
      }: {
        field: string
        nodeType: string
        value: bigint
      }): Promise<void> => {
        const root: CanvasNode = new CanvasNode('Canvas')
        const node: CanvasNode = new CanvasNode(nodeType)
        node.fields.set('name', StringVar.of('越界枚举'))
        node.fields.set(field, LongVar.of(value))
        root.addChild(node)
        await assert.rejects(
          CanvasRenderer.render(
            {
              document: new CanvasDocument('测试', root),
              viewport: { width: 1, height: 1 },
              resources: [],
              palette: new Map(),
              fonts: [],
              timeSeconds: 0,
            },
            Option.getOrThrow(CpuBoundaryTest.backend),
          ),
          (error: unknown): boolean =>
            error instanceof ZodError &&
            error.issues.some((issue: ZodError['issues'][number]): boolean =>
              issue.path.includes(field),
            ),
        )
      },
    )

    test('Spine 3.8 JSON 在 Node 内解析并产生 Y 向下的父子骨骼姿态', (): void => {
      const atlas: TextureAtlas = new TextureAtlas()
      try {
        const parser: SkeletonJson = new SkeletonJson(new AtlasAttachmentLoader(atlas))
        const data: SkeletonData = parser.readSkeletonData({
          skeleton: { spine: '3.8.99' },
          bones: [
            { name: 'root', x: 3, y: 4, rotation: 90 },
            { name: 'child', parent: 'root', x: 10 },
          ],
        })
        const skeleton: Skeleton = new Skeleton(data)
        skeleton.updateWorldTransform()
        const transformed: Bone = Option.getOrThrow(Option.fromNullishOr(skeleton.bones[1]))
        assert.ok(Math.abs(transformed.worldX - 3) < 0.0001)
        assert.ok(Math.abs(transformed.worldY + 14) < 0.0001)
      } finally {
        atlas.dispose()
      }
    })

    test('独立软件 surface 的 PNG 尺寸、像素和重复编码一致', (): void => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const encoded: Uint8Array[] = []
      for (let renderIndex: number = 0; renderIndex < 2; renderIndex += 1) {
        const surface: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(2, 2)))
        try {
          const canvas: Canvas = surface.getCanvas()
          canvas.clear(backend.Color(0, 0, 255, 1))
          const paint: Paint = new backend.Paint()
          try {
            paint.setColor(backend.Color(255, 0, 0, 1))
            canvas.drawRect(backend.XYWHRect(0, 0, 1, 1), paint)
          } finally {
            paint.delete()
          }
          surface.flush()
          const snapshot: Image = surface.makeImageSnapshot()
          try {
            const png: Uint8Array = Option.getOrThrow(
              Option.fromNullishOr(snapshot.encodeToBytes(backend.ImageFormat.PNG)),
            )
            encoded.push(png)
            const decoded: Image = Option.getOrThrow(
              Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
            )
            try {
              assert.equal(decoded.width(), 2)
              assert.equal(decoded.height(), 2)
              const info: ImageInfo = {
                width: 2,
                height: 2,
                colorType: backend.ColorType.RGBA_8888,
                alphaType: backend.AlphaType.Unpremul,
                colorSpace: backend.ColorSpace.SRGB,
              }
              assert.deepEqual(
                Array.from(Option.getOrThrow(Option.fromNullishOr(decoded.readPixels(0, 0, info)))),
                [255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255],
              )
            } finally {
              decoded.delete()
            }
          } finally {
            snapshot.delete()
          }
        } finally {
          surface.dispose()
        }
      }
      assert.deepEqual(
        Option.getOrThrow(Option.fromNullishOr(encoded[0])),
        Option.getOrThrow(Option.fromNullishOr(encoded[1])),
      )
    })

    test('软件 PNG 编解码保留透明、半透明和不透明像素', (): void => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const surface: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(3, 1)))
      try {
        const canvas: Canvas = surface.getCanvas()
        canvas.clear(backend.Color(0, 0, 0, 0))
        const paint: Paint = new backend.Paint()
        try {
          paint.setColor(backend.Color(255, 0, 0, 0.5))
          canvas.drawRect(backend.XYWHRect(1, 0, 1, 1), paint)
          paint.setColor(backend.Color(0, 255, 0, 1))
          canvas.drawRect(backend.XYWHRect(2, 0, 1, 1), paint)
        } finally {
          paint.delete()
        }
        surface.flush()
        const snapshot: Image = surface.makeImageSnapshot()
        try {
          const png: Uint8Array = Option.getOrThrow(
            Option.fromNullishOr(snapshot.encodeToBytes(backend.ImageFormat.PNG)),
          )
          const decoded: Image = Option.getOrThrow(
            Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
          )
          try {
            assert.equal(decoded.width(), 3)
            assert.equal(decoded.height(), 1)
            const info: ImageInfo = {
              width: 3,
              height: 1,
              colorType: backend.ColorType.RGBA_8888,
              alphaType: backend.AlphaType.Unpremul,
              colorSpace: backend.ColorSpace.SRGB,
            }
            assert.deepEqual(
              Array.from(Option.getOrThrow(Option.fromNullishOr(decoded.readPixels(0, 0, info)))),
              [0, 0, 0, 0, 255, 0, 0, 128, 0, 255, 0, 255],
            )
          } finally {
            decoded.delete()
          }
        } finally {
          snapshot.delete()
        }
      } finally {
        surface.dispose()
      }
    })

    test('空 Canvas 生成指定尺寸的透明 PNG', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const root: CanvasNode = new CanvasNode('Canvas')
      root.fields.set('type', StringVar.of('Canvas'))
      root.fields.set('size', Vector3Var.of(2, 3, 0))
      const document: CanvasDocument = new CanvasDocument('空布局', root)
      const image: Awaited<ReturnType<typeof CanvasRenderer.render>> = await CanvasRenderer.render(
        {
          document,
          viewport: { width: 2, height: 3 },
          resources: [],
          palette: new Map(),
          fonts: [],
          timeSeconds: 0,
        },
        backend,
      )
      const decoded: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(image.png)),
      )
      try {
        assert.equal(decoded.width(), 2)
        assert.equal(decoded.height(), 3)
        assert.deepEqual(
          Array.from(
            Option.getOrThrow(
              Option.fromNullishOr(
                decoded.readPixels(0, 0, {
                  width: 2,
                  height: 3,
                  colorType: backend.ColorType.RGBA_8888,
                  alphaType: backend.AlphaType.Unpremul,
                  colorSpace: backend.ColorSpace.SRGB,
                }),
              ),
            ),
          ),
          Array(24).fill(0),
        )
        assert.deepEqual(image.nodes, [])
      } finally {
        decoded.delete()
      }
    })

    test('缺失调色板名称按不透明白色出图并定位节点', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const render: (color: string) => ReturnType<typeof CanvasRenderer.render> = (
        color: string,
      ): ReturnType<typeof CanvasRenderer.render> =>
        CanvasRenderer.render(
          {
            document: CanvasTsx.read(
              `<Canvas name="测试">
<UIRect name={"调试面板"} size={[12, 12, 0]} color={${color}} />
</Canvas>`,
            ),
            viewport: { width: 12, height: 12 },
            resources: [],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      const [missing, white]: readonly [
        Awaited<ReturnType<typeof render>>,
        Awaited<ReturnType<typeof render>>,
      ] = await Promise.all([render('palette("界面用灰白")'), render('rgba(255,255,255,255)')])
      assert.deepEqual(missing.png, white.png)
      assert.deepEqual(white.diagnostics, [])
      assert.deepEqual(missing.diagnostics, [
        {
          code: 'palette-not-found',
          message: 'Canvas 调色板未命中，使用白色：界面用灰白',
          nodeIndices: [0],
          resourceGuid: Option.none(),
          sourceRelativePath: Option.none(),
        },
      ])
    })

    test('Rect 和 Button 缺省使用白色，显式透明保持透明', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document: CanvasTsx.read(
              `<Canvas name="测试">
<UIRect name={"默认方框"} size={[5, 5, 0]} />
<UIButton name={"默认按钮"} pos={[5, 0, 0]} size={[5, 5, 0]} />
<UIRect name={"透明方框"} pos={[10, 0, 0]} size={[5, 5, 0]} color={rgba(255,255,255,0)} />
</Canvas>`,
            ),
            viewport: { width: 15, height: 5 },
            resources: [],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
      )
      try {
        const info: ImageInfo = {
          width: 1,
          height: 1,
          colorType: backend.ColorType.RGBA_8888,
          alphaType: backend.AlphaType.Unpremul,
          colorSpace: backend.ColorSpace.SRGB,
        }
        assert.deepEqual(image.readPixels(2, 2, info), Uint8Array.of(255, 255, 255, 255))
        assert.deepEqual(image.readPixels(7, 2, info), Uint8Array.of(255, 255, 255, 255))
        assert.deepEqual(image.readPixels(12, 2, info), Uint8Array.of(0, 0, 0, 0))
      } finally {
        image.delete()
      }
    })

    test('透明方框的阴影和描边继承源顶点透明度', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document: CanvasTsx.read(
              `<Canvas name="测试">
<UIRect name={"方框"} pos={[2, 1, 0]} size={[4, 4, 0]} color={rgba(0,0,0,0)} shadowColor={rgba(255,0,0,255)} shadowDistance={[2, 0, 0]} outlineColor={rgba(0,0,255,255)} outlineDistance={[1, 3, 0]} />
</Canvas>`,
            ),
            viewport: { width: 8, height: 6 },
            resources: [],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
      )
      try {
        const info: ImageInfo = {
          width: 1,
          height: 1,
          colorType: backend.ColorType.RGBA_8888,
          alphaType: backend.AlphaType.Unpremul,
          colorSpace: backend.ColorSpace.SRGB,
        }
        assert.deepEqual(image.readPixels(4, 3, info), Uint8Array.of(0, 0, 0, 0))
        assert.deepEqual(image.readPixels(6, 3, info), Uint8Array.of(0, 0, 0, 0))
        assert.deepEqual(image.readPixels(1, 0, info), Uint8Array.of(0, 0, 0, 0))
      } finally {
        image.delete()
      }
    })

    test('放大九宫格时保留透明边缘，再与白色底图合成', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const viewport: CanvasRenderInput['viewport'] = { width: 6, height: 1 }
      const guid: string = 'a'.repeat(32)
      const info: ImageInfo = {
        width: 2,
        height: 1,
        colorType: backend.ColorType.RGBA_8888,
        alphaType: backend.AlphaType.Unpremul,
        colorSpace: backend.ColorSpace.SRGB,
      }
      const texture: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImage(info, Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 5), 8)),
      )
      try {
        const bytes: Uint8Array = Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes()))
        for (const background of [0, 255]) {
          const document: CanvasDocument = CanvasTsx.read(
            `<Canvas name="测试">
<UIRawImage name={"底图"} size={[6, 1, 0]} color={rgba(255,255,255,${String(background)})} />
<UIRect name={"贴图"} size={[6, 1, 0]} color={rgba(255,255,255,255)} slicedPicGuid={"${guid}"} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]} slicedRectLB={[0, 0, 0]} slicedRectRT={[2, 1, 0]} />
</Canvas>`,
          )
          const result: Awaited<ReturnType<typeof CanvasRenderer.render>> =
            await CanvasRenderer.render(
              {
                document,
                viewport,
                resources: [
                  {
                    guid,
                    kind: CanvasResourceKind.Image,
                    sourceRelativePath: 'edge.png',
                    revision: 'edge',
                    bytes,
                    textureMaxSize: Option.none(),
                    imageSlices: { slice: Option.none(), legacySlice: Option.none() },
                  },
                ],
                palette: new Map(),
                fonts: [],
                timeSeconds: 0,
              },
              backend,
            )
          const image: Image = Option.getOrThrow(
            Option.fromNullishOr(backend.MakeImageFromEncoded(result.png)),
          )
          try {
            const expected: number[] =
              background === 0
                ? [0, 0, 2, 3, 5, 5].flatMap((alpha: number): number[] => [0, 0, 0, alpha])
                : [255, 255, 253, 252, 250, 250].flatMap((gray: number): number[] => [
                    gray,
                    gray,
                    gray,
                    255,
                  ])
            assert.deepEqual(
              image.readPixels(0, 0, { ...info, ...viewport }),
              Uint8Array.from(expected),
            )
          } finally {
            image.delete()
          }
        }
      } finally {
        texture.delete()
      }
    })

    test('原图缩小时从原级纹理双线性采样，再应用 GammaAlpha', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const info: ImageInfo = {
        width: 8,
        height: 8,
        colorType: backend.ColorType.RGBA_8888,
        alphaType: backend.AlphaType.Unpremul,
        colorSpace: backend.ColorSpace.SRGB,
      }
      const rgba: Uint8Array = Uint8Array.from(
        { length: 8 * 8 * 4 },
        (_: unknown, index: number): number => {
          const column: number = Math.floor(index / 4) % 8
          const red: boolean = column % 2 === 0
          const channel: number = index % 4
          if (channel === 3) return red ? 255 : 51
          return channel === (red ? 0 : 2) ? 255 : 0
        },
      )
      const texture: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImage(info, rgba, 32)),
      )
      const guid: string = 'a'.repeat(32)
      try {
        const result: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document: CanvasTsx.read(
                `<Canvas name="测试">
<UIRawImage name={"缩小原图"} size={[3, 3, 0]} fileGuid={"${guid}"} />
</Canvas>`,
              ),
              viewport: { width: 3, height: 3 },
              resources: [
                {
                  guid,
                  kind: CanvasResourceKind.Image,
                  bytes: Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes())),
                  revision: 'alternating-alpha',
                  sourceRelativePath: 'alternating-alpha.png',
                  textureMaxSize: Option.none(),
                  imageSlices: { slice: Option.none(), legacySlice: Option.none() },
                },
              ],
              palette: new Map(),
              fonts: [],
              timeSeconds: 0,
            },
            backend,
          )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(result.png)),
        )
        try {
          assert.deepEqual(
            image.readPixels(0, 0, {
              ...info,
              width: 3,
              height: 3,
              alphaType: backend.AlphaType.Premul,
            }),
            Uint8Array.from(
              [1, 2, 3].flatMap((): number[] =>
                [1 / 6, 1 / 2, 5 / 6].flatMap((redWeight: number): number[] => {
                  const blueWeight: number = 1 - redWeight
                  const alpha: number = 255 * (redWeight + blueWeight / 5) ** 2.2
                  return [
                    Math.round(redWeight * alpha),
                    0,
                    Math.round(blueWeight * alpha),
                    Math.round(alpha),
                  ]
                }),
              ),
            ),
          )
        } finally {
          image.delete()
        }
      } finally {
        texture.delete()
      }
    })

    test('像素对齐的位图逐层合成保留预乘 RGBA', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const bitmap: ImageInfo = {
        width: 2,
        height: 1,
        colorType: backend.ColorType.RGBA_8888,
        alphaType: backend.AlphaType.Premul,
        colorSpace: backend.ColorSpace.SRGB,
      }
      const first: string = 'a'.repeat(32)
      const second: string = 'b'.repeat(32)
      const resources: CanvasRenderInput['resources'] = (
        [
          [first, Uint8Array.of(0, 0, 0, 1, 166, 64, 26, 160)],
          [second, Uint8Array.of(0, 0, 0, 1, 112, 66, 24, 128)],
        ] satisfies readonly [string, Uint8Array][]
      ).map(([guid, rgba]: [string, Uint8Array]): CanvasRenderInput['resources'][number] => {
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(
            backend.MakeImage({ ...bitmap, alphaType: backend.AlphaType.Unpremul }, rgba, 8),
          ),
        )
        try {
          return {
            guid,
            bytes: Option.getOrThrow(Option.fromNullishOr(image.encodeToBytes())),
            kind: CanvasResourceKind.Image,
            revision: guid,
            sourceRelativePath: guid + '.png',
            textureMaxSize: Option.none(),
            imageSlices: { slice: Option.none(), legacySlice: Option.none() },
          }
        } finally {
          image.delete()
        }
      })
      const anchor: string = 'anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[2, 1, 0]}'
      const slice: string = `slicedPicGuid={"${second}"} slicedRectLB={[0, 0, 0]} slicedRectRT={[2, 1, 0]} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]}`
      const result: Awaited<ReturnType<typeof CanvasRenderer.render>> = await CanvasRenderer.render(
        {
          document: CanvasTsx.read(
            `<Canvas name="测试">
<UIRawImage name={"普通图"} ${anchor} fileGuid={"${first}"} />
<UIRawImage name={"叠层底图"} ${anchor} pos={[0, -1, 0]} fileGuid={"${first}"} />
<UIRect name={"叠层九宫格"} ${anchor} pos={[0, -1, 0]} ${slice} />
<UIRawImage name={"遮罩下底图"} ${anchor} pos={[0, -2, 0]} fileGuid={"${first}"} />
<UIRect name={"遮罩下九宫格"} ${anchor} pos={[0, -2, 0]} ${slice} />
<UIRawImage name={"教程遮罩"} ${anchor} pos={[0, -2, 0]} color={rgba(0,0,0,128)} />
</Canvas>`,
          ),
          viewport: { width: 2, height: 3 },
          resources,
          palette: new Map(),
          fonts: [],
          timeSeconds: 0,
        },
        backend,
      )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(result.png)),
      )
      try {
        assert.deepEqual(
          image.readPixels(0, 0, { ...bitmap, height: 3 }),
          Uint8Array.from(
            [
              [0, 0, 0, 0, 60, 23, 9, 91],
              [0, 0, 0, 1, 86, 44, 16, 173],
              [0, 0, 0, 56, 67, 34, 12, 191],
            ].flat(),
          ),
        )
      } finally {
        image.delete()
      }
    })

    test('二值遮罩只限制覆盖，不改变子节点逐项与底色混合的结果', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      for (const mask of ['', 'mask']) {
        const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document: CanvasTsx.read(`<Canvas name="模板混合">
<UIRect name="白底" size={[8, 8, 0]} color={rgba(255,255,255,255)} ${mask}>
  <UIRawImage name="第一层" size={[8, 8, 0]} color={rgba(255,0,0,21)} />
  <UIRawImage name="第二层" size={[8, 8, 0]} color={rgba(255,0,0,21)} />
</UIRect>
</Canvas>`),
              viewport: { width: 8, height: 8 },
              resources: [],
              palette: new Map(),
              fonts: [],
              timeSeconds: 0,
            },
            backend,
          )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          assert.deepEqual(
            image.readPixels(4, 4, {
              width: 1,
              height: 1,
              colorType: backend.ColorType.RGBA_8888,
              alphaType: backend.AlphaType.Premul,
              colorSpace: backend.ColorSpace.SRGB,
            }),
            Uint8Array.of(255, 253, 253, 255),
            mask === 'mask' ? '模板内的两个子节点依次与底色混合' : '无模板时的直接混合',
          )
        } finally {
          image.delete()
        }
      }
    })

    test('九宫格模板用着色后的浮点透明度判定覆盖', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const guid: string = '1'.repeat(32)
      const texture: Image = Option.getOrThrow(
        Option.fromNullishOr(
          backend.MakeImage(
            {
              width: 3,
              height: 1,
              alphaType: backend.AlphaType.Unpremul,
              colorType: backend.ColorType.RGBA_8888,
              colorSpace: backend.ColorSpace.SRGB,
            },
            Uint8Array.of(255, 255, 255, 1, 255, 255, 255, 2, 255, 255, 255, 3),
            12,
          ),
        ),
      )
      let bytes: Uint8Array
      try {
        bytes = Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes()))
      } finally {
        texture.delete()
      }
      const slice: string = `anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" size={[3,1,0]} color={rgba(255,255,255,40)} slicedPicGuid="${guid}" slicedRectLB={[0,0,0]} slicedRectRT={[3,1,0]} slicedBorderLB={[0,0,0]} slicedBorderRT={[0,0,0]}`
      const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document: CanvasTsx.read(`<Canvas name="贴图模板">
<UIRect name="模板" ${slice} mask>
  <UIRawImage name="子图" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" size={[3,1,0]} color={rgba(255,0,0,255)} />
</UIRect>
<UIRect name="模板本体" ${slice} pos={[0,-1,0]} />
</Canvas>`),
            viewport: { width: 3, height: 2 },
            resources: [
              {
                guid,
                kind: CanvasResourceKind.Image,
                sourceRelativePath: 'stencil-threshold.png',
                revision: '1',
                bytes,
                textureMaxSize: Option.none(),
                imageSlices: { slice: Option.none(), legacySlice: Option.none() },
              },
            ],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
      )
      try {
        assert.deepEqual(
          image.readPixels(0, 0, {
            width: 3,
            height: 2,
            alphaType: backend.AlphaType.Premul,
            colorType: backend.ColorType.RGBA_8888,
            colorSpace: backend.ColorSpace.SRGB,
          }),
          Uint8Array.of(
            0,
            0,
            0,
            0,
            255,
            0,
            0,
            255,
            255,
            0,
            0,
            255,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
          ),
        )
      } finally {
        image.delete()
      }
    })

    test('旋转方框在最终像素网格写入模板', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const frames: Uint8Array[] = []
      const centered: string = 'anchor={"MIDDLE_CENTER"} parentAnchor={"MIDDLE_CENTER"}'
      for (const masked of [false, true]) {
        const children: string = masked
          ? `<UIRawImage name="覆盖" ${centered} size={[40, 40, 0]} color={rgba(0,255,0,255)} />`
          : ''
        const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document: CanvasTsx.read(`<Canvas name="旋转模板">
<UIRect name="框" ${centered} size={[20, 14, 0]} rot={25} radius={5} borderWidth={3} color={rgba(255,0,0,255)} ${masked ? 'mask' : ''}>
  ${children}
</UIRect>
</Canvas>`),
              viewport: { width: 32, height: 32 },
              resources: [],
              palette: new Map(),
              fonts: [],
              timeSeconds: 0,
            },
            backend,
          )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          frames.push(
            Uint8Array.from(
              Option.getOrThrow(
                Option.fromNullishOr(
                  image.readPixels(0, 0, {
                    width: 32,
                    height: 32,
                    colorType: backend.ColorType.RGBA_8888,
                    alphaType: backend.AlphaType.Premul,
                    colorSpace: backend.ColorSpace.SRGB,
                  }),
                ),
              ),
            ),
          )
        } finally {
          image.delete()
        }
      }
      const reference: Uint8Array = EffectArray.getUnsafe(frames, 0)
      const masked: DataView = new DataView(EffectArray.getUnsafe(frames, 1).buffer)
      let visible: number = 0
      reference.forEach((alpha: number, index: number): void => {
        if (index % 4 === 3 && alpha > 0) {
          visible += 1
          assert.equal(
            masked.getUint8(index - 2),
            255,
            `模板漏掉设备像素 ${String(index >> 2)}：源覆盖 ${String(alpha)}，裁剪后通道 [${String(
              masked.getUint8(index - 3),
            )}, ${String(masked.getUint8(index - 2))}, ${String(masked.getUint8(index - 1))}, ${String(
              masked.getUint8(index),
            )}]`,
          )
        }
      })
      assert.ok(visible > 0)
      assert.equal(masked.getUint8((16 * 32 + 16) * 4 + 3), 0, '空心区域仍完全透明')
    })

    test('ScrollRect 禁用滚动轴不改变静态像素，内容仍受视口裁剪', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const content: string =
        '<UIRawImage name={"内容"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[40, -8, 0]} size={[16, 8, 0]} color={rgba(0,255,0,255)} />'
      const document: CanvasRenderInput['document'] = CanvasTsx.read(
        `<Canvas name="测试">
<ScrollRect name={"启用"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[48, 32, 0]} color={rgba(0,0,0,0)}>
${content}
</ScrollRect>
<ScrollRect name={"禁用两轴"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[56, 0, 0]} size={[48, 32, 0]} color={rgba(0,0,0,0)} scrollHorizontal={false} scrollVertical={false}>
${content}
</ScrollRect>
</Canvas>`,
      )
      const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document,
            viewport: { width: 112, height: 32 },
            resources: [],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
      )
      try {
        const info: ImageInfo = {
          width: 56,
          height: 32,
          colorType: backend.ColorType.RGBA_8888,
          alphaType: backend.AlphaType.Unpremul,
          colorSpace: backend.ColorSpace.SRGB,
        }
        const enabled: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(image.readPixels(0, 0, info)),
        )
        const disabled: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(image.readPixels(56, 0, info)),
        )
        const expected: Uint8Array = new Uint8Array(info.width * info.height * 4)
        for (let row: number = 8; row < 16; row += 1)
          for (let column: number = 40; column < 48; column += 1)
            expected.set([0, 255, 0, 255], (row * info.width + column) * 4)
        assert.deepEqual(enabled, expected)
        assert.deepEqual(disabled, expected)
      } finally {
        image.delete()
      }
    })

    test.each([
      {
        name: '长边缩至 maxSize 后按导入坐标裁切',
        width: 22,
        height: 1,
        maxSize: 15,
        column: 13,
        source: Uint8Array.from(
          Array.from({ length: 22 }, (_: unknown, index: number): number[] =>
            index === 21 ? [0, 255, 0, 255] : [255, 0, 0, 255],
          ).flat(),
        ),
        expected: Uint8Array.of(255, 0, 0, 255),
      },
      {
        name: '从左下整数纹素坐标按直通 RGBA 缩图',
        width: 3,
        height: 2,
        maxSize: 2,
        column: 1,
        source: Uint8Array.of(
          0,
          255,
          0,
          255,
          0,
          255,
          0,
          255,
          0,
          255,
          0,
          255,
          0,
          0,
          0,
          255,
          255,
          0,
          0,
          255,
          0,
          0,
          255,
          1,
        ),
        expected: Uint8Array.of(128, 0, 128, 128),
      },
    ])(
      '九宫格导入：$name',
      async ({
        width,
        height,
        maxSize,
        column,
        source,
        expected,
      }: {
        readonly width: number
        readonly height: number
        readonly maxSize: number
        readonly column: number
        readonly source: Uint8Array
        readonly expected: Uint8Array
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const guid: string = 'a'.repeat(32)
        const info: ImageInfo = {
          width,
          height,
          colorType: backend.ColorType.RGBA_8888,
          alphaType: backend.AlphaType.Unpremul,
          colorSpace: backend.ColorSpace.SRGB,
        }
        const texture: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImage(info, source, width * 4)),
        )
        try {
          const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
            await CanvasRenderer.render(
              {
                document: CanvasTsx.read(
                  `<Canvas name="测试">
<UIRect name={"导入纹素"} size={[1, 1, 0]} slicedPicGuid={"${guid}"} slicedRectLB={[${String(column)}, 0, 0]} slicedRectRT={[${String(column + 1)}, 1, 0]} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]} />
</Canvas>`,
                ),
                viewport: { width: 1, height: 1 },
                resources: [
                  {
                    guid,
                    kind: CanvasResourceKind.Image,
                    sourceRelativePath: 'strip.png',
                    revision: 'strip',
                    bytes: Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes())),
                    textureMaxSize: Option.some(maxSize),
                    imageSlices: {
                      slice: Option.none(),
                      legacySlice: Option.some([
                        0,
                        0,
                        0,
                        0,
                        column,
                        Math.min(width, maxSize) - column - 1,
                        0,
                        Math.max(1, Math.floor(height * Math.min(1, maxSize / width))) - 1,
                      ]),
                    },
                  },
                ],
                palette: new Map(),
                fonts: [],
                timeSeconds: 0,
              },
              backend,
            )
          const image: Image = Option.getOrThrow(
            Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
          )
          try {
            assert.deepEqual(image.readPixels(0, 0, { ...info, width: 1, height: 1 }), expected)
          } finally {
            image.delete()
          }
        } finally {
          texture.delete()
        }
      },
    )

    test.each([
      { name: '九宫格', softMask: false, expectedAlpha: 2 },
      { name: '软遮罩', softMask: true, expectedAlpha: 33 },
    ])(
      '$name 在写入八位图层前完成乘色和遮罩',
      async ({
        softMask,
        expectedAlpha,
      }: {
        readonly softMask: boolean
        readonly expectedAlpha: number
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const guid: string = 'a'.repeat(32)
        const maskGuid: string = 'b'.repeat(32)
        const format: Pick<ImageInfo, 'alphaType' | 'colorType' | 'colorSpace'> = {
          alphaType: backend.AlphaType.Unpremul,
          colorType: backend.ColorType.RGBA_8888,
          colorSpace: backend.ColorSpace.SRGB,
        }
        const texture: Image = Option.getOrThrow(
          Option.fromNullishOr(
            backend.MakeImage(
              { ...format, width: softMask ? 1 : 2, height: 1 },
              softMask
                ? Uint8Array.of(255, 255, 255, 128)
                : Uint8Array.of(255, 128, 0, 4, 255, 128, 0, 5),
              softMask ? 4 : 8,
            ),
          ),
        )
        const mask: Image = Option.getOrThrow(
          Option.fromNullishOr(
            backend.MakeImage(
              { ...format, width: 1, height: 1 },
              Uint8Array.of(255, 255, 255, 129),
              4,
            ),
          ),
        )
        try {
          const node: string = softMask
            ? `<UIRawImage name="软遮罩" size={[1,1,0]} color={rgba(255,255,255,128)} fileGuid="${guid}" softMaskGuid="${maskGuid}" />`
            : `<UIRect name="切片" size={[1,1,0]} color={rgba(255,255,255,128)} slicedPicGuid="${guid}" slicedRectLB={[0,0,0]} slicedRectRT={[2,1,0]} slicedBorderLB={[0,0,0]} slicedBorderRT={[0,0,0]} />`
          const result: Awaited<ReturnType<typeof CanvasRenderer.render>> =
            await CanvasRenderer.render(
              {
                document: CanvasTsx.read(`<Canvas name="线性乘色">${node}</Canvas>`),
                viewport: { width: 1, height: 1 },
                resources: [
                  {
                    guid,
                    kind: CanvasResourceKind.Image,
                    sourceRelativePath: 'tint.png',
                    revision: 'tint',
                    bytes: Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes())),
                    textureMaxSize: Option.none(),
                    imageSlices: { slice: Option.none(), legacySlice: Option.none() },
                  },
                  {
                    guid: maskGuid,
                    kind: CanvasResourceKind.Image,
                    sourceRelativePath: 'mask.png',
                    revision: 'mask',
                    bytes: Option.getOrThrow(Option.fromNullishOr(mask.encodeToBytes())),
                    textureMaxSize: Option.none(),
                    imageSlices: { slice: Option.none(), legacySlice: Option.none() },
                  },
                ],
                palette: new Map(),
                fonts: [],
                timeSeconds: 0,
              },
              backend,
            )
          const image: Image = Option.getOrThrow(
            Option.fromNullishOr(backend.MakeImageFromEncoded(result.png)),
          )
          try {
            assert.deepEqual(
              image.readPixels(0, 0, { ...format, width: 1, height: 1 }),
              Uint8Array.of(255, softMask ? 255 : 128, softMask ? 255 : 0, expectedAlpha),
            )
          } finally {
            image.delete()
          }
        } finally {
          mask.delete()
          texture.delete()
        }
      },
    )

    test('ScrollRect 视口限制后代像素，保留子节点原始几何', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const viewport: CanvasRenderInput['viewport'] = { width: 6, height: 1 }
      const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document: CanvasTsx.read(
              `<Canvas name="测试">
<ScrollRect name={"视口"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[4, 1, 0]} color={rgba(0,0,0,0)}>
<UIRawImage name={"内容"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[6, 1, 0]} color={rgba(255,0,0,255)} />
</ScrollRect>
</Canvas>`,
            ),
            viewport,
            resources: [],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      assert.deepEqual(rendered.nodes[1]?.corners[1], { x: 6, y: 0 })
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
      )
      try {
        assert.deepEqual(
          image.readPixels(0, 0, {
            ...viewport,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          }),
          Uint8Array.of(
            255,
            0,
            0,
            255,
            255,
            0,
            0,
            255,
            255,
            0,
            0,
            255,
            255,
            0,
            0,
            255,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
          ),
        )
      } finally {
        image.delete()
      }
    })

    test.each(['UILabel', 'TextPro'])(
      '%s 自动适配不受保存字号限制，关闭后使用保存字号',
      async (tag: string): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const fonts: CanvasRenderInput['fonts'] = [
          {
            name: 'ToolkitAlibabaPuHuiTiMedium',
            revision: 'fixed',
            bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
          },
        ]
        const viewport: CanvasRenderInput['viewport'] = { width: 90, height: 64 }
        const render: (size: number, fit: string) => ReturnType<typeof CanvasRenderer.render> = (
          size: number,
          fit: string,
        ): ReturnType<typeof CanvasRenderer.render> =>
          CanvasRenderer.render(
            {
              document: CanvasTsx.read(
                `<Canvas name="测试">
<${tag} name={"字号"} size={[90, 64, 0]} text={"国"} fontSize={${String(size)}} ${fit} />
</Canvas>`,
              ),
              viewport,
              resources: [],
              palette: new Map(),
              fonts,
              timeSeconds: 0,
            },
            backend,
          )
        const inherited: Awaited<ReturnType<typeof render>> = await render(12, '')
        const explicit: Awaited<ReturnType<typeof render>> = await render(80, 'boolBestFit={true}')
        const fixed: Awaited<ReturnType<typeof render>> = await render(12, 'boolBestFit={false}')
        assert.deepEqual(inherited.png, explicit.png)
        assert.notDeepEqual(inherited.png, fixed.png)
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(inherited.png)),
        )
        try {
          const pixels: Uint8Array | Float32Array = Option.getOrThrow(
            Option.fromNullishOr(
              image.readPixels(0, 0, {
                ...viewport,
                colorType: backend.ColorType.RGBA_8888,
                alphaType: backend.AlphaType.Unpremul,
                colorSpace: backend.ColorSpace.SRGB,
              }),
            ),
          )
          assert.ok(pixels.some((value: number): boolean => value !== 0))
        } finally {
          image.delete()
        }
      },
    )

    test.each([
      {
        name: '默认左对齐黑字',
        inputFields: '',
        labelFields: 'fontSize={32} alignment="MIDDLE_LEFT" color={rgba(0,0,0,255)}',
      },
      {
        name: '显式颜色与对齐，字号向零取整',
        inputFields: 'fontSize={26.75} alignment="MIDDLE_RIGHT" labelColor={rgba(0,128,255,255)}',
        labelFields: 'fontSize={26} alignment="MIDDLE_RIGHT" color={rgba(0,128,255,255)}',
      },
    ])(
      '输入文字遵循 ScriptInputField 的内区：$name',
      async ({
        inputFields,
        labelFields,
      }: {
        readonly inputFields: string
        readonly labelFields: string
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const font: CanvasRenderInput['fonts'][number] = {
          name: 'ToolkitAlibabaPuHuiTiMedium',
          revision: 'fixed',
          bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
        }
        const render: (node: string) => Promise<Uint8Array> = async (
          node: string,
        ): Promise<Uint8Array> => {
          const result: Awaited<ReturnType<typeof CanvasRenderer.render>> =
            await CanvasRenderer.render(
              {
                document: CanvasTsx.read(`<Canvas name="输入文字">${node}</Canvas>`),
                viewport: { width: 96, height: 64 },
                resources: [],
                fonts: [font],
                palette: new Map(),
                timeSeconds: 0,
              },
              backend,
            )
          assert.deepEqual(result.diagnostics, [])
          return result.png
        }
        const anchor: string = 'anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT"'
        const input: Uint8Array = await render(
          `<UIInput name="输入" ${anchor} size={[96,64,0]} color={rgba(0,0,0,0)} text="GM" ${inputFields} />`,
        )
        const expected: Uint8Array = await render(
          `<UILabel name="文字" ${anchor} pos={[5,0,0]} size={[86,64,0]} text="GM" boolBestFit={false} ${labelFields} />`,
        )
        assert.deepEqual(input, expected)
      },
    )

    test('Label 无完整可见行时隐藏并告警，TextPro 保留溢出', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const input: CanvasRenderInput = {
        document: CanvasTsx.read(
          `<Canvas name="测试">
<UILabel name={"行高不足"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[32, 12, 0]} fontSize={24} boolBestFit={false} text={"■"} />
<UILabel name={"完整行"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[32, 0, 0]} size={[32, 48, 0]} fontSize={24} boolBestFit={false} text={"■"} />
<TextPro name={"允许溢出"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} alignment={"UPPER_LEFT"} pos={[64, 0, 0]} size={[32, 12, 0]} fontSize={24} boolBestFit={false} text={"■"} />
<TextPro name={"字号为零"} size={[32, 12, 0]} fontSize={0} boolBestFit={false} text={"■"} />
<UILabel name={"空白"} size={[32, 2, 0]} fontSize={24} boolBestFit={false} text={" "} />
</Canvas>`,
        ),
        viewport: { width: 96, height: 48 },
        resources: [],
        palette: new Map(),
        fonts: [
          {
            name: 'ToolkitAlibabaPuHuiTiMedium',
            revision: 'fixed',
            bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
          },
        ],
        timeSeconds: 0,
      }
      const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(input, backend)
      assert.deepEqual(CanvasRenderer.inspectText(input, backend), rendered.diagnostics)
      assert.deepEqual(
        rendered.diagnostics.map(
          (diagnostic: (typeof rendered.diagnostics)[number]): [string, readonly number[]] => [
            diagnostic.code,
            diagnostic.nodeIndices,
          ],
        ),
        [
          ['LINT-CANVAS-TEXT-INVISIBLE', [0]],
          ['LINT-CANVAS-TEXT-INVISIBLE', [3]],
        ],
      )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
      )
      try {
        const info: ImageInfo = {
          width: 32,
          height: 48,
          colorType: backend.ColorType.RGBA_8888,
          alphaType: backend.AlphaType.Unpremul,
          colorSpace: backend.ColorSpace.SRGB,
        }
        const short: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(image.readPixels(0, 0, info)),
        )
        const full: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(image.readPixels(32, 0, info)),
        )
        const overflow: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(image.readPixels(64, 12, { ...info, height: 36 })),
        )
        assert.ok(short.every((channel: number): boolean => channel === 0))
        assert.ok(full.some((channel: number): boolean => channel > 0))
        assert.ok(overflow.some((channel: number): boolean => channel > 0))
      } finally {
        image.delete()
      }
    })

    test('方框边缘覆盖跟随布局中的小数坐标', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const render: (offset: number) => ReturnType<typeof CanvasRenderer.render> = (
        offset: number,
      ): ReturnType<typeof CanvasRenderer.render> =>
        CanvasRenderer.render(
          {
            document: CanvasTsx.read(
              `<Canvas name="测试">
<UIRect name={"背景"} pos={[${String(2 + offset)}, -2, 0]} parentAnchor={"UPPER_LEFT"} anchor={"UPPER_LEFT"} size={[12, 8, 0]} color={rgba(255,0,0,255)} />
</Canvas>`,
            ),
            viewport: { width: 16, height: 12 },
            resources: [],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      const cases: readonly (readonly [number, number])[] = [
        [0, 191],
        [0.375, 143],
      ]
      for (const [offset, alpha] of cases) {
        const drawn: Awaited<ReturnType<typeof render>> = await render(offset)
        assert.deepEqual(drawn.nodes[0]?.corners[0], { x: 2 + offset, y: 2 })
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(drawn.png)),
        )
        try {
          assert.deepEqual(
            image.readPixels(2, 5, {
              width: 1,
              height: 1,
              colorType: backend.ColorType.RGBA_8888,
              alphaType: backend.AlphaType.Unpremul,
              colorSpace: backend.ColorSpace.SRGB,
            }),
            Uint8Array.of(255, 0, 0, alpha),
          )
        } finally {
          image.delete()
        }
      }
    })

    test('圆角内描边保留内沿覆盖率，叠到遮罩内头像时保留颜色', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const ring: string =
        '<UIRect name={"血条"} size={[64, 64, 0]} radius={50} borderWidth={8} color={rgba(0,151,205,255)} />'
      const cases: readonly (readonly [string, number, number, Uint8Array])[] = [
        [ring, 25, 8, Uint8Array.of(0, 151, 205, 208)],
        [
          `<UIRect name={"模板"} size={[60, 60, 0]} radius={30} mask={false} color={rgba(0,0,0,255)}>
<UIRawImage name={"头像"} size={[60, 60, 0]} color={rgba(255,255,255,255)} />
${ring}
</UIRect>`,
          25,
          8,
          Uint8Array.of(47, 170, 214, 255),
        ],
        [
          `<UIRect name={"模板"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[2,-2,0]} size={[60, 60, 0]} radius={30} mask={true} color={rgba(0,0,0,255)}>
<UIRawImage name={"头像"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[60, 60, 0]} color={rgba(255,255,255,255)} />
${ring}
</UIRect>`,
          31,
          5,
          Uint8Array.of(16, 157, 208, 255),
        ],
      ]
      for (const [layout, x, y, expected] of cases) {
        const result: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document: CanvasTsx.read(
                `<Canvas name="测试">
${layout}
</Canvas>`,
              ),
              viewport: { width: 64, height: 64 },
              resources: [],
              palette: new Map(),
              fonts: [],
              timeSeconds: 0,
            },
            backend,
          )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(result.png)),
        )
        try {
          assert.deepEqual(
            image.readPixels(x, y, {
              width: 1,
              height: 1,
              colorType: backend.ColorType.RGBA_8888,
              alphaType: backend.AlphaType.Unpremul,
              colorSpace: backend.ColorSpace.SRGB,
            }),
            expected,
          )
        } finally {
          image.delete()
        }
      }
    })

    test('圆角遮罩裁掉子节点四角，透明遮罩保留几何并隐藏子树', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      for (const alpha of [255, 0]) {
        const document: CanvasDocument = CanvasTsx.read(
          `<Canvas name="测试">
<UIRect name={"遮罩"} size={[12, 12, 0]} radius={6} mask={true} color={rgba(0,0,255,${String(alpha)})}>
<UIRect name={"子节点"} size={[12, 12, 0]} color={rgba(255,0,0,255)} />
</UIRect>
</Canvas>`,
        )
        const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document,
              viewport: { width: 12, height: 12 },
              resources: [],
              palette: new Map(),
              fonts: [],
              timeSeconds: 0,
            },
            backend,
          )
        assert.deepEqual(
          rendered.nodes.map(({ name }: (typeof rendered.nodes)[number]): string => name),
          ['遮罩', '子节点'],
        )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
        )
        try {
          const info: ImageInfo = {
            width: 1,
            height: 1,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          }
          assert.deepEqual(image.readPixels(0, 0, info), Uint8Array.of(0, 0, 0, 0))
          assert.deepEqual(image.readPixels(6, 6, info), Uint8Array.of(alpha, 0, 0, alpha))
        } finally {
          image.delete()
        }
      }
    })

    test.each([
      { method: 'HORIZONTAL', visible: [10, 10], clipped: [30, 10] },
      { method: 'VERTICAL', visible: [10, 15], clipped: [10, 5] },
      { method: 'RADIAL_90', visible: [30, 2], clipped: [30, 15] },
      { method: 'RADIAL_180', visible: [10, 10], clipped: [30, 10] },
      { method: 'RADIAL_360', visible: [10, 10], clipped: [30, 10] },
    ] satisfies readonly {
      readonly method: string
      readonly visible: readonly [number, number]
      readonly clipped: readonly [number, number]
    }[])(
      '游戏 $method 填充只改变当前图形',
      async ({
        method,
        visible,
        clipped,
      }: {
        readonly method: string
        readonly visible: readonly [number, number]
        readonly clipped: readonly [number, number]
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document: CanvasTsx.read(
                `<Canvas name="测试">
<UIRect name={"填充"} size={[40, 20, 0]} color={rgba(0,0,255,255)} fillMethod={"${method}"} fillAmount={0.5}>
<UIRawImage name={"子节点"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[${String(clipped[0])}, ${String(-clipped[1])}, 0]} size={[1, 1, 0]} color={rgba(255,0,0,255)} />
</UIRect>
</Canvas>`,
              ),
              viewport: { width: 40, height: 20 },
              resources: [],
              palette: new Map(),
              fonts: [],
              timeSeconds: 0,
            },
            backend,
          )
        assert.equal(rendered.nodes.length, 2)
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
        )
        try {
          const info: ImageInfo = {
            width: 1,
            height: 1,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          }
          assert.deepEqual(image.readPixels(...visible, info), Uint8Array.of(0, 0, 255, 255))
          assert.deepEqual(image.readPixels(...clipped, info), Uint8Array.of(255, 0, 0, 255))
          assert.deepEqual(
            image.readPixels(clipped[0] + 1, clipped[1], info),
            Uint8Array.of(0, 0, 0, 0),
          )
        } finally {
          image.delete()
        }
      },
    )

    test.each(['UIRect', 'ScrollRect'])(
      '%s 在填充模式中拉伸裁切后的 Sprite，忽略九宫格边距',
      async (tag: string): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const guid: string = 'a'.repeat(32)
        const info: ImageInfo = {
          width: 6,
          height: 1,
          colorType: backend.ColorType.RGBA_8888,
          alphaType: backend.AlphaType.Unpremul,
          colorSpace: backend.ColorSpace.SRGB,
        }
        const red: readonly number[] = [255, 0, 0, 255]
        const blue: readonly number[] = [0, 0, 255, 255]
        const green: readonly number[] = [0, 255, 0, 255]
        const texture: Image = Option.getOrThrow(
          Option.fromNullishOr(
            backend.MakeImage(
              info,
              Uint8Array.from([...green, ...red, ...red, ...blue, ...blue, ...green]),
              24,
            ),
          ),
        )
        try {
          const viewport: CanvasRenderInput['viewport'] = { width: 8, height: 1 }
          const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
            await CanvasRenderer.render(
              {
                document: CanvasTsx.read(
                  `<Canvas name="测试">
<${tag} name={"填充贴图"} size={[8, 1, 0]} fillMethod={"HORIZONTAL"} fillAmount={0.5} slicedPicGuid={"${guid}"} slicedRectLB={[1, 0, 0]} slicedRectRT={[5, 1, 0]} slicedBorderLB={[3, 0, 0]} slicedBorderRT={[1, 0, 0]} />
</Canvas>`,
                ),
                viewport,
                resources: [
                  {
                    guid,
                    kind: CanvasResourceKind.Image,
                    sourceRelativePath: 'stripes.png',
                    revision: 'stripes',
                    bytes: Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes())),
                    textureMaxSize: Option.none(),
                    imageSlices: { slice: Option.none(), legacySlice: Option.none() },
                  },
                ],
                palette: new Map(),
                fonts: [],
                timeSeconds: 0,
              },
              backend,
            )
          const result: Image = Option.getOrThrow(
            Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
          )
          try {
            assert.deepEqual(result.readPixels(2, 0, { ...info, width: 1 }), Uint8Array.from(red))
            assert.deepEqual(result.readPixels(4, 0, { ...info, width: 4 }), new Uint8Array(16))
          } finally {
            result.delete()
          }
        } finally {
          texture.delete()
        }
      },
    )

    test('UILabel 自动字号以父级网格分配后的尺寸计算', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const viewport: CanvasRenderInput['viewport'] = { width: 96, height: 48 }
      const inputs: Omit<CanvasRenderInput, 'document'> = {
        viewport,
        resources: [],
        palette: new Map(),
        fonts: [
          {
            name: 'Fixed',
            revision: 'font',
            bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
          },
        ],
        timeSeconds: 0,
      }
      const label: string =
        '<UILabel name={"文字"} size={[12, 12, 0]} text={"Grid"} boolBestFit={true} />'
      const render: (body: string) => ReturnType<typeof CanvasRenderer.render> = (
        body: string,
      ): ReturnType<typeof CanvasRenderer.render> =>
        CanvasRenderer.render(
          { ...inputs, document: CanvasTsx.read(`<Canvas name="测试">${body}</Canvas>`) },
          backend,
        )
      const [grid, direct]: [
        Awaited<ReturnType<typeof CanvasRenderer.render>>,
        Awaited<ReturnType<typeof CanvasRenderer.render>>,
      ] = await Promise.all([
        render(
          `<UIRect name={"网格"} size={[96, 48, 0]} color={rgba(0,0,0,0)} layoutPadding={[0, 0, 0]} cellSize={[96, 48, 0]} layoutSpacing={[0, 0, 0]}>${label}</UIRect>`,
        ),
        render('<UILabel name={"文字"} size={[96, 48, 0]} text={"Grid"} boolBestFit={true} />'),
      ])
      assert.deepEqual(grid.png, direct.png)
      assert.deepEqual(grid.diagnostics, [])
    })

    test.each([
      { horizontal: 16, vertical: 3 },
      { horizontal: 0, vertical: 8 },
    ])(
      'Label 描边沿各轴独立偏移：$horizontal, $vertical',
      async ({
        horizontal,
        vertical,
      }: {
        readonly horizontal: number
        readonly vertical: number
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const document: CanvasDocument = CanvasTsx.read(
          `<Canvas name="测试">
<UILabel name={"描边"} size={[72, 72, 0]} text={"H"} fontSize={24} boolBestFit={false} alignment={"MIDDLE_CENTER"} color={rgba(0,255,0,255)} outlineColor={rgba(255,0,0,255)} outlineDistance={[${String(horizontal)}, ${String(vertical)}, 0]} />
</Canvas>`,
        )
        const rendered: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document,
              viewport: { width: 72, height: 72 },
              resources: [],
              palette: new Map(),
              fonts: [
                {
                  name: 'Fixed',
                  revision: 'font',
                  bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
                },
              ],
              timeSeconds: 0,
            },
            backend,
          )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(rendered.png)),
        )
        try {
          const pixels: Uint8Array | Float32Array = Option.getOrThrow(
            Option.fromNullishOr(
              image.readPixels(0, 0, {
                width: 72,
                height: 72,
                colorType: backend.ColorType.RGBA_8888,
                alphaType: backend.AlphaType.Unpremul,
                colorSpace: backend.ColorSpace.SRGB,
              }),
            ),
          )
          let outlineRight: number = -1
          let outlineBottom: number = -1
          let fillRight: number = -1
          let fillBottom: number = -1
          for (let index: number = 0; index < pixels.length; index += 4) {
            if (pixels[index + 3] !== 255) continue
            const x: number = (index / 4) % 72
            const y: number = Math.floor(index / 288)
            if (pixels[index] === 255) {
              outlineRight = Math.max(outlineRight, x)
              outlineBottom = Math.max(outlineBottom, y)
            }
            if (pixels[index + 1] === 255) {
              fillRight = Math.max(fillRight, x)
              fillBottom = Math.max(fillBottom, y)
            }
          }
          assert.ok(fillRight >= 0 && outlineRight >= 0)
          assert.equal(outlineRight - fillRight, horizontal)
          assert.equal(outlineBottom - fillBottom, vertical)
        } finally {
          image.delete()
        }
      },
    )

    test.each([
      { tag: 'UILabel', size: 20, expected: 0 },
      { tag: 'TextPro', size: 20, expected: 5 },
      { tag: 'TextPro', size: 40, expected: 10 },
    ])(
      '$tag 的字距以 $size 号字绘制',
      async ({
        tag,
        size,
        expected,
      }: {
        readonly tag: string
        readonly size: number
        readonly expected: number
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const fields: string = `size={[128, 64, 0]} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} alignment={"UPPER_LEFT"} fontSize={${String(size)}} boolBestFit={false} text={"HH"}`
        const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document: CanvasTsx.read(
                `<Canvas name="测试">
<${tag} name={"默认"} ${fields} />
<${tag} name={"调节"} ${fields} pos={[0, -64, 0]} characterSpacing={25} />
</Canvas>`,
              ),
              viewport: { width: 128, height: 128 },
              resources: [],
              palette: new Map(),
              fonts: [
                {
                  name: 'Fixed',
                  revision: 'font',
                  bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
                },
              ],
              timeSeconds: 0,
            },
            backend,
          )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          const spanAt: (top: number) => number = (top: number): number => {
            const pixels: Uint8Array | Float32Array = Option.getOrThrow(
              Option.fromNullishOr(
                image.readPixels(0, top, {
                  width: 128,
                  height: 64,
                  colorType: backend.ColorType.RGBA_8888,
                  alphaType: backend.AlphaType.Unpremul,
                  colorSpace: backend.ColorSpace.SRGB,
                }),
              ),
            )
            let left: number = 128
            let right: number = -1
            for (let index: number = 3; index < pixels.length; index += 4) {
              if (pixels[index] !== 255) continue
              const x: number = Math.floor(index / 4) % 128
              left = Math.min(left, x)
              right = Math.max(right, x)
            }
            assert.ok(right > left)
            return right - left
          }
          const difference: number = spanAt(64) - spanAt(0)
          assert.ok(
            Math.abs(difference - expected) <= 1,
            '字距产生的跨度变化：' + String(difference),
          )
        } finally {
          image.delete()
        }
      },
    )

    test.each([
      {
        name: '描边、发光和底影',
        attributes:
          'outlineColor={rgba(255,0,0,255)} outlineDistance={[2, 0, 0]} glowEnabled={true} glowColor={rgba(0,255,0,255)} glowOffset={-5} glowOuter={0} underlayEnabled={true} underlayColor={rgba(0,0,255,255)} underlayOffset={[5, 0, 0]} underlaySoftness={0}',
        gradient: false,
      },
      {
        name: '四角渐变',
        attributes:
          'vertexGradientEnabled={true} gradientTopLeft={rgba(0,0,0,255)} gradientTopRight={rgba(255,0,0,255)} gradientBottomLeft={rgba(0,255,0,255)} gradientBottomRight={rgba(255,255,0,255)}',
        gradient: true,
      },
    ])(
      'TextPro 绘制$name',
      async ({
        attributes,
        gradient,
      }: {
        readonly attributes: string
        readonly gradient: boolean
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            {
              document: CanvasTsx.read(
                `<Canvas name="测试">
<TextPro name={"材质"} size={[72, 72, 0]} text={"${gradient ? '■■' : '■'}"} fontSize={24} boolBestFit={false} ${attributes} />
</Canvas>`,
              ),
              viewport: { width: 72, height: 72 },
              resources: [],
              palette: new Map(),
              fonts: [
                {
                  name: 'ToolkitAlibabaPuHuiTiMedium',
                  revision: 'fixed',
                  bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
                },
              ],
              timeSeconds: 0,
            },
            backend,
          )
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          const pixels: Uint8Array | Float32Array = Option.getOrThrow(
            Option.fromNullishOr(
              image.readPixels(0, 0, {
                width: 72,
                height: 72,
                colorType: backend.ColorType.RGBA_8888,
                alphaType: backend.AlphaType.Unpremul,
                colorSpace: backend.ColorSpace.SRGB,
              }),
            ),
          )
          if (gradient) {
            let resets: number = 0
            for (let row: number = 0; row < 72; row += 1) {
              let previous: number = 0
              for (let column: number = 0; column < 72; column += 1) {
                const offset: number = 4 * (row * 72 + column)
                if (pixels[offset + 3] !== 255) continue
                const red: number = Option.getOrThrow(Option.fromUndefinedOr(pixels[offset]))
                if (previous - red > 100) resets += 1
                previous = red
              }
            }
            assert.ok(resets > 5, '每个字形应重新从渐变起点着色')
          } else {
            const colors: Set<string> = new Set()
            for (let offset: number = 0; offset < pixels.length; offset += 4)
              colors.add(pixels.subarray(offset, offset + 4).join(','))
            for (const color of ['255,255,255,255', '255,0,0,255', '0,255,0,255', '0,0,255,255'])
              assert.ok(colors.has(color), color)
          }
        } finally {
          image.delete()
        }
      },
    )

    test.each([
      {
        attributes: '',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: ' color={rgba(255,0,0,0)} skelGuid="44444444444444444444444444444444"',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: ' nameInBundle="bundled"',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'normal',
        effects: false,
        bundled: true,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: '',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: true,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: '',
        timeSeconds: 0,
        paintedX: 9,
        paintedY: 11,
        emptyX: 11,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: true,
        straightAlpha: false,
      },
      {
        attributes: '',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'additive',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: '',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'multiply',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: '',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'screen',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes:
          'outlineColor={rgba(0,0,255,255)} outlineDistance={[1, 7, 0]} shadowColor={rgba(255,255,0,128)} shadowDistance={[4, 0, 10]}',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'normal',
        effects: true,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: 'skinIndex={1n} animIndex={1n}',
        timeSeconds: 0,
        paintedX: 6,
        paintedY: 5,
        emptyX: 10,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: 'skinIndex={-1n} animIndex={-1n}',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: 'skinIndex={2n} animIndex={2n}',
        timeSeconds: 0,
        paintedX: 6,
        paintedY: 5,
        emptyX: 10,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: 'skinIndex={1n} animIndex={0n}',
        timeSeconds: 1.5,
        paintedX: 6,
        paintedY: 10,
        emptyX: 10,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: false,
      },
      {
        attributes: '',
        timeSeconds: 0,
        paintedX: 10,
        paintedY: 11,
        emptyX: 6,
        blend: 'normal',
        effects: false,
        bundled: false,
        rotatedMesh: false,
        rotatedRegion: false,
        straightAlpha: true,
      },
    ])(
      'Spine 使用指定资源与姿态绘制 PNG（$blend $attributes mesh=$rotatedMesh region=$rotatedRegion alpha=$straightAlpha）',
      async ({
        attributes,
        timeSeconds,
        paintedX,
        paintedY,
        emptyX,
        blend,
        effects,
        bundled,
        rotatedMesh,
        rotatedRegion,
        straightAlpha,
      }: {
        attributes: string
        timeSeconds: number
        paintedX: number
        paintedY: number
        emptyX: number
        blend: string
        effects: boolean
        bundled: boolean
        rotatedMesh: boolean
        rotatedRegion: boolean
        straightAlpha: boolean
      }): Promise<void> => {
        const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
        const rotated: boolean = rotatedMesh || rotatedRegion
        const texture: Image = Option.getOrThrow(
          Option.fromNullishOr(
            backend.MakeImage(
              {
                width: rotated ? 1 : 2,
                height: rotated ? 2 : 1,
                alphaType: straightAlpha ? backend.AlphaType.Unpremul : backend.AlphaType.Opaque,
                colorType: backend.ColorType.RGBA_8888,
                colorSpace: backend.ColorSpace.SRGB,
              },
              rotated
                ? Uint8Array.of(0, 255, 0, 255, 255, 0, 0, 255)
                : Uint8Array.of(255, 0, 0, 255, 0, 255, 0, straightAlpha ? 63 : 255),
              rotated ? 4 : 8,
            ),
          ),
        )
        let textureBytes: Uint8Array
        try {
          textureBytes = Uint8Array.from(
            Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG))),
          )
        } finally {
          texture.delete()
        }
        const atlasGuid: string = '1'.repeat(32)
        const skeletonGuid: string = '2'.repeat(32)
        const textureGuid: string = '3'.repeat(32)
        const atlas: string = [
          'texture.png',
          rotated ? 'size: 1,2' : 'size: 2,1',
          'format: RGBA8888',
          straightAlpha ? 'filter: Linear,Linear' : 'filter: Nearest,Nearest',
          'repeat: none',
          'region',
          rotated ? '  rotate: true' : '  rotate: false',
          '  xy: 0,0',
          '  size: 2,1',
          rotated ? '  orig: 4,1' : '  orig: 2,1',
          '  offset: 0,0',
          '  index: -1',
        ].join('\n')
        const skeleton: (clipped: boolean) => string = (clipped: boolean): string =>
          JSON.stringify({
            skeleton: { spine: '3.8.99', width: 8, height: 8 },
            bones: [{ name: 'root' }],
            slots: [
              ...(clipped ? [{ name: 'clip', bone: 'root', attachment: 'clip' }] : []),
              {
                name: 'slot',
                bone: 'root',
                attachment: 'region',
                blend,
                color: straightAlpha ? '80ffff80' : 'ffffffff',
              },
            ],
            skins: [
              {
                name: 'default',
                attachments: {
                  ...(clipped
                    ? {
                        clip: {
                          clip: {
                            type: 'clipping',
                            end: 'slot',
                            vertexCount: 4,
                            vertices: [0.75, -4, 4, -4, 4, 4, 0.75, 4],
                          },
                        },
                      }
                    : {}),
                  slot: {
                    region: rotatedMesh
                      ? {
                          type: 'mesh',
                          uvs: [0, 0, 0.5, 0, 0.5, 1, 0, 1],
                          triangles: [0, 1, 2, 0, 2, 3],
                          vertices: [0, 2, 4, 2, 4, -2, 0, -2],
                          hull: 4,
                        }
                      : { type: 'region', x: 2, width: 4, height: 4 },
                  },
                },
              },
              {
                name: 'alternate',
                attachments: { slot: { region: { type: 'region', x: -2, width: 4, height: 4 } } },
              },
            ],
            animations: {
              first: { bones: { root: { translate: [{ y: -3 }, { time: 1, y: -1 }] } } },
              last: { bones: { root: { translate: [{ y: 3 }] } } },
            },
          })
        const document: (width: number, backdropAlpha: number) => CanvasRenderInput['document'] = (
          width: number,
          backdropAlpha: number,
        ): CanvasRenderInput['document'] =>
          CanvasTsx.read(
            `<Canvas name={"姿态"}>
${blend !== 'normal' ? `<UIRect name={"蓝色背景"} size={[16, 16, 1]} color={rgba(0,0,255,${String(backdropAlpha)})} />` : ''}
<UISpine name={"骨架"} size={[${String(width)}, 8, 1]} parentAnchor={"MIDDLE_CENTER"} anchor={"MIDDLE_CENTER"} atlasGuid={"${atlasGuid}"} jsonGuid={"${skeletonGuid}"} pngGuids={["${textureGuid}"]} ${attributes} />
</Canvas>`,
          )
        const input: CanvasRenderInput = {
          document: document(2, 255),
          viewport: { width: 16, height: 16 },
          resources: [
            {
              guid: atlasGuid,
              kind: CanvasResourceKind.SpineAtlas,
              sourceRelativePath: 'hero.atlas',
              revision: '1',
              bytes: new TextEncoder().encode(atlas),
              textureMaxSize: Option.none(),
              imageSlices: { slice: Option.none(), legacySlice: Option.none() },
            },
            {
              guid: skeletonGuid,
              kind: CanvasResourceKind.SpineJson,
              sourceRelativePath: 'hero.json',
              revision: '1',
              bytes: new TextEncoder().encode(skeleton(false)),
              textureMaxSize: Option.none(),
              imageSlices: { slice: Option.none(), legacySlice: Option.none() },
            },
            {
              guid: textureGuid,
              kind: CanvasResourceKind.Image,
              sourceRelativePath: 'texture.png',
              revision: '1',
              bytes: textureBytes,
              textureMaxSize: Option.none(),
              imageSlices: { slice: Option.none(), legacySlice: Option.none() },
            },
          ],
          palette: new Map(),
          fonts: [],
          timeSeconds,
        }
        const render: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(input, backend)
        if (straightAlpha) {
          const fractional: Awaited<ReturnType<typeof CanvasRenderer.render>> =
            await CanvasRenderer.render({ ...input, document: document(3, 255) }, backend)
          assert.deepEqual(fractional.png, render.png)
        }
        if (rotatedRegion) {
          const layout: ReturnType<typeof CpuRenderSession.layout> = CpuRenderSession.layout(input)
          const decode: MockInstance<CanvasKit['MakeImageFromEncoded']> = vi.spyOn(
            backend,
            'MakeImageFromEncoded',
          )
          const parse: MockInstance<SkeletonJson['readSkeletonData']> = vi.spyOn(
            SkeletonJson.prototype,
            'readSkeletonData',
          )
          const draw: MockInstance<CanvasKit['MakeVertices']> = vi.spyOn(backend, 'MakeVertices')
          const session: CpuRenderSession = CpuRenderSession.create(input, backend)
          try {
            session.drawFrame(layout, 0)
            assert.deepEqual(session.surface.encodePng(), render.png)
            for (let frame: number = 1; frame < 60; frame += 1)
              session.drawFrame(layout, frame / 60)
            assert.notDeepEqual(session.surface.encodePng(), render.png)
            session.drawFrame(layout, 1)
            assert.deepEqual(session.surface.encodePng(), render.png)
            assert.equal(decode.mock.calls.length, 1)
            assert.equal(parse.mock.calls.length, 1)
            assert.equal(draw.mock.calls.length, 61)
          } finally {
            draw.mockRestore()
            parse.mockRestore()
            decode.mockRestore()
            session.close()
          }
        }
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(render.png)),
        )
        try {
          const info: ImageInfo = {
            width: 1,
            height: 1,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          }
          const pixel: (column: number, row: number) => number[] = (
            column: number,
            row: number,
          ): number[] =>
            Array.from(Option.getOrThrow(Option.fromNullishOr(image.readPixels(column, row, info))))
          if (straightAlpha) {
            assert.deepEqual(pixel(8, paintedY), [128, 0, 0, 128])
            assert.deepEqual(pixel(9, paintedY), [96, 64, 0, 104])
            assert.deepEqual(pixel(10, paintedY), [32, 191, 0, 56])
            assert.deepEqual(pixel(11, paintedY), [0, 255, 0, 32])
            const clipped: Awaited<ReturnType<typeof CanvasRenderer.render>> =
              await CanvasRenderer.render(
                {
                  ...input,
                  resources: input.resources.map(
                    (
                      resource: CanvasRenderInput['resources'][number],
                    ): CanvasRenderInput['resources'][number] =>
                      resource.guid === skeletonGuid
                        ? {
                            ...resource,
                            bytes: new TextEncoder().encode(skeleton(true)),
                          }
                        : resource,
                  ),
                },
                backend,
              )
            const clippedImage: Image = Option.getOrThrow(
              Option.fromNullishOr(backend.MakeImageFromEncoded(clipped.png)),
            )
            try {
              assert.deepEqual(
                clippedImage.readPixels(8, paintedY, info),
                Uint8Array.of(0, 0, 0, 0),
              )
              assert.deepEqual(
                clippedImage.readPixels(9, paintedY, info),
                Uint8Array.from(pixel(9, paintedY)),
              )
            } finally {
              clippedImage.delete()
            }
          } else if (blend === 'additive') {
            assert.deepEqual(pixel(paintedX - 1, paintedY), [255, 0, 255, 255])
            assert.deepEqual(pixel(paintedX, paintedY), [0, 255, 255, 255])
            const faded: Awaited<ReturnType<typeof CanvasRenderer.render>> =
              await CanvasRenderer.render({ ...input, document: document(2, 128) }, backend)
            const fadedImage: Image = Option.getOrThrow(
              Option.fromNullishOr(backend.MakeImageFromEncoded(faded.png)),
            )
            try {
              assert.deepEqual(
                fadedImage.readPixels(paintedX - 1, paintedY, info),
                Uint8Array.of(255, 0, 255, 128),
              )
            } finally {
              fadedImage.delete()
            }
          } else {
            assert.deepEqual(
              pixel(paintedX - 1, paintedY),
              bundled ? [0, 0, 0, 0] : [255, 0, 0, 255],
            )
            assert.deepEqual(pixel(paintedX, paintedY), bundled ? [0, 0, 0, 0] : [0, 255, 0, 255])
          }
          const outside: readonly number[] = blend !== 'normal' ? [0, 0, 255, 255] : [0, 0, 0, 0]
          assert.deepEqual(pixel(emptyX, paintedY), outside)
          assert.deepEqual(pixel(paintedX, paintedY > 8 ? 5 : 11), outside)
          if (effects) {
            assert.deepEqual(pixel(7, 11), [0, 0, 255, 255])
            assert.deepEqual(pixel(14, 11), [255, 255, 0, 128])
            assert.deepEqual(pixel(14, 5), [0, 0, 0, 0])
          }
        } finally {
          image.delete()
        }
      },
    )

    test('Spine 保留图集区域坐标并采样导入后的图页', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const atlasGuid: string = '1'.repeat(32)
      const skeletonGuid: string = '2'.repeat(32)
      const textureGuid: string = '3'.repeat(32)
      const format: ImageInfo = {
        width: 4,
        height: 1,
        colorType: backend.ColorType.RGBA_8888,
        alphaType: backend.AlphaType.Unpremul,
        colorSpace: backend.ColorSpace.SRGB,
      }
      const page: Image = Option.getOrThrow(
        Option.fromNullishOr(
          backend.MakeImage(
            format,
            Uint8Array.of(255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255),
            16,
          ),
        ),
      )
      let pngBytes: Uint8Array
      try {
        pngBytes = Option.getOrThrow(Option.fromNullishOr(page.encodeToBytes()))
      } finally {
        page.delete()
      }
      const encoder: TextEncoder = new TextEncoder()
      const atlas: string = [
        'page.png',
        'size: 4,1',
        'format: RGBA8888',
        'filter: Nearest,Nearest',
        'repeat: none',
        'right',
        '  rotate: false',
        '  xy: 2,0',
        '  size: 2,1',
        '  orig: 2,1',
        '  offset: 0,0',
        '  index: -1',
      ].join('\n')
      const skeleton: string = JSON.stringify({
        skeleton: { spine: '3.8.99', width: 2, height: 1 },
        bones: [{ name: 'root' }],
        slots: [{ name: 'slot', bone: 'root', attachment: 'right' }],
        skins: [{ name: 'default', attachments: { slot: { right: { width: 2, height: 1 } } } }],
      })
      const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document: CanvasTsx.read(`<Canvas name="图集尺寸">
<UISpine name="右半图" size={[2,1,0]} anchor="MIDDLE_CENTER" parentAnchor="MIDDLE_CENTER" atlasGuid="${atlasGuid}" jsonGuid="${skeletonGuid}" pngGuids={["${textureGuid}"]} />
</Canvas>`),
            viewport: { width: 4, height: 3 },
            resources: [
              {
                guid: atlasGuid,
                kind: CanvasResourceKind.SpineAtlas,
                sourceRelativePath: 'page.atlas',
                revision: '1',
                bytes: encoder.encode(atlas),
                textureMaxSize: Option.none(),
                imageSlices: { slice: Option.none(), legacySlice: Option.none() },
              },
              {
                guid: skeletonGuid,
                kind: CanvasResourceKind.SpineJson,
                sourceRelativePath: 'page.json',
                revision: '1',
                bytes: encoder.encode(skeleton),
                textureMaxSize: Option.none(),
                imageSlices: { slice: Option.none(), legacySlice: Option.none() },
              },
              {
                guid: textureGuid,
                kind: CanvasResourceKind.Image,
                sourceRelativePath: 'page.png',
                revision: '1',
                bytes: pngBytes,
                textureMaxSize: Option.some(2),
                imageSlices: { slice: Option.none(), legacySlice: Option.none() },
              },
            ],
            fonts: [],
            palette: new Map(),
            timeSeconds: 0,
          },
          backend,
        )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
      )
      try {
        assert.deepEqual(
          image.readPixels(0, 1, format),
          Uint8Array.of(0, 0, 0, 0, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 0, 0),
        )
      } finally {
        image.delete()
      }
    })

    test('相同文档和资源重复出图时 PNG 和指纹一致，源字节保持不变', async (): Promise<void> => {
      const backend: CanvasKit = Option.getOrThrow(CpuBoundaryTest.backend)
      const [imageBytes, fontBytes]: readonly [Buffer, Buffer] = await Promise.all([
        readFile(new URL('../../data/canvas-render/typescript.png', import.meta.url)),
        readFile(new URL('../../../res/fonts/Alibaba-Puhui_Medium.ttf', import.meta.url)),
      ])
      const input: CanvasRenderInput = {
        document: CanvasTsx.read(
          `<Canvas name={"非空请求"}>
<UIRawImage name={"图片"} size={[8, 8, 1]} fileGuid={"11111111111111111111111111111111"} />
<UILabel name={"文本"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[12, 0, 0]} size={[36, 12, 1]} fontSize={8} boolBestFit={false} text={"保真正文"} />
</Canvas>`,
        ),
        viewport: { width: 48, height: 12 },
        resources: [
          {
            guid: '11111111111111111111111111111111',
            sourceRelativePath: '图片/图标.png',
            revision: 'image-1',
            kind: CanvasResourceKind.Image,
            textureMaxSize: Option.none(),
            imageSlices: { slice: Option.none(), legacySlice: Option.none() },
            bytes: imageBytes,
          },
        ],
        palette: new Map([['主色', { r: 0.25, g: 0.5, b: 0.75, a: 0.8, palette: Option.none() }]]),
        fonts: [
          {
            name: 'Alibaba-Puhui_Medium',
            revision: 'font-1',
            bytes: fontBytes,
          },
        ],
        timeSeconds: 1.25,
      }
      const original: Uint8Array = CanvasConverter.toBinary(input.document)
      const before: CanvasRenderInput = structuredClone(input)
      const [first, second]: readonly [
        Awaited<ReturnType<typeof CanvasRenderer.render>>,
        Awaited<ReturnType<typeof CanvasRenderer.render>>,
      ] = await Promise.all([
        CanvasRenderer.render(input, backend),
        CanvasRenderer.render(input, backend),
      ])
      assert.deepEqual(first.png, second.png)
      assert.equal(first.resourceFingerprint, second.resourceFingerprint)
      assert.deepEqual(
        first.nodes.map((node: (typeof first.nodes)[number]): string => node.name),
        ['图片', '文本'],
      )
      assert.deepEqual(CanvasConverter.toBinary(input.document), original)
      assert.deepEqual(structuredClone(input), before)
      const missing: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render({ ...input, resources: [] }, backend)
      assert.deepEqual(missing.diagnostics, [
        {
          code: 'load-image-fallback-white',
          message: 'Canvas 图片 GUID 未命中，使用白图：' + '1'.repeat(32),
          nodeIndices: [0],
          resourceGuid: Option.some('1'.repeat(32)),
          sourceRelativePath: Option.none(),
        },
      ])
      const white: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(1, 1)))
      try {
        white.getCanvas().clear(backend.WHITE)
        const pixel: Image = white.makeImageSnapshot()
        try {
          const bytes: Uint8Array = Option.getOrThrow(Option.fromNullishOr(pixel.encodeToBytes()))
          const resource: CanvasRenderInput['resources'][number] = Option.getOrThrow(
            Option.fromUndefinedOr(input.resources[0]),
          )
          const explicit: Awaited<ReturnType<typeof CanvasRenderer.render>> =
            await CanvasRenderer.render({ ...input, resources: [{ ...resource, bytes }] }, backend)
          assert.deepEqual(missing.png, explicit.png)
          assert.deepEqual(explicit.diagnostics, [])
          assert.notEqual(missing.resourceFingerprint, explicit.resourceFingerprint)
        } finally {
          pixel.delete()
        }
      } finally {
        white.dispose()
      }
      await assert.rejects(
        CanvasRenderer.render(
          {
            ...input,
            resources: input.resources.map(
              (
                resource: CanvasRenderInput['resources'][number],
              ): CanvasRenderInput['resources'][number] => ({
                ...resource,
                bytes: Uint8Array.of(1, 2, 3),
              }),
            ),
          },
          backend,
        ),
        (failure: unknown): boolean => {
          assert.ok(failure instanceof Failure)
          assert.equal(failure.code, 'canvas-draw-node')
          assert.deepEqual(failure.details, { nodeName: '图片', nodeIndices: [0] })
          const cause: unknown = failure.cause
          assert.ok(cause instanceof Failure)
          assert.equal(cause.code, 'canvas-image-decode')
          expect(cause.message).toContain('图片解码失败')
          return true
        },
      )
    })
  }
}
