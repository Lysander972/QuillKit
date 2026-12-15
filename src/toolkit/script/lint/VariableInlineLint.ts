import { Option } from 'effect'
import { CallKind, StatementKind } from '../language/format/local_ast/LocalAst.ts'
import type {
  CallArgument,
  CallSignature,
  LocalAstNode,
} from '../language/format/local_ast/LocalAst.ts'
import type {
  ParameterSemantics,
  PlatformMethod,
} from '../language/format/ts_conversion/ConversionBasis.ts'
import {
  BescriptTypes,
  VarTypeName,
  type ScriptParameter,
} from '../language/format/vocabulary/Vocabulary.ts'
import type { GlobalVariable } from '../language/format/device_context/GlobalVariables.ts'
import { ScriptRules } from './ScriptRules.ts'
import { LintSeverity, type LintDiagnostic, type MethodLintInput } from './LintContracts.ts'

interface UseSite {
  readonly call: CallSignature
  readonly node: LocalAstNode
  readonly parameter: Option.Option<ParameterSemantics>
}

interface Assignment {
  readonly call: CallSignature
  readonly node: LocalAstNode
  readonly variable: ScriptParameter
}

/** @anchor legacy-variable-inline */
export class VariableInlineLint {
  private static readonly constructors: ReadonlySet<string> = new Set([
    'create.float',
    'create.long',
    'create.bool',
    'create.color',
    'create.string',
    'creatVariable.Vector3',
  ])

  private constructor() {}

  public static inspect(this: void, input: MethodLintInput): readonly LintDiagnostic[] {
    if (input.ast.header.skip) return []
    const excluded: ReadonlySet<string> = new Set([
      ...input.context.globalVariables.map((entry: GlobalVariable): string => entry.name),
      ...input.ast.header.parameters.map((entry: ScriptParameter): string => entry.name),
      ...Option.toArray(input.ast.header.returnParameter).map(
        (entry: ScriptParameter): string => entry.name,
      ),
    ])
    const assignments: Map<string, Assignment[]> = new Map()
    const reads: Map<string, UseSite[]> = new Map()
    for (const node of input.nodes) {
      if (Option.isNone(node.call)) continue
      const call: CallSignature = node.call.value
      for (const variable of Option.toArray(call.returnVariable)) {
        if (!assignments.has(variable.name)) assignments.set(variable.name, [])
        Option.getOrThrow(Option.fromUndefinedOr(assignments.get(variable.name))).push({
          call,
          node,
          variable,
        })
      }
      VariableInlineLint.collectReads(input, node, call, (name: string, use: UseSite): void => {
        if (!reads.has(name)) reads.set(name, [])
        Option.getOrThrow(Option.fromUndefinedOr(reads.get(name))).push(use)
      })
    }
    const parents: ReadonlyMap<LocalAstNode, LocalAstNode> = new Map(
      input.nodes.flatMap(
        (node: LocalAstNode): readonly (readonly [LocalAstNode, LocalAstNode])[] =>
          node.children.map((child: LocalAstNode): readonly [LocalAstNode, LocalAstNode] => [
            child,
            node,
          ]),
      ),
    )
    const diagnostics: LintDiagnostic[] = []
    for (const [name, writes] of assignments) {
      const uses: Option.Option<UseSite[]> = Option.fromUndefinedOr(reads.get(name))
      if (excluded.has(name) || writes.length !== 1 || Option.isNone(uses)) continue
      const assignment: Assignment = Option.getOrThrow(Option.fromUndefinedOr(writes[0]))
      const diagnostic: Option.Option<LintDiagnostic> = VariableInlineLint.diagnostic(
        input,
        assignment,
        uses.value,
        parents,
      )
      diagnostics.push(...Option.toArray(diagnostic))
    }
    return diagnostics
  }

  private static collectReads(
    input: MethodLintInput,
    node: LocalAstNode,
    call: CallSignature,
    record: (name: string, use: UseSite) => void,
  ): void {
    const method: Option.Option<PlatformMethod> = input.basis.findMethod(call)
    for (const [index, argument] of call.arguments.entries()) {
      if (!argument.variable) continue
      const parameter: Option.Option<ParameterSemantics> = Option.flatMap(
        method,
        (resolved: PlatformMethod): Option.Option<ParameterSemantics> =>
          Option.fromUndefinedOr(resolved.parameters.at(index)),
      )
      record(argument.decodedText, {
        call,
        node,
        parameter,
      })
    }
    if (call.kind !== CallKind.DeviceFunction && call.kind !== CallKind.VariableFunction) return
    const owner: string = Option.getOrThrow(call.ownerName)
    record(owner, {
      call,
      node,
      parameter: Option.none(),
    })
  }

  private static diagnostic(
    input: MethodLintInput,
    assignment: Assignment,
    uses: readonly UseSite[],
    parents: ReadonlyMap<LocalAstNode, LocalAstNode>,
  ): Option.Option<LintDiagnostic> {
    const { call, node, variable }: Assignment = assignment
    if (node.kind !== StatementKind.Call || call.kind !== CallKind.Function) return Option.none()
    const site: UseSite = Option.getOrThrow(Option.fromUndefinedOr(uses[0]))
    const signature: Option.Option<PlatformMethod> = input.basis.findMethod(call)
    if (
      !Option.exists(
        signature,
        (method: PlatformMethod): boolean =>
          Option.contains(variable.typeName)(method.returnType) &&
          method.parameters.length === call.arguments.length,
      )
    )
      return Option.none()
    const constCreate: boolean =
      VariableInlineLint.constructors.has(call.functionName) &&
      call.arguments.length > 0 &&
      call.arguments.every((argument: CallArgument): boolean => !argument.variable)
    const canInline: boolean = constCreate
      ? uses.every(
          (use: UseSite): boolean =>
            VariableInlineLint.dominates(node, use.node, parents) &&
            VariableInlineLint.allowsConstant(variable.typeName, use, uses.length),
        )
      : !VariableInlineLint.constructors.has(call.functionName) &&
        variable.typeName === VarTypeName.Bool &&
        uses.length === 1 &&
        site.node.kind === StatementKind.If &&
        site.call.kind === CallKind.Function &&
        site.call.functionName === 'create.bool' &&
        site.call.arguments.length === 1 &&
        Option.isSome(site.parameter) &&
        parents.get(site.node) === parents.get(node) &&
        input.nodes.at(input.nodes.indexOf(node) + 1) === site.node &&
        !(
          ScriptRules.conditionRequiresVariables({ ...site.node, call: Option.some(call) }) &&
          call.arguments.some(
            (argument: CallArgument): boolean =>
              !argument.variable && Option.contains(VarTypeName.Bool)(argument.varType),
          )
        )
    if (!canInline) return Option.none()
    return Option.some({
      ruleId: constCreate ? 'LINT-VAR-INLINABLE-CONST' : 'LINT-VAR-INLINABLE-EXPR',
      severity: LintSeverity.Warning,
      message:
        (constCreate ? '局部变量可内联为常量: ' : 'if 条件可直接使用 Bool 表达式: ') +
        variable.name,
      methodKey: input.methodKey,
      location: {
        sourceRelativePath: input.sourceRelativePath,
        line: Option.some(node.line),
        sourceRef: node.sourceRef,
      },
    })
  }

  private static dominates(
    declaration: LocalAstNode,
    use: LocalAstNode,
    parents: ReadonlyMap<LocalAstNode, LocalAstNode>,
  ): boolean {
    if (declaration.line >= use.line) return false
    const parent: Option.Option<LocalAstNode> = Option.fromUndefinedOr(parents.get(declaration))
    if (Option.isNone(parent)) return declaration.depth === 0
    let cursor: Option.Option<LocalAstNode> = Option.fromUndefinedOr(parents.get(use))
    while (Option.isSome(cursor)) {
      if (cursor.value === parent.value) return true
      cursor = Option.fromUndefinedOr(parents.get(cursor.value))
    }
    return false
  }

  private static allowsConstant(type: VarTypeName, use: UseSite, reads: number): boolean {
    if (Option.isNone(use.parameter) || ScriptRules.conditionRequiresVariables(use.node))
      return false
    const { valueType, implicitString }: ParameterSemantics = use.parameter.value
    return (
      valueType === type ||
      (reads === 1 &&
        use.call.kind === CallKind.Function &&
        use.call.functionName === 'create.string' &&
        valueType === VarTypeName.String &&
        implicitString &&
        BescriptTypes.valueParameterTypes.has(type))
    )
  }
}
