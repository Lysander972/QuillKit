import { posix } from 'node:path'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import type { FormatEntity } from '../../../state/entities/formats/FormatEntity.ts'
import {
  ToolkitEntity,
  ReferenceViewEntity,
} from '../../../state/entities/formats/ToolkitEntity.ts'
import { Option } from 'effect'
import ts from 'typescript'
import { DerivedViewPaths } from '../../../../project/DerivedViewPaths.ts'

export enum CompilerSeverity {
  Info = 'info',
  Warning = 'warning',
  Error = 'error',
}
export enum CompilerStatus {
  Checked = 'checked',
  NoConfig = 'no-config',
}

export interface TsCompilerDiagnostic {
  readonly code: string
  readonly severity: CompilerSeverity
  readonly message: string
  readonly sourceRelativePath: Option.Option<string>
  readonly line: Option.Option<number>
  readonly column: Option.Option<number>
}

export interface TsCompilerResult {
  readonly status: CompilerStatus
  readonly diagnostics: readonly TsCompilerDiagnostic[]
}

/** @anchor tsc-diagnostics */
export class TsCompilerDiagnostics {
  private previous: Option.Option<ts.SemanticDiagnosticsBuilderProgram> = Option.none()

  /**
   * @throws {Failure<"ts-compiler", {}>} 编译配置必须为同代生成声明。
   */
  public read(products: ReadonlyMap<string, FormatEntity>): TsCompilerResult {
    const config: FormatEntity = Option.getOrThrow(
      Option.fromUndefinedOr(products.get(ReferenceViewEntity.configRelativePath)),
    )
    if (!(config instanceof ReferenceViewEntity))
      throw new Failure('ts-compiler', '编译配置必须为同代生成声明', {})
    const root: string = DerivedViewPaths.rootRelativePath
    const source: ts.TsConfigSourceFile = ts.parseJsonText(config.viewRelativePath, config.text)
    const files: string[] = []
    const directories: Set<string> = new Set(['.'])
    for (const [relativePath, product] of products) {
      if (
        !(product instanceof ToolkitEntity) ||
        !['.ts', '.tsx'].includes(posix.extname(relativePath))
      )
        continue
      files.push(relativePath)
      let directory: string = posix.dirname(relativePath)
      while (!directories.has(directory)) {
        directories.add(directory)
        directory = posix.dirname(directory)
      }
    }
    const system: ts.System = {
      ...ts.sys,
      getCurrentDirectory: (): string => '.',
      resolvePath: (name: string): string => posix.normalize(name),
      realpath: (name: string): string => posix.normalize(name),
      fileExists: (name: string): boolean => products.has(posix.normalize(name)),
      readFile: (name: string): ReturnType<ts.System['readFile']> => {
        const product: Option.Option<FormatEntity> = Option.fromUndefinedOr(
          products.get(posix.normalize(name)),
        )
        return Option.getOrUndefined(
          Option.flatMap(product, (item: FormatEntity): Option.Option<string> =>
            item instanceof ToolkitEntity ? Option.some(item.text) : Option.none(),
          ),
        )
      },
      directoryExists: (name: string): boolean => directories.has(posix.normalize(name)),
      getDirectories: (name: string): string[] =>
        [...directories].filter(
          (directory: string): boolean =>
            directory !== '.' && posix.dirname(directory) === posix.normalize(name),
        ),
      readDirectory: (): string[] => files,
    }
    const { options, errors, projectReferences }: ts.ParsedCommandLine =
      ts.parseJsonSourceFileConfigFileContent(
        source,
        system,
        root,
        { noEmit: true, types: [] },
        config.viewRelativePath,
      )
    const fileNames: string[] = files
    const host: ts.CompilerHost = ts.createIncrementalCompilerHost(options, system)
    const builder: ts.SemanticDiagnosticsBuilderProgram =
      ts.createSemanticDiagnosticsBuilderProgram(
        fileNames,
        options,
        host,
        Option.getOrUndefined(this.previous),
        errors,
        projectReferences,
      )
    this.previous = Option.some(builder)
    return {
      status: CompilerStatus.Checked,
      diagnostics: ts
        .sortAndDeduplicateDiagnostics([
          ...builder.getConfigFileParsingDiagnostics(),
          ...builder.getOptionsDiagnostics(),
          ...builder.getGlobalDiagnostics(),
          ...builder.getSyntacticDiagnostics(),
          ...builder.getSemanticDiagnostics(),
        ])
        .map((item: ts.Diagnostic): TsCompilerDiagnostic => this.project(item)),
    }
  }

  public sourceFile(relativePath: string): ts.SourceFile {
    const program: ts.SemanticDiagnosticsBuilderProgram = Option.getOrThrow(this.previous)
    return Option.getOrThrowWith(
      Option.fromUndefinedOr(program.getSourceFile(relativePath)),
      (): Error =>
        new Failure('ts-compiler', '当前编译结果缺少零件视图: ' + relativePath, { relativePath }),
    )
  }

  public close(): void {
    this.previous = Option.none()
  }

  private project(item: ts.Diagnostic): TsCompilerDiagnostic {
    const file: Option.Option<ts.SourceFile> = Option.fromUndefinedOr(item.file)
    const position: Option.Option<ts.LineAndCharacter> = Option.flatMap(
      file,
      (source: ts.SourceFile): Option.Option<ts.LineAndCharacter> =>
        Option.map(Option.fromUndefinedOr(item.start), (start: number): ts.LineAndCharacter =>
          source.getLineAndCharacterOfPosition(start),
        ),
    )
    return {
      code: 'TS' + String(item.code),
      severity:
        item.category === ts.DiagnosticCategory.Error
          ? CompilerSeverity.Error
          : item.category === ts.DiagnosticCategory.Warning
            ? CompilerSeverity.Warning
            : CompilerSeverity.Info,
      message: ts.flattenDiagnosticMessageText(item.messageText, '\n'),
      sourceRelativePath: Option.map(file, (source: ts.SourceFile): string => source.fileName),
      line: Option.map(position, (value: ts.LineAndCharacter): number => value.line + 1),
      column: Option.map(position, (value: ts.LineAndCharacter): number => value.character + 1),
    }
  }
}
