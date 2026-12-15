import ts from 'typescript'
import { Option } from 'effect'

interface Vocabulary {
  readonly name: string
  readonly relativePath: string
  readonly line: number
  readonly kind: VocabularyKind
}

enum VocabularyKind {
  Enum = 'enum',
  TypeAlias = 'type-alias',
  Collection = 'collection',
}

/** @anchor duplicate-knowledge */
export class DuplicateKnowledge {
  private constructor() {}

  /** @anchor duplicate-knowledge */
  public static scan(
    sources: IterableIterator<readonly [string, string]>,
  ): ReadonlyMap<string, string> {
    const vocabularies: Map<string, Vocabulary[]> = new Map()
    for (const [relativePath, text] of sources) {
      const file: ts.SourceFile = ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest)
      DuplicateKnowledge.collect(file, (key: string, found: Vocabulary): void => {
        const matches: Option.Option<Vocabulary[]> = Option.fromUndefinedOr(vocabularies.get(key))
        if (Option.isSome(matches)) matches.value.push(found)
        else vocabularies.set(key, [found])
      })
    }
    const findings: Map<string, string> = new Map()
    for (const [values, declarations] of vocabularies) {
      for (const [index, first] of declarations.entries()) {
        for (const second of declarations.slice(index + 1)) {
          const origins: string[] = [
            first.relativePath + ':' + first.name,
            second.relativePath + ':' + second.name,
          ].sort()
          const strict: boolean =
            first.kind === VocabularyKind.Enum && second.kind === VocabularyKind.Enum
          const key: string =
            (strict ? 'strict:' : 'ratchet:') + JSON.stringify([values, ...origins])
          findings.set(
            key,
            `${first.relativePath}:${String(first.line)}: ${first.name} 与 ${second.relativePath}:${String(second.line)} 的 ${second.name} 重复定义同一词表 ${values}。复用同一声明。`,
          )
        }
      }
    }
    return findings
  }

  private static collect(file: ts.SourceFile, add: (key: string, found: Vocabulary) => void): void {
    const visit: (node: ts.Node, owners: readonly string[]) => void = (
      node: ts.Node,
      owners: readonly string[],
    ): void => {
      const declaration: Option.Option<readonly [string, readonly ts.Node[], VocabularyKind]> =
        DuplicateKnowledge.declaration(node)
      if (Option.isSome(declaration)) {
        const [name, members, kind]: readonly [string, readonly ts.Node[], VocabularyKind] =
          declaration.value
        const values: string[] = members.flatMap((member: ts.Node): string[] => {
          const value: ts.Node = ts.isLiteralTypeNode(member) ? member.literal : member
          return ts.isStringLiteralLike(value) ? [value.text] : []
        })
        const minimum: number = kind === VocabularyKind.Enum ? 1 : 4
        const unique: Set<string> = new Set(values)
        if (values.length === members.length && unique.size >= minimum) {
          const key: string = JSON.stringify([...unique].sort())
          const found: Vocabulary = {
            name: [...owners, name].join('.'),
            relativePath: file.fileName,
            line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
            kind,
          }
          add(key, found)
        }
      }
      const owner: Option.Option<ts.DeclarationName> =
        ts.isClassDeclaration(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isMethodDeclaration(node)
          ? Option.fromUndefinedOr(node.name)
          : Option.none()
      const nextOwners: readonly string[] = Option.isSome(owner)
        ? [...owners, owner.value.getText(file)]
        : owners
      ts.forEachChild(node, (child: ts.Node): void => {
        visit(child, nextOwners)
      })
    }
    visit(file, [])
  }

  /** @fallback 枚举成员没有显式初始值时，保留声明节点以表明其值来自自动编号。 */
  private static declaration(
    node: ts.Node,
  ): Option.Option<readonly [string, readonly ts.Node[], VocabularyKind]> {
    if (ts.isTypeAliasDeclaration(node) && ts.isUnionTypeNode(node.type))
      return Option.some([node.name.text, node.type.types, VocabularyKind.TypeAlias])
    if (ts.isEnumDeclaration(node))
      return Option.some([
        node.name.text,
        node.members.map((member: ts.EnumMember): ts.Node =>
          Option.getOrElse(Option.fromUndefinedOr(member.initializer), (): ts.Node => member),
        ),
        VocabularyKind.Enum,
      ])
    if (
      !(ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) ||
      !ts.isIdentifier(node.name)
    )
      return Option.none()
    let value: Option.Option<ts.Expression> = Option.fromUndefinedOr(node.initializer)
    if (Option.isSome(value) && ts.isCallExpression(value.value)) {
      const call: ts.CallExpression = value.value
      if (
        ts.isPropertyAccessExpression(call.expression) &&
        ts.isIdentifier(call.expression.expression) &&
        ((call.expression.expression.text === 'z' && call.expression.name.text === 'enum') ||
          (call.expression.expression.text === 'Object' && call.expression.name.text === 'freeze'))
      )
        value = Option.fromUndefinedOr(call.arguments[0])
    }
    if (
      Option.isSome(value) &&
      ts.isNewExpression(value.value) &&
      ts.isIdentifier(value.value.expression) &&
      value.value.expression.text === 'Set'
    )
      value = Option.fromUndefinedOr(value.value.arguments?.at(0))
    if (Option.isSome(value) && ts.isArrayLiteralExpression(value.value))
      return Option.some([node.name.text, value.value.elements, VocabularyKind.Collection])
    return Option.none()
  }
}
