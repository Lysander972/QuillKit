import type {} from '../../../../foundation/failures/Failure.ts'
import { FileText } from '../../../../foundation/text/FileText.ts'
import { TextNormalization, TextPolicy } from '../../../../foundation/text/TextNormalization.ts'
import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'
import type { TsViewOutput } from '../../../../script/language/format/ts_text/TsViewText.ts'
import type { CompressionTable } from '../../../../script/language/format/ts_conversion/ConversionBasis.ts'
import { FormatEntity } from './FormatEntity.ts'
import type { EncodedEntityFile } from './FormatEntity.ts'
import { DerivedViewPaths } from '../../../../project/DerivedViewPaths.ts'
import { CarrierTsPrinter, type CarrierTsLink } from '../../../../project/CarrierTs.ts'
import type {
  CarrierStructureRead,
  CarrierStructureSources,
} from '../../../../project/CarrierStructure.ts'

/** @anchor view-entity-contract */
export abstract class ToolkitEntity extends FormatEntity {
  declare private readonly viewNominal: never

  /** @anchor view-entity-contract */
  protected constructor(
    public readonly sourceEntityId: string,
    public readonly viewRelativePath: string,
    baseline: EntityReadBaseline,
    public readonly text: string,
  ) {
    super(viewRelativePath, viewRelativePath, baseline)
  }

  /**
   * @anchor view-entity-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 文件文本不符合对应格式策略。
   */
  public override encode(): readonly EncodedEntityFile[] {
    FileText.require(this.text, this.viewRelativePath)
    return [{ fileRelativePath: this.viewRelativePath, bytes: FileText.encode(this.text) }]
  }
}

/** @anchor view-entity-contract */
export class TsViewEntity extends ToolkitEntity {
  declare private readonly tsNominal: never
  public readonly lineMap: TsViewOutput['lineMap']
  public readonly positions: TsViewOutput['positions']
  public readonly language: TsViewOutput['language']

  /** @anchor view-entity-contract */
  public constructor(
    sourceEntityId: string,
    viewRelativePath: string,
    baseline: EntityReadBaseline,
    output: TsViewOutput,
    public readonly compression: CompressionTable,
  ) {
    super(sourceEntityId, viewRelativePath, baseline, output.text)
    this.lineMap = output.lineMap
    this.positions = output.positions
    this.language = output.language
  }
}

/** @anchor view-entity-contract */
export class CarrierViewEntity extends ToolkitEntity {
  declare private readonly carrierNominal: never
  /**
   * @anchor view-entity-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 载体结构文本格式化失败。
   */
  public constructor(
    sourceEntityId: string,
    viewRelativePath: string,
    baseline: EntityReadBaseline,
    public readonly structure: CarrierStructureRead,
    public readonly sources: CarrierStructureSources,
    links: readonly CarrierTsLink[],
  ) {
    super(
      sourceEntityId,
      viewRelativePath,
      baseline,
      TextNormalization.format(
        CarrierTsPrinter.print(structure.view, structure.differences, links),
        TextPolicy.Artifact,
      ),
    )
  }
}

/** @anchor view-entity-contract */
export class CanvasViewEntity extends ToolkitEntity {
  declare private readonly canvasNominal: never
  /** @anchor view-entity-contract */
  public constructor(
    sourceEntityId: string,
    viewRelativePath: string,
    baseline: EntityReadBaseline,
    text: string,
    public readonly document: CanvasDocument,
  ) {
    super(sourceEntityId, viewRelativePath, baseline, text)
  }
}

/** @anchor view-entity-contract */
export class ReferenceViewEntity extends ToolkitEntity {
  declare private readonly referenceNominal: never
  public static readonly directoryRelativePath: string =
    DerivedViewPaths.rootRelativePath + '/bescript_reference'
  public static readonly repositoryRelativePath: string =
    ReferenceViewEntity.directoryRelativePath + '/CodeRepo.ts'
  public static readonly logicRelativePath: string =
    ReferenceViewEntity.directoryRelativePath + '/custom-logic.d.ts'
  public static readonly sdkTypesRelativePath: string =
    ReferenceViewEntity.directoryRelativePath + '/sdk.ts'
  public static readonly paletteRelativePath: string =
    ReferenceViewEntity.directoryRelativePath + '/palette.d.ts'
  public static readonly configRelativePath: string =
    DerivedViewPaths.rootRelativePath + '/tsconfig.json'

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').Failure<string, object>} 派生视图路径无效。
   */
  public static get rendererRelativePath(): string {
    return DerivedViewPaths.fromView('bescript_reference/CanvasRenderer.ts')
  }

  /**
   * @anchor view-entity-contract
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 参考视图文本格式化失败。
   */
  public constructor(relativePath: string, baseline: EntityReadBaseline, text: string) {
    super(
      relativePath,
      relativePath,
      baseline,
      TextNormalization.format(text, FileText.policy(relativePath)),
    )
  }
}

export class RepositoryViewEntity extends ReferenceViewEntity {
  declare private readonly repositoryNominal: never

  /**
   * @throws {import('../../../../foundation/failures/Failure.ts').QuillKitException} 参考视图文本格式化失败。
   */
  public constructor(
    baseline: EntityReadBaseline,
    text: string,
    public readonly sourceLines: ReadonlyMap<string, number>,
  ) {
    super(ReferenceViewEntity.repositoryRelativePath, baseline, text)
  }
}
