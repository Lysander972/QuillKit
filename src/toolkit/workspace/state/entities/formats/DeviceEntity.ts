import type { FileReference } from '../../../../project/FileEntities.ts'
import { LogicalEntityKind } from '../../../../project/LogicalEntities.ts'
import { ScriptOrigin } from '../../../../project/LogicalEntities.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import {
  LogicalDevice,
  type LogicalScriptEntry,
  type LogicalVariable,
} from '../../../../project/LogicalEntities.ts'
import { Option } from 'effect'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../../script/language/format/device_context/DeviceContext.ts'
import type { ConversionBasisData } from '../../../../script/language/format/ts_conversion/ConversionBasis.ts'
import {
  ScriptListSchema,
  type ScriptGroup,
} from '../../../../script/language/format/device_context/ScriptList.ts'
import { BescriptWriter } from '../../../../script/language/format/conversion/BescriptConverter.ts'
import { DeviceMetadataSchema } from '../../../../script/language/format/device_context/DeviceMetadata.ts'
import { GlobalVariableSchema } from '../../../../script/language/format/device_context/GlobalVariables.ts'
import { BomPolicy, FileText } from '../../../../foundation/text/FileText.ts'
import { FormatEntity } from './FormatEntity.ts'
import type { EncodedEntityFile } from './FormatEntity.ts'
import { LogicalEntityPaths } from '../../../../project/LogicalEntityPaths.ts'

/** @anchor entity-format-contract */
export class DeviceEntity extends FormatEntity {
  declare private readonly deviceNominal: never

  /**
   * @anchor entity-format-contract
   * @throws {Failure<"device-entity", {}>} 零件身份与转换依据不一致。
   */
  public constructor(
    public readonly declaration: LogicalDevice,
    public readonly context: BescriptDeviceContext,
    public readonly originals: readonly FileReference[],
    public readonly conversionBasis: ConversionBasisData,
    baseline: EntityReadBaseline,
    private readonly originalContext: BescriptDeviceContext = context,
    public readonly imageSliceEdits: readonly import('../../../../canvas/ImageSlice.ts').ImageSliceReference[] = [],
  ) {
    super(declaration.id, declaration.primaryRelativePath, baseline)
    if (conversionBasis.identity.deviceRelativePath !== declaration.primaryRelativePath)
      throw new Failure('device-entity', '零件身份与转换依据不一致', {})
  }

  /**
   * @anchor entity-format-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 文本编码失败或同一脚本来源有不同编辑结果。
   */
  public override encode(): readonly EncodedEntityFile[] {
    const originals: ReadonlyMap<string, string> = new Map(
      this.originals.map((file: FileReference): [string, string] => [
        file.fileRelativePath,
        file.text(BomPolicy.Strip),
      ]),
    )
    const outputs: Map<string, string> = new Map(originals)
    const deviceRelativePath: string = this.declaration.deviceJsonRelativePath
    outputs.set(
      deviceRelativePath,
      DeviceMetadataSchema.update(
        Option.getOrThrow(Option.fromNullishOr(originals.get(deviceRelativePath))),
        this.declaration.fields,
      ),
    )
    const variablesRelativePath: string = this.declaration.variablesRelativePath
    if (Option.isSome(this.declaration.variables)) {
      outputs.set(
        variablesRelativePath,
        GlobalVariableSchema.write(
          this.declaration.variables.value,
          Option.fromNullishOr(originals.get(variablesRelativePath)),
        ),
      )
    }

    this.removeOriginalScriptFiles(originals, outputs.delete.bind(outputs))
    const changedScripts: Map<string, string> = new Map()
    for (const group of this.context.scriptGroups) {
      this.encodeGroup(
        group,
        originals,
        outputs.set.bind(outputs),
        changedScripts,
        changedScripts.set.bind(changedScripts),
      )
    }
    for (const [relativePath, text] of changedScripts) outputs.set(relativePath, text)
    return Array.from(
      outputs,
      /**
       * @anchor entity-format-contract
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 文本编码失败。
       */
      ([fileRelativePath, text]: [string, string]): EncodedEntityFile => ({
        fileRelativePath,
        bytes: FileText.encode(text),
      }),
    )
  }

  /**
   * @anchor entity-format-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本路径或清单校验失败。
   */
  private removeOriginalScriptFiles(
    originals: ReadonlyMap<string, string>,
    removeOutput: (relativePath: string) => void,
  ): void {
    // 清单和内联正文属于零件。仓库正文和 GUID 随来源保留，可由多个绑定引用。
    for (const relativePath of originals.keys()) {
      if (
        relativePath.startsWith(this.sourceRelativePath + '/') &&
        LogicalEntityPaths.isScriptList(relativePath)
      )
        removeOutput(relativePath)
    }
    for (const group of this.originalContext.scriptGroups)
      for (const { binding } of group.entries)
        if (binding.origin === ScriptOrigin.Inline) removeOutput(binding.sourceRelativePath)
  }

  /**
   * @anchor entity-format-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 同一脚本来源有不同编辑结果或脚本序列化失败。
   */
  private encodeGroup(
    group: ScriptGroup<DeviceFunction>,
    originals: ReadonlyMap<string, string>,
    setOutput: (relativePath: string, text: string) => void,
    changedScripts: ReadonlyMap<string, string>,
    setChangedScript: (relativePath: string, text: string) => void,
  ): void {
    const groupRelativePath: string = this.declaration.createRelativePath(
      LogicalEntityKind.ScriptGroup,
      LogicalEntityPaths.scriptGroupName(group.eventName),
    )
    const listRelativePath: string = LogicalEntityPaths.scriptList(groupRelativePath)
    const entries: LogicalScriptEntry[] = []
    for (const { binding, ast } of group.entries) {
      const relativePath: string = binding.sourceRelativePath
      const previous: Option.Option<string> = Option.fromNullishOr(originals.get(relativePath))
      const text: string = BescriptWriter.serialize(ast)
      if (!Option.contains(text)(previous)) {
        const changed: Option.Option<string> = Option.fromNullishOr(
          changedScripts.get(relativePath),
        )
        if (Option.isSome(changed) && changed.value !== text)
          throw new Failure('device-entity', '同一脚本来源有不同编辑结果: ' + relativePath, {
            relativePath,
          })
        setChangedScript(relativePath, text)
      }
      if (Option.isSome(previous)) setOutput(relativePath, previous.value)
      entries.push({
        name: binding.name,
        origin: binding.origin,
        guid: binding.guid,
        private: binding.isPrivate,
        relativePath:
          binding.origin === ScriptOrigin.Inline ? Option.some(relativePath) : Option.none(),
      })
    }
    setOutput(
      listRelativePath,
      ScriptListSchema.update(
        entries,
        groupRelativePath,
        Option.getOrElse(Option.fromNullishOr(originals.get(listRelativePath)), (): string => '[]'),
      ),
    )
  }

  /**
   * @anchor entity-format-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 零件类型与载体索引不一致或身份与转换依据不一致。
   */
  public withContext(
    context: BescriptDeviceContext,
    imageSliceEdits: readonly import('../../../../canvas/ImageSlice.ts').ImageSliceReference[] = [],
  ): DeviceEntity {
    if (context.metadata.deviceType !== this.declaration.deviceType)
      throw new Failure(
        'device-entity',
        '零件类型由载体索引和零件元数据共同决定: ' + this.sourceRelativePath,
        { sourceRelativePath: this.sourceRelativePath },
      )
    const declaration: LogicalDevice = new LogicalDevice({
      primaryRelativePath: this.declaration.primaryRelativePath,
      parentId: this.declaration.parentEntityId,
      files: this.declaration.files,
      directories: this.declaration.directories,
      deviceId: this.declaration.deviceId,
      deviceType: context.metadata.deviceType,
      fields: {
        logicName: context.metadata.logicName,
        mechFileGuid: context.metadata.mechFileGuid,
        stickToBone: context.metadata.stickToBone,
      },
      variables:
        Option.isNone(this.declaration.variables) && context.globalVariables.length === 0
          ? Option.none()
          : Option.some(
              context.globalVariables.map(
                (variable: BescriptDeviceContext['globalVariables'][number]): LogicalVariable => ({
                  ...variable,
                }),
              ),
            ),
    })
    return new DeviceEntity(
      declaration,
      context,
      this.originals,
      this.conversionBasis,
      this.baseline,
      this.originalContext,
      imageSliceEdits,
    )
  }
}
