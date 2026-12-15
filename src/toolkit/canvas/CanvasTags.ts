import { z } from 'zod'
import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'
import { CanvasNames } from './CanvasNames.ts'

/** @anchor canvas-tags */
export enum CanvasComponentType {
  UIRect = 'UIRect',
  UIButton = 'UIButton',
  UILabel = 'UILabel',
  TextPro = 'TextPro',
  UIInput = 'UIInput',
  UIRawImage = 'UIRawImage',
  UISpine = 'UISpine',
  ScrollRect = 'ScrollRect',
}

interface CanvasTag {
  readonly fields: readonly string[]
  readonly fieldNames: ReadonlySet<string>
}

/**
 * @anchor canvas-tags
 * @anchor canvas-render-binary-field-mapping
 * @anchor canvas-text-field-mapping
 * @anchor canvas-resource-field-mapping
 */
export class CanvasTags {
  /** @anchor canvas-tags */
  public static readonly component: z.ZodEnum<typeof CanvasComponentType> =
    z.enum(CanvasComponentType)

  /** @throws {Failure<string, object>} UI 节点类型不受支持。 */
  public static requireNodeType(typeName: string, failureCode: string): void {
    if (Option.isNone(CanvasTags.lookup(typeName)))
      throw new Failure(failureCode, `不支持的 UI 节点类型: ${typeName}`, { typeName })
  }

  private constructor() {}

  /** @anchor canvas-tags */
  public static fields(type: CanvasComponentType): readonly string[] {
    return Option.getOrThrow(CanvasTags.lookup(type)).fields
  }

  public static supported(typeName: string): boolean {
    return Option.isSome(CanvasTags.lookup(typeName))
  }

  /** @anchor canvas-schema */
  public static hasField(typeName: string, fieldName: string): boolean {
    return Option.exists(CanvasTags.lookup(typeName), (tag: CanvasTag): boolean =>
      tag.fieldNames.has(fieldName),
    )
  }

  private static lookup(typeName: string): Option.Option<CanvasTag> {
    return Option.fromUndefinedOr(CanvasTags.tags.get(typeName))
  }

  private static readonly tags: ReadonlyMap<string, CanvasTag> = ((): ReadonlyMap<
    string,
    CanvasTag
  > => {
    const layout: readonly string[] = [
      'name',
      'guid',
      'Pos',
      'pos',
      'size',
      'parentAnchor',
      'anchor',
      'widthExtend',
      'heightExtend',
      'rot',
      'color',
      'shadowColor',
      'shadewDistance',
      'outlineColor',
      'outlineDistance',
    ]
    const visual: readonly string[] = ['BorderWidth', 'Radius']
    const slice: readonly string[] = [
      'slicedPicGuid',
      'slicedBorderLB',
      'slicedBorderRT',
      'slicedRectLB',
      'slicedRectRT',
    ]
    const textStyle: readonly string[] = [
      'FontSize',
      'Alignment',
      'lineSpacing',
      'lightFont',
      'characterSpacing',
      'fontStyle',
    ]
    const rectangle: readonly string[] = [
      ...visual,
      'fillMethod',
      'fillAmount',
      'mask',
      ...slice,
      'cellSize',
      'spacing',
      'verticle_spacing',
      'horizontal_spacing',
      'childExpendWidth',
      'childExpendHeight',
      'childAlignment',
      'padding',
    ]
    const definitions: ReadonlyMap<CanvasComponentType, readonly string[]> = new Map([
      [CanvasComponentType.UIRect, rectangle],
      [
        CanvasComponentType.UIButton,
        [...visual, ...slice, 'label', ...textStyle, 'clickCBName', 'pressCBName', 'releaseCBName'],
      ],
      [CanvasComponentType.UILabel, ['text', ...textStyle, 'outlineWidth', 'boolBestFit']],
      [
        CanvasComponentType.TextPro,
        ['text', ...textStyle, 'boolBestFit', 'outlineWidth', ...CanvasNames.textEffectFields],
      ],
      [
        CanvasComponentType.UIInput,
        ['text', 'FontSize', 'Alignment', 'contentType', 'multiLine', 'labelColor'],
      ],
      [CanvasComponentType.UIRawImage, ['fileGuid', 'softMaskGuid']],
      [CanvasComponentType.UISpine, CanvasNames.spineFields],
      [CanvasComponentType.ScrollRect, ['scrollHorizontal', 'scrollVertical', ...rectangle]],
    ])
    const tags: Map<string, CanvasTag> = new Map([
      ['Canvas', { fields: layout, fieldNames: new Set(layout) }],
    ])
    for (const [typeName, specificFields] of definitions) {
      const fields: readonly string[] = [...layout, ...specificFields]
      tags.set(typeName, { fields, fieldNames: new Set(fields) })
    }
    return tags
  })()
}
