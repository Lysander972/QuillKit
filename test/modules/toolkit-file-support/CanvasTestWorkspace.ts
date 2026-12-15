import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import { TsViewConversionAdapter } from '../../../src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts'
import { CanvasViewConversionAdapter } from '../../../src/toolkit/workspace/delivery/presentation/conversion/tsx/CanvasViewConversion.ts'
import { ProjectFileTree } from '../../../src/toolkit/workspace/state/files/ProjectFileTree.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import {
  CanvasConversionService,
  type CanvasConversionPort,
} from '../../../src/toolkit/workspace/delivery/presentation/conversion/canvas/CanvasConversion.ts'
import { CanvasEntity } from '../../../src/toolkit/workspace/state/entities/formats/CanvasEntity.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import type { CanvasDocument } from '../../../src/toolkit/canvas/CanvasValues.ts'
import { FileTestWorkspace } from './FileTestWorkspace.ts'
import { Compute } from '../../../src/toolkit/workspace/compute/WorkspaceCompute.ts'
import type { FileReference } from '../../../src/toolkit/project/FileEntities.ts'

/** @anchor canvas-conversion-test-resources */
export class CanvasTestWorkspace {
  private constructor(
    public readonly entities: ProjectEntities,
    public readonly workspace: FileTestWorkspace,
    public readonly application: Awaited<ReturnType<FileTestWorkspace['open']>>,
    public readonly compute: Compute,
    private readonly resources: AsyncDisposableStack,
    public readonly conversion: CanvasConversionPort,
    public readonly ts: TsViewConversionAdapter,
    public readonly tsx: CanvasViewConversionAdapter,
  ) {}
  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').FailureGroup<"view-refresh">} 派生视图刷新失败。
   */
  public static async make(mode: ViewMode = ViewMode.Memory): Promise<CanvasTestWorkspace> {
    await using resources: AsyncDisposableStack = new AsyncDisposableStack()
    const workspace: FileTestWorkspace = await FileTestWorkspace.make()
    resources.defer((): Promise<void> => workspace.close())
    await workspace.write('setting.json', 'guid: project\nname: Canvas\nmainMap: ""\n')
    const app: Awaited<ReturnType<typeof workspace.open>> = await workspace.open(mode)
    return new CanvasTestWorkspace(
      app.get(ProjectEntities),
      workspace,
      app,
      app.get(Compute),
      resources.move(),
      app.get(CanvasConversionService),
      app.get(TsViewConversionAdapter),
      app.get(CanvasViewConversionAdapter),
    )
  }
  public [Symbol.asyncDispose](): Promise<void> {
    return this.resources.disposeAsync()
  }
}

/** @anchor canvas-conversion-test-resources */
export class CanvasEntityFixture {
  private constructor() {}
  public static reference(fileRelativePath: string, bytes: Uint8Array): FileReference {
    return ProjectFileTree.reference(fileRelativePath, Uint8Array.from(bytes))
  }
  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<string, object>} Canvas 文档无法编码为二进制。
   */
  public static fromDocument(document: CanvasDocument): CanvasEntity {
    const bytes: Uint8Array = CanvasConverter.toBinary(document)
    const guid: string = 'a'.repeat(32)
    return new CanvasEntity(
      {
        guid,
        relativePath: 'ui.canvas',
        revision: 'body',
        guidRelativePath: 'ui.canvas.guid',
        guidRevision: 'identity',
      },
      document,
      [
        CanvasEntityFixture.reference('ui.canvas', bytes),
        CanvasEntityFixture.reference('ui.canvas.guid', new TextEncoder().encode(guid)),
      ],
      {
        files: [
          { relativePath: 'ui.canvas', revision: 'body' },
          { relativePath: 'ui.canvas.guid', revision: 'identity' },
          { relativePath: '图片.png', revision: 'image' },
        ],
        directories: [{ relativePath: '', entries: ['ui.canvas', 'ui.canvas.guid', '图片.png'] }],
        fixedInputs: [{ name: 'platform', revision: 'platform-v1' }],
      },
    )
  }
}
