import { posix } from 'node:path'
import { Option } from 'effect'
import { WorkspacePaths } from './WorkspacePaths.ts'
import { Failure } from '../foundation/failures/Failure.ts'

interface LogicalFileSuffixes {
  readonly guid: string
  readonly code: string
}

/** @anchor logical-entity-shape */
export class LogicalEntityPaths {
  private static readonly fileSuffixes: LogicalFileSuffixes = { guid: '.guid', code: '.code' }
  private static readonly customGroupName: string = 'scripts'
  private static readonly eventGroupPrefix: string = 'event_'
  private static readonly scriptListName: string = 'list.json'
  public static readonly settingsRelativePath: string = 'setting.json'

  private constructor() {}

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static guid(primaryRelativePath: string): string {
    return WorkspacePaths.require(primaryRelativePath) + LogicalEntityPaths.fileSuffixes.guid
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static isGuid(relativePath: string): boolean {
    return WorkspacePaths.require(relativePath).endsWith(LogicalEntityPaths.fileSuffixes.guid)
  }

  public static needsGuid(relativePath: string): boolean {
    const name: string = posix.basename(relativePath)
    const directory: string = posix.dirname(relativePath)
    const extension: string = LogicalEntityPaths.assetExtension(name)
    return (
      extension !== '' &&
      extension !== LogicalEntityPaths.fileSuffixes.guid &&
      !name.startsWith('~$') &&
      LogicalEntityPaths.isAssetDirectory(directory) &&
      !directory.split('/').includes('temp')
    )
  }

  public static assetExtension(relativePath: string): string {
    // eslint-disable-next-line no-restricted-properties -- Registry 以不区分大小写的扩展名判定 GUID 来源。
    return posix.extname(relativePath).toLowerCase()
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static guidPrimary(guidRelativePath: string): string {
    WorkspacePaths.require(guidRelativePath)
    return WorkspacePaths.require(
      guidRelativePath.slice(0, -LogicalEntityPaths.fileSuffixes.guid.length),
    )
  }

  public static codeFileName(name: string): string {
    return name + LogicalEntityPaths.fileSuffixes.code
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static isCode(relativePath: string): boolean {
    return WorkspacePaths.require(relativePath).endsWith(LogicalEntityPaths.fileSuffixes.code)
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static carrierDirectory(primaryRelativePath: string): string {
    return WorkspacePaths.require(primaryRelativePath) + '_'
  }

  public static isCarrierDirectory(this: void, name: string): boolean {
    return ['.map_', '.mech_'].includes(posix.extname(name))
  }

  public static isAssetDirectory(relativePath: string): boolean {
    return !relativePath.split('/').some(LogicalEntityPaths.isCarrierDirectory)
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static carrierIndex(primaryRelativePath: string): string {
    return LogicalEntityPaths.carrierMetadata(primaryRelativePath, 'mech.json')
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static carrierMap(primaryRelativePath: string): string {
    return LogicalEntityPaths.carrierMetadata(primaryRelativePath, 'map.json')
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  private static carrierMetadata(primaryRelativePath: string, fileName: string): string {
    return LogicalEntityPaths.inDirectory(
      LogicalEntityPaths.carrierDirectory(primaryRelativePath),
      fileName,
    )
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static deviceMetadata(deviceRelativePath: string): string {
    return LogicalEntityPaths.inDirectory(deviceRelativePath, 'device.json')
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static deviceVariables(deviceRelativePath: string): string {
    return LogicalEntityPaths.inDirectory(deviceRelativePath, 'vars.json')
  }

  public static scriptGroupName(eventName: Option.Option<string>): string {
    return Option.match(eventName, {
      onNone: (): string => LogicalEntityPaths.customGroupName,
      onSome: (name: string): string => LogicalEntityPaths.eventGroupPrefix + name,
    })
  }

  public static isScriptGroupName(name: string): boolean {
    return (
      name === LogicalEntityPaths.customGroupName ||
      (name.startsWith(LogicalEntityPaths.eventGroupPrefix) &&
        name.length > LogicalEntityPaths.eventGroupPrefix.length)
    )
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 脚本组目录必须是 scripts 或 event_ 加事件名。
   */
  public static scriptEventName(name: string): Option.Option<string> {
    if (!LogicalEntityPaths.isScriptGroupName(name))
      throw new Failure('script-list', '脚本组目录必须是 scripts 或 event_ 加事件名', { name })
    return name === LogicalEntityPaths.customGroupName
      ? Option.none()
      : Option.some(name.slice(LogicalEntityPaths.eventGroupPrefix.length))
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static scriptGroup(deviceRelativePath: string, eventName: Option.Option<string>): string {
    return LogicalEntityPaths.inDirectory(
      deviceRelativePath,
      LogicalEntityPaths.scriptGroupName(eventName),
    )
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static scriptList(groupRelativePath: string): string {
    return LogicalEntityPaths.inDirectory(groupRelativePath, LogicalEntityPaths.scriptListName)
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static isScriptList(relativePath: string): boolean {
    return (
      posix.basename(WorkspacePaths.require(relativePath)) === LogicalEntityPaths.scriptListName
    )
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  public static inlineScript(groupRelativePath: string, name: string): string {
    WorkspacePaths.require(name)
    return LogicalEntityPaths.inDirectory(groupRelativePath, LogicalEntityPaths.codeFileName(name))
  }

  /**
   * @anchor logical-entity-shape
   * @throws {Failure<string, object>} 工程相对路径不符合路径规范。
   */
  private static inDirectory(directoryRelativePath: string, name: string): string {
    return posix.join(WorkspacePaths.require(directoryRelativePath), name)
  }
}
