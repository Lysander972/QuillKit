import { CommandDiagnosticsFailure } from '../CommandDiagnosticsFailure.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { Option } from 'effect'
import { z } from 'zod'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '@lilysandros/requirements-trace/ArchitectureProject'
import { HostProcessRunner, PnpmLaunch, type HostLaunch } from '../runtime/HostProcess.ts'
import { CheckArchitecture } from '@lilysandros/requirements-trace/CheckArchitecture'
import { CheckArchitectureFiles } from '../architecture/CheckArchitecture.ts'
import { CheckConfiguration } from './CheckConfiguration.ts'
import { CheckGitlink } from './CheckGitlink.ts'
import { CheckLegacyFreeze } from './CheckLegacyFreeze.ts'
import { CheckTask } from './CheckTask.ts'
import { CheckSdkMocks } from './CheckSdkMocks.ts'
import { CheckWorkspaceHygiene } from './CheckWorkspaceHygiene.ts'
import { FormatCommand } from '../format/FormatCommand.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { WorkspaceFiles } from '@lilysandros/requirements-trace/WorkspaceFiles'
import { WorkspaceTree } from '@lilysandros/requirements-trace/WorkspaceTree'
import { ArchitectureFiles } from '@lilysandros/requirements-trace/ArchitectureFiles'
import type { ArchitectureDeclarations } from '@lilysandros/requirements-trace/ArchitectureRules'
import type { WorkspaceTreeEntry } from '@lilysandros/requirements-trace/WorkspaceTree'
import type { ReadonlyDeep } from 'type-fest'

/** @anchor selfcheck-gate */
export interface CommitGateWork {
  /** @anchor selfcheck-gate */
  run(model: ReadonlyDeep<ArchitectureDeclarations>): Promise<number>
}

/** @anchor selfcheck-gate */
export class CommitCheck {
  private static readonly lintPeakRssKiB: number = 3584 * 1024
  private static readonly resourceSample: z.ZodType<readonly [number, number]> = z.tuple([
    z.number().nonnegative(),
    z.number().int().nonnegative(),
  ])

  private constructor() {}

  /**
   * @anchor selfcheck-gate
   * @throws {Failure<string, object>} 工作树检查失败。
   * @throws {CommandDiagnosticsFailure} 工作树诊断失败。
   */
  public static async check(
    repositoryFullPath: string,
    strictStyle: boolean = false,
  ): Promise<number> {
    const worktree: number = await CommitCheck.worktree(repositoryFullPath, strictStyle)
    if (worktree !== 0) return worktree
    const requirements: number = await CommitCheck.script(repositoryFullPath, 'requirements:verify')
    return requirements
  }

  /**
   * @throws {Failure<string, object>} 工作树检查失败。
   * @throws {CommandDiagnosticsFailure} 工作树诊断失败。
   */
  private static async worktree(
    repositoryFullPath: string,
    strictStyle: boolean = false,
  ): Promise<number> {
    const governance: number = await CommitCheck.worktreeGovernance(repositoryFullPath)
    if (governance !== 0) return governance
    return await CommitCheck.tools(repositoryFullPath, strictStyle)
  }

  /**
   * @throws {Failure<string, object>} 治理检查失败。
   * @throws {CommandDiagnosticsFailure} 治理诊断失败。
   */
  public static async worktreeGovernance(repositoryFullPath: string): Promise<number> {
    const revision: string = Git.indexTree(repositoryFullPath)
    const [workspace, staged]: readonly [ArchitectureSnapshot, ArchitectureSnapshot] =
      await ArchitectureProject.compare(repositoryFullPath, revision)
    const frozen: number = CheckLegacyFreeze.check(staged.model, repositoryFullPath, revision)
    if (frozen !== 0) return frozen
    return CommitCheck.formatAndGovernance(workspace, repositoryFullPath)
  }

  /**
   * 工作树检查通过后，对同一受检 index 执行需求图检视。
   * @anchor selfcheck-gate
   * @fallback 正式门禁未注入替代工作时执行已声明检查；测试注入工作以覆盖失败与指纹变化。
   * @throws {Failure<"commit-check", {}>} 检查期间受检 index 已变化。
   * @throws {Failure<string, object>} 门禁检查失败。
   * @throws {CommandDiagnosticsFailure} 门禁诊断失败。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} 门禁检查失败。
   */
  public static async gate(
    repositoryFullPath: string,
    work: Option.Option<CommitGateWork> = Option.none(),
  ): Promise<number> {
    const workspace: ArchitectureSnapshot = await ArchitectureProject.load(
      repositoryFullPath,
      Option.none(),
    )
    WorkspaceFiles.requireStaged(workspace.model, repositoryFullPath)
    const fingerprint: string = Git.indexTree(repositoryFullPath)
    const outcome: number = Option.isSome(work)
      ? await work.value.run(workspace.model)
      : await CommitCheck.checks(workspace, repositoryFullPath)
    if (outcome !== 0) return outcome
    WorkspaceFiles.requireStaged(workspace.model, repositoryFullPath)
    if (Git.indexTree(repositoryFullPath) !== fingerprint) {
      throw new Failure('commit-check', '检查期间受检 index 已变化', {})
    }
    return CommitCheck.index(repositoryFullPath, Option.some(workspace.model))
  }

  /**
   * @anchor selfcheck-gate
   * @throws {Failure<string, object>} 检查失败。
   * @throws {CommandDiagnosticsFailure} 诊断失败。
   */
  public static async checks(
    workspace: ArchitectureSnapshot,
    repositoryFullPath: string,
  ): Promise<number> {
    const governance: number = await CommitCheck.formatAndGovernance(workspace, repositoryFullPath)
    if (governance !== 0) return governance
    return await CommitCheck.tools(repositoryFullPath)
  }

  /**
   * @throws {Failure<string, object>} 格式或治理检查失败。
   * @throws {CommandDiagnosticsFailure} 格式或治理诊断失败。
   */
  private static async formatAndGovernance(
    workspace: ArchitectureSnapshot,
    repositoryFullPath: string,
  ): Promise<number> {
    const [format, governance]: readonly [number, number] = await Promise.all([
      FormatCommand.run(workspace.model, repositoryFullPath, workspace.files, false),
      CommitCheck.governance(workspace, repositoryFullPath),
    ])
    return format === 0 && governance === 0 ? 0 : 1
  }

  /** @anchor selfcheck-gate */
  public static async tools(
    repositoryFullPath: string,
    strictStyle: boolean = false,
  ): Promise<number> {
    const deadCode: number = await CommitCheck.script(repositoryFullPath, 'check:dead-code')
    if (deadCode !== 0) return 1
    const lint: number = await CommitCheck.script(
      repositoryFullPath,
      'check:typed',
      strictStyle ? ['--strict-style'] : [],
      Option.some(CommitCheck.lintPeakRssKiB),
    )
    return lint === 0 ? 0 : 1
  }

  /**
   * @throws {Failure<string, object>} 本地 CI 检查失败。
   * @throws {CommandDiagnosticsFailure} 本地 CI 诊断失败。
   */
  public static async ci(repositoryFullPath: string): Promise<number> {
    const base: Option.Option<string> = Option.filter(
      Option.fromUndefinedOr(process.env.TOOLKIT_REQUIREMENTS_BASE),
      (value: string): boolean => value.length > 0,
    )
    const worktree: number = await CommitCheck.worktree(repositoryFullPath)
    if (worktree !== 0) return worktree
    const submodules: number = await CommitCheck.script(repositoryFullPath, 'check:submodules')
    if (submodules !== 0) return submodules
    if (Option.isSome(base)) {
      const requirements: number = await CommitCheck.script(repositoryFullPath, 'requirements', [
        'verify',
        'HEAD',
        '--base',
        base.value,
      ])
      if (requirements !== 0) return requirements
    }
    return 0
  }

  /**
   * @anchor selfcheck-gate
   * @throws {Failure<string, object>} 治理检查失败。
   * @throws {CommandDiagnosticsFailure} 治理诊断失败。
   */
  private static async governance(
    { model, files }: ArchitectureSnapshot,
    repositoryFullPath: string,
  ): Promise<number> {
    const results: readonly number[] = [
      CheckArchitectureFiles.run(model, repositoryFullPath, files),
      CheckWorkspaceHygiene.check(model, repositoryFullPath, files),
      CheckTask.run(model, repositoryFullPath, files),
      CheckSdkMocks.run(repositoryFullPath),
      ...(await Promise.all([
        CheckConfiguration.run(model, repositoryFullPath, files),
        CheckArchitecture.run(
          model,
          repositoryFullPath,
          files,
          false,
          false,
          Option.some(CheckArchitectureFiles.solverRoot),
        ),
      ])),
    ]
    return results.some((code: number): boolean => code !== 0) ? 1 : 0
  }

  /**
   * @anchor selfcheck-gate
   * @fallback 单独的 index 入口没有前置模型时再加载工作树模型；门禁已加载时复用。
   * @throws {CommandDiagnosticsFailure} index 文件归属检查失败。
   * @throws {Failure<string, object>} index 检查失败。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} index 检查失败。
   */
  public static async index(
    repositoryFullPath: string,
    supplied: Option.Option<ReadonlyDeep<ArchitectureDeclarations>> = Option.none(),
  ): Promise<number> {
    const alternate: boolean = Git.alternateIndex(repositoryFullPath)
    const worktree: ReadonlyDeep<ArchitectureDeclarations> = Option.isSome(supplied)
      ? supplied.value
      : (await ArchitectureProject.load(repositoryFullPath, Option.none())).model
    WorkspaceFiles.requireStaged(worktree, repositoryFullPath)
    const gitlink: number = CheckGitlink.maintain(repositoryFullPath)
    if (gitlink !== 0) return gitlink
    const revision: string = Git.indexTree(repositoryFullPath)
    const staged: ReadonlyDeep<ArchitectureSnapshot> = alternate
      ? await ArchitectureProject.load(repositoryFullPath, Option.some(revision))
      : {
          model: worktree,
          files: WorkspaceTree.list(repositoryFullPath, revision, []).map(
            (entry: WorkspaceTreeEntry): string => entry.relativePath,
          ),
        }
    const violations: readonly string[] = ArchitectureFiles.check(
      staged.model,
      staged.files,
    ).violations
    if (violations.length > 0)
      throw new CommandDiagnosticsFailure('commit-check-diagnostics', violations)
    const frozen: number = CheckLegacyFreeze.check(staged.model, repositoryFullPath, revision)
    if (frozen !== 0) return frozen
    const { RequirementsCli }: typeof import('../requirements/RequirementsCli.ts') =
      await import('../requirements/RequirementsCli.ts')
    return RequirementsCli.run(repositoryFullPath, ['verify', 'index'])
  }

  /** @anchor selfcheck-gate */
  private static async script(
    repositoryFullPath: string,
    script: string,
    args: readonly string[] = [],
    peakRssLimitKiB: Option.Option<number> = Option.none(),
  ): Promise<number> {
    const launch: HostLaunch = PnpmLaunch.forPlatform(process.platform, [
      '--dir',
      repositoryFullPath,
      'run',
      script,
      ...args,
    ])
    if (process.platform === 'linux' && process.report.reportOnFatalError) {
      const command: readonly string[] = ['--', launch.file, ...launch.args]
      if (Option.isSome(peakRssLimitKiB)) {
        const buildFullPath: string = join(repositoryFullPath, '_build')
        mkdirSync(buildFullPath, { recursive: true })
        const metricsFullPath: string = mkdtempSync(join(buildFullPath, 'resource-'))
        const reportFullPath: string = join(metricsFullPath, 'time')
        try {
          const code: number = await HostProcessRunner.run(
            {
              file: '/usr/bin/time',
              args: ['--quiet', '--format=[%e,%M]', '--output', reportFullPath, ...command],
              windowsHide: true,
            },
            repositoryFullPath,
          )
          const [seconds, peakRssKiB]: readonly [number, number] = CommitCheck.resourceSample.parse(
            JSON.parse(readFileSync(reportFullPath, 'utf8')),
          )
          process.stderr.write(
            `[resource] ${script} elapsedSeconds=${String(seconds)} peakRssKiB=${String(peakRssKiB)} exit=${String(code)}\n`,
          )
          if (peakRssKiB > peakRssLimitKiB.value) {
            process.stderr.write(
              `[resource] ${script} peakRssKiB=${String(peakRssKiB)} limitKiB=${String(peakRssLimitKiB.value)}\n`,
            )
            return 1
          }
          return code
        } finally {
          rmSync(metricsFullPath, { recursive: true })
        }
      }
      return HostProcessRunner.run(
        {
          file: '/usr/bin/time',
          args: [
            '--format=[resource] ' + script + ' elapsedSeconds=%e peakRssKiB=%M exit=%x',
            ...command,
          ],
          windowsHide: true,
        },
        repositoryFullPath,
      )
    }
    return HostProcessRunner.run(launch, repositoryFullPath)
  }
}
