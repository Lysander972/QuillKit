import { Failure } from '@quillkit/host/failures'
import { join, sep } from 'node:path'
import { Option } from 'effect'
import { WorkspacePaths } from '@quillkit/host/project-model/paths'

/**
 * 工程根相对路径。拒绝绝对路径、反斜杠、空段和点段。
 * @anchor frontend-workspace-path
 */
export class WorkspacePathBoundary {
  private readonly workspaceFullPath: string

  public constructor(workspaceFullPath: string) {
    this.workspaceFullPath = workspaceFullPath
  }

  /**
   * 把工程内绝对路径收成 `/` 分隔的相对路径。
   * @anchor frontend-workspace-path
   * @throws {Failure<string, object>} 路径不在工作区内或不符合路径规范。
   */
  public toRelative(absoluteFullPath: string): string {
    return WorkspacePaths.require(
      Option.getOrThrowWith(
        WorkspacePaths.fromFullPath(this.workspaceFullPath, absoluteFullPath),
        (): Error => new Failure('workspace-path', '路径不在工作区内', {}),
      ),
    )
  }

  /**
   * 把已校验的相对路径拼成文件系统绝对路径，不再判断是否合法。
   * @anchor frontend-workspace-path
   */
  public resolveFull(relativePath: string): string {
    return join(this.workspaceFullPath, relativePath.replaceAll('/', sep))
  }
}
