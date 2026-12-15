import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import { sdk as registeredSdk } from '../../../src/toolkit/sdk_registry/sdk.ts'
import assert from 'node:assert/strict'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { Option } from 'effect'
import fc from 'fast-check'
import { test } from 'vitest'
import { ScriptLint } from '../../../src/toolkit/script/lint/ScriptLint.ts'
import type {
  ScriptLintInput,
  LintDiagnostic,
} from '../../../src/toolkit/script/lint/LintContracts.ts'
import { CallGraphLint } from '../../../src/toolkit/script/lint/CallGraphLint.ts'
import { WorkbookLint } from '../../../src/toolkit/script/lint/WorkbookLint.ts'
import type { LocalAst } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { LintFixture, LintScriptFixture } from '../toolkit-lint-fixtures/LintFixture.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import {
  SdkDocument,
  type SemanticPlatformInput,
} from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import {
  type CallEdge,
  CallEdgeKind,
  CallbackTargetScope,
} from '../../../src/toolkit/script/analysis/CallGraph.ts'

interface ScriptLintSnapshot extends Omit<ScriptLintInput, 'basis'> {
  readonly basis: {
    readonly data: ScriptLintInput['basis']['data']
    readonly compression: ScriptLintInput['basis']['compression']
  }
}

/**
 * @anchor script-lint-contract
 * @anchor lint-layered-pipeline
 */
export class ScriptLintTests {
  private constructor() {}

  private static snapshot(this: void, input: ScriptLintInput): ScriptLintSnapshot {
    const { data, compression }: ScriptLintInput['basis'] = input.basis
    return structuredClone({ ...input, basis: { data, compression } })
  }

  static {
    test('表格识别首个格式问题并接受空单元格', (): void => {
      const header: readonly (readonly unknown[])[] = [
        ['id', '值', '方向', '颜色', '文案', '开关'],
        [null, null, null, null, null, null],
        ['long', ' long ', 'vector', 'color', 'string', 'bool'],
      ]
      const valid: readonly (readonly unknown[])[] = [
        ...header,
        ['1', '9223372036854775807', '0;1.25;2e2', '1;2;3;4', '文本', '0'],
        [null, null, null, null, null, null],
        ['2', null, null, null, null, null],
      ]
      const inspect: (
        rows: readonly (readonly unknown[])[],
      ) => ReturnType<typeof WorkbookLint.inspect> = (
        rows: readonly (readonly unknown[])[],
      ): ReturnType<typeof WorkbookLint.inspect> =>
        WorkbookLint.inspect(
          rows.map((row: readonly unknown[]): readonly Option.Option<string>[] =>
            row.map((cell: unknown): Option.Option<string> =>
              typeof cell === 'string' ? Option.some(cell) : Option.none(),
            ),
          ),
        )
      assert.deepEqual(inspect(valid), Option.none())
      const broken: readonly (readonly [readonly unknown[], string, number])[] = [
        [['02'], 'LINT-STRUCT-TABLE-FORMAT', 7],
        [['2147483648'], 'LINT-STRUCT-TABLE-FORMAT', 7],
        [['3', '9223372036854775808'], 'LINT-STRUCT-TABLE-FORMAT', 7],
        [['3', null, '1;2'], 'LINT-STRUCT-TABLE-FORMAT', 7],
        [['3', null, null, '1;2.5;3'], 'LINT-STRUCT-TABLE-FORMAT', 7],
        [['3', null, null, null, '😀'], 'LINT-TEXT-UNSUPPORTED-CHARACTER', 7],
      ]
      for (const [row, ruleId, line] of broken) {
        const issue: Option.Option.Value<ReturnType<typeof WorkbookLint.inspect>> =
          Option.getOrThrow(inspect([...valid, row]))
        assert.deepEqual([issue.ruleId, issue.line], [ruleId, line])
      }
      const repeated: Option.Option.Value<ReturnType<typeof WorkbookLint.inspect>> =
        Option.getOrThrow(inspect([['id', 'id']]))
      assert.equal(repeated.line, 1)
      const invalidType: Option.Option.Value<ReturnType<typeof WorkbookLint.inspect>> =
        Option.getOrThrow(inspect([['id', '值'], [], ['long', 'invalid']]))
      assert.equal(invalidType.line, 3)
    })

    test('变量内联要求单次赋值、可替换消费位和可保持的执行顺序', (): void => {
      const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        [
          'Long 可内联=fun create.long(Long 1)',
          'fun create.long(var 可内联)',
          'Long 两次赋值=fun create.long(Long 1)',
          'Long 两次赋值=fun create.long(Long 2)',
          'fun create.long(var 两次赋值)',
          'Long Any实参=fun create.long(Long 1)',
          'fun create.list1(var Any实参)',
          'Bool 条件常量=fun create.bool(Bool 1)',
          'if{fun create.bool(var 条件常量)',
          '}',
          'Bool 可直接判断=fun bool.not(var 参数)',
          'if{fun create.bool(var 可直接判断)',
          '}',
          'Bool 中间有调用=fun bool.not(var 参数)',
          'fun create.long(Long 1)',
          'if{fun create.bool(var 中间有调用)',
          '}',
          'Bool 多次消费=fun bool.not(var 参数)',
          'if{fun create.bool(var 多次消费)',
          '}',
          'fun create.bool(var 多次消费)',
          '',
        ].join('\n'),
        'params:Bool 参数\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(
          LintFixture.inputs([{ asts: [ast], globals: [] }], [], [], sdk.platform)[0],
        ),
      )
      assert.deepEqual(
        ScriptLint.inspect(input).map((item: LintDiagnostic): readonly unknown[] => [
          item.ruleId,
          item.severity,
          item.location.sourceRelativePath,
          Option.getOrThrow(item.location.line),
        ]),
        [
          ['LINT-VAR-INLINABLE-CONST', 'warning', '源码/0.code', 1],
          ['LINT-VAR-INLINABLE-EXPR', 'warning', '源码/0.code', 11],
        ],
      )
    })

    test('表达式内联只折叠 Fun 布尔返回值，不把 varf 读值或 create.bool 包装当成条件表达式', (): void => {
      const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        [
          'Bool solutionUnlocked=varf Dict.level_state.readBool(String solutionUnlocked:Bool 1)',
          'if{fun create.bool(var solutionUnlocked)',
          '}',
          'Bool 包装=fun create.bool(var 开关)',
          'if{fun create.bool(var 包装)',
          '}',
          'Bool 可直接判断=fun bool.not(var 开关)',
          'if{fun create.bool(var 可直接判断)',
          '}',
          '',
        ].join('\n'),
        'params:Dict level_state,Bool 开关\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(
          LintFixture.inputs([{ asts: [ast], globals: [] }], [], [], sdk.platform)[0],
        ),
      )
      assert.deepEqual(
        ScriptLint.inspect(input).map((item: LintDiagnostic): readonly unknown[] => [
          item.ruleId,
          item.message,
          Option.getOrThrow(item.location.line),
        ]),
        [['LINT-VAR-INLINABLE-EXPR', 'if 条件可直接使用 Bool 表达式: 可直接判断', 7]],
      )
    })

    test('不推荐的 SDK 方法保留登记的原因，普通方法不提示', (): void => {
      const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support, {
        formatVersion: 3,
        sourceRevision: 'test',
        types: registeredSdk.types,
        methods: {
          GlobalFunc: {
            oldMethod: { notRecommended: true, reason: '使用公开的新方法' },
            currentMethod: {},
          },
          DeviceAction: {},
          EditorFunc: {},
          VarFunc: {},
        },
        events: {},
        enums: {},
        deviceTypes: {},
      })
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        'fun oldMethod()\nfun currentMethod()\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(
          LintFixture.inputs([{ asts: [ast], globals: [] }], [], [], sdk.platform)[0],
        ),
      )
      assert.deepEqual(ScriptLint.inspect(input), [
        {
          ruleId: 'LINT-CALL-NOT-RECOMMENDED',
          severity: 'warning',
          message: 'oldMethod 使用公开的新方法',
          methodKey: input.methodKey,
          location: {
            sourceRelativePath: '源码/0.code',
            line: Option.some(1),
            sourceRef: Option.some(0),
          },
        },
      ])
    })

    test('按载体解析 act 别名并检查内置自身调用，不用类型过滤抹掉重名', (): void => {
      const caller: LocalAst = LintScriptFixture.parse(
        '检查',
        [
          'act 54./重名.addForce()',
          'act 54./缺失.addForce()',
          'act 54./零件0.addForce()',
          'act 54.this.addForce()',
          'act 54.1.addForce()',
          '/*act 54./禁用.addForce()',
          '',
        ].join('\n'),
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(
          LintFixture.inputs(
            [
              { asts: [caller], globals: [] },
              { asts: [], globals: [] },
              { asts: [], globals: [] },
            ],
            [{ kind: CallKind.Action, ownerType: Option.some('54'), methodName: 'addForce' }],
            [],
            { types: [], methods: [], enums: [] },
            new Map([
              [1, { deviceType: 54, logicName: '重名' }],
              [2, { deviceType: 55, logicName: '重名' }],
            ]),
          )[0],
        ),
      )
      assert.deepEqual(
        ScriptLint.inspect(input).map((item: LintDiagnostic): readonly unknown[] => [
          item.ruleId,
          item.severity,
          item.location.sourceRelativePath,
          Option.getOrThrow(item.location.line),
        ]),
        [
          ['LINT-CALL-ACT-TARGET-ALIAS-NOT-UNIQUE', 'warning', '源码/0.code', 1],
          ['LINT-CALL-ACT-TARGET-ALIAS-NOT-FOUND', 'error', '源码/0.code', 2],
          ['LINT-CALL-ACT-SELF-MUST-USE-THIS', 'error', '源码/0.code', 3],
        ],
      )
      assert.deepEqual(CallGraphLint.inspect(input.analysis), [])
    })

    test('按 SDK 区分签名、常量和值语义，保留真实调用位置', (): void => {
      const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        [
          'fun create.bool()',
          'fun create.bool(Bool 1:Bool 0)',
          'fun create.bool(Long 1)',
          'fun findExcel2_Long(String id:Long 1:String 表.xlsx)',
          'fun findExcel2_Long(Long 1)',
          'fun create.list1(Long 1)',
          'varf Struct.内容.getBool(String 字段:Bool 0)',
          'fun create.list1(List 无效)',
          'fun create.bool(Bool 1)',
          'fun findExcel2_Long(String 列:Long 1:String 表.xlsx)',
          'fun create.list1(Any )',
          'fun create.list1(var 内容)',
          'fun create.string(Long 1)',
          'varf Struct.内容.getBool(String 字段:Bool 1)',
          '/*fun create.bool(Long 1)',
          'fun audio.playEffect(Enum 0:Float 1)',
          '',
        ].join('\n'),
        'params:Struct 内容\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(
          LintFixture.inputs([{ asts: [ast], globals: [] }], [], [], sdk.platform)[0],
        ),
      )
      const signature: string = 'LINT-CALL-PARAM-SIGNATURE-MISMATCH'
      assert.deepEqual(
        ScriptLint.inspect(input).map((item: LintDiagnostic): readonly unknown[] => [
          item.ruleId,
          item.severity,
          item.location.sourceRelativePath,
          Option.getOrThrow(item.location.line),
          Option.isSome(item.location.sourceRef),
        ]),
        [
          [signature, 'warning', '源码/0.code', 1, true],
          [signature, 'error', '源码/0.code', 2, true],
          [signature, 'error', '源码/0.code', 3, true],
          ['LINT-FINDEXCEL2-KEY-MUST-NOT-ID', 'error', '源码/0.code', 4, true],
          ['LINT-CALL-PARAM-IMPLICIT-TOSTRING-NOT-ALLOWED', 'error', '源码/0.code', 5, true],
          [signature, 'error', '源码/0.code', 5, true],
          ['LINT-CALL-PARAM-ANY-MUST-VAR', 'error', '源码/0.code', 6, true],
          ['LINT-STRUCT-GETTER-NO-COPY', 'warning', '源码/0.code', 7, true],
          ['LINT-CALL-CONST-VALUE-MUST-BLANK', 'error', '源码/0.code', 8, true],
          ['LINT-CALL-PARAM-ANY-MUST-VAR', 'error', '源码/0.code', 8, true],
          ['LINT-CALL-NOT-RECOMMENDED', 'warning', '源码/0.code', 16, true],
        ],
      )
    })

    test('仅在指定 if 和 while 条件中报告首个 Bool 常量', (): void => {
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        [
          'if{fun create.bool(Bool 1)',
          '}',
          'while{fun bool.not(Bool 0)',
          '}',
          'if{fun bool.and(var 条件:Bool 0)',
          '}',
          'while{fun bool.equal(Bool 1:Bool 0)',
          '}',
          'if{fun bool.xor(Bool 1:var 条件)',
          '}',
          'if{fun other(Bool 1)',
          '}',
          'if{fun bool.not(var 条件)',
          '}',
          '/*if{fun bool.not(Bool 1)',
          '}',
          'fun create.bool(Bool 1)',
          'if{fun create.bool(Long 1)',
          '}',
          '',
        ].join('\n'),
        'params:Bool 条件\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(LintFixture.inputs([{ asts: [ast], globals: [] }])[0]),
      )
      assert.deepEqual(
        ScriptLint.inspect(input).map((item: LintDiagnostic): readonly unknown[] => [
          item.ruleId,
          item.severity,
          item.location.sourceRelativePath,
          Option.getOrThrow(item.location.line),
          Option.isSome(item.location.sourceRef),
        ]),
        [1, 3, 5, 7, 9].map((line: number): readonly unknown[] => [
          'LINT-CALL-CONDITION-CONST-MUST-VAR',
          'warning',
          '源码/0.code',
          line,
          true,
        ]),
      )
    })

    test('共享 AST 按不同零件的完整变量作用域检查，重复执行保持输入', (): void => {
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        'fun echo(var 参数)\n',
        'params:String 参数\n',
      )
      const inputs: readonly ScriptLintInput[] = LintFixture.inputs([
        {
          asts: [ast],
          globals: [{ name: '参数', typeName: VarTypeName.String, comment: Option.none() }],
        },
        { asts: [ast], globals: [] },
      ])
      const first: ScriptLintInput = Option.getOrThrow(Option.fromNullishOr(inputs[0]))
      const second: ScriptLintInput = Option.getOrThrow(Option.fromNullishOr(inputs[1]))
      assert.equal(first.ast, second.ast)
      const before: readonly ScriptLintSnapshot[] = inputs.map(ScriptLintTests.snapshot)
      for (const attempt of [1, 2]) {
        assert.deepEqual(
          ScriptLint.inspect(first),
          [
            {
              ruleId: 'LINT-PARAM-CLASH-GLOBAL',
              severity: 'error',
              message: '方法参数与全局变量同名: 参数',
              methodKey: first.methodKey,
              location: {
                sourceRelativePath: '源码/0.code',
                line: Option.none(),
                sourceRef: Option.none(),
              },
            },
          ],
          String(attempt),
        )
        assert.deepEqual(ScriptLint.inspect(second), [])
        assert.deepEqual(inputs.map(ScriptLintTests.snapshot), before)
      }
    })

    test('参数和返回槽各报告一次冲突，局部类型冲突保留首次语句定位', (): void => {
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        '\nString 全局=fun echo()\nString 全局=fun echo()\nfun echo(var 参数)\n',
        'params:Float 参数\nreturn:String 全局\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromNullishOr(
          LintFixture.inputs([
            {
              asts: [ast],
              globals: [
                { name: '参数', typeName: VarTypeName.String, comment: Option.none() },
                { name: '全局', typeName: VarTypeName.Float, comment: Option.none() },
              ],
            },
          ])[0],
        ),
      )
      const diagnostics: readonly LintDiagnostic[] = ScriptLint.inspect(input)
      assert.deepEqual(
        diagnostics.map((item: LintDiagnostic): string => item.ruleId),
        ['LINT-PARAM-CLASH-GLOBAL', 'LINT-GLOBAL-CLASH-RETURN', 'LINT-VAR-GLOBAL-TYPE-MISMATCH'],
      )
      assert.deepEqual(diagnostics[2], {
        ruleId: 'LINT-VAR-GLOBAL-TYPE-MISMATCH',
        severity: 'error',
        message: '与全局变量同名的变量使用了不同类型: 全局（String / Float）',
        methodKey: input.methodKey,
        location: {
          sourceRelativePath: '源码/0.code',
          line: Option.some(2),
          sourceRef: Option.some(0),
        },
      })
    })

    test('变量消费包含实参与属主，返回槽排除未使用警告；禁用语句不消费', (): void => {
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        'Float 局部=fun number()\nFloat 闲置=fun number()\nFloat 输出=fun number()\nvarf Float.局部.echo()\n/*fun echo(var 闲置)\nfun echo(var 参数)\n',
        'params:String 参数\nreturn:Float 输出\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromNullishOr(LintFixture.inputs([{ asts: [ast], globals: [] }])[0]),
      )
      assert.deepEqual(ScriptLint.inspect(input), [
        {
          ruleId: 'LINT-VAR-UNUSED',
          severity: 'warning',
          message: '变量未被使用: 闲置',
          methodKey: input.methodKey,
          location: {
            sourceRelativePath: '源码/0.code',
            line: Option.some(2),
            sourceRef: Option.some(1),
          },
        },
      ])
    })

    test('脚本与全局同名合法，关键字和分组符分别报告规则', (): void => {
      const ast: LocalAst = LintScriptFixture.parse('if', '', "params:String 分'组\n")
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromNullishOr(
          LintFixture.inputs([
            {
              asts: [ast],
              globals: [{ name: 'if', typeName: VarTypeName.Float, comment: Option.none() }],
            },
          ])[0],
        ),
      )
      assert.deepEqual(
        ScriptLint.inspect(input).map((item: LintDiagnostic): [string, string] => [
          item.ruleId,
          item.severity,
        ]),
        [
          ['LINT-VAR-UNUSED', 'warning'],
          ['LINT-NAME-KEYWORD', 'error'],
          ['LINT-NAME-APOSTROPHE', 'info'],
        ],
      )
    })

    test('BES 名称不能误写成 TS 转义后的标识符', (): void => {
      const ast: LocalAst = LintScriptFixture.parse('X_3_x2D_值', '', 'params:Float X_普通\n')
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(LintFixture.inputs([{ asts: [ast], globals: [] }])[0]),
      )
      assert.deepEqual(
        ScriptLint.inspect(input).map((item: LintDiagnostic): string => item.ruleId),
        ['LINT-VAR-UNUSED', 'LINT-NAME-TS-ESCAPED'],
      )
    })

    test('源码字符按 Unicode 码点与正文行报告，中文、制表符和换行合法', (): void => {
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        '// 中文\t合法\nfun echo(String 😀😀)\n// \u0001\u0002\u0001\n',
      )
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromNullishOr(LintFixture.inputs([{ asts: [ast], globals: [] }])[0]),
      )
      assert.deepEqual(
        ScriptLint.inspect(input).map(
          (item: LintDiagnostic): [string, string, Option.Option<number>] => [
            item.ruleId,
            item.message,
            item.location.line,
          ],
        ),
        [
          [
            'LINT-TEXT-UNSUPPORTED-CHARACTER',
            'BEScript 源码包含不支持字符: U+1f600',
            Option.some(2),
          ],
          [
            'LINT-TEXT-UNSUPPORTED-CHARACTER',
            'BEScript 源码包含不支持字符: U+1, U+2',
            Option.some(3),
          ],
        ],
      )
    })

    test('静态解析自身调用要求 this，其它零件和未解析调用保留原分析归属', (): void => {
      const ast: LocalAst = LintScriptFixture.parse(
        '检查',
        'act 54.0.目标()\nact 54.this.目标()\nact 54.1.目标()\nact 54.9.目标()\n',
      )
      const target: LocalAst = LintScriptFixture.parse('目标')
      const inputs: readonly ScriptLintInput[] = LintFixture.inputs([
        { asts: [ast, target], globals: [] },
        { asts: [target], globals: [] },
      ])
      const input: ScriptLintInput = Option.getOrThrow(Option.fromNullishOr(inputs[0]))
      assert.equal(input.analysis.unresolved.length, 1)
      assert.deepEqual(ScriptLint.inspect(input), [
        {
          ruleId: 'LINT-CALL-ACT-SELF-MUST-USE-THIS',
          severity: 'error',
          message: '调用自身零件必须使用 this: 目标',
          methodKey: input.methodKey,
          location: {
            sourceRelativePath: '源码/0.code',
            line: Option.some(1),
            sourceRef: Option.some(0),
          },
        },
      ])
    })

    test('直接、间接递归按实际调用边定位，外部可达边与无环分支无诊断', (): void => {
      const asts: readonly LocalAst[] = [
        LintScriptFixture.parse('直接', 'act 54.this.直接()\n'),
        LintScriptFixture.parse('甲', 'act 54.this.乙()\n'),
        LintScriptFixture.parse('乙', '\nact 54.this.甲()\n'),
        LintScriptFixture.parse('入口', 'act 54.this.甲()\n'),
        LintScriptFixture.parse('无环'),
      ]
      const inputs: readonly ScriptLintInput[] = LintFixture.inputs([{ asts, globals: [] }])
      const input: ScriptLintInput = Option.getOrThrow(Option.fromNullishOr(inputs[0]))
      const before: ScriptLintSnapshot = ScriptLintTests.snapshot(input)
      const diagnostics: readonly LintDiagnostic[] = CallGraphLint.inspect(input.analysis)
      assert.deepEqual(
        diagnostics.map((item: LintDiagnostic): string => item.message),
        [
          '检测到递归调用: device:测试.mech_/0.直接 -> device:测试.mech_/0.直接',
          '检测到递归调用: device:测试.mech_/0.甲 -> device:测试.mech_/0.乙 -> device:测试.mech_/0.甲',
          '检测到递归调用: device:测试.mech_/0.乙 -> device:测试.mech_/0.甲 -> device:测试.mech_/0.乙',
        ],
      )
      assert.deepEqual(
        diagnostics.map(
          (
            item: LintDiagnostic,
          ): [string, string, string, Option.Option<number>, Option.Option<number>] => [
            item.ruleId,
            item.severity,
            item.location.sourceRelativePath,
            item.location.line,
            item.location.sourceRef,
          ],
        ),
        [
          ['LINT-CALL-RECURSION', 'error', '源码/0.code', Option.some(1), Option.some(0)],
          ['LINT-CALL-RECURSION', 'error', '源码/1.code', Option.some(1), Option.some(0)],
          ['LINT-CALL-RECURSION', 'error', '源码/2.code', Option.some(2), Option.some(0)],
        ],
      )
      assert.deepEqual(CallGraphLint.inspect(input.analysis), diagnostics)
      assert.deepEqual(ScriptLintTests.snapshot(input), before)
      for (const method of inputs) assert.deepEqual(ScriptLint.inspect(method), [])
    })

    test('动态候选与常量回调即使命中自身或有静态回链也不报告递归', (): void => {
      const asts: readonly LocalAst[] = [
        LintScriptFixture.parse(
          '甲',
          'fun callback(var 名称)\nfun callback(String 甲)\n',
          'params:String 名称\n',
        ),
        LintScriptFixture.parse('乙', 'act 54.this.甲()\n'),
      ]
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromNullishOr(
          LintFixture.inputs(
            [{ asts, globals: [] }],
            [{ kind: CallKind.Function, ownerType: Option.none(), methodName: 'callback' }],
            [
              {
                kind: CallKind.Function,
                ownerType: Option.none(),
                methodName: 'callback',
                argumentIndex: 0,
                targetScope: CallbackTargetScope.Caller,
              },
            ],
          )[0],
        ),
      )
      assert.equal(
        input.analysis.edges.filter((edge: CallEdge): boolean => edge.kind === CallEdgeKind.Dynamic)
          .length,
        3,
      )
      assert.deepEqual(CallGraphLint.inspect(input.analysis), [])
    })

    test('同名回调候选有多条返回路径时也保持无递归诊断', (): void => {
      const callback: LocalAst = LintScriptFixture.parse('选择', 'fun callback(String 回调)\n')
      const target: LocalAst = LintScriptFixture.parse('回调', 'act 54.0.选择()\n')
      const input: ScriptLintInput = Option.getOrThrow(
        Option.fromUndefinedOr(
          LintFixture.inputs(
            [
              { asts: [callback], globals: [] },
              { asts: [target], globals: [] },
              { asts: [target], globals: [] },
            ],
            [{ kind: CallKind.Function, ownerType: Option.none(), methodName: 'callback' }],
            [
              {
                kind: CallKind.Function,
                ownerType: Option.none(),
                methodName: 'callback',
                argumentIndex: 0,
                targetScope: CallbackTargetScope.Visible,
              },
            ],
          )[0],
        ),
      )
      assert.equal(
        input.analysis.edges.filter(
          (edge: CallEdge): boolean => edge.kind === CallEdgeKind.PotentialStatic,
        ).length,
        2,
      )
      assert.deepEqual(CallGraphLint.inspect(input.analysis), [])
    })

    test('属性：合法参数被消费时始终无诊断，增加同名全局只影响该绑定', (): void => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 100000 }), (suffix: number): void => {
          const name: string = '变量' + String(suffix)
          const ast: LocalAst = LintScriptFixture.parse(
            '检查',
            'fun echo(var ' + name + ')\n',
            'params:String ' + name + '\n',
          )
          const inputs: readonly ScriptLintInput[] = LintFixture.inputs([
            { asts: [ast], globals: [] },
            {
              asts: [ast],
              globals: [{ name, typeName: VarTypeName.String, comment: Option.none() }],
            },
          ])
          assert.deepEqual(
            ScriptLint.inspect(Option.getOrThrow(Option.fromNullishOr(inputs[0]))),
            [],
          )
          assert.deepEqual(
            ScriptLint.inspect(Option.getOrThrow(Option.fromNullishOr(inputs[1]))).map(
              (item: LintDiagnostic): string => item.ruleId,
            ),
            ['LINT-PARAM-CLASH-GLOBAL'],
          )
        }),
        { numRuns: 40 },
      )
    })

    test('skip 保留名称检查并跳过执行规则，禁用块内启用节点独立检查', (): void => {
      const skipped: LocalAst = LintScriptFixture.parse('if', 'Float 未用=fun echo()\n', 'skip:1\n')
      const nested: LocalAst = LintScriptFixture.parse(
        '检查',
        '/*if{fun condition()\n  Float 未用=fun echo()\n/*}\n',
      )
      const inputs: readonly ScriptLintInput[] = LintFixture.inputs([
        { asts: [skipped, nested], globals: [] },
      ])
      const first: ScriptLintInput = Option.getOrThrow(Option.fromNullishOr(inputs[0]))
      const second: ScriptLintInput = Option.getOrThrow(Option.fromNullishOr(inputs[1]))
      assert.deepEqual(
        ScriptLint.inspect(first).map((item: LintDiagnostic): string => item.ruleId),
        ['LINT-NAME-KEYWORD'],
      )
      assert.deepEqual(
        ScriptLint.inspect(second).map((item: LintDiagnostic): [string, Option.Option<number>] => [
          item.message,
          item.location.line,
        ]),
        [['变量未被使用: 未用', Option.some(2)]],
      )
      assert.deepEqual(CallGraphLint.inspect(first.analysis), [])
      assert.throws((): readonly LintDiagnostic[] =>
        ScriptLint.inspect({ ...first, methodKey: '不存在' }),
      )
    })

    test.each([
      { code: 8, supported: false },
      { code: 9, supported: true },
      { code: 10, supported: true },
      { code: 31, supported: false },
      { code: 32, supported: true },
      { code: 126, supported: true },
      { code: 127, supported: false },
      { code: 159, supported: false },
      { code: 160, supported: true },
      { code: 65535, supported: true },
      { code: 65536, supported: false },
    ])(
      '字符边界 $code 的支持结果为 $supported',
      ({ code, supported }: { readonly code: number; readonly supported: boolean }): void => {
        /** @not-escape 生成实际 Unicode 字符以测试源文件字符边界。 */
        const ast: LocalAst = LintScriptFixture.parse(
          '检查',
          '// ' + String.fromCodePoint(code) + '\n',
        )
        const input: ScriptLintInput = Option.getOrThrow(
          Option.fromNullishOr(LintFixture.inputs([{ asts: [ast], globals: [] }])[0]),
        )
        assert.equal(ScriptLint.inspect(input).length, supported ? 0 : 1)
      },
    )
  }
}
