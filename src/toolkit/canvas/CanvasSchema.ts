import { Option } from 'effect'
import { Failure } from '../foundation/failures/Failure.ts'
import { CanvasNames, FieldKind } from './CanvasNames.ts'
import { CanvasTags } from './CanvasTags.ts'
import { CanvasValueCode } from './CanvasBinaryInput.ts'
import type { CanvasNode, Var } from './CanvasValues.ts'

/** @anchor canvas-schema */
export class CanvasSchema {
  private static readonly codes: ReadonlyMap<FieldKind, readonly number[]> = new Map([
    [FieldKind.Float, [CanvasValueCode.Float]],
    [FieldKind.Vector, [CanvasValueCode.Vector3]],
    [FieldKind.Bool, [CanvasValueCode.Bool]],
    [FieldKind.String, [CanvasValueCode.String]],
    [FieldKind.Color, [CanvasValueCode.Color, CanvasValueCode.String]],
    [FieldKind.List, [CanvasValueCode.List]],
    [FieldKind.Long, [CanvasValueCode.Long]],
  ])

  private constructor() {}

  /**
   * @anchor canvas-schema
   * @throws {Failure<string, object>} 字段不受支持。
   */
  public static accepts(typeName: string, fieldName: string, typeCode: number): boolean {
    return (
      CanvasTags.hasField(typeName, fieldName) &&
      Option.getOrThrow(
        Option.fromUndefinedOr(CanvasSchema.codes.get(CanvasSchema.kind(fieldName))),
      ).includes(typeCode)
    )
  }

  /** @throws {Failure<string, object>} 节点类型不允许该字段或字段值类型。 */
  public static requireFieldType(
    typeName: string,
    fieldName: string,
    typeCode: number,
    failureCode: string,
  ): void {
    if (!CanvasSchema.accepts(typeName, fieldName, typeCode))
      throw new Failure(failureCode, `节点类型 '${typeName}' 不允许字段 '${fieldName}'`, {
        typeName,
        fieldName,
      })
  }

  /**
   * @anchor canvas-schema
   * @throws {Failure<string, object>} 字段不受支持。
   */
  public static kind(fieldName: string): FieldKind {
    return CanvasNames.require(fieldName).kind
  }

  /** @throws {Failure<string, object>} 节点包含不允许的字段或字段值类型。 */
  public static exportFields(
    node: CanvasNode,
    failureCode: string,
  ): readonly (readonly [string, Var])[] {
    const fields: readonly (readonly [string, Var])[] = node.fields.payload()
    for (const [fieldName, value] of fields)
      CanvasSchema.requireFieldType(node.typeName, fieldName, value.typeCode(), failureCode)
    return fields
  }
}
