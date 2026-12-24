import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import { CodebaseConfiguration } from '../../../tools/governance/coding/eslint/CodebaseConfiguration.ts'
import { StructuralRules } from '../../../tools/governance/coding/eslint/StructuralRules.ts'
import { ESLint, Linter } from 'eslint'
import { javaStyle } from 'ts-java-rules'
import ts from 'typescript'
import { ServiceConstruction } from '../../../tools/governance/coding/eslint/ServiceConstruction.ts'

/** @anchor selfcheck-gate */
export class RulesTest {
  private constructor() {}

  static {
    test('IOC 构造只允许登记的工厂，跨文件构造按类型身份检查', (): void => {
      const sources: ReadonlyMap<string, string> = new Map([
        [
          '/service.ts',
          `/** @ioc-factory Services.layer */
export class Managed {
  constructor(readonly id: number) {}
  static wrong() { return new Managed(1) }
}
export class Services {
  static layer() { return new Managed(1) }
}
export class StaticOperations {
  private constructor() {}
  static run() { return new StaticOperations() }
}
export class Range {
  constructor(readonly start: number) {}
}`,
        ],
        [
          '/consumer.ts',
          `import { Managed as Imported, Range } from './service'
const alias = Imported
new alias(2)
new Range(0)
class Managed { constructor(readonly id: number) {} }
new Managed(3)`,
        ],
      ])
      const options: ts.CompilerOptions = {
        noLib: true,
        types: [],
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        module: ts.ModuleKind.ESNext,
      }
      const host: ts.CompilerHost = {
        ...ts.createCompilerHost(options, true),
        getCurrentDirectory: (): string => '/',
        fileExists: (fileName: string): boolean => sources.has(fileName),
        getSourceFile: (fileName: string): ReturnType<ts.CompilerHost['getSourceFile']> =>
          Option.map(
            Option.fromUndefinedOr(sources.get(fileName)),
            (content: string): ts.SourceFile =>
              ts.createSourceFile(fileName, content, ts.ScriptTarget.Latest, true),
          ).pipe(Option.getOrUndefined),
      }
      const program: ts.Program = ts.createProgram([...sources.keys()], options, host)
      assert.deepEqual(ServiceConstruction.check(program, '/'), [
        'service.ts:4:27: service-construction Managed 只能在登记的 IOC 工厂 Services.layer 中构造。',
        'service.ts:11:25: service-construction StaticOperations 是静态类，禁止实例化。',
        'consumer.ts:3:1: service-construction Managed 只能在登记的 IOC 工厂 Services.layer 中构造。',
      ])
    })

    test('循环和递归中构造对象 schema 会被拒绝', (): void => {
      const repeated: readonly string[] = [
        'for (const node of nodes) { const schema: Schema = z.object({ id: z.string() }); schema.parse(node) }',
        'export class Walker { private static walk(node: Node): void { const schema: Schema = z.strictObject({ id: z.string() }); schema.parse(node); for (const child of node.children) Walker.walk(child) } }',
        'const walk = (node: Node): void => { const schema: Schema = z.looseObject({ id: z.string() }); schema.parse(node); node.children.forEach((child: Node): void => walk(child)) }',
      ]
      for (const source of repeated) {
        const file: ReturnType<typeof TypeScriptSource.parse> = TypeScriptSource.parse(
          source,
          'test/modules/sample.test.ts',
        )
        assert.equal(
          StructuralRules.check(file, false).filter((message: string): boolean =>
            message.includes('reuse-object-schema'),
          ).length,
          1,
        )
      }
    })

    test('允许循环复用 schema 及循环入口的一次性校验', (): void => {
      const allowed: readonly string[] = [
        'const schema: Schema = z.object({ id: z.string() }); for (const node of nodes) schema.parse(node)',
        'for (const node of z.object({ entries: entriesSchema }).parse(input).entries) use(node)',
        'export class Walker { private static walk(node: Node): void { const schema: Schema = z.object({ id: z.string() }); schema.parse(node); Other.walk(node) } }',
      ]
      for (const source of allowed)
        assert.deepEqual(
          StructuralRules.check(
            TypeScriptSource.parse(source, 'test/modules/sample.test.ts'),
            false,
          ),
          [],
        )
    })
  }

  private static async rules(this: void): Promise<void> {
    const fixtureRelativePath: string = 'test/modules/tools/style_rules.test.ts'
    const eslint: ESLint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: CodebaseConfiguration.create(
        [fixtureRelativePath],
        [],
        new Map<string, readonly string[]>(),
        Option.some({
          project: 'test/data/lint/tsconfig.json',
          tsconfigRootDir: process.cwd(),
          disallowAutomaticSingleRunInference: true,
        }),
        {},
      ),
    })
    for (const source of [
      'export class Sample { private constructor() {} public static value(): number { return 1 } }',
      'export interface Sample { value(): number }',
      'export enum Sample { First, Second }',
      'export class Sample { private count: number = 0; public increment(): number { return ++this.count } }',
      'export class Sample { private constructor() {} public readonly value: number = 1 }',
      'export class Sample { private constructor() {} public static values(input: readonly number[]): readonly number[] { return [...input, 1] } }',
      'export class Sample { private constructor() {} public static value(): number { const operation: () => number = (): number => 1; return operation() } }',
      'export class Sample { private constructor() {} public static run(operation: () => void): void { try { operation() } catch { /* 此次尽力释放失败不覆盖原始错误 */ } } }',
      'export class Sample { private constructor() {} public static run(operation: () => void): void { try { operation() } catch {\n// 此次尽力释放失败不覆盖原始错误\n} } }',
    ]) {
      const results: ESLint.LintResult[] = await eslint.lintText(source, {
        filePath: fixtureRelativePath,
      })
      assert.equal(results[0]?.errorCount, 0, JSON.stringify(results[0]?.messages))
    }
    const listAccess: ESLint.LintResult[] = await eslint.lintText(
      [
        'interface NumberList extends ReadonlyArray<number> {}',
        'interface Dictionary { readonly [key: number]: number }',
        'declare const list: NumberList, tuple: readonly [number], bytes: Uint8Array',
        'declare const dictionary: Dictionary, text: string, index: number',
        'list[index]; tuple[0]; bytes[index]',
        'dictionary[index]',
        'text[0]',
      ].join('\n'),
      { filePath: fixtureRelativePath },
    )
    assert.deepEqual(
      listAccess.flatMap((result: ESLint.LintResult): number[] =>
        result.messages
          .filter(
            (message: Linter.LintMessage): boolean =>
              message.ruleId === 'java-style/list-subscript',
          )
          .map((message: Linter.LintMessage): number => message.line),
      ),
      [6, 7],
    )
    for (const [source, expected] of [
      [
        "export class Sample { public value(input: string): string { return input || '' } }",
        '@typescript-eslint/strict-boolean-expressions',
      ],
      [
        'export class Sample { public value(input: object): object { return input || {} } }',
        '@typescript-eslint/no-unnecessary-condition',
      ],
      [
        'export class Sample { public value(input: boolean | undefined): boolean { return input || true } }',
        '@typescript-eslint/strict-boolean-expressions',
      ],

      ["type Mode = 'build' | 'test'", 'java-style/no-type-alias'],
      ['export type Level = 1 | 2 | 3', 'java-style/no-union'],
      ['export const sample: number = 1', 'java-style/named-exports'],
      [
        'export class Sample { public value(): string | undefined { return undefined } }',
        'java-style/declarations',
      ],
      ['export function sample(): number { return 1 }', 'java-style/named-exports'],
      ['export default class Sample {}', 'java-style/declarations'],
      [
        'export class Sample { public value(): number { var value: number = 1; return value } }',
        'no-var',
      ],
      [
        'export class Sample { value(): number { return 1 } }',
        '@typescript-eslint/explicit-member-accessibility',
      ],
      [
        'export class Sample { public value() { return 1 } }',
        '@typescript-eslint/explicit-function-return-type',
      ],
      [
        'export class Sample { public value(input): number { return input } }',
        '@typescript-eslint/typedef',
      ],
      [
        'export class Sample { public value(): number { const value = 1; return value } }',
        '@typescript-eslint/typedef',
      ],
      [
        'export class Sample { public hasValue(input: ReadonlyMap<string, string>): boolean { const value = input.get("key"); return value !== undefined } }',
        '@typescript-eslint/typedef',
      ],
      ['/* eslint-disable */ export const sample: number = 1', 'eslint-comments/no-use'],
      ['export class Sample { public value: number = 1 }', 'java-style/declarations'],
      ['export class Sample { protected value: number = 1 }', 'java-style/declarations'],
      [
        'export class Sample { public constructor(public value: number) {} }',
        'java-style/declarations',
      ],
      [
        'export class Sample { private constructor() {} public static value(input: number): number { input += 1; return input } }',
        'no-param-reassign',
      ],
      [
        'export class Sample { private constructor() {} public static value(input: { value: number }): void { input.value = 1 } }',
        'no-param-reassign',
      ],
      [
        'export class Sample { private constructor() {} public static value(input: number[]): number { return input.length } }',
        'java-style/declarations',
      ],
      [
        'export class Sample { private constructor() {} public static value(input: Map<string, number>): number { return input.size } }',
        'java-style/declarations',
      ],
      [
        'export class Sample { private constructor() {} public static value(input: Set<number>): number { return input.size } }',
        'java-style/declarations',
      ],
      [
        'export class Sample { private value: number = 1; public getValue(): number { return this.value } }',
        '@typescript-eslint/prefer-readonly',
      ],
      [
        'export class Sample { private constructor() {} public static value(): void { Promise.resolve(1) } }',
        '@typescript-eslint/no-floating-promises',
      ],
      [
        'export class Sample { private constructor() {} public static value(): boolean { if (Promise.resolve(true)) { return true } return false } }',
        '@typescript-eslint/no-misused-promises',
      ],
      [
        'export class Sample { public isValue(input: string): input is string { return input.length > 0 } }',
        'java-style/declarations',
      ],
      [
        'export class Sample { private holder: { value?: number } = {}; public read(): number { return this.holder.value! } }',
        '@typescript-eslint/no-non-null-assertion',
      ],
      [
        'export class Sample { public value(): void { const done: true = true; if (done) { return } } }',
        '@typescript-eslint/no-unnecessary-condition',
      ],
      [
        'export class Sample { public value(input: string): string { return input.substring(0, 2) } }',
        'unicorn/prefer-string-slice',
      ],
      [
        'export class Sample { public value(input: string): number { if (input) { return 1 } return 0 } }',
        '@typescript-eslint/strict-boolean-expressions',
      ],
      [
        'export class Sample { public value(input: string): string { const total = 1 + input; return total } }',
        '@typescript-eslint/restrict-plus-operands',
      ],
      [
        'export class Sample { public value(input: { data: number }): string { return String(input) } }',
        '@typescript-eslint/no-base-to-string',
      ],
      [
        'export class Sample { public value(count: number): string { return `v$' + '{count}` } }',
        '@typescript-eslint/restrict-template-expressions',
      ],
      [
        'export class Sample { private constructor() {} public static value(): number {\n// @ts-expect-error 压制类型错误\nreturn 1 } }',
        '@typescript-eslint/ban-ts-comment',
      ],
    ]) {
      assert.ok(source !== undefined && expected !== undefined)
      const results: ESLint.LintResult[] = await eslint.lintText(source, {
        filePath: fixtureRelativePath,
      })
      const matched: boolean = Option.match(Option.fromNullishOr(results[0]), {
        onSome: (result: ESLint.LintResult): boolean =>
          result.messages.some(
            (message: Linter.LintMessage): boolean => message.ruleId === expected,
          ),
        onNone: (): boolean => false,
      })
      assert.ok(matched, JSON.stringify(results[0]?.messages))
    }
    for (const [source, expected] of [
      [
        'export class Sample { public static value(input: ReadonlyMap<string, string>): void { const value = input.get("key"); console.log(value) } }',
        '@typescript-eslint/typedef',
      ],
      [
        'export class Sample { public static value(input): void { console.log(input) } }',
        '@typescript-eslint/typedef',
      ],
      ['export class Sample { private value = 1 }', '@typescript-eslint/typedef'],
      [
        'export class Sample { public static value() { return 1 } }',
        '@typescript-eslint/explicit-function-return-type',
      ],
      [
        'export class Sample { public static value(): string | undefined { return undefined } }',
        'java-style/declarations',
      ],
    ]) {
      assert.ok(source !== undefined && expected !== undefined)
      const results: ESLint.LintResult[] = await eslint.lintText(source, {
        filePath: fixtureRelativePath,
      })
      const result: ESLint.LintResult = Option.getOrThrow(Option.fromUndefinedOr(results[0]))
      assert.ok(
        result.messages.some((message: Linter.LintMessage): boolean => message.ruleId === expected),
        JSON.stringify(result.messages),
      )
    }
  }

  private static async testQuality(this: void): Promise<void> {
    const eslint: ESLint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: CodebaseConfiguration.create([], ['test/modules/**/*.ts']),
    })
    const cases: readonly (readonly [string, readonly number[]])[] = [
      [
        [
          "import * as files from 'node:fs'",
          "import asyncFiles from 'node:fs/promises'",
          "const text = files.readFileSync('src/entry.ts', 'utf8')",
          "let assigned = ''",
          'assigned = text',
          "expect(assigned).not.toContain('drawSprite')",
          "const found = assigned.includes('drawSprite')",
          'assert.ok(found)',
          'assert.equal(assigned, expectedBytes)',
          "expect(parse(assigned).commands).toContain('draw')",
          "const source = await asyncFiles.readFile(new URL('../../../tools/entry.ts', import.meta.url), 'utf8')",
          'assert.match(source, /drawSprite/)',
          "assigned = files.readFileSync('test/data/example.ts', 'utf8')",
          "expect(assigned).toContain('drawSprite')",
          "const other = await files.promises.readFile('tools/entry.mjs', 'utf8')",
          "expect(other.indexOf('draw')).toBeGreaterThan(-1)",
          "function fixture(files) { expect(files.readFileSync('src/entry.ts')).toContain('text') }",
          "expect(render().visibleNodes).toContain('sprite')",
        ].join('\n'),
        [6, 8, 12, 16],
      ],
      [
        [
          "import {readFileSync as readSource} from 'node:fs'",
          "const text = readSource('tools/entry.ts','utf8')",
          'let found = false',
          "found = text.startsWith('export')",
          'expect(found).toBe(true)',
          'expect(text).toBe(expectedBytes)',
          'assert.doesNotMatch(text, /import/)',
        ].join('\n'),
        [5, 7],
      ],
      [
        [
          'const view = await host.readView("CodeRepo.ts");',
          'assert.ok(view.text.includes("Run"));',
          'const found = view.text.includes("Run");',
          'expect(found).toBe(true);',
          'assert.match(view.text, /Run/);',
          'expect(view.text).not.toContain("Run");',
          'assert.equal(view.text.split("Run").length, 2);',
        ].join('\n'),
        [2, 4, 5, 6, 7],
      ],
      [
        "import { readFileSync as read } from 'node:fs';\nconst source = read('src/entry.ts', 'utf8');\nassert.ok(source.includes('name'));",
        [3],
      ],
      [
        'assert.deepEqual(parse(input), parse(input));\nexpect(actual.value).toStrictEqual(actual.value);',
        [1, 2],
      ],
      [
        [
          'const node = ts.createSourceFile("entry.ts", input, ts.ScriptTarget.Latest);',
          'const text = node.getText();',
          'expect(text).toContain("hello");',
          'const rendered = ts.createPrinter().printNode(hint, declaration, node);',
          'expect(rendered).toEqual(expect.stringContaining("hello"));',
          'expect(text).toEqual(expect.stringMatching("hello"));',
          'expect(text).toBe(expectedSourceBytes);',
          'expect(rendered).toEqual(expectedPrintedBytes);',
        ].join('\n'),
        [3, 5, 6],
      ],
      [
        [
          'const view = await host.readView("CodeRepo.ts");',
          'assert.deepEqual(parse(view.text), expected);',
          'assert.equal(view.text, expectedBytes);',
          'assert.ok(updatedEntityIds.includes("device:1"));',
          'assert.match(error.message, /只读/);',
        ].join('\n'),
        [],
      ],
    ]
    for (const [source, lines] of cases) {
      const [result]: ESLint.LintResult[] = await eslint.lintText(source, {
        filePath: 'test/modules/tools/style_rules.test.ts',
      })
      assert.ok(result !== undefined)
      assert.deepEqual(
        result.messages
          .filter(
            (message: Linter.LintMessage): boolean =>
              message.ruleId === 'toolkit/test-evidence' && message.severity === 2,
          )
          .map((message: Linter.LintMessage): number => message.line),
        lines,
      )
    }
  }

  static {
    test('测试正则按使用位置阻断，理由仅豁免指定行', async (): Promise<void> => {
      const eslint: ESLint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: CodebaseConfiguration.create([], ['test/modules/**/*.ts']),
      })
      const source: string = [
        'const pattern = /foo/;',
        'const factory = RegExp;',
        'const other = new RegExp("foo");',
        '// eslint-disable-next-line toolkit-test-regex/usage -- 验证外部行协议的锚定匹配。',
        'const permitted = /^foo$/;',
        'const adjacent = /bar/;',
      ].join('\n')
      const results: ESLint.LintResult[] = await eslint.lintText(source, {
        filePath: 'test/modules/tools/style_rules.test.ts',
      })
      assert.deepEqual(
        results.flatMap((result: ESLint.LintResult): number[] =>
          result.messages
            .filter(
              (message: Linter.LintMessage): boolean =>
                message.ruleId === 'toolkit-test-regex/usage',
            )
            .map((message: Linter.LintMessage): number => message.line),
        ),
        [1, 2, 3, 6],
      )
    })
    test('转义门禁检查生产代码和测试，空理由不能放行', async (): Promise<void> => {
      const eslint: ESLint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: CodebaseConfiguration.create(['src/toolkit/**/*.ts'], ['test/modules/**']),
      })
      const source: string = [
        'const custom = (text: string): string => text.replaceAll("@1", ":");',
        'const manual = (text: string): boolean => text.startsWith("X_");',
        'const literal = ts.factory["createStringLiteral"];',
        '/** @not-escape */',
        'const empty = (text: string): boolean => text.startsWith("@");',
        '/** @not-escape 此界面以 at 符号标记路径引用。 */',
        'const path = (text: string): boolean => text.startsWith("@");',
        'const expected: string = "X_3_x2D_值";',
        'const bracket = (text: string): boolean => text["startsWith"]("X_");',
        '// eslint-disable-next-line toolkit-escape/boundary -- 旁路必须报错',
        'const disabled = (text: string): boolean => text.startsWith("X_");',
        '/** @not-escape 这种范围过宽的注释不能替代对具体用途的说明。 */',
        'class Broad { public process(text: string): string { return text.replaceAll("@1", ":"); } }',
        'const { createStringLiteral: factory } = ts.factory;',
        'const table = { "@1": ":" };',
      ].join('\n')
      const samples: readonly (readonly [string, readonly number[]])[] = [
        [
          'src/toolkit/script/language/format/ts_conversion/ConstantMapping.ts',
          [1, 2, 3, 5, 9, 10, 13, 14, 15],
        ],
        ['test/modules/tools/style_rules.test.ts', [1, 2, 3, 5, 9, 10, 13, 14, 15]],
        ['src/toolkit/script/language/format/ts_conversion/TsViewNames.ts', [10]],
      ]
      for (const [filePath, expected] of samples) {
        const results: ESLint.LintResult[] = await eslint.lintText(source, { filePath })
        assert.deepEqual(
          results.flatMap((result: ESLint.LintResult): readonly number[] =>
            result.messages
              .filter(
                (message: Linter.LintMessage): boolean =>
                  (message.ruleId === 'toolkit-escape/boundary' ||
                    message.ruleId === 'eslint-comments/no-restricted-disable') &&
                  message.severity === 2,
              )
              .map((message: Linter.LintMessage): number => message.line),
          ),
          expected,
        )
      }
    }, 60_000)

    test('产品和构建工具不得绕开统一文本编码', async (): Promise<void> => {
      const eslint: ESLint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: CodebaseConfiguration.create(
          ['src/toolkit/**/*.ts', 'tools/cli/**/*.ts'],
          ['test/modules/**'],
        ),
      })
      const source: string = 'const Encoder = TextEncoder; const decoder = new TextDecoder();'
      for (const filePath of [
        'src/toolkit/workspace/state/entities/transactions/EntityOperations.ts',
        'tools/cli/format/FormatCommand.ts',
      ]) {
        const reports: ESLint.LintResult[] = await eslint.lintText(source, { filePath })
        assert.equal(
          reports.flatMap((report: ESLint.LintResult): readonly Linter.LintMessage[] =>
            report.messages.filter(
              (message: Linter.LintMessage): boolean =>
                message.ruleId === 'no-restricted-globals' && message.severity === 2,
            ),
          ).length,
          2,
        )
      }
    })

    test('视图消费层禁止取得路径推导和正向转换能力', async (): Promise<void> => {
      const eslint: ESLint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: CodebaseConfiguration.create(['src/toolkit/**/*.ts'], ['test/modules/**']),
      })
      const cases: readonly (readonly [string, string, boolean])[] = [
        [
          'src/toolkit/workspace/delivery/presentation/language/LanguageQueries.ts',
          "import { DerivedViewPaths as Paths } from '@quillkit/host/project-model/derived-view-paths';",
          true,
        ],
        [
          'src/toolkit/workspace/delivery/authoring/editing/Editing.ts',
          "import type { TsViewConversion as Conversion } from '../conversion/ts/TsViewConversion.ts';",
          true,
        ],
        [
          'src/toolkit/workspace/delivery/authoring/editing/Editing.ts',
          "import * as Conversion from '../conversion/tsx/CanvasViewConversion.ts';",
          true,
        ],
        [
          'src/toolkit/workspace/delivery/presentation/language/LanguageQueries.ts',
          "import { ProjectViewsService } from '../views/ProjectViews.ts';",
          false,
        ],
        [
          'src/toolkit/workspace/host/composition/WorkspaceServices.ts',
          "import { TsViewConversionService } from '../conversion/ts/TsViewConversion.ts';",
          false,
        ],
      ]
      for (const [filePath, source, forbidden] of cases) {
        const [result]: ESLint.LintResult[] = await eslint.lintText(source, { filePath })
        assert.ok(result !== undefined)
        assert.equal(
          result.messages.some(
            (message: Linter.LintMessage): boolean =>
              message.ruleId === 'no-restricted-imports' && message.severity === 2,
          ),
          forbidden,
        )
      }
    })
    test('Spine 运行时、图集角点和预览快照受静态边界约束', async (): Promise<void> => {
      const eslint: ESLint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: CodebaseConfiguration.create(['src/**/*.ts'], ['test/modules/**/*.ts']),
      })
      const cases: readonly (readonly [string, string, string, number])[] = [
        [
          'src/frontend/plugin/CanvasPreview.ts',
          'import { SkeletonJson } from "@pixi-spine/runtime-3.8";',
          'toolkit-spine/runtime-owner',
          1,
        ],
        [
          'src/toolkit/canvas/render/CpuSpine.ts',
          'import { SkeletonJson } from "@pixi-spine/runtime-3.8";',
          'toolkit-spine/runtime-owner',
          0,
        ],
        [
          'src/toolkit/canvas/render/CpuSpine.ts',
          'class Projection { public static read(region: { readonly uvs: Float32Array }): Float32Array { return region.uvs } }',
          'no-restricted-syntax',
          1,
        ],
        [
          'src/frontend/plugin/CanvasPreview.ts',
          'import { CanvasRenderer } from "@quillkit/host/canvas/render";',
          'no-restricted-imports',
          1,
        ],
        [
          'src/frontend/ui/CanvasPreviewPlayer.ts',
          'import { CpuRenderSession } from "@quillkit/host/canvas/render/session";',
          'no-restricted-imports',
          0,
        ],
        [
          'src/toolkit/workspace/delivery/inspection/preview/WorkspaceDisplays.ts',
          'interface Request { readonly timeSeconds: number }',
          'no-restricted-syntax',
          1,
        ],
      ]
      for (const [filePath, source, rule, count] of cases) {
        const reports: ESLint.LintResult[] = await eslint.lintText(source, { filePath })
        assert.equal(
          reports
            .flatMap((report: ESLint.LintResult): readonly Linter.LintMessage[] => report.messages)
            .filter(
              (message: Linter.LintMessage): boolean =>
                message.ruleId === rule && message.severity === 2,
            ).length,
          count,
          filePath + ': ' + rule,
        )
      }
    })
    test('浏览器共享合同拒绝 Node 运行时依赖', async (): Promise<void> => {
      const eslint: ESLint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: CodebaseConfiguration.create(['src/**/*.ts'], ['test/modules/**/*.ts']),
      })
      const cases: readonly (readonly [string, string, string, number])[] = [
        [
          'src/frontend/host_client/SetupTargets.ts',
          `import { readFile } from 'node:fs/promises'; void readFile;`,
          'toolkit-browser/node-runtime',
          1,
        ],
        [
          'src/frontend/host_client/SetupTargets.ts',
          `const value = Buffer.from('value'); void value;`,
          'no-restricted-globals',
          1,
        ],
        [
          'src/frontend/host/ConfigurationEditor.ts',
          `import { readFile } from 'node:fs/promises'; void readFile;`,
          'toolkit-browser/node-runtime',
          0,
        ],
      ]
      for (const [filePath, source, rule, count] of cases) {
        const reports: ESLint.LintResult[] = await eslint.lintText(source, { filePath })
        assert.equal(
          reports
            .flatMap((report: ESLint.LintResult): readonly Linter.LintMessage[] => report.messages)
            .filter(
              (message: Linter.LintMessage): boolean =>
                message.ruleId === rule && message.severity === 2,
            ).length,
          count,
          filePath + ': ' + rule,
        )
      }
    })
    test('TS 注释 API 和语义层只能在指定边界使用', async (): Promise<void> => {
      const eslint: ESLint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: CodebaseConfiguration.create(
          ['src/toolkit/**/*.ts'],
          ['test/modules/**/*.ts'],
        ),
      })
      const cases: readonly (readonly [string, string, number])[] = [
        [
          'src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts',
          'import { createSourceFile as recoverBaseline } from "typescript";',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/MethodMapping.ts',
          'import type { SourceFile as Syntax } from "typescript";',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/MethodOrigins.ts',
          'import { getLineAndCharacterOfPosition } from "typescript";',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/CallMapping.ts',
          'import { TsSyntax as Decode } from "../ts_text/TsSyntax.ts";',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/TsViewAst.ts',
          'import type { Expression } from "typescript"; export interface Sidecar { readonly syntax: Expression }',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/DeviceTsConverter.ts',
          'import { readFileSync as provenance } from "node:fs";',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/CallMapping.ts',
          'export type Probe = import("typescript").SourceFile;',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_text/TsViewText.ts',
          'import { TsSyntax } from "./TsSyntax.ts"; class Probe { public static print(): void { TsSyntax.lift(TsSyntax.syntax("")); } }',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_text/TsLineMap.ts',
          'import { TsSyntax as Adapter } from "./TsSyntax.ts"; const { lift: read } = Adapter;',
          1,
        ],
        [
          'src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts',
          'void import("typescript");',
          1,
        ],
        [
          'src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts',
          'import { DeviceTsConverter as Convert } from "@quillkit/host/script/ts_conversion"; class Probe { public static fromTs(): unknown { return Convert["toTs"]; } }',
          1,
        ],
        [
          'src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts',
          'import { TsViewPrinter } from "@quillkit/host/script/ts_text"; class Probe { public static fromTs(): unknown { const { render: recover } = TsViewPrinter; return recover; } }',
          1,
        ],
        [
          'src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts',
          'import { DeviceTsConverter } from "@quillkit/host/script/ts_conversion"; class Probe { public static print(): unknown { return DeviceTsConverter.toTs; } }',
          0,
        ],
        [
          'src/toolkit/script/language/format/ts_text/TsLineMap.ts',
          'import { MethodMapping } from "../ts_conversion/MethodMapping.ts";',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/MethodMapping.ts',
          'import { BodyWriter } from "../conversion/BodyWriter.ts";',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_conversion/MethodMapping.ts',
          'import { BescriptConverter } from "@quillkit/host/script/conversion";',
          1,
        ],
        [
          'src/toolkit/script/language/format/conversion/BodyWriter.ts',
          'import { TsViewAst } from "../ts_conversion/TsViewAst.ts";',
          1,
        ],
        [
          'test/modules/toolkit-script/ts_conversion.test.ts',
          'import compiler from "typescript"; class Probe { public static read(): void { const { getLeadingCommentRanges } = compiler; getLeadingCommentRanges("", 0); } }',
          1,
        ],
        [
          'src/toolkit/script/language/format/ts_text/TsSyntax.ts',
          'import { getLeadingCommentRanges as read } from "typescript";',
          0,
        ],
        [
          'src/toolkit/script/language/format/ts_text/TsLineMap.ts',
          'import type { TsViewBlock } from "../ts_conversion/TsViewAst.ts";',
          0,
        ],
      ]
      for (const [filePath, code, expected] of cases) {
        const [result]: ESLint.LintResult[] = await eslint.lintText(code, { filePath })
        assert.ok(result !== undefined)
        const diagnostics: readonly Linter.LintMessage[] = result.messages.filter(
          (message: Linter.LintMessage): boolean =>
            message.severity === 2 &&
            (message.ruleId === 'no-restricted-imports' ||
              (message.ruleId === 'no-restricted-syntax' &&
                // eslint-disable-next-line toolkit-test-regex/usage -- 筛选 TsSyntax、DTO 或生成入口这组独立的诊断分类。
                /TsSyntax|DTO|只有生成入口/u.test(message.message))),
        )
        assert.equal(diagnostics.length, expected, JSON.stringify(result.messages))
      }
    }, 60_000)
    test('ast-grep 区分代码与文本并拒绝结构坏味道', RulesTest.structural)
    test('Java 风格规则允许合法声明并拒绝各项违例', RulesTest.rules)
    test('载体索引仅允许结构操作写入', (): void => {
      const rejected: readonly string[] = [
        'new CreateDevice(carrier.id, 3, source)',
        "import { CarrierIndex } from '@quillkit/host/project-model/carrier-index'",
        'change.write(carrier.indexRelativePath, source)',
        'change.create(LogicalEntityPaths.carrierIndex(relativePath), source)',
      ]
      for (const source of rejected)
        assert.ok(
          RulesTest.diagnostics(source, 'src/toolkit/example.ts').some((message: string): boolean =>
            message.includes('carrier-ownership'),
          ),
        )
      const owner: string = 'src/toolkit/workspace/state/entities/transactions/EntityOperations.ts'
      const scenarios: readonly (readonly [string, boolean])[] = [
        ['updateCarrier', false],
        ['remove', true],
      ]
      for (const [method, expected] of scenarios) {
        const source: string = `class EntityOperations { private ${method}(): void { this.change.write(carrier.indexRelativePath, output.index) } }`
        assert.equal(
          RulesTest.diagnostics(source, owner).some((message: string): boolean =>
            message.includes('carrier-ownership'),
          ),
          expected,
        )
      }
    })
    test('文件代由作用域控制，拒绝业务层的基准、修订和代号比较', (): void => {
      const file: string = 'src/toolkit/workspace/delivery/inspection/Consumer.ts'
      for (const source of [
        'if (this.generation !== previous) return',
        'if (original.baseline === next.baseline) return',
        'Option.contains(this.snapshot, source)',
        'isDeepStrictEqual(a.revision, b.revision)',
        "import { EntityBaseline as Check } from './contract.ts'; Check.equals(a,b)",
      ])
        assert.ok(
          RulesTest.diagnostics(source, file).some((message: string): boolean =>
            message.includes('revision-ownership'),
          ),
        )
      assert.deepEqual(
        RulesTest.diagnostics('publish(snapshot); if (left.text === right.text) return', file),
        [],
      )
      assert.deepEqual(
        RulesTest.diagnostics(
          'if (old.revision === entry.revision) use(old)',
          'src/toolkit/workspace/state/files/ProjectFileTree.ts',
        ),
        [],
      )
    })
    test('生成器和缺少淘汰机制的缓存被静态拒绝', (): void => {
      const file: string = 'src/toolkit/workspace/delivery/example.ts'
      for (const source of [
        'class A { *read() { yield 1 } }',
        'async function* values() {}',
        'Effect.gen(function* () { yield* load() })',
      ])
        assert.ok(
          RulesTest.diagnostics(source, file).some((message: string): boolean =>
            message.includes('no-generators'),
          ),
        )
      const valid: string =
        '/** @cache-lifecycle request\n * @cache-owner Query.read\n * @cache-eviction 请求完成时释放\n */\nconst result = Effect.cached(read())'
      assert.deepEqual(RulesTest.diagnostics(valid, file), [])
      for (const source of [
        valid + '\nconst duplicate = Effect.cached(read())',
        '/** @cache-lifecycle request\n * @cache-owner Query.read\n */\nconst result = Effect.cached(read())',
      ])
        assert.ok(
          RulesTest.diagnostics(source, file).some((message: string): boolean =>
            message.includes('cache-lifecycle'),
          ),
        )
    })
    test('磁盘服务和原生 IO 限定到所属边界', (): void => {
      const consumer: string = 'src/toolkit/workspace/delivery/sample.ts'
      for (const source of [
        "import {readFile as load} from 'node:fs/promises'",
        "import * as io from 'fs'",
        "process.getBuiltinModule('fs')",
        "import { FileSystem as io } from 'effect'",
        "import {writeFile} from 'node:fs/promises'",
        "export * from 'node:fs'",
        "await import('write-file-atomic')",
      ]) {
        assert.ok(
          RulesTest.diagnostics(source, consumer).some((message: string): boolean =>
            message.includes('filesystem-boundary'),
          ),
        )
      }
      for (const source of [
        "export {NodeFileSystem} from '@effect/platform-node'",
        "import * as Runtime from 'effect'",
        "await import('effect/FileSystem')",
        "import { Effect as Runtime } from 'effect'",
      ]) {
        assert.ok(
          RulesTest.diagnostics(source, consumer).some((message: string): boolean =>
            message.includes('service-boundary'),
          ),
          source,
        )
      }
      for (const source of [
        "export * from '../files/ProjectFiles.ts'",
        "await import('../files/PlatformFiles.ts')",
        "import type { ProjectFiles as Disk } from '../files/ProjectFiles.ts'",
      ]) {
        assert.ok(
          RulesTest.diagnostics(source, consumer).some((message: string): boolean =>
            message.includes('file-tree-ownership'),
          ),
        )
      }
      assert.deepEqual(
        RulesTest.diagnostics(
          "import type { ProjectFileTree } from '../../files/ProjectFileTree.ts'",
          'src/toolkit/workspace/state/entities/sources/Sources.ts',
        ),
        [],
      )
    })
    test('稳定文件树是唯一正文缓存且来源只读取发布树', (): void => {
      for (const source of [
        'type Raw = Uint8Array; class Holder { constructor(private readonly files: Map<string, Raw>) {} }',
        'const files = new Map<string, Buffer>()',
        'class Originals { constructor(private readonly inputs: readonly EncodedEntityFile[]) {} }',
        'class Holder { private cache: Cache.Cache<string, readonly [string, Uint8Array]> }',
        'class Holder { private content = new Map<string, {bytes: Uint8Array}>() }',
      ])
        assert.ok(
          RulesTest.diagnostics(source, 'src/toolkit/workspace/delivery/read.ts').some(
            (message: string): boolean => message.includes('file-tree-ownership'),
          ),
        )
      assert.deepEqual(
        RulesTest.diagnostics(
          'class Index { private readonly revisions: Map<string, string> = new Map() }',
          'src/toolkit/workspace/state/entities/Index.ts',
        ),
        [],
      )
      const duplicated: string[] = RulesTest.diagnostics(
        'export class OtherFiles { private readonly contents: ReadonlyMap<string, Uint8Array> = new Map() }',
        'src/toolkit/workspace/state/entities/OtherFiles.ts',
      )
      assert.ok(
        duplicated.some((message: string): boolean => message.includes('file-tree-ownership')),
      )
      assert.deepEqual(
        RulesTest.diagnostics(
          'export class ProjectFileTree { private readonly contents: ReadonlyMap<string, Uint8Array> = new Map() }',
          'src/toolkit/workspace/state/files/ProjectFileTree.ts',
        ),
        [],
      )
      assert.ok(
        RulesTest.diagnostics(
          "import type { ProjectFiles } from '../../files/ProjectFiles.ts'",
          'src/toolkit/workspace/state/entities/sources/Sources.ts',
        ).some((message: string): boolean => message.includes('file-tree-ownership')),
      )
    })
    test('测试质量门禁拒绝源码文本断言并允许结构化结果', RulesTest.testQuality)
    test('SonarJS 拒绝恒真断言并允许渲染结果断言', RulesTest.testTrivialAssertions)
  }

  private static diagnostics(source: string, relativePath: string): string[] {
    const parsed: ReturnType<typeof TypeScriptSource.parse> = TypeScriptSource.parse(
      source,
      relativePath,
    )
    const messages: Linter.LintMessage[] = new Linter().verify(
      source,
      javaStyle({ ...CodebaseConfiguration.style, typed: false }),
      relativePath,
    )
    const rules: readonly string[] = [
      'java-style/no-union',
      'java-style/no-inline-object',
      'java-style/nominal-class',
      'java-style/typed-dictionary',
      'java-style/no-type-alias',
      'java-style/no-any',
      'java-style/no-computed-type',
      'java-style/require-fallback-reason',
    ]
    return [
      ...StructuralRules.check(parsed),
      ...messages.flatMap((item: Linter.LintMessage): string[] =>
        item.ruleId !== null && rules.includes(item.ruleId) ? [item.ruleId] : [],
      ),
    ]
  }

  private static structural(this: void): void {
    for (const [source, expected] of [
      ['const value: string | Buffer = read()', 'java-style/no-union'],
      ['const value: Array<string | number> = read()', 'java-style/no-union'],
      ['const cached: Options | null = resolve()', 'java-style/no-union'],
      ["const mode: 'build' | null = parse()", 'java-style/no-union'],
      ['const value: { id: number } = find()', 'java-style/no-inline-object'],
      ['const value: Array<{ id: number }> = findAll()', 'java-style/no-inline-object'],
      ['const schema: z.ZodObject<{ id: z.ZodString }> = build()', 'java-style/no-inline-object'],
      ['interface Nested { readonly head: { ref: string } }', 'java-style/no-inline-object'],
      [
        'export class PublicOnly { public value(): number { return 1 } }',
        'java-style/nominal-class',
      ],
      [
        "export class OnlyStatic { private static readonly token: string = 'x'; public value(): number { return 1 } }",
        'java-style/nominal-class',
      ],
      ['const value = JSON.parse(text)', 'validate-json-input'],
      ['function read(): unknown { return JSON.parse(text) }', 'validate-json-input'],
      ['const schema = z.object({ id: z.string() })', 'named-schema'],
      [
        'function build(): unknown { return z.strictObject({ id: z.string() }).parse(input) }',
        'named-schema',
      ],
      [
        'export class Sample { public f(x: Input): Output { return this.g(x) } }',
        'no-passthrough-method',
      ],
      [
        'export class Sample { public f(x: Input): Promise<Output> { return await this.g(x) } }',
        'no-passthrough-method',
      ],
      [
        'export class Sample { public write(message: string): void { this.output.append(message) } }',
        'no-passthrough-method',
      ],
      ['const value: Record<string, unknown> = read()', 'java-style/typed-dictionary'],
      ['const value: Map<string, object> = read()', 'java-style/typed-dictionary'],
      [
        'const value: Record<string, Record<string, string>> = read()',
        'java-style/typed-dictionary',
      ],
      ['interface Index { readonly [key: string]: unknown }', 'java-style/typed-dictionary'],
      ['type Sample = { id: number }', 'java-style/no-type-alias'],
      ['type Sample = (input: string) => number', 'java-style/no-type-alias'],
      ['type Sample = string | number', 'java-style/no-union'],
      ["type Sample = 'a' | 1", 'java-style/no-union'],
      ['type Sample = ReadonlyArray<string>', 'java-style/no-type-alias'],
      ["const mode: 'build' | 'test' = parse()", 'java-style/no-union'],
      ["function pick(input: 'build' | 'test'): void {}", 'java-style/no-union'],
      ["function mode(): 'build' | 'test' { return 'build' }", 'java-style/no-union'],
      ['function pick(input: number | null): void {}', 'java-style/no-union'],
      ['const pattern = /ab+c/', 'no-regex-literal'],
      ['const matched: boolean = /ab+c/.test(input)', 'no-regex-literal'],
      ["const pattern = new RegExp('ab+c')", 'no-regex-constructor'],
      ["const pattern = RegExp('ab+c')", 'no-regex-constructor'],
      [
        "import { Cache } from 'effect'\nfunction make(): void { const cache: Cache.Cache<string, string> = yield* Cache.make({ capacity: 1, lookup: () => Effect.succeed('x') }) }",
        'cache-lifecycle',
      ],
      [
        "import { Effect } from 'effect'\nfunction read(): void { /** @cache-lifecycle workspace */ const value: Effect.Effect<number> = yield* Effect.cached(Effect.succeed(1)) }",
        'cache-lifecycle',
      ],
    ]) {
      assert.ok(source !== undefined && expected !== undefined)
      assert.ok(
        RulesTest.diagnostics(source, 'sample.ts').some((message: string): boolean =>
          message.includes(expected),
        ),
        expected + ': ' + source,
      )
      assert.deepEqual(
        RulesTest.diagnostics('const text = ' + JSON.stringify(source), 'sample.ts'),
        [],
      )
    }
    const fallbackDiagnostics: (source: string) => string[] = (source: string): string[] =>
      RulesTest.diagnostics(source, 'sample.ts').filter((message: string): boolean =>
        message.includes('java-style/require-fallback-reason'),
      )
    assert.equal(fallbackDiagnostics('const value = options.timeout ?? Defaults.timeout').length, 1)
    assert.equal(fallbackDiagnostics('const value = first ?? second ?? third').length, 2)
    assert.equal(fallbackDiagnostics('function read(): void { target ??= defaultValue }').length, 1)
    assert.equal(
      fallbackDiagnostics('/** @fallback */\nfunction read(): string { return value ?? "" }')
        .length,
      2,
    )
    assert.equal(
      fallbackDiagnostics(
        '/** @fallback 名称未提供时由协议使用公开工具名。 */\nfunction read(): string { return label ?? name }',
      ).length,
      0,
    )
    assert.equal(
      fallbackDiagnostics(
        '/** @fallback 首次使用时创建快照。 */\nfunction read(): string { target ??= snapshot; return target ?? "" }',
      ).length,
      1,
    )
    assert.equal(
      fallbackDiagnostics(
        '/** @fallback 名称未提供时由协议使用公开工具名。 */\nclass Sample { public read(): string { return label ?? name } }',
      ).length,
      2,
    )
    assert.equal(fallbackDiagnostics('const text = "value ?? empty"').length, 0)
    for (const source of [
      "import { writeFile as save } from 'node:fs/promises'",
      "import fs from 'node:fs'",
      "export * from 'fs'",
      "await import('write-file-atomic')",
    ]) {
      assert.ok(
        RulesTest.diagnostics(source, 'src/toolkit/workspace/delivery/sample.ts').some(
          (message: string): boolean => message.includes('filesystem-boundary'),
        ),
      )
      assert.deepEqual(
        RulesTest.diagnostics(source, 'src/toolkit/workspace/state/files/PlatformFiles.ts'),
        [],
      )
    }
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\n/**\n * @format-exempt sample-exempt\n */\npublic valid(input: string): boolean { return /a+/.test(input) }\n}',
        'sample.ts',
      ),
      [],
    )
    assert.ok(
      RulesTest.diagnostics(
        'export class Sample {\npublic a(input: string): boolean { return /a+/.test(input) }\n/**\n * @format-exempt sample-exempt\n */\npublic b(input: string): boolean { return /b+/.test(input) }\n}',
        'sample.ts',
      ).some((message: string): boolean => message.includes('no-regex-literal')),
    )
    assert.deepEqual(RulesTest.diagnostics('const value = String(input)', 'sample.ts'), [])
    assert.deepEqual(
      RulesTest.diagnostics(
        "enum Mode { Build = 'build', Test = 'test' }\nconst mode: Mode = Mode.Build",
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        "enum Mode { Build = 'build', Test = 'test' }\nfunction pick(input: Mode): void {}",
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'function read(): unknown {\n/** @cache-lifecycle request\n * @cache-owner sample.read\n * @cache-eviction 随请求结束释放\n */\nreturn Effect.cached(Effect.succeed(1)) }',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        "import { LRUCache } from 'lru-cache'\nclass Service { private constructor() {} static open(): unknown {\n/** @cache-lifecycle workspace\n * @cache-owner Service.open\n * @cache-eviction 工作区关闭释放\n */\n const cache = new LRUCache({max:128}); return cache } onModuleDestroy(): void {} }",
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('const value = schema.parse(JSON.parse(text))', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('const value = schema.safeParse(JSON.parse(text))', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'const schema: z.ZodType<Input> = z.object({ id: z.string() })',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(RulesTest.diagnostics('if (value === undefined) { return }', 'sample.ts'), [])
    assert.deepEqual(
      RulesTest.diagnostics(
        'interface Range { readonly start: number; readonly end: number }\nconst value: Range = pick()',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('const pair: [string, number] = split()', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('const score: (input: string) => number = grade()', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sealed { private constructor() {} public static value(): number { return 1 } }',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('try { work() } catch (error) { return { error } }', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'try { work() } catch (error) { log("return ", error); throw error }',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'interface Contract { f(x: Input): Output }\nexport class Sample implements Contract { private constructor() {} public f(x: Input): Output { return this.g(x) } }',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'class Base { private constructor() {} public f(x: Input): Output { return this.g(wrap(x)) } }\nexport class Sample extends Base { private constructor() { super() } public override f(x: Input): Output { return this.g(x) } }',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample { private constructor() {} public f(x: Input): Output { return this.g(wrap(x)) } }',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample { private constructor() {} public f(x: Input): readonly Output[] { return this.g(x).map(scale) } }',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\nprivate steps(): number {\nconst first: number = 1\nconst second: number = 2\nconst third: number = 3\nconst fourth: number = 4\nreturn first + second + third + fourth\n}\npublic value(): number { return this.steps() + 1 }\n}',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\n/**\n * @format-exempt sample-exempt\n */\npublic f(x: Input): Output { return this.g(x) }\n}',
        'sample.ts',
      ),
      [
        'sample.ts:3: no-passthrough-method 纯转发壳必须消除：零加工转发没有承载行为；确需保留时使用方法级 @passthrough-exempt 理由标签。',
      ],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\n/**\n * @passthrough-exempt 外部契约转发\n */\npublic f(x: Input): Output { return this.g(x) }\n}',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('const value: Map<string, number> = read()', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        "enum Key { A = 'a', B = 'b' }\nconst value: Record<Key, number> = read()",
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('const value: Record<string, Device> = read()', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics('interface Index { readonly [key: string]: number }', 'sample.ts'),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\npublic f(x: Input): Output { return (this.g(x)) }\n}',
        'sample.ts',
      ),
      [
        'sample.ts:3: no-passthrough-method 纯转发壳必须消除：零加工转发没有承载行为；确需保留时使用方法级 @passthrough-exempt 理由标签。',
      ],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\nprivate pass(x: Input): Output { return this.g(x) }\npublic run(x: Input): Output { return this.pass(x) }\n}',
        'sample.ts',
      ),
      [
        'sample.ts:3: no-passthrough-method 纯转发壳必须消除：零加工转发没有承载行为；确需保留时使用方法级 @passthrough-exempt 理由标签。',
        'sample.ts:4: no-passthrough-method 纯转发壳必须消除：零加工转发没有承载行为；确需保留时使用方法级 @passthrough-exempt 理由标签。',
      ],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\npublic close(): Promise<void> { await this.context.close() }\n}',
        'sample.ts',
      ),
      [
        'sample.ts:3: no-passthrough-method 纯转发壳必须消除：零加工转发没有承载行为；确需保留时使用方法级 @passthrough-exempt 理由标签。',
      ],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\npublic finish(): void { this.database.exec("DELETE FROM rebase_input;") }\n}',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\npublic static create(): Sample { return new Sample() }\n}',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        'export class Sample {\nprivate constructor() {}\n/**\n * @passthrough-exempt 子节点保存在本对象的 childNodes\n */\npublic addChild(child: Node): void { this.childNodes.push(child) }\n}',
        'sample.ts',
      ),
      [],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        "import { posix } from 'node:path'\nposix.join(root, 'list.json')",
        'src/toolkit/workspace/state/entities/sample.ts',
      ),
      [
        'src/toolkit/workspace/state/entities/sample.ts:2: entity-paths 实体固定文件名必须经 LogicalEntityPaths 生成，禁止在业务层拼接。',
      ],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        "const path = primary + '.guid'",
        'src/toolkit/workspace/state/entities/sample.ts',
      ),
      [
        'src/toolkit/workspace/state/entities/sample.ts:1: entity-paths 实体派生路径必须经 LogicalEntityPaths 生成，禁止复制路径公式。',
      ],
    )
    assert.deepEqual(
      RulesTest.diagnostics(
        "const path = primary + '.guid'",
        'src/toolkit/project/LogicalEntityPaths.ts',
      ),
      [],
    )
  }

  private static async testTrivialAssertions(this: void): Promise<void> {
    const eslint: ESLint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: CodebaseConfiguration.create(
        [],
        ['test/modules/**/*.ts'],
        new Map<string, readonly string[]>(),
        Option.some({
          project: 'test/data/lint/tsconfig.json',
          tsconfigRootDir: process.cwd(),
          disallowAutomaticSingleRunInference: true,
        }),
      ),
    })
    const cases: readonly (readonly [string, readonly number[]])[] = [
      [
        "import assert from 'node:assert/strict'\nassert.ok(true)\nassert.equal(render().visibleNodes.length, 1)",
        [2],
      ],
      [
        "import { expect } from 'vitest'\nexpect(true).toBeTruthy()\nexpect(render().visibleNodes).toContain('sprite')",
        [2],
      ],
      [
        "import { expect } from 'vitest'\nconst expected: boolean = true\nexpect(expected).toBe(true)",
        [3],
      ],
      [
        "import assert from 'node:assert/strict'\nassert.deepEqual(render().visibleNodes, ['sprite'])",
        [],
      ],
    ]
    for (const [source, lines] of cases) {
      const [result]: ESLint.LintResult[] = await eslint.lintText(source, {
        filePath: 'test/modules/tools/style_rules.test.ts',
      })
      assert.ok(result !== undefined)
      assert.deepEqual(
        result.messages
          .filter(
            (message: Linter.LintMessage): boolean =>
              message.ruleId === 'sonarjs/no-trivial-assertions' && message.severity === 2,
          )
          .map((message: Linter.LintMessage): number => message.line),
        lines,
      )
    }
  }
}
