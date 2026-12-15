import { Option } from 'effect'
import ts from 'typescript'
import { Failure } from '../../../../foundation/failures/Failure.ts'
import { TsViewQuotes } from './TsViewQuotes.ts'

/** @anchor bescript-ts-syntax */
export class TsViewStrings {
  public static readonly quote: typeof TsViewQuotes.quote = TsViewQuotes.quote.bind(TsViewQuotes)

  private constructor() {}

  /**
   * @anchor bescript-ts-syntax
   * @throws {Failure<"ts-view-strings", {}>} TS 字符串生成必须产生一个官方字面量。
   */
  public static literal(text: string): ts.StringLiteral {
    const source: ts.SourceFile = ts.createSourceFile(
      'literal.ts',
      TsViewStrings.quote(text),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    )
    const statement: ts.Statement = Option.getOrThrow(Option.fromUndefinedOr(source.statements[0]))
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression))
      throw new Failure('ts-view-strings', 'TS 字符串生成必须产生一个官方字面量', {})
    return ts.factory.createStringLiteralFromNode(statement.expression)
  }
}
