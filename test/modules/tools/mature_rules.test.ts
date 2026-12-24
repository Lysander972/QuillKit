import { test, afterAll } from 'vitest'
import assert from 'node:assert/strict'
import { ESLint, Linter } from 'eslint'
import tseslint from 'typescript-eslint'
import { CodebaseConfiguration } from '../../../tools/governance/coding/eslint/CodebaseConfiguration.ts'

/** @anchor mature-rule-composition */
export class MatureRulesTest {
  private constructor() {}

  private static diagnostics(source: string, relativePath: string): Linter.LintMessage[] {
    const messages: Linter.LintMessage[] = new Linter().verify(
      source,
      [
        ...CodebaseConfiguration.create(
          ['src/**/*.{ts,tsx}', 'tools/**/*.{ts,tsx}'],
          ['test/modules/**'],
        ),
        tseslint.configs.disableTypeChecked,
      ],
      relativePath,
    )
    assert.ok(!messages.some((message: Linter.LintMessage): boolean => message.fatal === true))
    return messages
  }

  /**
   * @anchor mature-rule-replacements
   * @anchor fallback-diagnostics
   */
  private static replacements(this: void): void {
    const rejected: readonly [string, string][] = [
      ['const value = input!', '@typescript-eslint/no-non-null-assertion'],
      ['const value: string | undefined = find()', 'java-style/declarations'],
      ['try { work() } catch {}', 'no-empty'],
      ['Reflect.get(input, key); Reflect["get"](input, key)', 'no-restricted-globals'],
      ['input.trim(); input["toUpperCase"]()', 'no-restricted-properties'],
      ['const result = { ...(input ?? {}) }', 'unicorn/no-useless-fallback-in-spread'],
      ['const result = new Set(input ?? [])', 'unicorn/no-useless-collection-argument'],
      ['try { work() } catch (error) { throw error }', 'no-useless-catch'],
      ['try { work() } catch { throw new Error("failed") }', 'preserve-caught-error'],
      [
        'try { work() } catch ({ message }) { throw new Error(message, { cause: other }) }',
        'preserve-caught-error',
      ],
      ['if (left == right) return false', 'eqeqeq'],
      ['if (left != right) return false', 'eqeqeq'],
    ]
    for (const [source, ruleId] of rejected) {
      assert.ok(
        MatureRulesTest.diagnostics(source, 'tools/sample.ts').some(
          (message: Linter.LintMessage): boolean => message.ruleId === ruleId,
        ),
        ruleId + ': ' + source,
      )
      assert.ok(
        !MatureRulesTest.diagnostics(
          'export class Sample { private constructor() {} public static read(): string { return ' +
            JSON.stringify(source) +
            ' } }',
          'tools/sample.ts',
        ).some((message: Linter.LintMessage): boolean => message.ruleId === ruleId),
        ruleId + ': text: ' + source,
      )
    }
    const allowed: readonly [string, string][] = [
      ['try { work() } catch { /* 释放失败不覆盖原始错误 */ }', 'no-empty'],
      ['const result = [...(input ?? [])]', 'unicorn/no-useless-fallback-in-spread'],
      [
        'try { work() } catch (error) { throw new Error("failed", { cause: error }) }',
        'preserve-caught-error',
      ],
    ]
    for (const [source, ruleId] of allowed) {
      assert.ok(
        !MatureRulesTest.diagnostics(source, 'tools/sample.ts').some(
          (message: Linter.LintMessage): boolean => message.ruleId === ruleId,
        ),
        ruleId + ': ' + source,
      )
    }
  }

  /** @anchor mature-sonar-rules */
  private static sonar(this: void): void {
    const rejected: readonly [string, string][] = [
      ['try { first(); second() } catch (error) { return false }', 'sonarjs/no-ignored-exceptions'],
      ['function run() { let value = work(); value = 2; return value }', 'sonarjs/no-dead-store'],
      ['if (ready) { work() } else { work() }', 'sonarjs/no-all-duplicated-branches'],
      [
        'function first() {\nprepare()\nwork()\nreturn finish()\n}\nfunction second() {\nprepare()\nwork()\nreturn finish()\n}',
        'sonarjs/no-identical-functions',
      ],
    ]
    for (const [source, ruleId] of rejected) {
      assert.ok(
        MatureRulesTest.diagnostics(source, 'tools/sample.ts').some(
          (message: Linter.LintMessage): boolean => message.ruleId === ruleId,
        ),
        ruleId + ': ' + source,
      )
    }
    const catchMessages: readonly (string | null)[] = MatureRulesTest.diagnostics(
      'try { first(); second() } catch (error) {}',
      'tools/sample.ts',
    )
      .filter(
        (message: Linter.LintMessage): boolean =>
          message.ruleId === 'no-empty' || message.ruleId === 'sonarjs/no-ignored-exceptions',
      )
      .map((message: Linter.LintMessage): string | null => message.ruleId)
    assert.deepEqual(catchMessages, ['sonarjs/no-ignored-exceptions', 'no-empty'])
  }

  /** @anchor mature-rule-composition */
  private static async exemptions(this: void): Promise<void> {
    const eslint: ESLint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: [
        ...CodebaseConfiguration.create(['tools/**/*.{ts,tsx}'], ['test/modules/**']),
        tseslint.configs.disableTypeChecked,
      ],
    })
    const exemptSource: string =
      'class Sample {\n// eslint-disable-next-line no-restricted-properties -- 外部输入边界需要去除协议定界空白。\npublic read(input: string): string { return input.trim().toLowerCase() }\n}'
    const results: ESLint.LintResult[][] = await Promise.all(
      [
        exemptSource,
        'class Sample { public read(input: string): string { return input.trim() } }',
        exemptSource.replace('input.trim().toLowerCase()', 'Reflect.get(input, "value").trim()'),
        exemptSource +
          '\nclass Other { public read(input: string): string { return input.trim() } }',
        exemptSource.replace(' -- 外部输入边界需要去除协议定界空白。', ''),
        exemptSource.replace(
          '// eslint-disable-next-line no-restricted-properties -- 外部输入边界需要去除协议定界空白。',
          '/* eslint-disable no-restricted-properties -- 外部输入边界需要去除协议定界空白。 */',
        ),
        exemptSource.replace('no-restricted-properties --', 'no-restricted-globals --'),
      ].map((source: string): Promise<ESLint.LintResult[]> =>
        eslint.lintText(source, { filePath: 'tools/sample.ts' }),
      ),
    )
    assert.deepEqual(
      results.map((result: readonly ESLint.LintResult[]): readonly (string | null)[] =>
        result
          .flatMap((entry: ESLint.LintResult): Linter.LintMessage[] => entry.messages)
          .filter(
            (message: Linter.LintMessage): boolean =>
              message.ruleId === 'no-restricted-properties' ||
              message.ruleId === 'no-restricted-globals' ||
              message.ruleId?.startsWith('eslint-comments/') === true,
          )
          .map((message: Linter.LintMessage): string | null => message.ruleId),
      ),
      [
        [],
        ['no-restricted-properties'],
        ['no-restricted-globals'],
        ['no-restricted-properties'],
        ['eslint-comments/require-description'],
        ['eslint-comments/no-use'],
        [
          'eslint-comments/no-restricted-disable',
          'no-restricted-properties',
          'no-restricted-properties',
        ],
      ],
    )
  }

  static {
    test('JavaScript 模块与 TypeScript 同样禁止松散相等', (): void => {
      for (const source of ['if (left == right) return', 'export const same = value != other']) {
        assert.ok(
          MatureRulesTest.diagnostics(source, 'tools/sample.ts').some(
            (message: Linter.LintMessage): boolean => message.ruleId === 'eqeqeq',
          ),
          source,
        )
        assert.ok(
          MatureRulesTest.diagnostics(source, 'tools/sample.mjs').some(
            (message: Linter.LintMessage): boolean => message.ruleId === 'eqeqeq',
          ),
          source,
        )
      }
    })

    test('检查层由入口注入文件清单与架构模型', (): void => {
      const path: string = 'tools/cli/checks/CheckSample.ts'
      const prohibited: string =
        "import { ArchitectureProject as Project } from '@lilysandros/requirements-trace/ArchitectureProject'"
      const injected: string =
        "import type { ArchitectureSnapshot } from '@lilysandros/requirements-trace/ArchitectureProject'"
      assert.equal(
        MatureRulesTest.diagnostics(prohibited, path).filter(
          (message: Linter.LintMessage): boolean => message.ruleId === 'no-restricted-imports',
        ).length,
        1,
      )
      assert.equal(
        MatureRulesTest.diagnostics(injected, path).some(
          (message: Linter.LintMessage): boolean => message.ruleId === 'no-restricted-imports',
        ),
        false,
      )
    })

    test('Lint 配置自举检查正则字段和选择器，豁免必须逐行有理由', (): void => {
      const path: string = 'tools/governance/coding/eslint/CodebaseConfiguration.ts'
      for (const expression of [
        '{ regex: "^hjson" }',
        '{ selector: "CallExpression:has(> Literal[value=/^hjson$/])" }',
        '{ selector: "Program > :matches(Literal[value=/^hjson$/], Identifier)" }',
        '{ other: /test/ }',
        '{ other: globalThis["RegExp"]("^hjson") }',
      ]) {
        const source: string =
          'class Sample { private constructor() {} public static create(): object { return ' +
          expression +
          ' } }'
        assert.equal(
          MatureRulesTest.diagnostics(source, path).filter(
            (message: Linter.LintMessage): boolean =>
              message.ruleId === 'toolkit-regex/configuration',
          ).length,
          1,
        )
      }
      const scoped: string = [
        'class Sample { private constructor() {} public static create(): object {',
        '// eslint-disable-next-line toolkit-regex/configuration -- 仅用于验证规则接受逐行注明理由的豁免。',
        'return { selector: "Literal[value=/^one$/]" }',
        '} }',
        'class Second { private constructor() {} public static create(): object { return { selector: "Literal[value=/^two$/]" } } }',
      ].join('\n')
      const result: readonly Linter.LintMessage[] = MatureRulesTest.diagnostics(scoped, path)
      assert.deepEqual(
        result.map((message: Linter.LintMessage): readonly [string | null, number] => [
          message.ruleId,
          message.line,
        ]),
        [['toolkit-regex/configuration', 5]],
      )
      assert.deepEqual(
        MatureRulesTest.diagnostics(
          'class Sample { private constructor() {} public static create(): object { return { selector: \'Literal[value="/text/"]\' } } }',
          path,
        ),
        [],
      )
    })
    test('Hjson 格式入口拒绝手写文本和缩进', (): void => {
      const paths: readonly string[] = [
        'src/toolkit/foundation/hjson/HjsonDocument.ts',
        'src/toolkit/canvas/CanvasHjson.ts',
      ]
      for (const path of paths) {
        for (const expression of ['head + body', 'parts.join("\\n")', '" ".repeat(depth)']) {
          assert.ok(
            MatureRulesTest.diagnostics(
              `export class Sample { public static write(): string { return ${expression} } }`,
              path,
            ).some((message: Linter.LintMessage): boolean =>
              message.message.startsWith('Hjson 转换'),
            ),
            expression,
          )
        }
      }
    })
    test('只有统一纯计算边界可以加载官方 Hjson 库', (): void => {
      const consumer: string = 'tools/sample.ts'
      const owner: string = 'src/toolkit/foundation/hjson/HjsonDocument.ts'
      for (const source of [
        "import Hjson from 'hjson'",
        "export { parse } from 'hjson/lib/hjson.js'",
      ]) {
        assert.ok(
          MatureRulesTest.diagnostics(source, consumer).some(
            (message: Linter.LintMessage): boolean =>
              message.ruleId === 'toolkit-hjson/module-boundary',
          ),
        )
      }
      assert.ok(
        MatureRulesTest.diagnostics("await import('hjson')", consumer).some(
          (message: Linter.LintMessage): boolean => message.message.startsWith('Hjson 语法'),
        ),
      )
      assert.deepEqual(
        MatureRulesTest.diagnostics("import Hjson from 'hjson'", owner).filter(
          (message: Linter.LintMessage): boolean => message.message.startsWith('Hjson 语法'),
        ),
        [],
      )
    })
    test('游戏实体的格式边界拒绝第二套解码器', (): void => {
      const rejected: readonly (readonly [string, string, string])[] = [
        [
          'JSON.parse(document)',
          'src/toolkit/workspace/state/entities/transactions/EntityOperations.ts',
          'HjsonDocument',
        ],
        [
          'globalThis["JSON"].stringify(tree)',
          'src/toolkit/project/FileEntities.ts',
          'HjsonDocument',
        ],
        [
          'const { parse } = JSON',
          'src/toolkit/script/language/format/device_context/ScriptList.ts',
          'HjsonDocument',
        ],
        [
          "import { parse } from 'jsonc-parser'",
          'src/toolkit/workspace/state/entities/sources/LogicalEntitySources.ts',
          'HjsonDocument',
        ],
      ]
      for (const [source, path, diagnostic] of rejected) {
        assert.ok(
          MatureRulesTest.diagnostics(source, path).some((message: Linter.LintMessage): boolean =>
            message.message.includes(diagnostic),
          ),
          source,
        )
      }
      assert.deepEqual(
        MatureRulesTest.diagnostics(
          'import { HjsonDocument } from "@quillkit/host/hjson"; export class Sample { private constructor() {} public static read(source: string): object { return HjsonDocument.parse(source) } }',
          'src/toolkit/workspace/state/entities/transactions/EntityOperations.ts',
        ),
        [],
      )
    })
    test('实现代码拒绝原生裸异常的构造、直接调用与常用别名', (): void => {
      const source: string = [
        'new Error("failure")',
        'Error("failure")',
        'new AggregateError([], "failure")',
        'new globalThis.TypeError("failure")',
        'new globalThis["Error"]("failure")',
        'const Constructor: ErrorConstructor = Error',
      ].join('\n')
      const example: string =
        'export class Sample { public static run(): void {\n' + source + '\n} }'
      assert.equal(
        MatureRulesTest.diagnostics(example, 'tools/sample.ts').filter(
          (message: Linter.LintMessage): boolean => message.ruleId === 'java-style/named-errors',
        ).length,
        6,
      )
      const typed: string =
        'class SampleFailure extends Error { declare private readonly brand: never }\nexport class Sample { private constructor() {} public static run(cause: object): Error { return cause instanceof Error ? cause : new SampleFailure("failure", { cause }) } }'
      assert.deepEqual(MatureRulesTest.diagnostics(typed, 'tools/sample.ts'), [])
      const caught: string =
        'export class Sample { public static run(): void { try { work() } catch (cause) { throw new Failure("example", "处理失败", {}) } } }'
      assert.ok(
        MatureRulesTest.diagnostics(caught, 'tools/sample.ts').some(
          (message: Linter.LintMessage): boolean => message.ruleId === 'preserve-caught-error',
        ),
      )
      assert.ok(
        MatureRulesTest.diagnostics(
          caught.replace('{})', '{}, { cause })'),
          'tools/sample.ts',
        ).every(
          (message: Linter.LintMessage): boolean => message.ruleId !== 'preserve-caught-error',
        ),
      )
    })
    test('哈希计算只允许架构白名单声明，且不能用注释关闭', (): void => {
      const source: string =
        "import { createHash } from 'node:crypto'\nexport class Sample { public static run(): string { return createHash('sha256').digest('hex') } }"
      assert.ok(
        MatureRulesTest.diagnostics(source, 'tools/sample.ts').some(
          (message: Linter.LintMessage): boolean => message.ruleId === 'toolkit-hash/computation',
        ),
      )
      const config: readonly Linter.Config[] = [
        ...CodebaseConfiguration.create(
          ['src/**/*.{ts,tsx}', 'tools/**/*.{ts,tsx}'],
          ['test/modules/**'],
          new Map([['tools/cli/CheckJsonSchemas.ts', ['Sample.run']]]),
        ),
        tseslint.configs.disableTypeChecked,
      ]
      const lintHashes: (content: string) => readonly number[] = (
        content: string,
      ): readonly number[] => {
        const messages: readonly Linter.LintMessage[] = new Linter().verify(
          content,
          [...config],
          'tools/cli/CheckJsonSchemas.ts',
        )
        assert.ok(messages.every((message: Linter.LintMessage): boolean => message.fatal !== true))
        return messages
          .filter(
            (message: Linter.LintMessage): boolean => message.ruleId === 'toolkit-hash/computation',
          )
          .map((message: Linter.LintMessage): number => message.line)
      }
      assert.deepEqual(lintHashes(source), [])
      assert.deepEqual(lintHashes(source.replace('static run', 'static other')), [2])
      const disabled: readonly Linter.LintMessage[] = MatureRulesTest.diagnostics(
        '// eslint-disable-next-line toolkit-hash/computation -- 伪造理由\n' + source,
        'tools/sample.ts',
      )
      assert.ok(
        disabled.some(
          (message: Linter.LintMessage): boolean =>
            message.ruleId === 'eslint-comments/no-restricted-disable',
        ),
      )
    })
    test('成熟规则替换坏味道并隔离代码文本', MatureRulesTest.replacements)
    test.each(['tools/sample.ts', 'test/modules/sample.test.ts', 'tools/sample.mjs'])(
      '检查 %s 的 JSON 往返拷贝',
      (relativePath: string): void => {
        const rule: string = 'unicorn/prefer-structured-clone'
        assert.equal(
          MatureRulesTest.diagnostics(
            'const copy = JSON.parse(JSON.stringify(value))',
            relativePath,
          ).filter((message: Linter.LintMessage): boolean => message.ruleId === rule).length,
          1,
        )
        for (const source of [
          'const copy = structuredClone(value)',
          'const text = JSON.stringify(value)',
          'const value = JSON.parse(text)',
          'const value = JSON.parse(JSON.stringify(payload), reviver)',
        ]) {
          assert.equal(
            MatureRulesTest.diagnostics(source, relativePath).some(
              (message: Linter.LintMessage): boolean => message.ruleId === rule,
            ),
            false,
            source,
          )
        }
      },
    )
    test('SonarJS 规则保留原生重叠诊断', MatureRulesTest.sonar)
    test('格式豁免只影响合法声明范围', MatureRulesTest.exemptions)
    afterAll((): void => {
      process.stdout.write(
        '成熟规则内存样例：夹具实际写入 0 文件，累计 0 字节，最大文件 0 字节。\n',
      )
    })
  }
}
