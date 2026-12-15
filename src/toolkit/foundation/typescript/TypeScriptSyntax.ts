import ts from 'typescript'

export class TypeScriptSyntax {
  private constructor() {}

  public static diagnostics(
    source: ts.SourceFile,
    options: ts.CompilerOptions = {},
  ): readonly ts.Diagnostic[] {
    const host: ts.CompilerHost = {
      getSourceFile: (): ts.SourceFile => source,
      getDefaultLibFileName: (): string => '',
      writeFile: (): void => {},
      getCurrentDirectory: (): string => '',
      getDirectories: (): string[] => [],
      fileExists: (name: string): boolean => name === source.fileName,
      readFile: (): string => source.text,
      getCanonicalFileName: (name: string): string => name,
      useCaseSensitiveFileNames: (): boolean => true,
      getNewLine: (): string => '\n',
    }
    return ts
      .createProgram(
        [source.fileName],
        { ...options, noLib: true, noResolve: true, types: [] },
        host,
      )
      .getSyntacticDiagnostics(source)
  }
}
