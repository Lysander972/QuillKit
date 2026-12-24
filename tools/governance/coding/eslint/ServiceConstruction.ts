import type {} from '../../../../src/toolkit/foundation/failures/Failure.ts'
import { unionConstituents } from 'ts-api-utils'
import { relative } from 'node:path'
import ts from 'typescript'
import { StaticExemptionTag } from '@lilysandros/requirements-trace/typescript-source'
import { Option } from 'effect'
import type { Rule } from 'eslint'
import {
  TypeScriptProjectConfiguration,
  TypeScriptPrograms,
  type ESLintTypeSource,
} from '../../source/TypeScriptPrograms.ts'

interface ConstructionDiagnostic {
  readonly line: number
  readonly column: number
  readonly message: string
}

/** @anchor service-construction */
export class ServiceConstruction {
  private static readonly serviceFactoryTag: string = StaticExemptionTag.ServiceFactory
  public static readonly rule: Rule.RuleModule = {
    meta: { schema: [], messages: { construction: '{{message}}' } },
    create(context: Rule.RuleContext): Rule.RuleListener {
      const { program, source }: ESLintTypeSource = TypeScriptPrograms.fromParser(context)
      return {
        Program(): void {
          for (const diagnostic of ServiceConstruction.checkSource(
            source,
            program.getTypeChecker(),
          )) {
            context.report({
              loc: { line: diagnostic.line, column: diagnostic.column },
              messageId: 'construction',
              data: { message: diagnostic.message },
            })
          }
        },
      }
    },
  }

  private constructor() {}

  /**
   * @throws {import('../../../../src/toolkit/foundation/failures/Failure.ts').Failure<"check-types-config", { diagnostics: string[]; }>} TypeScript 项目配置无效。
   */
  public static checkProject(repositoryFullPath: string): readonly string[] {
    const config: ts.ParsedCommandLine = TypeScriptProjectConfiguration.read(repositoryFullPath)
    return ServiceConstruction.check(TypeScriptPrograms.fixture(config), repositoryFullPath)
  }

  public static check(program: ts.Program, repositoryFullPath: string): readonly string[] {
    const checker: ts.TypeChecker = program.getTypeChecker()
    return program.getSourceFiles().flatMap((source: ts.SourceFile): readonly string[] => {
      if (source.isDeclarationFile || program.isSourceFileFromExternalLibrary(source)) return []
      const relativePath: string = relative(repositoryFullPath, source.fileName).replaceAll(
        '\\',
        '/',
      )
      return ServiceConstruction.checkSource(source, checker).map(
        ({ line, column, message }: ConstructionDiagnostic): string =>
          `${relativePath}:${String(line)}:${String(column + 1)}: service-construction ${message}`,
      )
    })
  }

  private static checkSource(
    source: ts.SourceFile,
    checker: ts.TypeChecker,
  ): readonly ConstructionDiagnostic[] {
    const diagnostics: ConstructionDiagnostic[] = []
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isNewExpression(node)) {
        const instance: ts.Type = checker.getTypeAtLocation(node)
        const types: readonly ts.Type[] = unionConstituents(instance)
        for (const type of types) {
          const declaration: Option.Option<ts.Declaration> = Option.fromUndefinedOr(
            type.getSymbol()?.valueDeclaration,
          )
          if (Option.isNone(declaration) || !ts.isClassDeclaration(declaration.value)) continue
          const violation: Option.Option<string> = ServiceConstruction.violation(
            declaration.value,
            node,
          )
          if (Option.isSome(violation)) {
            const position: ts.LineAndCharacter = source.getLineAndCharacterOfPosition(
              node.getStart(source),
            )
            diagnostics.push({
              line: position.line + 1,
              column: position.character,
              message: violation.value,
            })
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return diagnostics
  }

  /**
   * @fallback 默认导出的类可以没有声明名，诊断明确标记为匿名类。
   */
  private static violation(
    declaration: ts.ClassDeclaration,
    node: ts.NewExpression,
  ): Option.Option<string> {
    const name: string = declaration.name?.text ?? '<匿名类>'
    const registration: Option.Option<ts.JSDocTag> = Option.fromUndefinedOr(
      ts
        .getJSDocTags(declaration)
        .find(
          (tag: ts.JSDocTag): boolean => tag.tagName.text === ServiceConstruction.serviceFactoryTag,
        ),
    )
    if (Option.isSome(registration)) {
      const owner: ts.JSDocTag['comment'] = registration.value.comment
      if (typeof owner === 'string' && ServiceConstruction.insideFactory(node, declaration, owner))
        return Option.none()
      return Option.some(`${name} 只能在登记的 IOC 工厂 ${String(owner)} 中构造。`)
    }
    const staticOnly: boolean =
      Option.isNone(Option.fromUndefinedOr(declaration.heritageClauses)) &&
      declaration.members.some(
        (member: ts.ClassElement): boolean => !ts.isConstructorDeclaration(member),
      ) &&
      declaration.members.every((member: ts.ClassElement): boolean =>
        ts.isConstructorDeclaration(member)
          ? member.parameters.length === 0 && member.body?.statements.length === 0
          : ts.isClassStaticBlockDeclaration(member) ||
            (ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Static) !== 0,
      )
    return staticOnly ? Option.some(`${name} 是静态类，禁止实例化。`) : Option.none()
  }

  private static insideFactory(
    node: ts.NewExpression,
    declaration: ts.ClassDeclaration,
    owner: string,
  ): boolean {
    const source: ts.SourceFile = node.getSourceFile()
    if (source !== declaration.getSourceFile()) {
      const composition: string = source.fileName.replaceAll('\\', '/')
      const factorySource: string =
        owner === 'DeliveryProviders.register'
          ? 'delivery/DeliveryProviders.ts'
          : 'WorkspaceServices.ts'
      if (!composition.endsWith('/src/toolkit/workspace/host/composition/' + factorySource))
        return false
      const containerNode: Option.Option<ts.Node> = Option.fromUndefinedOr(
        ts.findAncestor(node, ts.isPropertyAssignment),
      )
      if (Option.isNone(containerNode)) return false
      const factory: ts.Node = containerNode.value
      if (
        !ts.isPropertyAssignment(factory) ||
        !ts.isIdentifier(factory.name) ||
        factory.name.text !== 'useFactory'
      )
        return false
      const provider: ts.Node = factory.parent
      if (
        !ts.isObjectLiteralExpression(provider) ||
        !provider.properties.some(
          (property: ts.ObjectLiteralElementLike): boolean =>
            ts.isPropertyAssignment(property) &&
            ts.isIdentifier(property.name) &&
            property.name.text === 'provide' &&
            ts.isIdentifier(property.initializer) &&
            property.initializer.text === declaration.name?.text,
        )
      )
        return false
    }
    for (let current: ts.Node = node.parent; !ts.isSourceFile(current); current = current.parent) {
      if (!ts.isMethodDeclaration(current) && !ts.isPropertyDeclaration(current)) continue
      const container: ts.Node = current.parent
      return (
        ts.isClassDeclaration(container) &&
        container.parent === source &&
        ts.isIdentifier(current.name) &&
        (ts.getCombinedModifierFlags(current) & ts.ModifierFlags.Static) !== 0 &&
        owner.split('.').length === 2 &&
        owner.split('.').at(0) === container.name?.text &&
        owner.endsWith('.' + current.name.text)
      )
    }
    return false
  }
}
