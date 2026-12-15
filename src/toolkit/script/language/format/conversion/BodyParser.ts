import { Failure } from '../../../../foundation/failures/Failure.ts'
import { CstParser, EOF, tokenMatcher } from 'chevrotain'
import type { CstNode, ILexingResult } from 'chevrotain'
import { BodyLexer } from './BodyLexer.ts'

/** @anchor bescript-body-grammar */
export class BodyParser extends CstParser {
  private static readonly parser: BodyParser = new BodyParser()
  public readonly body: () => CstNode = this.RULE('body', (): void => {
    this.MANY((): void => {
      this.SUBRULE(this.line)
    })
    this.CONSUME(EOF)
  })

  public readonly line: () => CstNode = this.RULE('line', (): void => {
    this.OR([
      {
        ALT: (): void => {
          this.OPTION((): void => {
            this.CONSUME(BodyLexer.number)
          })
          this.CONSUME(BodyLexer.newline)
        },
      },
      {
        ALT: (): void => {
          this.SUBRULE(this.statement)
        },
      },
    ])
  })

  public readonly prefix: () => CstNode = this.RULE('prefix', (): void => {
    this.OPTION((): void => {
      this.CONSUME(BodyLexer.number)
    })
    this.OPTION2((): void => {
      this.CONSUME(BodyLexer.disabled)
    })
  })

  public readonly statement: () => CstNode = this.RULE('statement', (): void => {
    this.SUBRULE(this.prefix)
    this.OR([
      {
        ALT: (): void => {
          this.CONSUME(BodyLexer.comment)
        },
      },
      {
        ALT: (): void => {
          this.CONSUME(BodyLexer.condition)
          this.CONSUME(BodyLexer.openBrace)
          this.SUBRULE(this.call)
          this.CONSUME(BodyLexer.newline)
          this.MANY({
            GATE: (): boolean => {
              let offset: number = 1
              if (tokenMatcher(this.LA(offset), BodyLexer.number)) offset += 1
              if (tokenMatcher(this.LA(offset), BodyLexer.disabled)) offset += 1
              return !tokenMatcher(this.LA(offset), BodyLexer.closeBrace)
            },
            DEF: (): void => {
              this.SUBRULE(this.line)
            },
          })
          this.SUBRULE2(this.prefix, { LABEL: 'closePrefix' })
          this.CONSUME(BodyLexer.closeBrace)
        },
      },
      {
        ALT: (): void => {
          this.OPTION((): void => {
            this.CONSUME(BodyLexer.modifier)
          })
          this.SUBRULE2(this.call)
        },
      },
    ])
    this.OR2([
      {
        ALT: (): void => {
          this.CONSUME2(BodyLexer.newline)
        },
      },
      {
        ALT: (): void => {
          this.CONSUME(EOF)
        },
      },
    ])
  })

  public readonly call: () => CstNode = this.RULE('call', (): void => {
    this.OPTION((): void => {
      this.OPTION2((): void => {
        this.CONSUME(BodyLexer.word, { LABEL: 'returnType' })
        this.CONSUME2(BodyLexer.word, { LABEL: 'returnName' })
      })
      this.CONSUME(BodyLexer.assign)
    })
    this.CONSUME(BodyLexer.callKind)
    this.SUBRULE(this.signature)
    this.CONSUME(BodyLexer.open)
    this.OPTION3((): void => {
      this.SUBRULE(this.argument)
      this.MANY((): void => {
        this.CONSUME(BodyLexer.separator)
        this.SUBRULE2(this.argument)
      })
    })
    this.CONSUME(BodyLexer.close)
  })

  public readonly signature: () => CstNode = this.RULE('signature', (): void => {
    this.CONSUME(BodyLexer.word)
    this.MANY((): void => {
      this.CONSUME(BodyLexer.dot)
      this.CONSUME2(BodyLexer.word)
    })
  })

  public readonly argument: () => CstNode = this.RULE('argument', (): void => {
    this.CONSUME(BodyLexer.argument)
    this.OR([
      {
        ALT: (): void => {
          this.CONSUME(BodyLexer.canvasStart)
          this.MANY((): void => {
            this.CONSUME(BodyLexer.canvasRaw)
          })
          this.CONSUME(BodyLexer.canvasEnd)
        },
      },
      {
        ALT: (): void => {
          this.OPTION((): void => {
            this.CONSUME(BodyLexer.raw)
          })
        },
      },
    ])
  })

  /** @anchor bescript-body-grammar */
  private constructor() {
    super([...BodyLexer.vocabulary()], { recoveryEnabled: false, nodeLocationTracking: 'full' })
    this.performSelfAnalysis()
  }

  /**
   * @anchor bescript-body-grammar
   * @throws {Failure<"bescript-lexing", {}>} BEScript 正文词法错误。
   * @throws {Failure<"bescript-parsing", {}>} BEScript 正文语法错误。
   */
  public static parse(sourceText: string): CstNode {
    const lexed: ILexingResult = BodyLexer.lex(sourceText)
    return BodyParser.parser.parseTokens(lexed.tokens)
  }

  /**
   * @anchor bescript-body-grammar
   * @throws {Failure<"bescript-parsing", { diagnostics: IRecognitionException[]; }>} BEScript 正文语法错误。
   */
  private parseTokens(tokens: ILexingResult['tokens']): CstNode {
    this.input = tokens
    try {
      const tree: CstNode = this.body()
      if (this.errors.length !== 0) {
        throw new Failure('bescript-parsing', 'BEScript 正文语法错误', {
          diagnostics: this.errors,
        })
      }
      return tree
    } finally {
      this.input = []
    }
  }
}
