import { DOMImplementation, XMLSerializer } from '@xmldom/xmldom'
import type { Document, Element } from '@xmldom/xmldom'
import { Option } from 'effect'
import { CanvasEnums } from '@quillkit/host/canvas/enums'
import { FloatText } from '../../../src/toolkit/canvas/FloatText.ts'
import {
  BoolVar,
  ColorVar,
  FloatVar,
  ListVar,
  LongVar,
  StringVar,
  Vector3Var,
} from '@quillkit/host/canvas/model'
import type { CanvasDocument, CanvasNode, Var } from '@quillkit/host/canvas/model'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import type { CanvasViewport } from '../../../src/toolkit/canvas/render/RenderContracts.ts'

/** 向归档引擎提供渲染输入，只在一致性测试使用。 */
export class ArchivedCanvasPage {
  private static readonly attributes: ReadonlyMap<string, string> = new Map([
    ['Pos', 'pos'],
    ['pos', 'legacypos'],
    ['parentAnchor', 'parentanchor'],
    ['widthExtend', 'widthextend'],
    ['heightExtend', 'heightextend'],
    ['BorderWidth', 'borderwidth'],
    ['Radius', 'radius'],
    ['shadowColor', 'shadowcolor'],
    ['shadewDistance', 'shadowdistance'],
    ['outlineColor', 'outlinecolor'],
    ['outlineDistance', 'outlinedistance'],
    ['outlineWidth', 'outlinewidth'],
    ['labelColor', 'textcolor'],
    ['FontSize', 'fontsize'],
    ['Alignment', 'alignment'],
    ['lineSpacing', 'linespacing'],
    ['lightFont', 'lightfont'],
    ['boolBestFit', 'boolbestfit'],
    ['characterSpacing', 'characterspacing'],
    ['fontStyle', 'fontstyle'],
    ['fillMethod', 'fillmethod'],
    ['fillAmount', 'fillamount'],
    ['cellSize', 'cellsize'],
    ['spacing', 'layoutspacing'],
    ['verticle_spacing', 'verticalspacing'],
    ['horizontal_spacing', 'horizontalspacing'],
    ['padding', 'layoutpadding'],
    ['childAlignment', 'childalignment'],
    ['childExpendWidth', 'childexpandwidth'],
    ['childExpendHeight', 'childexpandheight'],
    ['slicedPicGuid', 'slicedpicguid'],
    ['slicedBorderLB', 'slicedborderlb'],
    ['slicedBorderRT', 'slicedborderrt'],
    ['slicedRectLB', 'slicedrectlb'],
    ['slicedRectRT', 'slicedrectrt'],
    ['fileGuid', 'fileguid'],
    ['softMaskGuid', 'softmaskguid'],
    ['nameInBundle', 'nameinbundle'],
    ['atlasGuid', 'atlasguid'],
    ['skelGuid', 'skelguid'],
    ['jsonGuid', 'jsonguid'],
    ['pngGuids', 'pngguids'],
    ['animIndex', 'animindex'],
    ['skinIndex', 'skinindex'],
    ['clickCBName', 'clickcbname'],
    ['pressCBName', 'presscbname'],
    ['releaseCBName', 'releasecbname'],
    ['multiLine', 'multiline'],
    ['contentType', 'contenttype'],
    ['scrollHorizontal', 'scrollhorizontaldisabled'],
    ['scrollVertical', 'scrollverticaldisabled'],
    ['FaceDilate', 'facedilate'],
    ['bUNDERLAY', 'underlayenabled'],
    ['UnderlayColor', 'underlaycolor'],
    ['UnderlayOffset', 'underlayoffset'],
    ['UnderlaySoftness', 'underlaysoftness'],
    ['bGLOW', 'glowenabled'],
    ['GlowColor', 'glowcolor'],
    ['GlowOffset', 'glowoffset'],
    ['GlowInner', 'glowinner'],
    ['GlowOuter', 'glowouter'],
    ['GlowPower', 'glowpower'],
    ['enableVertexGradient', 'vertexgradientenabled'],
    ['topLeft', 'gradienttopleft'],
    ['topRight', 'gradienttopright'],
    ['bottomLeft', 'gradientbottomleft'],
    ['bottomRight', 'gradientbottomright'],
    ['bBEVEL', 'bevelenabled'],
    ['SpecularColor', 'specularcolor'],
    ['LightAngle', 'lightangle'],
    ['SpecularPower', 'specularpower'],
    ['Reflectivity', 'reflectivity'],
    ['Diffuse', 'diffuse'],
    ['Ambient', 'ambient'],
    ['Bevel', 'bevel'],
    ['BevelOffset', 'beveloffset'],
    ['BevelWidth', 'bevelwidth'],
    ['BevelRoundness', 'bevelroundness'],
    ['BevelClamp', 'bevelclamp'],
  ])

  private constructor() {}

  /**
   * @throws {Failure<"archived-canvas", {}>} 调色板名称不能为空或归档引擎无法表示该列表。
   * @throws {Failure<string, object>} Canvas 字段值无法格式化。
   */
  public static write(source: CanvasDocument, viewport: CanvasViewport): string {
    const page: Document = new DOMImplementation().createHTMLDocument(false)
    const root: Element = page.createElementNS(null, 'MechCanvas')
    root.setAttribute('name', source.name)
    root.setAttribute('width', String(viewport.width))
    root.setAttribute('height', String(viewport.height))
    ArchivedCanvasPage.children(page, root, source.root)
    const layout: string = new XMLSerializer().serializeToString(root)
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><link rel="stylesheet" href="/legacy.css"></head><body>${layout}<script src="/inputs.js"></script><script src="/pixi.js"></script><script src="/spine.js"></script><script src="/engine.js"></script></body></html>`
  }

  /**
   * @throws {Failure<"archived-canvas", {}>} 调色板名称不能为空或归档引擎无法表示该列表。
   * @throws {Failure<string, object>} Canvas 字段值无法格式化。
   */
  private static children(page: Document, parent: Element, node: CanvasNode): void {
    for (const child of node.children()) {
      const element: Element = page.createElementNS(null, child.typeName)
      for (const [field, value] of child.fields.entries()) {
        if (field === 'type' || field === 'sons') continue
        const name: string =
          child.typeName === 'UIButton' && field === 'label'
            ? 'text'
            : Option.getOrElse(
                Option.fromUndefinedOr(ArchivedCanvasPage.attributes.get(field)),
                (): string => field,
              )
        element.setAttribute(name, ArchivedCanvasPage.attributeText(field, value))
      }
      ArchivedCanvasPage.children(page, element, child)
      parent.appendChild(element)
    }
    // 归档渲染器使用浏览器读取自定义标签，叶节点须有结束标签。
    if (node.children().length === 0) parent.appendChild(page.createTextNode(''))
  }

  /**
   * @throws {Failure<"archived-canvas", {}>} 调色板名称不能为空。
   * @throws {Failure<string, object>} 颜色通道无法格式化。
   */
  private static colorText(value: ColorVar): string {
    if (Option.isSome(value.palette)) {
      if (value.palette.value.length === 0)
        throw new Failure('archived-canvas', '调色板名称不能为空', {})
      return `palette(${value.palette.value})`
    }
    return `rgba(${FloatText.formatChannel(value.red)},${FloatText.formatChannel(value.green)},${FloatText.formatChannel(value.blue)},${FloatText.formatChannel(value.alpha)})`
  }

  /**
   * @throws {Failure<"archived-canvas", { fieldName: string; value: bigint; }>} 枚举字段没有对应名称。
   * @throws {Failure<"archived-canvas-value-type", { typeCode: number; }>} 不支持的 Canvas 值类型。
   * @throws {Failure<string, object>} 字段值无法格式化。
   */
  private static attributeText(fieldName: string, value: Var): string {
    if (value instanceof LongVar && CanvasEnums.isEnum(fieldName)) {
      const named: Option.Option<string> = CanvasEnums.toName(fieldName, value.value)
      if (Option.isNone(named)) {
        throw new Failure(
          'archived-canvas',
          `字段 '${fieldName}' 没有枚举名称: ${value.value.toString()}`,
          { fieldName, value: value.value },
        )
      }
      return named.value
    }
    if (value instanceof StringVar) return value.value
    if (value instanceof LongVar) return value.value.toString()
    if (value instanceof FloatVar) return FloatText.format(value.value)
    if (value instanceof BoolVar) return value.value ? '1' : '0'
    if (value instanceof Vector3Var) {
      return `${FloatText.format(value.x)},${FloatText.format(value.y)},${FloatText.format(value.z)}`
    }
    if (value instanceof ColorVar) return ArchivedCanvasPage.colorText(value)
    if (value instanceof ListVar) return ArchivedCanvasPage.listText(value)
    throw new Failure('archived-canvas-value-type', '不支持的 Canvas 值类型', {
      typeCode: value.typeCode(),
    })
  }

  /**
   * @throws {Failure<"archived-canvas", {}>} 归档引擎无法表示该列表。
   */
  private static listText(value: ListVar): string {
    if (value.items.length === 0)
      throw new Failure('archived-canvas', '归档引擎 不能表示空列表', {})
    const parts: string[] = []
    for (const item of value.items) {
      if (!(item instanceof StringVar))
        throw new Failure('archived-canvas', '归档引擎 列表只支持字符串', {})
      if (item.value.includes(','))
        throw new Failure('archived-canvas', '归档引擎 列表项不能包含逗号', {})
      parts.push(item.value)
    }
    return parts.join(',')
  }
}
