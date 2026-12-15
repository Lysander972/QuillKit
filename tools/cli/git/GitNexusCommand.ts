import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { readFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { z } from 'zod'
import { HostProcessRunner } from '../runtime/HostProcess.ts'

enum GitNexusOperation {
  Analyze = 'analyze',
  Status = 'status',
  Doctor = 'doctor',
  Query = 'query',
  Context = 'context',
  Impact = 'impact',
  Changes = 'changes',
  Cycles = 'cycles',
}

interface RootManifest {
  readonly name: string
}

interface GitNexusBin {
  readonly gitnexus: string
}

interface GitNexusManifest {
  readonly bin: GitNexusBin
}

/** @anchor gitnexus-boundary */
export class GitNexusCommand {
  private constructor() {}

  /**
   * @anchor gitnexus-boundary
   * @throws {Failure<"gitnexus", { entryRelativePath: string; }>} GitNexus bin 必须位于本地依赖目录。
   * @throws {Failure<string, object>} GitNexus 命令失败。
   */
  public static run(repositoryFullPath: string, args: readonly string[]): Promise<number> {
    const operation: GitNexusOperation = z.enum(GitNexusOperation).parse(args[0])
    const forwarded: readonly string[] = GitNexusCommand.arguments(
      operation,
      args.slice(1),
      repositoryFullPath,
    )
    const packageFullPath: string = join(repositoryFullPath, 'node_modules/gitnexus')
    const manifest: GitNexusManifest = z
      .object({ bin: z.object({ gitnexus: z.string().min(1) }) })
      .parse(JSON.parse(readFileSync(join(packageFullPath, 'package.json'), 'utf8')))
    const entryFullPath: string = resolve(packageFullPath, manifest.bin.gitnexus)
    const entryRelativePath: string = relative(packageFullPath, entryFullPath)
    if (
      isAbsolute(entryRelativePath) ||
      entryRelativePath === '..' ||
      entryRelativePath.startsWith('../')
    )
      throw new Failure('gitnexus', 'GitNexus bin 必须位于本地依赖目录', {
        entryRelativePath,
      })
    return HostProcessRunner.run(
      {
        file: process.execPath,
        args: [entryFullPath, ...forwarded],
        windowsHide: true,
      },
      repositoryFullPath,
    )
  }

  /**
   * @anchor gitnexus-boundary
   * @throws {Failure<"gitnexus", {}>} analyze 不接受额外参数。
   * @throws {Failure<"gitnexus", { operation: GitNexusOperation; }>} 操作参数不符合合同。
   */
  private static arguments(
    operation: GitNexusOperation,
    args: readonly string[],
    repositoryFullPath: string,
  ): readonly string[] {
    if (operation === GitNexusOperation.Analyze) {
      if (args.length !== 0) throw new Failure('gitnexus', 'analyze 不接受额外参数', {})
      const manifest: RootManifest = z
        .object({ name: z.string().min(1) })
        .parse(JSON.parse(readFileSync(join(repositoryFullPath, 'package.json'), 'utf8')))
      return ['analyze', repositoryFullPath, '--index-only', '--name', manifest.name]
    }
    if (operation === GitNexusOperation.Status || operation === GitNexusOperation.Doctor) {
      if (args.length !== 0)
        throw new Failure('gitnexus', operation + ' 不接受额外参数', { operation })
      return [operation]
    }
    if (operation === GitNexusOperation.Changes || operation === GitNexusOperation.Cycles) {
      if (args.length !== 0)
        throw new Failure('gitnexus', operation + ' 不接受额外参数', { operation })
      return operation === GitNexusOperation.Changes
        ? ['detect-changes', '--repo', repositoryFullPath, '--scope', 'all']
        : ['check', '--cycles']
    }
    if (args.length !== 1)
      throw new Failure('gitnexus', operation + ' 需要一个查询目标', { operation })
    return [operation, z.string().min(1).parse(args[0]), '--repo', repositoryFullPath]
  }
}
