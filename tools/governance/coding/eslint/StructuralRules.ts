import { extname, posix } from 'node:path'
import {
  getPropertyName,
  getStaticValue,
  getStringIfConstant,
  READ,
  ReferenceTracker,
} from '@eslint-community/eslint-utils'
import ts from 'typescript'
import { Lang, parse } from '@ast-grep/napi'
import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import esquery from 'esquery'
import {
  StaticExemptionTag,
  TypeScriptSource,
} from '@lilysandros/requirements-trace/typescript-source'
import type { Rule, SgNode } from '@ast-grep/napi'
import type { Rule as ESLintRule, Scope } from 'eslint'
import type { SourceRange as ReviewRange } from '@lilysandros/requirements-trace/source-text'

/** @anchor structural-rules */
interface FormatRule {
  id: string
  rule: Rule
  message: string
}

enum BusinessWasmArtifact {
  Module = 'ToolkitKernel.mjs',
  Binary = 'ToolkitKernel.wasm',
}

export interface SourcePackage {
  readonly dependencies: readonly string[]
  readonly name: string
  readonly rootRelativePath: string
}

/**
 * @anchor java-style
 * @anchor structural-rules
 */
export class StructuralRules {
  private constructor() {}

  private static readonly businessWasmPackage: string = 'assemblyscript'
  private static readonly effectValues: ReadonlySet<string> = new Set([
    'Array',
    'Equivalence',
    'Option',
    'Record',
    'Result',
  ])
  private static readonly workspaceReaders: ReadonlyMap<string, string> = new Map([
    ['src/toolkit/workspace/state/files/ProjectWatcher.ts', 'watch'],
    ['src/toolkit/workspace/delivery/inspection/preview/CanvasPreviewInputs.ts', 'readFile'],
    [
      'src/toolkit/workspace/delivery/presentation/views/references/CanvasRendererReference.ts',
      'readFile',
    ],
  ])

  private static readonly diskOwners: ReadonlyMap<string, ReadonlySet<string>> = new Map([
    [
      'PlatformFiles.ts',
      new Set([
        'src/toolkit/workspace/state/files/ProjectFiles.ts',
        'src/toolkit/workspace/state/files/ProjectRoot.ts',
        'src/toolkit/workspace/host/composition/WorkspaceServices.ts',
      ]),
    ],
    [
      'ProjectFiles.ts',
      new Set([
        'src/toolkit/workspace/state/entities/transactions/EntityChange.ts',
        'src/toolkit/workspace/state/entities/transactions/WorkspaceMaintenance.ts',
        'src/toolkit/workspace/state/entities/ProjectEntities.ts',
        'src/toolkit/workspace/host/composition/WorkspaceServices.ts',
      ]),
    ],
  ])
  // 用户要求逐点登记原生写权限：工程 IO、用户配置安装、工作区外暂存和独立站点构建。
  private static readonly fileWriters: ReadonlySet<string> = new Set([
    'src/toolkit/workspace/state/files/PlatformFiles.ts',
    'src/frontend/host/ConfigurationEditor.ts',
    'src/frontend/host/OneClickSetup.ts',
    'src/toolkit/assets/delivery/candidate_lifecycle/candidates/AssetCandidates.ts',
    'src/preview/build/SiteFiles.ts',
    'src/preview/build/assets.ts',
  ])

  private static readonly repeatedSchema: Rule = {
    all: [
      {
        any: [
          { pattern: 'z.object($$$FIELDS)' },
          { pattern: 'z.strictObject($$$FIELDS)' },
          { pattern: 'z.looseObject($$$FIELDS)' },
        ],
      },
      {
        any: [
          {
            inside: {
              any: [
                { kind: 'for_statement' },
                { kind: 'for_in_statement' },
                { kind: 'while_statement' },
                { kind: 'do_statement' },
              ],
              field: 'body',
              stopBy: 'end',
            },
          },
          {
            inside: {
              all: [
                { kind: 'method_definition', has: { field: 'name', pattern: '$METHOD' } },
                {
                  inside: {
                    kind: 'class_declaration',
                    has: { field: 'name', pattern: '$OWNER' },
                    stopBy: 'end',
                  },
                },
                {
                  has: {
                    any: [
                      { pattern: '$OWNER.$METHOD($$$ARGS)' },
                      { pattern: 'this.$METHOD($$$ARGS)' },
                    ],
                    stopBy: 'end',
                  },
                },
              ],
              stopBy: 'end',
            },
          },
          {
            inside: {
              all: [
                {
                  kind: 'variable_declarator',
                  has: {
                    field: 'value',
                    any: [{ kind: 'arrow_function' }, { kind: 'function_expression' }],
                  },
                },
                { has: { field: 'name', pattern: '$FUNCTION' } },
                { has: { pattern: '$FUNCTION($$$ARGS)', stopBy: 'end' } },
              ],
              stopBy: 'end',
            },
          },
        ],
      },
    ],
  }

  /**
   * @anchor structural-rules
   * @anchor runtime-validation
   */
  public static check(sourceFile: ts.SourceFile, implementation: boolean = true): string[] {
    const relativePath: string = sourceFile.fileName
    const root: SgNode = parse(
      relativePath.endsWith('.tsx') ? Lang.Tsx : Lang.TypeScript,
      sourceFile.text,
    ).root()
    const violations: string[] = root
      .findAll({ rule: StructuralRules.repeatedSchema })
      .map(
        (node: SgNode): string =>
          `${relativePath}:${String(node.range().start.line + 1)}: reuse-object-schema 循环和直接递归中复用 Zod 对象 schema，将构造提到重复执行范围之外。`,
      )
    if (!implementation) return violations
    const rules: FormatRule[] = [
      {
        id: 'validate-json-input',
        rule: {
          pattern: 'JSON.parse($$$ARGS)',
          not: {
            inside: {
              any: [
                { pattern: '$SCHEMA.parse($$$MORE)' },
                { pattern: '$SCHEMA.safeParse($$$MORE)' },
              ],
              stopBy: 'end',
            },
          },
        },
        message: 'JSON.parse 结果必须直接经 schema parse 校验。',
      },
      {
        id: 'named-schema',
        rule: {
          any: [{ pattern: 'z.object($$$FIELDS)' }, { pattern: 'z.strictObject($$$FIELDS)' }],
          not: {
            inside: {
              any: [
                {
                  kind: 'variable_declarator',
                  has: { field: 'type', kind: 'type_annotation', stopBy: 'neighbor' },
                },
                {
                  kind: 'public_field_definition',
                  has: { field: 'type', kind: 'type_annotation', stopBy: 'neighbor' },
                },
              ],
              stopBy: 'end',
            },
          },
        },
        message: '对象 schema 必须挂在显式注解的声明上，对象结构必须落到具名契约。',
      },
    ]
    const exemptableRules: FormatRule[] = [
      {
        id: 'no-regex-literal',
        rule: { kind: 'regex' },
        message: '禁止正则字面量；结构化解析优先，外部单行格式校验经 @format-exempt 登记。',
      },
      {
        id: 'no-regex-constructor',
        rule: {
          any: [{ pattern: 'RegExp($$$ARGS)' }, { pattern: 'new RegExp($$$ARGS)' }],
        },
        message: '禁止构造正则匹配器；结构化解析优先，确需正则经 @format-exempt 登记。',
      },
    ]
    for (const rule of rules) {
      for (const node of root.findAll({ rule: rule.rule })) {
        violations.push(
          `${relativePath}:${String(node.range().start.line + 1)}: ${rule.id} ${rule.message}`,
        )
      }
    }
    const formatExemptRanges: readonly ReviewRange[] = StructuralRules.exemptRanges(
      sourceFile,
      StaticExemptionTag.Format,
    )
    const passthroughExemptRanges: readonly ReviewRange[] = StructuralRules.exemptRanges(
      sourceFile,
      StaticExemptionTag.Passthrough,
    )
    for (const rule of exemptableRules) {
      for (const node of root.findAll({ rule: rule.rule })) {
        if (
          formatExemptRanges.some(
            (range: ReviewRange): boolean =>
              node.range().start.index >= range.start && node.range().start.index < range.end,
          )
        ) {
          continue
        }
        violations.push(
          `${relativePath}:${String(node.range().start.line + 1)}: ${rule.id} ${rule.message}`,
        )
      }
    }
    violations.push(
      ...StructuralRules.semanticViolations(sourceFile, relativePath, passthroughExemptRanges),
    )
    return violations
  }

  /** @anchor carrier-structure-authority */
  private static carrierAuthorityViolations(
    relativePath: string,
    report: (node: ts.Node, message: string) => void,
  ): (node: ts.Node) => void {
    const sink: string = 'src/toolkit/workspace/state/entities/transactions/EntityOperations.ts'
    const indexReaders: ReadonlySet<string> = new Set([
      'src/toolkit/project/CarrierStructure.ts',
      'src/toolkit/workspace/state/entities/sources/LogicalEntitySources.ts',
    ])
    return (node: ts.Node): void => {
      if (!relativePath.startsWith('src/')) return
      if (ts.isIdentifier(node) && node.text === 'CreateDevice')
        report(node, '零件成员由载体结构操作声明。')
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        (node.moduleSpecifier.text === '@quillkit/host/project-model/carrier-index' ||
          node.moduleSpecifier.text.endsWith('/CarrierIndex.ts')) &&
        !indexReaders.has(relativePath)
      )
        report(node, '载体索引解析只由结构编解码与实体读取消费。')
      if (
        ts.isPropertyAccessExpression(node) &&
        ['carrierIndex', 'indexRelativePath'].includes(node.name.text) &&
        ![
          sink,
          'src/toolkit/workspace/state/entities/sources/LogicalEntitySources.ts',
          'src/toolkit/workspace/state/entities/ProjectEntities.ts',
          'src/toolkit/project/LogicalEntities.ts',
        ].includes(relativePath)
      )
        report(node, '载体索引路径由逻辑实体读取与结构写入持有。')
      if (
        ts.isCallExpression(node) &&
        StructuralRules.outsideCarrierIndexSink(node, relativePath === sink)
      )
        report(node, '载体索引由结构操作的原生输出统一写入。')
    }
  }

  private static outsideCarrierIndexSink(call: ts.CallExpression, materializer: boolean): boolean {
    const action: ts.Expression = call.expression
    if (!ts.isPropertyAccessExpression(action) || !['write', 'create'].includes(action.name.text))
      return false
    const target: Option.Option<ts.Expression> = Option.fromUndefinedOr(call.arguments[0])
    if (!Option.exists(target, StructuralRules.isCarrierIndexDestination)) return false
    if (!materializer) return true
    const expected: string = action.name.text === 'write' ? 'updateCarrier' : 'createCarrier'
    let owner: ts.Node = call.parent
    while (!ts.isMethodDeclaration(owner) && !ts.isSourceFile(owner)) owner = owner.parent
    return (
      !ts.isMethodDeclaration(owner) || !ts.isIdentifier(owner.name) || owner.name.text !== expected
    )
  }

  private static isCarrierIndexDestination(this: void, target: ts.Expression): boolean {
    if (ts.isPropertyAccessExpression(target)) return target.name.text === 'indexRelativePath'
    if (ts.isIdentifier(target)) return target.text === 'indexRelativePath'
    return (
      ts.isCallExpression(target) &&
      ts.isPropertyAccessExpression(target.expression) &&
      target.expression.name.text === 'carrierIndex'
    )
  }

  private static pathKnowledgeViolations(
    sourceFile: ts.SourceFile,
    report: (node: ts.Node, message: string) => void,
  ): (node: ts.Node) => void {
    const relativePath: string = sourceFile.fileName
    const fixedNames: ReadonlySet<string> = new Set([
      'device.json',
      'vars.json',
      'list.json',
      'mech.json',
      'map.json',
    ])
    return (node: ts.Node): void => {
      if (
        !relativePath.startsWith('src/toolkit/') ||
        relativePath.endsWith('LogicalEntityPaths.ts')
      )
        return
      if (ts.isCallExpression(node)) {
        const callee: string = node.expression.getText(sourceFile)
        if (
          (callee === 'posix.join' || callee === 'join') &&
          node.arguments.some(
            (argument: ts.Expression): boolean =>
              ts.isStringLiteralLike(argument) && fixedNames.has(argument.text),
          )
        )
          report(node, '实体固定文件名必须经 LogicalEntityPaths 生成，禁止在业务层拼接。')
        if (
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === 'endsWith' &&
          node.arguments.length === 1
        ) {
          const argument: Option.Option<ts.Expression> = Option.fromUndefinedOr(node.arguments[0])
          if (
            Option.isSome(argument) &&
            ts.isStringLiteralLike(argument.value) &&
            ['.guid', '.code'].includes(argument.value.text)
          )
            report(node, '实体扩展名判定必须经 LogicalEntityPaths，禁止复制路径语义。')
        }
      }
      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
        ts.isStringLiteralLike(node.right) &&
        ['.guid', '.code'].includes(node.right.text)
      )
        report(node, '实体派生路径必须经 LogicalEntityPaths 生成，禁止复制路径公式。')
    }
  }

  /**
   * @anchor forward-shell-usage
   * @anchor kv-type-contract
   * @anchor cache-lifecycle-lint
   */
  private static semanticViolations(
    sourceFile: ts.SourceFile,
    relativePath: string,
    passthroughExemptRanges: readonly ReviewRange[],
  ): string[] {
    const businessWasmMessage: string =
      '业务计算只保留 TypeScript 实现，禁止恢复 AssemblyScript、ToolkitKernel 或 toolkitWasm 双路径。'
    const contractMembers: Set<string> = new Set<string>()
    const methods: ts.MethodDeclaration[] = []
    const report: (node: ts.Node, id: string, message: string) => void = (
      node: ts.Node,
      id: string,
      message: string,
    ): void => {
      violations.push(
        `${relativePath}:${String(sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile, true)).line + 1)}: ${id} ${message}`,
      )
    }
    const violations: string[] = []
    const aliases: Map<string, ts.TypeNode> = new Map()
    for (const statement of sourceFile.statements) {
      if (ts.isTypeAliasDeclaration(statement)) aliases.set(statement.name.text, statement.type)
    }
    const byteTypes: ReadonlySet<string> = new Set([
      'Uint8Array',
      'Uint8ClampedArray',
      'Buffer',
      'ArrayBuffer',
      'SharedArrayBuffer',
      'EncodedEntityFile',
      'FileNode',
    ])
    const containers: ReadonlySet<string> = new Set([
      'Map',
      'ReadonlyMap',
      'WeakMap',
      'Cache',
      'Record',
      'Array',
      'ReadonlyArray',
    ])
    const isFileContentCache: (declaration: ts.Node) => boolean = (
      declaration: ts.Node,
    ): boolean => {
      const visited: Set<ts.Node> = new Set()
      const contained: Set<ts.Node> = new Set()
      const visit: (node: ts.Node, nested: boolean) => boolean = (
        node: ts.Node,
        nested: boolean,
      ): boolean => {
        const seen: Set<ts.Node> = nested ? contained : visited
        if (seen.has(node)) return false
        seen.add(node)
        let collection: boolean = nested || ts.isArrayTypeNode(node)
        if (ts.isTypeReferenceNode(node) || ts.isNewExpression(node)) {
          const name: ts.Node = ts.isTypeReferenceNode(node) ? node.typeName : node.expression
          const id: string = ts.isQualifiedName(name)
            ? name.right.text
            : ts.isIdentifier(name)
              ? name.text
              : ''
          if (collection && byteTypes.has(id)) return true
          collection = collection || containers.has(id)
          const alias: Option.Option<ts.TypeNode> = Option.fromUndefinedOr(aliases.get(id))
          if (Option.isSome(alias) && visit(alias.value, collection)) return true
        }
        return ts.forEachChild(node, (child: ts.Node): boolean => visit(child, collection)) === true
      }
      return visit(declaration, false)
    }
    const cacheConstructors: ReadonlySet<string> = TypeScriptSource.localImportNames(
      sourceFile,
      'lru-cache',
      ['LRUCache'],
    )
    const cacheCall: (node: ts.CallExpression) => boolean = (node: ts.CallExpression): boolean => {
      if (!ts.isPropertyAccessExpression(node.expression)) return false
      if (!ts.isIdentifier(node.expression.expression)) return false
      return (
        (node.expression.expression.text === 'Cache' &&
          ['make', 'makeWith'].includes(node.expression.name.text)) ||
        (node.expression.expression.text === 'Effect' && node.expression.name.text === 'cached')
      )
    }
    const cacheTags: (node: ts.Node) => ReadonlyMap<string, string> = (
      node: ts.Node,
    ): ReadonlyMap<string, string> => {
      let owner: ts.Node = node
      while (!ts.isStatement(owner) && !ts.isPropertyAssignment(owner) && !ts.isSourceFile(owner))
        owner = owner.parent
      const tags: Map<string, string> = new Map()
      for (const tag of ts.getJSDocTags(owner)) {
        if (typeof tag.comment === 'string' && tag.comment.length > 0)
          tags.set(tag.tagName.text, tag.comment)
      }
      return tags
    }
    const managedFactory: (node: ts.Node) => boolean = (node: ts.Node): boolean => {
      for (
        let current: ts.Node = node.parent;
        !ts.isSourceFile(current);
        current = current.parent
      ) {
        if (!ts.isMethodDeclaration(current)) continue
        const name: string = ts.isIdentifier(current.name) ? current.name.text : ''
        const isStatic: boolean =
          current.modifiers?.some(
            (modifier: ts.ModifierLike): boolean => modifier.kind === ts.SyntaxKind.StaticKeyword,
          ) === true
        if (!isStatic || !ts.isClassDeclaration(current.parent)) return false
        if (current.parent.name === undefined) return false
        const owner: string = current.parent.name.text
        return (
          cacheTags(node).get('cache-owner') === owner + '.' + name &&
          current.parent.members.some((member: ts.ClassElement): boolean =>
            TypeScriptSource.ownsDisposal(member),
          )
        )
      }
      return false
    }
    const reportWasmPackage: (specifier: ts.Node, reportNode: ts.Node) => void = (
      specifier: ts.Node,
      reportNode: ts.Node,
    ): void => {
      if (
        ts.isStringLiteral(specifier) &&
        (specifier.text === StructuralRules.businessWasmPackage ||
          specifier.text.startsWith(StructuralRules.businessWasmPackage + '/'))
      )
        report(reportNode, 'no-business-wasm', businessWasmMessage)
    }
    const wasmViolations: (node: ts.Node) => void = (node: ts.Node): void => {
      // 用户明确要求业务 Wasm 编译链不得重新进入源码、构建或运行时选择器。
      if (ts.isImportDeclaration(node))
        reportWasmPackage(node.moduleSpecifier, node.moduleSpecifier)
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const specifier: Option.Option<ts.Expression> = Option.fromUndefinedOr(node.arguments[0])
        if (Option.isSome(specifier)) reportWasmPackage(specifier.value, specifier.value)
      }
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
        reportWasmPackage(node.argument.literal, node.argument)
      if (
        ts.isPropertyAccessExpression(node) &&
        ts.isMetaProperty(node.expression) &&
        node.expression.getText(sourceFile) === 'import.meta' &&
        node.name.text.startsWith('toolkitWasm')
      )
        report(node, 'no-business-wasm', businessWasmMessage)
      if (
        ts.isStringLiteralLike(node) &&
        (node.text.endsWith('/' + BusinessWasmArtifact.Module) ||
          node.text.endsWith('/' + BusinessWasmArtifact.Binary) ||
          node.text === BusinessWasmArtifact.Module.valueOf() ||
          node.text === BusinessWasmArtifact.Binary.valueOf()) &&
        !ts.isEnumMember(node.parent) &&
        !(
          ts.isCallExpression(node.parent) &&
          ts.isPropertyAccessExpression(node.parent.expression) &&
          node.parent.expression.name.text === 'endsWith'
        )
      )
        report(node, 'no-business-wasm', businessWasmMessage)
    }
    const cacheViolations: (node: ts.Node) => void = (node: ts.Node): void => {
      if (
        (ts.isCallExpression(node) && cacheCall(node)) ||
        (ts.isNewExpression(node) &&
          ts.isIdentifier(node.expression) &&
          cacheConstructors.has(node.expression.text))
      ) {
        const tags: ReadonlyMap<string, string> = cacheTags(node)
        const scope: Option.Option<string> = Option.fromUndefinedOr(tags.get('cache-lifecycle'))
        const persistent: boolean =
          ts.isNewExpression(node) ||
          (ts.isPropertyAccessExpression(node.expression) &&
            ts.isIdentifier(node.expression.expression) &&
            node.expression.expression.text === 'Cache')
        if (
          !tags.has('cache-owner') ||
          !tags.has('cache-eviction') ||
          Option.isNone(scope) ||
          (persistent &&
            !['process', 'component', 'workspace', 'workspace-file-generation'].includes(
              scope.value,
            )) ||
          (persistent && !managedFactory(node)) ||
          (!persistent && scope.value !== 'request')
        )
          report(
            node,
            'cache-lifecycle',
            '每处缓存须在所属声明登记 @cache-lifecycle、@cache-owner 和 @cache-eviction。持久缓存由受管工厂创建，请求缓存随请求释放。',
          )
      }
    }
    const collectContracts: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isInterfaceDeclaration(node) || ts.isTypeLiteralNode(node)) {
        for (const member of node.members) {
          const name: Option.Option<ts.DeclarationName> = Option.fromUndefinedOr(member.name)
          if (Option.isSome(name) && ts.isIdentifier(name.value))
            contractMembers.add(name.value.text)
        }
      }
      if (ts.isMethodDeclaration(node)) {
        methods.push(node)
      }
    }
    const boundaryTags: ReadonlySet<string> = new Set([
      StaticExemptionTag.ExternalInput,
      StaticExemptionTag.ModulePath,
    ])
    const registeredTags: z.ZodType<StaticExemptionTag> = z.enum(StaticExemptionTag)
    const baselineTypes: Set<string> = new Set(['EntityBaseline'])
    const generationFields: ReadonlySet<string> = new Set([
      'generation',
      'fileGeneration',
      'revision',
      'baseline',
      'snapshot',
    ])
    const generationValue: (value: ts.Expression) => boolean = (value: ts.Expression): boolean => {
      if (ts.isParenthesizedExpression(value)) return generationValue(value.expression)
      if (ts.isPropertyAccessExpression(value)) return generationFields.has(value.name.text)
      return ts.isIdentifier(value) && generationFields.has(value.text)
    }
    for (const statement of sourceFile.statements) {
      if (!ts.isImportDeclaration(statement)) continue
      for (const binding of TypeScriptSource.namedImports(statement)) {
        if (binding.propertyName?.text === 'EntityBaseline') baselineTypes.add(binding.name.text)
      }
    }
    const reportFor: (rule: string) => (node: ts.Node, message: string) => void =
      (rule: string): ((node: ts.Node, message: string) => void) =>
      (node: ts.Node, message: string): void => {
        report(node, rule, message)
      }
    const checkPath: (node: ts.Node) => void = StructuralRules.pathKnowledgeViolations(
      sourceFile,
      reportFor('entity-paths'),
    )
    const checkCarrier: (node: ts.Node) => void = StructuralRules.carrierAuthorityViolations(
      relativePath,
      reportFor('carrier-ownership'),
    )
    const collect: (node: ts.Node) => void = (node: ts.Node): void => {
      if (
        relativePath.startsWith('src/') &&
        (ts.isYieldExpression(node) ||
          ((ts.isMethodDeclaration(node) ||
            ts.isFunctionDeclaration(node) ||
            ts.isFunctionExpression(node)) &&
            node.asteriskToken !== undefined))
      )
        report(node, 'no-generators', '产品实现禁止生成器和 yield，使用显式类型的对象方法。')
      if (
        relativePath.startsWith('src/toolkit/workspace/delivery/') ||
        relativePath.startsWith('src/pi_plugin/') ||
        relativePath.startsWith('src/mcp/') ||
        relativePath.startsWith('src/frontend/')
      ) {
        const check: boolean =
          ts.isBinaryExpression(node) &&
          [
            ts.SyntaxKind.EqualsEqualsToken,
            ts.SyntaxKind.EqualsEqualsEqualsToken,
            ts.SyntaxKind.ExclamationEqualsToken,
            ts.SyntaxKind.ExclamationEqualsEqualsToken,
          ].includes(node.operatorToken.kind)
        if (
          check &&
          ts.isBinaryExpression(node) &&
          (generationValue(node.left) || generationValue(node.right))
        )
          report(
            node,
            'revision-ownership',
            '文件代由作用域和发布流程管理，消费层禁止比较基准、修订或代号。',
          )
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          ((ts.isIdentifier(node.expression.expression) &&
            baselineTypes.has(node.expression.expression.text) &&
            ['equals', 'requireMatch'].includes(node.expression.name.text)) ||
            (['contains', 'equals', 'is'].includes(node.expression.name.text) &&
              node.arguments.some(generationValue)))
        )
          report(node, 'revision-ownership', '消费层不得自行核验文件代。')
        if (
          ts.isCallExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === 'isDeepStrictEqual' &&
          node.arguments.some(generationValue)
        )
          report(node, 'revision-ownership', '消费层不得自行深比较文件代。')
      }
      for (const tag of ts.getJSDocTags(node)) {
        const name: string = tag.tagName.text
        if (name.endsWith('-exempt') && !registeredTags.safeParse(name).success)
          report(tag, 'registered-exemption', '静态检查豁免标签必须在 StaticExemptionTag 登记。')
        if (
          boundaryTags.has(name) &&
          (Option.isNone(Option.fromUndefinedOr(tag.comment)) || !ts.isFunctionLike(node))
        )
          report(tag, 'registered-exemption', '外部输入豁免应标记到具体边界声明并说明输入来源。')
      }
      if (relativePath.startsWith('src/') && ts.isStringLiteralLike(node)) {
        const parent: ts.Node = node.parent
        const loading: boolean =
          ts.isImportDeclaration(parent) ||
          ts.isExportDeclaration(parent) ||
          ts.isExternalModuleReference(parent) ||
          (ts.isLiteralTypeNode(parent) && ts.isImportTypeNode(parent.parent)) ||
          (ts.isCallExpression(parent) &&
            parent.arguments[0] === node &&
            (parent.expression.kind === ts.SyntaxKind.ImportKeyword ||
              (ts.isIdentifier(parent.expression) && parent.expression.text === 'require') ||
              (ts.isPropertyAccessExpression(parent.expression) &&
                ['getBuiltinModule', 'require'].includes(parent.expression.name.text))))
        if (loading) {
          const composition: boolean = relativePath.startsWith(
            'src/toolkit/workspace/host/composition/',
          )
          if (node.text.startsWith('@nestjs/') && !composition)
            report(
              node,
              'service-boundary',
              'NestJS 只在工作区组合根组装服务，业务依赖由构造器声明。',
            )
          if (
            node.text === '@nestjs/core' &&
            relativePath !== 'src/toolkit/workspace/host/composition/WorkspaceServices.ts'
          )
            report(node, 'service-boundary', '工作区应用上下文只允许由 Nest 模块组合根创建。')
          if (
            [
              'effect/Context',
              'effect/Layer',
              'effect/ManagedRuntime',
              '@effect/platform-node',
              '@effect/platform-node/NodeFileSystem',
              'effect/FileSystem',
            ].includes(node.text)
          )
            report(node, 'service-boundary', '工作区由 NestJS 唯一装配，禁止另建容器或文件系统。')
          const owners: Option.Option<ReadonlySet<string>> = Option.fromUndefinedOr(
            StructuralRules.diskOwners.get(posix.basename(node.text)),
          )
          if (Option.isSome(owners) && !owners.value.has(relativePath))
            report(node, 'file-tree-ownership', '该层只能消费已发布的文件树，禁止取得磁盘服务。')
          if (
            node.text.startsWith('effect/') &&
            !StructuralRules.effectValues.has(node.text.slice('effect/'.length))
          )
            report(
              node,
              'service-boundary',
              '产品代码只允许 Effect 的纯数据类型和集合操作，异步执行使用原生 Promise。',
            )
          if (node.text === 'effect') {
            const bindings:
              ts.ImportClause['namedBindings'] | ts.ExportDeclaration['exportClause'] =
              ts.isImportDeclaration(parent)
                ? parent.importClause?.namedBindings
                : ts.isExportDeclaration(parent)
                  ? parent.exportClause
                  : undefined
            if (
              bindings === undefined ||
              !(ts.isNamedImports(bindings) || ts.isNamedExports(bindings))
            ) {
              report(
                node,
                'service-boundary',
                'Effect 仅允许显式具名导入，禁止动态加载或整包导出。',
              )
            } else {
              for (const binding of bindings.elements) {
                const name: string = TypeScriptSource.importedName(binding)
                if (name === 'FileSystem')
                  report(binding, 'filesystem-boundary', '禁止另建文件系统服务。')
                if (!StructuralRules.effectValues.has(name))
                  report(
                    binding,
                    'service-boundary',
                    '产品服务由 NestJS 管理，禁止 Effect 运行时、容器、队列和缓存旁路。',
                  )
              }
            }
          }
          if (
            !StructuralRules.fileWriters.has(relativePath) &&
            ['fs', 'node:fs', 'fs/promises', 'node:fs/promises', 'write-file-atomic'].includes(
              node.text,
            )
          ) {
            const imported: Option.Option<ts.ImportClause> = ts.isImportDeclaration(parent)
              ? Option.fromUndefinedOr(parent.importClause)
              : Option.none()
            if (
              Option.isNone(imported) ||
              (imported.value.phaseModifier !== ts.SyntaxKind.TypeKeyword &&
                (imported.value.name !== undefined ||
                  imported.value.namedBindings === undefined ||
                  !ts.isNamedImports(imported.value.namedBindings) ||
                  imported.value.namedBindings.elements.some(
                    (binding: ts.ImportSpecifier): boolean => {
                      if (binding.isTypeOnly) return false
                      const name: string = TypeScriptSource.importedName(binding)
                      return relativePath.startsWith('src/toolkit/workspace/')
                        ? StructuralRules.workspaceReaders.get(relativePath) !== name
                        : !['readFile', 'realpath', 'lstat', 'readdir', 'stat'].includes(name)
                    },
                  )))
            )
              report(
                node,
                'filesystem-boundary',
                '工程 IO 仅向登记边界开放，业务读取稳定树并通过实体事务提交。',
              )
          }
        }
      }
      if (
        relativePath.startsWith('src/toolkit/workspace/') &&
        relativePath !== 'src/toolkit/workspace/state/files/ProjectFileTree.ts' &&
        (ts.isPropertyDeclaration(node) ||
          (ts.isParameter(node) && ts.isParameterPropertyDeclaration(node, node.parent)) ||
          (ts.isVariableDeclaration(node) &&
            ts.isVariableDeclarationList(node.parent) &&
            ts.isVariableStatement(node.parent.parent) &&
            ts.isSourceFile(node.parent.parent.parent))) &&
        isFileContentCache(node)
      )
        report(node, 'file-tree-ownership', '工作区正文只由稳定文件树持有。')
      checkPath(node)
      checkCarrier(node)
      wasmViolations(node)
      cacheViolations(node)
      collectContracts(node)
      ts.forEachChild(node, collect)
    }
    collect(sourceFile)
    for (const method of methods) {
      if (!ts.isIdentifier(method.name)) {
        continue
      }
      const name: string = method.name.text
      const declaredModifiers: Option.Option<ts.NodeArray<ts.ModifierLike>> =
        Option.fromUndefinedOr(method.modifiers)
      const override: boolean =
        Option.exists(declaredModifiers, (modifiers: ts.NodeArray<ts.ModifierLike>): boolean =>
          modifiers.some(
            (modifier: ts.ModifierLike): boolean => modifier.kind === ts.SyntaxKind.OverrideKeyword,
          ),
        ) || contractMembers.has(name)
      if (override) {
        continue
      }
      const body: Option.Option<readonly ts.Statement[]> = Option.map(
        Option.fromNullishOr(method.body),
        (block: ts.Block): readonly ts.Statement[] => block.statements,
      )
      const single: Option.Option<ts.Statement> = Option.flatMap(
        body,
        (statements: readonly ts.Statement[]): Option.Option<ts.Statement> =>
          statements.length === 1 ? Option.fromNullishOr(statements[0]) : Option.none(),
      )
      const forwarded: boolean = Option.exists(
        Option.flatMap(single, (statement: ts.Statement): Option.Option<ts.Expression> =>
          ts.isReturnStatement(statement)
            ? Option.fromNullishOr(statement.expression)
            : ts.isExpressionStatement(statement)
              ? Option.some(statement.expression)
              : Option.none(),
        ),
        (expression: ts.Expression): boolean =>
          StructuralRules.isPassthroughForward(expression, method) &&
          !passthroughExemptRanges.some((range: ReviewRange): boolean => {
            const start: number = method.getStart(sourceFile, true)
            return start >= range.start && start < range.end
          }),
      )
      if (forwarded) {
        report(
          method,
          'no-passthrough-method',
          '纯转发壳必须消除：零加工转发没有承载行为；确需保留时使用方法级 @passthrough-exempt 理由标签。',
        )
      }
    }
    return violations
  }

  private static isPassthroughForward(
    expression: ts.Expression,
    method: ts.MethodDeclaration,
  ): boolean {
    let call: ts.Expression = expression
    while (ts.isAwaitExpression(call) || ts.isParenthesizedExpression(call)) {
      call = call.expression
    }
    if (
      !ts.isCallExpression(call) ||
      !ts.isPropertyAccessExpression(call.expression) ||
      !StructuralRules.isPlainReceiver(call.expression.expression)
    ) {
      return false
    }
    const parameterNames: ReadonlySet<string> = new Set<string>(
      method.parameters
        .map((parameter: ts.ParameterDeclaration): string =>
          ts.isIdentifier(parameter.name) ? parameter.name.text : '',
        )
        .filter((parameterName: string): boolean => parameterName !== ''),
    )
    return (
      call.arguments.length === method.parameters.length &&
      call.arguments.every(
        (argument: ts.Expression): boolean =>
          ts.isIdentifier(argument) && parameterNames.has(argument.text),
      )
    )
  }

  private static isPlainReceiver(receiver: ts.Expression): boolean {
    if (ts.isParenthesizedExpression(receiver) || ts.isPropertyAccessExpression(receiver)) {
      return StructuralRules.isPlainReceiver(receiver.expression)
    }
    return ts.isIdentifier(receiver) || receiver.kind === ts.SyntaxKind.ThisKeyword
  }

  public static checkBusinessWasmConfiguration(
    scripts: Readonly<Record<string, string>>,
    devDependencies: Readonly<Record<string, string>>,
  ): readonly string[] {
    const violations: string[] = []
    if (
      Option.isSome(
        EffectRecord.get<string, string>(devDependencies, StructuralRules.businessWasmPackage),
      )
    )
      violations.push('package.json: 禁止声明 AssemblyScript 业务编译依赖')
    if (
      Option.isSome(
        EffectRecord.get<string, string>(scripts, 'check:' + StructuralRules.businessWasmPackage),
      )
    )
      violations.push('package.json: 禁止恢复 AssemblyScript 编译脚本')
    return violations
  }

  private static isDocHost(node: ts.Node): boolean {
    return (
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isMethodSignature(node) ||
      ts.isConstructorDeclaration(node) ||
      ((ts.isMethodDeclaration(node) ||
        ts.isGetAccessorDeclaration(node) ||
        ts.isSetAccessorDeclaration(node)) &&
        !ts.isObjectLiteralExpression(node.parent)) ||
      (ts.isFunctionDeclaration(node) && ts.isSourceFile(node.parent))
    )
  }

  /** @anchor format-exemption */
  public static exemptRanges(sourceFile: ts.SourceFile, tagName: string): readonly ReviewRange[] {
    const ranges: ReviewRange[] = []
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (
        StructuralRules.isDocHost(node) &&
        ts
          .getJSDocTags(node)
          .some(
            (tag: ts.JSDocTag): boolean =>
              tag.tagName.text === tagName && Option.isSome(Option.fromUndefinedOr(tag.comment)),
          )
      ) {
        ranges.push({ start: node.getStart(sourceFile, true), end: node.end })
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
    return ranges
  }
}

export class RegexConfigurationRules {
  private constructor() {}

  public static readonly lintTestRegex: ESLintRule.RuleModule = {
    create(context: ESLintRule.RuleContext): ESLintRule.RuleListener {
      const { Property: _configuration, ...syntax }: ESLintRule.RuleListener =
        RegexConfigurationRules.lintRegex.create(context)
      return syntax
    },
  }

  /** @anchor format-exemption */
  public static readonly lintRegex: ESLintRule.RuleModule = {
    create(context: ESLintRule.RuleContext): ESLintRule.RuleListener {
      return {
        'Program:exit'(): void {
          const tracker: ReferenceTracker = new ReferenceTracker(
            context.sourceCode.getScope(context.sourceCode.ast),
          )
          for (const reference of tracker.iterateGlobalReferences({
            RegExp: { [READ]: true },
          })) {
            context.report({ node: reference.node, message: '正则必须逐处说明豁免理由。' })
          }
        },
        Literal(node: ESLintRule.Node): void {
          if (node.type === 'Literal' && node.value instanceof RegExp) {
            context.report({ node, message: '正则必须逐处说明豁免理由。' })
          }
        },
        Property(node: ESLintRule.Node): void {
          if (node.type !== 'Property' || node.parent.type !== 'ObjectExpression') return
          const scope: Scope.Scope = context.sourceCode.getScope(node)
          const key: ReturnType<typeof getPropertyName> = getPropertyName(node, scope)
          const value: z.ZodSafeParseResult<string> = z
            .string()
            .safeParse(getStaticValue(node.value, scope)?.value)
          if (
            value.success &&
            (key === 'regex' ||
              (key === 'selector' &&
                RegexConfigurationRules.selectorUsesRegex(esquery.parse(value.data))))
          ) {
            context.report({ node, message: 'Lint 配置使用正则必须逐处说明豁免理由。' })
          }
        },
      }
    },
  }

  private static selectorUsesRegex(this: void, selector: esquery.Selector): boolean {
    if (
      selector.type === 'compound' ||
      selector.type === 'not' ||
      selector.type === 'matches' ||
      selector.type === 'has'
    )
      return selector.selectors.some(RegexConfigurationRules.selectorUsesRegex)
    if (
      selector.type === 'child' ||
      selector.type === 'descendant' ||
      selector.type === 'adjacent' ||
      selector.type === 'sibling'
    ) {
      return (
        RegexConfigurationRules.selectorUsesRegex(selector.left) ||
        RegexConfigurationRules.selectorUsesRegex(selector.right)
      )
    }
    return selector.type === 'attribute' && selector.value?.type === 'regexp'
  }
}

export class ModuleImportRules {
  private constructor() {}

  public static moduleBoundary(
    packageNames: readonly string[],
    message: string,
  ): ESLintRule.RuleModule {
    return {
      create(context: ESLintRule.RuleContext): ESLintRule.RuleListener {
        return {
          ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression) > *.source, CallExpression[callee.name="require"] > *.arguments'(
            node: ESLintRule.Node,
          ): void {
            const value: Option.Option<string> = Option.fromNullishOr(
              getStringIfConstant(node, context.sourceCode.getScope(node)),
            )
            if (
              Option.isSome(value) &&
              packageNames.some((name: string): boolean =>
                ModuleImportRules.matchesPackage(value.value, name),
              )
            ) {
              context.report({ node, message })
            }
          },
        }
      },
    }
  }

  /** @anchor import-style-contract */
  public static checkImports(
    sourceFile: ts.SourceFile,
    packages: readonly SourcePackage[],
  ): string[] {
    const relativePath: string = sourceFile.fileName
    const ordered: readonly SourcePackage[] = [...packages].sort(
      (left: SourcePackage, right: SourcePackage): number =>
        right.rootRelativePath.length - left.rootRelativePath.length,
    )
    const owner: (candidate: string) => Option.Option<SourcePackage> = (
      candidate: string,
    ): Option.Option<SourcePackage> =>
      Option.fromUndefinedOr(
        ordered.find(
          (entry: SourcePackage): boolean =>
            candidate === entry.rootRelativePath ||
            candidate.startsWith(entry.rootRelativePath + '/'),
        ),
      )
    const sourceOwner: Option.Option<SourcePackage> = owner(relativePath)
    const violations: string[] = []
    const check: (node: ts.Node, specifier: string) => void = (
      node: ts.Node,
      specifier: string,
    ): void => {
      if (Option.isNone(sourceOwner)) return
      if (specifier.startsWith('.')) {
        const targetRelativePath: string = posix.normalize(
          posix.join(posix.dirname(relativePath), specifier),
        )
        const targetOwner: Option.Option<SourcePackage> = owner(targetRelativePath)
        if (
          Option.isSome(targetOwner) &&
          targetOwner.value.rootRelativePath !== sourceOwner.value.rootRelativePath
        )
          violations.push(
            `${relativePath}:${String(sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1)}: package-imports 跨包 import 必须使用目标包 exports：${specifier} -> ${targetOwner.value.name}`,
          )
        return
      }
      const targetOwner: Option.Option<SourcePackage> = Option.fromUndefinedOr(
        ordered.find((entry: SourcePackage): boolean =>
          ModuleImportRules.matchesPackage(specifier, entry.name),
        ),
      )
      if (Option.isNone(targetOwner)) return
      if (targetOwner.value.rootRelativePath === sourceOwner.value.rootRelativePath)
        violations.push(
          `${relativePath}:${String(sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1)}: package-imports 包内 import 必须使用相对路径：${specifier}`,
        )
      else if (!sourceOwner.value.dependencies.includes(targetOwner.value.name))
        violations.push(
          `${relativePath}:${String(sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1)}: package-imports 跨包 import 必须在来源包声明直接依赖：${targetOwner.value.name}`,
        )
    }
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        const specifier: Option.Option<ts.Expression> = Option.fromUndefinedOr(node.moduleSpecifier)
        if (Option.isSome(specifier) && ts.isStringLiteral(specifier.value))
          check(specifier.value, specifier.value.text)
      }
      if (
        ts.isImportTypeNode(node) &&
        ts.isLiteralTypeNode(node.argument) &&
        ts.isStringLiteral(node.argument.literal)
      )
        check(node.argument, node.argument.literal.text)
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const dynamicSpecifier: Option.Option<ts.Expression> = Option.fromUndefinedOr(
          node.arguments[0],
        )
        if (Option.isSome(dynamicSpecifier) && ts.isStringLiteral(dynamicSpecifier.value))
          check(dynamicSpecifier.value, dynamicSpecifier.value.text)
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
    return violations
  }

  private static matchesPackage(specifier: string, name: string): boolean {
    const prefix: string = name.endsWith(':') ? name : name + '/'
    return specifier === name || specifier.startsWith(prefix)
  }
}

export class TestEvidenceRules {
  private constructor() {}

  /** @anchor test-antipattern-gate */
  public static readonly testEvidence: ESLintRule.RuleModule = {
    create(context: ESLintRule.RuleContext): ESLintRule.RuleListener {
      return {
        Program(): void {
          TestEvidenceRules.testQuality(context.sourceCode.text, context.filename, context)
        },
      }
    },
  }

  private static testBindings(
    context: ESLintRule.RuleContext,
  ): ReadonlyMap<number, Scope.Variable> {
    const bindings: Map<number, Scope.Variable> = new Map()
    for (const scope of context.sourceCode.scopeManager.scopes) {
      for (const variable of scope.variables) {
        for (const identifier of [
          ...variable.identifiers,
          ...variable.references.map(
            (reference: Scope.Reference): Scope.Reference['identifier'] => reference.identifier,
          ),
        ]) {
          const offset: Option.Option<number> = Option.fromUndefinedOr(identifier.range?.[0])
          if (Option.isSome(offset)) bindings.set(offset.value, variable)
        }
      }
    }
    return bindings
  }

  private static collectTestReaders(
    sourceFile: ts.SourceFile,
    bindings: ReadonlyMap<number, Scope.Variable>,
    addSourceReaders: (value: Scope.Variable) => void,
    addModule: (value: Scope.Variable) => void,
  ): void {
    for (const statement of sourceFile.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        !['node:fs', 'node:fs/promises'].includes(statement.moduleSpecifier.text)
      )
        continue
      const register: (
        identifier: ts.Identifier,
        add: (variable: Scope.Variable) => void,
      ) => void = (identifier: ts.Identifier, add: (variable: Scope.Variable) => void): void => {
        const variable: Option.Option<Scope.Variable> = Option.fromUndefinedOr(
          bindings.get(identifier.getStart(sourceFile)),
        )
        if (Option.isSome(variable)) add(variable.value)
      }
      const clause: Option.Option<ts.ImportClause> = Option.fromUndefinedOr(statement.importClause)
      if (Option.isNone(clause)) continue
      const named: Option.Option<ts.NamedImportBindings> = Option.fromUndefinedOr(
        clause.value.namedBindings,
      )
      const identifiers: ts.Identifier[] = Option.toArray(Option.fromUndefinedOr(clause.value.name))
      if (Option.isSome(named) && ts.isNamespaceImport(named.value))
        identifiers.push(named.value.name)
      for (const identifier of identifiers) register(identifier, addModule)
      for (const binding of TypeScriptSource.namedImports(statement)) {
        if (['readFile', 'readFileSync'].includes(TypeScriptSource.importedName(binding)))
          register(binding.name, addSourceReaders)
      }
    }
  }

  private static testQuality(
    source: string,
    relativePath: string,
    context: ESLintRule.RuleContext,
  ): void {
    const sourceFile: ts.SourceFile = ts.createSourceFile(
      relativePath,
      source,
      ts.ScriptTarget.Latest,
      true,
    )
    const report: (node: ts.Node, message: string) => void = (
      node: ts.Node,
      message: string,
    ): void => {
      const start: ts.LineAndCharacter = sourceFile.getLineAndCharacterOfPosition(
        node.getStart(sourceFile),
      )
      const end: ts.LineAndCharacter = sourceFile.getLineAndCharacterOfPosition(node.getEnd())
      context.report({
        loc: {
          start: { line: start.line + 1, column: start.character },
          end: { line: end.line + 1, column: end.character },
        },
        message,
      })
    }
    const bindings: ReadonlyMap<number, Scope.Variable> = TestEvidenceRules.testBindings(context)
    const sourceReaders: Set<Scope.Variable> = new Set()
    const modules: Set<Scope.Variable> = new Set()
    TestEvidenceRules.collectTestReaders(
      sourceFile,
      bindings,
      sourceReaders.add.bind(sourceReaders),
      modules.add.bind(modules),
    )
    const sourceVariables: Set<Scope.Variable> = new Set()
    const evidenceVariables: Set<Scope.Variable> = new Set()
    const sourcePathVariables: Set<Scope.Variable> = new Set()
    const hasBinding: (node: ts.Identifier, variables: ReadonlySet<Scope.Variable>) => boolean = (
      node: ts.Identifier,
      variables: ReadonlySet<Scope.Variable>,
    ): boolean =>
      Option.exists(
        Option.fromUndefinedOr(bindings.get(node.getStart(sourceFile))),
        (variable: Scope.Variable): boolean => variables.has(variable),
      )
    const hasSourcePath: (node: ts.Node) => boolean = (node: ts.Node): boolean => {
      if (ts.isStringLiteralLike(node)) {
        const parts: string[] = posix.normalize(node.text).split('/')
        const first: Option.Option<string> = Option.fromUndefinedOr(
          parts.find((part: string): boolean => part !== '..'),
        )
        if (Option.contains(first, 'test')) return false
        return [
          '.ts',
          '.tsx',
          '.cts',
          '.mts',
          '.js',
          '.jsx',
          '.cjs',
          '.cjsx',
          '.mjs',
          '.mjsx',
          '.code',
          '.html',
        ].includes(extname(node.text))
      }
      if (ts.isIdentifier(node)) return hasBinding(node, sourcePathVariables)
      return node.getChildren(sourceFile).some(hasSourcePath)
    }
    const readsSource: (node: ts.Node) => boolean = (node: ts.Node): boolean => {
      if (ts.isIdentifier(node)) return hasBinding(node, sourceVariables)
      if (ts.isAwaitExpression(node) || ts.isParenthesizedExpression(node))
        return readsSource(node.expression)
      if (ts.isPropertyAccessExpression(node)) return readsSource(node.expression)
      if (ts.isElementAccessExpression(node)) return readsSource(node.expression)
      if (!ts.isCallExpression(node)) return false
      if (ts.isIdentifier(node.expression) && hasBinding(node.expression, sourceReaders))
        return Option.exists(Option.fromUndefinedOr(node.arguments[0]), hasSourcePath)
      if (!ts.isPropertyAccessExpression(node.expression)) return false
      const member: string = node.expression.name.text
      if (member === 'readFile' || member === 'readFileSync') {
        const receiver: ts.Expression = node.expression.expression
        const owner: ts.Expression =
          ts.isPropertyAccessExpression(receiver) && receiver.name.text === 'promises'
            ? receiver.expression
            : receiver
        return (
          ts.isIdentifier(owner) &&
          hasBinding(owner, modules) &&
          Option.exists(Option.fromUndefinedOr(node.arguments[0]), hasSourcePath)
        )
      }
      return (
        ['readView', 'readTs', 'readCanvas', 'printFile', 'printNode', 'getText'].includes(
          member,
        ) ||
        (['replace', 'replaceAll', 'slice', 'split', 'trim', 'toString'].includes(member) &&
          readsSource(node.expression.expression))
      )
    }
    const inspectsSource: (node: ts.Node) => boolean = (node: ts.Node): boolean => {
      if (ts.isIdentifier(node)) return hasBinding(node, evidenceVariables)
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        [
          'includes',
          'indexOf',
          'lastIndexOf',
          'search',
          'match',
          'matchAll',
          'startsWith',
          'endsWith',
          'split',
        ].includes(node.expression.name.text) &&
        readsSource(node.expression.expression)
      )
        return true
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'test' &&
        node.arguments.some(readsSource)
      )
        return true
      if (ts.isPropertyAccessExpression(node) || ts.isPrefixUnaryExpression(node))
        return inspectsSource(ts.isPropertyAccessExpression(node) ? node.expression : node.operand)
      if (ts.isParenthesizedExpression(node) || ts.isAwaitExpression(node))
        return inspectsSource(node.expression)
      return (
        ts.isBinaryExpression(node) && (inspectsSource(node.left) || inspectsSource(node.right))
      )
    }
    const checkOperands: (
      node: ts.CallExpression,
      actual: Option.Option<ts.Expression>,
      expected: Option.Option<ts.Expression>,
      substring: boolean,
    ) => void = (
      node: ts.CallExpression,
      actual: Option.Option<ts.Expression>,
      expected: Option.Option<ts.Expression>,
      substring: boolean,
    ): void => {
      if (Option.isNone(actual)) return
      if (inspectsSource(actual.value) || (substring && readsSource(actual.value)))
        report(node, 'TKTEST001 源码子串不能充当行为证据；请验证执行结果或解析后的结构。')
      if (
        Option.isSome(expected) &&
        actual.value.getText(sourceFile) === expected.value.getText(sourceFile)
      )
        report(node, 'TKTEST002 实际值和预期值是同一表达式；预期须独立于被测实现。')
    }
    const bindValue: (node: ts.Node) => void = (node: ts.Node): void => {
      let target: ts.Node
      let value: Option.Option<ts.Expression>
      if (ts.isVariableDeclaration(node)) {
        target = node.name
        value = Option.fromUndefinedOr(node.initializer)
      } else if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken
      ) {
        target = node.left
        value = Option.some(node.right)
      } else return
      if (!ts.isIdentifier(target)) return
      const variable: Option.Option<Scope.Variable> = Option.fromUndefinedOr(
        bindings.get(target.getStart(sourceFile)),
      )
      if (Option.isNone(variable) || Option.isNone(value)) return
      const path: boolean = hasSourcePath(value.value)
      const text: boolean = readsSource(value.value)
      const match: boolean = inspectsSource(value.value)
      if (path) sourcePathVariables.add(variable.value)
      else sourcePathVariables.delete(variable.value)
      if (text) sourceVariables.add(variable.value)
      else sourceVariables.delete(variable.value)
      if (match) evidenceVariables.add(variable.value)
      else evidenceVariables.delete(variable.value)
    }
    const checkExpectation: (node: ts.CallExpression) => void = (node: ts.CallExpression): void => {
      const expression: ts.Expression = node.expression
      if (!ts.isPropertyAccessExpression(expression)) return
      const name: string = expression.name.text
      let receiver: ts.Expression = expression.expression
      while (ts.isPropertyAccessExpression(receiver)) receiver = receiver.expression
      if (
        !ts.isCallExpression(receiver) ||
        !ts.isIdentifier(receiver.expression) ||
        receiver.expression.text !== 'expect'
      )
        return
      const expected: Option.Option<ts.Expression> = Option.fromNullishOr(node.arguments[0])
      const stringMatcher: boolean = Option.exists(
        expected,
        (argument: ts.Expression): boolean =>
          ts.isCallExpression(argument) &&
          ts.isPropertyAccessExpression(argument.expression) &&
          ts.isIdentifier(argument.expression.expression) &&
          argument.expression.expression.text === 'expect' &&
          ['stringContaining', 'stringMatching'].includes(argument.expression.name.text),
      )
      checkOperands(
        node,
        Option.fromNullishOr(receiver.arguments[0]),
        expected,
        stringMatcher || ['toContain', 'toMatch'].includes(name),
      )
    }
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      bindValue(node)
      if (ts.isCallExpression(node)) {
        if (TestEvidenceRules.isAssertion(node.expression)) {
          checkOperands(
            node,
            Option.fromNullishOr(node.arguments[0]),
            Option.fromNullishOr(node.arguments[1]),
            ts.isPropertyAccessExpression(node.expression) &&
              ['match', 'doesNotMatch'].includes(node.expression.name.text),
          )
        }
        checkExpectation(node)
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
  }

  /** @anchor test-antipattern-gate */
  private static isAssertion(node: ts.Expression): boolean {
    if (ts.isIdentifier(node)) return node.text === 'assert'
    return (
      ts.isPropertyAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'assert'
    )
  }
}
