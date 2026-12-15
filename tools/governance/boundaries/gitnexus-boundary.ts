import ts from 'typescript'

/** @anchor gitnexus-boundary */
export class GitNexusBoundary {
  private static readonly approved: ReadonlySet<string> = new Set([
    // 此文件定义门禁，Cli 和 GitNexusCommand 声明正式入口，Knip 配置登记 CLI 运行时加载的依赖。
    'tools/governance/boundaries/gitnexus-boundary.ts',
    'tools/cli/Cli.ts',
    'tools/cli/git/GitNexusCommand.ts',
  ])

  private constructor() {}

  /** @anchor gitnexus-boundary */
  public static check(sourceFile: ts.SourceFile): readonly string[] {
    const relativePath: string = sourceFile.fileName
    if (GitNexusBoundary.approved.has(relativePath)) return []
    const violations: string[] = []
    const reported: Set<number> = new Set()
    const report: (node: ts.Node) => void = (node: ts.Node): void => {
      const start: number = node.getStart(sourceFile)
      if (reported.has(start)) return
      reported.add(start)
      violations.push(
        `${relativePath}:${String(sourceFile.getLineAndCharacterOfPosition(start).line + 1)}: GitNexus 只能通过根 CLI 的 GitNexusCommand 调用`,
      )
    }
    const forbidden: (value: string) => boolean = (value: string): boolean => {
      // eslint-disable-next-line no-restricted-properties -- 命令与包名在 Windows 上大小写不敏感，门禁统一折叠后判定。
      const normalized: string = value.replaceAll('\\', '/').toLowerCase()
      return (
        normalized === 'gitnexus' ||
        normalized.startsWith('gitnexus/') ||
        normalized.includes('/node_modules/gitnexus/') ||
        normalized.endsWith('/gitnexus') ||
        normalized.endsWith('/gitnexus.cmd')
      )
    }
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isStringLiteralLike(node) && forbidden(node.text)) report(node)
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
    return violations
  }
}
