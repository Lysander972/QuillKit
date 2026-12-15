import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import ts from 'typescript'
import { Option } from 'effect'
import { TypeScriptPrograms } from './TypeScriptPrograms.ts'
import type { SourceFragment, SourceRange } from './source-text.ts'

export interface TypeScriptSlice {
  readonly selector: string
  readonly fragments: readonly SourceFragment[]
  readonly nodes: readonly ts.Node[]
}

interface TypeScriptSliceEntry {
  readonly fragments: SourceFragment[]
  readonly nodes: ts.Node[]
}

export class TypeScriptProjection {
  private readonly diagnostics: typeof TypeScriptPrograms.syntax =
    TypeScriptPrograms.syntax.bind(TypeScriptPrograms)
  /**
   * @fallback 属性没有显式类型注解时，声明壳结束于属性名。
   */
  private static declarationRanges(node: ts.Node, source: ts.SourceFile): readonly SourceRange[] {
    if (ts.isPropertyDeclaration(node) && Option.isSome(Option.fromUndefinedOr(node.initializer))) {
      return [
        {
          start: node.getStart(source, true),
          end: node.type?.end ?? node.name.end,
        },
      ]
    }
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isConstructorDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node)
    ) {
      const body: Option.Option<ts.Node> = Option.fromUndefinedOr(node.body)
      if (Option.isSome(body))
        return [
          { start: node.getStart(source, true), end: body.value.getStart(source) + 1 },
          { start: body.value.end - 1, end: body.value.end },
        ]
    }
    return [{ start: node.getStart(source, true), end: node.end }]
  }

  private static declarationName(node: ts.Node, source: ts.SourceFile): Option.Option<string> {
    return ts.isConstructorDeclaration(node)
      ? Option.some('constructor')
      : ts.isInterfaceDeclaration(node) ||
          ts.isTypeAliasDeclaration(node) ||
          ts.isEnumDeclaration(node) ||
          ts.isFunctionDeclaration(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isPropertyDeclaration(node) ||
          ts.isGetAccessorDeclaration(node) ||
          ts.isSetAccessorDeclaration(node)
        ? Option.map(Option.fromNullishOr(node.name), (declaration: ts.DeclarationName): string =>
            declaration.getText(source),
          )
        : Option.none()
  }

  private static importNames(clause: ts.ImportClause): readonly string[] {
    const localNames: string[] = []
    const name: Option.Option<ts.Identifier> = Option.fromUndefinedOr(clause.name)
    if (Option.isSome(name)) localNames.push(name.value.text)
    const bindings: Option.Option<ts.NamedImportBindings> = Option.fromUndefinedOr(
      clause.namedBindings,
    )
    if (Option.isSome(bindings)) {
      if (ts.isNamespaceImport(bindings.value)) localNames.push(bindings.value.name.text)
      else for (const specifier of bindings.value.elements) localNames.push(specifier.name.text)
    }
    return localNames
  }

  /**
   * @throws {Failure<"typescript-source-invalid", { diagnostics: readonly ts.Diagnostic[]; }>} TypeScript 源码解析失败。
   * @throws {Failure<"typescript-source", { fileName: string; selector: string; }>} 切片选择器歧义。
   */
  public slices(source: ts.SourceFile): readonly TypeScriptSlice[] {
    const diagnostics: readonly ts.Diagnostic[] = this.diagnostics(source)
    if (diagnostics.length > 0)
      throw new Failure('typescript-source-invalid', 'TypeScript 源码解析失败', { diagnostics })
    const slices: Map<string, TypeScriptSliceEntry> = new Map()
    const add: (selector: string, node: ts.Node, ranges: readonly SourceRange[]) => void =
      /**
       * @throws {Failure<"typescript-source", { fileName: string; selector: string; }>} 切片选择器歧义。
       */
      (selector: string, node: ts.Node, ranges: readonly SourceRange[]): void => {
        const existing: Option.Option<TypeScriptSliceEntry> = Option.fromNullishOr(
          slices.get(selector),
        )
        const entry: TypeScriptSliceEntry = Option.getOrElse(
          existing,
          (): TypeScriptSliceEntry => ({
            fragments: [],
            nodes: [],
          }),
        )
        if (
          Option.isSome(existing) &&
          !ts.isFunctionDeclaration(node) &&
          !ts.isMethodDeclaration(node) &&
          !ts.isConstructorDeclaration(node)
        )
          throw new Failure('typescript-source', source.fileName + ': 切片选择器歧义 ' + selector, {
            fileName: source.fileName,
            selector,
          })
        for (const range of ranges)
          entry.fragments.push({ ...range, content: source.text.slice(range.start, range.end) })
        entry.nodes.push(node)
        slices.set(selector, entry)
      }
    const visit: (node: ts.Node, owners: readonly string[]) => void = (
      node: ts.Node,
      owners: readonly string[],
    ): void => {
      if (ts.isClassDeclaration(node)) {
        const name: string = Option.getOrThrow(Option.fromNullishOr(node.name)).text
        const names: readonly string[] = [...owners, name]
        const members: SourceRange[] = node.members.flatMap(
          (member: ts.ClassElement): readonly SourceRange[] =>
            ts.isClassStaticBlockDeclaration(member)
              ? []
              : TypeScriptProjection.declarationRanges(member, source),
        )
        add(names.join('/'), node, [
          { start: node.getStart(source, true), end: node.members.pos },
          ...members,
          { start: node.end - 1, end: node.end },
        ])
        for (const member of node.members) visit(member, names)
        return
      }

      if (ts.isModuleDeclaration(node)) {
        const body: Option.Option<ts.ModuleBody> = Option.fromUndefinedOr(node.body)
        if (Option.isNone(body) || !ts.isModuleBlock(body.value)) return
        const names: readonly string[] = [...owners, node.name.text]
        add(names.join('/'), node, [
          { start: node.getStart(source, true), end: body.value.statements.pos },
          { start: node.end - 1, end: node.end },
        ])
        for (const statement of body.value.statements) visit(statement, names)
        return
      }
      if (ts.isVariableStatement(node)) {
        for (const declaration of node.declarationList.declarations)
          add([...owners, declaration.name.getText(source)].join('/'), declaration, [
            { start: node.getStart(source, true), end: node.declarationList.declarations.pos },
            {
              start: declaration.getStart(source, true),
              end: Option.match(Option.fromUndefinedOr(declaration.type), {
                onSome: (type: ts.TypeNode): number => type.end,
                onNone: (): number => declaration.name.end,
              }),
            },
          ])
        return
      }

      const name: Option.Option<string> = TypeScriptProjection.declarationName(node, source)
      if (Option.isNone(name)) return
      add(
        [...owners, name.value].join('/'),
        node,
        TypeScriptProjection.declarationRanges(node, source),
      )
    }
    for (const statement of source.statements) visit(statement, [])
    return [...slices].map(([selector, entry]: [string, TypeScriptSliceEntry]): TypeScriptSlice => {
      const names: Set<string> = new Set()
      const visitIdentifiers: (node: ts.Node) => void = (node: ts.Node): void => {
        if (
          ts.isIdentifier(node) &&
          entry.fragments.some(
            (fragment: SourceFragment): boolean =>
              fragment.start <= node.getStart(source) && node.end <= fragment.end,
          )
        )
          names.add(node.text)
        ts.forEachChild(node, visitIdentifiers)
      }
      for (const node of entry.nodes) visitIdentifiers(node)
      const imports: SourceFragment[] = []
      for (const statement of source.statements) {
        if (!ts.isImportDeclaration(statement)) continue
        const clause: Option.Option<ts.ImportClause> = Option.fromUndefinedOr(
          statement.importClause,
        )
        if (Option.isNone(clause)) continue
        const localNames: readonly string[] = TypeScriptProjection.importNames(clause.value)
        if (localNames.some((name: string): boolean => names.has(name)))
          imports.push({
            start: statement.getStart(source, true),
            end: statement.end,
            content: statement.getText(source),
          })
      }
      return { selector, fragments: [...imports, ...entry.fragments], nodes: entry.nodes }
    })
  }
}

export enum StaticExemptionTag {
  Format = 'format-exempt',
  Passthrough = 'passthrough-exempt',
  ExternalInput = 'external-input-exempt',
  ModulePath = 'module-path-exempt',
  Fallback = 'fallback',
  Escape = 'not-escape',
  ServiceFactory = 'ioc-factory',
  EnvironmentVariable = '@non-environment-variable',
  ManualPath = '@non-manual-path',
}

export class TypeScriptLineTags {
  private constructor() {}

  /** @format-exempt 识别行级标记与非空说明之间的空白。 */
  public static explains(text: string, tag: StaticExemptionTag): boolean {
    const position: number = text.indexOf(tag)
    return position >= 0 && /^\s+\S/u.test(text.slice(position + tag.length))
  }

  /** @anchor environment-text */
  public static lineTagRanges(
    source: ts.SourceFile,
    tag: StaticExemptionTag,
  ): readonly (readonly [number, number])[] {
    const text: string = source.text
    const ranges: (readonly [number, number])[] = []
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isStatement(node)) {
        const comments: Option.Option<readonly ts.CommentRange[]> = Option.fromNullishOr(
          ts.getLeadingCommentRanges(text, node.pos),
        )
        if (Option.isSome(comments)) {
          const startLine: number = source.getLineAndCharacterOfPosition(node.getStart(source)).line
          if (
            comments.value.some((comment: ts.CommentRange): boolean => {
              const commentLine: number = source.getLineAndCharacterOfPosition(comment.pos).line
              const raw: string = text.slice(comment.pos, comment.end)
              const body: string = raw.startsWith('//')
                ? raw.slice(2)
                : raw.startsWith('/*') && raw.endsWith('*/')
                  ? raw.slice(2, -2)
                  : raw
              let index: number = 0
              while (
                index < body.length &&
                (body.charAt(index) === ' ' || body.charAt(index) === '\t')
              )
                index += 1
              return (
                commentLine + 1 === startLine &&
                body.slice(index).startsWith(tag) &&
                TypeScriptLineTags.explains(body.slice(index), tag)
              )
            })
          ) {
            ranges.push([node.getStart(source), node.end])
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return ranges
  }
}

export class TypeScriptSource {
  public static ownsDisposal(this: void, node: ts.Node): boolean {
    if (!ts.isMethodDeclaration(node) || node.body === undefined) return false
    if (ts.isIdentifier(node.name)) return node.name.text === 'onModuleDestroy'
    return (
      ts.isComputedPropertyName(node.name) &&
      ts.isPropertyAccessExpression(node.name.expression) &&
      ts.isIdentifier(node.name.expression.expression) &&
      node.name.expression.expression.text === 'Symbol' &&
      node.name.expression.name.text === 'asyncDispose'
    )
  }
  private constructor() {}

  public static parse(text: string, relativePath: string): ts.SourceFile {
    return ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest, true)
  }

  public static namedImports(statement: ts.ImportDeclaration): readonly ts.ImportSpecifier[] {
    const bindings: Option.Option<ts.NamedImportBindings> = Option.fromUndefinedOr(
      statement.importClause?.namedBindings,
    )
    return Option.isSome(bindings) && ts.isNamedImports(bindings.value)
      ? bindings.value.elements
      : []
  }

  /**
   * @fallback import 或 export 未声明别名时，原始名字与声明名字相同。
   */
  public static importedName(binding: ts.ImportOrExportSpecifier): string {
    return (binding.propertyName ?? binding.name).text
  }

  public static localImportNames(
    source: ts.SourceFile,
    moduleName: string,
    exportedNames: readonly string[],
  ): ReadonlySet<string> {
    const names: Set<string> = new Set()
    for (const statement of source.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        statement.moduleSpecifier.text !== moduleName
      )
        continue
      for (const specifier of TypeScriptSource.namedImports(statement)) {
        if (exportedNames.includes(TypeScriptSource.importedName(specifier)))
          names.add(specifier.name.text)
      }
    }
    return names
  }

  /** @fallback 解构未声明别名时，绑定名同时是原对象的字段名。 */
  public static bindingMemberName(binding: ts.BindingElement): Option.Option<string> {
    const member: ts.Node = binding.propertyName ?? binding.name
    return ts.isIdentifier(member) || ts.isStringLiteral(member)
      ? Option.some(member.text)
      : Option.none()
  }

  public static declarationNodes(source: ts.SourceFile): ReadonlyMap<string, readonly ts.Node[]> {
    const declarations: Map<string, ts.Node[]> = new Map()
    const visit: (node: ts.Node, owners: readonly string[]) => void = (
      node: ts.Node,
      owners: readonly string[],
    ): void => {
      if (
        ts.isClassDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isEnumDeclaration(node) ||
        ts.isTypeAliasDeclaration(node) ||
        ts.isMethodDeclaration(node) ||
        ts.isMethodSignature(node) ||
        ts.isGetAccessorDeclaration(node) ||
        ts.isSetAccessorDeclaration(node) ||
        ts.isConstructorDeclaration(node) ||
        ts.isFunctionDeclaration(node)
      ) {
        const name: Option.Option<string> = ts.isConstructorDeclaration(node)
          ? Option.some('constructor')
          : Option.map(
              Option.fromNullishOr(ts.getNameOfDeclaration(node)),
              (declaration: ts.DeclarationName): string => declaration.getText(source),
            )
        const names: readonly string[] = Option.match(name, {
          onNone: (): readonly string[] => owners,
          onSome: (value: string): readonly string[] => [...owners, value],
        })
        if (Option.isSome(name)) {
          const selector: string = names.join('.')
          const nodes: Option.Option<ts.Node[]> = Option.fromUndefinedOr(declarations.get(selector))
          if (Option.isSome(nodes)) nodes.value.push(node)
          else declarations.set(selector, [node])
        }
        ts.forEachChild(node, (child: ts.Node): void => {
          visit(child, names)
        })
      } else
        ts.forEachChild(node, (child: ts.Node): void => {
          visit(child, owners)
        })
    }
    visit(source, [])
    return declarations
  }
}
