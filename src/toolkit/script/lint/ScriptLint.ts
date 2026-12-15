import { Option } from 'effect'
import type { LocalAstNode } from '../language/format/local_ast/LocalAst.ts'
import type { SymbolMethod } from '../analysis/SymbolTable.ts'
import { VariableLint } from './VariableLint.ts'
import { ScriptRules } from './ScriptRules.ts'
import { BuiltinCallLint } from './BuiltinCallLint.ts'
import { VariableInlineLint } from './VariableInlineLint.ts'
import type { ScriptLintInput, MethodLintInput, LintDiagnostic } from './LintContracts.ts'

interface MethodRule {
  (input: MethodLintInput): readonly LintDiagnostic[]
}

/** @anchor script-lint-contract */
export class ScriptLint {
  private static readonly rules: readonly MethodRule[] = [
    VariableLint.inspect,
    ScriptRules.inspect,
    BuiltinCallLint.inspect,
    VariableInlineLint.inspect,
  ]

  private constructor() {}

  /** @anchor script-lint-contract */
  public static inspect(input: ScriptLintInput): readonly LintDiagnostic[] {
    const method: SymbolMethod = Option.getOrThrow(
      Option.fromNullishOr(
        input.analysis.table.methods.find(
          (item: SymbolMethod): boolean => item.key === input.methodKey,
        ),
      ),
    )
    const nodes: LocalAstNode[] = []
    const pending: LocalAstNode[] = [...input.ast.nodes].reverse()
    while (pending.length > 0) {
      const node: LocalAstNode = Option.getOrThrow(Option.fromNullishOr(pending.pop()))
      pending.push(...[...node.children].reverse())
      if (!node.disabled) nodes.push(node)
    }
    const prepared: MethodLintInput = {
      ...input,
      method,
      sourceRelativePath: Option.getOrThrow(method.analysis).sourceRelativePath,
      nodes,
    }
    return ScriptLint.rules.flatMap((rule: MethodRule): readonly LintDiagnostic[] => rule(prepared))
  }
}
