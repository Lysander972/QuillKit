import { Option } from 'effect'
import type { NodeSourceCoordinates, SourceRange } from '../local_ast/SourceLayout.ts'

/** @anchor bescript-ts-positions */
export interface ScriptPosition extends SourceRange {
  readonly scriptRelativePath: string
}

/** @anchor bescript-ts-positions */
export interface NodePositions {
  readonly opening: Option.Option<ScriptPosition>
  readonly closing: Option.Option<ScriptPosition>
}

/** @anchor bescript-ts-positions */
export class MethodOrigins {
  private constructor() {}

  /** @anchor bescript-ts-positions */
  public static positions(
    nodes: readonly NodeSourceCoordinates[],
    scriptRelativePath: string,
  ): ReadonlyMap<number, NodePositions> {
    const result: Map<number, NodePositions> = new Map()
    for (const node of nodes)
      result.set(node.id, {
        opening: Option.some({ ...node.openingRange, scriptRelativePath }),
        closing: Option.map(node.closingRange, (range: SourceRange): ScriptPosition => ({
          ...range,
          scriptRelativePath,
        })),
      })
    return result
  }
}
