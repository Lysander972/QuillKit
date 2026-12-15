import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { TsViewTypeKind, type TsViewType } from './TsViewAst.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
  PrintLocalAst,
} from '../device_context/DeviceContext.ts'
import { type ScriptGroup, ScriptGroupKind } from '../device_context/ScriptList.ts'
import { CallKind, type CallSignature } from '../local_ast/LocalAst.ts'
import { type ScriptParameter, VarTypeName } from '../vocabulary/Vocabulary.ts'
import { TsViewNames } from './TsViewNames.ts'

export enum ConstantKind {
  Value = 'value',
  Empty = 'empty',
  Canvas = 'canvas',
  Enum = 'enum',
}

/** @anchor bescript-ts-basis */
interface ExecutionIdentity {
  readonly scope: string
  readonly id: string
  readonly className: string
  readonly baseClassName: string
  readonly collidable: boolean
}

/** @anchor bescript-ts-basis */
interface DeviceIdentity extends ExecutionIdentity {
  readonly deviceRelativePath: string
  readonly namespaceName: string
  readonly internalCore: Option.Option<CoreIdentity>
}

/** @anchor bescript-ts-basis */
interface TargetMetadata {
  readonly deviceType: string
  readonly logicName: Option.Option<string>
}

interface CoreIdentity extends ExecutionIdentity, TargetMetadata {
  readonly carrierViewRelativePath: Option.Option<string>
}

/** @anchor bescript-ts-basis */
export interface PlatformType {
  readonly name: VarTypeName
  readonly tsName: string
  readonly bases: readonly VarTypeName[]
  readonly storage: TypeStorage
}

export enum TypeStorage {
  Value = 'value',
  Reference = 'reference',
}

/** @anchor bescript-ts-basis */
export interface ParameterSemantics {
  readonly typeName: string
  readonly valueType: VarTypeName
  readonly implicitString: boolean
  readonly constant: ConstantKind
  readonly enumName: Option.Option<string>
}

/** @anchor bescript-ts-basis */
interface PlatformMethodKey {
  readonly kind: CallKind
  readonly ownerType: Option.Option<string>
  readonly besName: string
}

export interface PlatformMethod extends PlatformMethodKey {
  readonly tsName: string
  readonly receiver: string
  readonly typeArguments: readonly VarTypeName[]
  readonly parameters: readonly ParameterSemantics[]
  readonly argumentOrder: readonly number[]
  readonly returnType: Option.Option<VarTypeName>
  readonly awaitMode: AwaitMode
  readonly advisory: Option.Option<string>
  readonly requiresCollision: boolean
}

export enum AwaitMode {
  Sync = 'Sync',
  Async = 'Async',
  TsAsync = 'TsAsync',
  ScriptAsync = 'ScriptAsync',
}

/** @anchor bescript-ts-basis */
export interface PlatformEvent {
  readonly name: string
  readonly parameters: readonly ScriptParameter[]
  readonly registrationName: string
  readonly summary: Option.Option<string>
}

/** @anchor bescript-ts-basis */
export interface PlatformEnum {
  readonly name: string
  readonly tsName: string
  readonly values: readonly PlatformEnumValue[]
}

/** @anchor bescript-ts-basis */
export interface PlatformEnumValue {
  readonly value: string
  readonly tsName: string
}

/** @anchor bescript-ts-basis */
export interface TargetMethod {
  readonly besName: string
  readonly tsName: string
  readonly parameters: readonly ScriptParameter[]
  readonly returnType: Option.Option<VarTypeName>
  readonly isPrivate: boolean
  readonly asynchronous: boolean
}

/** @anchor bescript-ts-basis */
export interface ActTarget {
  readonly scope: string
  readonly id: string
  readonly deviceType: string
  readonly logicName: Option.Option<string>
  readonly className: string
  readonly methods: readonly TargetMethod[]
}

/** @anchor bescript-ts-basis */
export interface ConversionBasisData {
  readonly identity: DeviceIdentity
  readonly targets: readonly ActTarget[]
  readonly types: readonly PlatformType[]
  readonly methods: readonly PlatformMethod[]
  readonly events: readonly PlatformEvent[]
  readonly enums: readonly PlatformEnum[]
  readonly canvasReferences: readonly CanvasReference[]
  readonly imageSlices: readonly ImageSliceReference[]
}

export interface CanvasReference {
  readonly guid: string
  readonly sourceRelativePath: string
  readonly name: string
}

interface PlatformValidation<Event extends PlatformEvent> {
  readonly types: readonly PlatformType[]
  readonly methods: readonly PlatformMethod[]
  readonly enums: readonly PlatformEnum[]
  readonly events: readonly Event[]
}

/** @anchor sdk-document-contract */
export class CompressionTable {
  private readonly signatures: Map<string, PlatformMethod> = new Map()
  public readonly families: ReadonlyMap<string, readonly PlatformMethod[]>
  public readonly actionNames: ReadonlySet<string>

  /**
   * @anchor sdk-document-contract
   * @throws {Failure<"compression-table", { original: string; compressed: string; }>} SDK 调用映射不是双射。
   */
  public constructor(methods: readonly PlatformMethod[]) {
    for (const method of methods) {
      const original: string = CompressionTable.originalKey(method)
      const compressed: string = CompressionTable.compressedKey(
        method.kind,
        method.ownerType,
        method.kind === CallKind.Function || method.kind === CallKind.ToolFunction
          ? method.receiver + '.' + method.tsName
          : method.tsName,
        method.typeArguments,
        method.argumentOrder.length,
      )
      if (this.signatures.has(original) || this.signatures.has(compressed))
        throw new Failure('compression-table', 'SDK 调用映射不是双射: ' + method.besName, {
          original,
          compressed,
        })
      this.signatures.set(original, method)
      this.signatures.set(compressed, method)
    }
    this.families = Map.groupBy(methods, (method: PlatformMethod): string =>
      JSON.stringify([method.kind, method.ownerType, method.receiver, method.tsName]),
    )
    this.actionNames = new Set(
      methods
        .filter((method: PlatformMethod): boolean => method.kind === CallKind.Action)
        .map((method: PlatformMethod): string => method.besName),
    )
  }

  public forward(
    kind: CallKind,
    ownerType: Option.Option<string>,
    besName: string,
  ): Option.Option<PlatformMethod> {
    return Option.fromUndefinedOr(
      this.signatures.get(CompressionTable.originalKey({ kind, ownerType, besName })),
    )
  }

  public reverse(
    kind: CallKind,
    ownerType: Option.Option<string>,
    path: string,
    typeArguments: readonly VarTypeName[],
    count: number,
  ): Option.Option<PlatformMethod> {
    return Option.fromUndefinedOr(
      this.signatures.get(
        CompressionTable.compressedKey(kind, ownerType, path, typeArguments, count),
      ),
    )
  }

  private static originalKey(method: PlatformMethodKey): string {
    return JSON.stringify(['bescript', method.kind, method.ownerType, method.besName])
  }

  private static compressedKey(
    kind: CallKind,
    ownerType: Option.Option<string>,
    path: string,
    types: readonly VarTypeName[],
    count: number,
  ): string {
    return JSON.stringify([
      'typescript',
      kind === CallKind.ToolFunction ? 'fun' : kind,
      ownerType,
      path,
      types,
      count,
    ])
  }
}

/** @anchor bescript-ts-basis */
export class ConversionBasis {
  private static readonly compressionTables: WeakMap<readonly PlatformMethod[], CompressionTable> =
    new WeakMap()

  /** @anchor bescript-ts-basis */
  private constructor(
    public readonly data: ConversionBasisData,
    public readonly compression: CompressionTable,
    public readonly editImageSlices: (edits: readonly ImageSliceReference[]) => void,
  ) {}

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", {}>} 图片切片修改需要工程事务。
   */
  public static rejectImageSliceEdits(this: void, edits: readonly ImageSliceReference[]): void {
    if (edits.length > 0) throw new Failure('conversion-basis', '图片切片修改需要工程事务', {})
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<string, object>} 零件相对路径无效。
   */
  public static create(
    data: ConversionBasisData,
    editImageSlices: (
      edits: readonly ImageSliceReference[],
    ) => void = ConversionBasis.rejectImageSliceEdits,
  ): ConversionBasis {
    WorkspacePaths.require(data.identity.deviceRelativePath)
    const compression: CompressionTable = ConversionBasis.validatePlatform(data)
    ConversionBasis.validateTargets(data.targets)
    return new ConversionBasis(data, compression, editImageSlices)
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", {}>} act ID 与类型必须为十进制数字。
   */
  private static validateTargets(targets: readonly ActTarget[]): void {
    ConversionBasis.unique(
      targets.map((target: ActTarget): string => JSON.stringify([target.scope, target.id])),
      'act 目标',
    )
    ConversionBasis.unique(
      targets.map((target: ActTarget): string => target.className),
      'act 类型',
    )
    for (const target of targets) {
      if (!ConversionBasis.decimal(target.id) || !ConversionBasis.decimal(target.deviceType))
        throw new Failure('conversion-basis', 'act ID 与类型必须为十进制数字', {})
    }
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", { besName: string; }>} 平台参数映射必须是完整的双向排列。
   * @throws {Failure<"compression-table", {}>} SDK 调用映射不是双射。
   */
  public static validatePlatform<Event extends PlatformEvent>(
    data: PlatformValidation<Event>,
    eventKey: (event: Event) => string = (event: Event): string => event.name,
  ): CompressionTable {
    ConversionBasis.unique(
      data.types.map((type: PlatformType): string => type.name),
      '平台类型',
    )
    ConversionBasis.unique(
      data.types.map((type: PlatformType): string => type.tsName),
      'TS 类型',
    )
    ConversionBasis.unique(data.events.map(eventKey), '平台事件')
    ConversionBasis.unique(
      data.enums.map((item: PlatformEnum): string => item.name),
      '平台枚举',
    )
    const existing: Option.Option<CompressionTable> = Option.fromUndefinedOr(
      ConversionBasis.compressionTables.get(data.methods),
    )
    if (Option.isSome(existing)) return existing.value
    for (const method of data.methods) {
      if (
        method.argumentOrder.length !== method.parameters.length ||
        new Set(method.argumentOrder).size !== method.parameters.length ||
        method.argumentOrder.some(
          (index: number): boolean =>
            !Number.isInteger(index) || index < 0 || index >= method.parameters.length,
        )
      )
        throw new Failure(
          'conversion-basis',
          '平台参数映射必须是完整的双向排列: ' + method.besName,
          { besName: method.besName },
        )
    }
    const table: CompressionTable = new CompressionTable(data.methods)
    ConversionBasis.compressionTables.set(data.methods, table)
    return table
  }

  /** @anchor bescript-ts-basis */
  public type(name: VarTypeName): string {
    return Option.getOrThrow(
      Option.fromNullishOr(
        this.data.types.find((type: PlatformType): boolean => type.name === name),
      ),
    ).tsName
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", {}>} 必须使用明确的平台类型。
   */
  public fromType(node: TsViewType): VarTypeName {
    if (node.kind !== TsViewTypeKind.Reference || node.arguments.length !== 0)
      throw new Failure('conversion-basis', '必须使用明确的平台类型', {})
    const name: string = node.name
    return Option.getOrThrow(
      Option.fromNullishOr(
        this.data.types.find((type: PlatformType): boolean => type.tsName === name),
      ),
    ).name
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", { actual: VarTypeName; expected: VarTypeName; }>} 平台类型不兼容。
   */
  public assignable(actual: VarTypeName, expected: VarTypeName): void {
    if (this.isAssignable(actual, expected)) return
    throw new Failure('conversion-basis', '平台类型不兼容: ' + actual + ' → ' + expected, {
      actual,
      expected,
    })
  }

  public isAssignable(actual: VarTypeName, expected: VarTypeName): boolean {
    const pending: VarTypeName[] = [actual]
    const seen: Set<VarTypeName> = new Set()
    while (pending.length > 0) {
      const current: VarTypeName = Option.getOrThrow(Option.fromNullishOr(pending.pop()))
      if (current === expected) return true
      if (seen.has(current)) continue
      seen.add(current)
      pending.push(
        ...Option.getOrThrow(
          Option.fromNullishOr(
            this.data.types.find((type: PlatformType): boolean => type.name === current),
          ),
        ).bases,
      )
    }
    return false
  }

  /**
   * @throws {Failure<"conversion-basis", {}>} 平台类型不兼容。
   */
  public checkVariableArgument(actual: VarTypeName, parameter: ParameterSemantics): void {
    if (parameter.valueType === VarTypeName.Any || parameter.implicitString) return
    this.assignable(actual, parameter.valueType)
  }

  /** @anchor bescript-ts-basis */
  public findMethod(call: CallSignature): Option.Option<PlatformMethod> {
    return this.compression.forward(call.kind, call.ownerType, call.functionName)
  }

  /**
   * @anchor bescript-ts-basis
   * @fallback 机械产生器使用内部核心执行脚本，其他零件使用自身身份。
   */
  public static executionIdentity(identity: DeviceIdentity): ExecutionIdentity {
    return Option.getOrElse(identity.internalCore, (): ExecutionIdentity => identity)
  }

  /** @anchor bescript-ts-basis */
  public isCurrent(target: ActTarget): boolean {
    const { scope, id }: ExecutionIdentity = ConversionBasis.executionIdentity(this.data.identity)
    return target.scope === scope && target.id === id
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", { functionName: string; targets: string[]; }>} act 目标不唯一或缺失。
   */
  public target(call: CallSignature): ActTarget {
    const { scope, id }: ExecutionIdentity = ConversionBasis.executionIdentity(this.data.identity)
    const candidates: ActTarget[] = this.data.targets.filter(
      (target: ActTarget): boolean =>
        target.scope === scope && ConversionBasis.matchesTarget(call, target, id),
    )
    if (candidates.length > 1)
      throw new Failure('conversion-basis', 'ambiguous-target: ' + call.functionName, {
        functionName: call.functionName,
        targets: candidates.map((target: ActTarget): string => target.id),
      })
    if (candidates.length === 0)
      throw new Failure('conversion-basis', '缺少 act 目标闭包: ' + call.functionName, {
        functionName: call.functionName,
      })
    return Option.getOrThrow(Option.fromNullishOr(candidates[0]))
  }

  /** @anchor bescript-ts-basis */
  public static matchesTarget(call: CallSignature, target: ActTarget, ownId: string): boolean {
    if (!Option.contains(target.deviceType)(call.ownerType)) return false
    const name: string = Option.getOrThrow(call.ownerName)
    if (call.ownerNameIsAlias) return Option.contains(name)(target.logicName)
    if (name === 'this') return target.id === ownId
    return ConversionBasis.decimal(name) && BigInt(target.id) === BigInt(name)
  }

  /**
   * @anchor bescript-ts-basis
   * @fallback 执行身份是零件本身时，从当前 Context 读取类型和逻辑名。
   */
  public static currentTarget(
    context: BescriptDeviceContext<PrintLocalAst>,
    basis: ConversionBasisData,
  ): ActTarget {
    const execution: ExecutionIdentity = ConversionBasis.executionIdentity(basis.identity)
    const metadata: TargetMetadata = Option.getOrElse(
      basis.identity.internalCore,
      (): TargetMetadata => ({
        deviceType: String(context.metadata.deviceType),
        logicName: context.metadata.logicName,
      }),
    )
    return {
      scope: execution.scope,
      id: execution.id,
      className: execution.className,
      deviceType: metadata.deviceType,
      logicName: metadata.logicName,
      methods: context.scriptGroups
        .filter(
          (group: ScriptGroup<DeviceFunction<PrintLocalAst>>): boolean =>
            group.kind === ScriptGroupKind.Custom,
        )
        .flatMap((group: ScriptGroup<DeviceFunction<PrintLocalAst>>): TargetMethod[] =>
          group.entries.map(
            /**
             * @throws {Failure<"ts-view-names", {}>} 名称无法往返编码。
             */
            (item: DeviceFunction<PrintLocalAst>): TargetMethod => ({
              besName: item.binding.name,
              tsName: TsViewNames.encode(item.binding.name),
              parameters: item.ast.header.parameters,
              returnType: Option.map(
                item.ast.header.returnParameter,
                (parameter: ScriptParameter): VarTypeName => parameter.typeName,
              ),
              isPrivate: item.ast.header.isPrivate || item.binding.isPrivate,
              asynchronous: false,
            }),
          ),
        ),
    }
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", {}>} 当前 act 目标身份与转换依据不一致。
   */
  public withCurrentTarget(own: ActTarget): ConversionBasis {
    if (!this.isCurrent(own))
      throw new Failure('conversion-basis', '当前 act 目标身份与转换依据不一致', {})
    const targets: readonly ActTarget[] = [
      ...this.data.targets.filter((target: ActTarget): boolean => !this.isCurrent(target)),
      { ...own, methods: this.withInheritedMethods(own.methods) },
    ]
    ConversionBasis.validateTargets(targets)
    return new ConversionBasis({ ...this.data, targets }, this.compression, this.editImageSlices)
  }

  private withInheritedMethods(methods: readonly TargetMethod[]): readonly TargetMethod[] {
    const local: ReadonlySet<string> = new Set(
      methods.map((method: TargetMethod): string => method.besName),
    )
    const inherited: Option.Option<ActTarget> = Option.fromUndefinedOr(
      this.data.targets.find((target: ActTarget): boolean => this.isCurrent(target)),
    )
    return [
      ...methods,
      ...Option.toArray(inherited).flatMap((target: ActTarget): readonly TargetMethod[] =>
        target.methods.filter((method: TargetMethod): boolean => !local.has(method.besName)),
      ),
    ]
  }

  /** @anchor bescript-ts-basis */
  public withCurrentMethods(methods: readonly TargetMethod[]): ConversionBasis {
    return new ConversionBasis(
      {
        ...this.data,
        targets: this.data.targets.map((target: ActTarget): ActTarget =>
          this.isCurrent(target)
            ? { ...target, methods: this.withInheritedMethods(methods) }
            : target,
        ),
      },
      this.compression,
      this.editImageSlices,
    )
  }

  /** @anchor bescript-ts-basis */
  private static decimal(value: string): boolean {
    return (
      value.length > 0 &&
      value.split('').every((character: string): boolean => character >= '0' && character <= '9')
    )
  }

  /**
   * @anchor bescript-ts-basis
   * @throws {Failure<"conversion-basis", { label: string; }>} 映射名称重复。
   */
  private static unique(names: readonly string[], label: string): void {
    if (new Set(names).size !== names.length)
      throw new Failure('conversion-basis', label + '映射重复', { label })
  }
}
import type { ImageSliceReference } from '../../../../canvas/ImageSlice.ts'
