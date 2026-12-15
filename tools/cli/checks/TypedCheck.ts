import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ESLint, Linter } from 'eslint'
import ts from 'typescript'
import { z } from 'zod'
import { RepositoryTypeScript } from '../../governance/source/TypeScriptPrograms.ts'

export enum TypedCheckMode {
  Types = 'check:types',
  Lint = 'check:lint',
  Both = 'check:typed',
}

interface EslintModule {
  readonly withProgram: (program: ts.Program) => Linter.Config[]
  readonly checkExceptions: (program: ts.Program) => readonly string[]
}

/** @anchor typed-check */
export class TypedCheck {
  private static readonly eslintModule: z.ZodType<EslintModule> = z.object({
    withProgram: z.custom<EslintModule['withProgram']>(
      (value: Parameters<NonNullable<Parameters<typeof z.custom>[0]>>[0]): boolean =>
        typeof value === 'function',
    ),
    checkExceptions: z.custom<EslintModule['checkExceptions']>(
      (value: Parameters<NonNullable<Parameters<typeof z.custom>[0]>>[0]): boolean =>
        typeof value === 'function',
    ),
  })

  private constructor() {}

  /**
   * @anchor typed-check
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"check-types-config", {}>} TypeScript 项目配置无效。
   */
  public static async run(repositoryFullPath: string, mode: TypedCheckMode): Promise<number> {
    const project: ts.EmitAndSemanticDiagnosticsBuilderProgram =
      RepositoryTypeScript.open(repositoryFullPath)
    switch (mode) {
      case TypedCheckMode.Types:
        return TypedCheck.types(project)
      case TypedCheckMode.Lint:
        return TypedCheck.lint(repositoryFullPath, project.getProgram())
      case TypedCheckMode.Both: {
        const status: number = TypedCheck.types(project)
        return status === 0 ? TypedCheck.lint(repositoryFullPath, project.getProgram()) : status
      }
    }
  }

  private static types(project: ts.EmitAndSemanticDiagnosticsBuilderProgram): number {
    const diagnostics: readonly ts.Diagnostic[] = ts.sortAndDeduplicateDiagnostics([
      ...project.getOptionsDiagnostics(),
      ...project.getSyntacticDiagnostics(),
      ...project.getGlobalDiagnostics(),
      ...project.getSemanticDiagnostics(),
      ...project.emit().diagnostics,
    ])
    const host: ts.FormatDiagnosticsHost = {
      getCanonicalFileName: (fileName: string): string => fileName,
      getCurrentDirectory: (): string => ts.sys.getCurrentDirectory(),
      getNewLine: (): string => ts.sys.newLine,
    }
    if (diagnostics.length > 0) process.stderr.write(ts.formatDiagnostics(diagnostics, host))
    return diagnostics.some(
      (diagnostic: ts.Diagnostic): boolean => diagnostic.category === ts.DiagnosticCategory.Error,
    )
      ? 1
      : 0
  }

  /** @module-path-exempt 加载受检仓库的 ESLint 配置，并注入当前检查的 TypeScript Program。 */
  private static async lint(repositoryFullPath: string, program: ts.Program): Promise<number> {
    const { ESLint: EslintConstructor }: typeof import('eslint') = await import('eslint')
    // @non-manual-path 正式 ESLint 配置只消费本次检查的 Program。
    const eslintFullPath: string = join(
      repositoryFullPath,
      'tools/governance/coding/eslint/workspace.mjs',
    )
    const configured: EslintModule = TypedCheck.eslintModule.parse(
      await import(pathToFileURL(eslintFullPath).href),
    )
    const exceptionDiagnostics: readonly string[] = configured.checkExceptions(program)
    if (exceptionDiagnostics.length > 0)
      process.stderr.write(exceptionDiagnostics.join('\n') + '\n')
    const eslint: ESLint = new EslintConstructor({
      cwd: repositoryFullPath,
      overrideConfigFile: true,
      overrideConfig: configured.withProgram(program),
      cache: true,
      cacheStrategy: 'content',
      cacheLocation: '_build/eslint/cache',
    })
    const results: ESLint.LintResult[] = await eslint.lintFiles([
      'tools',
      'src',
      'test/modules',
      'test/bdd',
      'test/support',
      '*.mjs',
      'src/**/*.mjs',
      'test/*.mjs',
    ])
    const formatter: ESLint.Formatter = await eslint.loadFormatter('stylish')
    process.stdout.write(await formatter.format(results))
    return exceptionDiagnostics.length > 0 ||
      results.some(
        (result: ESLint.LintResult): boolean => result.errorCount > 0 || result.warningCount > 0,
      )
      ? 1
      : 0
  }
}
