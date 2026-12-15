import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import assert from 'node:assert/strict'
import { ScriptRequirementsSteps } from './ScriptRequirementsSteps.ts'
import { Option, Result } from 'effect'
import { z } from 'zod'
import { WorkspacePaths } from '../../../src/toolkit/project/WorkspacePaths.ts'
import { DerivedViewPaths } from '../../../src/toolkit/project/DerivedViewPaths.ts'
import { LogicalEntityPaths } from '../../../src/toolkit/project/LogicalEntityPaths.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { FileText } from '../../../src/toolkit/foundation/text/FileText.ts'
import { TextNormalization } from '../../../src/toolkit/foundation/text/TextNormalization.ts'
import {
  SdkDocument,
  type SdkPlatformData,
} from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { HjsonDocument } from '../../../src/toolkit/foundation/hjson/HjsonDocument.ts'
import { TsViewDiff } from '../../../src/toolkit/script/language/format/ts_text/TsViewDiff.ts'
import { TsStatementRanges } from '../../../src/toolkit/script/language/format/ts_text/TsStatementRanges.ts'
import type { TsTextEdit } from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import {
  ConversionBasis,
  type ParameterSemantics,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { ConstantMapping } from '../../../src/toolkit/script/language/format/ts_conversion/ConstantMapping.ts'
import { CallMapping } from '../../../src/toolkit/script/language/format/ts_conversion/CallMapping.ts'
import {
  ArrayExpression,
  MemberExpression,
  ObjectExpression,
  TextExpression,
  TextExpressionKind,
  TsViewCall,
  TsViewConstruction,
  type TsViewExpression,
  type TsViewProperty,
} from '../../../src/toolkit/script/language/format/ts_conversion/TsViewAst.ts'
import {
  BescriptTypes,
  VarTypeName,
} from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import {
  CanvasConverter,
  CanvasLegacyPositions,
} from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { CanvasTsx } from '../../../src/toolkit/canvas/CanvasTsx.ts'
import type { RequirementSteps } from '../../../tools/cli/requirements/RequirementSteps.ts'
import { ScriptBatchSteps } from './ScriptBatchSteps.ts'
import { CarrierStructureSteps } from './CarrierStructureSteps.ts'
import { CanvasRenderSteps } from './CanvasRenderSteps.ts'
import { CanvasEditingSteps } from './CanvasEditingSteps.ts'
interface PathWorld {
  relativePath: string
  result: Option.Option<string>
  failure: Option.Option<unknown>
}
interface CarrierPathsWorld {
  guidRelativePath: string
  indexRelativePath: string
}
interface ScriptPathsWorld {
  listRelativePath: string
  scriptRelativePath: string
}
interface FileTextWorld {
  relativePath: string
  bytes: Uint8Array
}
interface SdkWorld {
  method: Option.Option.Value<ReturnType<SdkWorld['calls']['forward']>>
  calls: ReturnType<typeof SdkDocument.validatePlatform>
}
interface HjsonWorld {
  text: string
}
interface TsDiffInput {
  original: string
  updated: string
}
interface TsDiffWorld extends TsDiffInput {
  edits: ReturnType<typeof TsViewDiff.replace>
}
interface TsRangesWorld {
  ranges: Int32Array
}
interface TsRangesInput {
  readonly ranges: readonly [number, number][]
  readonly edits: readonly [number, number, number][]
}
interface FailureWorld {
  failure: Option.Option<unknown>
}
interface ConstantWorld {
  mapping: ConstantMapping
  parameter: ParameterSemantics
  result: Result.Result<TsViewExpression, unknown>
}
interface CanvasWorld {
  document: ReturnType<typeof CanvasTsx.read>
}
interface CanvasPositionInput {
  readonly original: string
  readonly edited: string
}
export class ConversionBehaviorSteps {
  private constructor() {}
  public static register(this: void, steps: RequirementSteps): void {
    let sdkSnapshot: Option.Option<SdkPlatformData> = Option.none()
    const sdkPlatform: () => SdkPlatformData = (): SdkPlatformData => {
      if (Option.isNone(sdkSnapshot))
        sdkSnapshot = Option.some(SdkDocument.prepare(SdkMockRegistry.support).platform)
      return Option.getOrThrow(sdkSnapshot)
    }
    ScriptRequirementsSteps.register(steps, sdkPlatform)
    ScriptBatchSteps.register(steps)
    CarrierStructureSteps.register(steps)
    CanvasRenderSteps.register(steps)
    CanvasEditingSteps.register(steps)
    steps.When('读取以下 Canvas TSX', function (this: CanvasWorld, source: string): void {
      this.document = CanvasTsx.read(source)
    })
    steps.Then(
      '二进制、Base64、Hjson 与 TSX 读回相同的 Canvas 字节',
      function (this: CanvasWorld): void {
        const binary: Uint8Array = CanvasConverter.toBinary(this.document)
        const decoded: readonly CanvasWorld['document'][] = [
          CanvasConverter.fromBinary(binary),
          CanvasConverter.fromInline(CanvasConverter.toInlineBase64(this.document)),
          CanvasConverter.fromInline(CanvasConverter.toInlineHjson(this.document)),
          CanvasTsx.read(CanvasTsx.write(this.document, Option.none())),
        ]
        for (const document of decoded) assert.deepEqual(CanvasConverter.toBinary(document), binary)
      },
    )
    steps.Then(
      'Canvas 内联 Base64 为 {string}',
      function (this: CanvasWorld, expected: string): void {
        assert.equal(CanvasConverter.toInlineBase64(this.document), expected)
      },
    )
    steps.Then('Canvas 拒绝读取内联文本 {string}', function (source: string): void {
      assert.throws((): CanvasWorld['document'] => CanvasConverter.fromInline(source), {
        code: 'canvas-hjson',
        message: 'Base64 不是标准编码',
      })
    })
    steps.When(
      '校验 Canvas 原文和编辑文档的历史位置',
      function (this: FailureWorld, source: string): void {
        const { original, edited }: CanvasPositionInput =
          ConversionBehaviorSteps.canvasPositionInput.parse(JSON.parse(source))
        const basis: CanvasWorld['document'] = CanvasTsx.read(original)
        const revision: CanvasWorld['document'] = CanvasTsx.read(edited)
        this.failure = Result.getFailure(
          Result.try((): void => {
            CanvasLegacyPositions.requireWritablePositions(revision, Option.some(basis))
          }),
        )
      },
    )
    steps.Then(
      'Canvas 历史位置校验报告 {string}',
      function (this: FailureWorld, message: string): void {
        ConversionBehaviorSteps.assertFailure(this.failure, 'canvas-converter', message)
      },
    )
    steps.When(
      '校验 {string} 变量进入 {string} 参数槽，隐式字符串转换 {string}',
      function (this: FailureWorld, actual: string, expected: string, conversion: string): void {
        const parameter: ParameterSemantics = {
          ...CallMapping.parameter(BescriptTypes.varType.parse(expected)),
          implicitString: z.enum(['开启', '关闭']).parse(conversion) === '开启',
        }
        this.failure = Option.none()
        try {
          ConversionBasis.create(
            ScriptRequirementsSteps.sdkBasis(sdkPlatform()),
          ).checkVariableArgument(BescriptTypes.varType.parse(actual), parameter)
        } catch (failure: unknown) {
          this.failure = Option.some(failure)
        }
      },
    )
    for (const sentence of ['Canvas 历史位置校验通过', '变量实参通过校验']) {
      steps.Then(sentence, function (this: FailureWorld): void {
        assert.equal(Option.isNone(this.failure), true)
      })
    }
    steps.Then('变量实参因 {string} 被拒绝', function (this: FailureWorld, typePair: string): void {
      ConversionBehaviorSteps.assertFailure(
        this.failure,
        'conversion-basis',
        '平台类型不兼容: ' + typePair,
      )
    })
    steps.When(
      '将 {string} 常量 {string} 投影为 TS 表达式',
      function (this: ConstantWorld, type: string, value: string): void {
        const typeName: VarTypeName = BescriptTypes.varType.parse(type)
        this.mapping = new ConstantMapping(
          ConversionBasis.create(ScriptRequirementsSteps.sdkBasis(sdkPlatform())),
        )
        this.parameter = CallMapping.parameter(typeName)
        try {
          this.result = Result.succeed(
            this.mapping.toTs(
              {
                sourceRef: Option.none(),
                variable: false,
                typeName,
                decodedText: value,
                varType: Option.some(typeName),
              },
              this.parameter,
            ),
          )
        } catch (failure: unknown) {
          this.result = Result.fail(failure)
        }
      },
    )
    steps.Then(
      'TS 常量使用 {string} 且实参如下',
      function (this: ConstantWorld, name: string, json: string): void {
        const args: readonly TsViewExpression[] = z
          .array(z.string())
          .parse(JSON.parse(json))
          .map(
            (value: string): TsViewExpression =>
              new TextExpression(TextExpressionKind.String, value),
          )
        assert.deepEqual(
          Result.getOrThrow(this.result),
          new TsViewConstruction(MemberExpression.fromPath(name), [], args),
        )
      },
    )
    steps.Then('写回得到原生常量 {string}', function (this: ConstantWorld, value: string): void {
      assert.equal(
        this.mapping.fromTs(Result.getOrThrow(this.result), this.parameter, Option.none())
          .decodedText,
        value,
      )
    })
    steps.Then('常量映射报告 {string}', function (this: ConstantWorld, message: string): void {
      assert.ok(Result.isFailure(this.result))
      assert.ok(this.result.failure instanceof Failure)
      assert.equal(this.result.failure.code, 'constant-mapping')
      assert.equal(this.result.failure.message, message)
    })
    steps.Then(
      '写回旧工厂方法 {string} 时报告 {string}',
      function (this: ConstantWorld, factory: string, message: string): void {
        const constructor: TsViewExpression = Result.getOrThrow(this.result)
        assert.ok(constructor instanceof TsViewConstruction)
        assert.throws(
          (): ReturnType<ConstantMapping['fromTs']> =>
            this.mapping.fromTs(
              new TsViewCall(MemberExpression.fromPath(factory), [], constructor.arguments),
              this.parameter,
              Option.none(),
            ),
          { code: 'constant-mapping', message },
        )
      },
    )
    steps.Then('TS 曲线点为', function (this: ConstantWorld, points: string): void {
      assert.deepEqual(Result.getOrThrow(this.result), ConversionBehaviorSteps.curveCall(points))
    })
    steps.Then(
      '写回以下 TS 曲线点时报告 {string}',
      function (this: ConstantWorld, message: string, points: string): void {
        assert.throws(
          (): ReturnType<ConstantMapping['fromTs']> =>
            this.mapping.fromTs(
              ConversionBehaviorSteps.curveCall(points),
              this.parameter,
              Option.none(),
            ),
          { code: 'constant-mapping', message },
        )
      },
    )
    steps.When(
      '读取 Hjson 文档并将字段 {string} 修改为 {int}',
      function (this: HjsonWorld, name: string, value: number, source: string): void {
        const document: HjsonDocument = HjsonDocument.read(source)
        document.fields.set(name, value)
        this.text = document.text()
      },
    )
    steps.When('写出以下条目的 Hjson 列表', function (this: HjsonWorld, source: string): void {
      this.text = HjsonDocument.stringify(z.array(z.json()).parse(JSON.parse(source)))
    })
    steps.When('写出以下结构的 Hjson 对象', function (this: HjsonWorld, source: string): void {
      this.text = HjsonDocument.stringify(
        Object.fromEntries(HjsonDocument.object.parse(JSON.parse(source))),
      )
    })
    steps.Then('Hjson 写出文本为', function (this: HjsonWorld, expected: string): void {
      assert.equal(this.text, expected)
    })
    steps.Then('Hjson 写出 {int} 个字节', function (this: HjsonWorld, expected: number): void {
      assert.equal(Buffer.byteLength(this.text, 'utf8'), expected)
    })
    steps.Then('重新读取并写出 Hjson 对象时字节不变', function (this: HjsonWorld): void {
      assert.equal(HjsonDocument.read(this.text).text(), this.text)
    })
    steps.When(
      '计算下列 TS 视图文本之间的差异',
      function (this: TsDiffWorld, source: string): void {
        const { original, updated }: TsDiffInput = z
          .strictObject({ original: z.string(), updated: z.string() })
          .parse(JSON.parse(source))
        this.original = original
        this.updated = updated
        this.edits = TsViewDiff.replace(original, updated)
      },
    )
    steps.Then('差异区间和替换内容为', function (this: TsDiffWorld, expected: string): void {
      const expectedEdits: TsDiffWorld['edits'] = z
        .array(
          z.strictObject({
            start: z.int().nonnegative(),
            end: z.int().nonnegative(),
            text: z.string(),
          }),
        )
        .parse(JSON.parse(expected))
      assert.deepEqual(this.edits, expectedEdits)
      const replayed: string = this.edits.reduce(
        (text: string, edit: TsTextEdit): string =>
          text.slice(0, edit.start) + edit.text + text.slice(edit.end),
        this.original,
      )
      assert.equal(replayed, this.updated)
    })
    steps.When(
      '移动下列语句区间，每条编辑依次给出起点、终点和长度净变化',
      function (this: TsRangesWorld, source: string): void {
        const { ranges, edits }: TsRangesInput = z
          .strictObject({
            ranges: z.array(z.tuple([z.int(), z.int()])),
            edits: z.array(z.tuple([z.int(), z.int(), z.int()])),
          })
          .parse(JSON.parse(source))
        this.ranges = TsStatementRanges.move(
          Int32Array.from(ranges.flat()),
          Int32Array.from(edits.flat()),
        )
      },
    )
    steps.Then(
      '语句区间为，负值表示已解绑',
      function (this: TsRangesWorld, expected: string): void {
        const ranges: [number, number][] = z
          .array(z.tuple([z.int(), z.int()]))
          .parse(JSON.parse(expected))
        assert.deepEqual(this.ranges, Int32Array.from(ranges.flat()))
      },
    )
    steps.Before(function (this: PathWorld): void {
      this.result = Option.none()
      this.failure = Option.none()
    })
    steps.When('校验工程相对路径 {string}', function (this: PathWorld, relativePath: string): void {
      this.relativePath = relativePath
      try {
        this.result = Option.some(WorkspacePaths.require(relativePath))
      } catch (failure: unknown) {
        this.failure = Option.some(failure)
      }
    })
    steps.Then('路径校验成功并返回 {string}', function (this: PathWorld, expected: string): void {
      assert.equal(Option.isNone(this.failure), true)
      assert.equal(Option.getOrThrow(this.result), expected)
    })
    steps.Then('路径校验失败', function (this: PathWorld): void {
      assert.equal(Option.isNone(this.result), true)
      const failure: unknown = Option.getOrThrow(this.failure)
      assert.ok(failure instanceof Failure)
      assert.equal(failure.code, 'workspace-paths')
      assert.deepEqual(failure.details, { relativePath: this.relativePath })
    })
    steps.When('定位派生视图 {string}', function (this: PathWorld, relativePath: string): void {
      this.relativePath = relativePath
      try {
        this.result = Option.some(DerivedViewPaths.fromView(relativePath))
      } catch (failure: unknown) {
        this.failure = Option.some(failure)
      }
    })
    steps.When(
      '计算机械 {string} 的布局',
      function (this: CarrierPathsWorld, primaryRelativePath: string): void {
        this.guidRelativePath = LogicalEntityPaths.guid(primaryRelativePath)
        this.indexRelativePath = LogicalEntityPaths.carrierIndex(primaryRelativePath)
      },
    )
    steps.Then(
      '伴生文件为 {string}，索引为 {string}',
      function (
        this: CarrierPathsWorld,
        guidRelativePath: string,
        indexRelativePath: string,
      ): void {
        assert.equal(this.guidRelativePath, guidRelativePath)
        assert.equal(this.indexRelativePath, indexRelativePath)
      },
    )
    steps.When(
      '定位零件 {string} 中事件 {string} 的脚本 {string}',
      function (
        this: ScriptPathsWorld,
        deviceRelativePath: string,
        eventName: string,
        scriptName: string,
      ): void {
        const groupRelativePath: string = LogicalEntityPaths.scriptGroup(
          deviceRelativePath,
          Option.filter(Option.some(eventName), (name: string): boolean => name.length > 0),
        )
        this.listRelativePath = LogicalEntityPaths.scriptList(groupRelativePath)
        this.scriptRelativePath = LogicalEntityPaths.inlineScript(groupRelativePath, scriptName)
      },
    )
    steps.Then(
      '脚本清单为 {string}，正文为 {string}',
      function (
        this: ScriptPathsWorld,
        listRelativePath: string,
        scriptRelativePath: string,
      ): void {
        assert.equal(this.listRelativePath, listRelativePath)
        assert.equal(this.scriptRelativePath, scriptRelativePath)
      },
    )
    steps.When(
      '定稿工程文件 {string} 的文本',
      function (this: FileTextWorld, relativePath: string, input: string): void {
        this.relativePath = relativePath
        const source: string = z.string().parse(JSON.parse(input))
        this.bytes = FileText.encode(
          TextNormalization.format(source, FileText.policy(relativePath)),
        )
      },
    )
    steps.Then(
      '交付的工程文件字节应编码下列文本',
      function (this: FileTextWorld, expected: string): void {
        assert.deepEqual(
          Buffer.from(this.bytes),
          Buffer.from(z.string().parse(JSON.parse(expected)), 'utf8'),
        )
        FileText.requireFile(this.bytes, this.relativePath)
      },
    )
    steps.When(
      '校验工程文件 {string} 的字节',
      function (this: FileTextWorld, relativePath: string, input: string): void {
        this.relativePath = relativePath
        this.bytes = Buffer.from(z.string().parse(JSON.parse(input)), 'utf8')
      },
    )
    steps.Then('工程文件校验报告 {string}', function (this: FileTextWorld, message: string): void {
      assert.throws(
        (): void => {
          FileText.requireFile(this.bytes, this.relativePath)
        },
        { code: 'file-text', message: `${message}: ${this.relativePath}` },
      )
    })
    steps.When(
      '在发行 SDK 的属主 {string} 下查询原方法 {string}',
      function (this: SdkWorld, owner: string, original: string): void {
        const platform: SdkPlatformData = sdkPlatform()
        const signature: SdkWorld['method'] = Option.getOrThrow(
          Option.fromUndefinedOr(
            platform.methods.find(
              (method: SdkWorld['method']): boolean =>
                method.besName === original &&
                Option.getOrElse(method.ownerType, (): string => '') === owner,
            ),
          ),
        )
        this.calls = SdkDocument.validatePlatform(platform)
        this.method = Option.getOrThrow(
          this.calls.forward(signature.kind, signature.ownerType, original),
        )
      },
    )
    steps.Then(
      '正向映射的调用名为 {string}，类型实参为 {string}，实参数量为 {int}',
      function (this: SdkWorld, name: string, generic: string, count: number): void {
        assert.equal(this.method.tsName, name)
        assert.equal(this.method.typeArguments.join(','), generic)
        assert.equal(this.method.argumentOrder.length, count)
      },
    )
    steps.Then(
      '以调用路径 {string} 和 {int} 个实参反查得到 {string}',
      function (this: SdkWorld, path: string, count: number, original: string): void {
        const { kind, ownerType, typeArguments }: SdkWorld['method'] = this.method
        const mapped: ReturnType<SdkWorld['calls']['reverse']> = this.calls.reverse(
          kind,
          ownerType,
          path,
          typeArguments,
          count,
        )
        assert.equal(Option.getOrThrow(mapped).besName, original)
      },
    )
    steps.Then(
      '以调用路径 {string} 和 {int} 个实参反查无映射',
      function (this: SdkWorld, path: string, count: number): void {
        const { kind, ownerType, typeArguments }: SdkWorld['method'] = this.method
        assert.deepEqual(
          this.calls.reverse(kind, ownerType, path, typeArguments, count),
          Option.none(),
        )
      },
    )
  }
  private static readonly canvasPositionInput: z.ZodType<CanvasPositionInput> = z.strictObject({
    original: z.string(),
    edited: z.string(),
  })
  private static assertFailure(
    failure: Option.Option<unknown>,
    code: string,
    message: string,
  ): void {
    const value: unknown = Option.getOrThrow(failure)
    assert.ok(value instanceof Failure)
    assert.equal(value.code, code)
    assert.equal(value.message, message)
  }
  private static curveCall(source: string): TsViewConstruction {
    const points: readonly [string, string][] = z
      .array(z.tuple([z.string(), z.string()]))
      .parse(JSON.parse(source))
    return new TsViewConstruction(
      MemberExpression.fromPath('BeCurve.Const'),
      [],
      [
        new ArrayExpression(
          points.map(([time, value]: [string, string]): ObjectExpression => {
            const entries: readonly [string, string][] = [
              ['time', time],
              ['value', value],
            ]
            return new ObjectExpression(
              entries.map(([name, text]: [string, string]): TsViewProperty => ({
                name,
                comment: Option.none(),
                initializer: new TextExpression(TextExpressionKind.Number, text),
              })),
              false,
            )
          }),
        ),
      ],
    )
  }
}
