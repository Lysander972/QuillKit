import { Failure } from '../../src/toolkit/foundation/failures/Failure.ts'
import { Option } from 'effect'
import { realpathSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { CommitMessageGuard } from './git/HookGuards.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { HostProcessRunner } from './runtime/HostProcess.ts'
import { WorkspaceInstall } from './workspace/WorkspaceInstall.ts'
import type { ArchitectureSnapshot } from '@lilysandros/requirements-trace/ArchitectureProject'

interface ArgumentCommand {
  run(repositoryFullPath: string, args: readonly string[]): Promise<number>
}

enum ArchitectureReport {
  Metrics = '--metrics',
  Solve = '--solve',
}

// jscpd:ignore-start — 根命令逐项声明独立入口，归一化后的枚举排列与其他领域词表相同。
enum CliCommand {
  Check = 'check',
  CheckCi = 'check:ci',
  CheckLocalCi = 'check:ci:local',
  CheckGovernance = 'check:governance',
  CheckTypes = 'check:types',
  CheckLint = 'check:lint',
  CheckTyped = 'check:typed',
  CheckDeadCode = 'check:dead-code',
  CheckDuplication = 'check:duplication',
  Format = 'format',
  FormatCheck = 'format-check',
  Architecture = 'architecture',
  CommitCheck = 'commit-check',
  Commit = 'commit',
  Submodules = 'submodules',
  Gitlinks = 'gitlinks',
  Workspace = 'workspace',
  Install = 'install',
  Requirements = 'requirements',
  Message = 'message',
  Metrics = 'metrics',
  Maintainability = 'maintainability',
  PullRequestCheck = 'pull-request-check',
  BuildFrontend = 'build:frontend',
  BuildPi = 'build:pi',
  PackageFrontend = 'package:frontend',
  PackageFrontendRelease = 'package:frontend:release',
  CheckSdk = 'sdk:check',
  GitNexus = 'gitnexus',
}
// jscpd:ignore-end

/** @anchor cli-boundary */
export class Cli {
  private constructor() {}

  private static readonly commands: z.ZodEnum<typeof CliCommand> = z.enum(CliCommand)

  // jscpd:ignore-start — 独立命令的惰性装载表共享声明形状，命令实现仍参与重复检查。
  private static readonly argumentCommands: ReadonlyMap<
    CliCommand,
    () => Promise<ArgumentCommand>
  > = new Map<CliCommand, () => Promise<ArgumentCommand>>([
    [
      CliCommand.Requirements,
      async (): Promise<ArgumentCommand> =>
        (await import('./requirements/RequirementsCli.ts')).RequirementsCli,
    ],
    [
      CliCommand.GitNexus,
      async (): Promise<ArgumentCommand> =>
        (await import('./git/GitNexusCommand.ts')).GitNexusCommand,
    ],
    [
      CliCommand.Metrics,
      async (): Promise<ArgumentCommand> => (await import('./reports/TestMetrics.ts')).TestMetrics,
    ],
  ])
  // jscpd:ignore-end

  /**
   * @anchor cli-boundary
   * @throws {Failure<"cli", {}>} 命令参数不符合合同。
   * @throws {Failure<"cli", { command: CliCommand }>} 命令不接受额外参数。
   * @throws {Failure<string, object>} 子命令失败。
   * @throws {import('./CommandDiagnosticsFailure.ts').CommandDiagnosticsFailure} 子命令诊断失败。
   * @throws {import('../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} 子命令失败。
   */
  public static async run(
    args: readonly string[],
    repositoryFullPath: string = Git.repositoryRoot(),
  ): Promise<number> {
    const command: z.output<typeof Cli.commands> = Cli.commands.parse(args[0])
    switch (command) {
      case CliCommand.CheckDeadCode:
        return HostProcessRunner.run(
          {
            file: process.execPath,
            args: [
              fileURLToPath(new URL('../bin/knip.js', import.meta.resolve('knip'))),
              ...args.slice(1),
            ],
            windowsHide: true,
          },
          realpathSync.native(repositoryFullPath),
          Option.none(),
          Option.none(),
          // Oxc raw transfer 请求数 GiB 缓冲区，Windows 会拒绝该分配。
          Option.some('1'),
        )
      case CliCommand.Requirements:
      case CliCommand.GitNexus:
      case CliCommand.Metrics:
        return (
          await Option.getOrThrow(Option.fromUndefinedOr(Cli.argumentCommands.get(command)))()
        ).run(repositoryFullPath, args.slice(1))
      case CliCommand.Install:
        if (args.length !== 1) throw new Failure('cli', 'install 不接受额外参数', {})
        return WorkspaceInstall.run(repositoryFullPath)
      case CliCommand.Message:
      case CliCommand.PullRequestCheck:
      case CliCommand.PackageFrontend:
      case CliCommand.PackageFrontendRelease:
        return Cli.fileCommand(command, args, repositoryFullPath)
      case CliCommand.CheckLocalCi:
      case CliCommand.CheckTypes:
      case CliCommand.CheckLint:
      case CliCommand.CheckTyped:
        return Cli.resourceCheck(command, args.slice(1), repositoryFullPath)
      case CliCommand.Architecture:
        return Cli.architecture(
          command,
          repositoryFullPath,
          Option.fromUndefinedOr(
            z
              .tuple([])
              .or(z.tuple([z.enum(ArchitectureReport)]))
              .parse(args.slice(1))[0],
          ),
        )
      case CliCommand.Check: {
        const strictStyle: boolean =
          z
            .tuple([])
            .or(z.tuple([z.literal('--strict-style')]))
            .parse(args.slice(1)).length === 1
        return Cli.workspace(command, repositoryFullPath, strictStyle)
      }
      // jscpd:ignore-start — 这些命令共用无参数合同，穷尽分支逐项列出受支持的入口。
      case CliCommand.CheckCi:
      case CliCommand.CheckGovernance:
      case CliCommand.CheckDuplication:
      case CliCommand.Format:
      case CliCommand.FormatCheck:
      case CliCommand.CommitCheck:
      case CliCommand.Commit:
      case CliCommand.Submodules:
      case CliCommand.Gitlinks:
      case CliCommand.Workspace:
      case CliCommand.Maintainability:
      case CliCommand.BuildFrontend:
      case CliCommand.BuildPi:
      case CliCommand.CheckSdk:
        // jscpd:ignore-end
        if (args.length !== 1) throw new Failure('cli', command + ' 不接受额外参数', { command })
        return Cli.workspace(command, repositoryFullPath)
    }
  }

  /**
   * @throws {Failure<"cli", { command: CliCommand }>} 命令需要一个文件路径参数。
   * @throws {Failure<string, object>} 子命令失败。
   * @throws {import('./CommandDiagnosticsFailure.ts').CommandDiagnosticsFailure} 子命令诊断失败。
   * @throws {import('../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} 子命令失败。
   */
  private static async fileCommand(
    command: CliCommand,
    args: readonly string[],
    repositoryFullPath: string,
  ): Promise<number> {
    if (args.length !== 2) throw new Failure('cli', command + ' 需要一个文件路径参数', { command })
    const fileArgument: string = z.string().min(1).parse(args[1])
    if (command === CliCommand.Message)
      return CommitMessageGuard.run(repositoryFullPath, fileArgument)
    if (command === CliCommand.PullRequestCheck) {
      const { PullRequestFormat }: typeof import('./format/PullRequestFormat.ts') =
        await import('./format/PullRequestFormat.ts')
      return PullRequestFormat.run(fileArgument)
    }
    const { ExtensionPackage }: typeof import('./packaging/ExtensionPackage.ts') =
      await import('./packaging/ExtensionPackage.ts')
    await ExtensionPackage.build(
      repositoryFullPath,
      fileArgument,
      command === CliCommand.PackageFrontendRelease,
    )
    return 0
  }

  /**
   * @throws {Failure<"cli", { command: CliCommand }>} 命令不接受额外参数。
   * @throws {Failure<string, object>} 子命令失败。
   * @throws {import('./CommandDiagnosticsFailure.ts').CommandDiagnosticsFailure} 子命令诊断失败。
   */
  private static async resourceCheck(
    command: CliCommand,
    args: readonly string[],
    repositoryFullPath: string,
  ): Promise<number> {
    if (command === CliCommand.CheckLocalCi) {
      const actions: boolean = z.array(z.literal('--actions')).max(1).parse(args).length === 1
      const { LocalCi }: typeof import('./runtime/LocalCi.ts') =
        await import('./runtime/LocalCi.ts')
      return LocalCi.run(repositoryFullPath, actions)
    }
    const strict: boolean =
      command === CliCommand.CheckTyped && args.length === 1 && args[0] === '--strict-style'
    if (!strict && args.length !== 0)
      throw new Failure('cli', command + ' 不接受额外参数', { command })
    const { TypedCheck, TypedCheckMode }: typeof import('./checks/TypedCheck.ts') =
      await import('./checks/TypedCheck.ts')
    return TypedCheck.run(repositoryFullPath, z.enum(TypedCheckMode).parse(command), strict)
  }

  /**
   * @throws {Failure<string, object>} 工作区命令失败。
   * @throws {import('./CommandDiagnosticsFailure.ts').CommandDiagnosticsFailure} 工作区诊断失败。
   * @throws {import('../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} 工作区命令失败。
   */
  private static async workspace(
    command: CliCommand,
    repositoryFullPath: string,
    strictStyle: boolean = false,
  ): Promise<number> {
    if (command === CliCommand.Maintainability) {
      const { MaintainabilityReport }: typeof import('./reports/MaintainabilityReport.ts') =
        await import('./reports/MaintainabilityReport.ts')
      return MaintainabilityReport.run(repositoryFullPath)
    }
    if (command === CliCommand.CheckSdk) {
      const {
        SdkMockRegistry,
      }: typeof import('../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts') =
        await import('../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts')
      const { SdkDocument }: typeof import('../../src/toolkit/script/semantic/SdkDocument.ts') =
        await import('../../src/toolkit/script/semantic/SdkDocument.ts')
      SdkDocument.prepare(SdkMockRegistry.support)
      const { CheckSdkMocks }: typeof import('./checks/CheckSdkMocks.ts') =
        await import('./checks/CheckSdkMocks.ts')
      return CheckSdkMocks.run(repositoryFullPath)
    }
    if (command === CliCommand.BuildFrontend || command === CliCommand.BuildPi) {
      const { NodeBundles }: typeof import('./packaging/NodeBundles.ts') =
        await import('./packaging/NodeBundles.ts')
      if (command === CliCommand.BuildFrontend) {
        const developmentFullPath: string = join(repositoryFullPath, '_build/frontend/development')
        // 仅开发构建拥有此目录，每轮替换带内容哈希的分块，避免旧产物进入 mise 归档。
        await rm(developmentFullPath, { recursive: true, force: true })
        await NodeBundles.buildFrontend(repositoryFullPath, developmentFullPath, false)
      } else await NodeBundles.buildPi(repositoryFullPath)
      return 0
    }
    if (
      command === CliCommand.Submodules ||
      command === CliCommand.Gitlinks ||
      command === CliCommand.Workspace
    ) {
      const { CheckGitlink }: typeof import('./checks/CheckGitlink.ts') =
        await import('./checks/CheckGitlink.ts')
      if (command === CliCommand.Submodules) return CheckGitlink.synchronize(repositoryFullPath)
      const result: number = CheckGitlink.maintain(repositoryFullPath)
      return result
    }
    if (
      command !== CliCommand.Check &&
      command !== CliCommand.CheckCi &&
      command !== CliCommand.CheckGovernance &&
      command !== CliCommand.Commit &&
      command !== CliCommand.CommitCheck
    )
      return Cli.architecture(command, repositoryFullPath)
    const { CommitCheck }: typeof import('./checks/CommitCheck.ts') =
      await import('./checks/CommitCheck.ts')
    if (command === CliCommand.Check) return CommitCheck.check(repositoryFullPath, strictStyle)
    if (command === CliCommand.CheckCi) return CommitCheck.ci(repositoryFullPath)
    if (command === CliCommand.CheckGovernance)
      return CommitCheck.worktreeGovernance(repositoryFullPath)
    if (command === CliCommand.Commit) return CommitCheck.index(repositoryFullPath)
    return CommitCheck.gate(repositoryFullPath)
  }

  /**
   * @throws {Failure<"cli", { command: CliCommand }>} 未知架构命令。
   * @throws {Failure<string, object>} 架构检查失败。
   * @throws {import('./CommandDiagnosticsFailure.ts').CommandDiagnosticsFailure} 架构诊断失败。
   */
  private static async architecture(
    command: CliCommand,
    repositoryFullPath: string,
    report: Option.Option<ArchitectureReport> = Option.none(),
  ): Promise<number> {
    const {
      ArchitectureProject,
    }: typeof import('@lilysandros/requirements-trace/ArchitectureProject') =
      await import('@lilysandros/requirements-trace/ArchitectureProject')
    const { model, files }: ArchitectureSnapshot = await ArchitectureProject.load(
      repositoryFullPath,
      Option.none(),
    )
    if (command === CliCommand.CheckDuplication) {
      const { CheckDuplication }: typeof import('./checks/CheckDuplication.ts') =
        await import('./checks/CheckDuplication.ts')
      return CheckDuplication.run(model, repositoryFullPath, files)
    }
    if (command === CliCommand.Format || command === CliCommand.FormatCheck) {
      const { FormatCommand }: typeof import('./format/FormatCommand.ts') =
        await import('./format/FormatCommand.ts')
      return FormatCommand.run(model, repositoryFullPath, files, command === CliCommand.Format)
    }
    if (command !== CliCommand.Architecture)
      throw new Failure('cli', '未知架构命令：' + command, { command })

    const { CheckArchitectureFiles }: typeof import('./architecture/CheckArchitecture.ts') =
      await import('./architecture/CheckArchitecture.ts')
    const {
      CheckArchitecture,
    }: typeof import('@lilysandros/requirements-trace/CheckArchitecture') =
      await import('@lilysandros/requirements-trace/CheckArchitecture')
    const ownership: number = CheckArchitectureFiles.run(model, repositoryFullPath, files)
    const dependencies: number = await CheckArchitecture.run(
      model,
      repositoryFullPath,
      files,
      Option.contains(report, ArchitectureReport.Metrics),
      Option.contains(report, ArchitectureReport.Solve),
      Option.some(CheckArchitectureFiles.solverRoot),
    )
    return ownership === 0 && dependencies === 0 ? 0 : 1
  }
}
