import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import { CommandDiagnosticsFailure } from '../CommandDiagnosticsFailure.ts'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Git } from '@lilysandros/requirements-trace/Git'
import { WorkspaceTree } from '@lilysandros/requirements-trace/WorkspaceTree'
import type { WorkspaceTreeEntry } from '@lilysandros/requirements-trace/WorkspaceTree'
import { z } from 'zod'

/** @anchor submodule-gate */
interface Gitlink {
  readonly relativePath: string
  readonly revision: string
}

/** @anchor submodule-gate */
export class CheckGitlink {
  private constructor() {}

  /**
   * @anchor submodule-gate
   * @throws {CommandDiagnosticsFailure} gitlink 登记错误或子仓库存在未提交修改。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   */
  public static synchronize(repositoryFullPath: string): number {
    return CheckGitlink.update(repositoryFullPath, true)
  }

  /**
   * @anchor submodule-gate
   * @throws {CommandDiagnosticsFailure} gitlink 登记错误或子仓库存在未提交修改。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   */
  public static maintain(repositoryFullPath: string): number {
    return CheckGitlink.update(repositoryFullPath, false)
  }

  /**
   * @anchor submodule-gate
   * @throws {CommandDiagnosticsFailure} gitlink 登记错误或子仓库存在未提交修改。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   */
  private static update(repositoryFullPath: string, materialize: boolean): number {
    const revision: string = Git.indexTree(repositoryFullPath)
    const entries: readonly WorkspaceTreeEntry[] = WorkspaceTree.list(
      repositoryFullPath,
      revision,
      [],
    )
    const gitlinks: readonly Gitlink[] = CheckGitlink.gitlinks(entries)
    const registrationErrors: readonly string[] = CheckGitlink.registrations(
      repositoryFullPath,
      revision,
      entries,
      gitlinks,
    )
    if (registrationErrors.length > 0)
      throw new CommandDiagnosticsFailure('check-gitlink-diagnostics', registrationErrors)
    const needed: string[] = []
    const dirty: string[] = []
    for (const gitlink of gitlinks) {
      const childFullPath: string = join(repositoryFullPath, gitlink.relativePath)
      if (!existsSync(join(childFullPath, '.git'))) {
        if (materialize) needed.push(gitlink.relativePath)
        continue
      }
      const status: string = Git.run(
        childFullPath,
        ['status', '--porcelain', '--ignore-submodules=none'],
        false,
      )
      if (status.length > 0) dirty.push(gitlink.relativePath + ': 子仓库存在未提交修改\n' + status)
      else if (Git.run(childFullPath, ['rev-parse', 'HEAD'], false) !== gitlink.revision)
        needed.push(gitlink.relativePath)
    }
    if (dirty.length > 0) throw new CommandDiagnosticsFailure('check-gitlink-diagnostics', dirty)
    if (needed.length === 0) return 0
    Git.run(repositoryFullPath, [
      'submodule',
      'update',
      '--init',
      '--recursive',
      '--checkout',
      '--',
      ...needed,
    ])
    return CheckGitlink.checkChildren(repositoryFullPath, gitlinks, [])
  }

  /**
   * @anchor submodule-gate
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   */
  public static run(repositoryFullPath: string, revision: string): number {
    const entries: readonly WorkspaceTreeEntry[] = WorkspaceTree.list(
      repositoryFullPath,
      revision,
      [],
    )
    const gitlinks: readonly Gitlink[] = CheckGitlink.gitlinks(entries)
    return CheckGitlink.checkChildren(
      repositoryFullPath,
      gitlinks,
      CheckGitlink.registrations(repositoryFullPath, revision, entries, gitlinks),
    )
  }

  private static checkChildren(
    repositoryFullPath: string,
    gitlinks: readonly Gitlink[],
    registrations: readonly string[],
  ): number {
    const violations: string[] = [...registrations]
    for (const gitlink of gitlinks) {
      const childFullPath: string = join(repositoryFullPath, gitlink.relativePath)
      if (!existsSync(join(childFullPath, '.git'))) continue
      const head: string = Git.run(childFullPath, ['rev-parse', 'HEAD'], false)
      if (head !== gitlink.revision)
        violations.push(
          gitlink.relativePath +
            ': 子仓库 HEAD ' +
            head +
            ' 与 gitlink ' +
            gitlink.revision +
            ' 不一致',
        )
      const dirty: string = Git.run(
        childFullPath,
        ['status', '--porcelain', '--ignore-submodules=none'],
        false,
      )
      if (dirty.length > 0) violations.push(gitlink.relativePath + ': 子仓库不干净\n' + dirty)
    }
    for (const violation of violations) process.stderr.write(violation + '\n')
    return violations.length === 0 ? 0 : 1
  }

  /** @anchor submodule-gate */
  private static registrations(
    repositoryFullPath: string,
    revision: string,
    entries: readonly WorkspaceTreeEntry[],
    gitlinks: readonly Gitlink[],
  ): string[] {
    const exists: boolean = entries.some(
      (entry: WorkspaceTreeEntry): boolean => entry.relativePath === '.gitmodules',
    )
    if (!exists)
      return gitlinks.map(
        (gitlink: Gitlink): string => gitlink.relativePath + ': gitlink 缺少 .gitmodules 登记',
      )
    const values: readonly string[] = Git.run(repositoryFullPath, [
      'config',
      '--blob',
      revision + ':.gitmodules',
      '--null',
      '--list',
    ])
      .split('\0')
      .filter(Boolean)
    const paths: string[] = []
    for (const value of values) {
      const [key, content]: [string, string] = z
        .tuple([z.string(), z.string()])
        .parse(value.split('\n'))
      if (key.startsWith('submodule.') && key.endsWith('.path')) paths.push(content)
    }
    const expected: ReadonlySet<string> = new Set(
      gitlinks.map((gitlink: Gitlink): string => gitlink.relativePath),
    )
    return [
      ...paths
        .filter((relativePath: string): boolean => !expected.has(relativePath))
        .map(
          (relativePath: string): string => relativePath + ': .gitmodules 保留了已移除的 gitlink',
        ),
      ...gitlinks
        .filter((gitlink: Gitlink): boolean => !paths.includes(gitlink.relativePath))
        .map(
          (gitlink: Gitlink): string => gitlink.relativePath + ': gitlink 缺少 .gitmodules 登记',
        ),
    ]
  }

  /** @anchor submodule-gate */
  private static gitlinks(entries: readonly WorkspaceTreeEntry[]): readonly Gitlink[] {
    return entries
      .filter((entry: WorkspaceTreeEntry): boolean => entry.mode === '160000')
      .map((entry: WorkspaceTreeEntry): Gitlink => ({
        relativePath: entry.relativePath,
        revision: entry.object,
      }))
  }
}
