import type { Serializable } from 'node:child_process'
import { Option } from 'effect'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { CommandDiagnosticsFailure } from '../CommandDiagnosticsFailure.ts'
import { HostProcessRunner } from '../runtime/HostProcess.ts'
import type { GherkinBlock } from './ExecutableRequirements.ts'

export class RequirementsBddProcess {
  private constructor() {}

  /**
   * @throws {CommandDiagnosticsFailure} 可执行规范子进程诊断失败。
   */
  public static async run(
    repositoryFullPath: string,
    blocks: readonly GherkinBlock[],
  ): Promise<number> {
    if (blocks.length === 0) return 0
    // @non-manual-path 可执行规范的测试进程入口，由 Cucumber 注册并执行领域步骤。
    const runnerFullPath: string = fileURLToPath(
      new URL('../../../test/bdd/tooling/RequirementsBddRunner.ts', import.meta.url),
    )
    const messages: Serializable[] = []
    const code: number = await HostProcessRunner.run(
      {
        file: process.execPath,
        args: ['--import=tsx', runnerFullPath],
        windowsHide: true,
      },
      repositoryFullPath,
      Option.some(JSON.stringify(blocks)),
      Option.some((message: Serializable): number => messages.push(message)),
    )
    const diagnostics: readonly string[][] = z.array(z.array(z.string())).max(1).parse(messages)
    if (diagnostics.length === 1)
      throw new CommandDiagnosticsFailure(
        'executable-requirements-diagnostics',
        Option.getOrThrow(Option.fromUndefinedOr(diagnostics[0])),
      )
    return code
  }
}
