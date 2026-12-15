import { posix, sep } from 'node:path'
import { Option } from 'effect'
import { WorkspacePaths } from './WorkspacePaths.ts'
import { Failure } from '../foundation/failures/Failure.ts'

/** @anchor derived-view-entity-reconciliation */
export class DerivedViewPaths {
  private constructor() {}

  public static carrierSource(viewRelativePath: string): Option.Option<string> {
    const prefix: string = DerivedViewPaths.viewsRelativePath + '/'
    if (!viewRelativePath.startsWith(prefix) || posix.extname(viewRelativePath) !== '.ts')
      return Option.none()
    const relativePath: string = viewRelativePath.slice(prefix.length, -'.ts'.length)
    const extension: string = posix.extname(relativePath)
    return extension === '.map' || extension === '.mech' ? Option.some(relativePath) : Option.none()
  }
  private static readonly canvasExtension: string = '.canvas'
  private static readonly viewExtension: string = '.tsx'
  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {Failure<string, object>} TSX 视图来源不是独立 Canvas 或路径非法。
   */
  public static forCanvas(canvasRelativePath: string): string {
    const sourceRelativePath: string = WorkspacePaths.require(canvasRelativePath)
    if (posix.extname(sourceRelativePath) !== DerivedViewPaths.canvasExtension)
      throw new Failure('toolkit-entity', 'TSX 视图来源必须是独立 Canvas: ' + sourceRelativePath, {
        sourceRelativePath,
      })
    return posix.join(
      DerivedViewPaths.viewsRelativePath,
      sourceRelativePath.slice(0, -DerivedViewPaths.canvasExtension.length) +
        DerivedViewPaths.viewExtension,
    )
  }

  public static canvasSource(viewRelativePath: string): Option.Option<string> {
    const prefix: string = DerivedViewPaths.viewsRelativePath + '/'
    if (
      !viewRelativePath.startsWith(prefix) ||
      posix.extname(viewRelativePath) !== DerivedViewPaths.viewExtension
    )
      return Option.none()
    return Option.some(
      viewRelativePath.slice(prefix.length, -DerivedViewPaths.viewExtension.length) +
        DerivedViewPaths.canvasExtension,
    )
  }

  public static readonly rootRelativePath: string = 'temp/quillkit'
  public static readonly testSourcesRelativePath: string = DerivedViewPaths.fromView('tests')
  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static get viewsRelativePath(): string {
    return DerivedViewPaths.fromView('views')
  }

  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static get canvasTypesRelativePath(): string {
    return DerivedViewPaths.fromView('bescript_reference/canvas.ts')
  }

  public static canvasModule(viewRelativePath: string): string {
    const relativePath: string = posix.relative(
      posix.dirname(viewRelativePath),
      DerivedViewPaths.canvasTypesRelativePath,
    )
    return relativePath.startsWith('.') ? relativePath : './' + relativePath
  }

  public static contains(relativePath: string): boolean {
    const lookupRelativePath: string = DerivedViewPaths.lookup(relativePath)
    return (
      (lookupRelativePath === DerivedViewPaths.rootRelativePath ||
        lookupRelativePath.startsWith(DerivedViewPaths.rootRelativePath + '/')) &&
      !DerivedViewPaths.isTestSource(relativePath)
    )
  }

  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static file(relativePath: string): Option.Option<string> {
    if (
      !DerivedViewPaths.contains(relativePath) ||
      relativePath.length === DerivedViewPaths.rootRelativePath.length
    )
      return Option.none()
    const validRelativePath: string = WorkspacePaths.require(relativePath)
    return Option.some(
      DerivedViewPaths.rootRelativePath +
        validRelativePath.slice(DerivedViewPaths.rootRelativePath.length),
    )
  }

  public static isTestSource(relativePath: string): boolean {
    const lookupRelativePath: string = DerivedViewPaths.lookup(relativePath)
    return (
      lookupRelativePath === DerivedViewPaths.testSourcesRelativePath ||
      lookupRelativePath.startsWith(DerivedViewPaths.testSourcesRelativePath + '/')
    )
  }

  public static isTestFile(relativePath: string): boolean {
    return DerivedViewPaths.isTestSource(relativePath) && posix.extname(relativePath) === '.ts'
  }

  private static lookup(relativePath: string): string {
    // eslint-disable-next-line no-restricted-properties -- Windows 的区域归属按系统路径大小写查找。
    return sep === '\\' ? relativePath.toLowerCase() : relativePath
  }

  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static ts(deviceRelativePath: string): string {
    return (
      DerivedViewPaths.viewsRelativePath + '/' + WorkspacePaths.require(deviceRelativePath) + '.ts'
    )
  }

  /**
   * @anchor derived-view-entity-reconciliation
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static fromView(viewRelativePath: string): string {
    return WorkspacePaths.require(
      DerivedViewPaths.rootRelativePath + '/' + WorkspacePaths.require(viewRelativePath),
    )
  }
}
