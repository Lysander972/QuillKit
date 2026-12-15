import { Failure } from '../foundation/failures/Failure.ts'
import { isAbsolute, posix, relative, sep, win32 } from 'node:path'
import { Option } from 'effect'

/** @anchor workspace-file-paths */
export class WorkspacePaths {
  private static readonly separator: string = '/'

  private constructor() {}

  public static isIgnored(relativePath: string): boolean {
    return (
      relativePath !== '.' &&
      relativePath
        .split(WorkspacePaths.separator)
        .some((segment: string): boolean => segment.startsWith('.') || segment === 'node_modules')
    )
  }

  /** @anchor workspace-file-paths */
  public static compareDepth(
    this: void,
    leftRelativePath: string,
    rightRelativePath: string,
  ): number {
    return (
      leftRelativePath.split(WorkspacePaths.separator).length -
      rightRelativePath.split(WorkspacePaths.separator).length
    )
  }

  /** @throws {Failure<string, object>} 文件路径不是绝对路径。 */
  public static fromFullPath(
    workspaceFullPath: string,
    fileFullPath: string,
  ): Option.Option<string> {
    if (!isAbsolute(fileFullPath)) throw new Failure('workspace-path', '仅接受绝对路径', {})
    const relativePath: string = relative(workspaceFullPath, fileFullPath)
    if (relativePath === '..' || relativePath.startsWith('..' + sep) || isAbsolute(relativePath))
      return Option.none()
    return Option.some(relativePath === '' ? '.' : relativePath.split(sep).join('/'))
  }

  /**
   * @anchor workspace-file-paths
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static require(relativePath: string): string {
    if (relativePath === '.') return relativePath
    if (
      relativePath.length === 0 ||
      posix.isAbsolute(relativePath) ||
      win32.isAbsolute(relativePath) ||
      relativePath.includes('\\') ||
      relativePath.includes(':') ||
      relativePath.includes('\0') ||
      relativePath
        .split(WorkspacePaths.separator)
        .some((segment: string): boolean => segment === '' || segment === '.' || segment === '..')
    ) {
      throw new Failure('workspace-paths', `非法工程相对路径: ${relativePath}`, { relativePath })
    }
    return relativePath
  }
}
