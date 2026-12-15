import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import type {
  ResolvedSemanticDevice,
  SemanticAssemblyInput,
  SemanticDevice,
} from '../../../../script/semantic/SemanticAssembly.ts'

/** @anchor semantic-assembly-contract */
export interface ScriptParseFailure {
  readonly sourceRelativePath: string
  readonly cause: Error
}

export interface EntityLintSnapshot {
  readonly entities: SemanticAssemblyInput['entities']
  readonly analysis: SemanticAssemblyInput['analysis']
  readonly platform: SemanticAssemblyInput['platform']
  readonly devices: readonly SemanticDevice[]
  readonly baseline: EntityReadBaseline
  readonly scriptFailures: readonly ScriptParseFailure[]
}

export interface EntitySemanticSnapshot extends EntityLintSnapshot {
  readonly devices: readonly ResolvedSemanticDevice[]
}
