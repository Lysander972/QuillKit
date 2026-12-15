import { Option } from 'effect'
import { CallArguments, CallKind, StatementKind } from '../language/format/local_ast/LocalAst.ts'
import type {
  CallArgument,
  CallSignature,
  VariableBinding,
} from '../language/format/local_ast/LocalAst.ts'
import { BescriptTypes, VarTypeName } from '../language/format/vocabulary/Vocabulary.ts'
import { ConstantKind } from '../language/format/ts_conversion/ConversionBasis.ts'
import type {
  ConversionBasis,
  ParameterSemantics,
  PlatformMethod,
} from '../language/format/ts_conversion/ConversionBasis.ts'
import type { MethodAnalysis } from '../analysis/SymbolTable.ts'
import type { ActionTargetResolution } from '../analysis/CallGraph.ts'
import {
  LogicalEntityKind,
  type LogicalCarrier,
  type LogicalDevice,
} from '../../project/LogicalEntities.ts'
import { ScriptGroupKind } from '../language/format/device_context/ScriptList.ts'
import type { SymbolMethod } from '../analysis/SymbolTable.ts'
import type { LintDiagnostic, LintLocation, MethodLintInput } from './LintContracts.ts'
import { LintSeverity } from './LintContracts.ts'

interface ReportCall {
  (ruleId: string, severity: LintSeverity, detail: string): void
}

interface DynamicTarget {
  readonly name: string
  readonly devices: readonly LogicalDevice[]
}

/** @anchor legacy-call-lint */
export class BuiltinCallLint {
  private static readonly clientMapDeviceType: number = 1101
  private static readonly scheduledMethods: ReadonlySet<string> = new Set([
    'loopFun',
    'DisableFun',
    'fixedLoopAct',
  ])
  private static readonly buttonCallbacks: readonly string[] = [
    'clickCB',
    'PointDownCB',
    'PointUpCB',
    'PointerEnterCB',
    'PointerExitCB',
    'addClickCB',
    'addPointDownCB',
    'addPointUpCB',
    'addPointEnterCB',
    'addPointExitCB',
  ]
  private static readonly variableCalls: readonly string[] = [
    'callFun',
    'callReturn',
    'netCallFun',
    'unReliableNetCallFun',
  ]
  private static readonly textureActions: ReadonlySet<string> = new Set([
    'setTexture',
    'setMainTex',
  ])
  private static readonly pictureMethods: ReadonlySet<string> = new Set(['loadPic', 'loadPicAsync'])

  private constructor() {}

  public static inspect(this: void, input: MethodLintInput): readonly LintDiagnostic[] {
    if (input.ast.header.skip) return []
    const analysis: MethodAnalysis = Option.getOrThrow(input.method.analysis)
    const types: ReadonlyMap<string, VarTypeName> = new Map(
      [...input.context.globalVariables, ...analysis.localVariables].map(
        ({ name, typeName }: VariableBinding): [string, VarTypeName] => [name, typeName],
      ),
    )
    const diagnostics: LintDiagnostic[] = []
    const actionTargets: ReadonlyMap<CallSignature, ActionTargetResolution> = new Map(
      Option.toArray(Option.fromUndefinedOr(input.analysis.actionTargets.get(input.methodKey)))
        .flat()
        .map((target: ActionTargetResolution): [CallSignature, ActionTargetResolution] => [
          target.call,
          target,
        ]),
    )
    for (const node of input.nodes) {
      if (node.kind !== StatementKind.Call || Option.isNone(node.call)) continue
      const call: CallSignature = node.call.value
      const method: Option.Option<PlatformMethod> = input.basis.findMethod(call)
      if (Option.isNone(method)) continue
      const location: LintLocation = {
        sourceRelativePath: input.sourceRelativePath,
        line: Option.some(node.line),
        sourceRef: node.sourceRef,
      }
      const report: ReportCall = (ruleId: string, severity: LintSeverity, detail: string): void => {
        diagnostics.push({
          ruleId,
          severity,
          methodKey: input.methodKey,
          message: call.functionName + ' ' + detail,
          location,
        })
      }
      BuiltinCallLint.filename(input, call, method.value, report)
      if (call.kind === CallKind.ToolFunction) continue
      BuiltinCallLint.constantValues(call, method.value, report)
      BuiltinCallLint.dynamicMapCall(input, call, report)
      const actionTarget: Option.Option<ActionTargetResolution> = Option.fromUndefinedOr(
        actionTargets.get(call),
      )
      BuiltinCallLint.dynamicMethod(input, call, method.value, actionTarget, report)
      if (Option.isSome(method.value.advisory))
        report('LINT-CALL-NOT-RECOMMENDED', LintSeverity.Warning, method.value.advisory.value)
      if (method.value.requiresCollision)
        BuiltinCallLint.collisionCapability(actionTarget, input.collidableDevices, report)
      BuiltinCallLint.parameters(input.basis, call, method.value, types, report)
    }
    return diagnostics
  }

  private static filename(
    input: MethodLintInput,
    call: CallSignature,
    method: PlatformMethod,
    report: ReportCall,
  ): void {
    const owner: Option.Option<string> = method.ownerType
    const name: string = method.besName
    const textureAction: boolean =
      call.kind === CallKind.Action && BuiltinCallLint.textureActions.has(name)
    const canvasPicture: boolean =
      BuiltinCallLint.pictureMethods.has(name) &&
      (Option.contains<string>(VarTypeName.UIRawImage)(owner) ||
        Option.contains<string>(VarTypeName.UIRect)(owner))
    const dynamicTexture: boolean = name === 'setDynamicMatPic' || name === 'setDynamicMatPic2'
    const editorTexture: boolean = call.kind === CallKind.ToolFunction && name === 'setPic'
    if (!(textureAction || canvasPicture || dynamicTexture || editorTexture)) return
    const index: number = dynamicTexture ? 1 : 0
    const parameter: Option.Option<ParameterSemantics> = Option.fromUndefinedOr(
      method.parameters.at(index),
    )
    const argument: Option.Option<string> = CallArguments.stringConstant(call, index)
    if (
      Option.exists(
        parameter,
        (value: ParameterSemantics): boolean => value.valueType === VarTypeName.String,
      ) &&
      Option.isSome(argument) &&
      !input.resourceFilenames.has(argument.value)
    )
      report(
        'LINT-CALL-FILENAME-NOT-FOUND',
        LintSeverity.Error,
        '找不到工程资源文件: ' + argument.value,
      )
  }

  private static dynamicMethod(
    input: MethodLintInput,
    call: CallSignature,
    method: PlatformMethod,
    action: Option.Option<ActionTargetResolution>,
    report: ReportCall,
  ): void {
    const name: string = method.besName
    const scheduled: boolean =
      call.kind === CallKind.Action && BuiltinCallLint.scheduledMethods.has(name)
    const animation: boolean = call.kind === CallKind.Action && name === 'setAnimEvent'
    const button: boolean =
      Option.contains<string>(VarTypeName.UIButton)(method.ownerType) &&
      BuiltinCallLint.buttonCallbacks.some((family: string): boolean => name.startsWith(family))
    const variableReceiver: boolean =
      (Option.contains<string>(VarTypeName.Device)(method.ownerType) ||
        Option.contains<string>(VarTypeName.Mech)(method.ownerType)) &&
      BuiltinCallLint.variableCalls.some((family: string): boolean => name.startsWith(family))
    if (!(scheduled || animation || button || variableReceiver)) return
    const argument: Option.Option<string> = CallArguments.stringConstant(call, animation ? 2 : 0)
    if (Option.isNone(argument)) return
    const text: string = argument.value
    const table: MethodLintInput['analysis']['table'] = input.analysis.table
    const coreType: Option.Option<string> = Option.fromUndefinedOr(
      table.coreDeviceTypes.get(LogicalEntityKind.Mech),
    )
    const mech: boolean = Option.contains<string>(VarTypeName.Mech)(method.ownerType)
    const receiver: Option.Option<string> = button
      ? Option.some(input.method.deviceKey)
      : Option.flatMap(
          action,
          (target: ActionTargetResolution): Option.Option<string> => target.targetDeviceKey,
        )
    const target: Option.Option<DynamicTarget> = variableReceiver
      ? Option.some({
          name: text,
          devices: mech
            ? table.devices.filter(
                (device: LogicalDevice): boolean =>
                  device.isMechGenerator || Option.contains(String(device.deviceType))(coreType),
              )
            : table.devices,
        })
      : BuiltinCallLint.dynamicReceiver(table, receiver, text, scheduled, animation, report)
    if (Option.isNone(target)) return
    const candidateIds: ReadonlySet<string> = new Set(
      target.value.devices.map((device: LogicalDevice): string => device.id),
    )
    if (
      table.methods.some(
        (candidate: SymbolMethod): boolean =>
          candidateIds.has(candidate.deviceKey) &&
          candidate.groupKind === ScriptGroupKind.Custom &&
          candidate.bindingName === target.value.name &&
          (!variableReceiver ||
            (!candidate.declaredPrivate &&
              !Option.exists(
                candidate.analysis,
                (analysis: MethodAnalysis): boolean => analysis.effectivePrivate,
              ))),
      )
    )
      return
    report('LINT-CALL-DYNAMIC-METHOD-NOT-FOUND', LintSeverity.Error, '找不到动态调用方法: ' + text)
  }

  private static dynamicReceiver(
    table: MethodLintInput['analysis']['table'],
    receiverId: Option.Option<string>,
    text: string,
    scheduled: boolean,
    animation: boolean,
    report: ReportCall,
  ): Option.Option<DynamicTarget> {
    const receiver: Option.Option<LogicalDevice> = Option.fromUndefinedOr(
      table.devices.find((device: LogicalDevice): boolean =>
        Option.contains(device.id)(receiverId),
      ),
    )
    if (Option.isNone(receiver)) return Option.none()
    const imported: Option.Option<LogicalCarrier> = receiver.value.isMechGenerator
      ? Option.flatMap(
          receiver.value.fields.mechFileGuid,
          (guid: string): Option.Option<LogicalCarrier> =>
            Option.fromUndefinedOr(table.mechsByGuid.get(guid)),
        )
      : Option.none()
    const scope: string = Option.isSome(imported)
      ? imported.value.id
      : receiver.value.parentEntityId
    const coreType: Option.Option<string> = Option.fromUndefinedOr(
      table.coreDeviceTypes.get(LogicalEntityKind.Mech),
    )
    const local: readonly LogicalDevice[] = Option.isSome(imported)
      ? [
          receiver.value,
          ...table.devices.filter(
            (device: LogicalDevice): boolean =>
              device.parentEntityId === scope &&
              Option.contains(String(device.deviceType))(coreType),
          ),
        ]
      : [receiver.value]
    const dot: number = text.indexOf('.')
    if (scheduled || dot < 0 || dot !== text.lastIndexOf('.'))
      return Option.some({ name: text, devices: local })
    const alias: string = text.slice(0, dot)
    const targets: readonly LogicalDevice[] = table.devices.filter(
      (device: LogicalDevice): boolean =>
        device.parentEntityId === scope && Option.contains(alias)(device.fields.logicName),
    )
    if (targets.length === 0 && animation) {
      report(
        'LINT-CALL-ACT-TARGET-ALIAS-NOT-FOUND',
        LintSeverity.Error,
        '找不到零件逻辑别名: ' + alias,
      )
      return Option.none()
    }
    return Option.some({
      name: text.slice(dot + 1),
      devices:
        targets.length === 0
          ? local
          : targets.filter((device: LogicalDevice): boolean => !device.isMechGenerator),
    })
  }

  private static dynamicMapCall(
    input: MethodLintInput,
    call: CallSignature,
    report: ReportCall,
  ): void {
    if (
      call.kind !== CallKind.Action ||
      !(
        call.functionName.startsWith('callMapFunc') ||
        call.functionName.startsWith('callClientMapRet')
      )
    )
      return
    const argument: Option.Option<string> = CallArguments.stringConstant(call, 0)
    if (Option.isNone(argument)) return
    const text: string = argument.value
    const dot: number = text.indexOf('.')
    if (dot <= 0 || dot !== text.lastIndexOf('.') || dot === text.length - 1) {
      report(
        'LINT-CALL-DYNAMIC-MAP-METHOD-FORMAT',
        LintSeverity.Error,
        '地图方法必须使用 零件别名.方法名 格式',
      )
      return
    }
    const targetName: string = text.slice(0, dot)
    const methodName: string = text.slice(dot + 1)
    if (!BuiltinCallLint.hasMapTarget(input, targetName, methodName))
      report(
        'LINT-CALL-DYNAMIC-MAP-METHOD-NOT-FOUND',
        LintSeverity.Error,
        '找不到符合类型和可见性要求的地图方法: ' + text,
      )
  }

  private static hasMapTarget(input: MethodLintInput, alias: string, methodName: string): boolean {
    const mapIds: ReadonlySet<string> = new Set(
      input.analysis.table.carriers
        .filter((carrier: LogicalCarrier): boolean => carrier.kind === LogicalEntityKind.Map)
        .map((carrier: LogicalCarrier): string => carrier.id),
    )
    const byMap: ReadonlyMap<string, readonly LogicalDevice[]> = Map.groupBy(
      input.analysis.table.devices.filter(
        (device: LogicalDevice): boolean =>
          mapIds.has(device.parentEntityId) && Option.contains(alias)(device.fields.logicName),
      ),
      (device: LogicalDevice): string => device.parentEntityId,
    )
    const targets: Set<string> = new Set()
    for (const devices of byMap.values()) {
      if (devices.length !== 1) continue
      const device: LogicalDevice = Option.getOrThrow(Option.fromUndefinedOr(devices[0]))
      if (device.deviceType === BuiltinCallLint.clientMapDeviceType) targets.add(device.id)
    }
    return input.analysis.table.methods.some(
      (method: SymbolMethod): boolean =>
        targets.has(method.deviceKey) &&
        method.groupKind === ScriptGroupKind.Custom &&
        method.bindingName === methodName &&
        !method.declaredPrivate &&
        Option.exists(
          method.analysis,
          (analysis: MethodAnalysis): boolean => !analysis.effectivePrivate,
        ),
    )
  }

  private static collisionCapability(
    resolution: Option.Option<ActionTargetResolution>,
    collidableDevices: ReadonlySet<string>,
    report: ReportCall,
  ): void {
    if (Option.isNone(resolution)) return
    const { aliasMatches, targetDeviceKey }: ActionTargetResolution = resolution.value
    if (Option.exists(aliasMatches, (count: number): boolean => count !== 1)) return
    if (Option.isSome(targetDeviceKey) && !collidableDevices.has(targetDeviceKey.value))
      report('LINT-CALL-ACT-CAPABILITY-UNAVAILABLE', LintSeverity.Error, '目标零件未启用碰撞能力')
  }

  private static constantValues(
    call: CallSignature,
    method: PlatformMethod,
    report: ReportCall,
  ): void {
    for (const [index, argument] of call.arguments.entries()) {
      if (argument.variable || argument.decodedText.length === 0 || Option.isNone(argument.varType))
        continue
      const type: VarTypeName = argument.varType.value
      const parameter: Option.Option<ParameterSemantics> = Option.fromUndefinedOr(
        method.parameters.at(index),
      )
      if (
        BescriptTypes.valueParameterTypes.has(type) ||
        Option.contains(argument.decodedText)(
          Option.fromUndefinedOr(BescriptTypes.fixedParameterValues.get(type)),
        ) ||
        Option.exists(
          parameter,
          (expected: ParameterSemantics): boolean =>
            expected.valueType === type && expected.constant !== ConstantKind.Empty,
        )
      )
        continue
      report(
        'LINT-CALL-CONST-VALUE-MUST-BLANK',
        LintSeverity.Error,
        '第 ' + String(index + 1) + ' 个常量必须留空',
      )
    }
    BuiltinCallLint.literalContracts(call, method, report)
  }

  private static literalContracts(
    call: CallSignature,
    method: PlatformMethod,
    report: ReportCall,
  ): void {
    const key: Option.Option<CallArgument> = Option.fromUndefinedOr(call.arguments[0])
    if (
      call.kind === CallKind.Function &&
      call.functionName.startsWith('findExcel2_') &&
      Option.exists(
        key,
        (argument: CallArgument): boolean => !argument.variable && argument.decodedText === 'id',
      )
    )
      report('LINT-FINDEXCEL2-KEY-MUST-NOT-ID', LintSeverity.Error, '查询列不能使用 id')

    const copy: Option.Option<CallArgument> = Option.fromUndefinedOr(call.arguments[1])
    if (
      call.arguments.length <= method.parameters.length &&
      call.kind === CallKind.VariableFunction &&
      Option.contains<string>(VarTypeName.Struct)(call.ownerType) &&
      call.functionName.startsWith('get') &&
      Option.exists(
        copy,
        (argument: CallArgument): boolean => !argument.variable && argument.decodedText === '0',
      )
    )
      report('LINT-STRUCT-GETTER-NO-COPY', LintSeverity.Warning, '读取 Struct 子项时未复制')
  }

  private static parameters(
    basis: ConversionBasis,
    call: CallSignature,
    method: PlatformMethod,
    types: ReadonlyMap<string, VarTypeName>,
    report: ReportCall,
  ): void {
    const actualCount: number = call.arguments.length
    const expectedCount: number = method.parameters.length
    const countMessage: string =
      '需要 ' + String(expectedCount) + ' 个参数，实际提供 ' + String(actualCount) + ' 个'
    if (actualCount > expectedCount) {
      report('LINT-CALL-PARAM-SIGNATURE-MISMATCH', LintSeverity.Error, countMessage)
      return
    }
    let severity: LintSeverity = LintSeverity.Warning
    for (const [index, argument] of call.arguments.entries()) {
      const actual: Option.Option<VarTypeName> = argument.variable
        ? Option.fromUndefinedOr(types.get(argument.decodedText))
        : argument.varType
      if (Option.isNone(actual) || actual.value === VarTypeName.Void) continue
      const expected: ParameterSemantics = Option.getOrThrow(
        Option.fromUndefinedOr(method.parameters.at(index)),
      )
      const prefix: string = '第 ' + String(index + 1) + ' 个参数'
      if (
        expected.valueType === VarTypeName.Any &&
        !argument.variable &&
        actual.value !== VarTypeName.Any
      ) {
        report(
          'LINT-CALL-PARAM-ANY-MUST-VAR',
          LintSeverity.Error,
          prefix + '必须传入变量或 Any 常量',
        )
        continue
      }
      if (
        expected.valueType === VarTypeName.Any ||
        expected.implicitString ||
        basis.isAssignable(actual.value, expected.valueType)
      )
        continue
      severity = LintSeverity.Error
      const ruleId: string =
        expected.valueType === VarTypeName.String
          ? 'LINT-CALL-PARAM-IMPLICIT-TOSTRING-NOT-ALLOWED'
          : 'LINT-CALL-PARAM-SIGNATURE-MISMATCH'
      report(ruleId, severity, prefix + '需要 ' + expected.typeName + '，实际为 ' + actual.value)
    }
    if (actualCount < expectedCount)
      report('LINT-CALL-PARAM-SIGNATURE-MISMATCH', severity, countMessage)
  }
}
