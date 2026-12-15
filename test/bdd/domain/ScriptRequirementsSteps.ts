import assert from 'node:assert/strict'
import ts from 'typescript'
import { Option, Result } from 'effect'
import { z } from 'zod'
import { LogicalEntityPaths } from '../../../src/toolkit/project/LogicalEntityPaths.ts'
import {
  LogicalCarrier,
  LogicalDevice,
  LogicalEntityKind,
  LogicalEntitySnapshot,
  LogicalGuidAsset,
  LogicalRoot,
  LogicalScriptGroup,
  ScriptOrigin,
  type EntityFileDeclaration,
  type LogicalScriptEntry,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import {
  BescriptConverter,
  BescriptWriter,
} from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import {
  ScriptGroupKind,
  type ScriptGroup,
} from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../src/toolkit/script/language/format/device_context/DeviceContext.ts'
import { DeviceTsConverter } from '../../../src/toolkit/script/language/format/ts_conversion/DeviceTsConverter.ts'
import type { ConversionBasisData } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import {
  TsViewPrinter,
  TsViewText,
  type TsViewOutput,
} from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import { TsViewDiff } from '../../../src/toolkit/script/language/format/ts_text/TsViewDiff.ts'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import { TsViewStrings } from '../../../src/toolkit/script/language/format/ts_conversion/TsViewStrings.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import type { SdkPlatformData } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import {
  CallKind,
  type LocalAst,
  type VariableBinding,
} from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import {
  SymbolTableBuilder,
  type SymbolMethod,
  type SymbolTable,
} from '../../../src/toolkit/script/analysis/SymbolTable.ts'
import {
  CallbackTargetScope,
  CallDiagnosticKind,
  CallGraphBuilder,
  type CallGraph,
  type PlatformCall,
  type UnresolvedCall,
} from '../../../src/toolkit/script/analysis/CallGraph.ts'
import type { DataTable, supportCodeLibraryBuilder } from '@cucumber/cucumber'
import { CallGraphLint } from '../../../src/toolkit/script/lint/CallGraphLint.ts'
import { ScriptLint } from '../../../src/toolkit/script/lint/ScriptLint.ts'
import type {
  LintDiagnostic,
  ScriptLintInput,
} from '../../../src/toolkit/script/lint/LintContracts.ts'
import {
  SemanticAssembly,
  type ResolvedSemanticDevice,
} from '../../../src/toolkit/script/semantic/SemanticAssembly.ts'
import { LintFixture, LintScriptFixture } from '../../modules/toolkit-lint-fixtures/LintFixture.ts'

interface SharedScriptAnalysis {
  readonly entities: LogicalEntitySnapshot
  readonly table: SymbolTable
  readonly sourceRelativePath: string
  readonly groups: readonly LogicalScriptGroup[]
}

interface ScriptAnalysisWorld {
  shared: SharedScriptAnalysis
  graph: CallGraph
  semantic: Result.Result<readonly ResolvedSemanticDevice[], unknown>
}

interface CallDiagnosticProjection {
  readonly from: string
  readonly relativePath: string
  readonly line: number
  readonly reason: CallDiagnosticKind
  readonly candidates: readonly string[]
}

interface ScriptLintWorld {
  diagnostics: readonly (readonly string[])[]
}

interface ScriptViewWorld {
  basis: ConversionBasisData
  context: BescriptDeviceContext
  view: TsViewOutput
  source: string
}

interface ScriptRoundTripWorld {
  original: Buffer
  first: Buffer
  second: Buffer
}

export interface DomainStepRegistration {
  readonly When: typeof supportCodeLibraryBuilder.methods.When
  readonly Then: typeof supportCodeLibraryBuilder.methods.Then
}

export class ScriptRequirementsSteps {
  private constructor() {}

  public static register(steps: DomainStepRegistration, sdkPlatform: () => SdkPlatformData): void {
    ScriptRequirementsSteps.registerVariableCalls(steps, sdkPlatform)
    steps.When(
      '对下列原生脚本执行两轮解析及写出',
      function (this: ScriptRoundTripWorld, source: string): void {
        const first: string = BescriptWriter.serialize(BescriptConverter.parse(source))
        const second: string = BescriptWriter.serialize(BescriptConverter.parse(first))
        this.original = Buffer.from(source)
        this.first = Buffer.from(first)
        this.second = Buffer.from(second)
      },
    )
    steps.Then(
      '两轮写出的 UTF-8 字节均与原生脚本一致',
      function (this: ScriptRoundTripWorld): void {
        assert.deepEqual(this.first, this.original)
        assert.deepEqual(this.second, this.original)
      },
    )
    steps.Then('同一脚本改为 CRLF 后按原生格式拒绝', function (this: ScriptRoundTripWorld): void {
      const crlf: string = this.original.toString('utf8').split('\n').join('\r\n')
      assert.throws((): LocalAst => BescriptConverter.parse(crlf), {
        name: 'Failure',
        message: 'BEScript 文件只允许 LF 换行',
      })
    })
    steps.When(
      '检查同一个零件的下列方法',
      function (this: ScriptLintWorld, methods: DataTable): void {
        const rows: readonly [string, string, string][] = z
          .array(z.tuple([z.string(), z.string(), z.string()]))
          .parse(methods.rows())
        const asts: readonly LocalAst[] = rows.map(
          ([name, parameters, body]: [string, string, string]): LocalAst =>
            LintScriptFixture.parse(
              name,
              body + '\n',
              parameters.length > 0 ? 'params:' + parameters + '\n' : '',
            ),
        )
        const callback: PlatformCall = {
          kind: CallKind.Function,
          ownerType: Option.none(),
          methodName: 'callback',
        }
        const inputs: readonly ScriptLintInput[] = LintFixture.inputs(
          [{ asts, globals: [] }],
          [callback],
          [{ ...callback, argumentIndex: 0, targetScope: CallbackTargetScope.Caller }],
        )
        const first: ScriptLintInput = Option.getOrThrow(Option.fromUndefinedOr(inputs[0]))
        const names: ReadonlyMap<string, string> = new Map(
          inputs.map((input: ScriptLintInput): [string, string] => [
            input.methodKey,
            input.ast.header.name,
          ]),
        )
        const diagnostics: readonly LintDiagnostic[] = [
          ...inputs.flatMap((input: ScriptLintInput): readonly LintDiagnostic[] =>
            ScriptLint.inspect(input),
          ),
          ...CallGraphLint.inspect(first.analysis),
        ]
        this.diagnostics = diagnostics.map((item: LintDiagnostic): readonly string[] => [
          Option.getOrThrow(Option.fromUndefinedOr(names.get(item.methodKey))),
          item.location.sourceRelativePath,
          Option.match(item.location.line, { onNone: (): string => '', onSome: String }),
          item.severity,
          item.ruleId,
        ])
      },
    )
    steps.Then(
      '只交付以下脚本诊断',
      function (this: ScriptLintWorld, diagnostics: DataTable): void {
        assert.deepEqual(this.diagnostics, diagnostics.rows())
      },
    )
    steps.Then('不交付脚本诊断', function (this: ScriptLintWorld): void {
      assert.deepEqual(this.diagnostics, [])
    })
    steps.When(
      '两个零件将下列仓库源码绑定为 {string}，仅第一个零件声明全局变量 {string}，两个零件均声明缺少源码的 {string}',
      function (
        this: ScriptAnalysisWorld,
        binding: string,
        global: string,
        missing: string,
        source: string,
      ): void {
        this.shared = ScriptRequirementsSteps.bindSharedScript(
          binding,
          global,
          Option.some(missing),
          source,
        )
      },
    )
    steps.When(
      '两个零件仅将下列仓库源码绑定为 {string}，第一个零件声明全局变量 {string}',
      function (this: ScriptAnalysisWorld, binding: string, global: string, source: string): void {
        this.shared = ScriptRequirementsSteps.bindSharedScript(
          binding,
          global,
          Option.none(),
          source,
        )
      },
    )
    steps.When('用同次符号分析装配零件语义', function (this: ScriptAnalysisWorld): void {
      this.semantic = Result.try((): readonly ResolvedSemanticDevice[] =>
        SemanticAssembly.assemble({
          entities: this.shared.entities,
          analysis: CallGraphBuilder.build({
            table: this.shared.table,
            platformMethods: [],
            callbackRules: [],
          }),
          platform: { collidable: new Map(), types: [], methods: [], events: [], enums: [] },
        }),
      )
    })
    steps.Then(
      '装配结果按零件保留如下绑定，并共享同一 AST',
      function (this: ScriptAnalysisWorld, bindings: DataTable): void {
        const devices: readonly ResolvedSemanticDevice[] = Result.getOrThrow(this.semantic)
        const actual: string[][] = []
        const asts: Set<LocalAst> = new Set()
        for (const device of devices) {
          for (const group of device.context.scriptGroups) {
            for (const { ast, binding } of group.entries) {
              actual.push([
                device.conversionBasis.identity.id,
                binding.name,
                binding.sourceRelativePath,
                Option.getOrThrow(binding.guid),
              ])
              asts.add(ast)
            }
          }
        }
        assert.deepEqual(actual, bindings.rows())
        assert.equal(asts.size, 1)
      },
    )
    steps.Then(
      '语义装配失败并报告 {string}',
      function (this: ScriptAnalysisWorld, message: string): void {
        assert.ok(Result.isFailure(this.semantic))
        assert.ok(this.semantic.failure instanceof Error)
        assert.equal(this.semantic.failure.message, message)
      },
    )
    steps.Then(
      '两个 {string} 绑定共享源码 AST，方法身份不同',
      function (this: ScriptAnalysisWorld, name: string): void {
        const bindings: readonly SymbolMethod[] = this.shared.table.methods.filter(
          (method: SymbolMethod): boolean => method.bindingName === name,
        )
        assert.deepEqual(
          bindings.map((method: SymbolMethod): string => method.key),
          this.shared.groups.map((group: LogicalScriptGroup): string => group.methodKey(0)),
        )
        const asts: readonly LocalAst[] = bindings.map(
          (method: SymbolMethod): LocalAst => Option.getOrThrow(method.analysis).ast,
        )
        assert.equal(asts[0], asts[1])
      },
    )
    steps.Then(
      '两个绑定的局部变量依次为 {string} 和 {string}',
      function (this: ScriptAnalysisWorld, first: string, second: string): void {
        const methods: readonly SymbolMethod[] = this.shared.table.methods.filter(
          (method: SymbolMethod): boolean => Option.isSome(method.analysis),
        )
        assert.deepEqual(
          methods.map((method: SymbolMethod): string =>
            Option.getOrThrow(method.analysis)
              .localVariables.map((variable: VariableBinding): string => variable.name)
              .join(','),
          ),
          [first, second],
        )
      },
    )
    steps.When(
      '按登记了同名 {string} 回调签名的平台解析调用',
      function (this: ScriptAnalysisWorld, methodName: string): void {
        const platform: PlatformCall = {
          kind: CallKind.Action,
          ownerType: Option.some('54'),
          methodName,
        }
        this.graph = CallGraphBuilder.build({
          table: this.shared.table,
          platformMethods: [platform],
          callbackRules: [
            { ...platform, argumentIndex: 0, targetScope: CallbackTargetScope.Caller },
          ],
        })
      },
    )
    steps.Then(
      '调用图没有生成边，两个调用在正文第 {int} 行各自报告缺失源码并保留本零件的候选',
      function (this: ScriptAnalysisWorld, line: number): void {
        assert.deepEqual(this.graph.edges, [])
        const unresolved: readonly UnresolvedCall[] = this.graph.unresolved.filter(
          (call: UnresolvedCall): boolean => call.call.kind === CallKind.Action,
        )
        assert.deepEqual(
          unresolved.map(
            ({ from, location, reason, candidates }: UnresolvedCall): CallDiagnosticProjection => ({
              from,
              relativePath: location.relativePath,
              line: location.line,
              reason,
              candidates,
            }),
          ),
          this.shared.groups.map((group: LogicalScriptGroup): CallDiagnosticProjection => ({
            from: group.methodKey(0),
            relativePath: this.shared.sourceRelativePath,
            line,
            reason: CallDiagnosticKind.MissingSource,
            candidates: [group.methodKey(1)],
          })),
        )
      },
    )
  }

  public static sdkBasis(platform: SdkPlatformData): ConversionBasisData {
    return {
      identity: {
        scope: 'mech',
        id: '1',
        className: 'Device_1',
        baseClassName: 'DeviceType_54',
        collidable: false,
        deviceRelativePath: 'sample.mech_/1',
        namespaceName: 'zones.main.Sample',
        internalCore: Option.none(),
      },
      targets: [],
      canvasReferences: [],
      imageSlices: [],
      types: platform.types,
      methods: platform.methods,
      events: [],
      enums: platform.enums,
    }
  }

  private static registerVariableCalls(
    steps: DomainStepRegistration,
    sdkPlatform: () => SdkPlatformData,
  ): void {
    steps.When(
      '将声明 Canvas 全局变量 {string} 的下列原生脚本生成零件视图',
      function (this: ScriptViewWorld, globalName: string, source: string): void {
        const ast: LocalAst = BescriptConverter.parse(source)
        const name: string = ast.header.name
        this.basis = ScriptRequirementsSteps.sdkBasis(sdkPlatform())
        this.context = {
          metadata: {
            deviceType: 54,
            logicName: Option.none(),
            mechFileGuid: Option.none(),
            stickToBone: Option.none(),
          },
          globalVariables: [
            { name: globalName, typeName: VarTypeName.Canvas, comment: Option.none() },
          ],
          scriptGroups: [
            {
              kind: ScriptGroupKind.Custom,
              eventName: Option.none(),
              entries: [
                {
                  binding: {
                    name,
                    origin: ScriptOrigin.Inline,
                    guid: Option.none(),
                    isPrivate: false,
                    sourceRelativePath:
                      LogicalEntityPaths.scriptGroup('sample.mech_/1', Option.none()) +
                      '/' +
                      name +
                      '.code',
                  },
                  ast,
                },
              ],
            },
          ],
        }
        this.view = TsViewPrinter.render(
          DeviceTsConverter.toTs(this.context, this.basis),
          [],
          [name],
        )
        this.source = source
      },
    )
    steps.Then('零件视图使用三级命名空间且没有 outer 注释', function (this: ScriptViewWorld): void {
      const file: ts.SourceFile = TsSyntax.parse(this.view.text)
      const scope: ReturnType<typeof TsSyntax.namespace> = TsSyntax.namespace(file)
      assert.equal(scope.name, 'zones.main.Sample')
      assert.equal(scope.declaration.getFullText().includes('* - outer:'), false)
    })
    steps.Then(
      '生成视图使用全局标识符 {string} 和局部变量 {string} 直接调用',
      function (this: ScriptViewWorld, globalName: string, localName: string): void {
        const calls: string[] = ScriptRequirementsSteps.viewNodes(this.view.text)
          .filter(ts.isCallExpression)
          .map((node: ts.CallExpression): string => node.expression.getText())
        for (const call of [
          'BeCanvas.GlobalVarInitialize',
          'this.#globals.' + globalName + '.read',
          localName + '.addSon',
        ])
          assert.ok(calls.includes(call), call)
      },
    )
    steps.Then(
      '所有成员访问均使用点号，局部变量声明符合下列初始化结构',
      function (this: ScriptViewWorld, declarations: DataTable): void {
        const nodes: readonly ts.Node[] = ScriptRequirementsSteps.viewNodes(this.view.text)
        assert.equal(nodes.some(ts.isElementAccessExpression), false)
        const actual: string[][] = nodes
          .filter(ts.isVariableDeclaration)
          .map((node: ts.VariableDeclaration): string[] => {
            if (node.initializer !== undefined) assert.ok(ts.isCallExpression(node.initializer))
            return [node.name.getText(), node.initializer === undefined ? '裸声明' : '调用初始化']
          })
        assert.deepEqual(actual, declarations.rows())
      },
    )
    steps.Then(
      'SDK 标量构造使用原生字面量',
      function (this: ScriptViewWorld, literals: DataTable): void {
        const expressions: ts.NewExpression[] = ScriptRequirementsSteps.viewNodes(
          this.view.text,
        ).filter(ts.isNewExpression)
        assert.deepEqual(
          expressions.map((node: ts.NewExpression): string[] => {
            const value: ts.Expression = Option.getOrThrow(
              Option.fromUndefinedOr(node.arguments?.[0]),
            )
            const kind: string = ts.isNumericLiteral(value)
              ? 'number'
              : ts.isBigIntLiteral(value)
                ? 'bigint'
                : 'boolean'
            if (kind === 'boolean')
              assert.ok(
                value.kind === ts.SyntaxKind.TrueKeyword ||
                  value.kind === ts.SyntaxKind.FalseKeyword,
              )
            return [node.expression.getText(), kind, value.getText()]
          }),
          literals.rows(),
        )
      },
    )
    steps.Then(
      '将画布路径从 {string} 改为 {string} 后写回原生属主和泛型方法',
      function (this: ScriptViewWorld, before: string, after: string): void {
        const edited: string = this.view.text.replace(
          TsViewStrings.quote(before),
          TsViewStrings.quote(after),
        )
        const restored: BescriptDeviceContext = DeviceTsConverter.fromTs(
          TsViewText.revise(this.view, edited, TsViewDiff.replace(this.view.text, edited)),
          this.basis,
          this.context,
        )
        const group: ScriptGroup<DeviceFunction> = Option.getOrThrow(
          Option.fromUndefinedOr(restored.scriptGroups[0]),
        )
        const entry: DeviceFunction = Option.getOrThrow(Option.fromUndefinedOr(group.entries[0]))
        assert.equal(
          BescriptWriter.serialize(entry.ast),
          this.source.replace('String ' + before, 'String ' + after),
        )
      },
    )
  }

  private static viewNodes(text: string): readonly ts.Node[] {
    const nodes: ts.Node[] = []
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      nodes.push(node)
      ts.forEachChild(node, visit)
    }
    visit(TsSyntax.parse(text))
    return nodes
  }

  private static guidFixtureFiles(relativePath: string): readonly EntityFileDeclaration[] {
    return [relativePath, LogicalEntityPaths.guid(relativePath)].map(
      (fileRelativePath: string): EntityFileDeclaration => ({
        relativePath: fileRelativePath,
        revision: '1',
      }),
    )
  }

  private static bindSharedScript(
    binding: string,
    global: string,
    missing: Option.Option<string>,
    source: string,
  ): SharedScriptAnalysis {
    const root: LogicalRoot = new LogicalRoot(
      {
        primaryRelativePath: '.',
        files: [],
        directories: [{ relativePath: '.', entries: [] }],
      },
      Option.none(),
    )
    const carrier: LogicalCarrier = new LogicalCarrier({
      kind: LogicalEntityKind.Map,
      primaryRelativePath: 'scene.map',
      parentId: root.id,
      guid: 'a'.repeat(32),
      files: ScriptRequirementsSteps.guidFixtureFiles('scene.map'),
      directories: [],
    })
    const asset: LogicalGuidAsset = new LogicalGuidAsset({
      kind: LogicalEntityKind.CodeRepositoryScript,
      primaryRelativePath: 'shared.code',
      parentId: root.id,
      guid: 'b'.repeat(32),
      files: ScriptRequirementsSteps.guidFixtureFiles('shared.code'),
      directories: [],
    })
    const entries: readonly LogicalScriptEntry[] = [
      {
        name: binding,
        origin: ScriptOrigin.Repository,
        guid: Option.some(asset.guid),
        private: false,
        relativePath: Option.none(),
      },
      ...Option.toArray(missing).map((name: string): LogicalScriptEntry => ({
        name,
        origin: ScriptOrigin.Repository,
        guid: Option.some('c'.repeat(32)),
        private: false,
        relativePath: Option.none(),
      })),
    ]
    const devices: readonly LogicalDevice[] = [1, 2].map((id: number): LogicalDevice => {
      const relativePath: string = carrier.derivedDirectoryRelativePath + '/' + String(id)
      return new LogicalDevice({
        primaryRelativePath: relativePath,
        parentId: carrier.id,
        deviceId: id,
        deviceType: 54,
        fields: {
          logicName: Option.none(),
          mechFileGuid: Option.none(),
          stickToBone: Option.none(),
        },
        variables:
          id === 1
            ? Option.some([{ name: global, typeName: 'Long', comment: Option.none() }])
            : Option.none(),
        files: [],
        directories: [{ relativePath, entries: [] }],
      })
    })
    const groups: readonly LogicalScriptGroup[] = devices.map(
      (device: LogicalDevice): LogicalScriptGroup => {
        const relativePath: string = LogicalEntityPaths.scriptGroup(
          device.primaryRelativePath,
          Option.none(),
        )
        return new LogicalScriptGroup({
          primaryRelativePath: relativePath,
          parentId: device.id,
          entries,
          eventName: Option.none(),
          files: [],
          directories: [{ relativePath, entries: [] }],
        })
      },
    )
    const sourceRelativePath: string = asset.primaryRelativePath
    const entities: LogicalEntitySnapshot = new LogicalEntitySnapshot(
      [root, carrier, asset, ...devices, ...groups],
      [],
    )
    const table: SymbolTable = SymbolTableBuilder.build({
      entities,
      asts: new Map([[sourceRelativePath, BescriptConverter.parse(source + '\n')]]),
      coreDeviceTypes: new Map([[LogicalEntityKind.Map, '0']]),
    })
    return { entities, table, sourceRelativePath, groups }
  }
}
