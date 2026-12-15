import type { FileReference } from '../../../../project/FileEntities.ts'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import type { LocalAst } from '../../../../script/language/format/local_ast/LocalAst.ts'
import { BescriptWriter } from '../../../../script/language/format/conversion/BescriptConverter.ts'
import { Option } from 'effect'
import { FormatEntity } from './FormatEntity.ts'
import type { EncodedEntityFile } from './FormatEntity.ts'
import { FileText } from '../../../../foundation/text/FileText.ts'

/** @anchor entity-format-contract */
export class ScriptEntity extends FormatEntity {
  declare private readonly scriptNominal: never

  /** @anchor entity-format-contract */
  public constructor(
    id: string,
    scriptRelativePath: string,
    baseline: EntityReadBaseline,
    public readonly ast: LocalAst,
    public readonly originals: readonly FileReference[],
  ) {
    super(id, scriptRelativePath, baseline)
  }

  /**
   * @anchor entity-format-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 脚本实体缺少正文来源或文本编码失败。
   */
  public override encode(): readonly EncodedEntityFile[] {
    const source: FileReference = Option.getOrThrowWith(
      Option.fromNullishOr(
        this.originals.find(
          (file: FileReference): boolean => file.fileRelativePath === this.sourceRelativePath,
        ),
      ),
      (): Error =>
        new Failure('script-entity', '脚本实体缺少正文来源: ' + this.sourceRelativePath, {
          sourceRelativePath: this.sourceRelativePath,
        }),
    )
    const text: string = BescriptWriter.serialize(this.ast)
    return this.originals.map(
      /**
       * @anchor entity-format-contract
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 文本编码失败。
       */
      (file: FileReference): EncodedEntityFile => ({
        fileRelativePath: file.fileRelativePath,
        bytes: file === source ? FileText.encode(text) : file.copyBytes(),
      }),
    )
  }
}
