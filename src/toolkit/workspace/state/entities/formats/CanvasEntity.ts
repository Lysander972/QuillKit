import type { FileReference } from '../../../../project/FileEntities.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import type { FileEntity } from '../../../../project/FileEntities.ts'
import { CanvasConverter } from '../../../../canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import { FormatEntity } from './FormatEntity.ts'
import type { EncodedEntityFile } from './FormatEntity.ts'

/** @anchor entity-format-contract */
export class CanvasEntity extends FormatEntity {
  declare private readonly canvasNominal: never

  /** @anchor entity-format-contract */
  public constructor(
    public readonly declaration: FileEntity,
    public readonly document: CanvasDocument,
    public readonly originals: readonly FileReference[],
    baseline: EntityReadBaseline,
  ) {
    super(declaration.guid, declaration.relativePath, baseline)
  }

  /**
   * @anchor entity-format-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} Canvas 节点无效。
   */
  public override encode(): readonly EncodedEntityFile[] {
    return this.originals.map(
      /**
       * @anchor entity-format-contract
       * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} Canvas 节点无效。
       */
      (file: FileReference): EncodedEntityFile => ({
        fileRelativePath: file.fileRelativePath,
        bytes:
          file.fileRelativePath === this.sourceRelativePath
            ? CanvasConverter.toBinary(this.document)
            : file.copyBytes(),
      }),
    )
  }
}
