import { TypeStorage } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { ScriptGroupKind } from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import {
  AwaitMode,
  ConstantKind,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { expect, test, vi, type MockInstance } from 'vitest'
import { Option } from 'effect'
import ts from 'typescript'
import {
  TsViewPrinter,
  TsViewText,
} from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import { TsViewDiff } from '../../../src/toolkit/script/language/format/ts_text/TsViewDiff.ts'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import type { TsViewOutput } from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import { DeviceTsConverter } from '../../../src/toolkit/script/language/format/ts_conversion/DeviceTsConverter.ts'
import type { ConversionBasisData } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import {
  BescriptConverter,
  BescriptWriter,
} from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../src/toolkit/script/language/format/device_context/DeviceContext.ts'
import { TsViewBasisFixture, TsViewFixture } from '../toolkit-script-fixtures/TsViewFixture.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import type {
  TsViewAst,
  TsViewMethod,
} from '../../../src/toolkit/script/language/format/ts_conversion/TsViewAst.ts'
import type { LocalAst } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { BescriptVocabulary } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import {
  MethodOrigins,
  type NodePositions,
} from '../../../src/toolkit/script/language/format/ts_conversion/MethodOrigins.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'

/** @anchor bescript-ts-text */
export class TsSourceTest {
  private constructor() {}

  static {
    test('同块语句共用一个扫描器且每次解析独立保留注释', (): void => {
      const trivia: MockInstance<typeof TsSyntax.trivia> = vi.spyOn(TsSyntax, 'trivia')
      try {
        const inputs: readonly string[] = ['甲', '乙']
        const scanners: Set<ts.Scanner> = new Set()
        for (const [index, value] of inputs.entries()) {
          trivia.mockClear()
          const file: ts.SourceFile = TsSyntax.parse(
            'class Device { public first = BeScript({})(() => { G.echo("a"); // ' +
              value +
              '\n G.echo("b"); }); }',
          )
          const owner: ts.Statement = Option.getOrThrow(Option.fromUndefinedOr(file.statements[0]))
          assert.ok(ts.isClassDeclaration(owner))
          const method: ReturnType<typeof TsSyntax.scriptDeclarations> =
            TsSyntax.scriptDeclarations(owner, file)
          const body: TsViewMethod['body'] = Option.getOrThrow(
            Option.fromUndefinedOr(method.get('first')),
          ).signature.body
          assert.equal(body.statements.length, 3)
          expect(body.statements[1]).toMatchObject({ text: ' ' + value })
          assert.equal(trivia.mock.calls.length, 3)
          for (const call of trivia.mock.calls)
            scanners.add(Option.getOrThrow(Option.fromUndefinedOr(call[3])))
          assert.equal(scanners.size, index + 1)
        }
      } finally {
        trivia.mockRestore()
      }
    })

    test('脚本区间读取保留箭头函数和异步函数体', (): void => {
      const file: ts.SourceFile = TsSyntax.parse(`
        class Device {
          first = BeScript({})(() => { G.echo("a") })
          second = BeScriptAsync({})(async function () { await G.echo("b") })
        }
      `)
      const view: ts.ClassDeclaration = Option.getOrThrow(
        Option.fromUndefinedOr(file.statements.find(ts.isClassDeclaration)),
      )
      const bodies: readonly string[] = view.members.map((member: ts.ClassElement): string =>
        Option.getOrThrow(TsSyntax.bodyOf(member, file)).getText(file),
      )
      assert.deepEqual(bodies, ['{ G.echo("a") }', '{ await G.echo("b") }'])
    })

    test('重新打印脚本文档时保留说明正文与脚本函数', (): void => {
      const tree: TsViewAst = DeviceTsConverter.toTs(
        TsViewFixture.context('文档验证'),
        TsViewBasisFixture.basis(),
      )
      const text: string = TsViewPrinter.print(tree)
      const sourceLine: string = '     * sourcePath: 机械/测试.mech_/0/scripts/first.code'
      const documented: string = text.replace(
        sourceLine,
        sourceLine + '\n     * @remarks 不进入脚本文档正文',
      )
      assert.notEqual(documented, text)
      const printed: string = TsViewPrinter.print(TsViewText.parse(documented))
      assert.equal(printed, text)
    })

    test('方法来源保留控制块两端和普通语句的实际位置', (): void => {
      const source: string =
        'begincodeV2\nname:定位\nlines:\nif{fun predicate()\n  fun echo(String 行😀)\n}\nendcode\n'
      const scriptRelativePath: string = 'scripts/定位.code'
      const layout: Option.Option.Value<LocalAst['source']> = Option.getOrThrow(
        BescriptConverter.parse(source).source,
      )
      const positions: ReadonlyMap<number, NodePositions> = MethodOrigins.positions(
        layout.nodes,
        scriptRelativePath,
      )
      const control: NodePositions = Option.getOrThrow(Option.fromUndefinedOr(positions.get(0)))
      const statement: NodePositions = Option.getOrThrow(Option.fromUndefinedOr(positions.get(1)))
      assert.equal(positions.size, 2)
      assert.deepEqual(Option.getOrThrow(control.opening), {
        start: 27,
        end: 45,
        startLine: 4,
        endLine: 4,
        scriptRelativePath,
      })
      assert.deepEqual(Option.getOrThrow(control.closing), {
        start: 69,
        end: 70,
        startLine: 6,
        endLine: 6,
        scriptRelativePath,
      })
      assert.deepEqual(Option.getOrThrow(statement.opening), {
        start: 46,
        end: 68,
        startLine: 5,
        endLine: 5,
        scriptRelativePath,
      })
      assert.ok(Option.isNone(statement.closing))
    })

    test('编辑区间保留 UTF-16 坐标、换行和重复片段的定位', (): void => {
      assert.deepEqual(TsViewDiff.replace('旧😀\r\n末\r\n', '新😃\r\n末\n'), [
        { start: 0, end: 3, text: '新😃' },
        { start: 6, end: 8, text: '\n' },
      ])
      assert.deepEqual(TsViewDiff.replace('ababa', 'babab'), [
        { start: 0, end: 1, text: '' },
        { start: 4, end: 4, text: 'b' },
      ])
      const from: string = Buffer.from([0x00, 0xd8]).toString('utf16le')
      const to: string = Buffer.from([0x01, 0xd8]).toString('utf16le')
      assert.notEqual(from, to)
      assert.deepEqual(TsViewDiff.replace('a' + from + 'b', 'a' + to + 'b'), [
        { start: 1, end: 2, text: to },
      ])
    })

    test('共享仓库脚本以实际文本定位，重排并在 CRLF 视图中编辑后重算坐标', (): void => {
      const source: string =
        '\nbegincodeV2\nname:共享\nlines:\n12:fun echo(String 原值😀)\n/*if{fun predicate()\n  fun echo(String 启用)\n/*}\nif{fun predicate()\n  // 块内注释\n  fun echo(String 活动)\n}\n// 注释  \nendcode\n\n'
      const ast: LocalAst = BescriptConverter.parse(source)
      const guid: Option.Option<string> = Option.some('0123456789abcdef0123456789abcdef')
      const context: BescriptDeviceContext = {
        ...TsViewFixture.context('原值'),
        scriptGroups: [
          {
            kind: ScriptGroupKind.Custom,
            eventName: Option.none(),
            entries: ['first', 'second'].map((name: string): DeviceFunction => ({
              binding: {
                origin: ScriptOrigin.Repository,
                name,
                guid,
                isPrivate: false,
                sourceRelativePath: 'codes/共享.code',
              },
              ast,
            })),
          },
        ],
      }
      const basis: ConversionBasisData = TsViewBasisFixture.basis()
      const tree: ReturnType<typeof DeviceTsConverter.toTs> = DeviceTsConverter.toTs(context, basis)
      const initial: TsViewOutput = TsViewPrinter.locate(tree, TsViewPrinter.print(tree), [
        'first',
        'second',
      ])
      assert.ok(initial.text.endsWith('}'))
      const echo: (value: string) => string = (value: string): string =>
        'new BeString.Const("' + value + '"));'
      const expected: readonly (readonly [number, string, string])[] = [
        [5, '12:fun echo(String 原值😀)', echo('原值😀')],
        [6, '/*if{fun predicate()', '/* if (G.predicate()) {'],
        [7, '  fun echo(String 启用)', echo('启用')],
        [8, '/*}', '/* } */'],
        [9, 'if{fun predicate()', 'if (G.predicate()) {'],
        [10, '  // 块内注释', '// 块内注释'],
        [11, '  fun echo(String 活动)', echo('活动')],
        [12, '}', '}'],
        [13, '// 注释  ', '// 注释  '],
      ]
      const reversed: BescriptDeviceContext = {
        ...context,
        scriptGroups: context.scriptGroups.map(
          (
            group: BescriptDeviceContext['scriptGroups'][number],
          ): BescriptDeviceContext['scriptGroups'][number] => ({
            ...group,
            entries: group.entries.toReversed(),
          }),
        ),
      }
      const reordered: TsViewAst = DeviceTsConverter.toTs(reversed, basis)
      const reorderedText: string = TsViewPrinter.print(reordered).replaceAll('\n', '\r\n')
      const reorderedView: TsViewOutput = TsViewPrinter.locate(reordered, reorderedText, [
        'second',
        'first',
      ])
      const revised: string = reorderedText.replace('原值😀', '改值😀')
      const firstCall: string = 'G.echo(' + echo('改值😀')
      const inserted: string = firstCall + '\r\n            G.echo(' + echo('新增')
      const edited: string = revised.replace(firstCall, inserted)
      expect((): TsViewAst => TsViewText.revise(reorderedView, edited, [])).toThrow(
        '补丁区间重放后的文本与本次编辑不一致',
      )
      const changedTree: TsViewAst = TsViewText.revise(reorderedView, edited, [
        ...TsViewDiff.replace(reorderedText, revised),
        ...TsViewDiff.replace(revised, edited),
      ])
      const changed: TsViewOutput = TsViewPrinter.locate(
        changedTree,
        TsViewPrinter.print(changedTree),
        ['second', 'first'],
      )
      const variations: readonly (readonly [TsViewOutput, readonly string[], boolean])[] = [
        [initial, ['first', 'second'], false],
        [changed, ['second', 'first'], true],
      ]
      for (const [view, names, isEdited] of variations) {
        const sourced: typeof view.lineMap = view.lineMap.filter(
          (entry: TsViewOutput['lineMap'][number]): boolean => Option.isSome(entry.source),
        )
        assert.equal(sourced.length, expected.length * names.length)
        for (const [index, entry] of sourced.entries()) {
          const origin: Option.Option.Value<typeof entry.source> = Option.getOrThrow(entry.source)
          const [line, scriptLine, viewLine]: (typeof expected)[number] = Option.getOrThrow(
            Option.fromNullishOr(expected[index % expected.length]),
          )
          const name: string = Option.getOrThrow(
            Option.fromNullishOr(names[Math.floor(index / expected.length)]),
          )
          const projected: string = view.text
            .slice(entry.view.start, entry.view.end)
            .replaceAll('\r\n', '\n')
          assert.equal(origin.scriptRelativePath, 'codes/共享.code')
          assert.equal(origin.startLine, line)
          assert.equal(origin.endLine, line)
          assert.equal(
            origin.start,
            source
              .split('\n')
              .slice(0, line - 1)
              .join('\n').length + 1,
          )
          assert.equal(source.slice(origin.start, origin.end), scriptLine)
          assert.equal(Option.getOrThrow(entry.bindingId), name)
          if (line === 6) {
            assert.ok(projected.startsWith(viewLine))
            assert.ok(projected.endsWith('*/'))
          } else if (line === 5 || line === 7 || line === 11) {
            assert.ok(projected.startsWith('G.echo('))
            assert.ok(projected.endsWith(isEdited && index === 0 ? echo('改值😀') : viewLine))
          } else assert.equal(projected, isEdited && index === 0 ? echo('改值😀') : viewLine)
          assert.equal(
            entry.view.startLine,
            view.text.slice(0, entry.view.start).split('\n').length,
          )
          assert.equal(
            entry.view.endLine,
            view.text.slice(0, entry.view.end - 1).split('\n').length,
          )
        }
        if (isEdited)
          assert.ok(
            view.lineMap.some(
              (entry: TsViewOutput['lineMap'][number]): boolean =>
                Option.isNone(entry.source) &&
                view.text.slice(entry.view.start, entry.view.end) === 'G.echo(' + echo('新增'),
            ),
          )
      }
      const firstRenamed: string = initial.text.replace('public first =', 'public swapped =')
      const secondRenamed: string = firstRenamed.replace('public second =', 'public first =')
      const swapped: string = secondRenamed.replace('public swapped =', 'public second =')
      const swappedTree: TsViewAst = TsViewText.revise(initial, swapped, [
        ...TsViewDiff.replace(initial.text, firstRenamed),
        ...TsViewDiff.replace(firstRenamed, secondRenamed),
        ...TsViewDiff.replace(secondRenamed, swapped),
      ])
      const swappedView: TsViewOutput = TsViewPrinter.locate(
        swappedTree,
        TsViewPrinter.print(swappedTree),
        ['second', 'first'],
      )
      assert.deepEqual(
        swappedView.lineMap.filter((entry: TsViewOutput['lineMap'][number]): boolean =>
          Option.isSome(entry.source),
        ),
        [],
      )
    })
    test('语法错误和非法视图直接失败', (): void => {
      expect((): TsViewAst => TsViewText.parse('namespace N { class C { m( { }')).toThrow('TS')
      assert.throws((): TsViewAst => TsViewText.parse('const x = 1;'))
    })
  }
}

/** @anchor bescript-ts-text */
export class TsCanvasTextTest {
  private constructor() {}

  static {
    test('事件、空组、机械核心与两种内联 Canvas 经第三层双向保真', (): void => {
      const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(
        `<Canvas name={"UI"}>
<UILabel name={"label"} text={"中文 \` \${value} \\\\ end"} />
</Canvas>`,
      )
      const initial: BescriptDeviceContext = TsViewFixture.context('原值')
      const base: ConversionBasisData = TsViewBasisFixture.basis()
      for (const value of [
        CanvasConverter.toInlineBase64(document),
        CanvasConverter.toInlineHjson(document),
      ]) {
        const encoded: string = value.startsWith('==')
          ? '==' +
            value
              .slice(2, -2)
              .split('\n')
              .map((line: string): string => BescriptVocabulary.encode(line))
              .join('\n') +
            '=='
          : BescriptVocabulary.encode(value)
        const command: string = 'fun canvas(Canvas ' + encoded + ')'
        const script: string = 'begincodeV2\nname:first\nlines:\n' + command + '\nendcode\n'
        const ast: LocalAst = BescriptConverter.parse(script)
        const canvas: DeviceFunction = {
          binding: {
            origin: ScriptOrigin.Inline,
            name: 'first',
            guid: Option.none(),
            isPrivate: false,
            sourceRelativePath: '机械/测试.mech_/0/scripts/first.code',
          },
          ast,
        }
        const second: DeviceFunction = Option.getOrThrow(
          Option.fromNullishOr(
            Option.getOrThrow(Option.fromNullishOr(initial.scriptGroups[0])).entries[1],
          ),
        )
        const context: BescriptDeviceContext = {
          ...initial,
          scriptGroups: [
            { kind: ScriptGroupKind.Custom, eventName: Option.none(), entries: [canvas] },
            { kind: ScriptGroupKind.Event, eventName: Option.some('Tick'), entries: [second] },
            { kind: ScriptGroupKind.Event, eventName: Option.some('Empty'), entries: [] },
          ],
        }
        const basis: ConversionBasisData = {
          ...base,
          identity: {
            ...base.identity,
            internalCore: Option.some({
              scope: 'core',
              id: '0',
              deviceType: '54',
              logicName: Option.none(),
              className: 'MechCore',
              carrierViewRelativePath: Option.none(),
              baseClassName: 'DeviceType_54',
              collidable: false,
            }),
          },
          events: [
            { name: 'Tick', registrationName: 'Tick', summary: Option.none(), parameters: [] },
            { name: 'Empty', registrationName: 'Empty', summary: Option.none(), parameters: [] },
          ],
          types: [
            ...base.types,
            {
              name: VarTypeName.Canvas,
              tsName: 'BeCanvas',
              bases: [],
              storage: TypeStorage.Reference,
            },
          ],
          methods: [
            ...base.methods,
            {
              kind: CallKind.Function,
              ownerType: Option.none(),
              besName: 'canvas',
              tsName: 'canvas',
              receiver: 'G',
              typeArguments: [],
              parameters: [
                {
                  typeName: 'Canvas',
                  valueType: VarTypeName.Canvas,
                  implicitString: false,
                  constant: ConstantKind.Canvas,
                  enumName: Option.none(),
                },
              ],
              argumentOrder: [0],
              returnType: Option.none(),
              awaitMode: AwaitMode.Sync,
              advisory: Option.none(),
              requiresCollision: false,
            },
          ],
        }
        const tree: TsViewAst = DeviceTsConverter.toTs(context, basis)
        const state: TsViewOutput = TsViewPrinter.locate(tree, TsViewPrinter.print(tree), [
          'first',
          'second',
        ])
        const mapping: TsViewOutput['lineMap'][number] = Option.getOrThrow(
          Option.fromNullishOr(
            state.lineMap.find((entry: TsViewOutput['lineMap'][number]): boolean =>
              state.text.slice(entry.view.start, entry.view.end).startsWith('G.canvas('),
            ),
          ),
        )
        const original: Option.Option.Value<TsViewOutput['lineMap'][number]['source']> =
          Option.getOrThrow(mapping.source)
        assert.equal(original.startLine, 4)
        assert.equal(original.endLine, script.split('\n').length - 2)
        assert.equal(script.slice(original.start, original.end), command)
        assert.ok(mapping.view.endLine > mapping.view.startLine)
        assert.ok(state.text.slice(mapping.view.start, mapping.view.end).endsWith(');'))
        const restored: BescriptDeviceContext = DeviceTsConverter.fromTs(
          TsViewText.parse(state.text),
          basis,
          context,
        )
        assert.equal(restored.scriptGroups.length, 3)
        assert.deepEqual(restored.scriptGroups[2], context.scriptGroups[2])
        const result: DeviceFunction = Option.getOrThrow(
          Option.fromNullishOr(
            Option.getOrThrow(Option.fromNullishOr(restored.scriptGroups[0])).entries[0],
          ),
        )
        assert.equal(BescriptWriter.serialize(result.ast), BescriptWriter.serialize(canvas.ast))
      }
    })
  }
}
