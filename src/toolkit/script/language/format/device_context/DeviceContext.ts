import { Failure } from '../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { z } from 'zod'
import { WorkspacePaths } from '../../../../project/WorkspacePaths.ts'
import { BescriptSchema } from '../vocabulary/Vocabulary.ts'
import { LocalAstSchema, type LocalAst, type LocalAstBody } from '../local_ast/LocalAst.ts'
import type { NodeSourceCoordinates } from '../local_ast/SourceLayout.ts'
import { DeviceMetadataSchema, type DeviceMetadata } from './DeviceMetadata.ts'
import { GlobalVariableSchema, type GlobalVariable } from './GlobalVariables.ts'
import {
  ScriptListSchema,
  type ScriptEntry,
  type ScriptGroup,
  ScriptGroupKind,
} from './ScriptList.ts'

/** @anchor bescript-device-context */
export interface DeviceScriptBinding extends ScriptEntry {
  readonly sourceRelativePath: string
}

/** @anchor bescript-device-context */
export interface PrintSource {
  readonly nodes: readonly NodeSourceCoordinates[]
}

export interface PrintLocalAst extends LocalAstBody {
  readonly source: Option.Option<PrintSource>
}

export interface DeviceFunction<Ast extends PrintLocalAst = LocalAst> {
  readonly binding: DeviceScriptBinding
  readonly ast: Ast
}

/** @anchor bescript-device-context */
export interface BescriptDeviceContext<Ast extends PrintLocalAst = LocalAst> {
  readonly metadata: DeviceMetadata
  readonly globalVariables: readonly GlobalVariable[]
  readonly scriptGroups: readonly ScriptGroup<DeviceFunction<Ast>>[]
}

/** @anchor bescript-device-context */
export class DeviceContextSchema {
  private static readonly functionSchema: z.ZodType<DeviceFunction> = z.strictObject({
    binding: z.looseObject({ sourceRelativePath: z.string() }).transform(
      /**
       * @anchor bescript-device-context
       * @throws {Failure<string, object>} 脚本绑定无效，或工程相对路径不符合路径规范。
       */
      ({
        sourceRelativePath,
        ...entry
      }: Pick<DeviceScriptBinding, 'sourceRelativePath'>): DeviceScriptBinding => ({
        ...ScriptListSchema.parseEntry(entry),
        sourceRelativePath: WorkspacePaths.require(sourceRelativePath),
      }),
    ),
    ast: z.custom<LocalAst>(
      /**
       * @anchor bescript-device-context
       * @throws {Failure<"local-ast", {}>} 根节点深度必须为 0。
       */
      (input: Parameters<typeof LocalAstSchema.parse>[0]): boolean => {
        LocalAstSchema.parse(input)
        return true
      },
    ),
  })

  private static readonly group: z.ZodType<ScriptGroup<DeviceFunction>> = z.strictObject({
    kind: z.enum(ScriptGroupKind),
    eventName: BescriptSchema.option(z.string().min(1)),
    entries: z.array(DeviceContextSchema.functionSchema),
  })

  private static readonly context: z.ZodType<BescriptDeviceContext> = z.strictObject({
    metadata: DeviceMetadataSchema.schema,
    globalVariables: z.unknown().transform(
      /**
       * @anchor bescript-device-context
       * @throws {Failure<"global-variables", {}>} 全局变量名重复。
       */
      (input: Parameters<typeof GlobalVariableSchema.parse>[0]): readonly GlobalVariable[] =>
        GlobalVariableSchema.parse(input),
    ),
    scriptGroups: z.array(DeviceContextSchema.group),
  })

  private constructor() {}

  /** @anchor bescript-device-context */
  /**
   * @external-input-exempt 原生 BeScript 零件上下文在这里按 schema 校验。
   * @throws {Failure<"device-context", {}>} 事件组必须携带事件名，自定义组不能携带事件名。
   */
  public static parse(input: unknown): BescriptDeviceContext {
    const context: BescriptDeviceContext = DeviceContextSchema.context.parse(input)
    return DeviceContextSchema.validateGroups(context)
  }

  /**
   * @anchor bescript-device-context
   * @throws {Failure<"device-context", {}>} 事件组必须携带事件名，自定义组不能携带事件名。
   */
  public static validateGroups(context: BescriptDeviceContext): BescriptDeviceContext {
    const groups: Set<string> = new Set<string>()
    for (const group of context.scriptGroups) {
      if ((group.kind === ScriptGroupKind.Event) !== Option.isSome(group.eventName)) {
        throw new Failure('device-context', '事件组必须携带事件名，自定义组不能携带事件名', {})
      }
      const key: string = Option.match(group.eventName, {
        onNone: (): string => 'custom',
        onSome: (name: string): string => `event:${name}`,
      })
      if (groups.has(key)) {
        throw new Failure('device-context', '脚本组重复: ' + key, { key })
      }
      groups.add(key)
      const names: Set<string> = new Set<string>()
      for (const item of group.entries) {
        if (names.has(item.binding.name)) {
          throw new Failure('device-context', '脚本组内引用名称重复: ' + item.binding.name, {
            name: item.binding.name,
          })
        }
        names.add(item.binding.name)
      }
    }
    return context
  }
}
