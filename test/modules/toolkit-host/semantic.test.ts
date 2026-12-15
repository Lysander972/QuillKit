import { TypeStorage } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { ScriptGroupKind } from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import assert from 'node:assert/strict'
import { AwaitMode } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import {
  TsViewMethod,
  type TsViewAst,
  type TsViewClass,
  type TsViewMember,
} from '../../../src/toolkit/script/language/format/ts_conversion/TsViewAst.ts'
import { Option } from 'effect'
import { expect, test } from 'vitest'
import { SymbolTableBuilder } from '../../../src/toolkit/script/analysis/SymbolTable.ts'
import {
  CallGraphBuilder,
  type PlatformCall,
} from '../../../src/toolkit/script/analysis/CallGraph.ts'
import {
  LogicalCarrier,
  LogicalDevice,
  LogicalEntitySnapshot,
  LogicalGuidAsset,
  LogicalRoot,
  LogicalScriptGroup,
  type LogicalEntity,
  type LogicalScriptEntry,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { BescriptConverter } from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import type { LocalAst } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { DeviceTsConverter } from '../../../src/toolkit/script/language/format/ts_conversion/DeviceTsConverter.ts'
import {
  TsViewPrinter,
  TsViewText,
} from '../../../src/toolkit/script/language/format/ts_text/TsViewText.ts'
import { TsViewDiff } from '../../../src/toolkit/script/language/format/ts_text/TsViewDiff.ts'
import {
  SemanticAssembly,
  type SemanticAssemblyInput,
  type SemanticDevice,
} from '../../../src/toolkit/script/semantic/SemanticAssembly.ts'
import type { SdkPlatformData } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'

/** @anchor semantic-assembly */
export class SemanticAssemblyTests {
  private constructor() {}

  private static readonly platform: SdkPlatformData = {
    collidable: new Map(),
    types: [{ name: VarTypeName.Float, tsName: 'BFloat', bases: [], storage: TypeStorage.Value }],
    methods: [
      {
        kind: CallKind.Function,
        ownerType: Option.none(),
        besName: 'number',
        tsName: 'number',
        receiver: 'G',
        typeArguments: [],
        parameters: [],
        argumentOrder: [],
        returnType: Option.some(VarTypeName.Float),
        awaitMode: AwaitMode.TsAsync,
        advisory: Option.none(),
        requiresCollision: false,
      },
    ],
    events: [],
    enums: [],
  }

  static {
    test('共享来源保持每个清单绑定，跨零件的等待随平台签名变化', (): void => {
      const carrier: LogicalCarrier = SemanticAssemblyTests.carrier(
        'arena',
        LogicalEntityKind.Map,
        'a'.repeat(32),
      )
      const caller: LogicalDevice = SemanticAssemblyTests.device(carrier, 1, 54)
      const target: LogicalDevice = SemanticAssemblyTests.device(carrier, 2, 54)
      const unrelated: LogicalDevice = SemanticAssemblyTests.device(carrier, 3, 54)
      const invoke: LogicalGuidAsset = SemanticAssemblyTests.source('invoke', 'b'.repeat(32))
      const shared: LogicalGuidAsset = SemanticAssemblyTests.source('shared', 'c'.repeat(32))
      const callerGroup: LogicalScriptGroup = SemanticAssemblyTests.group(caller, [
        SemanticAssemblyTests.binding(invoke, '调用', false),
        SemanticAssemblyTests.binding(shared, 'PrivateCopy', true),
      ])
      const targetGroup: LogicalScriptGroup = SemanticAssemblyTests.group(target, [
        SemanticAssemblyTests.binding(shared, 'Get', false),
      ])
      const event: LogicalScriptGroup = SemanticAssemblyTests.group(
        caller,
        [],
        Option.some('Start'),
      )
      const sharedAst: LocalAst = SemanticAssemblyTests.ast(
        'ReturnNumber',
        'Float value=fun number()\n',
        'return:Float value\n',
      )
      const asts: ReadonlyMap<string, LocalAst> = new Map([
        [
          invoke.primaryRelativePath,
          SemanticAssemblyTests.ast('Run', 'Float value=act 54.0002.Get()\n'),
        ],
        [shared.primaryRelativePath, sharedAst],
      ])
      const input: SemanticAssemblyInput = SemanticAssemblyTests.input(
        [carrier, caller, target, unrelated, callerGroup, event, targetGroup, invoke, shared],
        asts,
      )
      assert.equal(input.analysis.edges.length, 1)
      const devices: readonly SemanticDevice[] = SemanticAssembly.assemble(input)
      const assembled: SemanticDevice = SemanticAssemblyTests.find(devices, caller)
      const receiver: SemanticDevice = SemanticAssemblyTests.find(devices, target)
      assert.equal(assembled.declaration, caller)
      assert.equal(assembled.context.scriptGroups[0]?.entries[1]?.ast, sharedAst)
      assert.equal(receiver.context.scriptGroups[0]?.entries[0]?.ast, sharedAst)
      assert.deepEqual(assembled.context.scriptGroups[1], {
        kind: ScriptGroupKind.Event,
        eventName: Option.some('Start'),
        entries: [],
      })
      assert.deepEqual(
        assembled.context.scriptGroups.flatMap(
          (group: SemanticDevice['context']['scriptGroups'][number]): unknown[][] =>
            group.entries.map((item: (typeof group.entries)[number]): unknown[] => [
              item.binding.name,
              item.binding.sourceRelativePath,
              item.binding.guid,
            ]),
        ),
        [
          ['调用', 'invoke.code', Option.some(invoke.guid)],
          ['PrivateCopy', 'shared.code', Option.some(shared.guid)],
        ],
      )
      assert.deepEqual(
        assembled.conversionBasis.targets.map(
          (item: SemanticDevice['conversionBasis']['targets'][number]): string => item.id,
        ),
        ['2'],
      )
      SemanticAssemblyTests.roundtrip(assembled)

      const changed: SdkPlatformData = {
        ...input.platform,
        methods: input.platform.methods.map(
          (method: SdkPlatformData['methods'][number]): SdkPlatformData['methods'][number] => ({
            ...method,
            awaitMode: AwaitMode.Sync,
            advisory: Option.none(),
            requiresCollision: false,
          }),
        ),
      }
      const synchronous: SemanticDevice = SemanticAssemblyTests.find(
        SemanticAssembly.assemble({ ...input, platform: changed }),
        caller,
      )
      const cases: readonly (readonly [SemanticDevice, boolean])[] = [
        [assembled, true],
        [synchronous, false],
      ]
      for (const [device, asynchronous] of cases) {
        const tree: TsViewAst = DeviceTsConverter.toTs(device.context, device.conversionBasis)
        const method: TsViewMember = Option.getOrThrow(
          Option.fromUndefinedOr(
            tree.classes
              .flatMap((declaration: TsViewClass): readonly TsViewMember[] => declaration.members)
              .find((candidate: TsViewMember): boolean => candidate.name === '调用'),
          ),
        )
        assert.ok(method instanceof TsViewMethod)
        assert.equal(method.asynchronous, asynchronous)
      }
      SemanticAssemblyTests.roundtrip(synchronous)
      assert.equal(assembled.conversionBasis.types, input.platform.types)
      assert.equal(sharedAst.header.isPrivate, false)
    })

    test('导入机械用核心解析 this，禁用的调用也保有打印所需目标', (): void => {
      const map: LogicalCarrier = SemanticAssemblyTests.carrier(
        'arena',
        LogicalEntityKind.Map,
        'a'.repeat(32),
      )
      const mech: LogicalCarrier = SemanticAssemblyTests.carrier(
        'unit',
        LogicalEntityKind.Mech,
        'b'.repeat(32),
      )
      const imported: LogicalDevice = SemanticAssemblyTests.device(
        map,
        9,
        1110,
        Option.some(mech.guid),
      )
      const core: LogicalDevice = SemanticAssemblyTests.device(mech, 1, 1)
      const target: LogicalDevice = SemanticAssemblyTests.device(mech, 2, 54)
      const source: LogicalGuidAsset = SemanticAssemblyTests.source('entry', 'c'.repeat(32))
      const empty: LogicalGuidAsset = SemanticAssemblyTests.source('empty', 'd'.repeat(32))
      const group: LogicalScriptGroup = SemanticAssemblyTests.group(imported, [
        SemanticAssemblyTests.binding(source, 'Entry', false),
        SemanticAssemblyTests.binding(empty, 'Self', true),
      ])
      const targetGroup: LogicalScriptGroup = SemanticAssemblyTests.group(target, [
        SemanticAssemblyTests.binding(empty, 'Other', false),
      ])
      const input: SemanticAssemblyInput = SemanticAssemblyTests.input(
        [map, mech, imported, core, target, group, targetGroup, source, empty],
        new Map([
          [
            'entry.code',
            SemanticAssemblyTests.ast('Main', 'act 1.this.Self()\n/*act 54.2.Other()\n'),
          ],
          ['empty.code', SemanticAssemblyTests.ast('Empty')],
        ]),
      )
      assert.equal(input.analysis.edges.length, 1)
      const result: SemanticDevice = SemanticAssemblyTests.find(
        SemanticAssembly.assemble(input),
        imported,
      )
      assert.equal(result.conversionBasis.identity.id, '9')
      assert.equal(Option.getOrThrow(result.conversionBasis.identity.internalCore).id, '1')
      assert.equal(result.conversionBasis.targets[0]?.scope, mech.id)
      SemanticAssemblyTests.roundtrip(result)
    })

    test('无导入目标的机械产生器无法调用地图内同类型零件', (): void => {
      const map: LogicalCarrier = SemanticAssemblyTests.carrier(
        'arena',
        LogicalEntityKind.Map,
        'a'.repeat(32),
      )
      const generator: LogicalDevice = SemanticAssemblyTests.device(map, 9, 1110)
      const outer: LogicalDevice = SemanticAssemblyTests.device(map, 2, 54)
      const entry: LogicalGuidAsset = SemanticAssemblyTests.source('entry', 'b'.repeat(32))
      const target: LogicalGuidAsset = SemanticAssemblyTests.source('target', 'c'.repeat(32))
      const input: SemanticAssemblyInput = SemanticAssemblyTests.input(
        [
          map,
          generator,
          outer,
          entry,
          target,
          SemanticAssemblyTests.group(generator, [
            SemanticAssemblyTests.binding(entry, 'Entry', false),
          ]),
          SemanticAssemblyTests.group(outer, [
            SemanticAssemblyTests.binding(target, 'Target', false),
          ]),
        ],
        new Map([
          ['entry.code', SemanticAssemblyTests.ast('Entry', 'act 54.2.Target()\n')],
          ['target.code', SemanticAssemblyTests.ast('Target')],
        ]),
      )
      assert.deepEqual(input.analysis.edges, [])
      assert.equal(input.analysis.unresolved[0]?.reason, 'missing-target')
      expect((): readonly SemanticDevice[] => SemanticAssembly.assemble(input)).toThrow(
        'missing-target arena.map_/9: Target',
      )
    })

    test('空工程返回空结果，缺失源码报告原清单及绑定', (): void => {
      assert.deepEqual(SemanticAssembly.assemble(SemanticAssemblyTests.input([], new Map())), [])
      const carrier: LogicalCarrier = SemanticAssemblyTests.carrier(
        'arena',
        LogicalEntityKind.Map,
        'a'.repeat(32),
      )
      const device: LogicalDevice = SemanticAssemblyTests.device(carrier, 1, 54)
      const source: LogicalGuidAsset = SemanticAssemblyTests.source('missing', 'b'.repeat(32))
      const group: LogicalScriptGroup = SemanticAssemblyTests.group(device, [
        SemanticAssemblyTests.binding(source, 'Lost', false),
      ])
      const input: SemanticAssemblyInput = SemanticAssemblyTests.input(
        [carrier, device, group, source],
        new Map(),
      )
      assert.equal(input.analysis.table.diagnostics[0]?.kind, 'missing-source')
      expect((): readonly SemanticDevice[] => SemanticAssembly.assemble(input)).toThrow(
        'missing-source arena.map_/1/scripts/list.json [0] Lost',
      )
    })
  }

  private static roundtrip(device: SemanticDevice): void {
    const tree: ReturnType<typeof DeviceTsConverter.toTs> = DeviceTsConverter.toTs(
      device.context,
      device.conversionBasis,
    )
    const original: ReturnType<typeof TsViewPrinter.locate> = TsViewPrinter.locate(
      tree,
      TsViewPrinter.print(tree),
      device.context.scriptGroups.flatMap(
        (group: SemanticDevice['context']['scriptGroups'][number]): readonly string[] =>
          group.entries.map((entry: (typeof group.entries)[number]): string => entry.binding.name),
      ),
    )
    const text: string = original.text
    const edited: string = text + '\n'
    assert.deepEqual(
      DeviceTsConverter.fromTs(
        TsViewText.revise(original, edited, TsViewDiff.replace(text, edited)),
        device.conversionBasis,
        device.context,
      ),
      device.context,
    )
  }

  private static find(
    devices: readonly SemanticDevice[],
    declaration: LogicalDevice,
  ): SemanticDevice {
    return Option.getOrThrow(
      Option.fromNullishOr(
        devices.find((device: SemanticDevice): boolean => device.declaration === declaration),
      ),
    )
  }

  private static input(
    entities: readonly LogicalEntity[],
    asts: ReadonlyMap<string, LocalAst>,
  ): SemanticAssemblyInput {
    const root: LogicalRoot = new LogicalRoot(
      { primaryRelativePath: '.', files: [], directories: [{ relativePath: '.', entries: [] }] },
      Option.none(),
    )
    const snapshot: LogicalEntitySnapshot = new LogicalEntitySnapshot([root, ...entities], [])
    const platform: SdkPlatformData = SemanticAssemblyTests.platform
    return {
      entities: snapshot,
      platform,
      analysis: CallGraphBuilder.build({
        table: SymbolTableBuilder.build({
          entities: snapshot,
          asts,
          coreDeviceTypes: new Map([
            [LogicalEntityKind.Map, '0'],
            [LogicalEntityKind.Mech, '1'],
          ]),
        }),
        platformMethods: platform.methods.map(
          (method: SdkPlatformData['methods'][number]): PlatformCall => ({
            kind: method.kind,
            ownerType: method.ownerType,
            methodName: method.besName,
          }),
        ),
        callbackRules: [],
      }),
    }
  }

  private static ast(name: string, body: string = '', header: string = ''): LocalAst {
    return BescriptConverter.parse(`begincodeV2\nname:${name}\n${header}lines:\n${body}endcode\n`)
  }

  private static source(name: string, guid: string): LogicalGuidAsset {
    const relativePath: string = name + '.code'
    return new LogicalGuidAsset({
      kind: LogicalEntityKind.CodeRepositoryScript,
      primaryRelativePath: relativePath,
      parentId: 'root',
      guid,
      files: [
        { relativePath, revision: '1' },
        { relativePath: relativePath + '.guid', revision: '1' },
      ],
      directories: [],
    })
  }

  private static carrier(name: string, kind: LogicalCarrier['kind'], guid: string): LogicalCarrier {
    const relativePath: string = name + '.' + kind
    return new LogicalCarrier({
      kind,
      primaryRelativePath: relativePath,
      parentId: 'root',
      guid,
      files: [
        { relativePath, revision: '1' },
        { relativePath: relativePath + '.guid', revision: '1' },
      ],
      directories: [],
    })
  }

  private static device(
    carrier: LogicalCarrier,
    id: number,
    deviceType: number,
    mechFileGuid: Option.Option<string> = Option.none(),
  ): LogicalDevice {
    const relativePath: string = carrier.derivedDirectoryRelativePath + '/' + String(id)
    return new LogicalDevice({
      primaryRelativePath: relativePath,
      parentId: carrier.id,
      deviceId: id,
      deviceType,
      fields: { logicName: Option.none(), stickToBone: Option.none(), mechFileGuid },
      variables: Option.none(),
      files: [],
      directories: [{ relativePath, entries: [] }],
    })
  }

  private static group(
    device: LogicalDevice,
    entries: readonly LogicalScriptEntry[],
    eventName: Option.Option<string> = Option.none(),
  ): LogicalScriptGroup {
    const relativePath: string =
      device.primaryRelativePath +
      (Option.isSome(eventName) ? '/event_' + eventName.value : '/scripts')
    return new LogicalScriptGroup({
      primaryRelativePath: relativePath,
      parentId: device.id,
      entries,
      eventName,
      files: [],
      directories: [{ relativePath, entries: [] }],
    })
  }

  private static binding(
    source: LogicalGuidAsset,
    name: string,
    isPrivate: boolean,
  ): LogicalScriptEntry {
    return {
      name,
      origin: ScriptOrigin.Repository,
      guid: Option.some(source.guid),
      private: isPrivate,
      relativePath: Option.none(),
    }
  }
}
