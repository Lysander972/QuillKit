import type { MockInstance } from 'vitest'
import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import { mkdir, readFile } from 'node:fs/promises'

import { dirname, join, relative } from 'node:path'
import { performance } from 'node:perf_hooks'
import { Option } from 'effect'
import pino from 'pino'
import { expect, test, vi } from 'vitest'
import ts from 'typescript'
import { HjsonDocument } from '../../../src/toolkit/foundation/hjson/HjsonDocument.ts'
import {
  CarrierBinary,
  type CarrierBinaryNode,
} from '../../../src/toolkit/project/CarrierBinary.ts'
import { GuidMetadataParser } from '../../../src/toolkit/project/FileEntities.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'
import {
  CarrierKind,
  CarrierStructure,
  type CarrierStructureSources,
} from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierNodeRead } from '../../../src/toolkit/project/CarrierFields.ts'
import { LogicalCarrier, type LogicalEntity } from '../../../src/toolkit/project/LogicalEntities.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'

import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import type { ToolkitEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import { SdkDocument } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { BescriptConverter } from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import type { LocalAstNode } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { ToolkitMcp } from '../../../src/mcp/ToolkitMcp.ts'

export class CarrierViewsTest {
  static {
    test('载体视图并发读取独立零件并保留索引顺序', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const ids: number[] = Array.from(
          { length: 128 },
          (_: unknown, index: number): number => index * 2 + 1,
        )
        const source: CarrierStructureSources = CarrierStructure.create(
          CarrierTs.read(
            `export default { kind: "mech", name: "ship", children: [${ids.map((id: number): string => `{ kind: "device", id: ${String(id)}, type: 54, fields: {} }`).join(',')}] }`,
          ),
        )
        await mkdir(join(workspace.fullPath, 'ship.mech_'))
        await workspace.write('ship.mech', source.bytes)
        await workspace.write('ship.mech.guid', 'a'.repeat(32))
        await workspace.write('ship.mech_/mech.json', source.index)
        for (const [id, fields] of source.devices) {
          await mkdir(join(workspace.fullPath, 'ship.mech_', String(id)))
          await workspace.write(`ship.mech_/${String(id)}/device.json`, fields)
        }
        const read: MockInstance<typeof workspace.platform.read> = vi.spyOn(
          workspace.platform,
          'read',
        )
        const samples: number[] = await (async (): Promise<number[]> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.none(),
          )
          const snapshot: Awaited<ReturnType<ProjectEntities['logicalSnapshot']>> =
            entities.logicalSnapshot()
          const carrier: LogicalCarrier = Option.getOrThrow(
            Option.fromUndefinedOr(
              snapshot.entities.find(
                (entity: LogicalEntity): boolean => entity instanceof LogicalCarrier,
              ),
            ),
          ).require(LogicalCarrier)
          read.mockClear()
          const times: number[] = []
          for (let sample: number = 0; sample < 7; sample++) {
            const started: number = performance.now()
            const view: Awaited<ReturnType<ProjectEntities['carrierView']>> = entities.carrierView(
              snapshot,
              carrier,
            )
            times.push(Math.round(performance.now() - started))
            expect(CarrierTs.read(view.text)).toEqual(
              CarrierStructure.decode(CarrierKind.Mech, 'ship', source).view,
            )
          }
          return times
        })()
        expect(samples).toHaveLength(7)
        expect(read.mock.calls).toHaveLength(0)
      } finally {
        await workspace.close()
      }
    })

    test('刷新发布载体结构及方法索引，产生器定义经机械 TS 跳到核心零件', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: project\nname: Arena\nmainMap: ""')
        const mechGuid: string = 'c'.repeat(32)
        const fixtures: readonly [string, string, string][] = [
          [
            'arena.map',
            'a'.repeat(32),
            `export default {
            kind: "map", name: "arena", settings: { groundType: 4 }, children: [
              { kind: "device", id: 0, type: 0, fields: {} },
              { kind: "device", id: 1, type: 1110, fields: { ext: { mechFileGUID: "${mechGuid}" } } },
              { kind: "device", id: 2, type: 1110, fields: {} }
            ]
          }`,
          ],
          [
            'units/ship.mech',
            mechGuid,
            `export default { kind: "mech", name: "ship", children: [
              { kind: "device", id: 0, type: 1, fields: {} },
              { kind: "device", id: 2, type: 54, fields: {} }
            ] }`,
          ],
        ]
        for (const [relativePath, guid, declaration] of fixtures) {
          await mkdir(join(workspace.fullPath, dirname(relativePath)), { recursive: true })
          await mkdir(join(workspace.fullPath, relativePath + '_'), { recursive: true })
          const source: CarrierStructureSources = CarrierStructure.create(
            CarrierTs.read(declaration),
          )
          await workspace.write(relativePath, source.bytes)
          await workspace.write(relativePath + '.guid', guid)
          await workspace.write(relativePath + '_/mech.json', source.index)
          if (Option.isSome(source.map))
            await workspace.write(relativePath + '_/map.json', source.map.value)
          for (const [id, fields] of source.devices) {
            const deviceRelativePath: string = relativePath + '_/' + String(id)
            await mkdir(join(workspace.fullPath, deviceRelativePath, 'scripts'), {
              recursive: true,
            })
            await workspace.write(deviceRelativePath + '/device.json', fields)
          }
        }
        await workspace.write('units/ship.mech_/0/scripts/list.json', '["Steer","CorePrivate"]')
        await workspace.write(
          'units/ship.mech_/0/scripts/Steer.code',
          'begincodeV2\nname:Steer\nlines:\nendcode',
        )
        await workspace.write(
          'units/ship.mech_/0/scripts/CorePrivate.code',
          'begincodeV2\nname:CorePrivate\nprivate:1\nlines:\nendcode',
        )
        await workspace.write('units/ship.mech_/2/scripts/list.json', '["Turn","RotorPrivate"]')
        await workspace.write(
          'units/ship.mech_/2/scripts/Turn.code',
          'begincodeV2\nname:Turn\nlines:\nendcode',
        )
        await workspace.write(
          'units/ship.mech_/2/scripts/RotorPrivate.code',
          'begincodeV2\nname:RotorPrivate\nprivate:1\nlines:\nendcode',
        )
        await workspace.write('arena.map_/0/scripts/list.json', '["MapLogic","Initialize"]')
        await workspace.write(
          'arena.map_/0/scripts/MapLogic.code',
          'begincodeV2\nname:MapLogic\nlines:\nendcode',
        )
        await workspace.write(
          'arena.map_/0/scripts/Initialize.code',
          'begincodeV2\nname:Initialize\nparams:Long value\nlines:\nendcode',
        )
        await workspace.write('arena.map_/1/scripts/list.json', '["Drive"]')
        await workspace.write(
          'arena.map_/1/scripts/Drive.code',
          'begincodeV2\nname:Drive\nlines:\nact 1.this.Steer()\nendcode',
        )
        await workspace.write('arena.map_/2/scripts/list.json', '["Virtual","Own"]')
        await workspace.write(
          'arena.map_/2/scripts/Virtual.code',
          'begincodeV2\nname:Virtual\nlines:\nact 1.this.Own()\nendcode',
        )
        await workspace.write(
          'arena.map_/2/scripts/Own.code',
          'begincodeV2\nname:Own\nlines:\nendcode',
        )
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const signal: AbortSignal = new AbortController().signal
          const mapViewRelativePath: string = 'temp/quillkit/views/arena.map.ts'
          await host.patchView(
            mapViewRelativePath,
            (view: ToolkitEntity): Promise<string> =>
              Promise.resolve(view.text.replace('"groundType": 4', '"groundType": 2')),
            signal,
            'patch_mech_view',
          )
          const mapFullPath: string = join(workspace.fullPath, mapViewRelativePath)
          const mapCoreFullPath: string = join(
            workspace.fullPath,
            'temp/quillkit/views/arena.map_/0.ts',
          )
          const mechFullPath: string = join(
            workspace.fullPath,
            'temp/quillkit/views/units/ship.mech.ts',
          )
          const generatorRelativePath: string = 'temp/quillkit/views/arena.map_/1.ts'
          const generatorFullPath: string = join(workspace.fullPath, generatorRelativePath)
          const virtualFullPath: string = join(
            workspace.fullPath,
            'temp/quillkit/views/arena.map_/2.ts',
          )
          const coreFullPath: string = join(
            workspace.fullPath,
            'temp/quillkit/views/units/ship.mech_/0.ts',
          )
          const rotorFullPath: string = join(
            workspace.fullPath,
            'temp/quillkit/views/units/ship.mech_/2.ts',
          )
          const rotorAct: string = 'Act.byId<units.ship.Device_anonymous_2>(2)'
          const driveRelativePath: string = 'arena.map_/1/scripts/Drive.code'
          const result: Awaited<ReturnType<Host['patchView']>> = await host.patchView(
            generatorRelativePath,
            (view: ToolkitEntity): Promise<string> =>
              Promise.resolve(
                view.text.replace(
                  'Steer();',
                  'Steer();\nAct.self<Device_anonymous_1_VirtualCore>(this).CorePrivate();\n' +
                    rotorAct +
                    '.Turn();',
                ),
              ),
            signal,
            'patch_mech_view',
          )
          expect(result.written).toBe(true)
          expect(result.reread.sourceChanged).toBe(true)
          const drive: string = await readFile(join(workspace.fullPath, driveRelativePath), 'utf8')
          expect(
            BescriptConverter.parse(drive).nodes.map((node: LocalAstNode): readonly string[] => {
              const action: Option.Option.Value<LocalAstNode['call']> = Option.getOrThrow(node.call)
              return [
                Option.getOrThrow(action.ownerType),
                Option.getOrThrow(action.ownerName),
                action.functionName,
              ]
            }),
          ).toEqual([
            ['1', 'this', 'Steer'],
            ['1', 'this', 'CorePrivate'],
            ['54', '2', 'Turn'],
          ])
          await expect(
            host.patchView(
              generatorRelativePath,
              (view: ToolkitEntity): Promise<string> =>
                Promise.resolve(view.text.replace('.Turn();', '.RotorPrivate();')),
              signal,
              'patch_mech_view',
            ),
          ).rejects.toThrow('不能跨零件调用私有脚本')
          expect(await readFile(join(workspace.fullPath, driveRelativePath), 'utf8')).toBe(drive)
          const logicFullPath: string = join(
            workspace.fullPath,
            'temp/quillkit/bescript_reference/custom-logic.d.ts',
          )
          const probeRelativePath: string = 'temp/quillkit/views/method-index.ts'
          const probeFullPath: string = join(workspace.fullPath, probeRelativePath)
          const probe: string = [
            'declare const mapKind: arena.Kind;',
            'declare const mechKind: units.ship.Kind;',
            'const map: "map" = mapKind;',
            'const mech: "mech" = mechKind;',
            'declare const mapCore: arena.Device_anonymous_0;',
            'declare const mechCore: units.ship.Device_anonymous_0;',
            'declare const rotor: units.ship.Device_anonymous_2;',
            'declare const generator: arena.Device_anonymous_1;',
            'declare const value: BeScriptArgument<BeLong>;',
            'mapCore.MapLogic();',
            'const initialized: void = mapCore.Initialize(value);',
            'mechCore.Steer();',
            'rotor.Turn();',
            '// @ts-expect-error 方法索引保留必填参数。',
            'mapCore.Initialize();',
            '// @ts-expect-error 真实核心的私有方法仅在其作用域可见。',
            'mechCore.CorePrivate();',
            '// @ts-expect-error 地图外部只看到产生器固有动作。',
            'generator.Drive();',
            '// @ts-expect-error 地图公开接口直接位于载体命名空间。',
            'type MapMethods = arena.MapDeviceMethods;',
            '// @ts-expect-error 地图类型只由 Kind 声明。',
            'type MapStructure = arena.MapStructure;',
            '// @ts-expect-error 机械公开接口直接位于载体命名空间。',
            'type MechMethods = units.ship.MechDeviceMethods;',
            '// @ts-expect-error 机械类型只由 Kind 声明。',
            'type MechStructure = units.ship.MechStructure;',
          ].join('\n')
          await workspace.write(probeRelativePath, probe)
          const contents: string[] = await Promise.all(
            [mapFullPath, mechFullPath, generatorFullPath, virtualFullPath].map(
              (fullPath: string): Promise<string> => readFile(fullPath, 'utf8'),
            ),
          )
          const map: string = Option.getOrThrow(Option.fromUndefinedOr(contents[0]))
          const mech: string = Option.getOrThrow(Option.fromUndefinedOr(contents[1]))
          const generator: string = Option.getOrThrow(Option.fromUndefinedOr(contents[2]))
          const virtual: string = Option.getOrThrow(Option.fromUndefinedOr(contents[3]))
          expect(CarrierTs.read(map)).toMatchObject({
            name: 'arena',
            settings: Option.some(new Map([['groundType', 2]])),
            children: [{ id: 0 }, { id: 1 }, { id: 2 }],
          })
          expect(CarrierTs.read(mech)).toMatchObject({
            name: 'ship',
            children: [
              { id: 0, type: 1 },
              { id: 2, type: 54 },
            ],
          })
          const configFullPath: string = join(workspace.fullPath, 'temp/quillkit/tsconfig.json')
          const config: ts.ParsedCommandLine = Option.getOrThrow(
            Option.fromUndefinedOr(
              ts.getParsedCommandLineOfConfigFile(
                configFullPath,
                {},
                {
                  ...ts.sys,
                  onUnRecoverableConfigFileDiagnostic: (diagnostic: ts.Diagnostic): never => {
                    throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
                  },
                },
              ),
            ),
          )
          const canvasTypesRelativePath: string = 'temp/quillkit/bescript_reference/canvas.ts'
          const indexProgram: ts.Program = ts.createProgram(
            [logicFullPath, join(workspace.fullPath, canvasTypesRelativePath), probeFullPath],
            config.options,
          )
          expect(
            indexProgram
              .getSourceFiles()
              .map((file: ts.SourceFile): string =>
                relative(workspace.fullPath, file.fileName).replaceAll('\\', '/'),
              ),
          ).toEqual([
            'temp/quillkit/bescript_reference/palette.d.ts',
            'temp/quillkit/bescript_reference/sdk.ts',
            'temp/quillkit/bescript_reference/custom-logic.d.ts',
            canvasTypesRelativePath,
            probeRelativePath,
          ])
          expect(
            ts
              .getPreEmitDiagnostics(indexProgram)
              .map((diagnostic: ts.Diagnostic): string =>
                ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
              ),
          ).toEqual([])
          const service: ts.LanguageService = ts.createLanguageService({
            fileExists: (fileName: string): boolean => ts.sys.fileExists(fileName),
            readFile: (fileName: string): ReturnType<ts.System['readFile']> =>
              ts.sys.readFile(fileName),
            directoryExists: (directoryName: string): boolean =>
              ts.sys.directoryExists(directoryName),
            getCurrentDirectory: (): string => ts.sys.getCurrentDirectory(),
            getScriptFileNames: (): string[] => config.fileNames,
            getScriptVersion: (): string => '0',
            getScriptSnapshot: (
              fileName: string,
            ): ReturnType<ts.LanguageServiceHost['getScriptSnapshot']> =>
              Option.getOrUndefined(
                Option.map(
                  Option.fromUndefinedOr(ts.sys.readFile(fileName)),
                  ts.ScriptSnapshot.fromString,
                ),
              ),
            getCompilationSettings: (): ts.CompilerOptions => config.options,
            getDefaultLibFileName: (options: ts.CompilerOptions): string =>
              ts.getDefaultLibFilePath(options),
          })
          try {
            for (const fullPath of [
              mapFullPath,
              mechFullPath,
              generatorFullPath,
              virtualFullPath,
              coreFullPath,
              rotorFullPath,
              mapCoreFullPath,
              logicFullPath,
              probeFullPath,
            ]) {
              const diagnostics: readonly ts.Diagnostic[] = [
                ...service.getSyntacticDiagnostics(fullPath),
                ...service.getSemanticDiagnostics(fullPath),
              ]
              expect(
                diagnostics.map((diagnostic: ts.Diagnostic): string =>
                  ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
                ),
                fullPath,
              ).toEqual([])
            }
            CarrierViewsTest.definition(
              service,
              mechFullPath,
              mech,
              'Device_anonymous_0',
              coreFullPath,
            )
            CarrierViewsTest.definition(
              service,
              mapFullPath,
              map,
              'Device_anonymous_1',
              generatorFullPath,
            )
            CarrierViewsTest.definition(
              service,
              generatorFullPath,
              generator,
              '../units/ship.mech.ts',
              mechFullPath,
            )
            CarrierViewsTest.definition(
              service,
              generatorFullPath,
              generator,
              'CarrierCore',
              mechFullPath,
            )
            CarrierViewsTest.definition(
              service,
              generatorFullPath,
              generator,
              'Steer',
              coreFullPath,
            )
            CarrierViewsTest.definition(
              service,
              generatorFullPath,
              generator,
              'CorePrivate',
              coreFullPath,
            )
            CarrierViewsTest.definition(
              service,
              generatorFullPath,
              generator,
              'Turn',
              rotorFullPath,
            )
            CarrierViewsTest.definition(service, virtualFullPath, virtual, 'Own', virtualFullPath)
            CarrierViewsTest.definition(service, probeFullPath, probe, 'MapLogic', logicFullPath)
            CarrierViewsTest.definition(service, probeFullPath, probe, 'Steer', logicFullPath)
            const shell: ts.SourceFile = Option.getOrThrow(
              Option.fromUndefinedOr(service.getProgram()?.getSourceFile(generatorFullPath)),
            )
            const module: ts.ModuleDeclaration = Option.getOrThrow(
              Option.fromUndefinedOr(shell.statements.find(ts.isModuleDeclaration)),
            )
            expect(
              module.body !== undefined &&
                ts.isModuleBlock(module.body) &&
                module.body.statements
                  .filter(ts.isClassDeclaration)
                  .map((entry: ts.ClassDeclaration): readonly string[] =>
                    entry.members
                      .filter(ts.isPropertyDeclaration)
                      .map((property: ts.PropertyDeclaration): string =>
                        property.name.getText(shell),
                      ),
                  ),
            ).toEqual([['__concreteBrand'], ['__concreteBrand', 'Drive']])
          } finally {
            service.dispose()
          }
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
    test('机械改名同步原生名称并保留 GUID 和零件', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: project\nname: Arena\nmainMap: ""')
        const sidecars: readonly (readonly [string, Buffer])[] = [
          ['terrain.webp', Buffer.from([17, 93, 5])],
          ['terrain.webp.guid', Buffer.from('b'.repeat(32))],
          ['voxel.bin', Buffer.from([11, 12])],
          ['voxel.bin.guid', Buffer.from('c'.repeat(32))],
          ['plants.bin', Buffer.from([21, 22])],
          ['plants.bin.guid', Buffer.from('d'.repeat(32))],
        ]
        for (const [suffix, bytes] of sidecars) await workspace.write('arena.' + suffix, bytes)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const signal: AbortSignal = new AbortController().signal
          await host.writeView(
            'temp/quillkit/views/ship.mech.ts',
            'export default {kind:"mech",name:"ship",children:[{kind:"device",id:0,type:1,fields:{pos:[0,0,0]}}]}',
            signal,
            'patch_mech_view',
          )
          const guid: Buffer = await readFile(join(workspace.fullPath, 'ship.mech.guid'))
          const mapViewRelativePath: string = 'temp/quillkit/views/arena.map.ts'
          await host.writeView(
            mapViewRelativePath,
            `export default {kind:"map",name:"arena",settings:{groundType:4},children:[
              {kind:"device",id:1,type:1110,fields:{pos:[0,0,0],ext:{mechFileGUID:"${GuidMetadataParser.parse(guid.toString('utf8'))}"}}}
            ]}`,
            signal,
            'patch_mech_view',
          )
          await host.patchView(
            'temp/quillkit/views/ship.mech.ts',
            (view: ToolkitEntity): Promise<string> =>
              Promise.resolve(view.text.replace('"name": "ship"', '"name": "boat"')),
            signal,
            'patch_mech_view',
          )
          expect(await readFile(join(workspace.fullPath, 'boat.mech.guid'))).toEqual(guid)
          expect(
            CarrierBinary.read(await readFile(join(workspace.fullPath, 'boat.mech'))).name,
          ).toBe('boat')
          expect(
            HjsonDocument.parse(
              await readFile(join(workspace.fullPath, 'boat.mech_/0/device.json'), 'utf8'),
            ),
          ).toEqual({ type: 1, pos: [0, 0, 0] })
          await expect(readFile(join(workspace.fullPath, 'ship.mech'))).rejects.toMatchObject({
            code: 'ENOENT',
          })
          const mechViewRelativePath: string = 'temp/quillkit/views/boat.mech.ts'
          await expect(
            host.patchView(
              mechViewRelativePath,
              (): Promise<string> => Promise.resolve(''),
              signal,
              'patch_mech_view',
            ),
          ).rejects.toThrow('机械仍被零件引用')
          expect(await readFile(join(workspace.fullPath, 'boat.mech.guid'))).toEqual(guid)
          await host.patchView(
            mapViewRelativePath,
            (view: ToolkitEntity): Promise<string> =>
              Promise.resolve(view.text.replace('"name": "arena"', '"name": "scene"')),
            signal,
            'patch_mech_view',
          )
          for (const [suffix, bytes] of sidecars)
            expect(await readFile(join(workspace.fullPath, 'scene.' + suffix))).toEqual(bytes)
          await host.patchView(
            'temp/quillkit/views/scene.map.ts',
            (): Promise<string> => Promise.resolve(''),
            signal,
            'patch_mech_view',
          )
          for (const [suffix] of sidecars)
            await expect(
              readFile(join(workspace.fullPath, 'scene.' + suffix)),
            ).rejects.toMatchObject({ code: 'ENOENT' })
          await host.patchView(
            mechViewRelativePath,
            (): Promise<string> => Promise.resolve(''),
            signal,
            'patch_mech_view',
          )
          await expect(readFile(join(workspace.fullPath, 'boat.mech'))).rejects.toMatchObject({
            code: 'ENOENT',
          })
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('入口地图删除失败后保留原生文件及地形 GUID', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = '8'.repeat(32)
        const settings: string = 'guid: project\nname: Arena\nmainMap: ' + JSON.stringify(guid)
        const map: CarrierStructureSources = CarrierStructure.create(
          CarrierTs.read(
            'export default {kind:"map",name:"arena",settings:{groundType:4},children:[]}',
          ),
        )
        const inputs: readonly (readonly [string, Buffer])[] = [
          ['setting.json', Buffer.from(settings)],
          ['arena.map', Buffer.from(map.bytes)],
          ['arena.map.guid', Buffer.from(guid)],
          ['arena.map_/mech.json', Buffer.from(map.index)],
          ['arena.map_/map.json', Buffer.from(Option.getOrThrow(map.map))],
          ['arena.terrain.webp', Buffer.from([17, 93, 5])],
          ['arena.terrain.webp.guid', Buffer.from('b'.repeat(32))],
        ]
        await mkdir(join(workspace.fullPath, 'arena.map_'))
        for (const [relativePath, value] of inputs) await workspace.write(relativePath, value)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          await expect(
            host.patchView(
              'temp/quillkit/views/arena.map.ts',
              (): Promise<string> => Promise.resolve(''),
              new AbortController().signal,
              'patch_mech_view',
            ),
          ).rejects.toThrow('入口地图仍在使用')
          for (const [relativePath, value] of inputs)
            expect(await readFile(join(workspace.fullPath, relativePath))).toEqual(value)
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('地图结构视图创建、修改并删除实际载体', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: project\nname: Arena\nmainMap: ""')
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const signal: AbortSignal = new AbortController().signal
          const relativePath: string = 'temp/quillkit/views/arena.map.ts'
          const source: string = `export default {
        kind: "map", name: "arena", settings: { groundType: 4 }, children: [
          { kind: "device", id: 0, type: 0, fields: { pos: [0, 0, 0] } }
        ]
      } as const`
          await host.writeView(relativePath, source, signal, 'patch_mech_view')
          expect(
            CarrierTs.read((await host.readView(relativePath, signal, Option.none())).text),
          ).toMatchObject({
            kind: 'map',
            settings: Option.some(new Map([['groundType', 4]])),
            children: [{ id: 0, type: 0 }],
          })
          const changed: string = `export default {
        kind: "map", name: "arena", settings: { groundType: 2 }, children: [
          { kind: "device", id: 1, type: 0, fields: { pos: [0, 2, 0] } }
        ]
      } as const`
          const server: ReturnType<typeof ToolkitMcp.create> = ToolkitMcp.create(host)
          const client: Client = new Client({ name: 'carrier-patch', version: '1.0.0' })
          const [outgoing, incoming]: ReturnType<typeof InMemoryTransport.createLinkedPair> =
            InMemoryTransport.createLinkedPair()
          try {
            await server.connect(incoming)
            await client.connect(outgoing)
            const result: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({
                name: 'patch_mech_view',
                arguments: {
                  view_path: 'views/arena.map.ts',
                  old_string: (await host.readView(relativePath, signal, Option.none())).text,
                  new_string: changed,
                },
              }),
            )
            expect(result.isError).toBeUndefined()
            expect(result.structuredContent?.changed_relative_paths).toEqual(
              expect.arrayContaining([
                'arena.map',
                'arena.map_/mech.json',
                'arena.map_/1/device.json',
              ]),
            )
          } finally {
            await client.close()
            await server.close()
          }
          const root: ReturnType<typeof CarrierBinary.read> = CarrierBinary.read(
            await readFile(join(workspace.fullPath, 'arena.map')),
          )
          expect(CarrierNodeRead.int(CarrierNodeRead.child(root, 'setting'), 'groundType')).toBe(2)
          expect(
            HjsonDocument.parse(
              await readFile(join(workspace.fullPath, 'arena.map_/mech.json'), 'utf8'),
            ),
          ).toMatchObject({ list: ['1-0'] })
          const mech: CarrierBinaryNode = Option.getOrThrow(
            Option.fromUndefinedOr(CarrierNodeRead.child(root, 'mech').children[0]),
          )
          expect(
            mech.children.map((device: CarrierBinaryNode): number =>
              CarrierNodeRead.int(device, 'index'),
            ),
          ).toEqual([1])
          expect(
            HjsonDocument.parse(
              await readFile(join(workspace.fullPath, 'arena.map_/1/device.json'), 'utf8'),
            ),
          ).toEqual({ type: 0, pos: [0, 2, 0] })
          await expect(
            readFile(join(workspace.fullPath, 'arena.map_/0/device.json')),
          ).rejects.toMatchObject({ code: 'ENOENT' })
          await host.patchView(
            relativePath,
            (): Promise<string> => Promise.resolve(''),
            signal,
            'patch_mech_view',
          )
          await expect(readFile(join(workspace.fullPath, 'arena.map'))).rejects.toMatchObject({
            code: 'ENOENT',
          })
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }

  private static definition(
    service: ts.LanguageService,
    sourceFullPath: string,
    text: string,
    symbol: string,
    expectedFullPath: string,
  ): void {
    const position: number = text.indexOf(symbol)
    expect(position, symbol).toBeGreaterThanOrEqual(0)
    const definitions: readonly ts.DefinitionInfo[] = Option.getOrThrow(
      Option.fromUndefinedOr(service.getDefinitionAtPosition(sourceFullPath, position + 1)),
    )
    expect(
      definitions.map((entry: ts.DefinitionInfo): string => entry.fileName.replaceAll('\\', '/')),
    ).toContain(expectedFullPath.replaceAll('\\', '/'))
  }
}
