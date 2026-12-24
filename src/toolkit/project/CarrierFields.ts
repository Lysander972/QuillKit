import { Buffer as NodeBuffer } from 'node:buffer'
import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'
import { HjsonDocument } from '../foundation/hjson/HjsonDocument.ts'
import { CarrierBinary, CarrierValue, type CarrierBinaryNode } from './CarrierBinary.ts'
import { z } from 'zod'
import { GuidFormat } from './GuidFormat.ts'

export interface CarrierFieldScope {
  readonly deviceType: Option.Option<number>
  readonly path: string
}

/** @anchor carrier-structure-fields */
export class CarrierFields {
  private static readonly types: ReadonlyMap<string, CarrierValue> = new Map(
    (
      [
        [
          CarrierValue.Int32,
          [
            'version',
            'index',
            'groundType',
            'skyIndex',
            'playerNum',
            'terrainLayer1Index',
            'terrainLayer2Index',
            'terrainLayer3Index',
            'terrainResolution',
          ],
        ],
        [
          CarrierValue.Float32,
          [
            'scale',
            'mapSize',
            'gravity',
            'light',
            'waterHeight',
            'layerTextureTilling',
            'timeScale',
            'terrainYRate',
          ],
        ],
        [
          CarrierValue.Bool,
          [
            'enableManualWeld',
            'ignorePress',
            'ext.boolShowFollowIcon',
            'boolPhysics',
            'boolInfiniteTerrain',
            'boolRemotePhysics',
            'bool2D',
            'boolCulling',
            'boolPlants',
            'water',
            'ocean',
          ],
        ],
        [
          CarrierValue.String,
          ['desc', 'templateMechBirthName', 'ext.logicName', 'stickToBone', 'linkFrom'],
        ],
        [CarrierValue.Guid, ['ext.mechFileGUID']],
        [CarrierValue.Vector3, ['pos', 'rot']],
        [CarrierValue.Vector4, ['quat', 'groundColor', 'ext.color']],
      ] satisfies readonly (readonly [CarrierValue, readonly string[]])[]
    ).flatMap(
      ([type, names]: readonly [CarrierValue, readonly string[]]): ReadonlyArray<
        readonly [string, CarrierValue]
      > => names.map((name: string): readonly [string, CarrierValue] => [name, type]),
    ),
  )
  // 方法汇总/map.map 的 79 号零件的扩展旋转是 Vector3，4、129、132、133、140 号的 size 随类型变化。
  private static readonly extensionTypes: ReadonlyMap<string, CarrierValue> = new Map([
    ['12:ext.quat', CarrierValue.Vector3],
    ['22:ext.size', CarrierValue.Vector3],
    ['146:ext.size', CarrierValue.Vector3],
    ['242:ext.size', CarrierValue.Float32],
    ['243:ext.size', CarrierValue.Float32],
    ['317:ext.size', CarrierValue.Float32],
  ])

  private constructor() {}

  public static differences(
    nodes: readonly CarrierBinaryNode[],
    fields: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
    prefix: string,
  ): readonly string[] {
    return nodes.flatMap((node: CarrierBinaryNode): readonly string[] => {
      const entry: Option.Option<z.output<z.ZodJSONSchema>> = Option.fromUndefinedOr(
        fields.get(node.name),
      )
      if (Option.isNone(entry)) return []
      const field: z.output<z.ZodJSONSchema> = entry.value
      const name: string = prefix + '.' + node.name
      const record: ReturnType<typeof HjsonDocument.object.safeParse> =
        HjsonDocument.object.safeParse(field)
      if (record.success) return CarrierFields.differences(node.children, record.data, name)
      try {
        const expected: CarrierBinaryNode = CarrierFields.field(
          node.name,
          entry,
          field,
          Option.some(node),
          { deviceType: Option.none(), path: '' },
        )
        const expectedBytes: Uint8Array = CarrierBinary.write(expected)
        const actualBytes: Uint8Array = CarrierBinary.write(node)
        if (expectedBytes.length !== actualBytes.length) return [name]
        for (let index: number = 0; index < expectedBytes.length; index += 1) {
          if (expectedBytes[index] !== actualBytes[index]) return [name]
        }
        return []
      } catch (error: unknown) {
        if (error instanceof Failure || error instanceof RangeError) return [name]
        throw error
      }
    })
  }

  public static merge(
    native: readonly CarrierBinaryNode[],
    previous: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
    next: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
    scope: CarrierFieldScope,
  ): readonly CarrierBinaryNode[] {
    const remaining: Set<string> = new Set(next.keys())
    const result: CarrierBinaryNode[] = []
    for (const node of native) {
      if (remaining.delete(node.name))
        result.push(
          CarrierFields.field(
            node.name,
            Option.fromUndefinedOr(previous.get(node.name)),
            Option.getOrThrow(Option.fromUndefinedOr(next.get(node.name))),
            Option.some(node),
            scope,
          ),
        )
      else if (next.has(node.name)) continue
      else if (previous.has(node.name))
        result.push(
          ...CarrierFields.retainUnmappedChildren(
            node,
            Option.fromUndefinedOr(previous.get(node.name)),
            scope,
          ),
        )
      else result.push(node)
    }
    for (const name of remaining)
      result.push(
        CarrierFields.field(
          name,
          Option.fromUndefinedOr(previous.get(name)),
          Option.getOrThrow(Option.fromUndefinedOr(next.get(name))),
          Option.none(),
          scope,
        ),
      )
    return result
  }

  private static retainUnmappedChildren(
    node: CarrierBinaryNode,
    previous: Option.Option<z.output<z.ZodJSONSchema>>,
    scope: CarrierFieldScope,
  ): readonly CarrierBinaryNode[] {
    const before: ReturnType<typeof HjsonDocument.object.safeParse> =
      HjsonDocument.object.safeParse(Option.getOrUndefined(previous))
    if (!before.success) return []
    const children: readonly CarrierBinaryNode[] = CarrierFields.merge(
      node.children,
      before.data,
      new Map<string, z.output<z.ZodJSONSchema>>(),
      CarrierFields.childScope(scope, node.name),
    )
    return children.length === 0 ? [] : [{ ...node, children }]
  }

  /** @fallback 新建字段按名称和作用域决定类型，初始容器没有旧载荷或子字段。 */
  private static field(
    name: string,
    previous: Option.Option<z.output<z.ZodJSONSchema>>,
    value: z.output<z.ZodJSONSchema>,
    original: Option.Option<CarrierBinaryNode>,
    scope: CarrierFieldScope,
  ): CarrierBinaryNode {
    if (name === 'attach' && Array.isArray(value))
      return {
        name,
        type: CarrierValue.Empty,
        payload: new Uint8Array(),
        children: value.map((id: z.output<z.ZodJSONSchema>): CarrierBinaryNode =>
          CarrierFields.scalar('to', CarrierValue.Int32, id),
        ),
      }
    if (typeof value === 'object' && value !== null && !Array.isArray(value))
      return {
        name,
        type: Option.isSome(original) ? original.value.type : CarrierValue.Empty,
        payload: Option.isSome(original) ? original.value.payload : new Uint8Array(),
        children: CarrierFields.merge(
          Option.isSome(original) ? original.value.children : [],
          Option.isNone(previous)
            ? new Map<string, z.output<z.ZodJSONSchema>>()
            : HjsonDocument.object.parse(previous.value),
          HjsonDocument.object.parse(value),
          CarrierFields.childScope(scope, name),
        ),
      }
    if (Option.isNone(original))
      return CarrierFields.scalar(name, CarrierFields.newFieldType(name, scope), value)
    return {
      ...CarrierFields.scalar(name, original.value.type, value),
      children: original.value.children,
    }
  }

  private static childScope(scope: CarrierFieldScope, name: string): CarrierFieldScope {
    return { deviceType: scope.deviceType, path: scope.path + name + '.' }
  }

  private static newFieldType(name: string, scope: CarrierFieldScope): CarrierValue {
    const fullName: string = scope.path + name
    const type: Option.Option<CarrierValue> = Option.orElse(
      Option.fromUndefinedOr(CarrierFields.types.get(fullName)),
      (): Option.Option<CarrierValue> =>
        Option.flatMap(scope.deviceType, (deviceType: number): Option.Option<CarrierValue> =>
          Option.fromUndefinedOr(
            CarrierFields.extensionTypes.get(String(deviceType) + ':' + fullName),
          ),
        ),
    )
    return Option.getOrThrowWith(
      type,
      (): Error =>
        new Failure('carrier-fields', '新增属性缺少已知原生类型 ' + fullName, { name: fullName }),
    )
  }

  public static scalar(
    name: string,
    type: CarrierValue,
    value: z.output<z.ZodJSONSchema>,
  ): CarrierBinaryNode {
    return { name, type, payload: CarrierFields.payload(name, type, value), children: [] }
  }

  private static payload(
    name: string,
    type: CarrierValue,
    value: z.output<z.ZodJSONSchema>,
  ): NodeBuffer {
    if (type === CarrierValue.Bool && typeof value === 'boolean')
      return NodeBuffer.from([Number(value)])
    if (type === CarrierValue.Guid && typeof value === 'string' && GuidFormat.validate(value))
      return NodeBuffer.from(value, 'hex')
    if (type === CarrierValue.String && typeof value === 'string') {
      const contents: NodeBuffer = NodeBuffer.from(value, 'utf16le')
      const size: NodeBuffer = NodeBuffer.alloc(4)
      size.writeUInt32LE(contents.length)
      return NodeBuffer.concat([size, contents])
    }
    if (typeof value === 'number' && Number.isFinite(value))
      return CarrierFields.numberPayload(name, type, value)
    if (Array.isArray(value)) return CarrierFields.vectorPayload(name, type, value)
    throw CarrierFields.typeError(name, type)
  }

  private static numberPayload(name: string, type: CarrierValue, value: number): NodeBuffer {
    const payload: NodeBuffer = NodeBuffer.alloc(4)
    if (type === CarrierValue.Int32 && Number.isInteger(value)) payload.writeInt32LE(value)
    else if (type === CarrierValue.Float32 && Number.isFinite(Math.fround(value)))
      payload.writeFloatLE(value)
    else throw CarrierFields.typeError(name, type)
    return payload
  }

  private static vectorPayload(
    name: string,
    type: CarrierValue,
    values: readonly z.output<z.ZodJSONSchema>[],
  ): NodeBuffer {
    const width: number = type === CarrierValue.Vector3 ? 3 : type === CarrierValue.Vector4 ? 4 : 0
    if (width === 0 || values.length !== width) throw CarrierFields.typeError(name, type)
    const payload: NodeBuffer = NodeBuffer.alloc(width * 4)
    for (const [index, value] of values.entries()) {
      if (typeof value !== 'number' || !Number.isFinite(Math.fround(value)))
        throw CarrierFields.typeError(name, type)
      payload.writeFloatLE(value, index * 4)
    }
    return payload
  }

  private static typeError(name: string, type: number): Error {
    return new Failure('carrier-fields', '属性与原生类型不匹配 ' + name, { name, type })
  }
}

export class CarrierNodeRead {
  private constructor() {}

  /**
   * @anchor carrier-structure-fields
   * @throws {Failure<"carrier-fields", { name: string; }>} 原生节点需要 Int32。
   * @throws {Failure<string, object>} 缺少原生节点。
   */
  public static int(parent: CarrierBinaryNode, name: string): number {
    const node: CarrierBinaryNode = CarrierNodeRead.child(parent, name)
    if (node.type !== CarrierValue.Int32)
      throw new Failure('carrier-fields', '原生节点需要 Int32', { name: node.name })
    return new DataView(
      node.payload.buffer,
      node.payload.byteOffset,
      node.payload.byteLength,
    ).getInt32(0, true)
  }

  /**
   * @anchor carrier-structure-fields
   * @throws {Failure<string, object>} 缺少原生节点。
   */
  public static child(node: CarrierBinaryNode, name: string): CarrierBinaryNode {
    return Option.getOrThrowWith(
      Option.fromUndefinedOr(
        node.children.find((entry: CarrierBinaryNode): boolean => entry.name === name),
      ),
      (): Error => new Failure('carrier-fields', '缺少原生节点 ' + name, { parent: node.name }),
    )
  }
}
