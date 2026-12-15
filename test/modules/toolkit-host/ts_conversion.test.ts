import { CanvasEntityFixture } from '../toolkit-file-support/CanvasTestWorkspace.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import {
  AwaitMode,
  ConstantKind,
  ConversionBasis,
  TypeStorage,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import type { EntityReadBaseline } from '../../../src/toolkit/project/LogicalEntities.ts'

import assert from 'node:assert/strict'
import { expect, test } from 'vitest'
import { Option, Result } from 'effect'
import ts from 'typescript'
import { TsViewStrings } from '../../../src/toolkit/script/language/format/ts_conversion/TsViewStrings.ts'
import { LogicalDevice } from '../../../src/toolkit/project/LogicalEntities.ts'
import { DeviceEntity } from '../../../src/toolkit/workspace/state/entities/formats/DeviceEntity.ts'
import type {
  EncodedEntityFile,
  FormatEntity,
} from '../../../src/toolkit/workspace/state/entities/formats/FormatEntity.ts'
import { TsViewEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import { type TsViewConversionPort } from '../../../src/toolkit/workspace/delivery/presentation/conversion/ts/TsViewConversion.ts'
import type {
  ConversionBasisData,
  PlatformMethod,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import {
  BescriptConverter,
  BescriptWriter,
} from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../src/toolkit/script/language/format/device_context/DeviceContext.ts'
import type { ScriptGroup } from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import type {
  LocalAst,
  LocalAstNode,
  CallArgument,
  CallSignature,
} from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { TsViewBasisFixture, TsViewFixture } from '../toolkit-script-fixtures/TsViewFixture.ts'
import type { TsViewOutput } from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import { DevicePrintInput } from '../../../src/toolkit/script/language/format/ts_conversion/DeviceTsConverter.ts'
import { CanvasTestWorkspace } from '../toolkit-file-support/CanvasTestWorkspace.ts'
import {
  ComputePayload,
  type TsPrintResult,
} from '../../../src/toolkit/workspace/compute/ComputeContracts.ts'

/**
 * @anchor ts-service-contract
 * @anchor ts-view-module-style-convergence
 */
export class TsConversionServiceTest {
  private constructor() {}

  /** @anchor ts-service-contract */
  private static device(context: BescriptDeviceContext, basis: ConversionBasisData): DeviceEntity {
    const originals: DeviceEntity['originals'] = context.scriptGroups.flatMap(
      (group: ScriptGroup<DeviceFunction>): DeviceEntity['originals'] =>
        group.entries.map((item: DeviceFunction): DeviceEntity['originals'][number] =>
          CanvasEntityFixture.reference(
            item.binding.sourceRelativePath,
            new TextEncoder().encode(BescriptWriter.serialize(item.ast)),
          ),
        ),
    )
    const files: EntityReadBaseline['files'] = originals.map(
      (file: DeviceEntity['originals'][number]): EntityReadBaseline['files'][number] => ({
        relativePath: file.fileRelativePath,
        revision: 'baseline',
      }),
    )
    const declaration: LogicalDevice = new LogicalDevice({
      primaryRelativePath: basis.identity.deviceRelativePath,
      parentId: 'mech:机械/测试.mech',
      files,
      directories: [{ relativePath: basis.identity.deviceRelativePath, entries: ['scripts'] }],
      deviceId: 0,
      deviceType: context.metadata.deviceType,
      fields: context.metadata,
      variables: Option.none(),
    })
    return new DeviceEntity(declaration, context, originals, basis, {
      files: [...files, { relativePath: '公共.code', revision: 'repository' }],
      directories: declaration.directories,
      fixedInputs: [{ name: 'platform', revision: 'platform-v1' }],
    })
  }

  static {
    test('多个绑定在真实 Worker 打印时只传输一份脚本 AST', async (): Promise<void> => {
      const source: BescriptDeviceContext = TsViewFixture.context('共享内容'.repeat(8_192))
      const group: ScriptGroup<DeviceFunction> = Option.getOrThrow(
        Option.fromUndefinedOr(source.scriptGroups[0]),
      )
      const script: DeviceFunction = Option.getOrThrow(Option.fromUndefinedOr(group.entries[0]))
      const entries: readonly DeviceFunction[] = Array.from(
        { length: 8 },
        (_entry: unknown, index: number): DeviceFunction => ({
          binding: { ...script.binding, name: 'shared' + String(index) },
          ast: script.ast,
        }),
      )
      const shared: BescriptDeviceContext = { ...source, scriptGroups: [{ ...group, entries }] }
      const distinct: BescriptDeviceContext = {
        ...source,
        scriptGroups: [
          {
            ...group,
            entries: entries.map((entry: DeviceFunction): DeviceFunction => ({
              ...entry,
              ast: BescriptConverter.parse(BescriptWriter.serialize(entry.ast)),
            })),
          },
        ],
      }
      const basis: ConversionBasisData = TsViewBasisFixture.basis()
      const encoder: TextEncoder = new TextEncoder()
      const sharedBytes: number = encoder.encode(
        JSON.stringify(DevicePrintInput.prepare(shared, basis)),
      ).byteLength
      const distinctBytes: number = encoder.encode(
        JSON.stringify(DevicePrintInput.prepare(distinct, basis)),
      ).byteLength
      assert.ok(
        sharedBytes * 4 < distinctBytes,
        `打印输入字节数 ${String(sharedBytes)} / ${String(distinctBytes)}`,
      )

      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()

        const service: TsViewConversionPort = fixture.ts
        const expected: TsViewOutput = await service.print(distinct, basis, [])
        const actual: TsViewOutput = await service.print(shared, basis, [])
        assert.deepEqual(actual, expected)
        assert.equal(actual.positions.length, entries.length)
        const wire: TsPrintResult = await fixture.compute.run(ComputePayload.tsPrint, (): string =>
          JSON.stringify({
            ...DevicePrintInput.prepare(shared, basis),
            references: [],
            executionTarget: Option.none(),
          }),
        )
        assert.equal(wire.text, actual.text)
        assert.equal(
          wire.mappings,
          JSON.stringify({
            positions: actual.positions,
            lineMap: actual.lineMap,
            language: actual.language,
          }),
        )
      })()
    })

    test('真实 TS 打印只序列化已引用方法一次并复用同一方法表索引', async (): Promise<void> => {
      const base: ConversionBasisData = TsViewBasisFixture.basis()
      const serialized: string[] = []
      let parameterReads: number = 0
      const methods: readonly PlatformMethod[] = [
        ...base.methods,
        {
          ...Option.getOrThrow(Option.fromUndefinedOr(base.methods[0])),
          besName: 'unused',
          tsName: 'unused',
        },
      ].map((method: PlatformMethod): PlatformMethod & { toJSON(): PlatformMethod } => ({
        ...method,
        get argumentOrder(): PlatformMethod['argumentOrder'] {
          parameterReads += 1
          return method.argumentOrder
        },
        toJSON(): PlatformMethod {
          serialized.push(method.besName)
          return method
        },
      }))
      const basis: ConversionBasisData = { ...base, methods }
      const table: ReturnType<typeof ConversionBasis.validatePlatform> =
        ConversionBasis.validatePlatform(basis)
      const initialReads: number = parameterReads
      assert.equal(ConversionBasis.validatePlatform(basis), table)
      assert.equal(parameterReads, initialReads)
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: TsViewConversionPort = fixture.ts
        const context: BescriptDeviceContext = TsViewFixture.context('测试')
        const expected: TsViewOutput = await service.print(context, base, [])
        for (let attempt: number = 0; attempt < 2; attempt += 1) {
          const actual: TsViewOutput = await service.print(context, basis, [])
          assert.deepEqual(actual, expected)
        }
        assert.deepEqual(serialized, ['echo', 'predicate', 'echo', 'predicate'])
        assert.equal(parameterReads, initialReads)
      })()
    })
    test('回写复用同表映射，替换方法表后按当前签名输出 BeScript', async (): Promise<void> => {
      await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
      const basis: ConversionBasisData = TsViewBasisFixture.basis()
      const context: BescriptDeviceContext = TsViewFixture.context('原值')
      const original: DeviceEntity = TsConversionServiceTest.device(context, basis)
      const view: TsViewEntity = await fixture.ts.toTs(original, 'views/零件.ts', [], Option.none())
      const changed: DeviceEntity = TsConversionServiceTest.device(context, {
        ...basis,
        methods: basis.methods.map((method: PlatformMethod): PlatformMethod =>
          method.besName === 'echo' ? { ...method, besName: 'notify' } : method,
        ),
      })
      const cases: readonly (readonly [DeviceEntity, string])[] = [
        [original, 'echo'],
        [original, 'echo'],
        [changed, 'notify'],
        [original, 'echo'],
      ]
      for (const [device, expected] of cases) {
        const result: DeviceEntity = await fixture.ts.fromTs(
          view,
          view.text.replace('原值', '修改'),
          device,
          Option.none(),
        )
        const group: ScriptGroup<DeviceFunction> = Option.getOrThrow(
          Option.fromUndefinedOr(result.context.scriptGroups[0]),
        )
        const script: DeviceFunction = Option.getOrThrow(Option.fromUndefinedOr(group.entries[0]))
        expect(BescriptWriter.serialize(script.ast)).toContain('fun ' + expected + '(String 修改)')
      }
    })
    test('零件视图交付当前方法顺序和实际偏移', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: TsViewConversionPort = fixture.ts
        const original: BescriptDeviceContext = TsViewFixture.context('原值😀')
        const group: ScriptGroup<DeviceFunction> = Option.getOrThrow(
          Option.fromNullishOr(original.scriptGroups[0]),
        )
        const basis: ConversionBasisData = TsViewBasisFixture.basis()
        const cases: readonly (readonly [readonly DeviceFunction[], string, readonly string[]])[] =
          [
            [group.entries, 'views/零件.ts', ['first', 'second']],
            [group.entries.toReversed(), 'views/零件.ts', ['second', 'first']],
            [group.entries.slice(0, 1), 'views/改名.ts', ['first']],
          ]
        for (const [entries, viewRelativePath, names] of cases) {
          const device: DeviceEntity = TsConversionServiceTest.device(
            { ...original, scriptGroups: [{ ...group, entries }] },
            basis,
          )
          const view: TsViewEntity = await service.toTs(device, viewRelativePath, [], Option.none())
          assert.deepEqual(
            view.encode().map((file: EncodedEntityFile): string => file.fileRelativePath),
            [viewRelativePath],
          )
          const viewFile: ts.SourceFile = ts.createSourceFile(
            viewRelativePath,
            view.text,
            ts.ScriptTarget.Latest,
            true,
          )
          const viewMethods: ts.PropertyDeclaration[] = []
          const collect: (node: ts.Node) => void = (node: ts.Node): void => {
            if (ts.isPropertyDeclaration(node) && Option.isSome(TsSyntax.bodyOf(node, viewFile)))
              viewMethods.push(node)
            else ts.forEachChild(node, collect)
          }
          collect(viewFile)
          assert.equal(view.positions.length, names.length)
          assert.equal(viewMethods.length, names.length)
          for (const [index, name] of names.entries()) {
            const method: TsViewOutput['positions'][number] = Option.getOrThrow(
              Option.fromUndefinedOr(view.positions[index]),
            )
            const declaration: ts.PropertyDeclaration = Option.getOrThrow(
              Option.fromNullishOr(viewMethods[index]),
            )
            assert.equal(declaration.name.getText(viewFile), name)
            assert.deepEqual(
              [method.id, method.start, method.end],
              [
                JSON.stringify(['custom', Option.none(), name]),
                declaration.getStart(viewFile),
                declaration.end,
              ],
            )
          }
        }
      })()
    })
    test('零件实体双向转换交付真实编辑并保留同一读取基准', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: TsViewConversionPort = fixture.ts
        const baseline: DeviceEntity = TsConversionServiceTest.device(
          TsViewFixture.context('原值'),
          TsViewBasisFixture.basis(),
        )
        const before: string = JSON.stringify(baseline)
        const view: TsViewEntity = await service.toTs(baseline, 'views/零件.ts', [], Option.none())
        const entity: FormatEntity = view
        assert.equal(entity.id, 'views/零件.ts')
        assert.equal(entity.sourceRelativePath, 'views/零件.ts')
        assert.deepEqual(entity.baseline, baseline.baseline)
        assert.equal(view.sourceEntityId, baseline.id)
        assert.deepEqual(view.baseline, baseline.baseline)
        assert.equal(TsSyntax.parse(view.text).statements.length, 1)
        const namespace: ts.Statement = Option.getOrThrow(
          Option.fromNullishOr(TsSyntax.parse(view.text).statements[0]),
        )
        assert.ok(ts.isModuleDeclaration(namespace))
        const namespaceBody: NonNullable<ts.ModuleDeclaration['body']> = Option.getOrThrow(
          Option.fromNullishOr(namespace.body),
        )
        assert.ok(ts.isModuleBlock(namespaceBody))
        assert.ok(namespaceBody.statements.every(ts.isClassDeclaration))
        assert.deepEqual(entity.encode(), [
          { fileRelativePath: 'views/零件.ts', bytes: new TextEncoder().encode(view.text) },
        ])
        const printState: TsViewOutput = await service.print(
          baseline.context,
          baseline.conversionBasis,
          [],
        )
        assert.equal(printState.positions.length, baseline.conversionBasis.methods.length)
        assert.deepEqual(view.lineMap, printState.lineMap)
        assert.ok(
          view.lineMap.some(
            (entry: TsViewOutput['lineMap'][number]): boolean =>
              Option.isSome(entry.source) &&
              entry.source.value.startLine === 5 &&
              view.text.slice(entry.view.start, entry.view.end).startsWith('G.echo('),
          ),
        )
        assert.deepEqual(
          (await service.fromTs(view, view.text, baseline, Option.none())).context,
          baseline.context,
        )
        const referenced: TsViewEntity = await service.toTs(
          baseline,
          view.viewRelativePath,
          ['reference/sdk.ts'],
          Option.none(),
        )
        const redirected: string = referenced.text.replace(
          '../reference/sdk.ts',
          '../reference/other.ts',
        )
        const rejectedReference: Result.Result<DeviceEntity, unknown> = await Promise.resolve()
          .then((): ReturnType<typeof service.fromTs> =>
            service.fromTs(referenced, redirected, baseline, Option.none()),
          )
          .then(Result.succeed, Result.fail)
        assert.ok(Result.isFailure(rejectedReference))
        expect(String(rejectedReference.failure)).toContain('引用由工作区生成')
        const modifiedBody: string = referenced.text.replace('原值', '真实编辑')
        const modified: DeviceEntity = await service.fromTs(
          referenced,
          modifiedBody,
          baseline,
          Option.none(),
        )
        assert.notDeepEqual(modified.context, baseline.context)
        const reordered: EntityReadBaseline = {
          fixedInputs: view.baseline.fixedInputs,
          directories: view.baseline.directories,
          files: view.baseline.files.map(
            (file: EntityReadBaseline['files'][number]): EntityReadBaseline['files'][number] => ({
              revision: file.revision,
              relativePath: file.relativePath,
            }),
          ),
        }
        const transformed: ts.TransformationResult<ts.SourceFile> = ts.transform(
          TsSyntax.parse(view.text),
          [
            (context: ts.TransformationContext): ts.Transformer<ts.SourceFile> => {
              const visit: ts.Visitor = (node: ts.Node): ts.VisitResult<ts.Node> =>
                ts.isStringLiteral(node) && node.text === '原值'
                  ? TsViewStrings.literal('实际修改')
                  : ts.visitEachChild(node, visit, context)
              return (sourceFile: ts.SourceFile): ts.SourceFile =>
                Option.getOrThrow(
                  Option.fromNullishOr(ts.visitNode(sourceFile, visit, ts.isSourceFile)),
                )
            },
          ],
        )
        try {
          const editedText: string = TsSyntax.formatView(
            ts
              .createPrinter()
              .printFile(Option.getOrThrow(Option.fromNullishOr(transformed.transformed[0]))),
          )
          const edited: TsViewEntity = new TsViewEntity(
            view.sourceEntityId,
            view.viewRelativePath,
            reordered,
            view,
            view.compression,
          )
          const restored: DeviceEntity = await service.fromTs(
            edited,
            editedText,
            baseline,
            Option.none(),
          )
          assert.deepEqual(
            {
              ...restored.context,
              scriptGroups: restored.context.scriptGroups.map(
                (group: ScriptGroup<DeviceFunction>): ScriptGroup<DeviceFunction> => ({
                  ...group,
                  entries: group.entries.map((entry: DeviceFunction): DeviceFunction => ({
                    ...entry,
                    ast: BescriptConverter.parse(BescriptWriter.serialize(entry.ast)),
                  })),
                }),
              ),
            },
            TsViewFixture.context('实际修改'),
          )
          assert.equal(JSON.stringify(baseline), before)
          assert.equal(restored.sourceRelativePath, baseline.sourceRelativePath)
          assert.equal(restored.baseline, baseline.baseline)
          assert.deepEqual(restored.originals, baseline.originals)
          assert.equal(
            BescriptWriter.serialize(
              Option.getOrThrow(
                Option.fromNullishOr(
                  Option.getOrThrow(Option.fromNullishOr(restored.context.scriptGroups[0]))
                    .entries[0],
                ),
              ).ast,
            ),
            '\nbegincodeV2\nname:first\nlines:\n12:fun echo(String 实际修改)\n/*if{fun predicate()\n  fun echo(String 启用)\n/*}\n// 注释  \nendcode',
          )
        } finally {
          transformed.dispose()
        }
      })()
    })

    test('两种 Canvas 内联及禁用语句经 TS 转换往返，TSX 编辑改变真实 Canvas', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: TsViewConversionPort = fixture.ts
        const html: string =
          '<Canvas name="界面"><UILabel name="文本" text="旧值" legacyPos={[10,20,0]}></UILabel></Canvas>'
        const changedHtml: string = html.replace('text="旧值"', 'text="新值" pos={[11, 20, 0]}')
        const document: ReturnType<typeof CanvasTsx.read> = CanvasTsx.read(html)
        const basis: ConversionBasisData = {
          ...TsViewBasisFixture.basis(),
          types: [
            ...TsViewBasisFixture.basis().types,
            {
              name: VarTypeName.Canvas,
              tsName: 'Canvas',
              bases: [],
              storage: TypeStorage.Reference,
            },
          ],
          methods: [
            ...TsViewBasisFixture.basis().methods,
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
        for (const inline of [
          CanvasConverter.toInlineBase64(document),
          CanvasConverter.toInlineHjson(document),
        ]) {
          for (const disabled of [false, true]) {
            const parsed: LocalAst = BescriptConverter.parse(
              'begincodeV2\nname:first\nlines:\n' +
                (disabled ? '/*' : '') +
                'fun canvas(Canvas )\nendcode',
            )
            const ast: LocalAst = {
              ...parsed,
              nodes: parsed.nodes.map((node: LocalAstNode): LocalAstNode => ({
                ...node,
                call: Option.map(node.call, (call: CallSignature): CallSignature => ({
                  ...call,
                  arguments: call.arguments.map((argument: CallArgument): CallArgument => ({
                    ...argument,
                    decodedText: inline,
                  })),
                })),
              })),
            }
            const original: BescriptDeviceContext = TsViewFixture.context('原值')
            const context: BescriptDeviceContext = {
              ...original,
              scriptGroups: original.scriptGroups.map(
                (group: ScriptGroup<DeviceFunction>): ScriptGroup<DeviceFunction> => ({
                  ...group,
                  entries: group.entries.map((entry: DeviceFunction): DeviceFunction =>
                    entry.binding.name === 'first'
                      ? {
                          ...entry,
                          ast: BescriptConverter.parse(BescriptWriter.serialize(ast)),
                        }
                      : entry,
                  ),
                }),
              ),
            }
            const baseline: DeviceEntity = TsConversionServiceTest.device(context, basis)
            const view: TsViewEntity = await service.toTs(
              baseline,
              'views/零件.ts',
              [],
              Option.none(),
            )
            assert.deepEqual(
              (await service.fromTs(view, view.text, baseline, Option.none())).context,
              context,
            )
            if (disabled) continue
            const changedLegacyPosition: Result.Result<DeviceEntity, unknown> =
              await Promise.resolve()
                .then((): ReturnType<typeof service.fromTs> =>
                  service.fromTs(
                    view,
                    view.text.replace('legacyPos={[10, 20, 0]}', 'legacyPos={[11, 20, 0]}'),
                    baseline,
                    Option.none(),
                  ),
                )
                .then(Result.succeed, Result.fail)
            assert.ok(Result.isFailure(changedLegacyPosition))
            // eslint-disable-next-line toolkit-test-regex/usage -- 核对含实际字段位置的旧位置只读失败。
            assert.match(String(changedLegacyPosition.failure), /旧位置.*只读/u)
            const transformed: ts.TransformationResult<ts.SourceFile> = ts.transform(
              TsSyntax.parse(view.text),
              [
                (context: ts.TransformationContext): ts.Transformer<ts.SourceFile> => {
                  const visit: ts.Visitor = (node: ts.Node): ts.VisitResult<ts.Node> =>
                    ts.isNoSubstitutionTemplateLiteral(node)
                      ? ts.factory.createNoSubstitutionTemplateLiteral(changedHtml)
                      : ts.visitEachChild(node, visit, context)
                  return (sourceFile: ts.SourceFile): ts.SourceFile =>
                    Option.getOrThrow(
                      Option.fromNullishOr(ts.visitNode(sourceFile, visit, ts.isSourceFile)),
                    )
                },
              ],
            )
            try {
              const text: string = ts
                .createPrinter()
                .printFile(Option.getOrThrow(Option.fromNullishOr(transformed.transformed[0])))
              const restored: DeviceEntity = await service.fromTs(
                view,
                text,
                baseline,
                Option.none(),
              )
              const script: DeviceFunction = Option.getOrThrow(
                Option.fromNullishOr(
                  Option.getOrThrow(Option.fromNullishOr(restored.context.scriptGroups[0]))
                    .entries[0],
                ),
              )
              const argument: CallArgument = Option.getOrThrow(
                Option.fromNullishOr(
                  Option.getOrThrow(
                    Option.getOrThrow(Option.fromNullishOr(script.ast.nodes[0])).call,
                  ).arguments[0],
                ),
              )
              assert.equal(argument.decodedText.startsWith('canvas:'), inline.startsWith('canvas:'))
              assert.deepEqual(
                CanvasConverter.toBinary(CanvasConverter.fromInline(argument.decodedText)),
                CanvasConverter.toBinary(CanvasTsx.read(changedHtml)),
              )
              assert.deepEqual(baseline.context, context)
            } finally {
              transformed.dispose()
            }
          }
        }
      })()
    })
  }
}
