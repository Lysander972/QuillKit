import { isDeepStrictEqual } from 'node:util'
import { Buffer } from 'node:buffer'
import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'
import { HjsonDocument } from '../foundation/hjson/HjsonDocument.ts'
import { CarrierBinary, CarrierValue, type CarrierBinaryNode } from './CarrierBinary.ts'
import { CarrierFields, CarrierNodeRead } from './CarrierFields.ts'
import { z } from 'zod'
import {
  CarrierIndex,
  CarrierIndexDevice,
  CarrierIndexGroup,
  type CarrierDeviceEntry,
  type CarrierIndexMember,
} from './CarrierIndex.ts'

export enum CarrierKind {
  Map = 'map',
  Mech = 'mech',
}

export abstract class StructureMember {
  declare private readonly memberNominal: never
}

export class StructureDevice extends StructureMember {
  declare private readonly deviceNominal: never

  public constructor(
    public readonly id: number,
    public readonly type: number,
    public readonly fields: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
  ) {
    super()
  }
}

export class StructureGroup extends StructureMember {
  declare private readonly groupNominal: never

  public constructor(
    public readonly source: Option.Option<string>,
    public readonly name: string,
    public readonly hide: Option.Option<boolean>,
    public readonly children: readonly StructureMember[],
  ) {
    super()
  }
}

export interface StructureView {
  readonly kind: CarrierKind
  readonly name: string
  readonly settings: Option.Option<Map<string, z.output<z.ZodJSONSchema>>>
  readonly children: readonly StructureMember[]
}

export interface CarrierStructureSources {
  readonly bytes: Uint8Array
  readonly index: string
  readonly map: Option.Option<string>
  readonly devices: ReadonlyMap<number, string>
}

export interface CarrierStructureRead {
  readonly view: StructureView
  readonly differences: readonly string[]
}

interface GroupOutput {
  readonly record: Map<string, z.output<z.ZodJSONSchema>>
  readonly node: CarrierBinaryNode
}

interface MemberOutputs {
  readonly entries: readonly z.output<z.ZodJSONSchema>[]
  readonly nodes: readonly CarrierBinaryNode[]
}

/** @anchor carrier-structure-model */
export class CarrierStructure {
  private static readonly deviceFields: ReadonlySet<string> = new Set([
    'pos',
    'rot',
    'quat',
    'scale',
    'enableManualWeld',
    'attach',
    'ignorePress',
    'linkFrom',
  ])
  private readonly devices: Map<number, StructureDevice> = new Map()
  private readonly groups: Map<string, CarrierIndexGroup> = new Map()
  private readonly binaryDevices: Map<number, CarrierBinaryNode> = new Map()
  private readonly writtenDevices: Map<number, string> = new Map()
  private readonly seenGroups: Set<string> = new Set()
  private readonly root: CarrierBinaryNode
  private readonly mech: CarrierBinaryNode
  private readonly view: StructureView
  private readonly differences: readonly string[]

  /**
   * @anchor carrier-structure-model
   * @throws {import('./CarrierBinary.ts').CarrierBinaryFailure} 载体二进制结构无效。
   * @throws {Failure<string, object>} 载体索引、原生节点或结构无效。
   */
  public static decode(
    kind: CarrierKind,
    name: string,
    sources: CarrierStructureSources,
  ): CarrierStructureRead {
    const structure: CarrierStructure = new CarrierStructure(kind, name, sources)
    return { view: structure.view, differences: structure.differences }
  }

  /**
   * @anchor carrier-structure-model
   * @throws {import('./CarrierBinary.ts').CarrierBinaryFailure} 载体二进制结构无效。
   * @throws {Failure<string, object>} 载体索引、原生节点或结构无效。
   */
  public static encode(
    previous: StructureView,
    sources: CarrierStructureSources,
    next: StructureView,
  ): CarrierStructureSources {
    return new CarrierStructure(previous.kind, previous.name, sources).apply(next)
  }

  /**
   * @anchor carrier-structure-model
   * @throws {import('./CarrierBinary.ts').CarrierBinaryFailure} 载体二进制结构无效。
   * @throws {Failure<string, object>} 载体索引、原生节点或结构无效。
   */
  public static create(view: StructureView): CarrierStructureSources {
    const name: string = view.kind === CarrierKind.Map ? '地图' : view.name
    const mech: CarrierBinaryNode = CarrierFields.scalar(name, CarrierValue.String, '')
    const root: CarrierBinaryNode =
      view.kind === CarrierKind.Mech
        ? mech
        : {
            ...CarrierFields.scalar('map', CarrierValue.Int32, 1),
            children: [
              CarrierFields.scalar('version', CarrierValue.Int32, 1),
              {
                name: 'setting',
                type: CarrierValue.Empty,
                payload: new Uint8Array(),
                children: [],
              },
              {
                name: 'mech',
                type: CarrierValue.Empty,
                payload: new Uint8Array(),
                children: [mech],
              },
            ],
          }
    return new CarrierStructure(view.kind, view.name, {
      bytes: CarrierBinary.write(root),
      index: 'list:[]',
      map: view.kind === CarrierKind.Map ? Option.some('version:1\nsetting:{}') : Option.none(),
      devices: new Map(),
    }).apply(view)
  }

  /**
   * @anchor carrier-structure-model
   * @throws {import('./CarrierBinary.ts').CarrierBinaryFailure} 载体二进制结构无效。
   * @throws {Failure<string, object>} 载体索引、原生节点或结构无效。
   */
  private constructor(
    kind: CarrierKind,
    name: string,
    private readonly sources: CarrierStructureSources,
  ) {
    this.root = CarrierBinary.read(sources.bytes)
    const mech: CarrierBinaryNode =
      kind === CarrierKind.Mech
        ? this.root
        : Option.getOrThrowWith(
            Option.fromUndefinedOr(CarrierNodeRead.child(this.root, 'mech').children.at(0)),
            (): Error => new Failure('carrier-structure', '地图缺少原生零件树', {}),
          )
    this.mech = mech
    const children: readonly StructureMember[] = this.readMembers(
      CarrierIndex.read(sources.index).members,
      '',
    )
    this.indexDevices(mech.children)
    this.view = {
      kind,
      name,
      settings:
        kind === CarrierKind.Map
          ? Option.some(
              HjsonDocument.object.parse(
                HjsonDocument.read(Option.getOrThrow(sources.map)).fields.get('setting'),
              ),
            )
          : Option.none(),
      children,
    }
    const differences: string[] = []
    if (Option.isSome(this.view.settings)) {
      differences.push(
        ...CarrierFields.differences(
          CarrierNodeRead.child(this.root, 'setting').children,
          this.view.settings.value,
          'settings',
        ),
      )
    }
    for (const device of this.devices.values()) {
      const native: Option.Option<CarrierBinaryNode> = Option.fromUndefinedOr(
        this.binaryDevices.get(device.id),
      )
      if (Option.isSome(native))
        differences.push(
          ...CarrierFields.differences(
            native.value.children,
            device.fields,
            '零件 ' + String(device.id),
          ),
        )
    }
    this.differences = differences
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 索引成员或零件目录无效。
   */
  private readMembers(
    members: readonly CarrierIndexMember[],
    prefix: string,
  ): readonly StructureMember[] {
    return members.map(
      /**
       * @throws {Failure<string, object>} 索引成员或零件目录无效。
       */
      (item: CarrierIndexMember, index: number): StructureMember => {
        if (item instanceof CarrierIndexDevice) return this.readDevice(item.entry)
        if (!(item instanceof CarrierIndexGroup))
          throw new Failure('carrier-structure', '未知索引成员', {})
        const record: ReadonlyMap<string, z.output<z.ZodJSONSchema>> = item.record
        const source: string = prefix + String(index)
        const name: string = z.string().parse(record.get('n'))
        this.groups.set(source, item)
        return new StructureGroup(
          Option.some(source),
          name,
          record.has('hide') ? Option.some(z.boolean().parse(record.get('hide'))) : Option.none(),
          this.readMembers(item.children, source + '/'),
        )
      },
    )
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 二进制零件 ID 重复或原生节点无效。
   */
  private indexDevices(nodes: readonly CarrierBinaryNode[]): void {
    for (const node of nodes) {
      if (node.type !== CarrierValue.Int32) {
        this.indexDevices(node.children)
        continue
      }
      if (node.name !== 'd') continue
      const id: number = CarrierNodeRead.int(node, 'index')
      if (!this.devices.has(id)) continue
      if (this.binaryDevices.has(id))
        throw new Failure('carrier-structure', '二进制零件 ID 重复', { id })
      this.binaryDevices.set(id, node)
    }
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 索引零件目录缺失。
   */
  private readDevice(entry: CarrierDeviceEntry): StructureDevice {
    const { deviceId: id, deviceType: type }: CarrierDeviceEntry = entry
    const text: Option.Option<string> = Option.fromUndefinedOr(this.sources.devices.get(id))
    if (Option.isNone(text)) throw new Failure('carrier-structure', '索引零件目录缺失', { id })
    const fields: Map<string, z.output<z.ZodJSONSchema>> = HjsonDocument.read(text.value).fields
    fields.delete('type')
    const device: StructureDevice = new StructureDevice(id, type, fields)
    this.devices.set(id, device)
    return device
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 载体类型、结构节点或粘连目标无效。
   */
  private apply(next: StructureView): CarrierStructureSources {
    if (next.kind !== this.view.kind)
      throw new Failure('carrier-structure', '载体类型由源文件确定', {})
    const changed: MemberOutputs = this.writeMembers(next.children)
    const devices: ReadonlyMap<number, string> = new Map(this.writtenDevices)
    this.validateAttachments(next.children, devices)
    const index: HjsonDocument = HjsonDocument.read(this.sources.index)
    const mech: CarrierBinaryNode = {
      ...this.mech,
      name:
        next.kind === CarrierKind.Mech && next.name !== this.view.name ? next.name : this.mech.name,
      children: changed.nodes,
    }
    let map: Option.Option<string> = this.sources.map
    let root: CarrierBinaryNode = mech
    if (this.view.kind === CarrierKind.Map && next.kind === CarrierKind.Map) {
      root = this.mapRoot(
        mech,
        Option.getOrThrow(this.view.settings),
        Option.getOrThrow(next.settings),
      )
      if (!isDeepStrictEqual(this.view.settings, next.settings)) {
        const document: HjsonDocument = HjsonDocument.read(Option.getOrThrow(map))
        document.fields.set('setting', Object.fromEntries(Option.getOrThrow(next.settings)))
        map = Option.some(document.text())
      }
    }
    const bytes: Uint8Array = CarrierBinary.write(root)
    const indexText: string = CarrierStructure.withIndex(index, changed.entries, this.sources.index)
    if (
      Buffer.from(bytes).equals(this.sources.bytes) &&
      indexText === this.sources.index &&
      isDeepStrictEqual(map, this.sources.map) &&
      isDeepStrictEqual(devices, this.sources.devices)
    )
      return this.sources
    return {
      map,
      bytes,
      index: indexText,
      devices,
    }
  }

  private static withIndex(
    document: HjsonDocument,
    entries: MemberOutputs['entries'],
    original: string,
  ): string {
    if (isDeepStrictEqual(document.fields.get('list'), entries)) return original
    const fields: Map<string, z.output<z.ZodJSONSchema>> = document.fields
    fields.set('list', [...entries])
    return document.text()
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 缺少原生节点。
   */
  private mapRoot(
    mech: CarrierBinaryNode,
    previous: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
    next: ReadonlyMap<string, z.output<z.ZodJSONSchema>>,
  ): CarrierBinaryNode {
    const directory: CarrierBinaryNode = CarrierNodeRead.child(this.root, 'mech')
    const setting: CarrierBinaryNode = CarrierNodeRead.child(this.root, 'setting')
    return {
      ...this.root,
      children: this.root.children.map((node: CarrierBinaryNode): CarrierBinaryNode => {
        if (node === directory)
          return {
            ...directory,
            children: directory.children.map((child: CarrierBinaryNode): CarrierBinaryNode =>
              child === this.mech ? mech : child,
            ),
          }
        if (node === setting)
          return {
            ...node,
            children: CarrierFields.merge(
              node.children.filter((field: CarrierBinaryNode): boolean => next.has(field.name)),
              previous,
              next,
              { deviceType: Option.none(), path: '' },
            ),
          }
        return node
      }),
    }
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 结构节点或零件写入无效。
   */
  private writeMembers(members: readonly StructureMember[]): MemberOutputs {
    const entries: z.output<z.ZodJSONSchema>[] = []
    const nodes: CarrierBinaryNode[] = []
    for (const member of members) {
      if (member instanceof StructureDevice) {
        nodes.push(this.writeDevice(member))
        entries.push(String(member.id) + '-' + String(member.type))
        continue
      }
      if (!(member instanceof StructureGroup))
        throw new Failure('carrier-structure', '未知结构节点', {})
      const group: GroupOutput = this.writeGroup(member)
      entries.push(Object.fromEntries(group.record))
      nodes.push(group.node)
    }
    return { entries, nodes }
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 分组来源不存在或重复。
   */
  private writeGroup(member: StructureGroup): GroupOutput {
    const source: Option.Option<string> = member.source
    const original: Option.Option<CarrierIndexGroup> = Option.flatMap(
      source,
      (key: string): Option.Option<CarrierIndexGroup> =>
        Option.fromUndefinedOr(this.groups.get(key)),
    )
    if (Option.isSome(source)) {
      if (Option.isNone(original) || this.seenGroups.has(source.value))
        throw new Failure('carrier-structure', '分组来源不存在或重复', { source: source.value })
      this.seenGroups.add(source.value)
    }
    const children: MemberOutputs = this.writeMembers(member.children)
    const record: Map<string, z.output<z.ZodJSONSchema>> = new Map(
      Option.getOrUndefined(original)?.record,
    )
    record.set('n', member.name)
    record.set('list', [...children.entries])
    if (Option.isSome(member.hide)) record.set('hide', member.hide.value)
    else record.delete('hide')
    return {
      record,
      node: {
        ...CarrierFields.scalar(
          member.name,
          CarrierValue.String,
          Option.contains(true)(member.hide) ? 'hide:true' : '',
        ),
        children: children.nodes,
      },
    }
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 零件身份或 ID 无效。
   * @fallback 新建零件没有旧字段，按空字段集计算结构差异。
   */
  private writeDevice(device: StructureDevice): CarrierBinaryNode {
    const id: number = device.id
    if (device.fields.has('type') || device.fields.has('index'))
      throw new Failure('carrier-structure', '零件身份由 id 与 type 声明', { id })
    if (this.writtenDevices.has(id)) throw new Failure('carrier-structure', '零件 ID 重复', { id })
    const previous: ReturnType<typeof Option.getOrUndefined<StructureDevice>> = this.devices.get(id)
    const original: Option.Option<CarrierBinaryNode> = Option.fromUndefinedOr(
      this.binaryDevices.get(id),
    )
    const source: Option.Option<string> = Option.fromUndefinedOr(this.sources.devices.get(id))
    if (
      Option.isSome(source) &&
      isDeepStrictEqual(previous, device) &&
      HjsonDocument.read(source.value).fields.get('type') === device.type
    )
      this.writtenDevices.set(id, source.value)
    else {
      const document: HjsonDocument = HjsonDocument.read(
        Option.getOrElse(source, (): string => '{}'),
      )
      const fields: Map<string, z.output<z.ZodJSONSchema>> = new Map(device.fields)
      fields.set('type', device.type)
      this.writtenDevices.set(id, document.text(fields))
    }
    const node: CarrierBinaryNode = Option.getOrElse(original, (): CarrierBinaryNode =>
      CarrierFields.scalar('d', CarrierValue.Int32, device.type),
    )
    const withType: CarrierBinaryNode =
      Option.isNone(original) || Buffer.from(original.value.payload).readInt32LE() !== device.type
        ? { ...node, payload: CarrierFields.scalar('d', CarrierValue.Int32, device.type).payload }
        : node
    const fields: readonly CarrierBinaryNode[] = CarrierFields.merge(
      withType.children.filter(
        (field: CarrierBinaryNode): boolean =>
          !CarrierStructure.deviceFields.has(field.name) || device.fields.has(field.name),
      ),
      previous?.fields ?? new Map<string, z.output<z.ZodJSONSchema>>(),
      device.fields,
      { deviceType: Option.some(device.type), path: '' },
    )
    return {
      ...withType,
      children: Option.isNone(original)
        ? [CarrierFields.scalar('index', CarrierValue.Int32, id), ...fields]
        : fields,
    }
  }

  /**
   * @anchor carrier-structure-model
   * @throws {Failure<string, object>} 粘连目标应是载体中的其他零件。
   */
  private validateAttachments(
    members: readonly StructureMember[],
    devices: ReadonlyMap<number, string>,
  ): void {
    for (const member of members) {
      if (member instanceof StructureGroup) this.validateAttachments(member.children, devices)
      else if (member instanceof StructureDevice && member.fields.has('attach')) {
        const ids: readonly number[] = z
          .array(z.int().nonnegative())
          .parse(member.fields.get('attach'))
        for (const id of ids)
          if (id === member.id || !devices.has(id))
            throw new Failure('carrier-structure', '粘连目标应是载体中的其他零件', {
              deviceId: member.id,
              targetId: id,
            })
      }
    }
  }
}
