import { Failure } from '../foundation/failures/Failure.ts'
import { Array as EffectArray, Equivalence, Option } from 'effect'
import {
  ImageSlice,
  type ImageSlices,
  type ImageSliceReference,
  type ImageSliceNodeWire,
} from './ImageSlice.ts'

import { CanvasValueCode } from './CanvasBinaryInput.ts'

/** @anchor canvas-var */
export abstract class Var {
  private readonly barrier: number

  /** @anchor canvas-var */
  protected constructor(barrier: number) {
    this.barrier = barrier
  }

  /** @anchor canvas-var */
  public typeCode(): number {
    return this.barrier
  }
}

/** @anchor canvas-var */
export class BoolVar extends Var {
  private constructor(public readonly value: boolean) {
    super(CanvasValueCode.Bool)
  }

  /** @anchor canvas-var */
  public static of(value: boolean): BoolVar {
    return new BoolVar(value)
  }
}

/** @anchor canvas-var */
export class FloatVar extends Var {
  private constructor(public readonly value: number) {
    super(CanvasValueCode.Float)
  }

  /**
   * @anchor canvas-var
   * @throws {Failure<string, object>} 浮点值无效。
   */
  public static of(value: number): FloatVar {
    const rounded: number = Math.fround(value)
    if (!Number.isFinite(rounded)) throw new Failure('canvas-values', '浮点必须是有限值', {})
    return new FloatVar(rounded)
  }
}

/** @anchor canvas-var */
export class LongVar extends Var {
  private constructor(public readonly value: bigint) {
    super(CanvasValueCode.Long)
  }

  /** @anchor canvas-var */
  public static of(value: bigint): LongVar {
    return new LongVar(value)
  }
}

/** @anchor canvas-var */
export class StringVar extends Var {
  private constructor(public readonly value: string) {
    super(CanvasValueCode.String)
  }

  /** @anchor canvas-var */
  public static of(value: string): StringVar {
    return new StringVar(value)
  }
}

/** @anchor canvas-var */
export class Vector3Var extends Var {
  private constructor(
    public readonly x: number,
    public readonly y: number,
    public readonly z: number,
  ) {
    super(CanvasValueCode.Vector3)
  }

  /**
   * @anchor canvas-var
   * @throws {Failure<string, object>} 向量分量无效。
   */
  public static of(x: number, y: number, z: number): Vector3Var {
    const rounded: [number, number, number] = [Math.fround(x), Math.fround(y), Math.fround(z)]
    if (rounded.some((value: number): boolean => !Number.isFinite(value))) {
      throw new Failure('canvas-values', '向量分量必须是有限值', {})
    }
    return new Vector3Var(rounded[0], rounded[1], rounded[2])
  }
}

/** @anchor canvas-var */
export class ColorVar extends Var {
  private constructor(
    public readonly red: number,
    public readonly green: number,
    public readonly blue: number,
    public readonly alpha: number,
    public readonly palette: Option.Option<string>,
  ) {
    super(CanvasValueCode.Color)
  }

  /**
   * @anchor canvas-var
   * @throws {Failure<string, object>} 颜色通道无效。
   */
  public static rgba(red: number, green: number, blue: number, alpha: number): ColorVar {
    return ColorVar.create([red, green, blue, alpha], Option.none())
  }

  /**
   * @anchor canvas-var
   * @throws {Failure<string, object>} 颜色通道无效。
   */
  public static named(palette: string): ColorVar {
    return ColorVar.create([1, 1, 1, 1], Option.some(palette))
  }

  /** @throws {Failure<string, object>} 颜色通道无效。 */
  private static create(
    [red, green, blue, alpha]: readonly [number, number, number, number],
    palette: Option.Option<string>,
  ): ColorVar {
    const rounded: [number, number, number, number] = [
      Math.fround(red),
      Math.fround(green),
      Math.fround(blue),
      Math.fround(alpha),
    ]
    if (
      rounded.some((value: number): boolean => !Number.isFinite(value)) ||
      rounded.some((value: number): boolean => value < 0 || value > 1)
    ) {
      throw new Failure('canvas-values', '颜色通道必须是 0..1 的有限值', {})
    }
    return new ColorVar(rounded[0], rounded[1], rounded[2], rounded[3], palette)
  }
}

/** @anchor canvas-var */
export class ListVar extends Var {
  private constructor(public readonly items: readonly Var[]) {
    super(CanvasValueCode.List)
  }

  /** @anchor canvas-var */
  public static of(items: readonly Var[]): ListVar {
    return new ListVar(items)
  }
}

/** @anchor canvas-var */
export class DictEntry {
  private constructor(
    public readonly key: string,
    public readonly value: Var,
  ) {}

  /** @anchor canvas-var */
  public static of(key: string, value: Var): DictEntry {
    return new DictEntry(key, value)
  }
}

/** @anchor canvas-var */
export class DictVar extends Var {
  declare private readonly dictionaryNominal: never

  /** @anchor canvas-var */
  public constructor(public readonly entries: readonly DictEntry[]) {
    super(CanvasValueCode.Dict)
  }

  /** @anchor canvas-var */
  public find(key: string): Option.Option<Var> {
    return Option.map(
      Option.fromNullishOr(this.entries.find((entry: DictEntry): boolean => entry.key === key)),
      (entry: DictEntry): Var => entry.value,
    )
  }
}

interface CanvasSlicePoint {
  readonly x: number
  readonly y: number
}

/** @anchor canvas-node */
export class CanvasFields {
  private readonly values: Map<string, Var> = new Map()

  /**
   * @anchor canvas-node
   * @passthrough-exempt 节点独占字段 Map，写入和覆写保留同一插入顺序。
   */
  public set(name: string, value: Var): void {
    this.values.set(name, value)
  }

  /** @throws {Failure<string, object>} 切片坐标无效。 */
  public setSlicedImage(
    guid: string,
    lowerCorner: CanvasSlicePoint,
    upperCorner: CanvasSlicePoint,
    lowerBorder: CanvasSlicePoint,
    upperBorder: CanvasSlicePoint,
  ): void {
    const fields: readonly (readonly [string, CanvasSlicePoint])[] = [
      ['slicedRectLB', lowerCorner],
      ['slicedRectRT', upperCorner],
      ['slicedBorderLB', lowerBorder],
      ['slicedBorderRT', upperBorder],
    ]
    this.set('slicedPicGuid', StringVar.of(guid))
    for (const [field, { x, y }] of fields) this.set(field, Vector3Var.of(x, y, 0))
  }

  /** @anchor canvas-node */
  public get(name: string): Option.Option<Var> {
    return Option.fromUndefinedOr(this.values.get(name))
  }

  /** @anchor canvas-node */
  public entries(): readonly (readonly [string, Var])[] {
    return [...this.values]
  }

  public payload(): readonly (readonly [string, Var])[] {
    return this.entries().filter(
      ([name]: readonly [string, Var]): boolean => name !== 'type' && name !== 'sons',
    )
  }
}

/** @anchor canvas-node */
export class CanvasNode {
  private slices: ImageSlices = {
    slice: Option.none(),
    legacySlice: Option.none(),
  }
  public readonly fields: CanvasFields = new CanvasFields()
  private readonly childNodes: CanvasNode[] = []

  /** @anchor canvas-node */
  public constructor(public readonly typeName: string) {}

  public get imageSlices(): ImageSlices {
    return this.slices
  }

  /** @passthrough-exempt 节点持有视图投影的切片状态。 */
  public setImageSlices(slices: ImageSlices): void {
    this.slices = slices
  }

  /** @anchor canvas-node */
  public children(): readonly CanvasNode[] {
    return this.childNodes
  }

  /**
   * @anchor canvas-node
   * @passthrough-exempt 子节点保存在本对象的 childNodes
   */
  public addChild(child: CanvasNode): void {
    this.childNodes.push(child)
  }

  public walk(): readonly CanvasNode[] {
    const nodes: CanvasNode[] = []
    const pending: CanvasNode[] = [this]
    while (pending.length > 0) {
      const node: CanvasNode = Option.getOrThrow(Option.fromUndefinedOr(pending.pop()))
      nodes.push(node)
      for (let index: number = node.childNodes.length - 1; index >= 0; index -= 1)
        pending.push(Option.getOrThrow(Option.fromUndefinedOr(node.childNodes[index])))
    }
    return nodes
  }
}

/** @anchor canvas-node */
export class CanvasDocument {
  declare private readonly documentNominal: never

  /** @anchor canvas-node */
  public constructor(
    public readonly name: string,
    public readonly root: CanvasNode,
  ) {}

  /** @anchor canvas-resource-dependencies */
  public resourceGuids(): readonly string[] {
    const unique: string[] = []
    const seen: Set<string> = new Set()
    for (const guid of CanvasDocument.collectResources(this.root)) {
      if (seen.has(guid)) continue
      seen.add(guid)
      unique.push(guid)
    }
    unique.sort()
    return unique
  }

  public withImageSlices(references: readonly ImageSliceReference[]): CanvasDocument {
    const copy: (node: CanvasNode) => CanvasNode = (node: CanvasNode): CanvasNode => {
      const updated: CanvasNode = new CanvasNode(node.typeName)
      for (const [name, value] of node.fields.entries()) updated.fields.set(name, value)
      const guid: Option.Option<Var> = node.fields.get('slicedPicGuid')
      if (Option.isSome(guid) && guid.value instanceof StringVar) {
        const value: string = guid.value.value
        const reference: Option.Option<ImageSliceReference> = Option.fromUndefinedOr(
          references.find((entry: ImageSliceReference): boolean => entry.guid === value),
        )
        if (Option.isSome(reference))
          updated.setImageSlices({
            slice: reference.value.slice,
            legacySlice: reference.value.legacySlice,
          })
      }
      for (const child of node.children()) updated.addChild(copy(child))
      return updated
    }
    return new CanvasDocument(this.name, copy(this.root))
  }

  public imageSliceNodes(): readonly ImageSliceNodeWire[] {
    return [...this.root.walk()].flatMap(
      (node: CanvasNode, nodeIndex: number): readonly ImageSliceNodeWire[] =>
        Option.isNone(node.imageSlices.slice) && Option.isNone(node.imageSlices.legacySlice)
          ? []
          : [{ nodeIndex, ...ImageSlice.encode(node.imageSlices) }],
    )
  }

  public setImageSliceNodes(slices: readonly ImageSliceNodeWire[]): void {
    const nodes: readonly CanvasNode[] = [...this.root.walk()]
    for (const entry of slices)
      EffectArray.getUnsafe(nodes, entry.nodeIndex).setImageSlices(ImageSlice.decode(entry))
  }

  /** @throws {Failure<string, object>} 切片引用或旧切片无效。 */
  public imageSliceEdits(
    references: readonly ImageSliceReference[],
  ): readonly ImageSliceReference[] {
    const edits: ImageSliceReference[] = []
    for (const node of this.root.walk()) {
      const { slice, legacySlice }: ImageSlices = node.imageSlices
      if (Option.isNone(slice) && Option.isNone(legacySlice)) continue
      const field: Var = Option.getOrThrow(node.fields.get('slicedPicGuid'))
      if (!(field instanceof StringVar))
        throw new Failure('canvas-slice', '九宫格切片需要图片 GUID', {})
      const guid: string = field.value
      const original: Option.Option<ImageSliceReference> = Option.fromUndefinedOr(
        references.find((entry: ImageSliceReference): boolean => entry.guid === guid),
      )
      if (
        Option.isSome(legacySlice) &&
        (!Option.isSome(original) ||
          !Option.makeEquivalence(Equivalence.Array(Equivalence.Number))(
            legacySlice,
            original.value.legacySlice,
          ))
      )
        throw new Failure('canvas-slice', 'legacySlice 只允许原样保留或移除', { guid })
      if (
        Option.isSome(slice) &&
        (Option.isNone(original) ||
          !Option.makeEquivalence(Equivalence.Array(Equivalence.Number))(
            slice,
            original.value.slice,
          ))
      )
        edits.push({ guid, slice, legacySlice: Option.none() })
    }
    return edits
  }

  /** @anchor canvas-resource-dependencies */
  private static collectResources(node: CanvasNode): readonly string[] {
    const guids: string[] = []
    for (const name of [
      'slicedPicGuid',
      'fileGuid',
      'softMaskGuid',
      'atlasGuid',
      'skelGuid',
      'jsonGuid',
    ]) {
      const field: Option.Option<Var> = node.fields.get(name)
      if (Option.isSome(field) && field.value instanceof StringVar && field.value.value.length > 0)
        guids.push(field.value.value)
    }
    const textures: Option.Option<Var> = node.fields.get('pngGuids')
    if (Option.isSome(textures) && textures.value instanceof ListVar)
      for (const item of textures.value.items)
        if (item instanceof StringVar && item.value.length > 0) guids.push(item.value)
    for (const child of node.children()) guids.push(...CanvasDocument.collectResources(child))
    return guids
  }
}
