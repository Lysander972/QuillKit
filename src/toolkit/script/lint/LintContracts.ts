import type { Option } from 'effect'
import type { LocalAst, LocalAstNode } from '../language/format/local_ast/LocalAst.ts'
import type { BescriptDeviceContext } from '../language/format/device_context/DeviceContext.ts'
import type { CallGraph } from '../analysis/CallGraph.ts'
import type { SymbolMethod } from '../analysis/SymbolTable.ts'
import type { ConversionBasis } from '../language/format/ts_conversion/ConversionBasis.ts'

/** @anchor script-lint-contract */
export enum LintSeverity {
  Info = 'info',
  Warning = 'warning',
  Error = 'error',
  Fatal = 'fatal',
}

/** @anchor script-lint-contract */
export interface ScriptLintInput {
  readonly methodKey: string
  readonly ast: LocalAst
  readonly context: BescriptDeviceContext
  readonly analysis: CallGraph
  readonly basis: ConversionBasis
  readonly collidableDevices: ReadonlySet<string>
  readonly resourceFilenames: ReadonlySet<string>
}

/** @anchor script-lint-contract */
export interface LintLocation {
  readonly sourceRelativePath: string
  readonly line: Option.Option<number>
  readonly sourceRef: Option.Option<number>
}

export interface MethodLintInput extends ScriptLintInput {
  readonly method: SymbolMethod
  readonly sourceRelativePath: string
  readonly nodes: readonly LocalAstNode[]
}

/** @anchor script-lint-contract */
export interface LintDiagnostic {
  readonly ruleId: string
  readonly severity: LintSeverity
  readonly message: string
  readonly methodKey: string
  readonly location: LintLocation
}
