import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { ImageSlice } from '../../../src/toolkit/canvas/ImageSlice.ts'
import assert from 'node:assert/strict'
import { test, vi, type MockInstance } from 'vitest'
import { Option } from 'effect'
import type { CanvasKit, Surface, Image, ImageInfo } from 'canvaskit-wasm'
import { CanvasFieldValues } from '../../../src/toolkit/canvas/render/CanvasFieldValues.ts'
import { CanvasNodeDispatch } from '../../../src/toolkit/canvas/render/CanvasNodeDispatch.ts'
import { CanvasRenderer } from '../../../src/toolkit/canvas/render/CanvasRenderer.ts'
import { CanvasComponentType } from '../../../src/toolkit/canvas/CanvasTags.ts'
import { CpuRenderSession } from '../../../src/toolkit/canvas/render/CpuRenderSession.ts'
import type { CanvasRenderInput } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import type {
  UIRawImageSchema,
  UIRectSchema,
} from '../../../src/toolkit/canvas/render/CanvasViewSchema.ts'
import { CanvasResourceKind } from '../../../src/toolkit/canvas/render/RenderContracts.ts'

/** @anchor canvas-render-stage-baseline */
export class CpuStagesTest {
  private constructor() {}

  static {
    test('Registry 圆角描边在头像像素上按连续覆盖率合成', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const document: CanvasRenderInput['document'] = CanvasTsx.read(
        `<Canvas name="头像血条">
<UIRect name="头像模板" anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[2, -2, 0]} size={[60, 60, 0]} radius={30} mask={true} color={rgba(0,0,0,255)}>
<UIRawImage name="头像" anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[60, 60, 0]} color={rgba(255,255,255,255)} />
<UIRect name="血条" size={[64, 64, 0]} radius={50} borderWidth={8} color={rgba(0,151,205,255)} />
</UIRect>
</Canvas>`,
      )
      const input: CanvasRenderInput = {
        document,
        viewport: { width: 64, height: 64 },
        resources: [],
        palette: new Map(),
        fonts: [],
        timeSeconds: 0,
      }
      const { png, diagnostics }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(input, backend)
      assert.deepEqual(CanvasRenderer.firstFrame(input, backend), { png, diagnostics })
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
      )
      try {
        const corner: number = (66 * Math.floor(0.5 * 65534)) / 65535
        const distance: number = corner - Math.hypot(corner - 30.5, corner - 8.5)
        const halfBand: number = ((8 * 66) / 64 + 2) / 2
        const opacity: number = Math.max(
          0,
          Math.min(1, (halfBand - Math.abs(distance - halfBand)) / 2),
        )
        const color: Uint8Array = Uint8Array.from([0, 151, 205, 255], (channel: number): number =>
          Math.round(channel * opacity + 255 * (1 - opacity)),
        )
        assert.deepEqual(
          image.readPixels(31, 5, {
            width: 1,
            height: 1,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          }),
          color,
          'Registry ProceduralImage 覆盖率在目标像素上直接合成',
        )
      } finally {
        image.delete()
      }
    })

    test('CPU 图片层按导入尺寸切片，并按实际 alpha 投射阴影和四向描边', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const document: CanvasRenderInput['document'] = CanvasTsx.read(
        `<Canvas name={"图片像素"}>
<UIRect name={"九宫格"} />
</Canvas>`,
      )
      const source: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(12, 12)))
      const paint: InstanceType<CanvasKit['Paint']> = new backend.Paint()
      let session: Option.Option<CpuRenderSession> = Option.none()
      try {
        const canvas: ReturnType<Surface['getCanvas']> = source.getCanvas()
        canvas.clear(backend.TRANSPARENT)
        paint.setColor(backend.Color4f(0, 1, 0, 0.5))
        canvas.drawRect(backend.XYWHRect(2, 0, 8, 12), paint)
        canvas.drawRect(backend.XYWHRect(0, 2, 2, 8), paint)
        canvas.drawRect(backend.XYWHRect(10, 2, 2, 8), paint)
        const snapshot: Image = source.makeImageSnapshot()
        const bytes: Uint8Array = ((): Uint8Array => {
          try {
            return Option.getOrThrow(
              Option.fromNullishOr(snapshot.encodeToBytes(backend.ImageFormat.PNG)),
            )
          } finally {
            snapshot.delete()
          }
        })()
        const guid: string = '11111111111111111111111111111111'
        const extent: { readonly x: number; readonly y: number; readonly z: number } = {
          x: 14,
          y: 13,
          z: 0,
        }
        const border: typeof extent = { x: 2, y: 2, z: 0 }
        const effective: UIRectSchema = {
          name: '九宫格',
          guid: Option.none(),
          pos: Option.none(),
          legacyPos: Option.none(),
          size: Option.some(extent),
          parentAnchor: Option.none(),
          anchor: Option.none(),
          widthExtend: Option.none(),
          heightExtend: Option.none(),
          rot: Option.none(),
          color: Option.none(),
          borderWidth: Option.none(),
          radius: Option.none(),
          slicedPicGuid: Option.some(guid),
          slicedBorderLB: Option.some(border),
          slicedBorderRT: Option.some(border),
          slicedRectLB: Option.some({ x: 0, y: 0, z: 0 }),
          slicedRectRT: Option.some({ x: 6, y: 6, z: 0 }),
          fillMethod: Option.none(),
          fillAmount: Option.none(),
          mask: Option.none(),
          cellSize: Option.none(),
          layoutSpacing: Option.none(),
          layoutPadding: Option.none(),
          childAlignment: Option.none(),
          verticalSpacing: Option.none(),
          horizontalSpacing: Option.none(),
          childExpandWidth: Option.none(),
          childExpandHeight: Option.none(),
          shadowColor: Option.some({ r: 1, g: 0, b: 0, a: 0.5, palette: Option.none() }),
          shadewDistance: Option.some({ x: 17, y: 0, z: 0 }),
          outlineColor: Option.some({ r: 0, g: 0, b: 1, a: 1, palette: Option.none() }),
          outlineDistance: Option.some(border),
        }
        const input: CanvasRenderInput = {
          document,
          resources: [
            {
              guid,
              sourceRelativePath: 'frame.png',
              revision: 'frame',
              kind: CanvasResourceKind.Image,
              bytes,
              textureMaxSize: Option.some(6),
              imageSlices: {
                slice: Option.some([1 / 3, 1 / 3, 1 / 3, 1 / 3, 0, 0, 0, 0]),
                legacySlice: Option.none(),
              },
            },
          ],
          viewport: { width: 34, height: 21 },
          palette: new Map(),
          fonts: [],
          timeSeconds: 0,
        }
        const node: Parameters<typeof CanvasNodeDispatch.draw>[0] = {
          source: Option.getOrThrow(Option.fromNullishOr(document.root.children()[0])),
          layout: {
            left: 3,
            top: 4,
            width: extent.x,
            height: extent.y,
            rot: 0,
            transformOriginX: 0,
            transformOriginY: 0,
          },
          type: CanvasComponentType.UIRect,
          effective,
          parentOrigin: { x: 0, y: 0 },
          resolvedLayoutSize: extent,
          nodeIndices: [0],
          textRuns: [],
          children: [],
        }
        const current: CpuRenderSession = CpuRenderSession.create(input, backend)
        session = Option.some(current)
        const render: (fields: UIRectSchema) => void = (fields: UIRectSchema): void => {
          current.surface.canvas.clear(backend.TRANSPARENT)
          CanvasNodeDispatch.draw({ ...node, effective: fields }, current, Option.none())
        }
        const pixel: (column: number, row: number) => number[] = (
          column: number,
          row: number,
        ): number[] =>
          Array.from(
            Option.getOrThrow(
              Option.fromNullishOr(
                current.surface.canvas.readPixels(column, row, {
                  width: 1,
                  height: 1,
                  colorType: backend.ColorType.RGBA_8888,
                  alphaType: backend.AlphaType.Unpremul,
                  colorSpace: backend.ColorSpace.SRGB,
                }),
              ),
            ),
          )
        render({ ...effective, shadowColor: Option.none(), outlineColor: Option.none() })
        const corners: readonly (readonly [number, number])[] = [
          [3, 4],
          [16, 4],
          [3, 16],
          [16, 16],
        ]
        for (const [column, row] of corners) {
          assert.deepEqual(pixel(column, row), [0, 0, 0, 0])
        }
        const borders: readonly (readonly [number, number])[] = [
          [3, 10],
          [16, 10],
          [9, 4],
          [9, 16],
        ]
        for (const [column, row] of borders) {
          assert.deepEqual(pixel(column, row), [0, 255, 0, 128])
        }
        render(effective)
        assert.deepEqual(pixel(20, 4), [0, 0, 0, 0])
        assert.deepEqual(pixel(25, 10), [255, 0, 0, 64])
        assert.deepEqual(pixel(6, 2), [0, 0, 255, 192])
        assert.deepEqual(pixel(1, 2), [0, 0, 0, 0])
      } finally {
        paint.delete()
        if (Option.isSome(session)) session.value.close()
        source.dispose()
      }
    })

    test('普通图和软遮罩使用导入纹理尺寸', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const guid: string = '1'.repeat(32)
      const format: ImageInfo = {
        width: 4,
        height: 4,
        alphaType: backend.AlphaType.Unpremul,
        colorType: backend.ColorType.RGBA_8888,
        colorSpace: backend.ColorSpace.SRGB,
      }
      const pixels: Uint8Array = new Uint8Array(format.width * format.height * 4)
      const row: Uint8Array = Uint8Array.of(
        255,
        0,
        0,
        255,
        0,
        255,
        0,
        0,
        0,
        0,
        255,
        0,
        0,
        255,
        255,
        255,
      )
      for (let offset: number = 0; offset < pixels.length; offset += row.length)
        pixels.set(row, offset)
      const source: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImage(format, pixels, 16)),
      )
      let bytes: Uint8Array
      try {
        bytes = Option.getOrThrow(Option.fromNullishOr(source.encodeToBytes()))
      } finally {
        source.delete()
      }
      using allocate: MockInstance<CanvasKit['Malloc']> = vi.spyOn(backend, 'Malloc')
      const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document: CanvasTsx.read(`<Canvas name="导入纹理">
<UIRawImage name="普通图" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" size={[2,1,0]} fileGuid="${guid}" />
<UIRawImage name="软遮罩" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" size={[2,1,0]} pos={[0,-1,0]} fileGuid="${guid}" softMaskGuid="${guid}" />
</Canvas>`),
            viewport: { width: 2, height: 2 },
            resources: [
              {
                guid,
                kind: CanvasResourceKind.Image,
                sourceRelativePath: 'resized.png',
                revision: '1',
                bytes,
                textureMaxSize: Option.some(2),
                imageSlices: { slice: Option.none(), legacySlice: Option.none() },
              },
            ],
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
          },
          backend,
        )
      assert.ok(allocate.mock.calls.length > 0)
      for (const [, length] of allocate.mock.calls) assert.ok(length < pixels.byteLength)
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
      )
      try {
        assert.deepEqual(
          image.readPixels(0, 0, { ...format, width: 2, height: 2 }),
          Uint8Array.of(255, 0, 0, 255, 0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0),
        )
      } finally {
        image.delete()
      }
    })

    test('九宫格缩小时保留原图级别的双线性采样', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const viewport: CanvasRenderInput['viewport'] = { width: 4, height: 1 }
      const guid: string = '1'.repeat(32)
      const pixels: Uint8Array = new Uint8Array(9 * 4)
      for (let column: number = 0; column < 9; column += 1) pixels[column * 4 + 3] = 255
      pixels[4] = 255
      const texture: Image = Option.getOrThrow(
        Option.fromNullishOr(
          backend.MakeImage(
            {
              width: 9,
              height: 1,
              colorType: backend.ColorType.RGBA_8888,
              alphaType: backend.AlphaType.Opaque,
              colorSpace: backend.ColorSpace.SRGB,
            },
            pixels,
            9 * 4,
          ),
        ),
      )
      let bytes: Uint8Array
      try {
        bytes = Option.getOrThrow(
          Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG)),
        )
      } finally {
        texture.delete()
      }
      const { png }: Awaited<ReturnType<typeof CanvasRenderer.render>> =
        await CanvasRenderer.render(
          {
            document: CanvasTsx.read(
              `<Canvas name="九宫格采样">
<UIRect name="缩小" size={[4, 1, 0]} slicedPicGuid={"${guid}"} slicedRectLB={[0, 0, 0]} slicedRectRT={[9, 1, 0]} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]} />
</Canvas>`,
            ),
            viewport,
            palette: new Map(),
            fonts: [],
            timeSeconds: 0,
            resources: [
              {
                guid,
                kind: CanvasResourceKind.Image,
                sourceRelativePath: 'frame.png',
                revision: '1',
                bytes,
                textureMaxSize: Option.none(),
                imageSlices: { slice: Option.none(), legacySlice: Option.none() },
              },
            ],
          },
          backend,
        )
      const output: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
      )
      try {
        assert.deepEqual(
          output.readPixels(0, 0, {
            ...viewport,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          }),
          Uint8Array.of(159, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255),
        )
      } finally {
        output.delete()
      }
    })

    test.each([
      {
        name: '窄框等比缩边',
        pixels: [3, 3, 0, 0, 0, 0, 0, 0],
        slice:
          'slicedRectLB={[0, 0, 0]} slicedRectRT={[6, 1, 0]} slicedBorderLB={[3, 0, 0]} slicedBorderRT={[3, 0, 0]}',
        expected: [
          255, 0, 0, 255, 255, 0, 0, 255, 128, 0, 128, 255, 0, 0, 255, 255, 0, 0, 255, 255,
        ],
      },
      {
        name: '越界裁切恢复整张纹理',
        pixels: [0, 0, 0, 0, 4, -3, 0, 0],
        slice:
          'slicedRectLB={[4, 0, 0]} slicedRectRT={[9, 1, 0]} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]}',
        expected: [
          255, 0, 0, 255, 255, 0, 0, 255, 128, 0, 128, 255, 0, 0, 255, 255, 0, 0, 255, 255,
        ],
      },
      {
        name: '裁切起点越界恢复整张纹理',
        pixels: [0, 0, 0, 0, 8, -6, 0, 0],
        slice:
          'slicedRectLB={[8, 0, 0]} slicedRectRT={[12, 1, 0]} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]}',
        expected: [
          255, 0, 0, 255, 255, 0, 0, 255, 128, 0, 128, 255, 0, 0, 255, 255, 0, 0, 255, 255,
        ],
      },
    ])(
      '九宫格 $name',
      async ({
        slice,
        pixels,
        expected,
      }: {
        readonly slice: string
        readonly pixels: readonly number[]
        readonly expected: readonly number[]
      }): Promise<void> => {
        const backend: CanvasKit = await CpuTestBackend.initialize()
        const source: Surface = Option.getOrThrow(Option.fromNullishOr(backend.MakeSurface(6, 1)))
        const paint: InstanceType<CanvasKit['Paint']> = new backend.Paint()
        try {
          const canvas: ReturnType<Surface['getCanvas']> = source.getCanvas()
          paint.setColor(backend.Color(255, 0, 0, 1))
          canvas.drawRect(backend.XYWHRect(0, 0, 3, 1), paint)
          paint.setColor(backend.Color(0, 0, 255, 1))
          canvas.drawRect(backend.XYWHRect(3, 0, 3, 1), paint)
          const texture: Image = source.makeImageSnapshot()
          try {
            const guid: string = '11111111111111111111111111111111'
            const result: Awaited<ReturnType<typeof CanvasRenderer.render>> =
              await CanvasRenderer.render(
                {
                  document: CanvasTsx.read(
                    `<Canvas name="测试">
<UIRect name={"窄框"} size={[5, 1, 0]} slicedPicGuid={"${guid}"} ${slice} />
</Canvas>`,
                  ),
                  viewport: { width: 5, height: 1 },
                  palette: new Map(),
                  fonts: [],
                  resources: [
                    {
                      guid,
                      sourceRelativePath: 'frame.png',
                      revision: 'frame',
                      kind: CanvasResourceKind.Image,
                      bytes: Option.getOrThrow(
                        Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG)),
                      ),
                      textureMaxSize: Option.none(),
                      imageSlices: {
                        slice: Option.none(),
                        legacySlice: Option.some(ImageSlice.values.parse(pixels)),
                      },
                    },
                  ],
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
                  width: 5,
                  height: 1,
                  colorType: backend.ColorType.RGBA_8888,
                  alphaType: backend.AlphaType.Unpremul,
                  colorSpace: backend.ColorSpace.SRGB,
                }),
                Uint8Array.from(expected),
              )
            } finally {
              image.delete()
            }
          } finally {
            texture.delete()
          }
        } finally {
          paint.delete()
          source.dispose()
        }
      },
    )

    test('有效字段采用白名单内的原值和默认值', (): void => {
      const empty: UIRawImageSchema = {
        name: '图片',
        guid: Option.none(),
        pos: Option.none(),
        legacyPos: Option.none(),
        size: Option.none(),
        parentAnchor: Option.none(),
        anchor: Option.none(),
        widthExtend: Option.none(),
        heightExtend: Option.none(),
        rot: Option.none(),
        color: Option.none(),
        shadowColor: Option.none(),
        shadewDistance: Option.none(),
        outlineColor: Option.none(),
        outlineDistance: Option.none(),
        fileGuid: Option.none(),
        softMaskGuid: Option.none(),
      }
      const input: UIRawImageSchema = { ...empty, fileGuid: Option.some('texture') }
      const defaults: UIRawImageSchema = {
        ...empty,
        fileGuid: Option.some('default'),
        rot: Option.some(5),
        softMaskGuid: Option.some('mask'),
      }
      const effective: UIRawImageSchema = CanvasFieldValues.resolve<CanvasComponentType.UIRawImage>(
        input,
        defaults,
        new Set(['fileGuid', 'rot']),
      )
      assert.deepEqual(effective, { ...input, rot: Option.some(5) })
      assert.deepEqual(input.rot, Option.none())
      assert.deepEqual(defaults.softMaskGuid, Option.some('mask'))
    })
  }
}
