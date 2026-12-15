import { Failure } from '../../foundation/failures/Failure.ts'
import { Option, Result } from 'effect'
import {
  type CallArgument,
  CallKind,
  type CallSignature,
  type LocalAstNode,
} from '../language/format/local_ast/LocalAst.ts'
import {
  type LogicalCarrier,
  type LogicalDevice,
  LogicalEntityKind,
} from '../../project/LogicalEntities.ts'
import type { MethodAnalysis, SymbolMethod, SymbolTable } from './SymbolTable.ts'
import { ScriptGroupKind } from '../language/format/device_context/ScriptList.ts'

export enum CallbackTargetScope {
  Caller = 'caller',
  Visible = 'visible',
}

/** @anchor analysis-call-input */
export interface PlatformCall {
  readonly kind: CallKind
  readonly ownerType: Option.Option<string>
  readonly methodName: string
}

/** @anchor analysis-call-input */
export interface CallbackRule extends PlatformCall {
  readonly argumentIndex: number
  readonly targetScope: CallbackTargetScope
}

/** @anchor analysis-call-input */
export interface CallGraphInput {
  readonly table: SymbolTable
  readonly platformMethods: readonly PlatformCall[]
  readonly callbackRules: readonly CallbackRule[]
}

/** @anchor analysis-call-graph */
export enum CallEdgeKind {
  Static = 'static',
  PotentialStatic = 'potential-static',
  Dynamic = 'dynamic',
}

// jscpd:ignore-start 调用解析与实体索引各自定义可报告的故障种类。
/** @anchor analysis-call-graph */
export enum CallDiagnosticKind {
  MissingScope = 'missing-scope',
  MissingTarget = 'missing-target',
  AmbiguousTarget = 'ambiguous-target',
  MissingMethod = 'missing-method',
  MissingSource = 'missing-source',
  AmbiguousMethod = 'ambiguous-method',
  PrivateTarget = 'private-target',
  DynamicTarget = 'dynamic-target',
  InvalidCallback = 'invalid-callback',
  UnknownPlatform = 'unknown-platform',
}
// jscpd:ignore-end

/** @anchor analysis-call-graph */
export interface CallLocation {
  readonly relativePath: string
  readonly line: number
  readonly sourceRef: Option.Option<number>
}

/** @anchor analysis-call-graph */
export interface CallEdge {
  readonly from: string
  readonly to: string
  readonly kind: CallEdgeKind
  readonly location: CallLocation
  readonly call: CallSignature
}

/** @anchor analysis-call-graph */
export interface UnresolvedCall {
  readonly from: string
  readonly call: CallSignature
  readonly location: CallLocation
  readonly reason: CallDiagnosticKind
  readonly candidates: readonly string[]
}

/** @anchor analysis-call-graph */
export interface ActionTargetResolution {
  readonly from: string
  readonly call: CallSignature
  readonly location: CallLocation
  readonly aliasMatches: Option.Option<number>
  readonly targetDeviceKey: Option.Option<string>
  readonly candidateCount: number
}

/** @anchor analysis-call-graph */
export interface CallGraph {
  readonly table: SymbolTable
  readonly edges: readonly CallEdge[]
  readonly unresolved: readonly UnresolvedCall[]
  readonly actionTargets: ReadonlyMap<string, readonly ActionTargetResolution[]>
}

/** @anchor analysis-call-graph */
interface CallSite {
  readonly method: SymbolMethod
  readonly device: LogicalDevice
  readonly call: CallSignature
  readonly location: CallLocation
}

/** @anchor analysis-input */
interface CallGraphContext extends CallGraphInput {
  readonly devicesByKey: ReadonlyMap<string, LogicalDevice>
  readonly devicesByCarrier: ReadonlyMap<string, readonly LogicalDevice[]>
  readonly carriersById: ReadonlyMap<string, LogicalCarrier>
  readonly coreDevicesByCarrier: ReadonlyMap<string, readonly LogicalDevice[]>
  readonly methodsByDevice: ReadonlyMap<string, readonly SymbolMethod[]>
  readonly platformBySignature: ReadonlyMap<string, readonly PlatformCall[]>
  readonly callbacksBySignature: ReadonlyMap<string, readonly CallbackRule[]>
  readonly callsByAst: ReadonlyMap<MethodAnalysis['ast'], readonly LocalAstNode[]>
}

/** @anchor analysis-call-graph */
export class CallGraphBuilder {
  private constructor() {}

  /** @anchor analysis-call-graph */
  public static build(input: CallGraphInput): CallGraph {
    const devicesByCarrier: ReadonlyMap<string, readonly LogicalDevice[]> = Map.groupBy(
      input.table.devices,
      (device: LogicalDevice): string => device.parentEntityId,
    )
    const coreDevicesByCarrier: ReadonlyMap<string, readonly LogicalDevice[]> = new Map(
      input.table.carriers.map((carrier: LogicalCarrier): [string, readonly LogicalDevice[]] => [
        carrier.id,
        Option.getOrElse(
          Option.fromNullishOr(devicesByCarrier.get(carrier.id)),
          (): readonly LogicalDevice[] => [],
        ).filter(
          (device: LogicalDevice): boolean =>
            String(device.deviceType) ===
            Option.getOrThrow(Option.fromNullishOr(input.table.coreDeviceTypes.get(carrier.kind))),
        ),
      ]),
    )
    const callsByAst: ReadonlyMap<MethodAnalysis['ast'], readonly LocalAstNode[]> =
      CallGraphBuilder.enabledCalls(input.table.methods)
    const context: CallGraphContext = {
      ...input,
      devicesByKey: new Map(
        input.table.devices.map((device: LogicalDevice): [string, LogicalDevice] => [
          device.id,
          device,
        ]),
      ),
      devicesByCarrier,
      carriersById: new Map(
        input.table.carriers.map((carrier: LogicalCarrier): [string, LogicalCarrier] => [
          carrier.id,
          carrier,
        ]),
      ),
      coreDevicesByCarrier,
      methodsByDevice: Map.groupBy(
        input.table.methods,
        (method: SymbolMethod): string => method.deviceKey,
      ),
      platformBySignature: Map.groupBy(
        input.platformMethods,
        ({ kind, ownerType, methodName }: PlatformCall): string =>
          CallGraphBuilder.signatureKey(kind, ownerType, methodName),
      ),
      callbacksBySignature: Map.groupBy(
        input.callbackRules,
        ({ kind, ownerType, methodName }: CallbackRule): string =>
          CallGraphBuilder.signatureKey(kind, ownerType, methodName),
      ),
      callsByAst,
    }
    const edges: CallEdge[] = []
    const unresolved: UnresolvedCall[] = []
    const actionTargets: ActionTargetResolution[] = []
    for (const method of input.table.methods) {
      if (Option.isNone(method.analysis) || method.analysis.value.ast.header.skip) continue
      const device: LogicalDevice = Option.getOrThrowWith(
        Option.fromUndefinedOr(context.devicesByKey.get(method.deviceKey)),
        (): Error =>
          new Failure('call-graph', '调用图缺少零件: ' + method.deviceKey, {
            deviceKey: method.deviceKey,
          }),
      )
      const sourceRelativePath: string = method.analysis.value.sourceRelativePath
      const nodes: readonly LocalAstNode[] = Option.getOrThrowWith(
        Option.fromUndefinedOr(context.callsByAst.get(method.analysis.value.ast)),
        (): Error =>
          new Failure('call-graph', '调用图缺少脚本节点: ' + sourceRelativePath, {
            sourceRelativePath,
          }),
      )
      for (const node of nodes) {
        const site: CallSite = {
          method,
          device,
          call: Option.getOrThrow(node.call),
          location: {
            relativePath: method.analysis.value.sourceRelativePath,
            line: node.line,
            sourceRef: node.sourceRef,
          },
        }
        for (const resolution of CallGraphBuilder.resolve(
          site,
          context,
          (target: ActionTargetResolution): void => {
            actionTargets.push(target)
          },
        )) {
          if (Result.isFailure(resolution)) unresolved.push(resolution.failure)
          else edges.push(resolution.success)
        }
      }
    }
    return {
      table: input.table,
      edges,
      unresolved,
      actionTargets: Map.groupBy(
        actionTargets,
        (site: ActionTargetResolution): string => site.from,
      ),
    }
  }

  private static signatureKey(
    kind: CallKind,
    ownerType: Option.Option<string>,
    name: string,
  ): string {
    return JSON.stringify([kind, ownerType, name])
  }

  /** @anchor analysis-call-graph */
  private static diagnostic(
    site: CallSite,
    reason: CallDiagnosticKind,
    candidates: readonly string[],
  ): UnresolvedCall {
    return { from: site.method.key, call: site.call, location: site.location, reason, candidates }
  }

  /** @anchor analysis-call-graph */
  private static resolve(
    site: CallSite,
    input: CallGraphContext,
    recordTarget: (target: ActionTargetResolution) => void,
  ): readonly Result.Result<CallEdge, UnresolvedCall>[] {
    const { kind, ownerType, functionName }: CallSignature = site.call
    const signature: string = CallGraphBuilder.signatureKey(kind, ownerType, functionName)
    const platform: boolean = input.platformBySignature.has(signature)
    if (site.call.kind === CallKind.Action) {
      const custom: Option.Option<Result.Result<CallEdge, UnresolvedCall>> = CallGraphBuilder.act(
        site,
        input,
        platform,
        recordTarget,
      )
      if (Option.isSome(custom)) return [custom.value]
    }
    const callbacks: readonly CallbackRule[] = Option.getOrElse(
      Option.fromNullishOr(input.callbacksBySignature.get(signature)),
      (): readonly CallbackRule[] => [],
    )
    return !platform && callbacks.length === 0
      ? [Result.fail(CallGraphBuilder.diagnostic(site, CallDiagnosticKind.UnknownPlatform, []))]
      : callbacks.flatMap(
          (rule: CallbackRule): readonly Result.Result<CallEdge, UnresolvedCall>[] =>
            CallGraphBuilder.callback(site, rule, input),
        )
  }

  /**
   * @anchor analysis-call-scope
   * @fallback 没有导入关系时使用所属载体，显式导入缺失时返回诊断。
   */
  private static scope(
    site: CallSite,
    context: CallGraphContext,
  ): Result.Result<LogicalCarrier, UnresolvedCall> {
    const device: LogicalDevice = site.device
    const imported: Option.Option<LogicalCarrier> = CallGraphBuilder.importedCarrier(
      device,
      context,
    )
    const matchedCarrier: Option.Option<LogicalCarrier> =
      device.isMechGenerator && Option.isSome(device.fields.mechFileGuid)
        ? imported
        : Option.fromUndefinedOr(context.carriersById.get(device.parentEntityId))
    if (Option.isNone(matchedCarrier))
      return Result.fail(CallGraphBuilder.diagnostic(site, CallDiagnosticKind.MissingScope, []))
    const carrier: LogicalCarrier = matchedCarrier.value
    if (Option.isSome(imported)) {
      const cores: readonly LogicalDevice[] = Option.getOrThrow(
        Option.fromNullishOr(context.coreDevicesByCarrier.get(carrier.id)),
      )
      if (cores.length !== 1) return Result.fail(CallGraphBuilder.targetDiagnostic(site, cores))
    }
    return Result.succeed(carrier)
  }

  private static importedCarrier(
    device: LogicalDevice,
    context: CallGraphContext,
  ): Option.Option<LogicalCarrier> {
    return device.isMechGenerator
      ? Option.flatMap(device.fields.mechFileGuid, (guid: string): Option.Option<LogicalCarrier> =>
          Option.fromUndefinedOr(context.table.mechsByGuid.get(guid)),
        )
      : Option.none()
  }

  private static targetDiagnostic(
    site: CallSite,
    candidates: readonly LogicalDevice[],
  ): UnresolvedCall {
    return CallGraphBuilder.diagnostic(
      site,
      candidates.length === 0
        ? CallDiagnosticKind.MissingTarget
        : CallDiagnosticKind.AmbiguousTarget,
      candidates.map((candidate: LogicalDevice): string => candidate.id),
    )
  }

  /**
   * @anchor analysis-call-scope
   * @fallback 无导入关系的 this 指自身；显式导入的 this 指机械核心。
   */
  private static targets(
    site: CallSite,
    carrier: LogicalCarrier,
    context: CallGraphContext,
  ): readonly LogicalDevice[] {
    const device: LogicalDevice = site.device
    const coreDeviceType: string = Option.getOrThrow(
      Option.fromNullishOr(context.table.coreDeviceTypes.get(carrier.kind)),
    )
    const name: string = Option.getOrThrow(site.call.ownerName)
    const type: string = Option.getOrThrow(site.call.ownerType)
    if (device.isMechGenerator && Option.isNone(CallGraphBuilder.importedCarrier(device, context)))
      return !site.call.ownerNameIsAlias &&
        (name === 'this' || name === '0') &&
        Option.contains(type)(
          Option.fromUndefinedOr(context.table.coreDeviceTypes.get(LogicalEntityKind.Mech)),
        )
        ? [device]
        : []
    if (name === 'this' && !site.call.ownerNameIsAlias) {
      if (!device.isMechGenerator) return String(device.deviceType) === type ? [device] : []
      if (type !== coreDeviceType) return []
      const cores: readonly LogicalDevice[] = Option.getOrThrowWith(
        Option.fromUndefinedOr(context.coreDevicesByCarrier.get(carrier.id)),
        (): Error =>
          new Failure('call-graph', '找不到载体核心零件: ' + carrier.id, { id: carrier.id }),
      )
      return cores.filter(
        (candidate: LogicalDevice): boolean => String(candidate.deviceType) === type,
      )
    }
    const devices: readonly LogicalDevice[] = Option.toArray(
      Option.fromUndefinedOr(context.devicesByCarrier.get(carrier.id)),
    ).flat()
    return devices.filter((candidate: LogicalDevice): boolean => {
      if (String(candidate.deviceType) !== type) return false
      if (site.call.ownerNameIsAlias) return Option.contains(name)(candidate.fields.logicName)
      return BigInt(candidate.deviceId) === BigInt(name)
    })
  }

  /**
   * @anchor analysis-call-graph
   * @fallback 目标无同名自定义绑定时才使用明确登记的平台方法；缺失或歧义保留诊断。
   */
  private static act(
    site: CallSite,
    context: CallGraphContext,
    platform: boolean,
    recordTarget: (target: ActionTargetResolution) => void,
  ): Option.Option<Result.Result<CallEdge, UnresolvedCall>> {
    const scope: Result.Result<LogicalCarrier, UnresolvedCall> = CallGraphBuilder.scope(
      site,
      context,
    )
    if (Result.isFailure(scope)) return Option.some(Result.fail(scope.failure))
    const targets: readonly LogicalDevice[] = CallGraphBuilder.targets(site, scope.success, context)
    recordTarget(CallGraphBuilder.actionTarget(site, scope.success, context, targets))
    if (targets.length !== 1)
      return Option.some(Result.fail(CallGraphBuilder.targetDiagnostic(site, targets)))
    const target: LogicalDevice = Option.getOrThrow(Option.fromNullishOr(targets[0]))
    const caller: LogicalDevice = site.device
    const internal: boolean =
      caller.isMechGenerator &&
      Option.contains(scope.success)(CallGraphBuilder.importedCarrier(caller, context)) &&
      Option.contains(String(target.deviceType))(
        Option.fromUndefinedOr(context.table.coreDeviceTypes.get(scope.success.kind)),
      )
    const self: boolean = target.id === caller.id || internal
    const local: readonly SymbolMethod[] = self
      ? CallGraphBuilder.actionMethods(context, caller, site.call.functionName)
      : []
    const methods: readonly SymbolMethod[] =
      local.length > 0 || target.isMechGenerator
        ? local
        : CallGraphBuilder.actionMethods(context, target, site.call.functionName)
    if (methods.length === 0 && platform) return Option.none()
    if (methods.length !== 1)
      return Option.some(
        Result.fail(
          CallGraphBuilder.diagnostic(
            site,
            methods.length === 0
              ? CallDiagnosticKind.MissingMethod
              : CallDiagnosticKind.AmbiguousMethod,
            methods.map((method: SymbolMethod): string => method.key),
          ),
        ),
      )
    const method: SymbolMethod = Option.getOrThrow(Option.fromNullishOr(methods[0]))
    if (
      !self &&
      (method.declaredPrivate ||
        Option.exists(
          method.analysis,
          (analysis: MethodAnalysis): boolean => analysis.effectivePrivate,
        ))
    )
      return Option.some(
        Result.fail(
          CallGraphBuilder.diagnostic(site, CallDiagnosticKind.PrivateTarget, [method.key]),
        ),
      )
    if (Option.isNone(method.analysis))
      return Option.some(
        Result.fail(
          CallGraphBuilder.diagnostic(site, CallDiagnosticKind.MissingSource, [method.key]),
        ),
      )
    return Option.some(
      Result.succeed({
        from: site.method.key,
        to: method.key,
        kind: CallEdgeKind.Static,
        location: site.location,
        call: site.call,
      }),
    )
  }

  private static actionTarget(
    site: CallSite,
    carrier: LogicalCarrier,
    context: CallGraphContext,
    targets: readonly LogicalDevice[],
  ): ActionTargetResolution {
    const aliasMatches: Option.Option<number> = site.call.ownerNameIsAlias
      ? Option.some(
          Option.toArray(Option.fromUndefinedOr(context.devicesByCarrier.get(carrier.id)))
            .flat()
            .filter((device: LogicalDevice): boolean =>
              Option.contains(Option.getOrThrow(site.call.ownerName))(device.fields.logicName),
            ).length,
        )
      : Option.none()
    return {
      from: site.method.key,
      call: site.call,
      location: site.location,
      aliasMatches,
      candidateCount: targets.length,
      targetDeviceKey:
        targets.length === 1
          ? Option.some(Option.getOrThrow(Option.fromUndefinedOr(targets[0])).id)
          : Option.none(),
    }
  }

  private static actionMethods(
    context: CallGraphContext,
    device: LogicalDevice,
    name: string,
  ): readonly SymbolMethod[] {
    return Option.toArray(Option.fromUndefinedOr(context.methodsByDevice.get(device.id)))
      .flat()
      .filter(
        (method: SymbolMethod): boolean =>
          method.groupKind === ScriptGroupKind.Custom && method.bindingName === name,
      )
  }

  /**
   * @anchor analysis-callback
   * @fallback 零个回调候选报告 missing-method，多个常量候选报告 ambiguous-method，变量目标保留动态候选。
   */
  private static enabledCalls(
    methods: readonly SymbolMethod[],
  ): ReadonlyMap<MethodAnalysis['ast'], readonly LocalAstNode[]> {
    const callsByAst: Map<MethodAnalysis['ast'], readonly LocalAstNode[]> = new Map()
    for (const method of methods) {
      if (
        Option.isNone(method.analysis) ||
        method.analysis.value.ast.header.skip ||
        callsByAst.has(method.analysis.value.ast)
      )
        continue
      const calls: LocalAstNode[] = []
      const pending: LocalAstNode[] = [...method.analysis.value.ast.nodes].reverse()
      while (pending.length > 0) {
        const node: LocalAstNode = Option.getOrThrow(Option.fromNullishOr(pending.pop()))
        pending.push(...[...node.children].reverse())
        if (!node.disabled && Option.isSome(node.call)) calls.push(node)
      }
      callsByAst.set(method.analysis.value.ast, calls)
    }
    return callsByAst
  }

  private static callbackCandidates(
    site: CallSite,
    rule: CallbackRule,
    context: CallGraphContext,
    carrier: LogicalCarrier,
    argument: CallArgument,
  ): readonly SymbolMethod[] {
    const caller: LogicalDevice = site.device
    const coreDeviceType: string = Option.getOrThrow(
      Option.fromNullishOr(context.table.coreDeviceTypes.get(carrier.kind)),
    )
    const virtual: boolean =
      caller.isMechGenerator && Option.isNone(CallGraphBuilder.importedCarrier(caller, context))
    const methods: readonly SymbolMethod[] =
      virtual || rule.targetScope === CallbackTargetScope.Caller
        ? Option.toArray(Option.fromNullishOr(context.methodsByDevice.get(caller.id))).flat()
        : context.table.methods
    return methods.filter((method: SymbolMethod): boolean => {
      const device: LogicalDevice = Option.getOrThrow(
        Option.fromNullishOr(context.devicesByKey.get(method.deviceKey)),
      )
      const self: boolean = method.deviceKey === caller.id
      const replacedCore: boolean =
        caller.isMechGenerator &&
        device.parentEntityId === carrier.id &&
        String(device.deviceType) === coreDeviceType
      return (
        method.groupKind === ScriptGroupKind.Custom &&
        (self ||
          (rule.targetScope === CallbackTargetScope.Visible &&
            device.parentEntityId === carrier.id &&
            !device.isMechGenerator &&
            !method.declaredPrivate &&
            !Option.exists(
              method.analysis,
              (analysis: MethodAnalysis): boolean => analysis.effectivePrivate,
            ) &&
            !replacedCore)) &&
        (argument.variable || method.bindingName === argument.decodedText)
      )
    })
  }

  private static callbackReason(variable: boolean, matches: number): CallDiagnosticKind {
    if (variable) return CallDiagnosticKind.DynamicTarget
    return matches === 0 ? CallDiagnosticKind.MissingMethod : CallDiagnosticKind.AmbiguousMethod
  }

  private static callback(
    site: CallSite,
    rule: CallbackRule,
    context: CallGraphContext,
  ): readonly Result.Result<CallEdge, UnresolvedCall>[] {
    const argument: Option.Option<CallArgument> = Option.fromNullishOr(
      site.call.arguments[rule.argumentIndex],
    )
    if (
      Option.isNone(argument) ||
      (!argument.value.variable && argument.value.typeName !== 'String')
    )
      return [
        Result.fail(CallGraphBuilder.diagnostic(site, CallDiagnosticKind.InvalidCallback, [])),
      ]
    const scope: Result.Result<LogicalCarrier, UnresolvedCall> = CallGraphBuilder.scope(
      site,
      context,
    )
    if (Result.isFailure(scope)) return [Result.fail(scope.failure)]
    const candidates: readonly SymbolMethod[] = CallGraphBuilder.callbackCandidates(
      site,
      rule,
      context,
      scope.success,
      argument.value,
    )
    const kind: CallEdgeKind =
      !argument.value.variable && candidates.length !== 1
        ? CallEdgeKind.PotentialStatic
        : CallEdgeKind.Dynamic
    const resolutions: Result.Result<CallEdge, UnresolvedCall>[] = []
    const unavailable: string[] = []
    for (const method of candidates) {
      if (Option.isNone(method.analysis)) unavailable.push(method.key)
      else
        resolutions.push(
          Result.succeed({
            from: site.method.key,
            to: method.key,
            kind,
            location: site.location,
            call: site.call,
          }),
        )
    }
    if (argument.value.variable || candidates.length !== 1) {
      const reason: CallDiagnosticKind = CallGraphBuilder.callbackReason(
        argument.value.variable,
        candidates.length,
      )
      resolutions.push(
        Result.fail(
          CallGraphBuilder.diagnostic(
            site,
            reason,
            candidates.map((method: SymbolMethod): string => method.key),
          ),
        ),
      )
    }
    if (unavailable.length > 0)
      resolutions.push(
        Result.fail(
          CallGraphBuilder.diagnostic(site, CallDiagnosticKind.MissingSource, unavailable),
        ),
      )
    return resolutions
  }
}
