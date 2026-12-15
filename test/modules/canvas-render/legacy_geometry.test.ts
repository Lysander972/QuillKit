import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'vitest'
import { z } from 'zod'
import { Array as EffectArray } from 'effect'
import { CanvasDocumentValidator } from '../../../src/toolkit/canvas/render/CanvasDocumentValidator.ts'
import { CpuCanvasLayout } from '../../../src/toolkit/canvas/render/CpuCanvasLayout.ts'
import type { LayoutRect } from '../../../src/toolkit/canvas/render/CanvasTypesBase.ts'

export class LegacyGeometryTest {
  private constructor() {}

  static {
    test('默认、贴边、宽高比和旧坐标布局与旧引擎一致', (): void => {
      const engine: string = readFileSync(
        'test/data/canvas-render/legacy/CanvasLayoutEngine.generated.js',
        'utf8',
      )
      const viewport: { readonly width: number; readonly height: number } = {
        width: 640,
        height: 360,
      }
      const inputs: readonly {
        readonly attributes: string
        readonly fields: Readonly<Record<string, unknown>>
      }[] = [
        { attributes: '', fields: {} },
        {
          attributes:
            'pos={[12, 8, 0]} size={[20, 30, 0]} widthExtend={"TO_EDGE"} heightExtend={"TO_EDGE"}',
          fields: {
            pos: { x: 12, y: 8, z: 0 },
            size: { x: 20, y: 30, z: 0 },
            widthExtend: 2,
            heightExtend: 2,
          },
        },
        {
          attributes:
            'pos={[12, -8, 0]} size={[20, 30, 0]} widthExtend={"TO_EDGE"} heightExtend={"TO_EDGE"} parentAnchor={"UPPER_RIGHT"} anchor={"UPPER_RIGHT"}',
          fields: {
            pos: { x: 12, y: -8, z: 0 },
            size: { x: 20, y: 30, z: 0 },
            widthExtend: 2,
            heightExtend: 2,
            parentAnchor: 2,
            anchor: 2,
          },
        },
        {
          attributes:
            'legacyPos={[12, 8, 0]} size={[160, 2, 0]} heightExtend={"ASPECT"} parentAnchor={"UPPER_RIGHT"} anchor={"UPPER_CENTER"}',
          fields: {
            pos: null,
            legacyPos: { x: 12, y: 8, z: 0 },
            size: { x: 160, y: 2, z: 0 },
            heightExtend: 3,
            parentAnchor: 2,
            anchor: 1,
          },
        },
        {
          attributes:
            'size={[2, 0.5, 0]} widthExtend={"ASPECT"} heightExtend={"PERCENT"} parentAnchor={"MIDDLE_CENTER"} anchor={"MIDDLE_CENTER"} rot={30}',
          fields: {
            size: { x: 2, y: 0.5, z: 0 },
            widthExtend: 3,
            heightExtend: 1,
            parentAnchor: 4,
            anchor: 4,
            rot: 30,
          },
        },
      ]
      const expected: readonly LayoutRect[] = z
        .array(
          z.object({
            left: z.number(),
            top: z.number(),
            width: z.number(),
            height: z.number(),
            rot: z.number(),
            transformOriginX: z.number(),
            transformOriginY: z.number(),
          }),
        )
        .parse(
          runInNewContext(
            engine +
              `
              inputs.map(({ fields }) =>
                CanvasRuntime.特性一_布局计算_Renderer.calculateLayoutCore(
                  { ...CanvasRuntime.UIRectNodeClass.DEFAULT, ...fields },
                  { type: 'UIRect', name: '布局' },
                  viewport.width,
                  viewport.height,
                ),
              )
            `,
            {
              inputs,
              viewport,
              window: {},
              document: {
                documentElement: { dataset: {} },
                fonts: { load: (): Promise<never> => new Promise((): void => {}) },
              },
            },
          ),
        )
      const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
        `<Canvas name={"布局"}>
${inputs
  .map(({ attributes }: (typeof inputs)[number]): string => `<UIRect name="布局" ${attributes} />`)
  .join('')}
</Canvas>`,
      )
      const actual: readonly LayoutRect[] = CpuCanvasLayout.layout(
        CanvasDocumentValidator.validate(document),
        viewport,
      ).map(({ layout }: ReturnType<typeof CpuCanvasLayout.layout>[number]): LayoutRect => layout)
      assert.deepEqual(actual, expected)
    })

    test.each([
      {
        name: '纵向贴边尺寸',
        attributes: 'verticalSpacing={6} childAlignment={"MIDDLE_CENTER"}',
        fields: { verticalSpacing: 6, childAlignment: 4 },
      },
      {
        name: '纵向默认对齐和扩展字段',
        attributes: 'verticalSpacing={6} childExpandWidth={true} childExpandHeight={true}',
        fields: { verticalSpacing: 6, childExpandWidth: true, childExpandHeight: true },
      },
      {
        name: '横向默认对齐和扩展字段',
        attributes: 'horizontalSpacing={6} childExpandWidth={true} childExpandHeight={true}',
        fields: { horizontalSpacing: 6, childExpandWidth: true, childExpandHeight: true },
      },
      {
        name: '稀疏 Grid 和嵌套子节点',
        attributes:
          'cellSize={[50, 35, 0]} layoutSpacing={[8, 6, 0]} childAlignment={"LOWER_RIGHT"}',
        fields: {
          cellSize: { x: 50, y: 35, z: 0 },
          layoutSpacing: { x: 8, y: 6, z: 0 },
          childAlignment: 8,
        },
      },
    ])(
      '$name 与旧引擎一致',
      ({
        attributes,
        fields,
      }: {
        readonly attributes: string
        readonly fields: Readonly<Record<string, unknown>>
      }): void => {
        const engine: string = readFileSync(
          'test/data/canvas-render/legacy/CanvasLayoutEngine.generated.js',
          'utf8',
        )
        const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
          `<Canvas name="测试">
<UIRect name={"容器"} size={[300, 200, 0]} layoutPadding={[10.75, 8.75, 0]} ${attributes}>
<UIRect name={"贴边"} pos={[5, 0, 0]} size={[20, 40, 0]} widthExtend={"TO_EDGE"}>
<UIRect name={"后代"} size={[0.5, 10, 0]} widthExtend={"PERCENT"} parentAnchor={"UPPER_RIGHT"} anchor={"UPPER_RIGHT"} />
</UIRect>
<UIRect name={"定宽"} size={[60, 30, 0]} />
</UIRect>
</Canvas>`,
        )
        const rect: z.ZodObject<{
          left: z.ZodNumber
          top: z.ZodNumber
          width: z.ZodNumber
          height: z.ZodNumber
        }> = z.object({
          left: z.number(),
          top: z.number(),
          width: z.number(),
          height: z.number(),
        })
        const expected: {
          readonly children: readonly z.output<typeof rect>[]
          readonly nested: z.output<typeof rect>
        } = z.object({ children: z.array(rect), nested: rect }).parse(
          runInNewContext(
            engine +
              `
            class LayoutElement extends HTMLElement {
              constructor(rect) {
                super();
                this.style = { width: rect.width + 'px', height: rect.height + 'px' };
              }
            }
            const defaults = CanvasRuntime.UIRectNodeClass.DEFAULT;
            const childFields = [
              { pos: { x: 5, y: 0, z: 0 }, widthExtend: 2, size: { x: 20, y: 40, z: 0 } },
              { size: { x: 60, y: 30, z: 0 } },
            ];
            const compute = (field, width, height) =>
              CanvasRuntime.特性一_布局计算_Renderer.calculateLayoutCore(
                { ...defaults, ...field }, { type: 'UIRect', name: '子节点' }, width, height
              );
            const childRects = childFields.map(field => compute(field, 300, 200));
            const children = childRects.map(rect => new LayoutElement(rect));
            const node = {
              elem: new LayoutElement({ width: 300, height: 200 }),
              type: 'UIRect', name: '容器',
              cellSize: null, layoutSpacing: null, verticalSpacing: null, horizontalSpacing: null,
              childAlignment: null, childExpandWidth: null, childExpandHeight: null,
              layoutPadding: { x: 10.75, y: 8.75, z: 0 },
              ...fields,
            };
            CanvasRuntime.特性五_子元素排版_Renderer.getInstance().render(node, defaults);
            CanvasRuntime.CanvasRenderPipeline.relayoutChildren(
              { node, layout: { width: 300, height: 200 } }, children
            );
            const nested = compute({
              widthExtend: 1, size: { x: 0.5, y: 10, z: 0 },
              parentAnchor: 2, anchor: 2,
            }, parseFloat(children[0].style.width), parseFloat(children[0].style.height));
            ({
              children: children.map(({ style }) => Object.fromEntries(
                Object.entries(style).map(([name, value]) => [name, parseFloat(value)])
              )),
              nested,
            });
          `,
            {
              HTMLElement: Object,
              fields,
              window: {},
              document: {
                documentElement: { dataset: {} },
                fonts: { load: (): Promise<never> => new Promise((): void => {}) },
              },
            },
          ),
        )
        const [parent]: ReturnType<typeof CpuCanvasLayout.layout> = CpuCanvasLayout.layout(
          CanvasDocumentValidator.validate(document),
          { width: 640, height: 360 },
        )
        assert.ok(parent !== undefined)
        const first: (typeof parent.children)[number] = EffectArray.getUnsafe(parent.children, 0)
        const nested: (typeof first.children)[number] = EffectArray.getUnsafe(first.children, 0)
        if ('cellSize' in fields) {
          assert.deepEqual(
            parent.children.map(({ layout }: (typeof parent.children)[number]): number[] => [
              layout.left,
              layout.top,
            ]),
            [
              [182, 157],
              [240, 157],
            ],
          )
          assert.equal(nested.layout.width, 25)
          assert.equal(nested.layout.left, 25)
        }
        assert.deepEqual(
          {
            children: parent.children.map(
              ({ layout }: (typeof parent.children)[number]): z.output<typeof rect> =>
                rect.parse(layout),
            ),
            nested: rect.parse(nested.layout),
          },
          expected,
        )
      },
    )
  }
}
