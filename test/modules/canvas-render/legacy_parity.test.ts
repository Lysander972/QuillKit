import {
  LogicalGuidAsset,
  LogicalEntityKind,
  type LogicalEntitySnapshot,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { availableParallelism } from 'node:os'
import pino from 'pino'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { ArchivedCanvasPage } from '../canvas-render-support/ArchivedCanvasPage.ts'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { resolve } from 'node:path'
import { DOMParser, onErrorStopParsing } from '@xmldom/xmldom'
import type { Document, Element } from '@xmldom/xmldom'

import { Array as EffectArray, Option } from 'effect'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import {
  chromium,
  type Browser,
  type BrowserContext,
  type ConsoleMessage,
  type JSHandle,
  type Page,
  type Request,
  type Response,
  type Route,
} from 'playwright'
import { afterEach, aroundAll, beforeAll, describe, test, type TestContext } from 'vitest'
import { z } from 'zod'
import { CanvasConverter } from '@quillkit/host/canvas'
import type { CanvasDocument } from '@quillkit/host/canvas/model'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import {
  CanvasPreviewService,
  type CanvasPreviewPort,
} from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreview.ts'
import { CanvasRenderer } from '../../../src/toolkit/canvas/render/CanvasRenderer.ts'
import type {
  CanvasFont,
  CanvasRenderInput,
  CanvasResource,
} from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { CanvasPreviewFont } from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreviewInputs.ts'
import { extname } from 'node:path'
import { CanvasCorpusFixtures } from '../toolkit-file-support/CanvasCorpus.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { CanvasDocumentValidator } from '../../../src/toolkit/canvas/render/CanvasDocumentValidator.ts'
import {
  CpuCanvasLayout,
  type CanvasLayoutNode,
} from '../../../src/toolkit/canvas/render/CpuCanvasLayout.ts'
import type { CanvasColor, LayoutRect } from '../../../src/toolkit/canvas/render/CanvasTypesBase.ts'
import { CanvasResourceKind } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { ImageSlice, type ImageSlices } from '../../../src/toolkit/canvas/ImageSlice.ts'

interface RenderCase {
  readonly relativePath: string
  readonly name: string
  readonly source: () => CanvasDocument
}

interface ProjectAssets {
  readonly script: string
  readonly files: ReadonlyMap<string, string | Buffer>
  readonly palette: CanvasRenderInput['palette']
  readonly imageSlices: ReadonlyMap<string, ImageSlices>
}

interface LegacyColor {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

interface BrowserVerification {
  readonly stage: string
  readonly name: string
  readonly verify: (browser: Browser, backend: CanvasKit) => Promise<void>
}

interface CorpusContext {
  readonly browserContext: BrowserContext
  readonly page: Page
  readonly backend: CanvasKit
  readonly assets: ProjectAssets
}

enum TextureScalingCase {
  Raw = 'raw',
  Slice = 'slice',
  Webp = 'webp',
}

enum PixelComparison {
  Exact = 1000,
  BetweenVersions = 980,
}

export class LegacyParityTest {
  private static readonly origin: string = 'http://canvas-parity.test'
  private static readonly renderTimeout: number = 35_000
  private static readonly viewport: { readonly width: number; readonly height: number } = {
    width: 1080,
    height: 2160,
  }

  private static readonly font: Promise<CanvasRenderInput['fonts'][number]> =
    CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf')

  private constructor() {}

  static {
    test('像素门槛｜alpha 差异计入 98%，同版重绘仍须精确', async (): Promise<void> => {
      const backend: CanvasKit = await CpuTestBackend.initialize()
      const frames: Buffer[] = [0, 8, 9].map((opaquePixels: number): Buffer => {
        const width: number = 100
        const bytes: Uint8Array = new Uint8Array(width * 4)
        for (let pixel: number = 0; pixel < opaquePixels; pixel += 1) bytes[pixel * 4 + 3] = 255
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(
            backend.MakeImage(
              {
                width,
                height: 1,
                alphaType: backend.AlphaType.Premul,
                colorType: backend.ColorType.RGBA_8888,
                colorSpace: backend.ColorSpace.SRGB,
              },
              bytes,
              width * 4,
            ),
          ),
        )
        try {
          return Buffer.from(Option.getOrThrow(Option.fromNullishOr(image.encodeToBytes())))
        } finally {
          image.delete()
        }
      })
      const reference: Buffer = EffectArray.getUnsafe(frames, 0)
      const meetsThreshold: Buffer = EffectArray.getUnsafe(frames, 1)
      const missesThreshold: Buffer = EffectArray.getUnsafe(frames, 2)
      LegacyParityTest.comparePixels(
        backend,
        reference,
        meetsThreshold,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
      assert.throws((): void => {
        LegacyParityTest.comparePixels(
          backend,
          reference,
          missesThreshold,
          '旧版',
          '新版',
          PixelComparison.BetweenVersions,
        )
        // eslint-disable-next-line toolkit-test-regex/usage -- 同时核对实际像素比例和阈值，保留两值的顺序。
      }, /97\.7500%.*98%/)
      assert.throws((): void => {
        LegacyParityTest.comparePixels(backend, reference, meetsThreshold)
        // eslint-disable-next-line toolkit-test-regex/usage -- 同时核对实际像素比例和 100% 阈值，保留两值的顺序。
      }, /98\.0000%.*100%/)
    })

    test('布局｜现行与归档引擎的全量节点几何一致', async (): Promise<void> => {
      const engine: string = await readFile(
        'test/data/canvas-render/legacy/CanvasLayoutEngine.generated.js',
        'utf8',
      )
      const rect: z.ZodTuple<[z.ZodString, z.ZodArray<z.ZodNumber>]> = z.tuple([
        z.string(),
        z.array(z.number()),
      ])
      const evaluate: (root: Element) => unknown = z
        .custom<(root: Element) => unknown>(
          (value: unknown): boolean => typeof value === 'function',
        )
        .parse(
          runInNewContext(
            engine +
              `
              class LayoutElement {
                constructor(dom, parentElement) {
                  this.dom = dom;
                  this.parentElement = parentElement;
                  this.style = {};
                }
                get attributes() { return this.dom.attributes; }
                get tagName() { return this.dom.tagName; }
                getAttribute(name) { return this.dom.getAttribute(name); }
                hasAttribute(name) { return this.dom.hasAttribute(name); }
                matches(tag) { return this.tagName === tag; }
              }
              const Element = LayoutElement;
              const HTMLElement = LayoutElement;
              const layout = CanvasRuntime.特性一_布局计算_Renderer.getInstance();
              const arrange = CanvasRuntime.特性五_子元素排版_Renderer.getInstance();
              function visit(parent, parentLayout) {
                const children = Array.from(parent.elem.dom.children, dom => {
                  const elem = new LayoutElement(dom, parent.elem);
                  const node = CanvasRuntime.RuntimeNodeParser.collectDomNodeProps(elem);
                  node.elem = elem;
                  layout.render(node, node.constructor.DEFAULT);
                  CanvasRuntime.NodeRenderFlow.applyNodeLayout({ node, elem, layout: node.layout });
                  if ('layoutPadding' in node) arrange.render(node, node.constructor.DEFAULT);
                  return node;
                });
                CanvasRuntime.CanvasRenderPipeline.relayoutChildren(
                  { node: parent, layout: parentLayout }, children.map(node => node.elem)
                );
                return children.map(node => ({
                  node, children: visit(node, {
                    width: parseFloat(node.elem.style.width),
                    height: parseFloat(node.elem.style.height),
                  }),
                }));
              }
              function* geometry(tree) {
                for (const { node, children } of tree) {
                  const { left, top, width, height } = node.elem.style;
                  const { rot, transformOriginX, transformOriginY } = node.layout;
                  const { x, y } = node.resolvedLayoutSize;
                  yield [node.name, [
                    ...[left, top, width, height].map(parseFloat),
                    rot, transformOriginX, transformOriginY, x, y,
                  ]];
                  yield* geometry(children);
                }
              }
              root => {
                const elem = new LayoutElement(root, null);
                elem.style.width = root.getAttribute('width');
                elem.style.height = root.getAttribute('height');
                return Array.from(geometry(visit({ elem, layoutParams: null })));
              };
              `,
            {
              window: {},
              document: {
                documentElement: { dataset: {} },
                fonts: { load: (): Promise<never> => new Promise((): void => {}) },
              },
            },
          ),
        )
      const failures: Error[] = []
      for (const item of LegacyParityTest.corpusCases()) {
        try {
          const source: CanvasDocument = item.source()
          const parsed: Document = new DOMParser({ onError: onErrorStopParsing }).parseFromString(
            ArchivedCanvasPage.write(source, LegacyParityTest.viewport),
            'text/html',
          )
          const root: Element = EffectArray.getUnsafe(
            Array.from(parsed.getElementsByTagNameNS('*', 'MechCanvas')),
            0,
          )
          const expected: z.output<typeof rect>[] = z.array(rect).parse(evaluate(root))
          const actual: z.output<typeof rect>[] = []
          const nodes: CanvasLayoutNode[] = [
            ...CpuCanvasLayout.layout(
              CanvasDocumentValidator.validate(source),
              LegacyParityTest.viewport,
            ),
          ]
          while (nodes.length > 0) {
            const node: CanvasLayoutNode = EffectArray.getUnsafe(nodes, 0)
            const {
              left,
              top,
              width,
              height,
              rot,
              transformOriginX,
              transformOriginY,
            }: LayoutRect = node.layout
            actual.push([
              node.effective.name,
              [
                left,
                top,
                width,
                height,
                rot,
                transformOriginX,
                transformOriginY,
                node.resolvedLayoutSize.x,
                node.resolvedLayoutSize.y,
              ],
            ])
            nodes.splice(0, 1, ...node.children)
          }
          assert.equal(actual.length, expected.length)
          for (let index: number = 0; index < actual.length; index += 1) {
            const current: z.output<typeof rect> = EffectArray.getUnsafe(actual, index)
            const legacy: z.output<typeof rect> = EffectArray.getUnsafe(expected, index)
            assert.equal(current[0], legacy[0])
            assert.ok(
              current[1].every(
                (value: number, field: number): boolean =>
                  Math.abs(value - EffectArray.getUnsafe(legacy[1], field)) < 0.000001,
              ),
              `节点 ${String(index)} ${current[0]}：旧版 [${legacy[1].join(', ')}]，新版 [${current[1].join(', ')}]`,
            )
          }
        } catch (cause: unknown) {
          failures.push(new Error(item.name + '\n' + String(cause), { cause }))
        }
      }
      if (failures.length > 0) throw new AggregateError(failures, 'Canvas 全量几何对照失败')
    })

    describe('浏览器对照', (): void => {
      let sharedBrowser: Browser
      let sharedBackend: CanvasKit
      beforeAll(async (): Promise<() => Promise<void>> => {
        sharedBackend = await CpuTestBackend.initialize()
        sharedBrowser = await chromium.launch({
          headless: true,
          args: [
            '--disable-gpu-compositing',
            '--disable-gpu-rasterization',
            '--disable-accelerated-2d-canvas',
            '--disable-skia-runtime-opts',
            '--font-render-hinting=none',
            '--force-color-profile=srgb',
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--max-active-webgl-contexts=64',
            '--disable-field-trial-config',
            '--enable-features=CDPScreenshotNewSurface',
          ],
        })
        return async (): Promise<void> => sharedBrowser.close()
      })
      afterEach((): void => {
        assert.ok(
          sharedBrowser
            .contexts()
            .every((context: BrowserContext): boolean => context.pages().length === 1),
          'Canvas 用例结束时须保留项目共用页面',
        )
      })

      test('旧版页面绘制未完成时报告阶段并复用页面恢复', async (): Promise<void> => {
        const item: RenderCase = {
          relativePath: 'font-timeout.canvas',
          name: '字体未就绪',
          source: (): CanvasDocument =>
            CanvasTsx.read(
              '<Canvas name="字体未就绪"><UIRect name="背景" size={[64, 64, 0]} color={rgba(255,255,255,255)} /></Canvas>',
            ),
        }
        const browserContext: BrowserContext = await sharedBrowser.newContext({
          viewport: LegacyParityTest.viewport,
          deviceScaleFactor: 1,
        })
        const page: Page = await browserContext.newPage()
        const assets: ProjectAssets = {
          script:
            'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = {}; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
          files: new Map(),
          imageSlices: new Map(),
          get palette(): CanvasRenderInput['palette'] {
            assert.equal(page.isClosed(), false, '项目浏览器页面须在 CPU 出图期间保留')
            return new Map()
          },
        }
        const context: CorpusContext = {
          browserContext,
          page,
          backend: sharedBackend,
          assets,
        }
        try {
          await assert.rejects(
            LegacyParityTest.compareFrame(
              {
                ...context,
                assets: {
                  ...assets,
                  script:
                    assets.script +
                    'if (typeof document !== "undefined") Object.defineProperty(document.fonts, "load", { value: () => new Promise(() => {}) });',
                },
              },
              item,
              500,
            ),
            // eslint-disable-next-line toolkit-test-regex/usage -- 核对跨行超时诊断；等待时限是扣除页面加载后的剩余预算。
            /旧版初次绘制.*page\.waitForFunction: Timeout [\d.]+ms exceeded/s,
          )
          assert.equal(browserContext.pages().length, 1)
          await LegacyParityTest.compareFrame(context, item)
        } finally {
          await browserContext.close()
        }
      })

      for (const [project, corpus] of Map.groupBy(
        LegacyParityTest.corpusCases(),
        (item: RenderCase): string => EffectArray.getUnsafe(item.relativePath.split('/'), 3),
      )) {
        describe(`整页回归｜${project}`, (): void => {
          let context: CorpusContext
          aroundAll(async (runSuite: () => Promise<void>): Promise<void> => {
            await using workspace: Awaited<ReturnType<typeof CanvasCorpusFixtures.copyProject>> =
              await CanvasCorpusFixtures.copyProject(resolve('test/data/projects', project))
            const browserContext: BrowserContext = await sharedBrowser.newContext({
              viewport: LegacyParityTest.viewport,
              deviceScaleFactor: 1,
            })
            try {
              context = {
                browserContext,
                page: await browserContext.newPage(),
                backend: sharedBackend,
                assets: await LegacyParityTest.projectAssets(project, workspace.path),
              }
              await runSuite()
            } finally {
              await browserContext.close()
            }
          })
          for (const item of corpus)
            test(item.name, async ({ onTestFailed }: TestContext): Promise<void> => {
              const timeline: Map<string, number> = new Map()
              const started: number = performance.now()
              onTestFailed((): void => {
                const entries: string[] = Array.from(
                  timeline,
                  ([stage, time]: [string, number]): string =>
                    stage + ' ' + String(Math.round(time - started)) + 'ms',
                )
                console.error(item.name + '\n' + entries.join('\n'))
              })
              await LegacyParityTest.compareFrame(
                context,
                item,
                LegacyParityTest.renderTimeout,
                timeline,
              )
            })
        })
      }

      test.each<BrowserVerification>([
        {
          stage: '遮罩覆盖',
          name: '纹理透明洞、嵌套圆角及阴影模板保留实际覆盖',
          verify: LegacyParityTest.verifyStencilMask,
        },
        {
          stage: '边框光栅',
          name: '独立圆角内描边的完整 RGBA 一致',
          verify: (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyRoundedBorder(browser, backend, 'outline'),
        },
        {
          stage: '边框光栅',
          name: '全宽背景保留边缘覆盖；仅零宽描边填满内部',
          verify: LegacyParityTest.verifyViewportBackdrop,
        },
        {
          stage: '遮罩合成',
          name: '圆角血条与白色头像叠加后的完整 RGBA 一致',
          verify: (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyRoundedBorder(browser, backend, 'avatar'),
        },
        {
          stage: '图片乘色',
          name: '普通图片应用 GammaAlpha，九宫格与软遮罩保持线性乘色',
          verify: LegacyParityTest.verifyImageTint,
        },
        {
          stage: 'Spine 材质',
          name: '局部骨架的全帧 RGBA 保留图页的透明边缘',
          verify: LegacyParityTest.verifySpineTexture,
        },
        {
          stage: '纹理采样',
          name: '原图先直通采样，再应用 GammaAlpha',
          verify: (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyTextureScaling(browser, backend, TextureScalingCase.Raw),
        },
        {
          stage: '九宫格采样',
          name: '九宫格缩放透明边缘时保留线性覆盖率',
          verify: (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyTextureScaling(browser, backend, TextureScalingCase.Slice),
        },
        {
          stage: '纹理采样',
          name: 'WebP 两级缩小的完整 RGBA 一致',
          verify: (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyTextureScaling(browser, backend, TextureScalingCase.Webp),
        },
        {
          stage: '纹理采样',
          name: '两版冰雪边框缩小后保留边缘像素',
          verify: LegacyParityTest.verifyMinifiedIceFrame,
        },
        {
          stage: '纹理解码',
          name: '两版 WebP 原尺寸绘制的 RGBA 一致',
          verify: async (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyRankingTexture(browser, backend, 'raw'),
        },
        {
          stage: '九宫格采样',
          name: '两版压缩九宫格透明画布的 RGBA 一致',
          verify: async (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyRankingTexture(browser, backend, 'slice'),
        },
        {
          stage: '九宫格采样',
          name: '两版窄九宫格在小数边界的 RGBA 一致',
          verify: LegacyParityTest.verifyFractionalSlice,
        },
        {
          stage: '填充与裁剪',
          name: '两版填充贴图及滚动视口的完整 RGBA 一致',
          verify: async (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyFractionalSlice(browser, backend, 'filled'),
        },
        {
          stage: '九宫格采样',
          name: '两版九宫格分数位置的完整 RGBA 一致',
          verify: async (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyFractionalSlice(browser, backend, 'positioned'),
        },
        {
          stage: '控件合成',
          name: '两版压缩九宫格完整按钮 RGBA 一致',
          verify: async (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyRankingTexture(browser, backend, 'button'),
        },
        {
          stage: '控件合成',
          name: '两版压缩九宫格按钮乘色后 RGBA 一致',
          verify: async (browser: Browser, backend: CanvasKit): Promise<void> =>
            LegacyParityTest.verifyRankingTexture(browser, backend, 'button-layer'),
        },
        {
          stage: '文本排版',
          name: '两版 TextPro 行距按字号比例计算',
          verify: LegacyParityTest.verifyTextProLineSpacing,
        },
        {
          stage: '文本排版',
          name: '普通标签的固定字号向零取整，自动字号使用字体行高',
          verify: LegacyParityTest.verifyLabelFontSize,
        },
        {
          stage: '文本排版',
          name: '普通标签和 TextPro 按网格分配的尺寸适配字号',
          verify: LegacyParityTest.verifyGridTextSize,
        },
        {
          stage: '文本排版',
          name: '亚像素文本框宽度不会把自动字号降到下限',
          verify: LegacyParityTest.verifyFractionalTextSize,
        },
      ])('$stage｜$name', async ({ verify }: BrowserVerification): Promise<void> => {
        await verify(sharedBrowser, sharedBackend)
      })
    })
  }

  private static async verifyStencilMask(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const guid: string = 'a'.repeat(32)
    const pixels: Uint8Array = new Uint8Array(8 * 8 * 4)
    for (let row: number = 0; row < 8; row += 1)
      for (let column: number = 0; column < 4; column += 1)
        pixels.set([255, 255, 255, 128], (row * 8 + column) * 4)
    const texture: Image = Option.getOrThrow(
      Option.fromNullishOr(
        backend.MakeImage(
          {
            width: 8,
            height: 8,
            alphaType: backend.AlphaType.Unpremul,
            colorType: backend.ColorType.RGBA_8888,
            colorSpace: backend.ColorSpace.SRGB,
          },
          pixels,
          8 * 4,
        ),
      ),
    )
    let texturePng: Buffer
    try {
      texturePng = Buffer.from(
        Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG))),
      )
    } finally {
      texture.delete()
    }
    const anchor: string = 'anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"}'
    const red: string = 'color={rgba(255,0,0,255)}'
    const source: CanvasDocument = CanvasTsx.read(
      `<Canvas name="测试">
<UIRect name={"贴图"} ${anchor} size={[20, 20, 0]} mask={true} slicedPicGuid={"${guid}"} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]} slicedRectLB={[0, 0, 0]} slicedRectRT={[8, 8, 0]}>
<UIRect name={"贴图后代"} ${anchor} size={[20, 10, 0]} ${red} />
</UIRect>
<UIRect name={"有圆角的边框"} ${anchor} pos={[24, 0, 0]} size={[16, 16, 0]} radius={6} borderWidth={3} mask={true} color={rgba(0,0,255,255)}>
<UIRect name={"嵌套遮罩"} ${anchor} pos={[-2, -6, 0]} size={[20, 8, 0]} mask={true} color={rgba(0,255,0,64)}>
<UIRect name={"嵌套后代"} ${anchor} size={[20, 12, 0]} ${red} />
</UIRect>
</UIRect>
<UIRect name={"阴影写入模板"} ${anchor} pos={[26, -18, 0]} size={[4, 4, 0]} mask={true} shadowColor={rgba(0,0,255,128)} shadowDistance={[6, 0, 0]}>
<UIRect name={"阴影后代"} ${anchor} size={[11, 4, 0]} ${red} />
</UIRect>
<UIRect name={"悬空九宫格"} ${anchor} pos={[42, 0, 0]} size={[6, 12, 0]} slicedPicGuid={"${'b'.repeat(32)}"} slicedBorderLB={[2, 2, 0]} slicedBorderRT={[2, 2, 0]} slicedRectLB={[0, 0, 0]} slicedRectRT={[8, 8, 0]} />
<UIRect name={"窄边框"} ${anchor} pos={[10, -16, 0]} size={[4, 8, 0]} borderWidth={4} ${red} />
</Canvas>`,
    )
    const page: Page = await browser.newPage({
      viewport: { width: 48, height: 24 },
      deviceScaleFactor: 1,
    })
    try {
      const assets: ProjectAssets = {
        script:
          'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
          JSON.stringify({ [guid]: '/mask.png' }) +
          '; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
        files: new Map([['/mask.png', texturePng]]),
        palette: new Map(),
        imageSlices: new Map(),
      }
      const legacy: string = ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page))
      const current: CanvasDocument = source
      const differences: string[] = []
      for (const input of [legacy, current]) {
        const png: Buffer = await LegacyParityTest.render(backend, page, input, assets)
        const repeated: Buffer = await LegacyParityTest.render(backend, page, input, assets)
        LegacyParityTest.comparePixels(backend, png, repeated)
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          const info: Parameters<Image['readPixels']>[2] = {
            width: 1,
            height: 1,
            alphaType: backend.AlphaType.Unpremul,
            colorType: backend.ColorType.RGBA_8888,
            colorSpace: backend.ColorSpace.SRGB,
          }
          const samples: readonly (readonly [number, number, readonly number[]])[] = [
            [3, 5, [255, 0, 0, 255]],
            [16, 5, [0, 0, 0, 0]],
            [3, 15, [255, 255, 255, 128]],
            [16, 15, [0, 0, 0, 0]],
            [24, 0, [0, 0, 0, 0]],
            [25, 8, [255, 0, 0, 255]],
            [30, 8, [0, 0, 0, 0]],
            [22, 8, [0, 0, 0, 0]],
            [23, 8, [255, 0, 0, 255]],
            [32, 14, [255, 0, 0, 255]],
            [32, 15, [0, 0, 255, 191]],
            [38, 20, [0, 0, 0, 0]],
            [31, 20, [255, 0, 0, 255]],
            [34, 20, [255, 0, 0, 255]],
            [42, 0, [255, 255, 255, 255]],
            [45, 5, [255, 255, 255, 255]],
            [47, 11, [255, 255, 255, 255]],
            [12, 15, [255, 0, 0, 64]],
            [7, 22, [0, 0, 0, 0]],
            [8, 22, [0, 0, 0, 0]],
            [9, 22, [255, 0, 0, 64]],
            [12, 22, [255, 0, 0, 255]],
            [14, 22, [255, 0, 0, 64]],
            [15, 22, [0, 0, 0, 0]],
            [16, 22, [0, 0, 0, 0]],
          ]
          for (const [x, y, expected] of samples) {
            const pixel: Uint8Array | Float32Array = Option.getOrThrow(
              Option.fromNullishOr(image.readPixels(x, y, info)),
            )
            if (!expected.every((value: number, index: number): boolean => value === pixel[index]))
              differences.push(
                `${typeof input === 'string' ? '旧版' : '新版'}像素 (${String(x)}, ${String(y)})：[ ${pixel.join(', ')} ]，预期 [ ${expected.join(', ')} ]`,
              )
          }
        } finally {
          image.delete()
        }
      }
      assert.deepEqual(differences, [])
    } finally {
      await page.close()
    }
  }

  private static async verifyRoundedBorder(
    this: void,
    browser: Browser,
    backend: CanvasKit,
    mode: 'outline' | 'avatar',
  ): Promise<void> {
    const anchor: string = 'anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"}'
    const border: string =
      'size={[64, 64, 0]} radius={50} borderWidth={8} color={rgba(0,151,205,255)}'
    const node: string =
      mode === 'outline'
        ? `<UIRect name={"独立描边"} ${anchor} ${border} />`
        : `<UIRect name={"头像模板"} ${anchor} pos={[2, -2, 0]} size={[60, 60, 0]} radius={30} mask={true} color={rgba(0,0,0,255)}>
<UIRawImage name={"头像"} ${anchor} size={[60, 60, 0]} color={rgba(255,255,255,255)} />
<UIRect name={"血条"} ${border} />
</UIRect>`
    const source: CanvasDocument = CanvasTsx.read(`<Canvas name="测试">${node}</Canvas>`)
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = {}; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map(),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const page: Page = await browser.newPage({
      viewport: { width: 64, height: 64 },
      deviceScaleFactor: 1,
    })
    try {
      const legacy: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page)),
        assets,
      )
      const current: Buffer = await LegacyParityTest.render(backend, page, source, assets)
      LegacyParityTest.comparePixels(
        backend,
        legacy,
        current,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
    } finally {
      await page.close()
    }
  }

  private static async verifyViewportBackdrop(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const anchor: string = 'anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"}'
    const source: CanvasDocument = CanvasTsx.read(
      '<Canvas name="测试">' +
        '<UIRect name={"实心背景"} ' +
        anchor +
        ' size={[64, 24, 0]} borderWidth={0} color={rgba(255,255,255,64)} />' +
        '<UIRect name={"衰减边缘"} ' +
        anchor +
        ' pos={[0, -32, 0]} size={[64, 24, 0]} borderWidth={-1} color={rgba(255,255,255,64)} />' +
        '<UIButton name={"小数位置按钮"} ' +
        anchor +
        ' pos={[0.375, -58, 0]} size={[63.25, 6, 0]} borderWidth={-1} color={rgba(255,255,255,64)} />' +
        '</Canvas>',
    )
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = {}; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map(),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const page: Page = await browser.newPage({
      viewport: { width: 64, height: 64 },
      deviceScaleFactor: 1,
    })
    try {
      const legacy: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page)),
        assets,
      )
      const current: Buffer = await LegacyParityTest.render(backend, page, source, assets)
      const outputs: readonly (readonly [string, Buffer])[] = [
        ['旧版', legacy],
        ['新版', current],
      ]
      const samples: readonly (readonly [number, number, number])[] = [
        [0, 12, 48],
        [1, 12, 64],
        [0, 44, 16],
        [1, 44, 0],
        [0, 61, 24],
        [1, 61, 0],
        [63, 61, 24],
      ]
      for (const [version, png] of outputs) {
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          for (const [x, y, alpha] of samples) {
            assert.deepEqual(
              image.readPixels(x, y, {
                width: 1,
                height: 1,
                colorType: backend.ColorType.RGBA_8888,
                alphaType: backend.AlphaType.Unpremul,
                colorSpace: backend.ColorSpace.SRGB,
              }),
              alpha === 0 ? Uint8Array.of(0, 0, 0, 0) : Uint8Array.of(255, 255, 255, alpha),
              version + ' ' + String(x) + ',' + String(y),
            )
          }
        } finally {
          image.delete()
        }
      }
      LegacyParityTest.comparePixels(
        backend,
        legacy,
        current,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
    } finally {
      await page.close()
    }
  }

  private static async verifySpineTexture(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const atlasGuid: string = '1'.repeat(32)
    const skeletonGuid: string = '2'.repeat(32)
    const textureGuid: string = '3'.repeat(32)
    const texture: Image = Option.getOrThrow(
      Option.fromNullishOr(
        backend.MakeImage(
          {
            width: 2,
            height: 1,
            alphaType: backend.AlphaType.Unpremul,
            colorType: backend.ColorType.RGBA_8888,
            colorSpace: backend.ColorSpace.SRGB,
          },
          Uint8Array.of(255, 0, 0, 255, 0, 255, 0, 63),
          8,
        ),
      ),
    )
    let texturePng: Buffer
    try {
      texturePng = Buffer.from(
        Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG))),
      )
    } finally {
      texture.delete()
    }
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
        JSON.stringify({
          [atlasGuid]: '/sprite.atlas',
          [skeletonGuid]: '/sprite.json',
          [textureGuid]: '/sprite.png',
        }) +
        '; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map([
        [
          '/sprite.atlas',
          Buffer.from(
            [
              'sprite.png',
              'size: 2,1',
              'format: RGBA8888',
              'filter: Linear,Linear',
              'repeat: none',
              'sprite',
              '  rotate: false',
              '  xy: 0,0',
              '  size: 2,1',
              '  orig: 2,1',
              '  offset: 0,0',
              '  index: -1',
            ].join('\n'),
          ),
        ],
        [
          '/sprite.json',
          Buffer.from(
            JSON.stringify({
              skeleton: { spine: '3.8.99', width: 4, height: 2 },
              bones: [{ name: 'root' }],
              slots: [{ name: 'slot', bone: 'root', attachment: 'sprite' }],
              skins: [
                {
                  name: 'default',
                  attachments: { slot: { sprite: { width: 4, height: 2, x: 0.25 } } },
                },
              ],
              animations: { idle: {} },
            }),
          ),
        ],
        ['/sprite.png', texturePng],
      ]),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const document: (width: number, offset: number) => CanvasDocument = (
      width: number,
      offset: number,
    ): CanvasDocument =>
      CanvasTsx.read(
        `<Canvas name="Spine">
<UISpine name="骨架" size={[${String(width)}, 2, 1]} pos={[${String(offset)}, 0, 0]} parentAnchor={"MIDDLE_CENTER"} anchor={"MIDDLE_CENTER"} atlasGuid={"${atlasGuid}"} jsonGuid={"${skeletonGuid}"} pngGuids={["${textureGuid}"]} />
</Canvas>`,
      )
    const viewport: CanvasRenderInput['viewport'] = { width: 8, height: 8 }
    const page: Page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
    try {
      const legacy: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(document(4, 0), viewport),
        assets,
      )
      const current: Buffer = await LegacyParityTest.render(backend, page, document(4, 0), assets)
      LegacyParityTest.comparePixels(
        backend,
        legacy,
        current,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
      const image: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(current)),
      )
      try {
        assert.deepEqual(
          image.readPixels(2, 3, {
            width: 1,
            height: 1,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          }),
          Uint8Array.of(255, 0, 0, 255),
        )
      } finally {
        image.delete()
      }
      const translated: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(document(3, 0), viewport),
        assets,
      )
      LegacyParityTest.comparePixels(backend, current, translated, '新版', '旧版半像素节点')
      const shifted: Buffer = await LegacyParityTest.render(
        backend,
        page,
        document(3, 0.01),
        assets,
      )
      const shiftedImage: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(shifted)),
      )
      try {
        assert.deepEqual(
          shiftedImage.readPixels(3, 3, {
            width: 2,
            height: 2,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Premul,
            colorSpace: backend.ColorSpace.SRGB,
          }),
          Uint8Array.of(204, 28, 0, 232, 52, 84, 0, 136, 204, 28, 0, 232, 52, 84, 0, 136),
        )
      } finally {
        shiftedImage.delete()
      }
    } finally {
      await page.close()
    }
  }

  private static async verifyImageTint(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const guid: string = 'a'.repeat(32)
    const pixels: Uint8Array = new Uint8Array(4 * 4 * 4)
    for (let row: number = 0; row < 4; row += 1)
      for (let column: number = 0; column < 2; column += 1)
        pixels.set([255, 150, 50, 153], (row * 4 + column) * 4)
    const format: Pick<
      Parameters<Image['readPixels']>[2],
      'alphaType' | 'colorType' | 'colorSpace'
    > = {
      alphaType: backend.AlphaType.Unpremul,
      colorType: backend.ColorType.RGBA_8888,
      colorSpace: backend.ColorSpace.SRGB,
    }
    const texture: Image = Option.getOrThrow(
      Option.fromNullishOr(backend.MakeImage({ ...format, width: 4, height: 4 }, pixels, 16)),
    )
    let texturePng: Buffer
    try {
      texturePng = Buffer.from(
        Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG))),
      )
    } finally {
      texture.delete()
    }
    const attrs: string =
      'anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[4, 4, 0]} color={rgba(170,204,102,85)}'
    const source: CanvasDocument = CanvasTsx.read(
      `<Canvas name="测试">
<UIRawImage name={"原始图片"} ${attrs} fileGuid={"${guid}"} />
<UIRect name={"九宫格"} ${attrs} pos={[4, 0, 0]} slicedPicGuid={"${guid}"} slicedRectLB={[0, 0, 0]} slicedRectRT={[4, 4, 0]} slicedBorderLB={[1, 1, 0]} slicedBorderRT={[1, 1, 0]} />
<UIButton name={"默认颜色"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[4, 4, 0]} pos={[8, 0, 0]} slicedPicGuid={"${guid}"} slicedRectLB={[0, 0, 0]} slicedRectRT={[4, 4, 0]} slicedBorderLB={[1, 1, 0]} slicedBorderRT={[1, 1, 0]} />
<UIRawImage name={"视频占位"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[4, 4, 0]} pos={[12, 0, 0]} softMaskGuid={"${guid}"} />
<UIRawImage name={"空图片引用"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[4, 4, 0]} pos={[16, 0, 0]} fileGuid="" softMaskGuid={"${guid}"} />
<UIRawImage name={"软遮罩图片"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[4, 4, 0]} pos={[20, 0, 0]} fileGuid={"${guid}"} softMaskGuid={"${guid}"} />
</Canvas>`,
    )
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
        JSON.stringify({ [guid]: '/rgba.png' }) +
        '; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map([['/rgba.png', texturePng]]),
      palette: new Map(),
      imageSlices: new Map([
        [
          guid,
          { slice: Option.some([0.25, 0.25, 0.25, 0.25, 0, 0, 0, 0]), legacySlice: Option.none() },
        ],
      ]),
    }
    const viewport: CanvasRenderInput['viewport'] = { width: 24, height: 4 }
    const expected: Uint8Array = new Uint8Array(viewport.width * viewport.height * 4)
    for (let row: number = 0; row < 4; row += 1) {
      const start: number = row * viewport.width * 4
      for (const column of [0, 1]) expected.set([182, 109, 36, 7], start + column * 4)
      for (const column of [4, 5]) expected.set([170, 120, 20, 51], start + column * 4)
      for (const column of [8, 9]) expected.set([255, 150, 50, 153], start + column * 4)
      expected.fill(255, start + 12 * 4, start + 20 * 4)
      for (const column of [20, 21]) expected.set([255, 150, 50, 92], start + column * 4)
    }
    const page: Page = await browser.newPage({
      viewport,
      deviceScaleFactor: 1,
    })
    try {
      const legacy: string = ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page))
      const current: CanvasDocument = source
      const legacyPng: Buffer = await LegacyParityTest.render(backend, page, legacy, assets)
      const currentPng: Buffer = await LegacyParityTest.render(backend, page, current, assets)
      LegacyParityTest.comparePixels(
        backend,
        legacyPng,
        currentPng,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
      for (const [html, old, png] of [
        [legacy, true, legacyPng],
        [current, false, currentPng],
      ] satisfies readonly (readonly [string | CanvasDocument, boolean, Buffer])[]) {
        const repeated: Buffer = await LegacyParityTest.render(backend, page, html, assets)
        const version: string = old ? '旧版' : '新版'
        LegacyParityTest.comparePixels(backend, png, repeated, version, `${version}重绘`)
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          const actual: Uint8Array | Float32Array = Option.getOrThrow(
            Option.fromNullishOr(image.readPixels(0, 0, { ...format, ...viewport })),
          )
          assert.deepEqual(actual, expected, `${version}图片乘色和占位的完整 RGBA`)
        } finally {
          image.delete()
        }
      }
    } finally {
      await page.close()
    }
  }

  private static async verifyTextureScaling(
    this: void,
    browser: Browser,
    backend: CanvasKit,
    mode: TextureScalingCase,
  ): Promise<void> {
    const guid: string = 'a'.repeat(32)
    const assetUrl: string = mode === TextureScalingCase.Webp ? '/like.webp' : '/texture.png'
    const anchor: string = 'anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"}'
    const attributes: string =
      mode === TextureScalingCase.Slice
        ? `slicedPicGuid={"${guid}"} slicedRectLB={[0, 0, 0]} slicedRectRT={[2, 1, 0]} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]}`
        : `fileGuid={"${guid}"}`
    let textureBytes: Buffer
    if (mode === TextureScalingCase.Webp) {
      textureBytes = await readFile(
        'test/data/projects/颜色对对碰/图片/白色图标/btn_icon_energy.webp',
      )
    } else {
      const texture: Image = Option.getOrThrow(
        Option.fromNullishOr(
          backend.MakeImage(
            {
              width: 2,
              height: 1,
              alphaType: backend.AlphaType.Unpremul,
              colorType: backend.ColorType.RGBA_8888,
              colorSpace: backend.ColorSpace.SRGB,
            },
            Uint8Array.of(0, 0, 0, 0, 255, 255, 255, 255),
            8,
          ),
        ),
      )
      try {
        textureBytes = Buffer.from(
          Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG))),
        )
      } finally {
        texture.delete()
      }
    }
    const tag: string = mode === TextureScalingCase.Slice ? 'UIRect' : 'UIRawImage'
    const nodes: string =
      mode === TextureScalingCase.Webp
        ? `<UIRawImage name={"两级缩小"} ${anchor} size={[36, 36, 0]} ${attributes} />`
        : `<${tag} name={"缩小"} ${anchor} size={[1, 1, 0]} ${attributes} />
<${tag} name={"放大"} ${anchor} size={[6, 1, 0]} pos={[0, -1, 0]} ${attributes} />`
    const source: CanvasDocument = CanvasTsx.read(
      `<Canvas name="测试">
${nodes}
</Canvas>`,
    )
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
        JSON.stringify({ [guid]: assetUrl }) +
        '; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      palette: new Map(),
      imageSlices: new Map(),
      files: new Map([[assetUrl, textureBytes]]),
    }
    const page: Page = await browser.newPage({
      viewport:
        mode === TextureScalingCase.Webp ? { width: 36, height: 36 } : { width: 6, height: 2 },
      deviceScaleFactor: 1,
    })
    try {
      const legacy: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page)),
        assets,
      )
      const current: Buffer = await LegacyParityTest.render(backend, page, source, assets)
      if (mode !== TextureScalingCase.Webp) {
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(current)),
        )
        try {
          const alpha: number = 255 * (mode === TextureScalingCase.Raw ? 0.5 ** 2.2 : 0.5)
          const rgb: number = Math.round(0.5 * alpha)
          assert.deepEqual(
            image.readPixels(0, 0, {
              width: 1,
              height: 1,
              alphaType: backend.AlphaType.Premul,
              colorType: backend.ColorType.RGBA_8888,
              colorSpace: backend.ColorSpace.SRGB,
            }),
            Uint8Array.of(rgb, rgb, rgb, Math.round(alpha)),
            '缩到单像素时，应在两端中点取样，再应用材质并预乘',
          )
        } finally {
          image.delete()
        }
      }
      LegacyParityTest.comparePixels(
        backend,
        legacy,
        current,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
    } finally {
      await page.close()
    }
  }

  private static async verifyMinifiedIceFrame(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const guid: string = 'a'.repeat(32)
    const source: CanvasDocument = CanvasTsx.read(
      `<Canvas name="测试">
<UIRect name={"冰雪边框"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[1080, 2160, 0]} slicedPicGuid={"${guid}"} slicedRectLB={[0, 0, 0]} slicedRectRT={[7075, 7079, 0]} slicedBorderLB={[0, 0, 0]} slicedBorderRT={[0, 0, 0]} />
</Canvas>`,
    )
    const texturePng: Buffer = await readFile(
      'test/data/projects/水果切切切/图片/贴图/雪花冬天冰雪边框元素_爱给网_aigei_com.png',
    )
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
        JSON.stringify({ [guid]: '/ice-frame.png' }) +
        '; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map([['/ice-frame.png', texturePng]]),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const page: Page = await browser.newPage({
      viewport: { width: 584, height: 28 },
      deviceScaleFactor: 1,
    })
    try {
      const legacy: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page)),
        assets,
      )
      const current: Buffer = await LegacyParityTest.render(backend, page, source, assets)
      LegacyParityTest.comparePixels(
        backend,
        legacy,
        current,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
    } finally {
      await page.close()
    }
  }

  private static async verifyFractionalSlice(
    this: void,
    browser: Browser,
    backend: CanvasKit,
    mode: 'sliced' | 'filled' | 'positioned' = 'sliced',
  ): Promise<void> {
    const guid: string = 'a'.repeat(32)
    const texture: Image = Option.getOrThrow(
      Option.fromNullishOr(
        backend.MakeImage(
          {
            width: 6,
            height: 1,
            alphaType: backend.AlphaType.Opaque,
            colorType: backend.ColorType.RGBA_8888,
            colorSpace: backend.ColorSpace.SRGB,
          },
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
          ),
          24,
        ),
      ),
    )
    let png: Buffer
    try {
      png = Buffer.from(
        Option.getOrThrow(Option.fromNullishOr(texture.encodeToBytes(backend.ImageFormat.PNG))),
      )
    } finally {
      texture.delete()
    }
    const slice: string = `slicedPicGuid={"${guid}"} slicedRectLB={[0, 0, 0]} slicedRectRT={[6, 1, 0]} slicedBorderLB={[3, 0, 0]} slicedBorderRT={[3, 0, 0]}`
    const node: string =
      mode === 'filled'
        ? `<ScrollRect name={"填充视口"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[4, 1, 0]} ${slice} fillMethod={"HORIZONTAL"} fillAmount={0.5}>
<UIRect name={"内容"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[3, 0, 0]} size={[2, 1, 0]} color={rgba(0,255,0,255)} />
</ScrollRect>
<ScrollRect name={"禁用两轴"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[8, 0, 0]} size={[48, 32, 0]} color={rgba(0,0,0,0)} scrollHorizontal={false} scrollVertical={false}>
<UIRect name={"溢出内容"} anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} pos={[44, -24, 0]} size={[8, 8, 0]} color={rgba(0,255,0,255)} />
</ScrollRect>`
        : mode === 'positioned'
          ? `<UIRect name={"分数位置"} pos={[0.3125, 0, 0]} size={[5, 1, 0]} ${slice} />`
          : `<UIRect name={"窄框"} size={[5, 1, 0]} ${slice} />`
    const viewport: { readonly width: number; readonly height: number } =
      mode === 'filled' ? { width: 60, height: 32 } : { width: 5, height: 1 }
    const document: CanvasDocument = CanvasTsx.read(
      `<Canvas name="测试">
${node}
</Canvas>`,
    )
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
        JSON.stringify({ [guid]: '/slice.png' }) +
        '; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map([['/slice.png', png]]),
      palette: new Map(),
      imageSlices: new Map([
        [guid, { slice: Option.some([0.5, 0.5, 0, 0, 0, 0, 0, 0]), legacySlice: Option.none() }],
      ]),
    }
    const page: Page = await browser.newPage({
      viewport,
      deviceScaleFactor: 1,
    })
    try {
      const legacy: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(document, viewport),
        assets,
      )
      const current: Buffer = await LegacyParityTest.render(backend, page, document, assets)
      LegacyParityTest.comparePixels(
        backend,
        legacy,
        current,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
    } finally {
      await page.close()
    }
  }

  private static async verifyRankingTexture(
    this: void,
    browser: Browser,
    backend: CanvasKit,
    mode: 'raw' | 'slice' | 'button-layer' | 'button',
  ): Promise<void> {
    const guid: string = 'a'.repeat(32)
    const width: number = mode === 'raw' ? 180 : 300
    const height: number = mode === 'raw' ? 111 : 90
    const anchor: string = `anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} size={[${String(width)}, ${String(height)}, 0]}`
    const slice: string = `name="排行榜" ${anchor} slicedPicGuid="${guid}" slicedRectLB={[0, 0, 0]} slicedRectRT={[180, 111, 0]} slicedBorderLB={[90, 55, 0]} slicedBorderRT={[90, 55, 0]}`
    const nodes: string =
      mode === 'raw'
        ? `<UIRawImage name={"原始贴图"} ${anchor} fileGuid={"${guid}"} />`
        : mode === 'slice'
          ? `<UIRect ${slice} />`
          : (mode === 'button'
              ? `<UIRect name={"底色"} ${anchor} color={rgba(255,255,255,255)} />`
              : '') + `<UIButton ${slice} />`
    const source: CanvasDocument = CanvasTsx.read(
      `<Canvas name="测试">
${nodes}
</Canvas>`,
    )
    const texture: Buffer = await readFile(
      'test/data/projects/水果切切切/图片/按钮/btn_rectangle_01_n_gray.webp',
    )
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
        JSON.stringify({ [guid]: '/ranking.webp' }) +
        '; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map([['/ranking.webp', texture]]),
      palette: new Map(),
      imageSlices: new Map([
        [
          guid,
          {
            slice: Option.some([0.5, 0.5, 55 / 111, 55 / 111, 0, 0, 0, 0]),
            legacySlice: Option.none(),
          },
        ],
      ]),
    }
    const page: Page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
    })
    try {
      const oldImage: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page)),
        assets,
      )
      const newImage: Buffer = await LegacyParityTest.render(backend, page, source, assets)
      LegacyParityTest.comparePixels(
        backend,
        oldImage,
        newImage,
        '旧版',
        '新版',
        PixelComparison.BetweenVersions,
      )
    } finally {
      await page.close()
    }
  }

  private static async verifyLabelFontSize(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const page: Page = await browser.newPage({ viewport: { width: 240, height: 80 } })
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = {}; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map(),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const viewport: CanvasRenderInput['viewport'] = LegacyParityTest.viewportOf(page)
    try {
      for (const archived of [true, false]) {
        const renders: Buffer[] = []
        for (const size of [37, 37.875, 38]) {
          const source: CanvasDocument = CanvasTsx.read(
            `<Canvas name="字号"><UILabel name="文本" text="MMMMM" size={[240, 80, 0]} fontSize={${String(size)}} boolBestFit={false} /></Canvas>`,
          )
          renders.push(
            await LegacyParityTest.render(
              backend,
              page,
              archived ? ArchivedCanvasPage.write(source, viewport) : source,
              assets,
            ),
          )
        }
        const native: Buffer = EffectArray.getUnsafe(renders, 0)
        const fractional: Buffer = EffectArray.getUnsafe(renders, 1)
        const nextInteger: Buffer = EffectArray.getUnsafe(renders, 2)
        LegacyParityTest.comparePixels(backend, native, fractional, '37', '37.875')
        assert.notDeepEqual(native, nextInteger, '字号跨过整数时实际改变字形')
        const lineHeightCases: readonly (readonly [number, number])[] = [
          [1, 35],
          [1.5, 23],
        ]
        for (const [spacing, expected] of lineHeightCases) {
          const render: (size: number, fit: boolean) => Promise<Buffer> = (
            size: number,
            fit: boolean,
          ): Promise<Buffer> => {
            const source: CanvasDocument = CanvasTsx.read(
              `<Canvas name="字体行高"><UILabel name="标签" text="GM" size={[99, 48, 0]} fontSize={${String(size)}} boolBestFit={${String(fit)}} lineSpacing={${String(spacing)}} /></Canvas>`,
            )
            return LegacyParityTest.render(
              backend,
              page,
              archived ? ArchivedCanvasPage.write(source, viewport) : source,
              assets,
            )
          }
          const automatic: Buffer = await render(32, true)
          const fixed: Buffer = await render(expected, false)
          LegacyParityTest.comparePixels(backend, fixed, automatic, '固定字号', '自动字号')
          assert.notDeepEqual(fixed, await render(expected - 1, false), '固定字号应区分相邻字形')
        }
      }
    } finally {
      await page.close()
    }
  }

  private static async verifyTextProLineSpacing(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const fields: string =
      'anchor={"UPPER_LEFT"} parentAnchor={"UPPER_LEFT"} alignment={"UPPER_LEFT"} size={[40, 80, 0]} fontSize={20} boolBestFit={false} color={rgba(255,255,255,255)} text={"H\\\\nH"}'
    const source: CanvasDocument = CanvasTsx.read(
      `<Canvas name="测试">
<TextPro name={"加大行距"} ${fields} lineSpacing={6} />
<TextPro name={"收紧行距"} ${fields} pos={[40, 0, 0]} lineSpacing={-4} />
</Canvas>`,
    )
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = {}; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map(),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const page: Page = await browser.newPage({
      viewport: { width: 80, height: 80 },
      deviceScaleFactor: 1,
    })
    try {
      for (const input of [
        ArchivedCanvasPage.write(source, LegacyParityTest.viewportOf(page)),
        source,
      ]) {
        const png: Buffer = await LegacyParityTest.render(backend, page, input, assets)
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(png)),
        )
        try {
          for (const [x, expected] of [
            [0, 21],
            [40, 19],
          ] satisfies readonly (readonly [number, number])[]) {
            const pixels: Uint8Array | Float32Array = Option.getOrThrow(
              Option.fromNullishOr(
                image.readPixels(x, 0, {
                  width: 40,
                  height: 80,
                  alphaType: backend.AlphaType.Unpremul,
                  colorType: backend.ColorType.RGBA_8888,
                  colorSpace: backend.ColorSpace.SRGB,
                }),
              ),
            )
            const starts: number[] = []
            let previous: boolean = false
            for (let row: number = 0; row < 80; row += 1) {
              const visible: boolean = pixels
                .subarray(row * 160, (row + 1) * 160)
                .some((value: number, index: number): boolean => index % 4 === 3 && value > 0)
              if (visible && !previous) starts.push(row)
              previous = visible
            }
            const version: string = typeof input === 'string' ? '旧版' : '新版'
            assert.equal(starts.length, 2, `${version}应绘制两行：${starts.join(', ')}`)
            assert.equal(
              EffectArray.getUnsafe(starts, 1) - EffectArray.getUnsafe(starts, 0),
              expected,
              `${version} TextPro 两行间距`,
            )
          }
        } finally {
          image.delete()
        }
      }
    } finally {
      await page.close()
    }
  }

  private static async verifyFractionalTextSize(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = {}; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map(),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const viewport: CanvasRenderInput['viewport'] = { width: 120, height: 56 }
    const page: Page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
    try {
      const document: (width: number) => CanvasDocument = (width: number): CanvasDocument =>
        CanvasTsx.read(
          `<Canvas name="文字">
<UILabel name="自动字号" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" alignment="UPPER_LEFT" size={[${String(width)}, 48, 0]} text="GM" boolBestFit={true} />
</Canvas>`,
        )
      const whole: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(document(99), viewport),
        assets,
      )
      const fractional: Buffer = await LegacyParityTest.render(
        backend,
        page,
        ArchivedCanvasPage.write(document(98.99999737739563), viewport),
        assets,
      )
      LegacyParityTest.comparePixels(backend, whole, fractional, '整数宽度', '亚像素宽度')
    } finally {
      await page.close()
    }
  }

  private static async verifyGridTextSize(
    this: void,
    browser: Browser,
    backend: CanvasKit,
  ): Promise<void> {
    const assets: ProjectAssets = {
      script:
        'window.CANVAS_PREVIEW_MODE = "standalone"; window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = {}; window.CANVAS_TEXTURE_MAX_SIZES = {}; window.CANVAS_PALETTE = {};',
      files: new Map(),
      palette: new Map(),
      imageSlices: new Map(),
    }
    const viewport: CanvasRenderInput['viewport'] = { width: 96, height: 48 }
    const page: Page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
    try {
      for (const type of ['UILabel', 'TextPro']) {
        const grid: CanvasDocument = CanvasTsx.read(
          `<Canvas name="文字">
<UIRect name={"网格"} size={[96, 48, 0]} color={rgba(0,0,0,0)} layoutPadding={[0, 0, 0]} cellSize={[96, 48, 0]} layoutSpacing={[0, 0, 0]}>
<${type} name={"自动字号"} size={[12, 12, 0]} text={"Grid"} boolBestFit={true} />
</UIRect>
</Canvas>`,
        )
        const direct: CanvasDocument = CanvasTsx.read(
          `<Canvas name="文字"><${type} name={"自动字号"} size={[96, 48, 0]} text={"Grid"} boolBestFit={true} /></Canvas>`,
        )
        for (const [reference, arranged] of [
          [ArchivedCanvasPage.write(direct, viewport), ArchivedCanvasPage.write(grid, viewport)],
          [direct, grid],
        ] satisfies readonly (readonly [string | CanvasDocument, string | CanvasDocument])[]) {
          LegacyParityTest.comparePixels(
            backend,
            await LegacyParityTest.render(backend, page, reference, assets),
            await LegacyParityTest.render(backend, page, arranged, assets),
            `${type} 直接布局`,
            `${type} 网格布局`,
          )
        }
      }
    } finally {
      await page.close()
    }
  }

  private static async compareFrame(
    this: void,
    { page, backend, assets }: CorpusContext,
    item: RenderCase,
    renderTimeout: number = LegacyParityTest.renderTimeout,
    timeline: Map<string, number> = new Map(),
  ): Promise<void> {
    timeline.set('读取布局', performance.now())
    const source: CanvasDocument = item.source()
    const oldHtml: string = ArchivedCanvasPage.write(source, LegacyParityTest.viewport)
    timeline.set('复用项目浏览器页面', performance.now())
    const [expectedResult, actualResult]: readonly [
      PromiseSettledResult<Buffer>,
      PromiseSettledResult<Buffer>,
    ] = await Promise.allSettled([
      LegacyParityTest.render(backend, page, oldHtml, assets, renderTimeout, timeline),
      LegacyParityTest.renderCurrent(backend, LegacyParityTest.viewport, source, assets),
    ])
    timeline.set('旧版与新版并行出图完成', performance.now())
    const failures: string[] = []
    if (expectedResult.status === 'rejected')
      failures.push('旧版：' + String(expectedResult.reason))
    if (actualResult.status === 'rejected') failures.push('新版：' + String(actualResult.reason))
    if (expectedResult.status === 'rejected' || actualResult.status === 'rejected')
      throw new Error(['Canvas 旧版与新版并行出图失败', ...failures].join('\n'))
    timeline.set('比较完整 RGBA', performance.now())
    LegacyParityTest.comparePixels(
      backend,
      expectedResult.value,
      actualResult.value,
      '旧版',
      '新版',
      PixelComparison.BetweenVersions,
    )
  }

  private static corpusCases(): readonly RenderCase[] {
    return [
      ...CanvasCorpusFixtures.binaryCanvasFixtures().map(
        (
          fixture: ReturnType<typeof CanvasCorpusFixtures.binaryCanvasFixtures>[number],
        ): RenderCase => ({
          relativePath: fixture.relativePath,
          name: fixture.relativePath,
          source: (): CanvasDocument => CanvasConverter.fromBinary(fixture.bytes),
        }),
      ),
      ...CanvasCorpusFixtures.inlineCanvasFixtures().map(
        (
          fixture: ReturnType<typeof CanvasCorpusFixtures.inlineCanvasFixtures>[number],
        ): RenderCase => ({
          relativePath: fixture.relativePath,
          name: fixture.relativePath + '#' + String(fixture.occurrence),
          source: (): CanvasDocument => CanvasConverter.fromInline(fixture.text),
        }),
      ),
    ]
  }

  private static async projectAssets(name: string, fullPath: string): Promise<ProjectAssets> {
    return (async (): Promise<ProjectAssets> => {
      const files: ProjectFiles = ProjectFiles.open(
        await PlatformFiles.open(fullPath, availableParallelism()),
      )
      await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
      const snapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
      await using preview: CanvasPreviewService = await CanvasPreviewService.open(
        entities,
        pino({ enabled: false }),
      )
      const routes: Map<string, string> = new Map()
      const urls: Record<string, string> = {}
      const sizes: Record<string, number> = {}
      const projectPrefix: string = '/asset/' + encodeURIComponent(name) + '/'
      const entries: { guid: string; imageSlices: ImageSlices }[] = []
      for (const asset of snapshot.entities) {
        if (!(
          asset instanceof LogicalGuidAsset &&
          asset.kind === LogicalEntityKind.Resource &&
          ['.png', '.jpg', '.jpeg', '.webp', '.atlas', '.skel', '.json'].includes(
            extname(asset.primaryRelativePath).toLocaleLowerCase('en-US'),
          )
        ))
          continue
        const textureMaxSize: Option.Option<number> = entities
          .canvasResourcesFor(snapshot)
          .resource(asset).textureMaxSize
        const relativePath: string = asset.primaryRelativePath
        const guid: string = asset.guid
        entries.push({ guid, imageSlices: asset.imageSlices })
        const url: string =
          projectPrefix + relativePath.split('/').map(encodeURIComponent).join('/')
        urls[guid] = url
        routes.set(url, resolve(fullPath, relativePath))
        if (Option.isSome(textureMaxSize)) sizes[guid] = textureMaxSize.value
      }
      const palette: Awaited<ReturnType<CanvasPreviewPort['palette']>> = await preview.palette(
        snapshot,
        Option.none(),
      )
      return {
        script:
          'window.CANVAS_PREVIEW_MODE = "standalone";\n' +
          'window.CANVAS_STANDALONE_GUID_RESOURCE_URLS = ' +
          JSON.stringify(urls) +
          ';\n' +
          'window.CANVAS_TEXTURE_MAX_SIZES = ' +
          JSON.stringify(sizes) +
          ';\n' +
          'window.CANVAS_PALETTE = ' +
          JSON.stringify(
            Object.fromEntries(
              [...palette.colors].map(
                ([name, { r, g, b, a }]: [string, CanvasColor]): [string, LegacyColor] => [
                  name,
                  {
                    r: Math.round(Math.fround(r * 255)),
                    g: Math.round(Math.fround(g * 255)),
                    b: Math.round(Math.fround(b * 255)),
                    a: Math.round(Math.fround(a * 255)),
                  },
                ],
              ),
            ),
          ) +
          ';',
        files: routes,
        palette: palette.colors,
        imageSlices: new Map(
          entries.map(
            (entry: {
              readonly guid: string
              readonly imageSlices: ImageSlices
            }): [string, ImageSlices] => [entry.guid, entry.imageSlices],
          ),
        ),
      }
    })()
  }

  private static viewportOf(page: Page): CanvasRenderInput['viewport'] {
    return Option.getOrThrow(Option.fromNullOr(page.viewportSize()))
  }

  private static async renderCurrent(
    backend: CanvasKit,
    viewport: CanvasRenderInput['viewport'],
    input: CanvasDocument,
    assets: ProjectAssets,
  ): Promise<Buffer> {
    const window: Record<string, unknown> = {}
    runInNewContext(assets.script, { window })
    const generated: {
      CANVAS_STANDALONE_GUID_RESOURCE_URLS: Record<string, string>
      CANVAS_TEXTURE_MAX_SIZES: Record<string, number>
    } = z
      .object({
        CANVAS_STANDALONE_GUID_RESOURCE_URLS: z.record(z.string(), z.string()),
        CANVAS_TEXTURE_MAX_SIZES: z.record(z.string(), z.number()),
      })
      .parse(window)
    const referenced: ReadonlySet<string> = new Set(input.resourceGuids())
    const resources: CanvasRenderInput['resources'] = await Promise.all(
      Object.entries(generated.CANVAS_STANDALONE_GUID_RESOURCE_URLS)
        .filter(([guid]: [string, string]): boolean => referenced.has(guid))
        .map(async ([guid, url]: [string, string]): Promise<CanvasResource> => {
          const file: NonNullable<ReturnType<ProjectAssets['files']['get']>> = Option.getOrThrow(
            Option.fromUndefinedOr(assets.files.get(url)),
          )
          const extension: string = extname(url).toLowerCase()
          const kind: CanvasResourceKind =
            extension === '.atlas'
              ? CanvasResourceKind.SpineAtlas
              : extension === '.skel'
                ? CanvasResourceKind.SpineBinary
                : extension === '.json'
                  ? CanvasResourceKind.SpineJson
                  : CanvasResourceKind.Image
          return {
            guid,
            kind,
            sourceRelativePath: url.slice(1),
            revision: guid,
            bytes: typeof file === 'string' ? await readFile(file) : file,
            textureMaxSize: Option.fromUndefinedOr(generated.CANVAS_TEXTURE_MAX_SIZES[guid]),
            imageSlices: Option.getOrElse(
              Option.fromUndefinedOr(assets.imageSlices.get(guid)),
              ImageSlice.empty,
            ),
          }
        }),
    )
    const font: CanvasFont = await LegacyParityTest.font
    const png: Awaited<ReturnType<typeof CanvasRenderer.render>> = await CanvasRenderer.render(
      {
        document: input,
        viewport,
        resources,
        fonts: [font],
        timeSeconds: 0,
        palette: assets.palette,
      },
      backend,
    )
    return Buffer.from(png.png)
  }

  private static async render(
    backend: CanvasKit,
    page: Page,
    input: string | CanvasDocument,
    assets: ProjectAssets,
    renderTimeout: number = LegacyParityTest.renderTimeout,
    timeline: Map<string, number> = new Map(),
  ): Promise<Buffer> {
    if (typeof input !== 'string')
      return LegacyParityTest.renderCurrent(
        backend,
        LegacyParityTest.viewportOf(page),
        input,
        assets,
      )
    const errors: string[] = []
    const requestErrors: string[] = []
    const warnings: Set<string> = new Set()
    const message: (entry: ConsoleMessage) => void = (entry: ConsoleMessage): void => {
      if (entry.type() === 'error' && entry.text().startsWith('[canvasPreviewError]'))
        errors.push(entry.text())
      if (entry.type() === 'warning') warnings.add(entry.text())
    }
    const pageError: (cause: Error) => void = (cause: Error): void => {
      errors.push(cause.message)
    }
    const requestFailed: (request: Request) => void = (request: Request): void => {
      const { errorText }: NonNullable<ReturnType<Request['failure']>> = Option.getOrThrow(
        Option.fromNullOr(request.failure()),
      )
      requestErrors.push(`${errorText} ${request.url()}`)
    }
    const responseReceived: (response: Response) => void = (response: Response): void => {
      if (response.status() >= 400)
        requestErrors.push(`HTTP ${String(response.status())} ${response.url()}`)
    }
    const staticFiles: ReadonlyMap<string, string | Buffer> = new Map([
      ['/font.ttf', 'res/fonts/Alibaba-Puhui_Medium.ttf'],
      ['/pixi.js', 'test/data/canvas-render/legacy/third-party.pixi.min.js'],
      ['/spine.js', 'test/data/canvas-render/legacy/third-party.pixi-spine-3.8.js'],
      ['/engine.js', 'test/data/canvas-render/legacy/CanvasLayoutEngine.generated.js'],
      ...assets.files,
    ])
    const glob: string = LegacyParityTest.origin + '/**'
    const respond: (route: Route) => Promise<void> = async (route: Route): Promise<void> => {
      const pathname: string = new URL(route.request().url()).pathname
      if (pathname === '/index.html')
        return route.fulfill({ contentType: 'text/html', body: input })
      if (pathname === '/inputs.js')
        return route.fulfill({
          contentType: 'text/javascript',
          body:
            assets.script +
            '\nconst frame = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = callback => frame(() => callback(0));',
        })
      if (pathname === '/legacy.css') {
        const css: string = await readFile('test/data/canvas-render/legacy/canvas-view.css', 'utf8')
        return route.fulfill({
          contentType: 'text/css',
          body:
            css +
            '\n@font-face{font-family:ToolkitAlibabaPuHuiTiMedium;src:url(/font.ttf)}html,body,MechCanvas.viewport{background:transparent}',
        })
      }
      const asset: Option.Option<string | Buffer> = Option.fromUndefinedOr(
        staticFiles.get(pathname),
      )
      if (Option.isSome(asset))
        return typeof asset.value === 'string'
          ? route.fulfill({ path: asset.value })
          : route.fulfill({ contentType: 'image/png', body: asset.value })
      return route.fulfill({ status: 404 })
    }
    timeline.set('注册旧版页面路由', performance.now())
    await page.route(glob, respond)
    page.on('console', message)
    page.on('pageerror', pageError)
    page.on('requestfailed', requestFailed)
    page.on('response', responseReceived)
    const started: number = performance.now()
    let stage: string = '旧版页面加载'
    let stageStarted: number = started
    try {
      timeline.set(stage, stageStarted)
      await page.goto(LegacyParityTest.origin + '/index.html', {
        waitUntil: 'domcontentloaded',
        timeout: Math.min(renderTimeout, 10_000),
      })
      stage = '旧版初次绘制'
      stageStarted = performance.now()
      timeline.set(stage, stageStarted)
      const completed: JSHandle<boolean> = await page.waitForFunction(
        'window.CanvasLayoutEngine.initialRender.then(() => true)',
        undefined,
        { timeout: Math.max(1, renderTimeout - (performance.now() - started)) },
      )
      await completed.dispose()
      assert.equal(errors.length, 0, '浏览器报告渲染错误')
      stage = '旧版截图'
      stageStarted = performance.now()
      timeline.set(stage, stageStarted)
      return await page.screenshot({
        type: 'png',
        omitBackground: true,
        timeout: Math.max(1, renderTimeout - (performance.now() - started)),
      })
    } catch (cause: unknown) {
      const ended: number = performance.now()
      throw new Error(
        [
          `${stage}耗时 ${String(Math.round(ended - stageStarted))}ms，页面累计 ${String(Math.round(ended - started))}ms`,
          String(cause),
          ...new Set(errors),
          ...new Set(requestErrors),
          ...warnings,
        ].join('\n'),
        { cause },
      )
    } finally {
      timeline.set('移除旧版页面路由', performance.now())
      page.off('pageerror', pageError)
      page.off('console', message)
      page.off('requestfailed', requestFailed)
      page.off('response', responseReceived)
      await page.unroute(glob, respond)
      timeline.set('旧版页面路由已移除', performance.now())
    }
  }

  private static comparePixels(
    backend: CanvasKit,
    expected: Buffer,
    actual: Buffer,
    referenceName: string = '旧版',
    resultName: string = '新版',
    comparison: PixelComparison = PixelComparison.Exact,
  ): void {
    if (expected.equals(actual)) return
    const expectedImage: Image = Option.getOrThrow(
      Option.fromNullishOr(backend.MakeImageFromEncoded(expected)),
    )
    try {
      const actualImage: Image = Option.getOrThrow(
        Option.fromNullishOr(backend.MakeImageFromEncoded(actual)),
      )
      try {
        const width: number = expectedImage.width()
        const height: number = expectedImage.height()
        assert.deepEqual([actualImage.width(), actualImage.height()], [width, height])
        const info: Parameters<Image['readPixels']>[2] = {
          width,
          height,
          alphaType:
            comparison === PixelComparison.Exact
              ? backend.AlphaType.Unpremul
              : backend.AlphaType.Premul,
          colorType: backend.ColorType.RGBA_8888,
          colorSpace: backend.ColorSpace.SRGB,
        }
        const reference: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(expectedImage.readPixels(0, 0, info)),
        )
        const result: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(actualImage.readPixels(0, 0, info)),
        )
        const referenceBytes: DataView = new DataView(
          reference.buffer,
          reference.byteOffset,
          reference.byteLength,
        )
        const resultBytes: DataView = new DataView(
          result.buffer,
          result.byteOffset,
          result.byteLength,
        )
        let count: number = 0
        let distance: number = 0
        const samples: string[] = []
        for (let index: number = 0; index < reference.length; index += 4) {
          if (
            reference[index] === result[index] &&
            reference[index + 1] === result[index + 1] &&
            reference[index + 2] === result[index + 2] &&
            reference[index + 3] === result[index + 3]
          )
            continue
          for (let channel: number = 0; channel < 4; channel += 1) {
            distance += Math.abs(
              referenceBytes.getUint8(index + channel) - resultBytes.getUint8(index + channel),
            )
          }
          if (samples.length < 8) {
            const pixel: number = index / 4
            samples.push(
              `(${String(pixel % width)}, ${String(Math.floor(pixel / width))})：${referenceName} [${reference.slice(index, index + 4).join(',')}]，${resultName} [${result.slice(index, index + 4).join(',')}]`,
            )
          }
          count += 1
        }
        const maximum: number = reference.length * 255
        if (distance * PixelComparison.Exact > maximum * (PixelComparison.Exact - comparison)) {
          const similarity: string = ((1 - distance / maximum) * 100).toFixed(4)
          throw new Error(
            `RGBA 相似度 ${similarity}%，要求至少 ${String(comparison / 10)}%；${String(count)} 像素不同：${samples.join('；')}`,
          )
        }
      } finally {
        actualImage.delete()
      }
    } finally {
      expectedImage.delete()
    }
  }
}
