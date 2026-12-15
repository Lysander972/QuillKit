import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import type { CstNode, IToken, CstElement } from 'chevrotain'

/** @anchor bescript-body-projection */
export class SyntaxTree {
  private static readonly nodeShape: z.ZodType = z.object({
    name: z.string(),
    children: z.object({}),
  })
  private static readonly tokenShape: z.ZodType = z.object({
    image: z.string(),
    tokenTypeIdx: z.number(),
  })
  private static readonly cstNode: z.ZodType<CstNode> = z.custom<CstNode>(SyntaxTree.isNode)
  private static readonly cstToken: z.ZodType<IToken> = z.custom<IToken>(SyntaxTree.isToken)

  /** @external-input-exempt Chevrotain CST 的分支以原生节点形状区分。 */
  private static isNode(this: void, value: unknown): boolean {
    return SyntaxTree.nodeShape.safeParse(value).success
  }

  /** @external-input-exempt Chevrotain CST 的叶子以原生 token 形状区分。 */
  private static isToken(this: void, value: unknown): boolean {
    return SyntaxTree.tokenShape.safeParse(value).success
  }

  private constructor() {}

  /**
   * @anchor bescript-body-projection
   * @fallback Chevrotain 的可选产生式没有 children 条目；此处明确投影为空集合。
   */
  private static elements(tree: CstNode, key: string): readonly CstElement[] {
    return Option.getOrElse(
      EffectRecord.get<string, CstElement[]>(tree.children, key),
      (): CstElement[] => [],
    )
  }

  /** @anchor bescript-body-projection */
  public static nodes(tree: CstNode, key: string): readonly CstNode[] {
    return SyntaxTree.elements(tree, key).flatMap((element: CstElement): readonly CstNode[] =>
      SyntaxTree.nodesFor(element),
    )
  }

  private static nodesFor(element: CstElement): readonly CstNode[] {
    const parsed: z.ZodSafeParseResult<CstNode> = SyntaxTree.cstNode.safeParse(element)
    return parsed.success ? [parsed.data] : []
  }

  /** @anchor bescript-body-projection */
  public static tokens(tree: CstNode, key: string): readonly IToken[] {
    const tokens: IToken[] = []
    for (const element of SyntaxTree.elements(tree, key)) {
      const parsed: z.ZodSafeParseResult<IToken> = SyntaxTree.cstToken.safeParse(element)
      if (parsed.success) tokens.push(parsed.data)
    }
    return tokens
  }

  /** @anchor bescript-body-projection */
  public static token(tree: CstNode, key: string): IToken {
    return Option.getOrThrow(Option.fromNullishOr(SyntaxTree.tokens(tree, key)[0]))
  }

  /** @anchor bescript-body-projection */
  public static node(tree: CstNode, key: string): CstNode {
    return Option.getOrThrow(Option.fromNullishOr(SyntaxTree.nodes(tree, key)[0]))
  }
}

/** @anchor bescript-body-projection */
export class TokenOffsets {
  private constructor() {}

  /** @anchor bescript-body-projection */
  public static end(token: IToken): number {
    return Option.getOrThrow(Option.fromNullishOr(token.endOffset)) + 1
  }
}
