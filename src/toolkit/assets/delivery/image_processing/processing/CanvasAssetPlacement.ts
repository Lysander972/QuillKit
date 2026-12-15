import { Failure } from '../../../../foundation/failures/Failure.ts'
import { FileText } from '../../../../foundation/text/FileText.ts'
import type { SpineGroupMember } from '../../../../project/LogicalEntities.ts'
import {
  CanvasDocument,
  CanvasNode,
  ColorVar,
  FloatVar,
  LongVar,
  StringVar,
  Vector3Var,
  type Var,
} from '../../../../canvas/CanvasValues.ts'
import { Option } from 'effect'
import { z } from 'zod'
import type { NineSliceExtent, NineSlicePixelRect } from '../geometry/NineSliceGeometry.ts'
import { NineSlicePlacement, type PlacedNineSlice } from '../geometry/NineSlicePlacement.ts'
import { ImageSlice, type ImageSliceValues } from '../../../../canvas/ImageSlice.ts'

/** @anchor canvas-asset-placement */
export interface CanvasAssetTarget {
  readonly nodeIndex: number
  readonly role: string
}

/** @anchor canvas-asset-placement */
export interface CanvasAssetDefinition {
  readonly styleVersion: string
  readonly role: string
  readonly guid: string
}

/** @anchor canvas-asset-placement */
export interface CanvasFrameDefinition extends CanvasAssetDefinition {
  readonly texture: NineSliceExtent
  readonly source: NineSlicePixelRect
  readonly sourceBody: NineSlicePixelRect
  readonly borders: NineSlicePixelRect
}

/** @anchor canvas-asset-placement */
export interface CanvasAssetSelection {
  readonly styleVersion: string
  readonly frameTargets: readonly CanvasAssetTarget[]
  readonly iconTargets: readonly CanvasAssetTarget[]
  readonly frames: readonly CanvasFrameDefinition[]
  readonly icons: readonly CanvasAssetDefinition[]
}

/** @anchor canvas-asset-placement */
export interface CanvasAssetPlacementResult {
  readonly document: CanvasDocument
  readonly guids: ReadonlySet<string>
}

export interface ConfirmedSlice {
  readonly templateVersion: string
  readonly geometry: Omit<CanvasFrameDefinition, keyof CanvasAssetDefinition>
}

export interface ConfirmedCanvasAsset {
  readonly guid: string
  readonly styleVersion: string
  readonly role: string
  readonly slice: z.output<z.ZodNullable<z.ZodType<ConfirmedSlice>>>
}

export interface AssetIdentity {
  readonly styleVersion: string
  readonly role: string
}

interface AssetImportDefinition extends AssetIdentity {
  readonly slice: Option.Option<ConfirmedSlice>
}

export interface AssetImportRequest {
  readonly files: readonly SpineGroupMember[]
  readonly targetRelativePath: string
  readonly spine: boolean
  readonly definition: Option.Option<AssetImportDefinition>
}

/** @anchor canvas-asset-placement */
export class CanvasAssetDefinitionFile {
  public static readonly definitionSuffix: string = '.toolkit-asset.json'
  private static readonly rect: z.ZodType<NineSlicePixelRect> = z.strictObject({
    left: z.int().nonnegative(),
    bottom: z.int().nonnegative(),
    right: z.int().nonnegative(),
    top: z.int().nonnegative(),
  })
  private static readonly definition: z.ZodType<ConfirmedCanvasAsset> = z.strictObject({
    guid: z.string().length(32),
    styleVersion: z.string().min(1),
    role: z.string().min(1),
    slice: z
      .strictObject({
        templateVersion: z.string().min(1),
        geometry: z.strictObject({
          texture: z.strictObject({ width: z.int().positive(), height: z.int().positive() }),
          source: CanvasAssetDefinitionFile.rect,
          sourceBody: CanvasAssetDefinitionFile.rect,
          borders: CanvasAssetDefinitionFile.rect,
        }),
      })
      .nullable(),
  })
  private constructor() {}

  public static sliceValues({
    texture,
    source,
    borders,
  }: ConfirmedSlice['geometry']): ImageSliceValues {
    return ImageSlice.normalize(
      [
        borders.left,
        borders.right,
        borders.bottom,
        borders.top,
        source.left,
        texture.width - source.right,
        source.bottom,
        texture.height - source.top,
      ],
      texture.width,
      texture.height,
    )
  }

  /** @anchor canvas-asset-placement */
  public static read(bytes: Uint8Array): ConfirmedCanvasAsset {
    return CanvasAssetDefinitionFile.definition.parse(JSON.parse(FileText.decode(bytes)))
  }

  /**
   * @anchor canvas-asset-placement
   * @throws {Failure<string, object>} 文本包含未配对的 UTF-16 代理字符。
   */
  public static encode(guid: string, { slice, ...identity }: AssetImportDefinition): Uint8Array {
    const definition: ConfirmedCanvasAsset = CanvasAssetDefinitionFile.definition.parse({
      ...identity,
      guid,
      slice: Option.getOrNull(slice),
    })
    return FileText.encode(JSON.stringify(definition))
  }
}

/** @anchor canvas-asset-placement */
export class CanvasAssetPlacement {
  private constructor() {}

  /**
   * @anchor canvas-asset-placement
   * @throws {Failure<"canvas-asset-placement", {}>} Canvas 资产目标、风格或节点无效。
   * @throws {Failure<"nine-slice-placement", {}>} 九宫格源矩形、主体、边距或目标无效。
   * @throws {Failure<string, object>} Canvas 节点或字段无效。
   */
  public static apply(
    document: CanvasDocument,
    selection: CanvasAssetSelection,
  ): CanvasAssetPlacementResult {
    const targets: readonly CanvasAssetTarget[] = [
      ...selection.frameTargets,
      ...selection.iconTargets,
    ]
    const children: readonly CanvasNode[] = document.root.children()
    CanvasAssetPlacement.validateTargets(targets, children.length)

    const root: CanvasNode = new CanvasNode('Canvas')
    const framesByIndex: ReadonlyMap<number, CanvasFrameDefinition> = CanvasAssetPlacement.select(
      selection.frameTargets,
      selection.frames,
      selection.styleVersion,
    )
    const iconsByIndex: ReadonlyMap<number, CanvasAssetDefinition> = CanvasAssetPlacement.select(
      selection.iconTargets,
      selection.icons,
      selection.styleVersion,
    )
    for (const [index, child] of children.entries()) {
      const frame: Option.Option<CanvasFrameDefinition> = Option.fromUndefinedOr(
        framesByIndex.get(index),
      )
      const icon: Option.Option<CanvasAssetDefinition> = Option.fromUndefinedOr(
        iconsByIndex.get(index),
      )
      if (Option.isNone(frame) && Option.isNone(icon)) {
        root.addChild(child)
        continue
      }
      const updated: CanvasNode = new CanvasNode(child.typeName)
      for (const [field, value] of child.fields.entries()) updated.fields.set(field, value)
      for (const nested of child.children()) updated.addChild(nested)
      if (Option.isSome(frame)) {
        root.addChild(CanvasAssetPlacement.backdrop(child, frame.value))
        updated.fields.set('color', ColorVar.rgba(0, 0, 0, 0))
      }
      if (Option.isSome(icon)) {
        if (child.typeName !== 'UIRawImage')
          throw new Failure('canvas-asset-placement', '静态图标目标必须是 Canvas 图片节点', {})
        updated.fields.set('fileGuid', StringVar.of(icon.value.guid))
      }
      root.addChild(updated)
    }
    return {
      document: new CanvasDocument(document.name, root),
      guids: new Set(
        [...framesByIndex.values(), ...iconsByIndex.values()].map(
          (asset: CanvasAssetDefinition): string => asset.guid,
        ),
      ),
    }
  }

  /**
   * @anchor canvas-asset-placement
   * @throws {Failure<"canvas-asset-placement", {}>} 该风格缺少唯一的已确认资产。
   */
  private static select<T extends CanvasAssetDefinition>(
    targets: readonly CanvasAssetTarget[],
    assets: readonly T[],
    styleVersion: string,
  ): ReadonlyMap<number, T> {
    const byRole: Map<string, T[]> = Map.groupBy(
      assets.filter((asset: T): boolean => asset.styleVersion === styleVersion),
      (asset: T): string => asset.role,
    )
    const selected: Map<number, T> = new Map()
    for (const target of targets) {
      const matches: Option.Option<T[]> = Option.fromUndefinedOr(byRole.get(target.role))
      if (Option.isNone(matches))
        throw new Failure('canvas-asset-placement', '该风格缺少已确认资产：' + target.role, {
          role: target.role,
        })
      if (matches.value.length !== 1)
        throw new Failure('canvas-asset-placement', '该风格须有唯一的同角色资产：' + target.role, {
          role: target.role,
        })
      selected.set(target.nodeIndex, Option.getOrThrow(Option.fromUndefinedOr(matches.value.at(0))))
    }
    return selected
  }

  /**
   * @fallback 省略 Pos 时使用与 Canvas 布局相同的锚点局部原点。
   * @anchor canvas-asset-placement
   * @throws {Failure<"canvas-asset-placement", {}>} Canvas 资产目标不存在或重复。
   */
  private static validateTargets(targets: readonly CanvasAssetTarget[], childCount: number): void {
    const indices: Set<number> = new Set()
    for (const { nodeIndex } of targets) {
      if (!Number.isInteger(nodeIndex) || nodeIndex < 0 || nodeIndex >= childCount)
        throw new Failure('canvas-asset-placement', 'Canvas 资产目标不存在：' + String(nodeIndex), {
          nodeIndex,
        })
      if (indices.has(nodeIndex))
        throw new Failure('canvas-asset-placement', 'Canvas 资产目标重复：' + String(nodeIndex), {
          nodeIndex,
        })
      indices.add(nodeIndex)
    }
  }

  /**
   * @anchor canvas-asset-placement
   * @throws {Failure<"canvas-asset-placement", {}>} 九宫格主体节点或字段无效。
   * @throws {Failure<"nine-slice-placement", {}>} 九宫格源矩形、主体、边距或目标无效。
   * @throws {Failure<string, object>} 九宫格字段无效。
   */
  private static backdrop(body: CanvasNode, frame: CanvasFrameDefinition): CanvasNode {
    // 独立底图与主体共享锚点。首期应用的主体使用固定尺寸和锚点坐标。
    if (
      body.typeName !== 'UIRect' ||
      [
        'pos',
        'rot',
        'widthExtend',
        'heightExtend',
        'slicedPicGuid',
        'shadowColor',
        'outlineColor',
      ].some((name: string): boolean => Option.isSome(body.fields.get(name)))
    )
      throw new Failure(
        'canvas-asset-placement',
        '九宫格应用目标须为无预有底图和效果的固定尺寸方框',
        {},
      )
    const size: Var = CanvasAssetPlacement.requireBackdropField(body, 'size', '缺少尺寸')
    const position: Var = Option.getOrElse(
      body.fields.get('Pos'),
      /**
       * @throws {Failure<string, object>} 默认坐标无效。
       */
      (): Var => Vector3Var.of(0, 0, 0),
    )
    const anchor: Var = CanvasAssetPlacement.requireBackdropField(body, 'anchor', '须声明锚点')
    const parentAnchor: Var = CanvasAssetPlacement.requireBackdropField(
      body,
      'parentAnchor',
      '须声明父锚点',
    )
    const name: Var = Option.getOrThrow(body.fields.get('name'))
    if (
      !(size instanceof Vector3Var) ||
      !(position instanceof Vector3Var) ||
      !(anchor instanceof LongVar) ||
      !(parentAnchor instanceof LongVar) ||
      !(name instanceof StringVar)
    )
      throw new Failure('canvas-asset-placement', '九宫格主体字段类型无效', {})

    const pivot: number = Number(anchor.value)
    const ax: number = (pivot % 3) / 2
    const ay: number = 1 - Math.floor(pivot / 3) / 2
    const rect: PlacedNineSlice = NineSlicePlacement.place(
      frame.texture,
      frame.source,
      frame.sourceBody,
      frame.borders,
      { width: size.x, height: size.y },
    )
    const { width, height }: NineSliceExtent = rect.extent
    const node: CanvasNode = new CanvasNode('UIRect')
    node.setImageSlices({
      slice: Option.some(CanvasAssetDefinitionFile.sliceValues(frame)),
      legacySlice: Option.none(),
    })
    node.fields.set('name', StringVar.of(name.value + '底图'))
    node.fields.set('anchor', anchor)
    node.fields.set('parentAnchor', parentAnchor)
    node.fields.set(
      'Pos',
      Vector3Var.of(
        position.x + rect.left + (width - size.x) * ax,
        position.y + rect.bottom + (height - size.y) * ay,
        position.z,
      ),
    )
    node.fields.set('size', Vector3Var.of(width, height, 0))
    node.fields.set('Radius', FloatVar.of(0))
    node.fields.set('BorderWidth', FloatVar.of(0))
    node.fields.set('color', ColorVar.rgba(1, 1, 1, 1))
    node.fields.setSlicedImage(
      frame.guid,
      { x: frame.source.left, y: frame.source.bottom },
      { x: frame.source.right, y: frame.source.top },
      { x: frame.borders.left, y: frame.borders.bottom },
      { x: frame.borders.right, y: frame.borders.top },
    )
    return node
  }

  /**
   * @anchor canvas-asset-placement
   * @throws {Failure<"canvas-asset-placement", {}>} 九宫格主体缺少必需字段。
   */
  private static requireBackdropField(body: CanvasNode, field: string, reason: string): Var {
    return Option.getOrThrowWith(
      body.fields.get(field),
      (): Error => new Failure('canvas-asset-placement', '九宫格主体' + reason, {}),
    )
  }
}
