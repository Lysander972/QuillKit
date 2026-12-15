import { Failure } from '../../foundation/failures/Failure.ts'
import { posix, type ParsedPath } from 'node:path'
import { CallKind, LocalAstNodes } from '../language/format/local_ast/LocalAst.ts'
import { Option } from 'effect'
import {
  LogicalCarrier,
  LogicalGuidAsset,
  LogicalScriptGroup,
  type LogicalDevice,
  type LogicalEntity,
  type LogicalEntitySnapshot,
  type LogicalScriptEntry,
  LogicalEntityKind,
} from '../../project/LogicalEntities.ts'
import type { ActionTargetResolution, CallGraph } from '../analysis/CallGraph.ts'
import type { MethodAnalysis, SymbolDiagnostic, SymbolMethod } from '../analysis/SymbolTable.ts'
import {
  DeviceContextSchema,
  type BescriptDeviceContext,
  type DeviceFunction,
} from '../language/format/device_context/DeviceContext.ts'
import type { LocalAstNode } from '../language/format/local_ast/LocalAst.ts'
import { GlobalVariableSchema } from '../language/format/device_context/GlobalVariables.ts'
import { type ScriptGroup, ScriptGroupKind } from '../language/format/device_context/ScriptList.ts'
import { DeviceTsConverter } from '../language/format/ts_conversion/DeviceTsConverter.ts'
import type { ConversionBasisData } from '../language/format/ts_conversion/ConversionBasis.ts'
import { TsViewNames } from '../language/format/ts_conversion/TsViewNames.ts'
import {
  ConversionBasis,
  type ActTarget,
  type TargetMethod,
  type CanvasReference,
} from '../language/format/ts_conversion/ConversionBasis.ts'
import { SdkDocument, CollisionPolicy, type SdkPlatformData } from './SdkDocument.ts'
import { DerivedViewPaths } from '../../project/DerivedViewPaths.ts'

/** @anchor semantic-assembly */
export interface SemanticAssemblyInput {
  readonly entities: LogicalEntitySnapshot
  readonly analysis: CallGraph
  readonly platform: SdkPlatformData
}

/** @anchor semantic-assembly */
export interface SemanticDevice {
  readonly declaration: LogicalDevice
  readonly context: BescriptDeviceContext
  readonly conversionBasis: ConversionBasisData
}

export interface ResolvedSemanticDevice extends SemanticDevice {
  readonly referenceTarget: ActTarget
  readonly executionTarget: ActTarget
}

/** @anchor semantic-assembly */
export class SemanticAssembly {
  private constructor() {}

  /**
   * @anchor semantic-assembly
   * @throws {import('../../project/GuidFormat.ts').GuidConflictFailure} 索引中存在重复 GUID。
   * @throws {Failure<string, object>} 语义装配、SDK 平台或来源绑定无效。
   */
  public static assemble(input: SemanticAssemblyInput): readonly ResolvedSemanticDevice[] {
    return SemanticAssembly.resolve(input, SemanticAssembly.devices(input))
  }

  /**
   * @anchor semantic-assembly
   * @throws {import('../../project/GuidFormat.ts').GuidConflictFailure} 索引中存在重复 GUID。
   * @throws {Failure<"conversion-basis", { label: string; }>} 平台名称映射重复。
   * @throws {Failure<"conversion-basis", { besName: string; }>} 平台参数映射必须是完整的双向排列。
   * @throws {Failure<"compression-table", { original: string; compressed: string; }>} SDK 调用映射不是双射。
   * @throws {Failure<"semantic-assembly", object>} 缺少脚本来源或动作目标不唯一。
   * @throws {Failure<string, object>} SDK 平台文档无效。
   */
  public static resolve(
    input: SemanticAssemblyInput,
    devices: readonly SemanticDevice[],
  ): readonly ResolvedSemanticDevice[] {
    input.entities.guidIndex.requireUnique()
    SdkDocument.validatePlatform(input.platform)
    SemanticAssembly.requireSources(input)
    return SemanticAssembly.resolveTargets(devices, input.analysis)
  }

  /**
   * @anchor semantic-assembly
   * @throws {Failure<string, object>} 零件上下文、脚本来源或导入核心无效。
   */
  public static devices(input: SemanticAssemblyInput): readonly SemanticDevice[] {
    const groups: ReadonlyMap<string, readonly LogicalScriptGroup[]> = Map.groupBy(
      input.entities.entities.flatMap((entity: LogicalEntity): LogicalScriptGroup[] =>
        entity instanceof LogicalScriptGroup ? [entity] : [],
      ),
      (group: LogicalScriptGroup): string => group.parentEntityId,
    )
    const methods: ReadonlyMap<string, SymbolMethod> = input.analysis.table.methodsByKey
    const canvasReferences: readonly CanvasReference[] = SemanticAssembly.canvasReferences(
      input.entities,
    )
    return input.analysis.table.devices.map(
      /**
       * @anchor semantic-assembly
       * @throws {Failure<string, object>} 零件上下文、脚本来源或导入核心无效。
       */
      (device: LogicalDevice): SemanticDevice =>
        SemanticAssembly.device(input, device, groups, methods, canvasReferences),
    )
  }

  /**
   * @anchor semantic-assembly
   * @throws {Failure<string, object>} 实体类型不符。
   * @throws {Failure<"semantic-assembly", { listRelativePath: string; index: number; name: string; }>} 脚本来源缺失。
   */
  private static requireSources(input: SemanticAssemblyInput): void {
    const first: Option.Option<SymbolDiagnostic> = Option.fromUndefinedOr(
      input.analysis.table.diagnostics[0],
    )
    if (Option.isSome(first)) {
      const diagnostic: SymbolDiagnostic = first.value
      const method: SymbolMethod = Option.getOrThrow(
        Option.fromUndefinedOr(input.analysis.table.methodsByKey.get(diagnostic.key)),
      )
      const group: LogicalScriptGroup = input.entities
        .entity(method.groupId)
        .require(LogicalScriptGroup)
      const index: number = group.entries.findIndex(
        (_entry: LogicalScriptEntry, position: number): boolean =>
          group.methodKey(position) === method.key,
      )
      throw new Failure(
        'semantic-assembly',
        `missing-source ${group.listRelativePath} [${String(index)}] ${method.bindingName}`,
        { listRelativePath: group.listRelativePath, index, name: method.bindingName },
      )
    }
  }

  /**
   * @anchor semantic-assembly
   * @throws {Failure<"semantic-assembly", object>} 动作目标不唯一或缺失。
   * @throws {Failure<"conversion-basis", {}>} act 目标不唯一或缺失。
   * @throws {Failure<string, object>} 调用图方法键必须存在。
   */
  private static resolveTargets(
    devices: readonly SemanticDevice[],
    analysis: CallGraph,
  ): readonly ResolvedSemanticDevice[] {
    const byId: Map<string, SemanticDevice> = new Map()
    const actions: ReadonlyMap<string, readonly ActionTargetResolution[]> = Map.groupBy(
      Array.from(analysis.actionTargets.values()).flat(),
      (site: ActionTargetResolution): string =>
        Option.getOrThrow(Option.fromUndefinedOr(analysis.table.methodsByKey.get(site.from)))
          .deviceKey,
    )
    const scopes: ReadonlyMap<string, readonly SemanticDevice[]> = Map.groupBy(
      devices,
      (device: SemanticDevice): string => device.conversionBasis.identity.scope,
    )
    const targets: Map<SemanticDevice, ActTarget> = new Map()
    for (const device of devices) {
      byId.set(device.declaration.id, device)
      targets.set(device, ConversionBasis.currentTarget(device.context, device.conversionBasis))
    }
    const dependencies: ReadonlyMap<SemanticDevice, readonly SemanticDevice[]> = new Map(
      devices.map(
        /**
         * @anchor semantic-assembly
         * @throws {Failure<"semantic-assembly", object>} 动作目标不唯一或缺失。
         */
        (device: SemanticDevice): [SemanticDevice, readonly SemanticDevice[]] => [
          device,
          SemanticAssembly.dependencies(
            device,
            scopes,
            targets,
            byId,
            Option.toArray(Option.fromUndefinedOr(actions.get(device.declaration.id))).flat(),
          ),
        ],
      ),
    )
    const callers: Map<SemanticDevice, SemanticDevice[]> = new Map()
    for (const [caller, referenced] of dependencies) {
      for (const target of referenced) {
        if (!callers.has(target)) callers.set(target, [])
        Option.getOrThrow(Option.fromNullishOr(callers.get(target))).push(caller)
      }
    }
    const pending: Set<SemanticDevice> = new Set(devices)
    while (pending.size > 0) {
      const device: SemanticDevice = Option.getOrThrow(
        Option.fromUndefinedOr(pending.values().next().value),
      )
      pending.delete(device)
      const referenced: readonly SemanticDevice[] = Option.getOrThrow(
        Option.fromNullishOr(dependencies.get(device)),
      )
      const basis: ConversionBasisData = SemanticAssembly.basis(device, referenced, targets)
      const conversion: ConversionBasis = DeviceTsConverter.resolve(device.context, basis)
      const own: ActTarget = Option.getOrThrowWith(
        Option.fromUndefinedOr(
          conversion.data.targets.find((target: ActTarget): boolean =>
            conversion.isCurrent(target),
          ),
        ),
        (): Error =>
          new Failure('semantic-assembly', '缺少当前执行身份的转换目标：' + device.declaration.id, {
            id: device.declaration.id,
          }),
      )
      const previous: ActTarget = Option.getOrThrow(Option.fromNullishOr(targets.get(device)))
      // 异步标记只会由 false 变为 true；只有新增异步方法时才重新处理调用者。
      if (
        previous.methods.some(
          (method: TargetMethod, index: number): boolean =>
            !method.asynchronous &&
            Option.getOrThrow(Option.fromUndefinedOr(own.methods[index])).asynchronous,
        )
      ) {
        targets.set(device, { ...own, methods: own.methods.slice(0, previous.methods.length) })
        for (const caller of Option.toArray(Option.fromNullishOr(callers.get(device))).flat())
          pending.add(caller)
      }
    }
    return devices.map((device: SemanticDevice): ResolvedSemanticDevice => {
      const core: ConversionBasisData['identity']['internalCore'] =
        device.conversionBasis.identity.internalCore
      const editableTargets: readonly SemanticDevice[] = Option.isSome(core)
        ? Option.toArray(Option.fromUndefinedOr(scopes.get(core.value.scope))).flat()
        : Option.getOrThrow(Option.fromNullishOr(dependencies.get(device)))
      return {
        ...device,
        conversionBasis: SemanticAssembly.basis(device, editableTargets, targets),
        executionTarget: Option.getOrThrow(Option.fromUndefinedOr(targets.get(device))),
        referenceTarget: SemanticAssembly.externalTarget(device, targets),
      }
    })
  }

  public static canvasReferences(entities: LogicalEntitySnapshot): readonly CanvasReference[] {
    return entities.entities.flatMap((entity: LogicalEntity): readonly CanvasReference[] =>
      entity instanceof LogicalGuidAsset && entity.kind === LogicalEntityKind.Canvas
        ? [
            {
              guid: entity.guid,
              sourceRelativePath: entity.primaryRelativePath,
              name: SemanticAssembly.pathName(entity.primaryRelativePath),
            },
          ]
        : [],
    )
  }

  public static pathName(sourceRelativePath: string): string {
    const { dir, name }: ParsedPath = posix.parse(sourceRelativePath)
    return TsViewNames.qualified(dir.length === 0 ? [name] : [...dir.split('/'), name])
  }

  public static className(device: LogicalDevice): string {
    const name: string = Option.match(device.fields.logicName, {
      onNone: (): string => 'anonymous',
      onSome: TsViewNames.encode,
    })
    return 'Device_' + name + '_' + String(device.deviceId)
  }

  /**
   * @anchor semantic-assembly
   * @throws {Failure<string, object>} 实体类型不符。
   * @throws {Failure<"semantic-assembly", object>} 符号表缺少绑定或导入机械核心不唯一。
   * @throws {Failure<"device-context", {}>} 事件组必须携带事件名，自定义组不能携带事件名。
   * @throws {Failure<"global-variables", { name: string; }>} 全局变量名重复。
   */
  private static device(
    input: SemanticAssemblyInput,
    device: LogicalDevice,
    groups: ReadonlyMap<string, readonly LogicalScriptGroup[]>,
    methods: ReadonlyMap<string, SymbolMethod>,
    canvasReferences: readonly CanvasReference[],
  ): SemanticDevice {
    const carrier: LogicalCarrier = input.entities
      .entity(device.parentEntityId)
      .require(LogicalCarrier)
    const identity: ConversionBasisData['identity'] = {
      deviceRelativePath: device.primaryRelativePath,
      scope: carrier.id,
      id: String(device.deviceId),
      namespaceName: SemanticAssembly.pathName(carrier.primaryRelativePath),
      className: SemanticAssembly.className(device),
      baseClassName: 'DeviceType_' + String(device.deviceType),
      collidable: SemanticAssembly.collidable(input.platform, carrier, device),
      internalCore: device.isMechGenerator
        ? Option.some(SemanticAssembly.generatorCore(input, device))
        : Option.none(),
    }
    const scriptGroups: ScriptGroup<DeviceFunction>[] = []
    for (const group of Option.toArray(Option.fromNullishOr(groups.get(device.id))).flat()) {
      const kind: ScriptGroupKind = Option.isSome(group.eventName)
        ? ScriptGroupKind.Event
        : ScriptGroupKind.Custom
      const entries: DeviceFunction[] = group.entries.flatMap(
        /**
         * @anchor semantic-assembly
         * @throws {Failure<"semantic-assembly", { listRelativePath: string; index: number; name: string; }>} 符号表缺少绑定。
         */
        (binding: LogicalScriptEntry, index: number): DeviceFunction[] => {
          const key: string = group.methodKey(index)
          const method: SymbolMethod = Option.getOrThrowWith(
            Option.fromUndefinedOr(methods.get(key)),
            (): Error =>
              new Failure(
                'semantic-assembly',
                `符号表缺少绑定 ${group.listRelativePath} [${String(index)}] ${binding.name}`,
                { listRelativePath: group.listRelativePath, index, name: binding.name },
              ),
          )
          if (Option.isNone(method.analysis)) return []
          const source: MethodAnalysis = method.analysis.value
          return [
            {
              ast: source.ast,
              binding: {
                origin: binding.origin,
                name: binding.name,
                guid: binding.guid,
                isPrivate: binding.private,
                sourceRelativePath: source.sourceRelativePath,
              },
            },
          ]
        },
      )
      scriptGroups.push({ kind, eventName: group.eventName, entries })
    }
    const context: BescriptDeviceContext = DeviceContextSchema.validateGroups({
      metadata: { deviceType: device.deviceType, ...device.fields },
      globalVariables: GlobalVariableSchema.parse(
        Option.getOrThrow(
          Option.fromNullishOr(input.analysis.table.globalVariables.get(device.id)),
        ),
      ),
      scriptGroups,
    })
    return {
      declaration: device,
      context,
      conversionBasis: {
        ...input.platform,
        events: input.platform.events.filter(
          (event: SdkPlatformData['events'][number]): boolean =>
            event.deviceTypeId === device.deviceType,
        ),
        identity,
        targets: [],
        canvasReferences,
        imageSlices: input.entities.imageSliceReferences(),
      },
    }
  }

  /**
   * @anchor semantic-assembly
   * @throws {Failure<"semantic-assembly", { relativePath: string; }>} 导入机械必须有唯一核心。
   * @throws {Failure<string, object>} 零件相对路径或 class 名无效。
   */
  private static generatorCore(
    input: SemanticAssemblyInput,
    device: LogicalDevice,
  ): Option.Option.Value<ConversionBasisData['identity']['internalCore']> {
    const type: string = Option.getOrThrow(
      Option.fromUndefinedOr(input.analysis.table.coreDeviceTypes.get(LogicalEntityKind.Mech)),
    )
    const className: string = SemanticAssembly.className(device) + '_VirtualCore'
    const imported: Option.Option<LogicalCarrier> = Option.flatMap(
      device.fields.mechFileGuid,
      (guid: string): Option.Option<LogicalCarrier> =>
        Option.fromUndefinedOr(input.analysis.table.mechsByGuid.get(guid)),
    )
    if (Option.isNone(imported))
      return {
        scope: device.id,
        id: '0',
        deviceType: type,
        logicName: Option.none(),
        className,
        baseClassName: 'DeviceType_' + type,
        collidable: false,
        carrierViewRelativePath: Option.none(),
      }
    const cores: readonly LogicalDevice[] = input.analysis.table.devices.filter(
      (item: LogicalDevice): boolean =>
        item.parentEntityId === imported.value.id && String(item.deviceType) === type,
    )
    if (cores.length !== 1)
      throw new Failure('semantic-assembly', '导入机械必须有唯一核心', {
        relativePath: imported.value.primaryRelativePath,
      })
    const core: LogicalDevice = Option.getOrThrow(Option.fromUndefinedOr(cores[0]))
    return {
      scope: imported.value.id,
      id: String(core.deviceId),
      deviceType: type,
      logicName: core.fields.logicName,
      className,
      baseClassName: SemanticAssembly.pathName(imported.value.primaryRelativePath) + '.CarrierCore',
      collidable: SemanticAssembly.collidable(input.platform, imported.value, core),
      carrierViewRelativePath: Option.some(DerivedViewPaths.ts(imported.value.primaryRelativePath)),
    }
  }

  private static collidable(
    platform: SdkPlatformData,
    carrier: LogicalCarrier,
    device: LogicalDevice,
  ): boolean {
    const id: string = String(device.deviceType)
    const policy: Option.Option<CollisionPolicy> = Option.fromUndefinedOr(
      platform.collidable.get(id),
    )
    const unbound: boolean = Option.isNone(device.fields.stickToBone)
    const mech: boolean = carrier.kind === LogicalEntityKind.Mech
    return Option.exists(policy, (value: CollisionPolicy): boolean =>
      value === CollisionPolicy.Mech
        ? mech
        : value === CollisionPolicy.MechUnbound
          ? mech && unbound
          : value === CollisionPolicy.Unbound && unbound,
    )
  }

  /**
   * @anchor semantic-assembly
   * @throws {Failure<"semantic-assembly", object>} 动作目标不唯一或缺失。
   */
  private static dependencies(
    device: SemanticDevice,
    scopes: ReadonlyMap<string, readonly SemanticDevice[]>,
    targets: ReadonlyMap<SemanticDevice, ActTarget>,
    byId: ReadonlyMap<string, SemanticDevice>,
    actions: readonly ActionTargetResolution[],
  ): readonly SemanticDevice[] {
    const identity: ConversionBasisData['identity'] = device.conversionBasis.identity
    const effective: Pick<ActTarget, 'scope' | 'id'> = ConversionBasis.executionIdentity(identity)
    const candidates: readonly SemanticDevice[] = Option.toArray(
      Option.fromUndefinedOr(scopes.get(effective.scope)),
    ).flat()
    const selected: Set<SemanticDevice> = new Set(
      Option.isSome(identity.internalCore)
        ? candidates.filter(
            (candidate: SemanticDevice): boolean =>
              String(candidate.declaration.deviceId) === effective.id,
          )
        : [],
    )
    for (const site of actions) {
      if (Option.isNone(site.targetDeviceKey))
        throw new Failure(
          'semantic-assembly',
          (site.candidateCount === 0 ? 'missing-target ' : 'ambiguous-target ') +
            device.declaration.primaryRelativePath +
            ': ' +
            site.call.functionName,
          { location: site.location, functionName: site.call.functionName },
        )
      const target: SemanticDevice = Option.getOrThrow(
        Option.fromUndefinedOr(byId.get(site.targetDeviceKey.value)),
      )
      if (target !== device) selected.add(target)
    }
    for (const target of SemanticAssembly.disabledTargets(device, candidates, targets))
      selected.add(target)
    return [...selected]
  }

  // 调用图只覆盖启用的语句，打印仍需为禁用代码保留可往返的目标类型。
  /**
   * @anchor semantic-assembly
   * @throws {Failure<"semantic-assembly", { primaryRelativePath: string; functionName: string; }>} 禁用代码的动作目标不唯一或缺失。
   */
  private static disabledTargets(
    device: SemanticDevice,
    candidates: readonly SemanticDevice[],
    targets: ReadonlyMap<SemanticDevice, ActTarget>,
  ): readonly SemanticDevice[] {
    const own: ActTarget = Option.getOrThrow(Option.fromNullishOr(targets.get(device)))
    const selected: Set<SemanticDevice> = new Set()
    const nodes: LocalAstNode[] = device.context.scriptGroups.flatMap(
      (group: ScriptGroup<DeviceFunction>): LocalAstNode[] =>
        group.entries.flatMap((entry: DeviceFunction): readonly LocalAstNode[] =>
          LocalAstNodes.byLevel(entry.ast.nodes).filter(
            (node: LocalAstNode): boolean => entry.ast.header.skip || node.disabled,
          ),
        ),
    )
    for (const node of nodes) {
      if (Option.isNone(node.call)) continue
      const call: Option.Option.Value<LocalAstNode['call']> = node.call.value
      if (call.kind !== CallKind.Action) continue
      const local: boolean = ConversionBasis.matchesTarget(call, own, own.id)
      const external: readonly SemanticDevice[] = candidates.filter(
        (candidate: SemanticDevice): boolean =>
          String(candidate.declaration.deviceId) !== own.id &&
          ConversionBasis.matchesTarget(
            call,
            SemanticAssembly.externalTarget(candidate, targets),
            own.id,
          ),
      )
      if (external.length + Number(local) !== 1)
        throw new Failure(
          'semantic-assembly',
          `${external.length === 0 ? 'missing-target' : 'ambiguous-target'} ${device.declaration.primaryRelativePath}: ${call.functionName}`,
          {
            primaryRelativePath: device.declaration.primaryRelativePath,
            functionName: call.functionName,
          },
        )
      for (const target of external) selected.add(target)
    }
    return [...selected]
  }

  private static basis(
    device: SemanticDevice,
    referenced: readonly SemanticDevice[],
    targets: ReadonlyMap<SemanticDevice, ActTarget>,
  ): ConversionBasisData {
    return {
      ...device.conversionBasis,
      targets: referenced.map((target: SemanticDevice): ActTarget =>
        SemanticAssembly.externalTarget(target, targets),
      ),
    }
  }

  /** 导入件对外使用零件身份，内部机械脚本并非外部调用候选。 */
  private static externalTarget(
    device: SemanticDevice,
    targets: ReadonlyMap<SemanticDevice, ActTarget>,
  ): ActTarget {
    const identity: ConversionBasisData['identity'] = device.conversionBasis.identity
    const className: string = identity.namespaceName + '.' + identity.className
    if (Option.isNone(identity.internalCore))
      return { ...Option.getOrThrow(Option.fromNullishOr(targets.get(device))), className }
    return {
      scope: identity.scope,
      id: identity.id,
      deviceType: String(device.declaration.deviceType),
      logicName: device.declaration.fields.logicName,
      className,
      methods: [],
    }
  }
}
