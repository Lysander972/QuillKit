import type {} from '../../../../../foundation/failures/Failure.ts'
import { posix } from 'node:path'
import { DerivedViewPaths } from '../../../../../project/DerivedViewPaths.ts'
import type { EntityFileDeclaration } from '../../../../../project/LogicalEntities.ts'
import { TsViewStrings } from '../../../../../script/language/format/ts_conversion/TsViewStrings.ts'
import { CanvasTypeDeclarations } from '../../../../../canvas/CanvasTsx.ts'
import type { CanvasColor } from '../../../../../canvas/render/CanvasTypesBase.ts'
import { ReferenceViewEntity } from '../../../../state/entities/formats/ToolkitEntity.ts'

interface PaletteReferenceInput {
  readonly colors: ReadonlyMap<string, CanvasColor>
  readonly files: readonly EntityFileDeclaration[]
}

/** @anchor derived-view-delivery */
export class CanvasTypesReference {
  private constructor() {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 派生视图路径无效。
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static declare(): ReferenceViewEntity {
    const paletteRelativePath: string = posix.relative(
      posix.dirname(DerivedViewPaths.canvasTypesRelativePath),
      ReferenceViewEntity.paletteRelativePath,
    )
    return new ReferenceViewEntity(
      DerivedViewPaths.canvasTypesRelativePath,
      { files: [], directories: [], fixedInputs: [] },
      '/// <reference path=' +
        TsViewStrings.quote(paletteRelativePath) +
        ' />\n' +
        CanvasTypeDeclarations.render(),
    )
  }
}

export class ProjectPaletteReference {
  private constructor() {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static declare(this: void, { colors, files }: PaletteReferenceInput): ReferenceViewEntity {
    const declarations: string[] = ['declare namespace ColorPalette {', '  interface Entries {']
    for (const [name, { r, g, b, a }] of [...colors].sort(
      (
        [left]: [string, NonNullable<ReturnType<typeof colors.get>>],
        [right]: [string, NonNullable<ReturnType<typeof colors.get>>],
      ): number => left.localeCompare(right, 'en'),
    )) {
      const rgba: string = [r, g, b, a]
        .map((channel: number): number => Math.round(channel * 255))
        .join(', ')
      declarations.push(
        '    readonly ' +
          TsViewStrings.quote(name) +
          ': Entry & { readonly rgba: readonly [' +
          rgba +
          '] };',
      )
    }
    declarations.push(
      '  }',
      '  interface Entry { readonly paletteColor: unique symbol }',
      '  function get<Name extends keyof Entries>(name: Name): Entries[Name];',
      '}',
    )
    return new ReferenceViewEntity(
      ReferenceViewEntity.paletteRelativePath,
      { files, directories: [], fixedInputs: [] },
      declarations.join('\n'),
    )
  }
}
