import { readdirSync, readFileSync, type Dirent } from 'node:fs'
import { join, posix } from 'node:path'
import ts from 'typescript'
import { Option, Record as EffectRecord } from 'effect'
import { sdk } from '../../../src/toolkit/sdk_registry/sdk.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'

/** @anchor sdk-mock-layout */
export class CheckSdkMocks {
  private static readonly rootRelativePath: string = 'src/toolkit/script/language/execution/sdk'

  private constructor() {}

  public static run(repositoryFullPath: string): number {
    const rootFullPath: string = join(repositoryFullPath, CheckSdkMocks.rootRelativePath)
    const expected: Map<string, string[]> = CheckSdkMocks.expectedFiles()
    const errors: string[] = []
    const files: readonly string[] = CheckSdkMocks.files(rootFullPath)
    const registered: ReadonlySet<string> = CheckSdkMocks.registered(
      CheckSdkMocks.source(rootFullPath, 'SdkMockRegistry.ts'),
    )
    for (const path of files) {
      if (path === 'SdkMockRegistry.ts') continue
      if (path.endsWith('.mock.ts')) {
        const methods: Option.Option<string[]> = Option.fromUndefinedOr(expected.get(path))
        if (Option.isSome(methods) && registered.has(path))
          errors.push(...CheckSdkMocks.checkEntries(rootFullPath, path, methods.value))
        else errors.push(path + ' 未按 SDK 层级登记')
        expected.delete(path)
      } else if (!path.startsWith('shared/') && !registered.has(CheckSdkMocks.owner(path)))
        errors.push(path + ' 的实现无对应 SDK 注册，公共逻辑放入 shared/')
    }
    for (const path of expected.keys()) errors.push(path + ' 缺少 SDK mock 文件')
    for (const error of errors)
      process.stderr.write(CheckSdkMocks.rootRelativePath + '/' + error + '\n')
    return errors.length === 0 ? 0 : 1
  }

  private static owner(relativePath: string): string {
    const { dir, name }: ReturnType<typeof posix.parse> = posix.parse(relativePath)
    if (!dir.startsWith('GlobalFunc')) return posix.join(dir, name + '.mock.ts')
    // eslint-disable-next-line no-restricted-properties -- 全局实现类文件名转为 Registry 命名空间的首字母小写形式。
    const owner: string = name.charAt(0).toLowerCase() + name.slice(1)
    return posix.join(dir, owner + '.mock.ts')
  }

  private static registered(source: ts.SourceFile): ReadonlySet<string> {
    const aliases: ReadonlyMap<string, string> = CheckSdkMocks.imports(source)
    const initializer: Option.Option<ts.ObjectLiteralExpression> = CheckSdkMocks.initializer(
      source,
      'registrations',
    )
    const registered: Set<string> = new Set()
    if (Option.isSome(initializer))
      for (const group of initializer.value.properties)
        for (const relativePath of CheckSdkMocks.groupPaths(group, aliases))
          registered.add(relativePath)
    return registered
  }

  private static imports(source: ts.SourceFile): ReadonlyMap<string, string> {
    const aliases: Map<string, string> = new Map()
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
        continue
      const relativePath: string = statement.moduleSpecifier.text
      const bindings: Option.Option<ts.NamedImportBindings> = Option.fromUndefinedOr(
        statement.importClause?.namedBindings,
      )
      if (!relativePath.startsWith('./') || !relativePath.endsWith('.mock.ts')) continue
      if (Option.isSome(bindings) && ts.isNamedImports(bindings.value))
        for (const element of bindings.value.elements)
          if (element.propertyName?.text === 'SdkMocks')
            aliases.set(element.name.text, relativePath.slice(2))
    }
    return aliases
  }

  private static groupPaths(
    group: ts.ObjectLiteralElementLike,
    aliases: ReadonlyMap<string, string>,
  ): readonly string[] {
    if (
      !ts.isPropertyAssignment(group) ||
      !ts.isIdentifier(group.name) ||
      !ts.isObjectLiteralExpression(group.initializer)
    )
      return []
    const category: string = group.name.text
    return group.initializer.properties.flatMap((member: ts.ObjectLiteralElementLike): string[] => {
      const expression: ts.Node = ts.isSpreadAssignment(member)
        ? member.expression
        : ts.isPropertyAssignment(member)
          ? member.initializer
          : member
      if (!ts.isPropertyAccessExpression(expression) || expression.name.text !== 'registration')
        return []
      if (!ts.isIdentifier(expression.expression)) return []
      const relativePath: Option.Option<string> = Option.fromUndefinedOr(
        aliases.get(expression.expression.text),
      )
      return Option.isSome(relativePath) &&
        CheckSdkMocks.matchesGroup(category, member, relativePath.value)
        ? [relativePath.value]
        : []
    })
  }

  private static matchesGroup(
    category: string,
    member: ts.ObjectLiteralElementLike,
    relativePath: string,
  ): boolean {
    if (category === 'GlobalFunc')
      return ts.isSpreadAssignment(member) && relativePath.startsWith('GlobalFunc/')
    return (
      ts.isPropertyAssignment(member) &&
      ts.isIdentifier(member.name) &&
      relativePath === category + '/' + member.name.text + '.mock.ts'
    )
  }

  private static initializer(
    source: ts.SourceFile,
    name: string,
  ): Option.Option<ts.ObjectLiteralExpression> {
    const field: Option.Option<ts.PropertyDeclaration> = Option.fromUndefinedOr(
      source.statements
        .filter(ts.isClassDeclaration)
        .flatMap(
          (declaration: ts.ClassDeclaration): readonly ts.ClassElement[] => declaration.members,
        )
        .filter(ts.isPropertyDeclaration)
        .find(
          (property: ts.PropertyDeclaration): boolean =>
            ts.isIdentifier(property.name) && property.name.text === name,
        ),
    )
    return Option.flatMap(
      field,
      (property: ts.PropertyDeclaration): Option.Option<ts.ObjectLiteralExpression> => {
        const value: Option.Option<ts.Expression> = Option.fromUndefinedOr(property.initializer)
        return Option.isSome(value) && ts.isObjectLiteralExpression(value.value)
          ? Option.some(value.value)
          : Option.none()
      },
    )
  }

  private static expectedFiles(): Map<string, string[]> {
    const entries: Map<string, string[]> = Map.groupBy(
      EffectRecord.keys(sdk.methods.GlobalFunc),
      (name: string): string => {
        const scope: string = name.split('.').slice(0, -1).join('/')
        return 'GlobalFunc/' + (scope.length === 0 ? 'index' : scope) + '.mock.ts'
      },
    )
    const groups: readonly (readonly [string, readonly (readonly [string, object])[]])[] = [
      ['VarFunc', EffectRecord.toEntries(sdk.methods.VarFunc)],
      ['EditorFunc', EffectRecord.toEntries(sdk.methods.EditorFunc)],
      ['DeviceAction', EffectRecord.toEntries(sdk.methods.DeviceAction)],
    ]
    for (const [category, group] of groups)
      for (const [owner, methods] of group)
        entries.set(category + '/' + owner + '.mock.ts', EffectRecord.keys(methods))
    return entries
  }

  private static files(directoryFullPath: string, prefix: string = ''): string[] {
    return readdirSync(directoryFullPath, { withFileTypes: true }).flatMap(
      (entry: Dirent): string[] => {
        const relativePath: string = prefix + entry.name
        return entry.isDirectory()
          ? CheckSdkMocks.files(join(directoryFullPath, entry.name), relativePath + '/')
          : [relativePath]
      },
    )
  }

  private static source(rootFullPath: string, relativePath: string): ts.SourceFile {
    return TypeScriptSource.parse(
      readFileSync(join(rootFullPath, relativePath), 'utf8'),
      relativePath,
    )
  }

  private static checkEntries(
    rootFullPath: string,
    relativePath: string,
    methods: readonly string[],
  ): string[] {
    const source: ts.SourceFile = CheckSdkMocks.source(rootFullPath, relativePath)
    const declarations: readonly ts.Statement[] = source.statements.filter(
      (statement: ts.Statement): boolean => !ts.isImportDeclaration(statement),
    )
    const statement: Option.Option<ts.Statement> = Option.fromUndefinedOr(declarations.at(0))
    if (
      declarations.length !== 1 ||
      Option.isNone(statement) ||
      !ts.isClassDeclaration(statement.value)
    )
      return [relativePath + ' 只允许导入和 registration 静态声明']
    if (statement.value.members.length !== 2)
      return [relativePath + ' 只允许私有构造器和 registration 静态字段']
    const initializer: Option.Option<ts.ObjectLiteralExpression> = CheckSdkMocks.initializer(
      source,
      'registration',
    )
    if (Option.isNone(initializer))
      return [relativePath + ' 缺少受 SDK 类型约束的 registration 对象']
    const pending: Set<string> = new Set(methods)
    const errors: string[] = []
    for (const property of initializer.value.properties) {
      if (
        !ts.isPropertyAssignment(property) ||
        !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ||
        !pending.delete(property.name.text)
      )
        errors.push(relativePath + ' 额外或重复的 SDK 条目 ' + property.getText(source))
    }
    for (const name of pending) errors.push(relativePath + ' 缺少 SDK 条目 ' + name)
    return errors
  }
}
