import { Linter } from 'eslint'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'
import ts from 'typescript'
import { Option } from 'effect'
import { z } from 'zod'
import { Failure } from '../../../../src/toolkit/foundation/failures/Failure.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'

interface FunctionSite {
  readonly identity: string
  readonly label: string
  readonly start: number
  readonly end: number
}

interface ComplexityFinding {
  readonly site: FunctionSite
  readonly line: number
  readonly score: number
}

interface ComplexityReport {
  readonly cost: number
}

export class CognitiveComplexity {
  private static readonly threshold: number = 15
  private static readonly rule: string = 'sonarjs/cognitive-complexity'
  private static readonly report: z.ZodType<ComplexityReport> = z.object({
    cost: z.number().int().positive(),
  })

  private readonly linter: Linter = new Linter()

  /**
   * @throws {Failure<"cognitive-complexity", { line: number; }>} SonarJS 诊断无法映射到函数。
   */
  public check(source: ts.SourceFile, baseline: string): readonly string[] {
    if (source.text === baseline) return []
    const current: readonly ComplexityFinding[] = this.findings(source)
    if (current.length === 0) return []
    const priorScores: ReadonlyMap<string, number> = new Map(
      this.findings(TypeScriptSource.parse(baseline, source.fileName)).map(
        (finding: ComplexityFinding): readonly [string, number] => [
          finding.site.identity,
          finding.score,
        ],
      ),
    )
    const violations: string[] = []
    for (const { site, line, score } of current) {
      const limit: number = Option.getOrElse(
        Option.fromUndefinedOr(priorScores.get(site.identity)),
        (): number => CognitiveComplexity.threshold,
      )
      if (score > limit) {
        violations.push(
          source.fileName +
            ':' +
            String(line) +
            ': ' +
            CognitiveComplexity.rule +
            ': ' +
            site.label +
            ' 认知复杂度 ' +
            String(score) +
            '，允许 ' +
            String(limit) +
            '。',
        )
      }
    }
    return violations
  }

  /**
   * @throws {Failure<"cognitive-complexity", { line: number; }>} SonarJS 诊断无法映射到函数。
   */
  private findings(source: ts.SourceFile): readonly ComplexityFinding[] {
    const messages: readonly Linter.LintMessage[] = this.linter.verify(
      source.text,
      {
        files: ['**/*.{ts,tsx}'],
        languageOptions: { parser: tseslint.parser },
        plugins: { sonarjs },
        rules: { 'sonarjs/cognitive-complexity': ['error', CognitiveComplexity.threshold] },
        settings: { sonarRuntime: true },
      },
      { filename: source.fileName, allowInlineConfig: false },
    )
    if (messages.length === 0) return []
    const sites: readonly FunctionSite[] = CognitiveComplexity.sites(source)
    return messages.map(
      /**
       * @throws {Failure<"cognitive-complexity", { line: number; }>} SonarJS 诊断无法映射到函数。
       */
      (message: Linter.LintMessage): ComplexityFinding => {
        if (message.ruleId !== CognitiveComplexity.rule || message.messageId !== 'sonarRuntime')
          throw new Failure('cognitive-complexity', source.fileName + ': ' + message.message, {
            line: message.line,
          })
        const { cost }: ComplexityReport = CognitiveComplexity.report.parse(
          JSON.parse(message.message),
        )
        const offset: number = source.getPositionOfLineAndCharacter(
          message.line - 1,
          message.column - 1,
        )
        const site: FunctionSite = Option.getOrThrowWith(
          Option.fromUndefinedOr(
            sites.findLast(
              (entry: FunctionSite): boolean => entry.start <= offset && offset < entry.end,
            ),
          ),
          (): Error =>
            new Failure('cognitive-complexity', source.fileName + ': SonarJS 诊断未匹配到函数', {
              line: message.line,
            }),
        )
        return { site, line: message.line, score: CognitiveComplexity.threshold + cost }
      },
    )
  }

  private static sites(source: ts.SourceFile): readonly FunctionSite[] {
    const sites: FunctionSite[] = []
    const counts: Map<string, number> = new Map()
    const visit: (node: ts.Node, scope: readonly string[]) => void = (
      node: ts.Node,
      scope: readonly string[],
    ): void => {
      if (
        (ts.isFunctionDeclaration(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isConstructorDeclaration(node) ||
          ts.isGetAccessorDeclaration(node) ||
          ts.isSetAccessorDeclaration(node) ||
          ts.isFunctionExpression(node) ||
          ts.isArrowFunction(node)) &&
        Option.isSome(Option.fromUndefinedOr(node.body))
      ) {
        const label: string = CognitiveComplexity.functionName(node, source)
        const key: string = JSON.stringify([...scope, label])
        const ordinal: number = Option.match(Option.fromUndefinedOr(counts.get(key)), {
          onNone: (): number => 1,
          onSome: (count: number): number => count + 1,
        })
        counts.set(key, ordinal)
        const nested: readonly string[] = [...scope, label + '#' + String(ordinal)]
        const start: number =
          ts.isFunctionExpression(node) && ts.isPropertyAssignment(node.parent)
            ? node.parent.name.getStart(source)
            : node.getStart(source)
        sites.push({ identity: JSON.stringify(nested), label, start, end: node.end })
        ts.forEachChild(node, (child: ts.Node): void => {
          visit(child, nested)
        })
        return
      }
      const name: Option.Option<ts.DeclarationName> =
        ts.isClassLike(node) ||
        ts.isModuleDeclaration(node) ||
        ts.isVariableDeclaration(node) ||
        ts.isPropertyAssignment(node) ||
        ts.isPropertyDeclaration(node)
          ? Option.fromUndefinedOr(node.name)
          : Option.none()
      const nested: readonly string[] = Option.match(name, {
        onNone: (): readonly string[] => scope,
        onSome: (declaration: ts.DeclarationName): readonly string[] => [
          ...scope,
          declaration.getText(source),
        ],
      })
      ts.forEachChild(node, (child: ts.Node): void => {
        visit(child, nested)
      })
    }
    visit(source, [])
    return sites
  }

  private static functionName(node: ts.SignatureDeclaration, source: ts.SourceFile): string {
    if (ts.isConstructorDeclaration(node)) return 'constructor'
    const name: Option.Option<ts.DeclarationName> = Option.fromUndefinedOr(node.name)
    if (Option.isSome(name)) {
      const isStatic: boolean = (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static) !== 0
      const property: string = name.value.getText(source)
      if (ts.isGetAccessorDeclaration(node)) return (isStatic ? 'static get ' : 'get ') + property
      if (ts.isSetAccessorDeclaration(node)) return (isStatic ? 'static set ' : 'set ') + property
      return isStatic ? 'static ' + property : property
    }
    const parent: ts.Node = node.parent
    if (ts.isCallExpression(parent)) {
      const index: number = parent.arguments.findIndex(
        (argument: ts.Expression): boolean => argument === node,
      )
      return parent.expression.getText(source) + ' callback ' + String(index + 1)
    }
    return String(node.kind)
  }
}
