import tseslint from 'typescript-eslint'
import unicorn from 'eslint-plugin-unicorn'
import sonarjs from 'eslint-plugin-sonarjs'
import eslintComments from '@eslint-community/eslint-plugin-eslint-comments'
import { resolve } from 'node:path'
import { defineConfig } from 'eslint/config'
import { Option } from 'effect'
import type { Linter } from 'eslint'
import {
  ModuleImportRules,
  RegexConfigurationRules,
  TestEvidenceRules,
  UnionTypeRules,
} from './StructuralRules.ts'
import { EscapeBoundary } from './EscapeBoundary.ts'
import { BackgroundProcess } from './BackgroundProcess.ts'
import { HashComputation } from './HashComputation.ts'
import { ServiceConstruction } from './ServiceConstruction.ts'
import { TestFileIsolation } from './TestFileIsolation.ts'

interface RestrictedProperty {
  readonly property: string
  readonly message: string
}

interface RestrictedSelector {
  readonly selector: string
  readonly message: string
}

/** @anchor java-style-config */
export class CodebaseConfiguration {
  private static readonly testSupportPatterns: readonly string[] = ['test/{bdd,support}/**/*.ts']
  private static readonly testFileIsolation: Linter.Config = {
    languageOptions: { parser: tseslint.parser },
    plugins: {
      'toolkit-test-files': {
        meta: { name: 'toolkit-test-files', version: '1' },
        rules: { isolation: TestFileIsolation.rule },
      },
    },
    rules: { 'toolkit-test-files/isolation': 'error' },
  }

  private static readonly repositoryFullPath: string = resolve(import.meta.dirname, '../../../..')
  private static readonly restrictedGlobals: readonly string[] = [
    'require',
    'module',
    'exports',
    '__dirname',
    '__filename',
  ]
  private static readonly staticOopGlobals: readonly string[] = [
    ...CodebaseConfiguration.restrictedGlobals,
    'Reflect',
    'Proxy',
    'Function',
  ]

  private constructor() {}

  /** @anchor java-style-config */
  public static create(
    implementationRelativePaths: readonly string[],
    testRelativePaths: readonly string[],
    hashSites: ReadonlyMap<string, readonly string[]> = new Map(),
    typeInformation: Option.Option<Linter.ParserOptions> = Option.none(),
  ): Linter.Config[] {
    const pngRenderBoundary: string = '预览消费快照和持久绘制会话，禁止逐帧调用 PNG 出图入口。'
    const bareErrors: readonly string[] = [
      'Error',
      'AggregateError',
      'EvalError',
      'RangeError',
      'ReferenceError',
      'SyntaxError',
      'TypeError',
      'URIError',
    ]
    const exportedDeclarations: RestrictedSelector = {
      selector:
        'ExportNamedDeclaration:not([declaration.type="ClassDeclaration"]):not([declaration.type="TSInterfaceDeclaration"]):not([declaration.type="TSEnumDeclaration"]):not([declaration.type="TSTypeAliasDeclaration"]):not(:has(VariableDeclarator[id.name="activate"])):not(:has(VariableDeclarator[id.name="deactivate"]))' +
        ':not(:has(VariableDeclarator[id.type="ObjectPattern"][init.name="ComputeWorker"]))',
      message: '直接导出 class、interface、enum 或 type 别名。',
    }
    const standaloneFunction: RestrictedSelector = {
      selector: 'FunctionDeclaration',
      message: '函数行为放入类方法。',
    }
    const typeAssertion: RestrictedSelector = {
      selector: 'TSAsExpression',
      message: '禁止 as 断言；用显式类型、schema 收窄或受检工厂表达。',
    }
    const restrictedSyntax: ['error', ...object[]] = [
      'error',
      typeAssertion,
      {
        selector: 'TSTypePredicate',
        message: '禁止类型谓词 is；类型判断使用 instanceof 或结构化解析。',
      },
      {
        selector: 'Identifier[optional=true]',
        message: '禁止可选形参；缺省语义经 Option 或显式重载表达。',
      },
      {
        selector: 'TSPropertySignature[optional=true], TSMethodSignature[optional=true]',
        message: '禁止可选成员；可空语义经 Option 字段表达。',
      },
      {
        selector: 'TSUndefinedKeyword',
        message: '类型注解禁止 undefined；可空语义经 Option 包装表达。',
      },
      {
        selector:
          'PropertyDefinition[accessibility!="private"][readonly!=true], TSParameterProperty[accessibility!="private"][readonly!=true]',
        message: '可变状态必须私有；对外字段必须只读。',
      },
      {
        selector:
          ':matches(FunctionExpression, ArrowFunctionExpression, TSMethodSignature, TSFunctionType) > Identifier.params > TSTypeAnnotation > TSArrayType',
        message: '数组输入必须使用 readonly 数组。',
      },
      {
        selector:
          ':matches(FunctionExpression, ArrowFunctionExpression, TSMethodSignature, TSFunctionType) > Identifier.params > TSTypeAnnotation > TSTypeReference' +
          CodebaseConfiguration.attributes(['typeName.name'], ['Array', 'Map', 'Set']),
        message: '集合输入必须使用 ReadonlyArray、ReadonlyMap 或 ReadonlySet。',
      },
      {
        selector:
          'Program > :not(ImportDeclaration):not(ClassDeclaration):not(TSInterfaceDeclaration):not(TSEnumDeclaration):not(TSTypeAliasDeclaration):not(ExportNamedDeclaration):not(TSDeclareFunction[id.name="acquireVsCodeApi"]):not(VariableDeclaration:has(VariableDeclarator[id.name="piExtension"] > Identifier > TSTypeAnnotation > TSTypeReference[typeName.name="ExtensionFactory"])):not(ExportDefaultDeclaration[declaration.name="piExtension"])',
        message: '顶层只允许 import、class、interface、enum、type 别名。',
      },
      exportedDeclarations,
      standaloneFunction,
    ]
    const [severity, ...syntaxSelectors]: ['error', ...object[]] = restrictedSyntax
    const staticConversion: object = {
      selector: 'ImportExpression, TSImportType, TSImportEqualsDeclaration',
      message: 'TS 语义层禁止通过动态导入和类型查询绕过 DTO 数据边界。',
    }
    const tsTrivia: readonly string[] = [
      'getLeadingCommentRanges',
      'getTrailingCommentRanges',
      'getSyntheticLeadingComments',
      'getSyntheticTrailingComments',
      'addSyntheticLeadingComment',
      'addSyntheticTrailingComment',
      'setSyntheticLeadingComments',
      'setSyntheticTrailingComments',
      'moveSyntheticComments',
    ]
    const triviaBoundary: object = {
      selector: [
        'MemberExpression' +
          CodebaseConfiguration.attributes(['property.name', 'property.value'], tsTrivia),
        'ImportDeclaration[source.value="typescript"] ImportSpecifier' +
          CodebaseConfiguration.attributes(['imported.name', 'imported.value'], tsTrivia),
        'ObjectPattern > Property' +
          CodebaseConfiguration.attributes(['key.name', 'key.value'], tsTrivia),
      ].join(', '),
      message: 'TypeScript 注释只由 TsSyntax 边界转换为 DTO。消费方不得直接读取或写入注释。',
    }
    const namedFailure: object = {
      selector: [
        ':matches(NewExpression, CallExpression)' +
          CodebaseConfiguration.attributes(['callee.name'], bareErrors),
        'MemberExpression' +
          CodebaseConfiguration.attributes(
            ['object.name'],
            ['globalThis', 'global', 'window', 'self'],
          ) +
          CodebaseConfiguration.attributes(['property.name', 'property.value'], bareErrors),
        'VariableDeclarator' + CodebaseConfiguration.attributes(['init.name'], bareErrors),
      ].join(', '),
      message: '使用可按类型或代码识别的具名异常，并将诊断信息、上下文及原始原因分字段保存。',
    }
    const namedFailureAndTrivia: Linter.RuleSeverityAndOptions<object[]> = [
      ...restrictedSyntax,
      namedFailure,
      triviaBoundary,
    ]
    const strictEquality: Linter.RuleEntry = ['error', 'always']
    const rules: Linter.RulesRecord = {
      'no-var': 'error',
      'eslint-comments/no-use': ['error', { allow: ['eslint-disable-next-line'] }],
      'eslint-comments/no-restricted-disable': [
        'error',
        '*',
        '!no-restricted-properties',
        '!toolkit-regex',
        'toolkit-regex/*',
        '!toolkit-regex/configuration',
        '!toolkit-test-regex',
        'toolkit-test-regex/*',
        '!toolkit-test-regex/usage',
      ],
      'eslint-comments/require-description': 'error',
      'no-param-reassign': ['error', { props: true }],
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-eval': 'error',
      'no-constant-binary-expression': 'error',
      'no-duplicate-case': 'error',
      'no-fallthrough': 'error',
      'no-unsafe-finally': 'error',
      'no-unreachable': 'error',
      'no-unreachable-loop': 'error',
      'no-unsafe-negation': 'error',
      'no-self-assign': 'error',
      'no-self-compare': 'error',
      'no-sequences': 'error',
      'no-implicit-coercion': ['error', { boolean: false }],
      'no-new-wrappers': 'error',
      'no-promise-executor-return': 'error',
      'array-callback-return': 'error',
      'no-loss-of-precision': 'error',
      'no-compare-neg-zero': 'error',
      '@typescript-eslint/require-array-sort-compare': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-unsafe-type-assertion': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
      'no-template-curly-in-string': 'error',
      eqeqeq: strictEquality,
      '@typescript-eslint/explicit-member-accessibility': ['error', { accessibility: 'explicit' }],
      '@typescript-eslint/explicit-function-return-type': [
        'error',
        { allowExpressions: false, allowTypedFunctionExpressions: false },
      ],
      '@typescript-eslint/typedef': [
        'error',
        {
          parameter: true,
          arrowParameter: true,
          memberVariableDeclaration: true,
          variableDeclaration: true,
          arrayDestructuring: true,
          objectDestructuring: true,
        },
      ],
      '@typescript-eslint/no-extraneous-class': ['error', { allowStaticOnly: true }],
      '@typescript-eslint/no-invalid-void-type': ['error', { allowAsThisParameter: true }],
      'no-restricted-globals': ['error', ...CodebaseConfiguration.restrictedGlobals],
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        {
          allowAny: false,
          allowString: false,
          allowNumber: false,
          allowNullableObject: false,
          allowNullableBoolean: false,
          allowNullableString: false,
          allowNullableNumber: false,
        },
      ],
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      'unicorn/no-useless-collection-argument': 'error',
      'unicorn/no-unnecessary-string-trim': 'error',
      'unicorn/prefer-string-slice': 'error',
      'unicorn/prefer-code-point': 'error',
      'unicorn/no-hex-escape': 'error',
      'unicorn/escape-case': 'error',
      'unicorn/throw-new-error': 'error',
      'unicorn/no-instanceof-array': 'error',
      'no-restricted-syntax': restrictedSyntax,
    }
    const configuration: Linter.Config[] = [
      {
        linterOptions: {
          reportUnusedDisableDirectives: 'error',
          reportUnusedInlineConfigs: 'error',
        },
      },
      ...tseslint.configs.strictTypeChecked,
      {
        languageOptions: {
          parserOptions: {
            tsconfigRootDir: CodebaseConfiguration.repositoryFullPath,
            ...Option.getOrElse(typeInformation, (): Linter.ParserOptions => ({})),
          },
        },
      },
      {
        files: ['**/*.{ts,tsx}'],
        plugins: { sonarjs, 'eslint-comments': eslintComments },
        rules,
      },
      CodebaseConfiguration.production(implementationRelativePaths),
      ...(Option.isSome(typeInformation)
        ? [
            {
              files: [...implementationRelativePaths],
              plugins: {
                'toolkit-structure': {
                  meta: { name: 'toolkit-structure', version: '1' },
                  rules: { 'list-subscript': UnionTypeRules.listSubscript },
                },
              },
              rules: { 'toolkit-structure/list-subscript': 'error' },
            } satisfies Linter.Config,
          ]
        : []),
      {
        files: ['tools/cli/checks/Check*.ts', 'tools/cli/format/FormatCommand.ts'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  group: ['**/ArchitectureProject', '**/ArchitectureProject.ts'],
                  allowTypeImports: true,
                  message: '检查消费入口注入的架构模型和文件清单，禁止重新枚举工作树或构建模型。',
                },
              ],
            },
          ],
        },
      },
      {
        ...tseslint.configs.disableTypeChecked,
        files: ['**/*.{js,mjs,cjs}'],
        linterOptions: { noInlineConfig: true },
        rules: {
          ...tseslint.configs.disableTypeChecked.rules,
          eqeqeq: strictEquality,
          'no-unsafe-negation': 'error',
        },
      },
      {
        files: ['**/*.{ts,tsx,js,mjs,cjs}'],
        plugins: { unicorn, 'toolkit-process': { rules: { background: BackgroundProcess.rule } } },
        rules: {
          'toolkit-process/background': 'error',
          'unicorn/prefer-structured-clone': 'error',
        },
      },
      {
        name: 'pnpm 预加载的最终启动参数由 BackgroundDependencies 校验',
        files: ['tools/pnpm-windows-process.mjs'],
        rules: { 'toolkit-process/background': 'off' },
      },
      {
        files: [
          'tools/governance/coding/eslint/workspace.mjs',
          'tools/governance/coding/eslint/CodebaseConfiguration.ts',
        ],
        plugins: {
          'toolkit-regex': { rules: { configuration: RegexConfigurationRules.lintRegex } },
        },
        rules: { 'toolkit-regex/configuration': 'error' },
      },
      {
        files: ['src/**/*.{ts,tsx}', 'tools/**/*.{ts,tsx}'],
        ignores: ['src/toolkit/foundation/text/FileText.ts', 'src/toolkit/canvas/CanvasBinary.ts'],
        rules: {
          'no-restricted-globals': [
            'error',
            ...CodebaseConfiguration.staticOopGlobals,
            { name: 'TextEncoder', message: '文本文件统一使用 FileText.encode。' },
            { name: 'TextDecoder', message: '文本文件统一使用 FileText.decode。' },
          ],
        },
      },
      CodebaseConfiguration.viewConsumers(),
      {
        files: ['src/**/*.{ts,tsx}'],
        ignores: ['src/toolkit/canvas/render/CpuSpine.ts'],
        plugins: {
          'toolkit-spine': {
            rules: {
              'runtime-owner': ModuleImportRules.moduleBoundary(
                ['@pixi-spine', '@esotericsoftware'],
                'Spine 的图集、骨架、动画和附件计算统一经 CpuSpine；消费方不得另接运行时。',
              ),
            },
          },
        },
        rules: { 'toolkit-spine/runtime-owner': 'error' },
      },
      {
        files: [
          'src/frontend/host_client/BrowserHostBridge.ts',
          'src/frontend/host_client/SetupTargets.ts',
          'src/frontend/host_client/SidebarMessages.ts',
        ],
        plugins: {
          'toolkit-browser': {
            rules: {
              'node-runtime': ModuleImportRules.moduleBoundary(
                ['node:'],
                '浏览器与宿主共享合同不得依赖 Node 运行时。',
              ),
            },
          },
        },
        rules: {
          'toolkit-browser/node-runtime': 'error',
          'no-restricted-globals': [
            'error',
            { name: 'Buffer', message: '浏览器与宿主共享合同不得依赖 Node Buffer。' },
            { name: 'process', message: '浏览器与宿主共享合同不得依赖 Node process。' },
          ],
        },
      },
      {
        files: [
          'src/frontend/plugin/CanvasPreview.ts',
          'src/frontend/ui/CanvasPreviewPlayer.ts',
          'src/toolkit/workspace/delivery/inspection/preview/WorkspaceDisplays.ts',
        ],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              paths: [{ name: '@quillkit/host/canvas/render', message: pngRenderBoundary }],
              patterns: [
                {
                  group: ['**/CanvasRenderer', '**/CanvasRenderer.ts'],
                  message: pngRenderBoundary,
                },
              ],
            },
          ],
        },
      },
      CodebaseConfiguration.tsTextBoundary(),
      {
        files: ['src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  group: ['typescript', 'typescript/**', '**/TsSyntax', '**/TsSyntax.ts'],
                  message: '视图写回使用原视图与编辑文本，只通过 TS 文本边界读取。',
                },
              ],
            },
          ],
        },
      },
      {
        files: ['**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
        ignores: ['src/toolkit/foundation/hjson/HjsonDocument.ts'],
        plugins: {
          'toolkit-hjson': {
            rules: {
              'module-boundary': ModuleImportRules.moduleBoundary(
                ['hjson'],
                'Hjson 语法和序列化只允许通过 HjsonDocument。',
              ),
            },
          },
        },
        rules: { 'toolkit-hjson/module-boundary': 'error' },
      },
      {
        files: ['src/toolkit/script/language/format/ts_conversion/**/*.ts'],
        ignores: ['src/toolkit/script/language/format/ts_conversion/TsViewStrings.ts'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  group: [
                    'typescript',
                    'typescript/**',
                    '**/TsViewStrings',
                    '**/TsViewStrings.ts',
                    '@quillkit/host/script/ts_strings',
                    'node:*',
                  ],
                  message: '语义层只能消费 DTO，禁止官方 AST、文本适配器和外部数据来源。',
                },
                {
                  group: [
                    '../conversion/**',
                    '**/script/conversion/**',
                    '@quillkit/host/script/conversion',
                    '**/ts_text',
                    '**/ts_text.ts',
                    '**/ts_text/**',
                    '@quillkit/host/script/ts_text',
                  ],
                  message:
                    '第二层只交付语义和来源引用；正文恢复由第一层写出，TS 文本由第三层装配。',
                },
              ],
            },
          ],
        },
      },
      {
        files: ['src/toolkit/script/language/format/{code_file,conversion,local_ast}/**/*.ts'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  group: [
                    '**/ts_conversion/**',
                    '**/ts_text/**',
                    '@quillkit/host/script/ts_conversion',
                    '@quillkit/host/script/conversion_basis',
                    '@quillkit/host/script/ts_names',
                    '@quillkit/host/script/ts_strings',
                    '@quillkit/host/script/ts_text',
                  ],
                  message: 'BES 文件与正文转换层不得依赖 TS 转换和打印。',
                },
              ],
            },
          ],
        },
      },
      {
        files: ['**/*.{ts,tsx}'],
        plugins: {
          'toolkit-escape': {
            rules: { boundary: EscapeBoundary.rule(CodebaseConfiguration.repositoryFullPath) },
          },
          'toolkit-hash': {
            rules: {
              computation: HashComputation.rule(
                CodebaseConfiguration.repositoryFullPath,
                hashSites,
              ),
            },
          },
        },
        rules: { 'toolkit-escape/boundary': 'error', 'toolkit-hash/computation': 'error' },
      },
      {
        files: [...testRelativePaths],
        plugins: {
          toolkit: { rules: { 'test-evidence': TestEvidenceRules.testEvidence } },
          'toolkit-test-regex': { rules: { usage: RegexConfigurationRules.lintTestRegex } },
        },
        rules: {
          'sonarjs/no-trivial-assertions': 'error',
          'toolkit/test-evidence': 'error',
          'toolkit-test-regex/usage': 'error',
        },
      },
      {
        files: [
          'src/mcp/PatchRanges.ts',
          'src/toolkit/script/language/format/ts_text/TsViewDiff.ts',
        ],
        rules: { 'unicorn/prefer-code-point': 'off' },
      },
      {
        files: ['src/toolkit/canvas/CanvasBinaryOutput.ts'],
        rules: {
          '@typescript-eslint/no-unnecessary-type-assertion': 'off',
          '@typescript-eslint/no-unsafe-type-assertion': 'off',
        },
      },
      {
        files: ['src/toolkit/canvas/CanvasBinary.ts', 'src/toolkit/canvas/CanvasBinaryInput.ts'],
        rules: {
          '@typescript-eslint/no-unsafe-enum-comparison': 'off',
        },
      },
      {
        files: ['*.config.ts'],
        rules: {
          'no-restricted-syntax': 'off',
        },
      },
      {
        files: ['src/preview/storybook/*.{ts,tsx}'],
        rules: { 'no-restricted-syntax': 'off' },
      },
      {
        files: [...implementationRelativePaths],
        rules: {
          'no-restricted-syntax': [...restrictedSyntax, namedFailure],
        },
      },
      {
        files: [...implementationRelativePaths],
        ignores: ['tools/**', 'src/toolkit/script/language/format/ts_text/TsSyntax.ts'],
        rules: {
          'no-restricted-syntax': [...restrictedSyntax, namedFailure, triviaBoundary],
        },
      },
      {
        files: [...testRelativePaths],
        rules: {
          'no-restricted-syntax': [...restrictedSyntax, triviaBoundary],
        },
      },
      {
        name: 'Registry 生成的 SDK 字面量使用类型推导，豁免显式类型注解',
        files: ['src/toolkit/sdk_registry/sdk.ts'],
        rules: {
          '@typescript-eslint/typedef': 'off',
          'no-restricted-syntax': [
            severity,
            ...syntaxSelectors.filter(
              (rule: object): boolean => rule !== typeAssertion && rule !== exportedDeclarations,
            ),
            namedFailure,
            triviaBoundary,
          ],
        },
      },
      {
        files: [
          'src/toolkit/foundation/hjson/**/*.ts',
          'src/toolkit/workspace/state/entities/**/*.ts',
          'src/toolkit/project/**/*.ts',
          'src/toolkit/script/language/format/device_context/**/*.ts',
          'src/toolkit/canvas/CanvasHjson.ts',
          'src/preview/build/CanvasAssets.ts',
        ],
        rules: {
          'no-restricted-globals': [
            'error',
            {
              checkGlobalObject: true,
              globals: [
                ...CodebaseConfiguration.staticOopGlobals,
                { name: 'TextEncoder', message: '文本文件统一使用 FileText.encode。' },
                { name: 'TextDecoder', message: '文本文件统一使用 FileText.decode。' },
                { name: 'JSON', message: '游戏本体结构化文档只允许通过 HjsonDocument。' },
              ],
            },
          ],
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  group: [
                    'json5',
                    'json5/**',
                    'jsonc-parser',
                    'jsonc-parser/**',
                    'yaml',
                    'yaml/**',
                  ],
                  caseSensitive: true,
                  message: '游戏本体结构化文档只允许通过 HjsonDocument。',
                },
              ],
            },
          ],
        },
      },
      {
        files: ['src/toolkit/foundation/hjson/**/*.ts', 'src/toolkit/canvas/CanvasHjson.ts'],
        rules: {
          'no-restricted-syntax': [
            ...restrictedSyntax,
            namedFailure,
            triviaBoundary,
            {
              selector:
                'BinaryExpression[operator="+"], AssignmentExpression[operator="+="], TemplateLiteral[expressions.length>0]:not(NewExpression[callee.name="Failure"] > TemplateLiteral), MemberExpression' +
                CodebaseConfiguration.attributes(
                  ['property.name', 'property.value'],
                  ['join', 'concat', 'repeat', 'padStart', 'padEnd', 'replace', 'replaceAll'],
                ),
              message: 'Hjson 转换只交付结构树；禁止拼接正文或手写缩进。',
            },
          ],
        },
      },
      {
        files: ['src/toolkit/script/language/format/ts_conversion/**/*.ts'],
        ignores: ['src/toolkit/script/language/format/ts_conversion/TsViewStrings.ts'],
        rules: {
          'no-restricted-syntax': [
            ...restrictedSyntax,
            namedFailure,
            triviaBoundary,
            staticConversion,
          ],
        },
      },
      {
        files: ['src/toolkit/script/language/format/ts_text/**/*.ts'],
        ignores: ['src/toolkit/script/language/format/ts_text/TsSyntax.ts'],
        rules: {
          'no-restricted-syntax': [
            ...namedFailureAndTrivia,
            {
              selector:
                ':matches(MemberExpression:matches([property.name="lift"], [property.value="lift"]), ObjectPattern > Property:matches([key.name="lift"], [key.value="lift"])):not(MethodDefinition:matches([key.name="parse"], [key.name="revise"]) *)',
              message: '只有 TS 文本输入边界可以提升语义 DTO。打印和定位消费现有 DTO。',
            },
          ],
        },
      },
      {
        files: [
          'src/toolkit/script/language/format/ts_text/TsViewDiff.ts',
          'src/toolkit/script/language/format/ts_text/TsStatementRanges.ts',
        ],
        rules: {
          '@typescript-eslint/no-unsafe-type-assertion': 'off',
          'no-restricted-syntax': [
            severity,
            ...syntaxSelectors.filter((rule: object): boolean => rule !== typeAssertion),
            namedFailure,
            triviaBoundary,
          ],
        },
      },
      {
        files: ['src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts'],
        rules: {
          'no-restricted-syntax': [
            ...namedFailureAndTrivia,
            {
              selector: 'ImportExpression, TSImportType, TSImportEqualsDeclaration',
              message: '视图写回禁止通过动态导入绕过 TS 文本与语义 DTO 边界。',
            },
            {
              selector:
                ':matches(MemberExpression:matches([property.name="toTs"], [property.value="toTs"], [property.name="locate"], [property.value="locate"], [property.name="render"], [property.value="render"]), ObjectPattern > Property:matches([key.name="toTs"], [key.value="toTs"], [key.name="locate"], [key.value="locate"], [key.name="render"], [key.value="render"])):not(MethodDefinition[key.name="print"] *)',
              message: '只有生成入口能构造并定位视图；写回须使用已交付的来源映射。',
            },
          ],
        },
      },
      {
        files: ['src/toolkit/canvas/render/CpuSpine.ts'],
        rules: {
          'no-restricted-syntax': [
            ...namedFailureAndTrivia,
            {
              selector:
                'MemberExpression:matches([property.name="uvs"], [property.value="uvs"]), CallExpression:matches([callee.property.name="setRegion"], [callee.property.value="setRegion"])',
              message:
                'Spine 贴片使用 Pixi 图集角点；不要借 RegionAttachment 的轴对齐 UV 重算旋转区域。',
            },
          ],
        },
      },
      {
        files: [
          'src/frontend/plugin/CanvasPreview.ts',
          'src/toolkit/workspace/delivery/inspection/preview/WorkspaceDisplays.ts',
        ],
        rules: {
          'no-restricted-syntax': [
            ...restrictedSyntax,
            namedFailure,
            triviaBoundary,
            {
              selector:
                ':matches(TSPropertySignature, TSMethodSignature, Property):matches([key.name="timeSeconds"], [key.value="timeSeconds"], [key.name="frame"], [key.value="frame"]), CallExpression[callee.property.name="postMessage"] > Literal[value="frame"]',
              message: 'Canvas 展示边界只传带指纹的快照；帧时间和绘制留在播放会话内。',
            },
          ],
        },
      },
      ...Option.match(typeInformation, {
        onNone: (): Linter.Config[] => [
          { ...tseslint.configs.disableTypeChecked, files: ['**/*.{ts,tsx}'] },
        ],
        onSome: (): Linter.Config[] => [
          {
            files: ['**/*.{ts,tsx}'],
            plugins: { 'toolkit-construction': { rules: { factory: ServiceConstruction.rule } } },
            rules: { 'toolkit-construction/factory': 'error' },
          },
        ],
      }),
    ]
    return defineConfig([
      {
        name: 'Toolkit 源码及 Vitest 用例规范',
        ignores: [...CodebaseConfiguration.testSupportPatterns],
        extends: configuration.filter((entry: Linter.Config): boolean => entry.files?.length !== 0),
      },
      {
        files: [...testRelativePaths, ...CodebaseConfiguration.testSupportPatterns],
        ...CodebaseConfiguration.testFileIsolation,
      },
    ])
  }

  /** @anchor view-data-flow-lint */
  private static tsTextBoundary(): Linter.Config {
    return {
      files: ['src/toolkit/script/language/format/ts_text/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '**/ts_conversion/**',
                  '@quillkit/host/script/ts_conversion',
                  '@quillkit/host/script/device_context',
                  '@quillkit/host/script/local_ast',
                  '@quillkit/host/script/conversion_basis',
                  '!**/ts_conversion/TsViewAst',
                  '!**/ts_conversion/TsViewAst.ts',
                  '!**/ts_conversion/TsViewStrings',
                  '!**/ts_conversion/TsViewStrings.ts',
                  '!**/ts_conversion/MethodOrigins',
                  '!**/ts_conversion/MethodOrigins.ts',
                ],
                caseSensitive: true,
                message: 'TS 文本层只消费官方语法及提升后的注释与位置 DTO。',
              },
              {
                group: ['**/MethodOrigins', '**/MethodOrigins.ts'],
                allowTypeImports: true,
                message: 'TS 文本层只消费源坐标类型；源坐标由正向转换提供。',
              },
              {
                group: [
                  '**/local_ast/**',
                  '**/device_context/**',
                  '**/script/conversion/**',
                  '../conversion/**',
                ],
                message: 'TS 文本层不得访问 BES 上下文、原文布局及写回逻辑。',
              },
            ],
          },
        ],
      },
    }
  }

  private static attributes(paths: readonly string[], names: readonly string[]): string {
    return (
      ':matches(' +
      paths
        .flatMap((path: string): string[] =>
          names.map((name: string): string => `[${path}=${JSON.stringify(name)}]`),
        )
        .join(', ') +
      ')'
    )
  }

  /** @anchor view-data-flow-lint */
  private static viewConsumers(): Linter.Config {
    return {
      files: ['src/toolkit/workspace/delivery/{authoring/editing,presentation/language}/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: [
                  '@quillkit/host/project-model/derived-view-paths',
                  '**/DerivedViewPaths.ts',
                ],
                message: '视图消费者必须从已交付的视图读取实体身份，禁止用路径规则重建归属。',
              },
              {
                group: [
                  '**/conversion/ts/**',
                  '**/conversion/tsx/**',
                  '@quillkit/host/script/ts_conversion',
                ],
                message:
                  '视图消费者不得接入生成器。使用已交付视图；写回只通过 Host 注入的反向接口。',
              },
            ],
          },
        ],
      },
    }
  }

  /**
   * @anchor mature-rule-composition
   * @anchor fallback-diagnostics
   */
  private static production(implementationRelativePaths: readonly string[]): Linter.Config {
    return {
      files: [...implementationRelativePaths],
      rules: {
        'no-restricted-globals': [
          'error',
          { checkGlobalObject: true, globals: [...CodebaseConfiguration.staticOopGlobals] },
        ],
        'no-empty': ['error', { allowEmptyCatch: false }],
        'no-useless-catch': 'error',
        'preserve-caught-error': [
          'error',
          {
            requireCatchParameter: true,
            errorClassNames: [
              { name: 'Failure', argumentPosition: 4 },
              { name: 'FailureGroup', argumentPosition: 4 },
            ],
          },
        ],
        'unicorn/no-useless-fallback-in-spread': 'error',
        'sonarjs/no-ignored-exceptions': 'error',
        'sonarjs/no-dead-store': 'error',
        'sonarjs/no-duplicated-branches': 'error',
        'sonarjs/no-all-duplicated-branches': 'error',
        'sonarjs/no-identical-functions': 'error',
        'no-restricted-properties': [
          'error',
          ...[
            'trim',
            'trimStart',
            'trimEnd',
            'toUpperCase',
            'toLowerCase',
            'toLocaleUpperCase',
            'toLocaleLowerCase',
          ].map((property: string): RestrictedProperty => ({
            property,
            message: '格式转换须有明确需求；必要调用用逐行 ESLint 豁免说明理由。',
          })),
        ],
      },
    }
  }
}
