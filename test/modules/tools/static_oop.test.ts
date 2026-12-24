import { TypeScriptSource } from '../../../tools/governance/source/typescript-source.ts'
import assert from 'node:assert/strict'
import { Linter } from 'eslint'
import { javaStyle } from 'ts-java-rules'
import { CodebaseConfiguration } from '../../../tools/governance/coding/eslint/CodebaseConfiguration.ts'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'vitest'
import type ts from 'typescript'
import {
  ModuleImportRules,
  StructuralRules,
  type SourcePackage,
} from '../../../tools/governance/coding/eslint/StructuralRules.ts'

export class StaticOopTest {
  private constructor() {}

  private static lint(
    rules: readonly string[],
    source: ts.SourceFile,
    previous: string,
  ): Linter.LintMessage[] {
    const baseline: ReadonlyMap<string, string> = new Map([[source.fileName, previous]])
    const messages: Linter.LintMessage[] = new Linter().verify(
      source.text,
      javaStyle({ ...CodebaseConfiguration.style, typed: false, baseline }),
      source.fileName,
    )
    assert.deepEqual(
      messages.filter((item: Linter.LintMessage): boolean => item.fatal === true),
      [],
    )
    return messages.filter(
      (item: Linter.LintMessage): boolean => item.ruleId !== null && rules.includes(item.ruleId),
    )
  }

  private static readonly boundaries: readonly string[] = [
    'java-style/no-reflection',
    'java-style/no-internal-unknown',
    'java-style/catch-dispatch',
  ]

  static {
    test('联合棘轮区分声明、参数及嵌套泛型，允许删除历史违规', (): void => {
      const relativePath: string = 'sample.ts'
      const before: string = 'interface Requests { load(value: Left.Input | Box<Right>): void }'
      assert.deepEqual(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse('// 注释\n' + before, relativePath),
          before,
        ),
        [],
      )
      assert.deepEqual(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse('interface Requests {}', relativePath),
          before,
        ),
        [],
      )
      assert.deepEqual(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse('type Text = "A | B"', relativePath),
          before,
        ),
        [],
      )
      for (const changed of [
        before.replace('load', 'save'),
        before.replace('value', 'target'),
        'interface Requests { load(value: Box<Left | Right>): void }',
        "type Mode = 'build' | 'test'",
      ]) {
        assert.equal(
          StaticOopTest.lint(
            ['java-style/no-union'],
            TypeScriptSource.parse(changed, relativePath),
            before,
          ).length,
          1,
        )
      }
    })

    test('枚举直接作为类型通过，字符串投影受棘轮约束', (): void => {
      const declaration: string = "enum Mode { Build = 'build', Test = 'test' }\n"
      const direct: string = declaration + 'const mode: Mode = Mode.Build'
      const projectedType: string = `\`\${Mode}\``
      const projected: string = declaration + 'type Projected = ' + projectedType
      const nested: string = declaration + 'interface Job { mode: Option<' + projectedType + '> }'
      const imported: string =
        "import type { Mode } from './mode.ts'\ntype Projected = " + projectedType
      const indexed: string =
        'interface Modes { build: "build"; test: "test" }\ntype Choice = Modes[keyof Modes]'
      assert.deepEqual(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(direct, 'sample.ts'),
          projected,
        ),
        [],
      )
      assert.deepEqual(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(projected, 'sample.ts'),
          projected,
        ),
        [],
      )
      assert.equal(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(projected, 'sample.ts'),
          direct,
        ).length,
        1,
      )
      assert.equal(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(nested, 'sample.ts'),
          projected,
        ).length,
        1,
      )
      assert.equal(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(imported, 'sample.ts'),
          '',
        ).length,
        1,
      )
      assert.equal(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(indexed, 'sample.ts'),
          '',
        ).length,
        1,
      )
      assert.equal(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(indexed.replace('keyof Modes', '(keyof Modes)'), 'sample.ts'),
          '',
        ).length,
        1,
      )
      assert.equal(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(projected.replace('`', '`prefix:'), 'sample.ts'),
          '',
        ).length,
        1,
      )
    })

    test('计算索引不能绕过棘轮，单个字面量键仍可使用', (): void => {
      const members: string = 'interface Modes { build: "build"; test: "test" }\n'
      for (const projection of [
        members + 'type Keys = keyof Modes\ntype Choice = Modes[Keys]',
        members + 'type Choice<Key extends keyof Modes> = Modes[Key]',
        "import type { Modes, Keys } from './modes.ts'\ntype Choice = Modes[Keys]",
        "type Choice = readonly ['build', 'test'][number]",
      ]) {
        assert.equal(
          StaticOopTest.lint(
            ['java-style/no-union'],
            TypeScriptSource.parse(projection, 'sample.ts'),
            '',
          ).length,
          1,
        )
        assert.deepEqual(
          StaticOopTest.lint(
            ['java-style/no-union'],
            TypeScriptSource.parse('// 注释\n' + projection, 'sample.ts'),
            projection,
          ),
          [],
        )
      }
      assert.deepEqual(
        StaticOopTest.lint(
          ['java-style/no-union'],
          TypeScriptSource.parse(
            members + 'type Build = Modes[("build")]\ntype First = ["build", "test"][0]',
            'sample.ts',
          ),
          '',
        ),
        [],
      )
    })

    test('类型别名和动态类型计算在当前树直接失败', (): void => {
      for (const source of [
        'type State = string',
        'interface State<Value> { value: Value extends string ? string : number }',
        'interface State { value: any }',
        'interface State { value: `state:$' + '{string}` }',
      ]) {
        assert.equal(
          StaticOopTest.lint(
            ['java-style/no-type-alias', 'java-style/no-any', 'java-style/no-computed-type'],
            TypeScriptSource.parse(source, 'sample.ts'),
            '',
          ).length,
          1,
        )
      }
    })

    test('成员反射与计算键逐处比较基线，静态访问及数值索引通过', (): void => {
      const relativePath: string = 'sample.ts'
      for (const expression of [
        "value['run']",
        'value?.[(`run`)]',
        'value[key]',
        "'run' in value",
        'Object.hasOwn(value, key)',
        'Object.entries(value)',
        'globalThis.Object.keys',
        'const { values: readValues } = Object',
        'key === undefined',
        'undefined !== value',
        'globalThis.Object.getOwnPropertyDescriptors(value)',
        'Object.prototype.hasOwnProperty.call(value, key)',
        'const { hasOwn: contains } = Object',
        "typeof value.run === 'function'",
        'value.run !== undefined',
        'for (const member in value) use(member)',
        'delete value.run',
        'const members = { [key]: value }',
        'import(key)',
      ]) {
        const source: string = 'const key: string = "run"\n' + expression
        assert.equal(
          StaticOopTest.lint(
            StaticOopTest.boundaries,
            TypeScriptSource.parse(source, relativePath),
            '',
          ).length,
          1,
          expression,
        )
        assert.deepEqual(
          StaticOopTest.lint(
            StaticOopTest.boundaries,
            TypeScriptSource.parse('// 注释\n' + source, relativePath),
            source,
          ),
          [],
        )
      }
      const before: string = "class Access { public read(value: Value): void { value['run'] } }"
      assert.equal(
        StaticOopTest.lint(
          StaticOopTest.boundaries,
          TypeScriptSource.parse(before.replace('read', 'write'), relativePath),
          before,
        ).length,
        1,
      )
      const valid: string =
        'const index: number = 1\nconst items = [1, 2]\nitems[index]; items[0]; value.run; value[Symbol.iterator]; import("./value.ts")'
      assert.deepEqual(
        StaticOopTest.lint(
          StaticOopTest.boundaries,
          TypeScriptSource.parse(valid, relativePath),
          '',
        ),
        [],
      )
    })

    test('unknown 只留在 catch 和有理由的外部边界', (): void => {
      const impacted: string = [
        '/** @external-input-exempt 接收结构化输入。 */',
        'function decode(value: unknown): string { return String(value) }',
        'function copy(value: unknown): unknown { return value }',
        'try { call() } catch (error: unknown) { report(error) }',
      ].join('\n')
      const result: Linter.LintMessage[] = StaticOopTest.lint(
        StaticOopTest.boundaries,
        TypeScriptSource.parse(impacted, 'sample.ts'),
        '',
      )
      assert.deepEqual(
        result.map((issue: Linter.LintMessage): number => issue.line),
        [3, 3],
      )
    })

    test('拒绝未在集中表登记的豁免标签', (): void => {
      const file: string =
        '/** @temporary-exempt 一次性临时标记。 */\nclass Sample { private constructor() {} }'
      const result: string[] = StructuralRules.check(TypeScriptSource.parse(file, 'sample.ts'))
      assert.deepEqual(result, [
        'sample.ts:1: registered-exemption 静态检查豁免标签必须在 StaticExemptionTag 登记。',
      ])
    })

    test('catch 类型分派保留未匹配异常', (): void => {
      const parse: (body: string) => ts.SourceFile = (body: string): ts.SourceFile =>
        TypeScriptSource.parse(body, 'sample.ts')
      const result: Linter.LintMessage[] = StaticOopTest.lint(
        StaticOopTest.boundaries,
        parse(
          'try { call() } catch (cause: unknown) { if (cause instanceof RangeError) recover() }',
        ),
        '',
      )
      assert.equal(result.length, 1)
      assert.deepEqual(
        StaticOopTest.lint(
          StaticOopTest.boundaries,
          parse(
            'try { call() } catch (cause: unknown) { if (cause instanceof RangeError) { return recover() } else { throw cause } }',
          ),
          '',
        ),
        [],
      )
      assert.deepEqual(
        StaticOopTest.lint(
          StaticOopTest.boundaries,
          parse(
            'try { call() } catch (cause: unknown) { if (cause instanceof RangeError) { recover() } else { throw cause } }',
          ),
          '',
        ),
        [],
      )
    })

    test('业务 Wasm 编译链受结构门禁', (): void => {
      const self: string = readFileSync(
        resolve('tools/governance/coding/eslint/StructuralRules.ts'),
        'utf8',
      )
      assert.ok(
        StructuralRules.check(
          TypeScriptSource.parse(self, 'tools/governance/coding/eslint/StructuralRules.ts'),
        ).every((message: string): boolean => !message.includes('no-business-wasm')),
      )
      for (const source of [
        "import { main } from 'assemblyscript/asc'; class Sample {}",
        'class Sample { public enabled(): boolean { return import.meta.toolkitWasmEnabled } }',
        "class Sample { public path(): string { return './ToolkitKernel.mjs' } }",
      ]) {
        assert.ok(
          StructuralRules.check(TypeScriptSource.parse(source, 'src/sample.ts')).some(
            (message: string): boolean => message.includes('no-business-wasm'),
          ),
        )
      }
      assert.ok(
        StructuralRules.check(
          TypeScriptSource.parse(
            "import CanvasKit from 'canvaskit-wasm'; class Sample { public value(): unknown { return CanvasKit } }",
            'src/sample.ts',
          ),
        ).every((message: string): boolean => !message.includes('no-business-wasm')),
      )
      assert.deepEqual(StructuralRules.checkBusinessWasmConfiguration({}, {}), [])
      assert.deepEqual(
        StructuralRules.checkBusinessWasmConfiguration(
          { 'check:assemblyscript': 'node compiler' },
          { assemblyscript: '1.0.0' },
        ),
        [
          'package.json: 禁止声明 AssemblyScript 业务编译依赖',
          'package.json: 禁止恢复 AssemblyScript 编译脚本',
        ],
      )
    })

    test('包内使用相对 import，跨包使用目标包 exports', (): void => {
      const packages: readonly SourcePackage[] = [
        {
          dependencies: ['@toolkit/second'],
          name: '@toolkit/first',
          rootRelativePath: 'src/first',
        },
        { dependencies: [], name: '@toolkit/second', rootRelativePath: 'src/second' },
      ]
      assert.deepEqual(
        ModuleImportRules.checkImports(
          TypeScriptSource.parse(
            "import { Local } from './Local.ts'\nimport { Remote } from '@toolkit/second'",
            'src/first/Entry.ts',
          ),
          packages,
        ),
        [],
      )
      assert.equal(
        ModuleImportRules.checkImports(
          TypeScriptSource.parse(
            "import { Local } from '@toolkit/first/local'",
            'src/first/Entry.ts',
          ),
          packages,
        ).length,
        1,
      )
      assert.equal(
        ModuleImportRules.checkImports(
          TypeScriptSource.parse("import { Remote } from '@toolkit/second'", 'src/first/Entry.ts'),
          [
            { dependencies: [], name: '@toolkit/first', rootRelativePath: 'src/first' },
            { dependencies: [], name: '@toolkit/second', rootRelativePath: 'src/second' },
          ],
        ).length,
        1,
      )
      assert.equal(
        ModuleImportRules.checkImports(
          TypeScriptSource.parse(
            "import { Remote } from '../second/Remote.ts'",
            'src/first/Entry.ts',
          ),
          packages,
        ).length,
        1,
      )
    })
  }
}
