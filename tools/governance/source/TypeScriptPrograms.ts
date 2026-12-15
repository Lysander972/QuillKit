import ts from 'typescript'
import type { Rule } from 'eslint'
import { z } from 'zod'
import { Option } from 'effect'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'

/** @anchor typed-check */
export class RepositoryTypeScript {
  private constructor() {}

  /**
   * @anchor typed-check
   * @throws {Failure<"check-types-config", { diagnostics: string[]; }>} TypeScript 项目配置无效。
   */
  public static open(repositoryFullPath: string): ts.EmitAndSemanticDiagnosticsBuilderProgram {
    const cacheFullPath: string = join(repositoryFullPath, '_build/tsc')
    mkdirSync(cacheFullPath, { recursive: true })
    const config: ts.ParsedCommandLine = TypeScriptProjectConfiguration.read(repositoryFullPath, {
      noEmit: true,
      incremental: true,
      tsBuildInfoFile: join(cacheFullPath, 'check.tsbuildinfo'),
    })
    const references: Option.Option<readonly ts.ProjectReference[]> = Option.fromUndefinedOr(
      config.projectReferences,
    )
    return ts.createIncrementalProgram({
      rootNames: config.fileNames,
      options: config.options,
      configFileParsingDiagnostics: config.errors,
      ...(Option.isSome(references) ? { projectReferences: references.value } : {}),
    })
  }
}

export class TypeScriptProjectConfiguration {
  private constructor() {}

  /**
   * @anchor configuration-model
   * @throws {Failure<"check-types-config", { diagnostics: string[]; }>} TypeScript 项目配置无效。
   */
  public static read(
    repositoryFullPath: string,
    overrides: ts.CompilerOptions = {},
  ): ts.ParsedCommandLine {
    // @non-manual-path 统一读取根 TypeScript 项目。
    const configFullPath: string = join(repositoryFullPath, 'tsconfig.json')
    const config: ts.ParsedCommandLine = ts.parseJsonSourceFileConfigFileContent(
      ts.readJsonConfigFile(configFullPath, ts.sys.readFile.bind(ts.sys)),
      ts.sys,
      repositoryFullPath,
      overrides,
      configFullPath,
    )
    if (config.errors.length > 0)
      throw new Failure('check-types-config', 'TypeScript 项目配置无效', {
        diagnostics: config.errors.map((diagnostic: ts.Diagnostic): string =>
          ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
        ),
      })
    return config
  }
}

export interface ESLintTypeSource {
  readonly program: ts.Program
  readonly source: ts.SourceFile
}

interface ParserProgram {
  readonly program: ts.Program
}

/** @anchor typed-check */
export class TypeScriptPrograms {
  private static readonly checkerMethod: z.ZodType = z.looseObject({
    getTypeChecker: z.function(),
  })
  /** @external-input-exempt ESLint 通用 parserServices 由 TypeScript 解析器注入。 */
  public static fromParser(context: Rule.RuleContext): ESLintTypeSource {
    const schema: z.ZodType<ParserProgram> = z.object({
      program: z.custom<ts.Program>(
        (value: unknown): boolean => TypeScriptPrograms.checkerMethod.safeParse(value).success,
      ),
    })
    const { program }: ParserProgram = schema.parse(context.sourceCode.parserServices)
    return {
      program,
      source: Option.getOrThrow(Option.fromUndefinedOr(program.getSourceFile(context.filename))),
    }
  }
  private static readonly isolatedOptions: ts.CompilerOptions = {
    noLib: true,
    noResolve: true,
    types: [],
  }
  private static syntaxProgram: Option.Option<ts.Program> = Option.none()
  private static readonly sourceCheckers: WeakMap<ts.SourceFile, ts.TypeChecker> = new WeakMap()

  private constructor() {}

  public static fixture(config: ts.ParsedCommandLine): ts.Program {
    return ts.createProgram(config.fileNames, {
      ...TypeScriptPrograms.isolatedOptions,
      ...config.options,
    })
  }

  public static singleSource(source: ts.SourceFile): ts.TypeChecker {
    const cached: Option.Option<ts.TypeChecker> = Option.fromUndefinedOr(
      TypeScriptPrograms.sourceCheckers.get(source),
    )
    if (Option.isSome(cached)) return cached.value
    const options: ts.CompilerOptions = TypeScriptPrograms.isolatedOptions
    const host: ts.CompilerHost = {
      ...ts.createCompilerHost(options),
      getSourceFile: (name: string): ReturnType<ts.CompilerHost['getSourceFile']> =>
        name === source.fileName ? source : undefined,
      fileExists: (name: string): boolean => name === source.fileName,
      readFile: (name: string): ReturnType<ts.CompilerHost['readFile']> =>
        name === source.fileName ? source.text : undefined,
    }
    const checker: ts.TypeChecker = ts
      .createProgram([source.fileName], options, host)
      .getTypeChecker()
    TypeScriptPrograms.sourceCheckers.set(source, checker)
    return checker
  }

  public static syntax(source: ts.SourceFile): readonly ts.Diagnostic[] {
    if (Option.isNone(TypeScriptPrograms.syntaxProgram)) {
      TypeScriptPrograms.syntaxProgram = Option.some(
        ts.createProgram([], TypeScriptPrograms.isolatedOptions),
      )
    }
    return Option.getOrThrow(TypeScriptPrograms.syntaxProgram).getSyntacticDiagnostics(source)
  }
}
