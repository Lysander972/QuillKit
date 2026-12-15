import { Option } from 'effect'
import { LocalAstCalls } from '../language/format/local_ast/LocalAst.ts'
import type { CallSignature } from '../language/format/local_ast/LocalAst.ts'
import type { GlobalVariable } from '../language/format/device_context/GlobalVariables.ts'
import type { ScriptParameter } from '../language/format/vocabulary/Vocabulary.ts'
import type { LintDiagnostic, LintLocation, MethodLintInput } from './LintContracts.ts'
import { LintSeverity } from './LintContracts.ts'

enum VariableRole {
  Parameter = 'parameter',
  Return = 'return',
  Local = 'local',
}

interface VariableDeclaration extends ScriptParameter {
  readonly location: LintLocation
  readonly role: VariableRole
}

/** @anchor script-lint-contract */
export class VariableLint {
  private constructor() {}

  public static inspect(this: void, input: MethodLintInput): readonly LintDiagnostic[] {
    if (input.ast.header.skip) return []
    const headerLocation: LintLocation = {
      sourceRelativePath: input.sourceRelativePath,
      line: Option.none(),
      sourceRef: Option.none(),
    }
    const globals: ReadonlyMap<string, GlobalVariable> = new Map(
      input.context.globalVariables.map((variable: GlobalVariable): [string, GlobalVariable] => [
        variable.name,
        variable,
      ]),
    )
    const declarations: VariableDeclaration[] = input.ast.header.parameters.map(
      (parameter: ScriptParameter): VariableDeclaration => ({
        ...parameter,
        role: VariableRole.Parameter,
        location: headerLocation,
      }),
    )
    for (const parameter of Option.toArray(input.ast.header.returnParameter))
      declarations.push({ ...parameter, role: VariableRole.Return, location: headerLocation })
    VariableLint.collectDeclarations(input, declarations.push.bind(declarations))
    const reads: ReadonlySet<string> = new Set(LocalAstCalls.readVariables(input.ast.nodes))
    const diagnostics: LintDiagnostic[] = []
    VariableLint.inspectGlobals(input, declarations, globals, diagnostics.push.bind(diagnostics))
    const locals: Map<string, VariableDeclaration> = new Map()
    for (const declaration of declarations)
      if (!locals.has(declaration.name)) locals.set(declaration.name, declaration)
    for (const declaration of locals.values()) {
      if (
        globals.has(declaration.name) ||
        reads.has(declaration.name) ||
        Option.exists(
          input.ast.header.returnParameter,
          (parameter: ScriptParameter): boolean => parameter.name === declaration.name,
        )
      )
        continue
      diagnostics.push({
        ruleId: 'LINT-VAR-UNUSED',
        severity: LintSeverity.Warning,
        message: '变量未被使用: ' + declaration.name,
        methodKey: input.methodKey,
        location: declaration.location,
      })
    }
    return diagnostics
  }

  private static collectDeclarations(
    input: MethodLintInput,
    appendDeclarations: (value: VariableDeclaration) => void,
  ): void {
    for (const node of input.nodes) {
      if (Option.isNone(node.call)) continue
      const call: CallSignature = node.call.value
      for (const parameter of Option.toArray(call.returnVariable))
        appendDeclarations({
          ...parameter,
          role: VariableRole.Local,
          location: {
            sourceRelativePath: input.sourceRelativePath,
            line: Option.some(node.line),
            sourceRef: node.sourceRef,
          },
        })
    }
  }

  private static inspectGlobals(
    input: MethodLintInput,
    declarations: readonly VariableDeclaration[],
    globals: ReadonlyMap<string, GlobalVariable>,
    appendDiagnostics: (value: LintDiagnostic) => void,
  ): void {
    const reportedLocals: Set<string> = new Set()
    for (const declaration of declarations) {
      const global: Option.Option<GlobalVariable> = Option.fromNullishOr(
        globals.get(declaration.name),
      )
      if (Option.isNone(global)) continue
      if (declaration.role === VariableRole.Parameter || declaration.role === VariableRole.Return)
        appendDiagnostics({
          ruleId:
            declaration.role === VariableRole.Parameter
              ? 'LINT-PARAM-CLASH-GLOBAL'
              : 'LINT-GLOBAL-CLASH-RETURN',
          severity: LintSeverity.Error,
          message:
            (declaration.role === VariableRole.Parameter
              ? '方法参数与全局变量同名: '
              : '返回名与全局变量同名: ') + declaration.name,
          methodKey: input.methodKey,
          location: declaration.location,
        })
      if (
        declaration.role === VariableRole.Local &&
        declaration.typeName !== global.value.typeName &&
        !reportedLocals.has(declaration.name)
      ) {
        reportedLocals.add(declaration.name)
        appendDiagnostics({
          ruleId: 'LINT-VAR-GLOBAL-TYPE-MISMATCH',
          severity: LintSeverity.Error,
          message:
            '与全局变量同名的变量使用了不同类型: ' +
            declaration.name +
            '（' +
            declaration.typeName +
            ' / ' +
            global.value.typeName +
            '）',
          methodKey: input.methodKey,
          location: declaration.location,
        })
      }
    }
  }
}
