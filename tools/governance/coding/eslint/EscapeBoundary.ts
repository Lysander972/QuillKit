import { relative } from 'node:path'
import { Option } from 'effect'
import type { Rule } from 'eslint'
import ts from 'typescript'
import { StaticExemptionTag } from '@lilysandros/requirements-trace/typescript-source'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'

/** @anchor bescript-escape-boundary */
export class EscapeBoundary {
  private static readonly escapeTag: string = StaticExemptionTag.Escape
  private static readonly codecs: ReadonlySet<string> = new Set([
    'src/toolkit/script/language/format/ts_conversion/TsViewNames.ts',
    'src/toolkit/script/language/format/ts_conversion/TsViewQuotes.ts',
    'src/toolkit/script/language/format/ts_conversion/TsViewStrings.ts',
    'src/toolkit/script/language/format/vocabulary/Vocabulary.ts',
    'src/toolkit/script/language/format/vocabulary/BescriptEscapes.ts',
  ])
  private static readonly primitives: ReadonlySet<string> = new Set([
    'createStringLiteral',
    'createStringLiteralFromNode',
    'fromCodePoint',
    'fromCharCode',
  ])
  private static readonly stringOperations: ReadonlySet<string> = new Set([
    'startsWith',
    'endsWith',
    'includes',
    'indexOf',
    'lastIndexOf',
    'replace',
    'replaceAll',
    'split',
    'join',
  ])

  private constructor() {}

  public static rule(repositoryFullPath: string): Rule.RuleModule {
    return {
      create(context: Rule.RuleContext): Rule.RuleListener {
        const relativePath: string = relative(repositoryFullPath, context.filename).replaceAll(
          '\\',
          '/',
        )
        if (EscapeBoundary.codecs.has(relativePath)) return {}
        return {
          Program(): void {
            const file: ts.SourceFile = ts.createSourceFile(
              relativePath,
              context.sourceCode.text,
              ts.ScriptTarget.Latest,
              true,
            )
            const visit: (node: ts.Node) => void = (node: ts.Node): void => {
              if (EscapeBoundary.operation(node) && !EscapeBoundary.explained(node)) {
                const { line, character }: ts.LineAndCharacter = file.getLineAndCharacterOfPosition(
                  node.getStart(file),
                )
                context.report({
                  loc: { line: line + 1, column: character },
                  message:
                    'TKESC001 TS/BES 转义必须使用白名单入口；其他用途使用 @not-escape 说明实际语义。',
                })
              }
              ts.forEachChild(node, visit)
            }
            visit(file)
          },
        }
      },
    }
  }

  /**
   * @format-exempt escape-boundary-tokens 从语法树节点辨识受管的转义标记，不解析程序。
   * @not-escape 此处正则只为标记 AST 节点，不执行编码或转义。
   */
  private static operation(node: ts.Node): boolean {
    if (ts.isRegularExpressionLiteral(node))
      return /(?:_x|X_|\\\\[ux]|@(?:[1-9@]|\[|\())/u.test(node.text)
    if (ts.isBindingElement(node))
      return Option.exists(
        TypeScriptSource.bindingMemberName(node),
        EscapeBoundary.primitives.has.bind(EscapeBoundary.primitives),
      )
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const member: ts.Expression = ts.isPropertyAccessExpression(node)
        ? node.name
        : node.argumentExpression
      return (
        (ts.isIdentifier(member) || ts.isStringLiteral(member)) &&
        EscapeBoundary.primitives.has(member.text)
      )
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression))
      return ['escape', 'unescape'].includes(node.expression.text)
    return EscapeBoundary.stringOperation(node)
  }

  /**
   * @format-exempt escape-boundary-tokens 从字符串节点辨识受管的转义标记，不解析程序。
   * @not-escape 此处正则只为标记 AST 节点，不执行编码或转义。
   */
  private static stringOperation(node: ts.Node): boolean {
    if (!ts.isStringLiteralLike(node) && !ts.isTemplateLiteralToken(node)) return false
    if (!/(?:^X_|_x|@[1-9@]|^@$|\\[ux])/u.test(node.text)) return false
    const parent: ts.Node = node.parent
    if (ts.isPropertyAssignment(parent) && parent.name === node) return true
    if (ts.isComputedPropertyName(parent)) return true
    if (ts.isBinaryExpression(parent) || ts.isCaseClause(parent) || ts.isTemplateLiteralToken(node))
      return true
    if (!ts.isCallExpression(parent)) return false
    const expression: ts.Expression = parent.expression
    if (ts.isPropertyAccessExpression(expression))
      return EscapeBoundary.stringOperations.has(expression.name.text)
    return (
      ts.isElementAccessExpression(expression) &&
      ts.isStringLiteral(expression.argumentExpression) &&
      EscapeBoundary.stringOperations.has(expression.argumentExpression.text)
    )
  }

  /** @format-exempt escape-boundary-annotation 用空白分词判断注释是否给出原因。 */
  private static explained(node: ts.Node): boolean {
    for (let current: ts.Node = node; !ts.isSourceFile(current); current = current.parent) {
      if (ts.isClassLike(current) || ts.isModuleDeclaration(current)) return false
      if (
        ts
          .getJSDocTags(current)
          .some(
            (tag: ts.JSDocTag): boolean =>
              tag.tagName.text === EscapeBoundary.escapeTag &&
              typeof tag.comment === 'string' &&
              tag.comment.split(/\s+/u).some((word: string): boolean => word.length !== 0),
          )
      )
        return true
    }
    return false
  }
}
