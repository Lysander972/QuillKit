import { Option } from 'effect'
import { availableParallelism } from 'node:os'
import { LogicalEntityPaths } from '../../../project/LogicalEntityPaths.ts'
import { ProjectSettingsParser } from '../../../project/ProjectSettings.ts'
import { PlatformFiles } from './PlatformFiles.ts'
import { ProjectFileTree } from './ProjectFileTree.ts'
import type { FileMetadata } from './FileContracts.ts'

/** @anchor project-root-preflight */
export class ProjectRoot {
  private constructor() {}
  /**
   * @anchor project-root-preflight
   * @throws {import('../../../foundation/failures/Failure.ts').QuillKitException} 工程根、设置文件或路径校验失败。
   */
  public static async validate(workspaceFullPath: string): Promise<Option.Option<ProjectFileTree>> {
    const platform: PlatformFiles = await PlatformFiles.open(
      workspaceFullPath,
      availableParallelism(),
    )
    const metadata: Option.Option<FileMetadata> = await platform.rootFile(
      LogicalEntityPaths.settingsRelativePath,
    )
    if (Option.isNone(metadata)) return Option.none()
    const bytes: Uint8Array = await platform.read(metadata.value.relativePath)
    const tree: ProjectFileTree = ProjectFileTree.seed(metadata.value, bytes)
    ProjectSettingsParser.parse(tree.text(metadata.value.relativePath))
    return Option.some(tree)
  }
}
