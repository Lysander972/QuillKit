import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { Option } from 'effect'
import {
  SymbolTableBuilder,
  type SymbolMethod,
} from '../../../src/toolkit/script/analysis/SymbolTable.ts'
import {
  CallGraphBuilder,
  type CallGraph,
  type CallbackRule,
  type PlatformCall,
} from '../../../src/toolkit/script/analysis/CallGraph.ts'
import {
  LogicalRoot,
  LogicalDirectory,
  LogicalCarrier,
  LogicalDevice,
  LogicalScriptGroup,
  LogicalGuidAsset,
  LogicalEntitySnapshot,
  type LogicalEntity,
  type LogicalScriptEntry,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { BescriptConverter } from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import type { LocalAst } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import type { GlobalVariable } from '../../../src/toolkit/script/language/format/device_context/GlobalVariables.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../src/toolkit/script/language/format/device_context/DeviceContext.ts'
import type { ScriptLintInput } from '../../../src/toolkit/script/lint/LintContracts.ts'
import {
  type ScriptGroup,
  ScriptGroupKind,
} from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import {
  ConversionBasis,
  type PlatformType,
  type PlatformMethod,
  type PlatformEnum,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'

interface DeviceScripts {
  readonly asts: readonly LocalAst[]
  readonly globals: readonly GlobalVariable[]
}

interface FixtureDeviceMetadata {
  readonly deviceType: number
  readonly logicName: string
}

interface LintPlatform {
  readonly types: readonly PlatformType[]
  readonly methods: readonly PlatformMethod[]
  readonly enums: readonly PlatformEnum[]
}

export class LintScriptFixture {
  private constructor() {}

  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} BEScript 文件、正文或本地 AST 无效。
   */
  public static parse(name: string, body: string = '', header: string = ''): LocalAst {
    return BescriptConverter.parse(
      'begincodeV2\nname:' + name + '\n' + header + 'lines:\n' + body + 'endcode\n',
    )
  }
}

export class LintFixture {
  private constructor() {}

  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<string, object>} 夹具实体、调用图或转换基座无效。
   */
  public static inputs(
    devices: readonly DeviceScripts[],
    platformMethods: readonly PlatformCall[] = [],
    callbackRules: readonly CallbackRule[] = [],
    platform: LintPlatform = {
      types: [],
      methods: [],
      enums: [],
    },
    metadataById: ReadonlyMap<number, FixtureDeviceMetadata> = new Map(),
  ): readonly ScriptLintInput[] {
    const root: LogicalRoot = new LogicalRoot(
      { primaryRelativePath: '.', files: [], directories: [{ relativePath: '.', entries: [] }] },
      Option.none(),
    )
    const carrier: LogicalCarrier = new LogicalCarrier({
      kind: LogicalEntityKind.Mech,
      primaryRelativePath: '测试.mech',
      parentId: root.id,
      guid: 'a'.repeat(32),
      files: [
        { relativePath: '测试.mech', revision: '1' },
        { relativePath: '测试.mech.guid', revision: '1' },
      ],
      directories: [{ relativePath: '测试.mech_', entries: [] }],
    })
    const directory: LogicalDirectory = new LogicalDirectory({
      primaryRelativePath: '源码',
      parentId: root.id,
      files: [],
      directories: [{ relativePath: '源码', entries: [] }],
    })
    const entities: LogicalEntity[] = [root, carrier, directory]
    const sources: Map<LocalAst, LogicalGuidAsset> = new Map()
    const asts: Map<string, LocalAst> = new Map()
    const contexts: Map<string, BescriptDeviceContext> = new Map()
    for (const [id, scripts] of devices.entries()) {
      for (const ast of scripts.asts) {
        if (sources.has(ast)) continue
        const relativePath: string = '源码/' + String(sources.size) + '.code'
        const source: LogicalGuidAsset = new LogicalGuidAsset({
          kind: LogicalEntityKind.CodeRepositoryScript,
          primaryRelativePath: relativePath,
          parentId: directory.id,
          guid: String(sources.size + 1).padStart(32, '0'),
          files: [
            { relativePath, revision: '1' },
            { relativePath: relativePath + '.guid', revision: '1' },
          ],
          directories: [],
        })
        sources.set(ast, source)
        asts.set(relativePath, ast)
        entities.push(source)
      }
      const metadata: FixtureDeviceMetadata = Option.getOrElse(
        Option.fromUndefinedOr(metadataById.get(id)),
        (): FixtureDeviceMetadata => ({ deviceType: 54, logicName: '零件' + String(id) }),
      )
      const context: BescriptDeviceContext = {
        metadata: {
          deviceType: metadata.deviceType,
          logicName: Option.some(metadata.logicName),
          mechFileGuid: Option.none(),
          stickToBone: Option.none(),
        },
        globalVariables: scripts.globals,
        scriptGroups: [
          {
            kind: ScriptGroupKind.Custom,
            eventName: Option.none(),
            entries: scripts.asts.map((ast: LocalAst): DeviceFunction => {
              const source: LogicalGuidAsset = Option.getOrThrow(
                Option.fromUndefinedOr(sources.get(ast)),
              )
              return {
                binding: {
                  origin: ScriptOrigin.Repository,
                  name: ast.header.name,
                  guid: Option.some(source.guid),
                  isPrivate: false,
                  sourceRelativePath: source.primaryRelativePath,
                },
                ast,
              }
            }),
          },
        ],
      }
      const relativePath: string = '测试.mech_/' + String(id)
      const device: LogicalDevice = new LogicalDevice({
        primaryRelativePath: relativePath,
        parentId: carrier.id,
        deviceId: id,
        deviceType: metadata.deviceType,
        fields: context.metadata,
        variables: Option.some(scripts.globals),
        files: [],
        directories: [{ relativePath, entries: [] }],
      })
      const group: LogicalScriptGroup = new LogicalScriptGroup({
        primaryRelativePath: relativePath + '/scripts',
        parentId: device.id,
        entries: context.scriptGroups
          .flatMap((item: ScriptGroup<DeviceFunction>): readonly DeviceFunction[] => item.entries)
          .map((item: DeviceFunction): LogicalScriptEntry => ({
            name: item.binding.name,
            origin: item.binding.origin,
            guid: item.binding.guid,
            private: false,
            relativePath: Option.none<string>(),
          })),
        eventName: Option.none(),
        files: [],
        directories: [{ relativePath: relativePath + '/scripts', entries: [] }],
      })
      entities.push(device, group)
      contexts.set(device.id, context)
    }
    const analysis: CallGraph = CallGraphBuilder.build({
      table: SymbolTableBuilder.build({
        entities: new LogicalEntitySnapshot(entities, []),
        asts,
        coreDeviceTypes: new Map([[LogicalEntityKind.Mech, '54']]),
      }),
      platformMethods,
      callbackRules,
    })
    return analysis.table.methods.map(
      /**
       * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<string, object>} 转换基座或方法分析无效。
       */
      (method: SymbolMethod): ScriptLintInput => ({
        methodKey: method.key,
        ast: Option.getOrThrow(method.analysis).ast,
        context: Option.getOrThrow(Option.fromNullishOr(contexts.get(method.deviceKey))),
        analysis,
        collidableDevices: new Set<string>(),
        resourceFilenames: new Set<string>(),
        basis: ConversionBasis.create({
          ...platform,
          identity: {
            deviceRelativePath: '测试.mech_/0',
            namespaceName: '测试',
            scope: carrier.id,
            id: '0',
            className: 'CoreDevice',
            baseClassName: 'CoreDevice',
            collidable: false,
            internalCore: Option.none(),
          },
          targets: [],
          events: [],
          canvasReferences: [],
          imageSlices: [],
        }),
      }),
    )
  }
}
