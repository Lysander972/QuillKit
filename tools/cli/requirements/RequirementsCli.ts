import {
  RequirementsCli as TraceCli,
  withProject,
  type TraceProject,
  CommandDiagnosticsFailure as TraceDiagnostics,
} from '@lilysandros/requirements-trace'
import { CheckConfiguration } from '../checks/CheckConfiguration.ts'
import { CommandDiagnosticsFailure } from '../CommandDiagnosticsFailure.ts'
import { RequirementsBddProcess } from './RequirementsBddProcess.ts'
import { readFileSync } from 'node:fs'

/** @anchor cli-boundary */
export class RequirementsCli {
  private constructor() {}

  public static readonly project: TraceProject = {
    glossary: CheckConfiguration.glossary.bind(CheckConfiguration),
    execute: RequirementsBddProcess.run.bind(RequirementsBddProcess),
  }

  /** @throws {CommandDiagnosticsFailure} 需求追踪返回逐项诊断。 */
  public static async run(
    repositoryFullPath: string,
    args: readonly string[],
    readInput: () => string = (): string => readFileSync(0, 'utf8'),
  ): Promise<number> {
    try {
      return await withProject(RequirementsCli.project, (): Promise<number> =>
        TraceCli.run(repositoryFullPath, args, readInput),
      )
    } catch (error: unknown) {
      if (error instanceof TraceDiagnostics) {
        throw new CommandDiagnosticsFailure(error.code, error.details.diagnostics)
      } else {
        throw error
      }
    }
  }
}
