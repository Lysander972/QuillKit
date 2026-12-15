import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { Option } from 'effect'
import ts from 'typescript'

interface DependencyLaunch {
  readonly callee: string
  readonly optionsIndex: number
  readonly count: number
}

/** @anchor background-process-boundary */
export class BackgroundDependencies {
  private constructor() {}

  public static check(repositoryFullPath: string): readonly string[] {
    // @non-manual-path 读取由 mise 配置指定的单个 Node 预加载模块。
    const preloadFullPath: string = join(repositoryFullPath, 'tools/pnpm-windows-process.mjs')
    const resolve: NodeJS.Require = createRequire(join(repositoryFullPath, 'package.json'))
    const playwright: NodeJS.Require = createRequire(resolve.resolve('playwright/package.json'))
    const strykerManifestFullPath: string = resolve.resolve('@stryker-mutator/core/package.json')
    const strykerFullPath: string = dirname(strykerManifestFullPath)
    const stryker: NodeJS.Require = createRequire(strykerManifestFullPath)
    const files: readonly (readonly [string, readonly DependencyLaunch[]])[] = [
      [
        join(dirname(playwright.resolve('playwright-core/package.json')), 'lib/coreBundle.js'),
        [
          { callee: 'childProcess.spawn', optionsIndex: 2, count: 1 },
          { callee: 'childProcess.spawnSync', optionsIndex: 2, count: 1 },
          { callee: 'import_child_process.spawn', optionsIndex: 2, count: 1 },
          { callee: 'childProcess2.spawn', optionsIndex: 2, count: 1 },
          { callee: 'childProcess3.fork', optionsIndex: 2, count: 1 },
          { callee: 'childProcess4.fork', optionsIndex: 2, count: 1 },
        ],
      ],
      [
        join(strykerFullPath, 'dist/src/child-proxy/child-process-proxy.js'),
        [{ callee: 'childProcess.fork', optionsIndex: 1, count: 1 }],
      ],
      [
        join(strykerFullPath, 'dist/src/sandbox/sandbox.js'),
        [{ callee: 'this.execCommand', optionsIndex: 1, count: 1 }],
      ],
      [stryker.resolve('tree-kill'), [{ callee: 'execFile', optionsIndex: 2, count: 1 }]],
      [
        join(dirname(resolve.resolve('@vscode/vsce/package.json')), 'out/npm.js'),
        [{ callee: 'cp.execFile', optionsIndex: 2, count: 2 }],
      ],
      [
        resolve.resolve('esbuild'),
        [
          { callee: 'child_process.spawn', optionsIndex: 2, count: 1 },
          { callee: 'child_process.execFileSync', optionsIndex: 2, count: 1 },
        ],
      ],
      [
        join(dirname(resolve.resolve('vite/package.json')), 'dist/node/chunks/config.js'),
        [{ callee: 'execFile', optionsIndex: 2, count: 1 }],
      ],
    ]
    return [
      ...BackgroundDependencies.diagnostics(
        preloadFullPath,
        readFileSync(preloadFullPath, 'utf8'),
        [
          { callee: 'launch.call', optionsIndex: 1, count: 1 },
          { callee: 'launchSync', optionsIndex: 2, count: 1 },
        ],
      ),
      ...files.flatMap(([file, launches]: (typeof files)[number]): readonly string[] =>
        BackgroundDependencies.diagnostics(file, readFileSync(file, 'utf8'), launches),
      ),
    ]
  }

  public static diagnostics(
    file: string,
    source: string,
    launches: readonly DependencyLaunch[],
  ): readonly string[] {
    const syntax: ts.SourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.ESNext, true)
    const sites: Map<string, ts.CallExpression[]> = new Map(
      launches.map(({ callee }: DependencyLaunch): [string, ts.CallExpression[]] => [callee, []]),
    )
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const expression: ts.Expression = ts.isParenthesizedExpression(node.expression)
          ? node.expression.expression
          : node.expression
        const callee: ts.Expression =
          ts.isBinaryExpression(expression) &&
          expression.operatorToken.kind === ts.SyntaxKind.CommaToken
            ? expression.right
            : expression
        const calls: Option.Option<ts.CallExpression[]> = Option.fromUndefinedOr(
          sites.get(callee.getText(syntax)),
        )
        if (Option.isSome(calls)) calls.value.push(node)
      }
      ts.forEachChild(node, visit)
    }
    visit(syntax)
    const violations: string[] = []
    for (const { callee, optionsIndex, count } of launches) {
      const calls: ts.CallExpression[] = Option.getOrThrow(
        Option.fromUndefinedOr(sites.get(callee)),
      )
      if (calls.length !== count) violations.push(`${file}: ${callee} 启动点已变化`)
      for (const call of calls) {
        const options: Option.Option<ts.Expression> = BackgroundDependencies.options(
          Option.fromUndefinedOr(call.arguments.at(optionsIndex)),
          call,
        )
        if (!Option.exists(options, BackgroundDependencies.hidden)) {
          const { line }: ts.LineAndCharacter = syntax.getLineAndCharacterOfPosition(
            call.getStart(syntax),
          )
          violations.push(`${file}:${String(line + 1)}: ${callee} 必须在 Windows 隐藏窗口且不脱离`)
        }
      }
    }
    return violations
  }

  private static options(
    argument: Option.Option<ts.Expression>,
    call: ts.CallExpression,
  ): Option.Option<ts.Expression> {
    if (!Option.exists(argument, ts.isIdentifier)) return argument
    const identifier: ts.Expression = Option.getOrThrow(argument)
    const block: Option.Option<ts.Block> = Option.fromUndefinedOr(ts.findAncestor(call, ts.isBlock))
    return Option.flatMap(block, (parent: ts.Block): Option.Option<ts.Expression> => {
      for (const statement of parent.statements) {
        if (statement.pos >= call.pos) break
        if (!ts.isVariableStatement(statement)) continue
        if ((statement.declarationList.flags & ts.NodeFlags.Const) === 0) continue
        for (const binding of statement.declarationList.declarations)
          if (ts.isIdentifier(binding.name) && binding.name.text === identifier.getText())
            return Option.fromUndefinedOr(binding.initializer)
      }
      return Option.none()
    })
  }

  private static hidden(this: void, options: ts.Expression): boolean {
    if (!ts.isObjectLiteralExpression(options)) return false
    let hidden: boolean = false
    let attached: boolean = true
    for (const property of options.properties) {
      if (ts.isSpreadAssignment(property)) {
        hidden = false
        attached = false
        continue
      }
      if (!ts.isIdentifier(property.name) && !ts.isStringLiteral(property.name)) return false
      const name: string = property.name.text
      if (name === 'windowsHide')
        hidden =
          ts.isPropertyAssignment(property) &&
          property.initializer.kind === ts.SyntaxKind.TrueKeyword
      if (name === 'detached')
        attached =
          ts.isPropertyAssignment(property) &&
          (property.initializer.kind === ts.SyntaxKind.FalseKeyword ||
            BackgroundDependencies.nonWindows(property.initializer))
    }
    return hidden && attached
  }

  private static nonWindows(expression: ts.Expression): boolean {
    return (
      ts.isBinaryExpression(expression) &&
      expression.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken &&
      ts.isPropertyAccessExpression(expression.left) &&
      ts.isIdentifier(expression.left.expression) &&
      expression.left.expression.text === 'process' &&
      expression.left.name.text === 'platform' &&
      ts.isStringLiteral(expression.right) &&
      expression.right.text === 'win32'
    )
  }
}
