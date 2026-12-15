import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { StatementKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { ScriptGroupKind } from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import {
  AwaitMode,
  ConstantKind,
  TypeStorage,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import assert from 'node:assert/strict'
import { expect, afterAll, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { Option } from 'effect'
import ts from 'typescript'
import {
  TsViewPrinter,
  TsViewText,
} from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import { TsViewDiff } from '../../../src/toolkit/script/language/format/ts_text/TsViewDiff.ts'
import { TsViewStrings } from '../../../src/toolkit/script/language/format/ts_conversion/TsViewStrings.ts'
import { TsViewNames } from '../../../src/toolkit/script/language/format/ts_conversion/TsViewNames.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import {
  BescriptConverter,
  BescriptWriter,
} from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import {
  type TsViewAst,
  type TsViewClass,
  type TsViewMember,
  TsViewMethod,
  VariableStatement,
  ControlInstruction,
  InstructionStatement,
  type TsViewStatement,
} from '../../../src/toolkit/script/language/format/ts_conversion/TsViewAst.ts'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import { DeviceTsConverter } from '../../../src/toolkit/script/language/format/ts_conversion/DeviceTsConverter.ts'
import type {
  ConversionBasisData,
  ActTarget,
  PlatformType,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import type {
  PlatformMethod,
  ParameterSemantics,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../src/toolkit/script/language/format/device_context/DeviceContext.ts'
import type {
  LocalAst,
  LocalAstNode,
  CallSignature,
} from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'

/** @anchor bescript-ts-device */
export class TsConversionTest {
  private constructor() {}

  public static fromTs(
    file: ts.SourceFile,
    basis: ConversionBasisData,
    context: BescriptDeviceContext,
    originalBasis: ConversionBasisData = basis,
  ): BescriptDeviceContext {
    const tree: ReturnType<typeof DeviceTsConverter.toTs> = DeviceTsConverter.toTs(
      context,
      originalBasis,
    )
    const printer: ts.Printer = ts.createPrinter()
    const original: ReturnType<typeof TsViewPrinter.locate> = TsViewPrinter.locate(
      tree,
      TsSyntax.formatView(printer.printFile(TsSyntax.parse(TsViewPrinter.print(tree)))).trimEnd(),
      context.scriptGroups.flatMap(
        (group: BescriptDeviceContext['scriptGroups'][number]): readonly string[] =>
          group.entries.map((entry: DeviceFunction): string => entry.binding.name),
      ),
    )
    const edited: string = TsSyntax.formatView(
      printer.printFile(TsSyntax.parse(printer.printFile(file))),
    ).trimEnd()
    return DeviceTsConverter.fromTs(
      TsViewText.revise(original, edited, TsViewDiff.replace(original.text, edited)),
      basis,
      context,
    )
  }

  static {
    afterAll((): void => {
      console.info('第二层转换测试实际写入：文件数=0，总字节=0，最大文件=0；累计写入=0')
    })
    test('官方 AST 直接与打印解析两链均两轮字节无损且不修改输入', (): void => {
      const source: string =
        '\nbegincodeV2\ncomment:保留@2格式\nname:测试\nparams:Float 值\nlines:\n\n12:Float 结果=fun  create.float(Float 1.0)\nfun echo(String a@9b@2c)\n// 尾注释  \nendcode'
      const context: BescriptDeviceContext = TsConversionTest.context(source)
      const basis: ConversionBasisData = TsConversionTest.basis()
      const before: string = JSON.stringify([context, basis])
      for (const parsed of [false, true]) {
        let current: BescriptDeviceContext = context
        for (let round: number = 0; round < 2; round += 1) {
          const ast: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(current, basis))
          const syntax: string = ts.createPrinter().printFile(ast)
          current = TsConversionTest.fromTs(
            parsed ? TsConversionTest.parse(syntax) : ast,
            basis,
            current,
          )
          assert.equal(BescriptWriter.serialize(TsConversionTest.script(current)), source)
          assert.deepEqual(current, context)
        }
      }
      assert.equal(JSON.stringify([context, basis]), before)
    })
    test('只有未获得启用赋值的脚本返回槽需要裸声明', (): void => {
      const basis: ConversionBasisData = TsConversionTest.basis()
      const source: string =
        'begincodeV2\nname:测试\nreturn:Float result\nlines:\n' +
        '/*Float result=fun create.float(Float 5)\n' +
        '/*Float disabledOnly=fun create.float(Float 1)\n' +
        '/*Float later=fun create.float(Float 2)\n' +
        'Float later=fun create.float(Float 3)\n' +
        'if{Bool selected=fun predicate()\n  Float nested=fun create.float(Float 4)\n}\n' +
        'while{Bool looping=fun predicate()\n  fun continue()\n}\n' +
        '/*if{Bool disabledCondition=fun predicate()\n  Float child=fun create.float(Float 6)\n/*}\n' +
        'Float later=fun create.float(Float 7)\nendcode'
      const context: BescriptDeviceContext = TsConversionTest.context(source)
      const tree: TsViewAst = DeviceTsConverter.toTs(context, basis)
      const projected: ReturnType<typeof TsViewPrinter.render> = TsViewPrinter.render(
        tree,
        [],
        ['测试'],
      )
      const file: ts.SourceFile = TsConversionTest.parse(projected.text)
      const nodes: readonly ts.Node[] = TsConversionTest.nodes(file)
      assert.deepEqual(
        nodes
          .filter(ts.isVariableDeclaration)
          .map((node: ts.VariableDeclaration): [string, boolean] => [
            node.name.getText(file),
            node.initializer !== undefined && ts.isCallExpression(node.initializer),
          ]),
        [
          ['result', false],
          ['later', true],
          ['selected', true],
          ['nested', true],
          ['looping', true],
          ['child', true],
        ],
      )
      const parsed: TsViewAst = TsViewText.parse(projected.text)
      const body: TsViewMember = Option.getOrThrow(
        Option.fromUndefinedOr(
          parsed.classes
            .flatMap((declaration: TsViewClass): readonly TsViewMember[] => declaration.members)
            .find((member: TsViewMember): boolean => member instanceof TsViewMethod),
        ),
      )
      assert.ok(body instanceof TsViewMethod)
      assert.deepEqual(
        body.body.statements.flatMap((statement: TsViewStatement): [string, boolean][] =>
          statement instanceof VariableStatement && statement.disabled
            ? [[statement.name, Option.isSome(statement.initializer)]]
            : [],
        ),
        [['disabledOnly', true]],
      )
      const disabledControl: TsViewStatement = Option.getOrThrow(
        Option.fromUndefinedOr(
          body.body.statements.find(
            (statement: TsViewStatement): boolean =>
              statement instanceof InstructionStatement &&
              statement.disabled &&
              statement.instruction instanceof ControlInstruction,
          ),
        ),
      )
      assert.ok(
        disabledControl instanceof InstructionStatement &&
          disabledControl.instruction instanceof ControlInstruction,
      )
      assert.ok(Option.isSome(disabledControl.instruction.bindingType))
      const loop: ts.WhileStatement = Option.getOrThrow(
        Option.fromUndefinedOr(nodes.find(ts.isWhileStatement)),
      )
      assert.ok(ts.isBlock(loop.statement))
      assert.deepEqual(
        loop.statement.statements.map((statement: ts.Statement): ts.SyntaxKind => statement.kind),
        [ts.SyntaxKind.VariableStatement, ts.SyntaxKind.IfStatement],
      )
      assert.equal(TsConversionTest.nodes(loop).filter(ts.isCallExpression).length, 1)
      const edited: string = projected.text.replace('new BeFloat.Const(1)', 'new BeFloat.Const(8)')
      const restored: BescriptDeviceContext = DeviceTsConverter.fromTs(
        TsViewText.revise(projected, edited, TsViewDiff.replace(projected.text, edited)),
        basis,
        context,
      )
      assert.equal(
        BescriptWriter.serialize(TsConversionTest.script(restored)),
        source.replace('Float 1)', 'Float 8)'),
      )
      const fragmented: string = projected.text.replace(
        'var later: BeFloat =',
        'var later: BeFloat;\n        later =',
      )
      expect((): BescriptDeviceContext =>
        TsConversionTest.fromTs(TsConversionTest.parse(fragmented), basis, context),
      ).toThrow('局部变量声明必须带初始化式: later')
    })

    test('TS 参数和调用真实编辑改变 BES 字段而非原文回放', (): void => {
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\n9:fun echo(String 原样@2文本)\nendcode',
      )
      const basis: ConversionBasisData = TsConversionTest.basis()
      const text: string = ts
        .createPrinter()
        .printFile(TsSyntax.lower(DeviceTsConverter.toTs(context, basis)))
      const transformed: ts.SourceFile = TsConversionTest.edit(
        TsConversionTest.parse(text),
        (node: ts.Node): ts.Node =>
          ts.isStringLiteral(node) && node.text === '原样;文本'
            ? TsViewStrings.literal('新:值')
            : ts.isPropertyAccessExpression(node) && node.name.text === 'echo'
              ? ts.factory.updatePropertyAccessExpression(
                  node,
                  node.expression,
                  ts.factory.createIdentifier('echoAgain'),
                )
              : node,
      )
      const restored: BescriptDeviceContext = TsConversionTest.fromTs(transformed, basis, context)
      assert.equal(
        BescriptWriter.serialize(TsConversionTest.script(restored)),
        'begincodeV2\nname:测试\nlines:\n9:fun echoAgain(String 新@1值)\nendcode',
      )
    })
    test('旧版 TS 转义和 BES 注释经真实编辑往返', (): void => {
      const source: string =
        'begincodeV2\nname:测试\ncomment:头@1注释\nparams:Float 3-值\nreturn:Float return\nlines:\n//保留@2注释\nFloat return=fun create.float(var 3-值)\nfun echo(String 中文“a”@1@@\\)\nendcode'
      const initial: BescriptDeviceContext = TsConversionTest.context(source)
      const context: BescriptDeviceContext = {
        ...initial,
        globalVariables: [{ name: "全'局", typeName: VarTypeName.Float, comment: Option.none() }],
      }
      const basis: ConversionBasisData = TsConversionTest.basis()
      const text: string = ts
        .createPrinter()
        .printFile(TsSyntax.lower(DeviceTsConverter.toTs(context, basis)))
      const syntax: ts.SourceFile = TsConversionTest.parse(text)
      const nodes: readonly ts.Node[] = TsConversionTest.nodes(syntax)
      const declarations: ts.VariableDeclaration[] = nodes.filter(ts.isVariableDeclaration)
      assert.deepEqual(
        declarations.map((declaration: ts.VariableDeclaration): string =>
          declaration.name.getText(syntax),
        ),
        ['X_return'],
      )
      assert.ok(
        declarations.every(
          (declaration: ts.VariableDeclaration): boolean =>
            declaration.initializer !== undefined && ts.isCallExpression(declaration.initializer),
        ),
      )
      assert.deepEqual(
        nodes
          .filter(ts.isParameter)
          .map((node: ts.ParameterDeclaration): string => node.name.getText(syntax)),
        ['X_3_x2D_值'],
      )
      assert.deepEqual(
        nodes
          .filter(ts.isPropertyDeclaration)
          .map((node: ts.PropertyDeclaration): string => node.name.getText(syntax)),
        ['__concreteBrand', '#globals', '测试'],
      )
      assert.deepEqual(
        nodes
          .filter(ts.isPropertyAssignment)
          .filter(
            (node: ts.PropertyAssignment): boolean =>
              ts.isPropertyDeclaration(node.parent.parent) &&
              node.parent.parent.name.getText(syntax) === '#globals',
          )
          .map((node: ts.PropertyAssignment): string => node.name.getText(syntax)),
        ['X_全_x27_局'],
      )
      assert.deepEqual(
        nodes
          .filter(ts.isReturnStatement)
          .map((node: ts.ReturnStatement): string => node.getText(syntax)),
        ['return X_return;'],
      )
      const string: ts.StringLiteral = Option.getOrThrow(
        Option.fromUndefinedOr(
          nodes
            .filter(ts.isStringLiteral)
            .find((node: ts.StringLiteral): boolean => node.text === '中文“a”:@\\'),
        ),
      )
      assert.equal(string.getText(syntax), '"中文\\u201ca\\u201d:@\\\\"')
      assert.equal(
        Option.getOrThrow(Option.fromUndefinedOr(TsConversionTest.script(initial).nodes[0])).text,
        '//保留@2注释',
      )
      const edited: string = text
        .replaceAll(TsViewNames.encode('3-值'), TsViewNames.encode('4-值'))
        .replace('//保留;注释', '//修改:注释')
      const samples: readonly (readonly [string, string])[] = [
        [text, source],
        [
          edited,
          'begincodeV2\nname:测试\ncomment:头@1注释\nparams:Float 4-值\nreturn:Float return\nlines:\n//修改@1注释\nFloat return=fun create.float(var 4-值)\nfun echo(String 中文“a”@1@@\\)\nendcode',
        ],
      ]
      for (const [input, expected] of samples) {
        const restored: BescriptDeviceContext = TsConversionTest.fromTs(
          TsConversionTest.parse(input),
          basis,
          context,
        )
        assert.deepEqual(restored.globalVariables, context.globalVariables)
        assert.equal(BescriptWriter.serialize(TsConversionTest.script(restored)), expected)
      }
    })
    test('同一别名命中两个零件时拒绝按编号或输入顺序挑选目标', (): void => {
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nact 54./目标.fire(Enum 1)\nendcode',
      )
      const basis: ConversionBasisData = TsConversionTest.basis()
      const first: ActTarget = Option.getOrThrow(Option.fromUndefinedOr(basis.targets[0]))
      const second: ActTarget = { ...first, id: '2', className: 'Other' }
      for (const targets of [
        [first, second],
        [second, first],
      ])
        assert.throws((): TsViewAst => DeviceTsConverter.toTs(context, { ...basis, targets }), {
          message: 'ambiguous-target: fire',
        })
    })

    test('控制、等待、变量调用、跨零件、枚举及禁用壳配对保留', (): void => {
      const source: string =
        'begincodeV2\nname:测试\nparams:Float 值\nlines:\nif{fun predicate()\n  Float 值=varf Float.值.add(Float 2)\n}\nwhile{fun predicate()\n  fun continue()\n  fun break()\n}\nasync fun pause()\ndelay fun create.float(Float 1)\ntoolf log(String x)\ndvf 值.Float.add(Float 3)\nact 54./目标.fire(Enum 1)\n/*if{fun predicate()\n  fun echo(String 启用)\n  /*while{fun predicate()\n    fun echo(String 深层启用)\n  /*}\n/*}\n/*fun echo(String 禁用)\nfun break()\nendcode'
      TsConversionTest.roundtrip(source)
      const printed: string = ts
        .createPrinter()
        .printFile(
          TsSyntax.lower(
            DeviceTsConverter.toTs(TsConversionTest.context(source), TsConversionTest.basis()),
          ),
        )
      assert.ok(
        TsConversionTest.nodes(TsConversionTest.parse(printed)).some(
          (node: ts.Node): boolean =>
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.name.text === 'byName' &&
            ts.isStringLiteral(Option.getOrThrow(Option.fromNullishOr(node.arguments[0]))) &&
            Option.getOrThrow(Option.fromNullishOr(node.arguments[0])).getText() !== '',
        ),
        printed,
      )
    })
    test('方法和全局变量可同名，局部变量独立遮蔽，初始化受限', (): void => {
      const base: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nparams:Float 同名\nlines:\nFloat 同名=fun create.float(Float 1)\nFloat 测试=fun create.float(Float 2)\nFloat 局部=fun create.float(Float 3)\nFloat 局部=fun create.float(Float 4)\nendcode\n',
      )
      const context: BescriptDeviceContext = {
        ...base,
        globalVariables: [
          { name: '同名', typeName: VarTypeName.Float, comment: Option.none() },
          { name: '测试', typeName: VarTypeName.Float, comment: Option.some('注释') },
        ],
      }
      const basis: ConversionBasisData = TsConversionTest.basis()
      const text: string = ts
        .createPrinter()
        .printFile(TsSyntax.lower(DeviceTsConverter.toTs(context, basis)))
      assert.equal(
        TsConversionTest.nodes(TsConversionTest.parse(text)).filter(
          (node: ts.Node): boolean =>
            ts.isVariableDeclaration(node) &&
            ts.isIdentifier(node.name) &&
            node.name.text === '局部',
        ).length,
        1,
      )
      assert.ok(
        TsConversionTest.nodes(TsConversionTest.parse(text)).some(
          (node: ts.Node): boolean =>
            ts.isPropertyAccessExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.expression.kind === ts.SyntaxKind.ThisKeyword &&
            node.expression.name.text === '#globals' &&
            node.name.text === '测试',
        ),
        text,
      )
      assert.deepEqual(
        TsConversionTest.fromTs(TsConversionTest.parse(text), basis, context),
        context,
      )
      for (const unapproved of ['this.测试', 'this.#globals["测试"]', 'this.#globals?.测试']) {
        assert.throws(
          (): BescriptDeviceContext =>
            TsConversionTest.fromTs(
              TsConversionTest.parse(text.replace('this.#globals.测试', unapproved)),
              basis,
              context,
            ),
          // eslint-disable-next-line toolkit-test-regex/usage -- 核对被禁用引用的两种明确 AST 拒绝诊断。
          /不支持的变量引用|TS 节点不属于零件视图子集/u,
        )
      }
      for (const unapproved of ['"测试": BeFloat', '["测试"]: BeFloat'])
        expect((): BescriptDeviceContext =>
          TsConversionTest.fromTs(
            TsConversionTest.parse(text.replace('测试: BeFloat', unapproved)),
            basis,
            context,
          ),
        ).toThrow('TS 节点不属于零件视图子集')
      expect((): BescriptDeviceContext =>
        TsConversionTest.fromTs(
          TsConversionTest.parse(
            text.replace('BeFloat.GlobalVarInitialize()', 'new BeFloat.Const(7)'),
          ),
          basis,
          context,
        ),
      ).toThrow('默认初始化')
    })
    test('事件生效签名覆写但源码签名和两种私有标记独立保留', (): void => {
      const ast: LocalAst = BescriptConverter.parse(
        'begincode\nname:源码\nprivate:1\nparams:Long 原参数\nreturn:Long 原参数\nlines:\nfun echo(String 事件)\nendcode\n',
      )
      const context: BescriptDeviceContext = {
        metadata: {
          deviceType: 54,
          logicName: Option.none(),
          mechFileGuid: Option.none(),
          stickToBone: Option.none(),
        },
        globalVariables: [],
        scriptGroups: [
          {
            kind: ScriptGroupKind.Event,
            eventName: Option.some('Tick'),
            entries: [
              {
                binding: {
                  origin: ScriptOrigin.Repository,
                  name: '引用',
                  guid: Option.some('a'.repeat(32)),
                  isPrivate: false,
                  sourceRelativePath: 'code/source.code',
                },
                ast,
              },
            ],
          },
          { kind: ScriptGroupKind.Custom, eventName: Option.none(), entries: [] },
          { kind: ScriptGroupKind.Event, eventName: Option.some('Empty'), entries: [] },
        ],
      }
      const base: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...base,
        events: [
          {
            name: 'Tick',
            registrationName: 'Tick',
            summary: Option.none(),
            parameters: [{ name: '$value', typeName: VarTypeName.Float }],
          },
          { name: 'Empty', registrationName: 'Empty', summary: Option.none(), parameters: [] },
        ],
      }
      const syntax: string = ts
        .createPrinter()
        .printFile(TsSyntax.lower(DeviceTsConverter.toTs(context, basis)))
      assert.deepEqual(
        TsConversionTest.fromTs(TsConversionTest.parse(syntax), basis, context),
        context,
      )
      expect((): BescriptDeviceContext =>
        TsConversionTest.fromTs(
          TsConversionTest.parse(syntax.replace('this: Device_Test', 'this: DeviceType_54')),
          basis,
          context,
        ),
      ).toThrow('TS 节点不属于零件视图子集')
    })
    test('按自定义脚本签名读写 Curve 常量', (): void => {
      const input: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...input,
        types: [
          ...input.types,
          { name: VarTypeName.Curve, tsName: 'BeCurve', bases: [], storage: TypeStorage.Reference },
        ],
        targets: input.targets.map((target: ActTarget): ActTarget => ({
          ...target,
          methods: [
            {
              besName: '绘制',
              tsName: 'Draw',
              parameters: [{ name: '曲线', typeName: VarTypeName.Curve }],
              returnType: Option.none(),
              isPrivate: false,
              asynchronous: false,
            },
          ],
        })),
      }
      for (const prefix of ['', '/*']) {
        const sample: string = '-2.01234567890123456789'
        const edited: string = '-3.01234567890123456789'
        const source: string =
          'begincodeV2\nname:测试\nlines:\n' +
          prefix +
          'act 54.1.绘制(Curve 0,1;1,' +
          sample +
          ')\nendcode'
        const context: BescriptDeviceContext = TsConversionTest.context(source)
        const syntax: string = ts
          .createPrinter()
          .printFile(TsSyntax.lower(DeviceTsConverter.toTs(context, basis)))
        for (const value of [sample, edited]) {
          const translated: BescriptDeviceContext = TsConversionTest.fromTs(
            TsConversionTest.parse(syntax.replace(sample, value)),
            basis,
            context,
          )
          const group: BescriptDeviceContext['scriptGroups'][number] = Option.getOrThrow(
            Option.fromNullishOr(translated.scriptGroups[0]),
          )
          const method: DeviceFunction = Option.getOrThrow(Option.fromNullishOr(group.entries[0]))
          assert.equal(BescriptWriter.serialize(method.ast), source.replace(sample, value))
        }
      }
    })

    test('调色板颜色保留 RGBA 与名称并支持编辑名称', (): void => {
      const input: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...input,
        types: [
          ...input.types,
          { name: VarTypeName.Color, tsName: 'BeColor', bases: [], storage: TypeStorage.Value },
        ],
        methods: [
          ...input.methods,
          TsConversionTest.method('paint', 'paint', [VarTypeName.Color], Option.none()),
        ],
      }
      const source: string =
        'begincodeV2\nname:测试\nlines:\nfun paint(Color 关卡按钮浅字)\nfun paint(Color 255,245,218,255,关卡按钮浅字)\nendcode'
      const context: BescriptDeviceContext = TsConversionTest.context(source)
      const syntax: string = TsViewPrinter.print(DeviceTsConverter.toTs(context, basis))
      assert.ok(syntax.includes('new BeColor.Const(ColorPalette.get("关卡按钮浅字"))'))
      assert.ok(
        syntax.includes('new BeColor.Const(255, 245, 218, 255, ColorPalette.get("关卡按钮浅字"))'),
      )
      assert.throws(
        (): BescriptDeviceContext =>
          TsConversionTest.fromTs(
            TsConversionTest.parse(
              syntax.replace('ColorPalette.get("关卡按钮浅字")', '"关卡按钮浅字"'),
            ),
            basis,
            context,
          ),
        { message: '调色板颜色必须使用 ColorPalette.get 引用' },
      )
      for (const palette of ['关卡按钮浅字', '任务文字棕']) {
        const converted: BescriptDeviceContext = TsConversionTest.fromTs(
          TsConversionTest.parse(syntax.replaceAll('关卡按钮浅字', palette)),
          basis,
          context,
        )
        const entry: DeviceFunction = Option.getOrThrow(
          Option.fromUndefinedOr(converted.scriptGroups[0]?.entries[0]),
        )
        assert.equal(
          BescriptWriter.serialize(entry.ast),
          source.replaceAll('关卡按钮浅字', palette),
        )
      }
    })

    test('Canvas 两种内联、两种 GUID 与模板特殊字符经纯嵌套调用无损', (): void => {
      const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
        `<Canvas name={"UI"}>
<UILabel name={"label"} text={"\` \${value} \\\\ end"} />
</Canvas>`,
      )
      const values: readonly string[] = [
        CanvasConverter.toInlineBase64(document),
        CanvasConverter.toInlineHjson(document),
        'guid:' + 'a'.repeat(32),
        '==guid:' + 'b'.repeat(32) + '==',
      ]
      for (const value of values) {
        const source: string = 'begincodeV2\nname:测试\nlines:\nfun canvas(Canvas )\nendcode\n'
        const initial: BescriptDeviceContext = TsConversionTest.context(source)
        const ast: LocalAst = TsConversionTest.script(initial)
        const node: LocalAstNode = Option.getOrThrow(Option.fromNullishOr(ast.nodes[0]))
        const call: CallSignature = Option.getOrThrow(node.call)
        const updated: LocalAst = {
          ...ast,
          nodes: [
            {
              ...node,
              call: Option.some({
                ...call,
                arguments: call.arguments.map(
                  (
                    argument: import('../../../src/toolkit/script/language/format/local_ast/LocalAst.ts').CallArgument,
                  ): typeof argument => ({ ...argument, decodedText: value }),
                ),
              }),
            },
          ],
        }
        const context: BescriptDeviceContext = TsConversionTest.context(
          BescriptWriter.serialize(updated),
        )
        const basis: ConversionBasisData = TsConversionTest.basis()
        const text: string = ts
          .createPrinter()
          .printFile(TsSyntax.lower(DeviceTsConverter.toTs(context, basis)))
        const restored: BescriptDeviceContext = TsConversionTest.fromTs(
          TsConversionTest.parse(text),
          basis,
          context,
        )
        assert.equal(
          BescriptWriter.serialize(TsConversionTest.script(restored)),
          BescriptWriter.serialize(TsConversionTest.script(context)),
        )
        if (value.startsWith('canvas:') || value.startsWith('==hjson:')) {
          const edited: BescriptDeviceContext = TsConversionTest.fromTs(
            TsConversionTest.edit(TsConversionTest.parse(text), (node: ts.Node): ts.Node =>
              ts.isNoSubstitutionTemplateLiteral(node)
                ? ts.factory.createNoSubstitutionTemplateLiteral(
                    node.text.replace('name={"UI"}', 'name={"Changed"}'),
                  )
                : ts.isStringLiteral(node) && node.text === VarTypeName.UI.valueOf()
                  ? TsViewStrings.literal('Changed')
                  : node,
            ),
            basis,
            context,
          )
          const editedArgument: string = Option.getOrThrow(
            Option.fromNullishOr(
              Option.getOrThrow(
                Option.getOrThrow(Option.fromNullishOr(TsConversionTest.script(edited).nodes[0]))
                  .call,
              ).arguments[0],
            ),
          ).decodedText
          assert.notEqual(editedArgument, value)
          assert.equal(CanvasConverter.fromInline(editedArgument).name, 'Changed')
        }
      }
    })
    test('输入变化改变结果、错误隔离及空组不凭空生成', (): void => {
      const source: string = 'begincodeV2\nname:测试\nlines:\nfun echo(String x)\nendcode'
      const context: BescriptDeviceContext = TsConversionTest.context(source)
      const basis: ConversionBasisData = TsConversionTest.basis()
      const missing: ConversionBasisData = { ...basis, methods: [] }
      assert.throws((): ts.SourceFile => TsSyntax.lower(DeviceTsConverter.toTs(context, missing)))
      TsConversionTest.roundtrip(source)
      const changed: ConversionBasisData = {
        ...basis,
        methods: basis.methods.map((method: PlatformMethod): PlatformMethod =>
          method.besName === 'echo' ? { ...method, tsName: 'renamed' } : method,
        ),
      }
      const printed: ts.SourceFile = TsConversionTest.parse(
        TsViewPrinter.print(DeviceTsConverter.toTs(context, changed)),
      )
      assert.deepEqual(
        TsConversionTest.nodes(printed)
          .filter(ts.isCallExpression)
          .map((call: ts.CallExpression): string => call.expression.getText(printed)),
        ['BeScript({ name: "测试" })', 'BeScript', 'G.renamed'],
      )
      assert.deepEqual(
        TsConversionTest.fromTs(
          TsSyntax.lower(DeviceTsConverter.toTs({ ...context, scriptGroups: [] }, basis)),
          basis,
          { ...context, scriptGroups: [] },
        ).scriptGroups,
        [],
      )
    })
  }

  /** @anchor bescript-ts-device */
  public static basis(): ConversionBasisData {
    const methods: PlatformMethod[] = [
      TsConversionTest.method(
        'create.float',
        'createFloat',
        [VarTypeName.Float],
        Option.some(VarTypeName.Float),
      ),
      TsConversionTest.method('echo', 'echo', [VarTypeName.String], Option.none()),
      TsConversionTest.method('echoAgain', 'echoAgain', [VarTypeName.String], Option.none()),
      TsConversionTest.method('predicate', 'predicate', [], Option.some(VarTypeName.Bool)),
      {
        ...TsConversionTest.method('pause', 'pause', [], Option.none()),
        awaitMode: AwaitMode.Async,
        advisory: Option.none(),
        requiresCollision: false,
      },
      {
        ...TsConversionTest.method('log', 'log', [VarTypeName.String], Option.none()),
        kind: CallKind.ToolFunction,
        receiver: 'Tool',
      },
      {
        ...TsConversionTest.method(
          'add',
          'add',
          [VarTypeName.Float],
          Option.some(VarTypeName.Float),
        ),
        kind: CallKind.VariableFunction,
        ownerType: Option.some(VarTypeName.Float),
      },
      {
        ...TsConversionTest.method(
          'add',
          'add',
          [VarTypeName.Float],
          Option.some(VarTypeName.Float),
        ),
        kind: CallKind.DeviceFunction,
        ownerType: Option.some(VarTypeName.Float),
      },
      {
        ...TsConversionTest.method('fire', 'fire', [VarTypeName.Enum], Option.none()),
        kind: CallKind.Action,
        ownerType: Option.some('54'),
        parameters: [
          {
            typeName: VarTypeName.Enum,
            valueType: VarTypeName.Enum,
            implicitString: false,
            constant: ConstantKind.Enum,
            enumName: Option.some('Test'),
          },
        ],
      },
      {
        ...TsConversionTest.method('canvas', 'canvas', [VarTypeName.Canvas], Option.none()),
        parameters: [
          {
            typeName: VarTypeName.Canvas,
            valueType: VarTypeName.Canvas,
            implicitString: false,
            constant: ConstantKind.Canvas,
            enumName: Option.none(),
          },
        ],
      },
    ]
    return {
      identity: {
        deviceRelativePath: 'mech/0',
        id: '0',
        scope: 'mech',
        namespaceName: 'Mech_Test',
        className: 'Device_Test_0',
        baseClassName: 'DeviceType_54',
        collidable: false,
        internalCore: Option.none(),
      },
      imageSlices: [],
      canvasReferences: [
        { guid: 'a'.repeat(32), name: 'ui.Legacy', sourceRelativePath: 'ui/Legacy.canvas' },
        { guid: 'b'.repeat(32), name: 'ui.Modern', sourceRelativePath: 'ui/Modern.canvas' },
      ],
      targets: [
        {
          scope: 'mech',
          id: '1',
          deviceType: '54',
          logicName: Option.some('目标'),
          className: 'Target',
          methods: [],
        },
      ],
      types: [
        VarTypeName.Float,
        VarTypeName.Long,
        VarTypeName.Number,
        VarTypeName.String,
        VarTypeName.Bool,
        VarTypeName.Canvas,
        VarTypeName.Enum,
        VarTypeName.UI,
        VarTypeName.UILabel,
        VarTypeName.Any,
      ].map((name: VarTypeName): PlatformType => ({
        name,
        tsName: 'Be' + name,
        storage: [VarTypeName.Canvas, VarTypeName.UI, VarTypeName.UILabel].includes(name)
          ? TypeStorage.Reference
          : TypeStorage.Value,
        bases:
          name === VarTypeName.UILabel
            ? [VarTypeName.UI]
            : name === VarTypeName.Float || name === VarTypeName.Long
              ? [VarTypeName.Number]
              : [],
      })),
      methods,
      events: [],
      enums: [{ name: 'Test', tsName: 'E', values: [{ value: '1', tsName: 'One' }] }],
    }
  }

  /** @anchor bescript-ts-device */
  public static method(
    besName: string,
    tsName: string,
    types: readonly VarTypeName[],
    returnType: Option.Option<VarTypeName>,
  ): PlatformMethod {
    return {
      kind: CallKind.Function,
      ownerType: Option.none(),
      besName,
      tsName,
      receiver: 'G',
      typeArguments: [],
      parameters: types.map((typeName: VarTypeName): ParameterSemantics => ({
        typeName,
        valueType: typeName,
        implicitString: false,
        constant: typeName === VarTypeName.Canvas ? ConstantKind.Empty : ConstantKind.Value,
        enumName: Option.none(),
      })),
      argumentOrder: types.map((_type: VarTypeName, index: number): number => index),
      returnType,
      awaitMode: AwaitMode.Sync,
      advisory: Option.none(),
      requiresCollision: false,
    }
  }

  /** @anchor bescript-ts-device */
  public static context(source: string): BescriptDeviceContext {
    return {
      metadata: {
        deviceType: 54,
        logicName: Option.none(),
        mechFileGuid: Option.none(),
        stickToBone: Option.none(),
      },
      globalVariables: [],
      scriptGroups: [
        {
          kind: ScriptGroupKind.Custom,
          eventName: Option.none(),
          entries: [
            {
              binding: {
                origin: ScriptOrigin.Inline,
                name: '测试',
                guid: Option.none(),
                isPrivate: false,
                sourceRelativePath: 'mech/0/scripts/测试.code',
              },
              ast: BescriptConverter.parse(source),
            },
          ],
        },
      ],
    }
  }

  /** @anchor bescript-ts-device */
  public static script(context: BescriptDeviceContext): LocalAst {
    const group: readonly DeviceFunction[] = Option.getOrThrow(
      Option.fromNullishOr(context.scriptGroups[0]),
    ).entries
    return Option.getOrThrow(Option.fromNullishOr(group[0])).ast
  }

  /** @anchor bescript-ts-device */
  public static parse(text: string): ts.SourceFile {
    return ts.createSourceFile('view.ts', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  }

  /** @anchor bescript-ts-device */
  public static nodes(node: ts.Node): readonly ts.Node[] {
    const nodes: ts.Node[] = [node]
    ts.forEachChild(node, (child: ts.Node): void => {
      nodes.push(...TsConversionTest.nodes(child))
    })
    return nodes
  }

  /** @anchor bescript-ts-device */
  public static edit(file: ts.SourceFile, edit: (node: ts.Node) => ts.Node): ts.SourceFile {
    const transform: ts.TransformationResult<ts.SourceFile> = ts.transform(file, [
      (context: ts.TransformationContext): ts.Transformer<ts.SourceFile> => {
        const visit: ts.Visitor = (node: ts.Node): ts.VisitResult<ts.Node> =>
          ts.visitEachChild(edit(node), visit, context)
        return (sourceFile: ts.SourceFile): ts.SourceFile =>
          ts.visitEachChild(sourceFile, visit, context)
      },
    ])
    try {
      return Option.getOrThrow(Option.fromNullishOr(transform.transformed[0]))
    } finally {
      transform.dispose()
    }
  }

  private static roundtrip(source: string): void {
    const context: BescriptDeviceContext = TsConversionTest.context(source)
    const basis: ConversionBasisData = TsConversionTest.basis()
    for (const parsed of [false, true]) {
      const file: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(context, basis))
      const result: BescriptDeviceContext = TsConversionTest.fromTs(
        parsed ? TsConversionTest.parse(ts.createPrinter().printFile(file)) : file,
        basis,
        context,
      )
      assert.equal(BescriptWriter.serialize(TsConversionTest.script(result)), source)
    }
  }

  /** @anchor bescript-ts-device */
  public static verify(context: BescriptDeviceContext, basis: ConversionBasisData): void {
    const before: string = JSON.stringify([context, basis])
    for (const parsed of [false, true]) {
      let current: BescriptDeviceContext = context
      for (let round: number = 0; round < 2; round += 1) {
        const ast: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(current, basis))
        current = TsConversionTest.fromTs(
          parsed ? TsConversionTest.parse(ts.createPrinter().printFile(ast)) : ast,
          basis,
          current,
        )
        assert.deepEqual(current, context)
        for (const [index, group] of current.scriptGroups.entries()) {
          for (const [position, item] of group.entries.entries()) {
            const original: DeviceFunction = Option.getOrThrow(
              Option.fromNullishOr(
                Option.getOrThrow(Option.fromNullishOr(context.scriptGroups[index])).entries[
                  position
                ],
              ),
            )
            assert.equal(BescriptWriter.serialize(item.ast), BescriptWriter.serialize(original.ast))
          }
        }
      }
    }
    assert.equal(JSON.stringify([context, basis]), before)
  }
}

/**
 * @anchor bescript-ts-calls
 * @anchor bescript-ts-bindings
 * @anchor bescript-ts-basis
 * @anchor bescript-ts-targets
 * @anchor bescript-ts-async-dependencies
 * @anchor bescript-ts-statements
 */
export class TsCallSemanticsTest {
  private constructor() {}

  static {
    test('参数槽按方向接受变量、按槽类型接受常量', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const methods: readonly PlatformMethod[] = [
        TsConversionTest.method('take', 'take', [VarTypeName.Any], Option.none()),
        TsConversionTest.method('format', 'format', [VarTypeName.String], Option.none()),
        TsConversionTest.method('number', 'number', [VarTypeName.Number], Option.none()),
        TsConversionTest.method('ui', 'ui', [VarTypeName.UI], Option.none()),
        TsConversionTest.method('label', 'label', [VarTypeName.UILabel], Option.none()),
        TsConversionTest.method('float', 'float', [VarTypeName.Float], Option.none()),
      ].map((method: PlatformMethod): PlatformMethod => ({
        ...method,
        parameters: method.parameters.map((parameter: ParameterSemantics): ParameterSemantics => ({
          ...parameter,
          implicitString: method.besName === 'format',
          constant:
            parameter.valueType === VarTypeName.Any ? ConstantKind.Empty : parameter.constant,
        })),
      }))
      const basis: ConversionBasisData = { ...base, methods: [...base.methods, ...methods] }
      const header: string =
        'begincodeV2\nname:测试\nparams:String text\nFloat fraction\nLong integer\nNumber number\nUILabel label\nUI ui\nBool flag\nlines:\n'
      const source: string =
        header +
        'fun take(var text)\nfun take(var fraction)\nfun take(var label)\nfun take(Any )\n' +
        'fun format(var flag)\nfun format(String word)\nfun number(var fraction)\n' +
        'fun number(var integer)\nfun number(Number 2)\nfun ui(var label)\n' +
        'fun label(var label)\nfun float(var fraction)\nfun echo(var text)\nendcode'
      const context: BescriptDeviceContext = TsConversionTest.context(source)
      TsConversionTest.verify(context, basis)
      const view: string = TsViewPrinter.print(DeviceTsConverter.toTs(context, basis))
      const invalid: readonly (readonly [string, string, string, string, string, string])[] = [
        [
          'take(Any )',
          'take(String word)',
          'take(new BeAny.Const())',
          'take(new BeString.Const("word"))',
          '常量类型',
          '常量表达式',
        ],
        [
          'take(Any )',
          'take(Any word)',
          'take(new BeAny.Const())',
          'take(new BeAny.Const(""))',
          '不允许非空',
          '空常量不接受实参',
        ],
        [
          'format(String word)',
          'format(Bool 1)',
          'format(new BeString.Const("word"))',
          'format(new BeBool.Const(true))',
          '常量类型',
          '常量表达式',
        ],
        [
          'echo(var text)',
          'echo(var fraction)',
          'echo(text)',
          'echo(fraction)',
          'Float → String',
          'Float → String',
        ],
        [
          'number(var fraction)',
          'number(var flag)',
          'number(fraction)',
          'number(flag)',
          'Bool → Number',
          'Bool → Number',
        ],
        [
          'label(var label)',
          'label(var ui)',
          'label(label)',
          'label(ui)',
          'UI → UILabel',
          'UI → UILabel',
        ],
        [
          'float(var fraction)',
          'float(var number)',
          'float(fraction)',
          'float(number)',
          'Number → Float',
          'Number → Float',
        ],
      ]
      for (const [oldBes, newBes, oldTs, newTs, forward, reverse] of invalid) {
        expect((): TsViewAst =>
          DeviceTsConverter.toTs(TsConversionTest.context(source.replace(oldBes, newBes)), basis),
        ).toThrow(forward)
        expect((): BescriptDeviceContext =>
          TsConversionTest.fromTs(
            TsConversionTest.parse(view.replace(oldTs, newTs)),
            basis,
            context,
          ),
        ).toThrow(reverse)
      }
    })

    test('控制条件必须产生 Bool，正反向均拒绝无返回和丢弃结果', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...base,
        methods: [
          ...base.methods,
          TsConversionTest.method('noResult', 'noResult', [], Option.none()),
          TsConversionTest.method('number', 'number', [], Option.some(VarTypeName.Float)),
        ],
      }
      for (const kind of ['if', 'while']) {
        for (const call of ['fun noResult()', 'fun number()', '=fun predicate()']) {
          const context: BescriptDeviceContext = TsConversionTest.context(
            'begincodeV2\nname:测试\nlines:\n' + kind + '{' + call + '\n}\nendcode\n',
          )
          assert.throws(
            (): ts.SourceFile => TsSyntax.lower(DeviceTsConverter.toTs(context, basis)),
            // eslint-disable-next-line toolkit-test-regex/usage -- 核对非法控制调用由调用限制或类型检查拒绝。
            /控制调用|平台类型不兼容/u,
          )
        }
        const conditionContext: BescriptDeviceContext = TsConversionTest.context(
          'begincodeV2\nname:测试\nlines:\n' + kind + '{fun predicate()\n}\nendcode\n',
        )
        const file: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(conditionContext, basis))
        for (const replacement of ['noResult', 'number', 'discard']) {
          const edited: ts.SourceFile = TsConversionTest.edit(file, (node: ts.Node): ts.Node => {
            if (replacement === 'discard') {
              if (ts.isIfStatement(node))
                return ts.factory.updateIfStatement(
                  node,
                  ts.factory.createVoidExpression(node.expression),
                  node.thenStatement,
                  node.elseStatement,
                )
              if (ts.isWhileStatement(node))
                return ts.factory.updateWhileStatement(
                  node,
                  ts.factory.createVoidExpression(node.expression),
                  node.statement,
                )
              return node
            }
            if (
              !ts.isCallExpression(node) ||
              !ts.isPropertyAccessExpression(node.expression) ||
              node.expression.name.text !== 'predicate'
            )
              return node
            return ts.factory.updateCallExpression(
              node,
              ts.factory.updatePropertyAccessExpression(
                node.expression,
                node.expression.expression,
                ts.factory.createIdentifier(replacement),
              ),
              node.typeArguments,
              node.arguments,
            )
          })
          for (const current of [
            edited,
            TsConversionTest.parse(ts.createPrinter().printFile(edited)),
          ])
            assert.throws(
              (): BescriptDeviceContext =>
                TsConversionTest.fromTs(current, basis, conditionContext),
              // eslint-disable-next-line toolkit-test-regex/usage -- 核对非法控制调用由调用限制或类型检查拒绝。
              /控制调用|平台类型不兼容/u,
            )
        }
      }
    })

    test('泛型和参数数量区分同名 TS 方法，参数排列可双向编辑', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...base,
        methods: [
          ...base.methods,
          {
            ...TsConversionTest.method(
              'make.float',
              'make',
              [VarTypeName.Float, VarTypeName.String],
              Option.some(VarTypeName.Float),
            ),
            typeArguments: [VarTypeName.Float],
            argumentOrder: [1, 0],
          },
          {
            ...TsConversionTest.method(
              'make.float1',
              'make',
              [VarTypeName.Float],
              Option.some(VarTypeName.Float),
            ),
            typeArguments: [VarTypeName.Float],
          },
          {
            ...TsConversionTest.method(
              'make.long',
              'make',
              [VarTypeName.Long, VarTypeName.String],
              Option.some(VarTypeName.Long),
            ),
            typeArguments: [VarTypeName.Long],
            argumentOrder: [1, 0],
          },
        ],
      }
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nFloat 值=fun make.float(Float 1:String 标签)\nFloat 短=fun make.float1(Float 3)\nLong 整数=fun make.long(Long 2:String 另一个)\nendcode\n',
      )
      TsConversionTest.verify(context, basis)
      const file: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(context, basis))
      const calls: readonly ts.CallExpression[] = TsConversionTest.nodes(file).filter(
        ts.isCallExpression,
      )
      const made: ts.CallExpression = Option.getOrThrow(
        Option.fromNullishOr(
          calls.find(
            (call: ts.CallExpression): boolean =>
              ts.isPropertyAccessExpression(call.expression) &&
              call.expression.name.text === 'make',
          ),
        ),
      )
      assert.equal(Option.getOrThrow(Option.fromNullishOr(made.typeArguments)).length, 1)
      const first: ts.Expression = Option.getOrThrow(Option.fromNullishOr(made.arguments[0]))
      assert.ok(ts.isNewExpression(first))
      const firstValue: ts.Expression = Option.getOrThrow(
        Option.fromNullishOr(first.arguments?.[0]),
      )
      assert.ok(ts.isStringLiteral(firstValue))
      assert.equal(firstValue.text, '标签')
      const edited: ts.SourceFile = TsConversionTest.edit(file, (node: ts.Node): ts.Node =>
        ts.isStringLiteral(node) && node.text === '标签' ? TsViewStrings.literal('新标签') : node,
      )
      const restored: LocalAst = TsConversionTest.script(
        TsConversionTest.fromTs(edited, basis, context),
      )
      const call: CallSignature = Option.getOrThrow(
        Option.getOrThrow(Option.fromNullishOr(restored.nodes[0])).call,
      )
      assert.equal(Option.getOrThrow(Option.fromNullishOr(call.arguments[1])).decodedText, '新标签')
    })

    test('结果类型独立于父类型变量，变量属主 as 必须遵守显式继承', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...base,
        methods: [
          ...base.methods,
          TsConversionTest.method(
            'create.label',
            'createLabel',
            [],
            Option.some(VarTypeName.UILabel),
          ),
          {
            ...TsConversionTest.method('touch', 'touch', [], Option.none()),
            kind: CallKind.VariableFunction,
            ownerType: Option.some(VarTypeName.UI),
          },
        ],
      }
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nparams:UI 对象\nUILabel 标签\nlines:\nUI 对象=fun create.label()\nvarf UI.标签.touch()\nendcode\n',
      )
      TsConversionTest.verify(context, basis)
      const file: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(context, basis))
      const editedType: ts.SourceFile = TsConversionTest.edit(file, (node: ts.Node): ts.Node =>
        ts.isAsExpression(node) && ts.isCallExpression(node.expression) ? node.expression : node,
      )
      assert.equal(
        BescriptWriter.serialize(
          TsConversionTest.script(TsConversionTest.fromTs(editedType, basis, context)),
        ),
        BescriptWriter.serialize(TsConversionTest.script(context)).replace(
          'UI 对象=',
          'UILabel 对象=',
        ),
      )
      const edited: ts.SourceFile = TsConversionTest.edit(file, (node: ts.Node): ts.Node =>
        ts.isAsExpression(node)
          ? ts.factory.updateAsExpression(
              node,
              node.expression,
              ts.factory.createTypeReferenceNode('BeFloat'),
            )
          : node,
      )
      expect((): BescriptDeviceContext => TsConversionTest.fromTs(edited, basis, context)).toThrow(
        '平台类型不兼容',
      )
    })

    test('新写入的变量调用从 TS 语法区分游戏与编辑器方法', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...base,
        methods: [
          ...base.methods,
          {
            ...TsConversionTest.method('touch', 'touch', [], Option.none()),
            kind: CallKind.VariableFunction,
            ownerType: Option.some(VarTypeName.UI),
          },
          {
            ...TsConversionTest.method('reset', 'reset', [], Option.none()),
            kind: CallKind.DeviceFunction,
            ownerType: Option.some(VarTypeName.UI),
          },
        ],
      }
      const source: string = 'begincodeV2\nname:测试\nparams:UILabel 标签\nFloat 值\nlines:\n'
      const original: string = source + 'varf UI.标签.touch()\nendcode'
      const originalContext: BescriptDeviceContext = TsConversionTest.context(original)
      const text: string = ts
        .createPrinter()
        .printFile(TsSyntax.lower(DeviceTsConverter.toTs(originalContext, basis)))
      const parsed: ts.SourceFile = TsConversionTest.parse(text)
      const body: ts.Block = Option.getOrThrow(
        Option.fromUndefinedOr(
          TsConversionTest.nodes(parsed)
            .filter(ts.isPropertyDeclaration)
            .flatMap((node: ts.PropertyDeclaration): readonly ts.Block[] =>
              Option.toArray(TsSyntax.bodyOf(node, parsed)),
            )[0],
        ),
      )
      const insertion: number = Option.getOrThrow(
        Option.fromUndefinedOr(body.statements.at(-1)),
      ).getStart(parsed)
      const edited: string =
        text.slice(0, insertion) + '(标签 as EditorValue<BeUI>).reset();\n' + text.slice(insertion)
      const restored: BescriptDeviceContext = TsConversionTest.fromTs(
        TsConversionTest.parse(edited),
        basis,
        originalContext,
      )
      assert.equal(
        BescriptWriter.serialize(TsConversionTest.script(restored)),
        source + 'varf UI.标签.touch()\ndvf 标签.UI.reset()\nendcode',
      )
      const editor: string =
        text.slice(0, insertion) +
        '(值 as EditorValue<BeFloat>).add(new BeFloat.Const(3));\n' +
        text.slice(insertion)
      assert.equal(
        BescriptWriter.serialize(
          TsConversionTest.script(
            TsConversionTest.fromTs(TsConversionTest.parse(editor), basis, originalContext),
          ),
        ),
        source + 'varf UI.标签.touch()\ndvf 值.Float.add(Float 3)\nendcode',
      )
    })

    test('SDK 的 Async 和 TsAsync 都生成 await，仅 Async 写 BES async', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...base,
        methods: base.methods.map((method: PlatformMethod): PlatformMethod =>
          method.besName === 'create.float' ? { ...method, awaitMode: AwaitMode.TsAsync } : method,
        ),
      }
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nFloat 值=fun create.float(Float 1)\nFloat 值=fun create.float(Float 2)\nfun echo(String 原值)\nasync fun pause()\nendcode\n',
      )
      TsConversionTest.verify(context, basis)
      const file: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(context, basis))
      const text: string = ts.createPrinter().printFile(file)
      const updated: ts.SourceFile = TsConversionTest.parse(text.replace('原值', '新值'))
      assert.equal(
        BescriptWriter.serialize(
          TsConversionTest.script(TsConversionTest.fromTs(updated, basis, context)),
        ),
        BescriptWriter.serialize(TsConversionTest.script(context)).replace('原值', '新值'),
      )
      const edited: ts.SourceFile = TsConversionTest.edit(file, (node: ts.Node): ts.Node =>
        ts.isAwaitExpression(node) &&
        ts.isCallExpression(node.expression) &&
        ts.isPropertyAccessExpression(node.expression.expression) &&
        node.expression.expression.name.text === 'createFloat'
          ? node.expression
          : node,
      )
      expect((): BescriptDeviceContext => TsConversionTest.fromTs(edited, basis, context)).toThrow(
        '必须等待',
      )
      assert.equal(TsConversionTest.nodes(file).filter(ts.isAwaitExpression).length, 3)
    })

    test('当前方法依赖推导、跨零件闭包和机械核心私有调用独立往返', (): void => {
      const base: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nFloat 值=act 54.this.慢速()\nFloat 外部=act 54.1.计算()\nendcode\n',
      )
      const slow: DeviceFunction = {
        binding: {
          origin: ScriptOrigin.Inline,
          name: '慢速',
          guid: Option.none(),
          isPrivate: false,
          sourceRelativePath: 'mech/0/scripts/慢速.code',
        },
        ast: BescriptConverter.parse(
          'begincodeV2\nname:慢速\nprivate:1\nreturn:Float 值\nlines:\nFloat 值=fun create.float(Float 1)\nasync fun pause()\nendcode\n',
        ),
      }
      const context: BescriptDeviceContext = {
        ...base,
        scriptGroups: [
          {
            kind: ScriptGroupKind.Custom,
            eventName: Option.none(),
            entries: [
              ...Option.getOrThrow(Option.fromNullishOr(base.scriptGroups[0])).entries,
              slow,
            ],
          },
        ],
      }
      const input: ConversionBasisData = TsConversionTest.basis()
      const basis: ConversionBasisData = {
        ...input,
        targets: input.targets.map((target: ActTarget): ActTarget => ({
          ...target,
          methods: [
            {
              besName: '计算',
              tsName: 'Calculate',
              parameters: [],
              returnType: Option.some(VarTypeName.Float),
              isPrivate: false,
              asynchronous: false,
            },
          ],
        })),
      }
      TsConversionTest.verify(context, basis)
      const coreBasis: ConversionBasisData = {
        ...basis,
        identity: {
          ...basis.identity,
          baseClassName: 'DeviceType_1110',
          collidable: false,
          internalCore: Option.some({
            scope: 'core',
            id: '5',
            deviceType: '54',
            logicName: Option.none(),
            className: 'InternalCore',
            carrierViewRelativePath: Option.none(),
            baseClassName: 'DeviceType_54',
            collidable: false,
          }),
        },
        targets: basis.targets.map((target: ActTarget): ActTarget => ({
          ...target,
          scope: 'core',
        })),
      }
      TsConversionTest.verify(
        { ...context, metadata: { ...context.metadata, deviceType: 1110 } },
        coreBasis,
      )
    })
  }
}

/**
 * @anchor bescript-ts-device
 * @anchor bescript-ts-source
 * @anchor bescript-ts-statements
 */
export class TsStructureTest {
  private constructor() {}

  static {
    test('来源明确的方法与语句可新增、删除和重排，重复与缺失来源报错', (): void => {
      const base: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nfun echo(String 一)\nfun echo(String 二)\nendcode',
      )
      const second: DeviceFunction = {
        binding: {
          origin: ScriptOrigin.Inline,
          name: '新增',
          guid: Option.none(),
          isPrivate: false,
          sourceRelativePath: 'mech/0/scripts/新增.code',
        },
        ast: BescriptConverter.parse(
          'begincodeV2\nname:新增\nlines:\nfun echo(String 新)\nendcode\n',
        ),
      }
      const basis: ConversionBasisData = TsConversionTest.basis()
      const expanded: BescriptDeviceContext = {
        ...base,
        scriptGroups: [
          {
            kind: ScriptGroupKind.Custom,
            eventName: Option.none(),
            entries: [
              ...Option.getOrThrow(Option.fromNullishOr(base.scriptGroups[0])).entries,
              second,
            ],
          },
        ],
      }
      const candidateNode: ts.Node = Option.getOrThrow(
        Option.fromNullishOr(
          TsConversionTest.nodes(TsSyntax.lower(DeviceTsConverter.toTs(expanded, basis))).find(
            (node: ts.Node): boolean =>
              ts.isPropertyDeclaration(node) &&
              node.initializer !== undefined &&
              ts.isIdentifier(node.name),
          ),
        ),
      )
      if (!ts.isPropertyDeclaration(candidateNode)) throw new Error('缺少候选脚本属性')
      const candidate: ts.PropertyDeclaration = candidateNode
      const all: readonly ts.Node[] = TsConversionTest.nodes(
        TsSyntax.lower(DeviceTsConverter.toTs(expanded, basis)),
      )
      const inserted: ts.Node = Option.getOrThrow(
        Option.fromNullishOr(
          all.find(
            (node: ts.Node): boolean =>
              ts.isPropertyDeclaration(node) &&
              ts.isIdentifier(node.name) &&
              node.name.text === '新增',
          ),
        ),
      )
      if (!ts.isPropertyDeclaration(inserted)) throw new Error('缺少新增脚本属性')
      const initial: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(base, basis))
      const added: ts.SourceFile = TsConversionTest.edit(initial, (node: ts.Node): ts.Node =>
        ts.isClassDeclaration(node)
          ? ts.factory.updateClassDeclaration(
              node,
              node.modifiers,
              node.name,
              node.typeParameters,
              node.heritageClauses,
              [
                Option.getOrThrow(Option.fromUndefinedOr(node.members[0])),
                inserted,
                ...node.members.slice(1),
              ],
            )
          : node,
      )
      const restored: BescriptDeviceContext = TsConversionTest.fromTs(added, basis, expanded)
      assert.deepEqual(
        Option.getOrThrow(Option.fromNullishOr(restored.scriptGroups[0])).entries.map(
          (entry: DeviceFunction): string => entry.binding.name,
        ),
        ['新增', '测试'],
      )
      const removed: ts.SourceFile = TsConversionTest.edit(added, (node: ts.Node): ts.Node =>
        ts.isClassDeclaration(node)
          ? ts.factory.updateClassDeclaration(
              node,
              node.modifiers,
              node.name,
              node.typeParameters,
              node.heritageClauses,
              node.members.filter((member: ts.ClassElement): boolean => member !== inserted),
            )
          : node,
      )
      assert.deepEqual(TsConversionTest.fromTs(removed, basis, expanded), base)
      const duplicate: ts.SourceFile = TsConversionTest.edit(initial, (node: ts.Node): ts.Node =>
        ts.isClassDeclaration(node)
          ? ts.factory.updateClassDeclaration(
              node,
              node.modifiers,
              node.name,
              node.typeParameters,
              node.heritageClauses,
              [...node.members, candidate],
            )
          : node,
      )
      expect((): BescriptDeviceContext => TsConversionTest.fromTs(duplicate, basis, base)).toThrow(
        '来源重复',
      )
      const changed: ts.SourceFile = TsConversionTest.edit(initial, (node: ts.Node): ts.Node =>
        ts.isBlock(node)
          ? ts.factory.updateBlock(node, [
              Option.getOrThrow(Option.fromNullishOr(node.statements[1])),
              ts.factory.createExpressionStatement(
                ts.factory.createCallExpression(
                  ts.factory.createPropertyAccessExpression(
                    ts.factory.createIdentifier('G'),
                    'echo',
                  ),
                  undefined,
                  [
                    ts.factory.createNewExpression(
                      ts.factory.createPropertyAccessExpression(
                        ts.factory.createIdentifier('BeString'),
                        'Const',
                      ),
                      undefined,
                      [TsViewStrings.literal('三')],
                    ),
                  ],
                ),
              ),
              Option.getOrThrow(Option.fromNullishOr(node.statements[2])),
            ])
          : node,
      )
      const changedAst: LocalAst = TsConversionTest.script(
        TsConversionTest.fromTs(changed, basis, base),
      )
      assert.equal(
        BescriptWriter.serialize(changedAst),
        'begincodeV2\nname:测试\nlines:\nfun echo(String 二)\nfun echo(String 三)\nendcode',
      )
      const tree: TsViewAst = DeviceTsConverter.toTs(base, basis)
      const repeated: TsViewAst = {
        ...tree,
        classes: tree.classes.map((declaration: TsViewClass): TsViewClass => ({
          ...declaration,
          members: declaration.members.map((member: TsViewMember): TsViewMember => {
            if (!(member instanceof TsViewMethod)) return member
            const first: TsViewStatement = Option.getOrThrow(
              Option.fromUndefinedOr(member.body.statements[0]),
            )
            return member.withBody({
              ...member.body,
              statements: [first, ...member.body.statements],
            })
          }),
        })),
      }
      expect((): BescriptDeviceContext => DeviceTsConverter.fromTs(repeated, basis, base)).toThrow(
        '语句来源不能重复',
      )
      const missing: ts.MethodDeclaration = ts.factory.createMethodDeclaration(
        [ts.factory.createModifier(ts.SyntaxKind.PublicKeyword)],
        undefined,
        'Unknown',
        undefined,
        undefined,
        [],
        ts.factory.createKeywordTypeNode(ts.SyntaxKind.VoidKeyword),
        ts.factory.createBlock([]),
      )
      const unknown: ts.SourceFile = TsConversionTest.edit(initial, (node: ts.Node): ts.Node =>
        ts.isClassDeclaration(node)
          ? ts.factory.updateClassDeclaration(
              node,
              node.modifiers,
              node.name,
              node.typeParameters,
              node.heritageClauses,
              [...node.members, missing],
            )
          : node,
      )
      assert.throws((): BescriptDeviceContext => TsConversionTest.fromTs(unknown, basis, base))
    })

    test('调用参数删除不能恢复旧命令，当前 AST 语义与正文一致', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const method: PlatformMethod = TsConversionTest.method(
        'echo',
        'echo',
        [VarTypeName.String, VarTypeName.String],
        Option.none(),
      )
      const originalBasis: ConversionBasisData = {
        ...base,
        methods: base.methods.map((item: PlatformMethod): PlatformMethod =>
          item.besName === 'echo' ? method : item,
        ),
      }
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nfun echo(String 一:String 二)\nendcode',
      )
      const file: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(context, originalBasis))
      const edited: ts.SourceFile = TsConversionTest.edit(file, (node: ts.Node): ts.Node =>
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'echo'
          ? ts.factory.updateCallExpression(node, node.expression, node.typeArguments, [
              Option.getOrThrow(Option.fromNullishOr(node.arguments[0])),
            ])
          : node,
      )
      const ast: LocalAst = TsConversionTest.script(
        TsConversionTest.fromTs(edited, base, context, originalBasis),
      )
      assert.equal(
        Option.getOrThrow(Option.getOrThrow(Option.fromNullishOr(ast.nodes[0])).call).arguments
          .length,
        1,
      )
      assert.equal(
        BescriptWriter.serialize(ast),
        'begincodeV2\nname:测试\nlines:\nfun echo(String 一)\nendcode',
      )
    })

    test('禁用父壳不提供循环控制但不禁用子节点，skip 与注释空白独立保留', (): void => {
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\n/*while{fun predicate()\n  fun echo(String 启用)\n  while{fun predicate()\n    fun continue()\n    fun break()\n  }\n  fun break()\n/*}\nendcode\n',
      )
      const ast: LocalAst = TsConversionTest.script(context)
      const skip: LocalAstNode = {
        sourceRef: Option.none(),
        line: 1,
        depth: 0,
        disabled: false,
        kind: StatementKind.Skip,
        text: ' 保留  ',
        children: [],
        call: Option.none(),
      }
      const amended: BescriptDeviceContext = {
        ...context,
        scriptGroups: [
          {
            kind: ScriptGroupKind.Custom,
            eventName: Option.none(),
            entries: [
              {
                binding: Option.getOrThrow(
                  Option.fromNullishOr(
                    Option.getOrThrow(Option.fromNullishOr(context.scriptGroups[0])).entries[0],
                  ),
                ).binding,
                ast: { ...ast, nodes: [...ast.nodes, skip, { ...skip, disabled: true }] },
              },
            ],
          },
        ],
      }
      const basis: ConversionBasisData = TsConversionTest.basis()
      assert.deepEqual(
        DeviceTsConverter.fromTs(DeviceTsConverter.toTs(amended, basis), basis, amended),
        amended,
      )
      TsConversionTest.verify(context, basis)
      const forbidden: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\n/*while{fun predicate()\n  fun continue()\n/*}\nendcode',
      )
      expect((): ts.SourceFile =>
        TsSyntax.lower(DeviceTsConverter.toTs(forbidden, TsConversionTest.basis())),
      ).toThrow('启用的循环')
      const enabledContext: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nwhile{fun predicate()\n  fun break()\n}\nendcode',
      )
      const enabled: ts.SourceFile = TsSyntax.lower(
        DeviceTsConverter.toTs(enabledContext, TsConversionTest.basis()),
      )
      const badReturn: ts.SourceFile = TsConversionTest.edit(enabled, (node: ts.Node): ts.Node =>
        ts.isBreakStatement(node) ? ts.factory.createReturnStatement() : node,
      )
      expect((): BescriptDeviceContext =>
        TsConversionTest.fromTs(badReturn, TsConversionTest.basis(), enabledContext),
      ).toThrow('循环内 return')
    })
  }
}

/** @anchor bescript-ts-methods */
export class TsVisibilityTest {
  private constructor() {}

  static {
    test('内联可见性只改源码，仓库多引用只改引用，不绕过 private 源码', (): void => {
      const initial: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nfun echo(String 原文)\nendcode\n',
      )
      const basis: ConversionBasisData = TsConversionTest.basis()
      const syntax: string = ts
        .createPrinter()
        .printFile(TsSyntax.lower(DeviceTsConverter.toTs(initial, basis)))
      const hidden: BescriptDeviceContext = TsConversionTest.fromTs(
        TsConversionTest.parse(syntax.replace('public 测试', 'protected 测试')),
        basis,
        initial,
      )
      assert.equal(TsConversionTest.script(hidden).header.isPrivate, true)
      assert.equal(
        Option.getOrThrow(
          Option.fromNullishOr(
            Option.getOrThrow(Option.fromNullishOr(hidden.scriptGroups[0])).entries[0],
          ),
        ).binding.isPrivate,
        false,
      )
      const shown: BescriptDeviceContext = TsConversionTest.fromTs(
        TsConversionTest.parse(
          ts
            .createPrinter()
            .printFile(TsSyntax.lower(DeviceTsConverter.toTs(hidden, basis)))
            .replace('protected 测试', 'public 测试'),
        ),
        basis,
        hidden,
      )
      assert.equal(TsConversionTest.script(shown).header.isPrivate, false)
      const shared: LocalAst = TsConversionTest.script(initial)
      const guid: string = 'a'.repeat(32)
      const entries: readonly DeviceFunction[] = ['引用一', '引用二'].map(
        (name: string): DeviceFunction => ({
          binding: {
            origin: ScriptOrigin.Repository,
            name,
            guid: Option.some(guid),
            isPrivate: false,
            sourceRelativePath: 'repo/shared.code',
          },
          ast: shared,
        }),
      )
      const context: BescriptDeviceContext = {
        ...initial,
        scriptGroups: [{ kind: ScriptGroupKind.Custom, eventName: Option.none(), entries }],
      }
      TsConversionTest.verify(context, basis)
      const changed: BescriptDeviceContext = TsConversionTest.fromTs(
        TsConversionTest.parse(
          ts
            .createPrinter()
            .printFile(TsSyntax.lower(DeviceTsConverter.toTs(context, basis)))
            .replace('public 引用一', 'protected 引用一'),
        ),
        basis,
        context,
      )
      const modified: readonly DeviceFunction[] = Option.getOrThrow(
        Option.fromNullishOr(changed.scriptGroups[0]),
      ).entries
      assert.equal(Option.getOrThrow(Option.fromNullishOr(modified[0])).binding.isPrivate, true)
      assert.equal(Option.getOrThrow(Option.fromNullishOr(modified[1])).binding.isPrivate, false)
      assert.equal(shared.header.isPrivate, false)
      assert.deepEqual(
        modified.map((entry: DeviceFunction): LocalAst => entry.ast),
        [shared, shared],
      )
      const sourcePrivate: BescriptDeviceContext = {
        ...context,
        scriptGroups: [
          {
            kind: ScriptGroupKind.Custom,
            eventName: Option.none(),
            entries: entries.map((entry: DeviceFunction): DeviceFunction => ({
              ...entry,
              ast: { ...shared, header: { ...shared.header, isPrivate: true } },
            })),
          },
        ],
      }
      expect((): BescriptDeviceContext =>
        TsConversionTest.fromTs(
          TsConversionTest.parse(
            ts
              .createPrinter()
              .printFile(TsSyntax.lower(DeviceTsConverter.toTs(sourcePrivate, basis)))
              .replace('protected 引用一', 'public 引用一'),
          ),
          basis,
          sourcePrivate,
        ),
      ).toThrow('源码 private')
    })

    test('结构化来源非法与重复注释直接失败，后续转换不被污染', (): void => {
      const basis: ConversionBasisData = TsConversionTest.basis()
      const context: BescriptDeviceContext = TsConversionTest.context(
        'begincodeV2\nname:测试\nlines:\nfun echo(String 正常)\nendcode\n',
      )
      const file: ts.SourceFile = TsSyntax.lower(DeviceTsConverter.toTs(context, basis))
      const printed: string = ts.createPrinter().printFile(file)
      const parsed: ts.SourceFile = TsConversionTest.parse(printed)
      const statement: ts.ExpressionStatement = Option.getOrThrow(
        Option.fromUndefinedOr(TsConversionTest.nodes(parsed).find(ts.isExpressionStatement)),
      )
      const malformed: string = '/*@bescript:eyJraW5kIjoic3RhdGVtZW50IiwiZGF0YSI6e319*/'
      for (const offset of [statement.getFullStart(), statement.getStart(parsed)]) {
        const bad: ts.SourceFile = TsConversionTest.parse(
          printed.slice(0, offset) + '\n' + malformed + '\n' + printed.slice(offset),
        )
        expect((): TsViewAst => TsViewText.parse(bad.text)).toThrow('不接受额外的来源数据')
      }
      TsConversionTest.verify(context, basis)
    })
  }
}

/** @anchor bescript-ts-device */
export class TsCorpusTest {
  private constructor() {}

  static {
    test('真实脚本只读双链往返，平台签名依据已登记定义而非输入猜测', (): void => {
      const base: ConversionBasisData = TsConversionTest.basis()
      const fileRelativePath: string = 'test/data/projects/颜色对对碰/MechEditorCode/方法1.code'
      const original: Buffer = readFileSync(fileRelativePath)
      const context: BescriptDeviceContext = TsConversionTest.context(original.toString('utf8'))
      const basis: ConversionBasisData = {
        ...base,
        methods: [
          TsConversionTest.method('light', 'light', [VarTypeName.Float], Option.none()),
          TsConversionTest.method(
            'HDRBloom',
            'HDRBloom',
            [VarTypeName.Bool, VarTypeName.Float, VarTypeName.Float],
            Option.none(),
          ),
        ],
      }
      TsConversionTest.verify(context, basis)
      assert.deepEqual(
        Buffer.from(
          BescriptWriter.serialize(
            TsConversionTest.script(
              DeviceTsConverter.fromTs(DeviceTsConverter.toTs(context, basis), basis, context),
            ),
          ),
          'utf8',
        ),
        original,
      )
      assert.deepEqual(readFileSync(fileRelativePath), original)
    })
  }
}
