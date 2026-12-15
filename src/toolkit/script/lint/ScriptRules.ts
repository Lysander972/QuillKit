import { Option } from 'effect'
import { CallKind, StatementKind } from '../language/format/local_ast/LocalAst.ts'
import type { ActionTargetResolution } from '../analysis/CallGraph.ts'
import type { CallSignature, LocalAstNode } from '../language/format/local_ast/LocalAst.ts'
import { BescriptNames, VarTypeName } from '../language/format/vocabulary/Vocabulary.ts'
import { TsViewNames } from '../language/format/ts_conversion/TsViewNames.ts'
import { ScriptGroupKind } from '../language/format/device_context/ScriptList.ts'
import type { PlatformEvent } from '../language/format/ts_conversion/ConversionBasis.ts'
import type { LintDiagnostic, LintLocation, MethodLintInput } from './LintContracts.ts'
import { LintSeverity } from './LintContracts.ts'
import { TextLint } from './TextLint.ts'

/** @anchor script-lint-contract */
export class ScriptRules {
  private static readonly conditionsRequiringBoolVariables: ReadonlySet<string> = new Set([
    'create.bool',
    'bool.not',
    'bool.and',
    'bool.equal',
    'bool.xor',
  ])

  private constructor() {}

  public static inspect(this: void, input: MethodLintInput): readonly LintDiagnostic[] {
    const diagnostics: LintDiagnostic[] = ScriptRules.names(input)
    if (input.ast.header.skip) return diagnostics
    return [
      ...diagnostics,
      ...ScriptRules.actionTargets(input),
      ...ScriptRules.conditions(input),
      ...ScriptRules.text(input),
    ]
  }

  private static names(input: MethodLintInput): LintDiagnostic[] {
    const identifiers: Map<string, LintLocation> = new Map()
    const headerLocation: LintLocation = {
      sourceRelativePath: input.sourceRelativePath,
      line: Option.none(),
      sourceRef: Option.none(),
    }
    identifiers.set(input.method.bindingName, headerLocation)
    identifiers.set(input.ast.header.name, headerLocation)
    for (const parameter of [
      ...input.ast.header.parameters,
      ...Option.toArray(input.ast.header.returnParameter),
    ])
      identifiers.set(parameter.name, headerLocation)
    for (const node of input.nodes) {
      if (Option.isNone(node.call) || Option.isNone(node.call.value.returnVariable)) continue
      const name: string = node.call.value.returnVariable.value.name
      if (!identifiers.has(name))
        identifiers.set(name, {
          sourceRelativePath: input.sourceRelativePath,
          line: Option.some(node.line),
          sourceRef: node.sourceRef,
        })
    }
    const diagnostics: LintDiagnostic[] = ScriptRules.builtinNameClashes(input, headerLocation)
    for (const [name, location] of identifiers) {
      if (BescriptNames.isReservedName(name))
        diagnostics.push({
          ruleId: 'LINT-NAME-KEYWORD',
          severity: LintSeverity.Error,
          message: '标识符使用了脚本关键字: ' + name,
          methodKey: input.methodKey,
          location,
        })
      if (TsViewNames.isEscaped(name))
        diagnostics.push({
          ruleId: 'LINT-NAME-TS-ESCAPED',
          severity: LintSeverity.Error,
          message: 'BEScript 名称使用了 TS 转义拼写: ' + name,
          methodKey: input.methodKey,
          location,
        })
      if (name.includes("'"))
        diagnostics.push({
          ruleId: 'LINT-NAME-APOSTROPHE',
          severity: LintSeverity.Info,
          message: "标识符包含分组符号 '，建议使用 _: " + name,
          methodKey: input.methodKey,
          location,
        })
    }
    return diagnostics
  }

  private static builtinNameClashes(
    input: MethodLintInput,
    location: LintLocation,
  ): LintDiagnostic[] {
    if (input.method.groupKind !== ScriptGroupKind.Custom) return []
    const diagnostics: LintDiagnostic[] = []
    const scriptName: string = input.ast.header.name
    if (input.basis.compression.actionNames.has(scriptName))
      diagnostics.push({
        ruleId: 'LINT-NAME-CLASH-BUILTIN',
        severity: LintSeverity.Error,
        message: '自定义脚本与内置零件动作同名: ' + scriptName,
        methodKey: input.methodKey,
        location,
      })
    if (input.basis.data.events.some((event: PlatformEvent): boolean => event.name === scriptName))
      diagnostics.push({
        ruleId: 'LINT-NAME-CLASH-EVENT',
        severity: LintSeverity.Error,
        message: '自定义脚本与该零件的事件同名: ' + scriptName,
        methodKey: input.methodKey,
        location,
      })
    return diagnostics
  }

  private static conditions(input: MethodLintInput): readonly LintDiagnostic[] {
    const diagnostics: LintDiagnostic[] = []
    for (const node of input.nodes) {
      if (!ScriptRules.conditionRequiresVariables(node) || Option.isNone(node.call)) continue
      const call: CallSignature = node.call.value
      for (const [index, argument] of call.arguments.entries()) {
        if (argument.variable || !Option.contains(VarTypeName.Bool)(argument.varType)) continue
        diagnostics.push({
          ruleId: 'LINT-CALL-CONDITION-CONST-MUST-VAR',
          severity: LintSeverity.Warning,
          message: call.functionName + ' 的条件参数 ' + String(index + 1) + ' 建议使用 Bool 变量',
          methodKey: input.methodKey,
          location: {
            sourceRelativePath: input.sourceRelativePath,
            line: Option.some(node.line),
            sourceRef: node.sourceRef,
          },
        })
        break
      }
    }
    return diagnostics
  }

  public static conditionRequiresVariables(node: LocalAstNode): boolean {
    return (
      (node.kind === StatementKind.If || node.kind === StatementKind.While) &&
      Option.exists(
        node.call,
        (call: CallSignature): boolean =>
          call.kind === CallKind.Function &&
          ScriptRules.conditionsRequiringBoolVariables.has(call.functionName),
      )
    )
  }

  private static actionTargets(input: MethodLintInput): readonly LintDiagnostic[] {
    const diagnostics: LintDiagnostic[] = []
    const targets: readonly ActionTargetResolution[] = Option.toArray(
      Option.fromUndefinedOr(input.analysis.actionTargets.get(input.methodKey)),
    ).flat()
    for (const target of targets) {
      const { call, aliasMatches }: ActionTargetResolution = target
      const methodKey: string = input.methodKey
      const owner: string = Option.getOrThrow(call.ownerName)
      const location: LintLocation = {
        sourceRelativePath: target.location.relativePath,
        line: Option.some(target.location.line),
        sourceRef: target.location.sourceRef,
      }
      if (Option.contains(0)(aliasMatches)) {
        diagnostics.push({
          ruleId: 'LINT-CALL-ACT-TARGET-ALIAS-NOT-FOUND',
          severity: LintSeverity.Error,
          message: '找不到零件逻辑别名: ' + owner,
          methodKey,
          location,
        })
        continue
      }
      if (Option.exists(aliasMatches, (count: number): boolean => count > 1)) {
        diagnostics.push({
          ruleId: 'LINT-CALL-ACT-TARGET-ALIAS-NOT-UNIQUE',
          severity: LintSeverity.Warning,
          message: '零件逻辑别名命中多个零件: ' + owner,
          methodKey,
          location,
        })
        continue
      }
      if (
        Option.contains(input.method.deviceKey)(target.targetDeviceKey) &&
        (call.ownerNameIsAlias || owner !== 'this')
      )
        diagnostics.push({
          ruleId: 'LINT-CALL-ACT-SELF-MUST-USE-THIS',
          severity: LintSeverity.Error,
          message: '调用自身零件必须使用 this: ' + call.functionName,
          methodKey,
          location,
        })
    }
    return diagnostics
  }

  private static text(input: MethodLintInput): readonly LintDiagnostic[] {
    const diagnostics: LintDiagnostic[] = []
    for (const { offset, message } of TextLint.unsupported(input.ast.sourceText, 'BEScript 源码')) {
      const line: number = offset + 1
      const node: Option.Option<LocalAstNode> = Option.fromNullishOr(
        input.nodes.find((candidate: LocalAstNode): boolean => candidate.line === line),
      )
      diagnostics.push({
        ruleId: 'LINT-TEXT-UNSUPPORTED-CHARACTER',
        severity: LintSeverity.Error,
        message,
        methodKey: input.methodKey,
        location: {
          sourceRelativePath: input.sourceRelativePath,
          line: Option.some(line),
          sourceRef: Option.flatMap(
            node,
            (value: LocalAstNode): Option.Option<number> => value.sourceRef,
          ),
        },
      })
    }
    return diagnostics
  }
}
