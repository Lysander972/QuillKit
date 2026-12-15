import { Failure } from '../foundation/failures/Failure.ts'
import { Option } from 'effect'

/** @anchor canvas-schema */
export enum FieldKind {
  String = 'string',
  Bool = 'bool',
  Float = 'float',
  Long = 'long',
  Vector = 'vector',
  Color = 'color',
  List = 'list',
}

interface CanvasField {
  readonly nativeName: string
  readonly viewName: string
  readonly renderName: string
  readonly kind: FieldKind
}

interface CanvasFieldIndex {
  readonly native: ReadonlyMap<string, CanvasField>
  readonly view: ReadonlyMap<string, CanvasField>
}

interface FieldDefinition extends ReadonlyArray<string> {
  readonly 0: string
  readonly 1: FieldKind
}

/**
 * @anchor canvas-names
 * @anchor canvas-render-binary-field-mapping
 * @anchor canvas-text-field-mapping
 * @anchor canvas-resource-field-mapping
 */
export class CanvasNames {
  // jscpd:ignore-start — 每条原生字段声明分别指定确切的值类型与 TSX 属性。
  private static readonly spineDefinitions: readonly FieldDefinition[] = [
    ['nameInBundle', FieldKind.String],
    ['atlasGuid', FieldKind.String],
    ['skelGuid', FieldKind.String],
    ['jsonGuid', FieldKind.String],
    ['pngGuids', FieldKind.List],
    ['animIndex', FieldKind.Long],
    ['skinIndex', FieldKind.Long],
  ]
  private static readonly textEffectDefinitions: readonly FieldDefinition[] = [
    ['FaceDilate', FieldKind.Float, 'faceDilate'],
    ['bUNDERLAY', FieldKind.Bool, 'underlayEnabled'],
    ['UnderlayColor', FieldKind.Color, 'underlayColor'],
    ['UnderlayOffset', FieldKind.Vector, 'underlayOffset'],
    ['UnderlaySoftness', FieldKind.Float, 'underlaySoftness'],
    ['bGLOW', FieldKind.Bool, 'glowEnabled'],
    ['GlowColor', FieldKind.Color, 'glowColor'],
    ['GlowOffset', FieldKind.Float, 'glowOffset'],
    ['GlowInner', FieldKind.Float, 'glowInner'],
    ['GlowOuter', FieldKind.Float, 'glowOuter'],
    ['GlowPower', FieldKind.Float, 'glowPower'],
    ['enableVertexGradient', FieldKind.Bool, 'vertexGradientEnabled'],
    ['bBEVEL', FieldKind.Bool, 'bevelEnabled'],
    ['SpecularColor', FieldKind.Color, 'specularColor'],
    ['LightAngle', FieldKind.Float, 'lightAngle'],
    ['SpecularPower', FieldKind.Float, 'specularPower'],
    ['Reflectivity', FieldKind.Float, 'reflectivity'],
    ['Diffuse', FieldKind.Float, 'diffuse'],
    ['Ambient', FieldKind.Float, 'ambient'],
    ['Bevel', FieldKind.Float, 'bevel'],
    ['BevelOffset', FieldKind.Float, 'bevelOffset'],
    ['BevelWidth', FieldKind.Float, 'bevelWidth'],
    ['BevelRoundness', FieldKind.Float, 'bevelRoundness'],
    ['BevelClamp', FieldKind.Float, 'bevelClamp'],
    ['topLeft', FieldKind.Color, 'gradientTopLeft'],
    ['topRight', FieldKind.Color, 'gradientTopRight'],
    ['bottomLeft', FieldKind.Color, 'gradientBottomLeft'],
    ['bottomRight', FieldKind.Color, 'gradientBottomRight'],
  ]
  // jscpd:ignore-end

  public static readonly spineFields: readonly string[] = CanvasNames.spineDefinitions.map(
    ({ 0: name }: FieldDefinition): string => name,
  )
  public static readonly textEffectFields: readonly string[] =
    CanvasNames.textEffectDefinitions.map(({ 0: name }: FieldDefinition): string => name)

  private constructor() {}

  /**
   * @anchor canvas-names
   * @throws {Failure<string, object>} 字段不受支持。
   */
  public static require(fieldName: string): CanvasField {
    const found: Option.Option<CanvasField> = Option.fromUndefinedOr(
      CanvasNames.index.native.get(fieldName),
    )
    if (Option.isNone(found))
      throw new Failure('canvas-names', `不支持的 Canvas 字段: ${fieldName}`, { fieldName })
    return found.value
  }

  public static fromView(viewName: string): Option.Option<string> {
    return Option.map(
      Option.fromUndefinedOr(CanvasNames.index.view.get(viewName)),
      (field: CanvasField): string => field.nativeName,
    )
  }

  private static readonly index: CanvasFieldIndex = ((): CanvasFieldIndex => {
    const definitions: readonly FieldDefinition[] = [
      ['name', FieldKind.String],
      ['guid', FieldKind.Long],
      ['Pos', FieldKind.Vector, 'pos'],
      ['pos', FieldKind.Vector, 'legacyPos'],
      ['size', FieldKind.Vector],
      ['rot', FieldKind.Float],
      ['parentAnchor', FieldKind.Long],
      ['anchor', FieldKind.Long],
      ['widthExtend', FieldKind.Long],
      ['heightExtend', FieldKind.Long],
      ['color', FieldKind.Color],
      ['BorderWidth', FieldKind.Float, 'borderWidth'],
      ['Radius', FieldKind.Float, 'radius'],
      ['mask', FieldKind.Bool],
      ['shadowColor', FieldKind.Color],
      ['shadewDistance', FieldKind.Vector, 'shadowDistance', 'shadewDistance'],
      ['outlineColor', FieldKind.Color],
      ['outlineDistance', FieldKind.Vector],
      ['outlineWidth', FieldKind.Float],
      ['text', FieldKind.String],
      ['label', FieldKind.String],
      ['labelColor', FieldKind.Color],
      ['FontSize', FieldKind.Float, 'fontSize'],
      ['Alignment', FieldKind.Long, 'alignment', 'textAlignment'],
      ['lineSpacing', FieldKind.Float],
      ['lightFont', FieldKind.Bool],
      ['boolBestFit', FieldKind.Bool],
      ['characterSpacing', FieldKind.Float],
      ['fontStyle', FieldKind.Long],
      ['fillMethod', FieldKind.Long],
      ['fillAmount', FieldKind.Float],
      ['cellSize', FieldKind.Vector],
      ['spacing', FieldKind.Vector, 'layoutSpacing'],
      ['verticle_spacing', FieldKind.Float, 'verticalSpacing'],
      ['horizontal_spacing', FieldKind.Float, 'horizontalSpacing'],
      ['padding', FieldKind.Vector, 'layoutPadding'],
      ['childAlignment', FieldKind.Long],
      ['childExpendWidth', FieldKind.Bool, 'childExpandWidth'],
      ['childExpendHeight', FieldKind.Bool, 'childExpandHeight'],
      ['slicedPicGuid', FieldKind.String],
      ['slicedBorderLB', FieldKind.Vector],
      ['slicedBorderRT', FieldKind.Vector],
      ['slicedRectLB', FieldKind.Vector],
      ['slicedRectRT', FieldKind.Vector],
      ['fileGuid', FieldKind.String],
      ['softMaskGuid', FieldKind.String],
      ...CanvasNames.spineDefinitions,
      ['clickCBName', FieldKind.String],
      ['pressCBName', FieldKind.String],
      ['releaseCBName', FieldKind.String],
      ['multiLine', FieldKind.Bool],
      ['contentType', FieldKind.Long],
      ['scrollHorizontal', FieldKind.Bool, 'scrollHorizontal', 'scrollHorizontalDisabled'],
      ['scrollVertical', FieldKind.Bool, 'scrollVertical', 'scrollVerticalDisabled'],
      ...CanvasNames.textEffectDefinitions,
    ]
    const native: Map<string, CanvasField> = new Map()
    const view: Map<string, CanvasField> = new Map()
    for (const {
      0: nativeName,
      1: kind,
      2: viewName = nativeName,
      3: renderName = viewName,
    } of definitions) {
      const field: CanvasField = { nativeName, viewName, renderName, kind }
      native.set(nativeName, field)
      view.set(viewName, field)
    }
    return { native, view }
  })()
}
