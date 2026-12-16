import { DerivedViewPaths } from '../../../src/toolkit/project/DerivedViewPaths.ts'
import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import type { FileReference } from '../../../src/toolkit/project/FileEntities.ts'
import { TypeStorage } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import {
  AwaitMode,
  ConstantKind,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'

import assert from 'node:assert/strict'
import { Option } from 'effect'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolResultSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { ToolkitMcp } from '../../../src/mcp/ToolkitMcp.ts'
import { expect, test, vi, type MockInstance } from 'vitest'
import { readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import pino, { type Logger } from 'pino'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import type { WorkspaceEditResult } from '../../../src/toolkit/workspace/host/composition/WorkspaceUpdates.ts'
import type { ToolkitEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import {
  ReplaceTsViewRequest,
  type EditingCandidate,
} from '../../../src/toolkit/workspace/delivery/authoring/editing/Editing.ts'
import { TsViewEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import type { DeviceEntity } from '../../../src/toolkit/workspace/state/entities/formats/DeviceEntity.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../src/toolkit/script/language/format/device_context/DeviceContext.ts'
import { BescriptConverter } from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import { CanvasConverter } from '@quillkit/host/canvas'
import type {
  CallArgument,
  CallSignature,
  LocalAst,
  LocalAstNode,
} from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { DeviceMetadataSchema } from '../../../src/toolkit/script/language/format/device_context/DeviceMetadata.ts'
import {
  ScriptListSchema,
  type ScriptGroup,
} from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { GlobalVariableSchema } from '../../../src/toolkit/script/language/format/device_context/GlobalVariables.ts'
import type { PlatformMethod } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { ScriptEntity } from '../../../src/toolkit/workspace/state/entities/formats/ScriptEntity.ts'
import type { EncodedEntityFile } from '../../../src/toolkit/workspace/state/entities/formats/FormatEntity.ts'
import type { EntitySemanticSnapshot } from '../../../src/toolkit/workspace/state/entities/sources/EntityReadBaseline.ts'
import type { SemanticPlatformInput } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import type { EntityCandidate } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { SemanticAssembly } from '../../../src/toolkit/script/semantic/SemanticAssembly.ts'
import type { UnresolvedCall } from '../../../src/toolkit/script/analysis/CallGraph.ts'
import type {
  EntityFileDeclaration,
  LogicalEntitySnapshot,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import {
  LogicalScriptGroup,
  UpdateDeviceFields,
  UpdateScript,
  UpdateScriptList,
  UpdateVariables,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import {
  ChangePlan,
  DeviceChangePlanRequest,
  type ChangePlanInput,
  type ChangePlanResult,
} from '../../../src/toolkit/workspace/delivery/authoring/change_plan/ChangePlan.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'

/** @anchor semantic-read-input */
export class SemanticReadTests {
  private constructor() {}

  static {
    test('内联 Canvas 和 Curve、Bytes、Icon、Mesh 经 Host 的 TS 视图读写', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const deviceRelativePath: string = 'arena.map_/1'
        const scriptRelativePath: string = deviceRelativePath + '/scripts/Typed.code'
        const varsRelativePath: string = deviceRelativePath + '/vars.json'
        await workspace.write('broken.png', '不是图片')
        await workspace.write('broken.png.guid', 'b'.repeat(32))
        for (const directory of ['arena.map_', deviceRelativePath, deviceRelativePath + '/scripts'])
          await workspace.files.makeDirectory(directory)
        const canvasHtml: string =
          '<Canvas name="界面"><UILabel name="标题" text="旧值"></UILabel></Canvas>'
        /** @not-escape 固定原生脚本样本，内联 Canvas 的 BES 字节必须逐字保留。 */
        const original: string =
          'begincodeV2\nname:Typed\nlines:\n' +
          'Curve ease=fun create.curve(Curve 0,-1;0.5123456789,-1.234567890e-7;1,-0)\n' +
          'Curve empty=fun create.curve(Curve )\n' +
          'Bytes buffer=fun create.bytes(Bytes )\n' +
          'Icon image=fun create.icon(Icon icon_star)\n' +
          'Mesh model=fun map.getCustomMesh(String stored)\n' +
          'fun map.setCustomMesh(String stored:var model)\n' +
          'Canvas screen=fun create.testCanvas(Canvas canvas@1界面@3EAEAEQMABHR5cGUGB1VJTGFiZWwEbmFtZQYG5qCH6aKYBHRleHQGBuaXp+WAvA@3@3)\n' +
          'Canvas panel=fun create.canvas(Canvas ==hjson@1界面@1\n[{"type"@1"UILabel","name"@1"标题","text"@1"旧值"}]==)\n' +
          'endcode'
        const fixture: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Typed\nmainMap: ""\n'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          [deviceRelativePath + '/device.json', 'type:54'],
          [deviceRelativePath + '/scripts/list.json', '["Typed"]'],
          [scriptRelativePath, original],
          [varsRelativePath, '[{name: "saved", type: "Curve"}]'],
        ]
        for (const [relativePath, content] of fixture) await workspace.write(relativePath, content)
        const signatures: readonly (readonly [
          string,
          string,
          readonly VarTypeName[],
          Option.Option<VarTypeName>,
        ])[] = [
          ['create.curve', 'createCurve', [VarTypeName.Curve], Option.some(VarTypeName.Curve)],
          ['create.bytes', 'createBytes', [VarTypeName.Bytes], Option.some(VarTypeName.Bytes)],
          ['create.icon', 'createIcon', [VarTypeName.Icon], Option.some(VarTypeName.Icon)],
          ['create.canvas', 'createCanvas', [VarTypeName.Canvas], Option.some(VarTypeName.Canvas)],
          [
            'create.testCanvas',
            'createTestCanvas',
            [VarTypeName.Canvas],
            Option.some(VarTypeName.Canvas),
          ],
          [
            'map.getCustomMesh',
            'getCustomMesh',
            [VarTypeName.String],
            Option.some(VarTypeName.Mesh),
          ],
          [
            'map.setCustomMesh',
            'setCustomMesh',
            [VarTypeName.String, VarTypeName.Mesh],
            Option.none(),
          ],
        ]
        const methods: readonly PlatformMethod[] = signatures.map(
          ([besName, tsName, types, returnType]: (typeof signatures)[number]): PlatformMethod => ({
            kind: CallKind.Function,
            ownerType: Option.none(),
            besName,
            tsName,
            receiver: 'G',
            typeArguments: [],
            parameters: types.map(
              (typeName: VarTypeName): PlatformMethod['parameters'][number] => ({
                typeName,
                valueType: typeName,
                implicitString: false,
                constant:
                  typeName === VarTypeName.Canvas
                    ? ConstantKind.Canvas
                    : [VarTypeName.Mesh, VarTypeName.Bytes].includes(typeName)
                      ? ConstantKind.Empty
                      : ConstantKind.Value,
                enumName: Option.none(),
              }),
            ),
            argumentOrder: types.map((_type: VarTypeName, index: number): number => index),
            returnType,
            awaitMode: AwaitMode.Sync,
            advisory: Option.none(),
            requiresCollision: false,
          }),
        )
        const types: readonly VarTypeName[] = [
          VarTypeName.Curve,
          VarTypeName.Bytes,
          VarTypeName.Icon,
          VarTypeName.Mesh,
          VarTypeName.String,
          VarTypeName.Canvas,
        ]
        const sdk: SemanticPlatformInput = {
          revision: 'fixture-new-types:1',
          declaration: Option.none(),
          platform: {
            types: types.map(
              (name: VarTypeName): SemanticPlatformInput['platform']['types'][number] => ({
                name,
                tsName: 'Be' + name,
                bases: [],
                storage: TypeStorage.Value,
              }),
            ),
            methods,
            events: [],
            enums: [],
            collidable: new Map(),
          },
          coreDeviceTypes: new Map([[LogicalEntityKind.Map, '0']]),
          actionOwners: new Map(),
          callbackRules: [],
        }
        const application: Awaited<ReturnType<FileTestWorkspace['open']>> = await workspace.open(
          ViewMode.Memory,
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [
              {
                name: 'ToolkitAlibabaPuHuiTiMedium',
                revision: 'test',
                bytes: await readFile('res/fonts/Alibaba-Puhui_Medium.ttf'),
              },
            ],
          }),
          Option.some(sdk),
        )
        const service: WorkspaceModule = application.get(WorkspaceModule)
        try {
          const id: string = 'device:' + deviceRelativePath
          const view: TsViewEntity = service.views.readTs(id)
          const signal: AbortSignal = new AbortController().signal
          const point: string = '{ time: 0.5123456789, value: -1.234567890e-7 }'
          const unchanged: EditingCandidate = await service.editing.replace(
            new ReplaceTsViewRequest(view, view.text),
          )
          assert.equal(
            (
              await service.updates.commitEdit(
                (): Promise<EditingCandidate> => Promise.resolve(unchanged),
                Option.some(signal),
              )
            ).written,
            false,
          )
          for (const broken of [
            view.text.replace(point, '{ time: 0.5, value: 1 / 3 }'),
            view.text.replace(point, '{ time: 0.5, value: 1e99 }'),
            view.text.replace(point, '{ time: 0.5, time: 1 }'),
            view.text.replace('new BeBytes.Const()', 'new BeBytes.Const("bad")'),
          ]) {
            await assert.rejects(service.editing.replace(new ReplaceTsViewRequest(view, broken)))
          }
          const brokenImage: string =
            '<UIRawImage name="broken" size={[2,2,1]} fileGuid="' +
            'b'.repeat(32) +
            '"></UIRawImage>'
          const invalidCanvas: EditingCandidate = await service.editing.replace(
            new ReplaceTsViewRequest(
              view,
              view.text.replace('</Canvas>', brokenImage + '</Canvas>'),
            ),
          )
          await expect(
            service.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve(invalidCanvas),
              Option.some(signal),
            ),
          ).rejects.toThrow('Canvas 图片解码失败')
          assert.equal(
            await readFile(join(workspace.fullPath, scriptRelativePath), 'utf8'),
            original,
          )
          const edited: string = view.text
            .replace(point, '{ value: -3.125, time: 0.5123456789 }')
            .replace('new BeIcon.Const("icon_star")', 'new BeIcon.Const("icon_heart")')
            .replaceAll('text={"旧值"}', 'text={"新值"}')
            .replace(
              'saved: {} as BeCurve',
              'saved: {} as BeCurve,\n' +
                'bytes: {} as BeBytes,\n' +
                'icon: {} as BeIcon,\n' +
                'mesh: {} as BeMesh',
            )
            .replaceAll('new BeString.Const("stored")', 'new BeString.Const("updated")')
          const candidate: EditingCandidate = await service.editing.replace(
            new ReplaceTsViewRequest(view, edited),
          )
          assert.equal(
            await readFile(join(workspace.fullPath, scriptRelativePath), 'utf8'),
            original,
          )
          assert.equal(
            (
              await service.updates.commitEdit(
                (): Promise<EditingCandidate> => Promise.resolve(candidate),
                Option.some(signal),
              )
            ).written,
            true,
          )
          const bytes: Buffer = await readFile(join(workspace.fullPath, scriptRelativePath))
          const saved: string = bytes.toString('utf8')
          assert.deepEqual(bytes, Buffer.from(saved, 'utf8'))
          const parsed: LocalAst = BescriptConverter.parse(saved)
          assert.equal(parsed.version, 'v2')
          const calls: readonly LocalAstNode[] = parsed.nodes
          assert.deepEqual(
            calls.slice(0, 6).map((node: LocalAstNode): readonly [string, readonly string[]] => {
              const call: CallSignature = Option.getOrThrow(node.call)
              return [
                call.functionName,
                call.arguments.map((arg: CallArgument): string => arg.decodedText),
              ]
            }),
            [
              ['create.curve', ['0,-1;0.5123456789,-3.125;1,-0']],
              ['create.curve', ['']],
              ['create.bytes', ['']],
              ['create.icon', ['icon_heart']],
              ['map.getCustomMesh', ['updated']],
              ['map.setCustomMesh', ['updated', 'model']],
            ],
          )
          const inlineCanvases: string[] = calls.flatMap((node: LocalAstNode): string[] =>
            Option.isSome(node.call) &&
            ['create.canvas', 'create.testCanvas'].includes(node.call.value.functionName)
              ? node.call.value.arguments.map(
                  (argument: CallArgument): string => argument.decodedText,
                )
              : [],
          )
          const expectedInline: string = CanvasTsx.write(
            CanvasTsx.read(canvasHtml.replace('旧值', '新值')),
            Option.none(),
          )
          assert.deepEqual(
            inlineCanvases.map((canvas: string): string =>
              CanvasTsx.write(CanvasConverter.fromInline(canvas), Option.none()),
            ),
            [expectedInline, expectedInline],
          )
          assert.ok(inlineCanvases.some((canvas: string): boolean => canvas.startsWith('canvas:')))
          assert.ok(inlineCanvases.some((canvas: string): boolean => canvas.startsWith('==hjson:')))
          const variables: ReturnType<typeof GlobalVariableSchema.read> = GlobalVariableSchema.read(
            await readFile(join(workspace.fullPath, varsRelativePath), 'utf8'),
          )
          assert.deepEqual(
            variables.map((item: (typeof variables)[number]): VarTypeName => item.typeName),
            [VarTypeName.Curve, VarTypeName.Bytes, VarTypeName.Icon, VarTypeName.Mesh],
          )
        } finally {
          await application.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('共享仓库脚本按实际绑定验证，候选新引用的来源进入提交基准', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        for (const relativePath of [
          'arena.map_',
          'arena.map_/1',
          'arena.map_/2',
          'arena.map_/1/scripts',
          'arena.map_/2/scripts',
        ])
          await workspace.files.makeDirectory(relativePath)
        const sharedGuid: string = 'b'.repeat(32)
        const newGuid: string = 'c'.repeat(32)
        const newRelativePath: string = 'unused.code'
        const sharedRelativePath: string = 'shared.code'
        const shared: string = 'begincodeV2\nname:Shared\nlines:\nact 54.this.OnlyHere()\nendcode'
        const unused: string = 'begincodeV2\nname:Unused\nlines:\nendcode\n'
        const fixture: readonly (readonly [string, string])[] = [
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['setting.json', 'guid: project\nname: Arena\nmainMap: ""\n'],
          ['arena.map_/mech.json', 'list:["1-54","2-54"]'],
          ['arena.map_/1/device.json', 'type:54'],
          ['arena.map_/2/device.json', 'type:54'],
          [
            'arena.map_/1/scripts/list.json',
            JSON.stringify([{ name: 'Elsewhere', guid: sharedGuid }]),
          ],
          [
            'arena.map_/2/scripts/list.json',
            JSON.stringify([{ name: 'Run', guid: sharedGuid }, 'OnlyHere', 'OnlySecond']),
          ],
          ['arena.map_/2/scripts/OnlyHere.code', 'begincodeV2\nname:OnlyHere\nlines:\nendcode'],
          ['arena.map_/2/scripts/OnlySecond.code', 'begincodeV2\nname:OnlySecond\nlines:\nendcode'],
          [sharedRelativePath, shared],
          [sharedRelativePath + '.guid', sharedGuid],
          [newRelativePath, unused],
          [newRelativePath + '.guid', newGuid],
        ]
        for (const [relativePath, content] of fixture) await workspace.write(relativePath, content)
        const sdk: SemanticPlatformInput = {
          revision: 'fixture-sdk:1',
          declaration: Option.none(),
          platform: {
            types: [],
            methods: [],
            events: [],
            enums: [],
            collidable: new Map(),
          },
          coreDeviceTypes: new Map([[LogicalEntityKind.Map, '0']]),
          actionOwners: new Map(),
          callbackRules: [],
        }
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(sdk),
        )
        try {
          const application: Awaited<ReturnType<FileTestWorkspace['open']>> = await workspace.open(
            ViewMode.Memory,
            Option.none(),
            Option.some(sdk),
          )
          const service: WorkspaceModule = application.get(WorkspaceModule)
          const view: TsViewEntity = service.views.readTs('device:arena.map_/2')
          const updated: string = view.text.replace(
            'Act.self<Device_anonymous_2>(this).OnlyHere();',
            'Act.self<Device_anonymous_2>(this).OnlySecond();',
          )
          assert.notEqual(updated, view.text)
          const before: number = workspace.writtenBytes()
          const candidate: EditingCandidate = await service.editing.replace(
            new ReplaceTsViewRequest(view, updated),
          )
          expect(candidate.diagnosticChanges.added).toMatchObject([
            {
              relativePath: sharedRelativePath,
              line: Option.some(1),
              message: 'OnlySecond: missing-method',
            },
          ])
          assert.equal(workspace.writtenBytes(), before)
          assert.equal(await readFile(join(workspace.fullPath, sharedRelativePath), 'utf8'), shared)
          await application.close()
          const client: Client = new Client({ name: 'patch-diagnostics', version: '1.0.0' })
          const server: ReturnType<typeof ToolkitMcp.create> = ToolkitMcp.create(host)
          const [outgoing, incoming]: ReturnType<typeof InMemoryTransport.createLinkedPair> =
            InMemoryTransport.createLinkedPair()
          try {
            await server.connect(incoming)
            await client.connect(outgoing)
            const fragment: string = Option.getOrThrow(
              Option.fromUndefinedOr(
                view.text
                  .split('\n')
                  .find(
                    (line: string): boolean =>
                      line.includes('Act.self') && line.includes('OnlyHere'),
                  ),
              ),
            ).trim()
            const args: { view_path: string; old_string: string } = {
              view_path: 'views/arena.map_/2.ts',
              old_string: fragment,
            }
            const editedFragment: string = fragment.replace('OnlyHere', 'OnlySecond')
            const patched: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({
                name: 'patch_mech_view',
                arguments: { ...args, new_string: editedFragment },
              }),
            )
            assert.equal(patched.isError, undefined, JSON.stringify(patched.content))
            assert.deepEqual(patched.structuredContent, {
              other_changed_file_count: 1,
              other_diagnostic_change_count: 2,
            })
            assert.equal(
              await readFile(join(workspace.fullPath, sharedRelativePath), 'utf8'),
              shared.replace('OnlyHere', 'OnlySecond'),
            )
            const fixed: CallToolResult = CallToolResultSchema.parse(
              await client.callTool({
                name: 'patch_mech_view',
                arguments: { ...args, old_string: editedFragment, new_string: '' },
              }),
            )
            assert.equal(fixed.isError, undefined, JSON.stringify(fixed))
            assert.deepEqual(fixed.structuredContent, {
              other_changed_file_count: 1,
              other_diagnostic_change_count: 1,
            })
            assert.deepEqual(fixed.content, [])
            assert.equal(
              await readFile(join(workspace.fullPath, sharedRelativePath), 'utf8'),
              shared.replace('act 54.this.OnlyHere()\n', ''),
            )
          } finally {
            await client.close()
            await server.close()
          }
        } finally {
          await host.close()
        }
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.some(sdk),
          )
          const source: EntitySemanticSnapshot = entities.publishedSemanticSnapshot()
          assert.ok(
            !source.baseline.files.some(
              (file: EntityFileDeclaration): boolean => file.relativePath === newRelativePath,
            ),
          )
          const group: LogicalScriptGroup = source.entities
            .entity('script-group:arena.map_/1/scripts')
            .require(LogicalScriptGroup)
          const binding: LogicalScriptGroup['entries'][number] = Option.getOrThrow(
            Option.fromNullishOr(group.entries[0]),
          )
          const candidate: EntityCandidate = entities.prepareOperations(
            source.entities,
            'arena.map_/1',
            [
              new UpdateScriptList('script-group:arena.map_/1/scripts', [
                { ...binding, guid: Option.some(newGuid) },
              ]),
            ],
            source.baseline,
          )
          const analysis: Awaited<ReturnType<ProjectEntities['analyzeCandidate']>> =
            entities.analyzeCandidate(candidate)
          assert.ok(
            analysis.analysis.table.methods.some(
              (method: (typeof analysis.analysis.table.methods)[number]): boolean =>
                method.bindingName === 'Elsewhere' &&
                Option.isSome(method.analysis) &&
                method.analysis.value.sourceRelativePath === newRelativePath,
            ),
          )
          assert.ok(
            candidate.readBaseline.files.some(
              (file: EntityFileDeclaration): boolean => file.relativePath === newRelativePath,
            ),
          )
          await workspace.write(newRelativePath, unused + '\n')
          await entities.refresh([newRelativePath])
          await assert.rejects(entities.commit(candidate), { code: 'baseline-conflict' })
          const current: EntitySemanticSnapshot = entities.publishedSemanticSnapshot()
          const id: string = 'code-repo-script:' + sharedRelativePath
          const revision: EntityCandidate = entities.prepareOperations(
            current.entities,
            sharedRelativePath,
            [new UpdateScript(id, shared.replace('OnlyHere', 'OnlySecond'))],
            current.baseline,
          )
          const planned: ReturnType<ProjectEntities['analyzeCandidate']> =
            entities.analyzeCandidate(revision)
          const write: ProjectFiles['write'] = workspace.files.write.bind(workspace.files)
          const external: string = shared.replace('OnlyHere', 'External')
          const overwrite: MockInstance<ProjectFiles['write']> = vi
            .spyOn(workspace.files, 'write')
            .mockImplementationOnce(
              async (...args: Parameters<ProjectFiles['write']>): Promise<string> => {
                const written: string = await write(...args)
                await workspace.write(sharedRelativePath, external)
                return written
              },
            )
          try {
            await entities.commit(revision)
          } finally {
            overwrite.mockRestore()
          }
          const actual: EntitySemanticSnapshot = entities.publishedSemanticSnapshot()
          assert.equal(
            await readFile(join(workspace.fullPath, sharedRelativePath), 'utf8'),
            external,
          )
          assert.deepEqual(
            actual.analysis.unresolved.map(({ call }: UnresolvedCall): string => call.functionName),
            ['External', 'External'],
          )
          assert.notEqual(actual.analysis.table.methods, planned.analysis.table.methods)
          assert.equal(entities.publishedSemanticSnapshot().analysis, actual.analysis)
        })()
        assert.equal(
          await readFile(join(workspace.fullPath, 'arena.map_/1/scripts/list.json'), 'utf8'),
          JSON.stringify([{ name: 'Elsewhere', guid: sharedGuid }]),
        )
      } finally {
        await workspace.close()
      }
    })

    test('从实际绑定和 SDK 修订读取语义，并由 Host 维护落盘 TS 与内存位置', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        for (const relativePath of [
          'arena.map_',
          'arena.map_/1',
          'arena.map_/2',
          'arena.map_/1/scripts',
          'arena.map_/2/scripts',
        ])
          await workspace.files.makeDirectory(relativePath)
        const guid: string = 'b'.repeat(32)
        const listRelativePath: string = 'arena.map_/2/scripts/list.json'
        const fixture: readonly (readonly [string, string])[] = [
          ['arena.map', 'carrier'],
          ['setting.json', 'guid: project\nname: Arena\nmainMap: ""\n'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54","2-54"]'],
          ['arena.map_/1/device.json', 'type:54'],
          ['arena.map_/2/device.json', 'type:54'],
          ['arena.map_/1/scripts/list.json', '["Invoke"]'],
          [
            'arena.map_/1/scripts/Invoke.code',
            'begincodeV2\nname:Invoke\nlines:\nact 54.2.Run()\nendcode',
          ],
          [
            listRelativePath,
            JSON.stringify([
              { name: 'Run', guid },
              { name: 'Copy', guid, private: true },
            ]),
          ],
          ['target.code', '\uFEFFbegincodeV2\nname:Target\nlines:\nendcode'],
          ['target.code.guid', '\uFEFF' + guid],
          ['unrelated.code', 'bad format'],
          ['unrelated.code.guid', 'c'.repeat(32)],
        ]
        for (const [relativePath, content] of fixture) await workspace.write(relativePath, content)
        const ownerTypes: readonly Option.Option<string>[] = [
          Option.none(),
          Option.some('0'),
          Option.some('54'),
          Option.some('2000'),
        ]
        const sdk: SemanticPlatformInput = {
          revision: 'fixture-sdk:1',
          declaration: Option.none(),
          platform: {
            types: [],
            methods: ownerTypes.map((ownerType: Option.Option<string>): PlatformMethod => ({
              kind: Option.isSome(ownerType) ? CallKind.Action : CallKind.Function,
              ownerType,
              besName: 'PlatformCall',
              tsName: 'PlatformCall',
              receiver: 'G',
              typeArguments: [],
              parameters: [],
              argumentOrder: [],
              returnType: Option.none(),
              awaitMode: AwaitMode.Sync,
              advisory: Option.none(),
              requiresCollision: false,
            })),
            events: [],
            enums: [],
            collidable: new Map(),
          },
          coreDeviceTypes: new Map([[LogicalEntityKind.Map, '0']]),
          actionOwners: new Map([
            ['0', ['0']],
            ['54', ['54']],
            ['2000', ['2000']],
          ]),
          callbackRules: [],
        }
        await (async (): Promise<void> => {
          await using entities: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.some(sdk),
          )
          const current: LogicalEntitySnapshot = entities.logicalSnapshot()
          const before: number = workspace.writtenBytes()
          const view: EntitySemanticSnapshot = entities.publishedSemanticSnapshot()
          assert.equal(workspace.writtenBytes(), before)
          assert.equal(view.entities, current)
          assert.equal(view.analysis.edges[0]?.call.functionName, 'Run')
          assert.deepEqual(view.analysis.unresolved, [])
          const target: EntitySemanticSnapshot['devices'][number] = Option.getOrThrow(
            Option.fromNullishOr(
              view.devices.find(
                (item: EntitySemanticSnapshot['devices'][number]): boolean =>
                  item.declaration.deviceId === 2,
              ),
            ),
          )
          assert.equal(
            target.context.scriptGroups[0]?.entries[0]?.ast,
            target.context.scriptGroups[0]?.entries[1]?.ast,
          )
          assert.equal(target.context.scriptGroups[0]?.entries[1]?.binding.isPrivate, true)
          const reused: EntitySemanticSnapshot = entities.publishedSemanticSnapshot()
          assert.equal(reused, view)
          const [script]: readonly ScriptEntity[] = entities.scripts(current, [
            'code-repo-script:target.code',
          ])
          assert.ok(script instanceof ScriptEntity)
          const targetGroup: ScriptGroup<DeviceFunction> = Option.getOrThrow(
            Option.fromUndefinedOr(target.context.scriptGroups[0]),
          )
          const firstBinding: DeviceFunction = Option.getOrThrow(
            Option.fromUndefinedOr(targetGroup.entries[0]),
          )
          assert.equal(script.ast, firstBinding.ast)
          const repeated: readonly ScriptEntity[] = entities.scripts(current, [script.id])
          assert.equal(repeated[0], script)
          assert.deepEqual(script.encode(), [
            {
              fileRelativePath: 'target.code',
              bytes: new TextEncoder().encode('begincodeV2\nname:Target\nlines:\nendcode'),
            },
            { fileRelativePath: 'target.code.guid', bytes: new TextEncoder().encode(guid) },
          ])
          const edited: ScriptEntity = new ScriptEntity(
            script.id,
            script.sourceRelativePath,
            script.baseline,
            { ...script.ast, header: { ...script.ast.header, name: 'Revised' } },
            script.originals,
          )
          assert.deepEqual(edited.encode(), [
            {
              fileRelativePath: 'target.code',
              bytes: new TextEncoder().encode('begincodeV2\nname:Revised\nlines:\nendcode'),
            },
            { fileRelativePath: 'target.code.guid', bytes: new TextEncoder().encode(guid) },
          ])
          const reads: MockInstance<typeof workspace.platform.read> = vi.spyOn(
            workspace.platform,
            'read',
          )
          const device: DeviceEntity = entities.device('device:arena.map_/2')
          assert.deepEqual(reads.mock.calls, [])
          assert.equal(device.declaration, target.declaration)
          assert.equal(device.context, target.context)
          assert.equal(device.conversionBasis, target.conversionBasis)
          assert.deepEqual(device.baseline, view.baseline)
          assert.deepEqual(device.conversionBasis.methods, sdk.platform.methods.slice(0, 3))
          assert.deepEqual(
            device.originals.map((file: FileReference): [string, string] => [
              file.fileRelativePath,
              new TextDecoder().decode(file.copyBytes()),
            ]),
            [
              ['arena.map_/2/device.json', 'type:54'],
              [
                listRelativePath,
                fixture.find(
                  ([path]: readonly [string, string]): boolean => path === listRelativePath,
                )?.[1],
              ],
              ['target.code', 'begincodeV2\nname:Target\nlines:\nendcode'],
              ['target.code.guid', guid],
            ],
          )
          const originalTexts: ReadonlyMap<string, string> = new Map(
            device.originals.map((file: FileReference): [string, string] => [
              file.fileRelativePath,
              new TextDecoder().decode(file.copyBytes()),
            ]),
          )
          const unchangedTexts: ReadonlyMap<string, string> = new Map(
            device
              .encode()
              .map((file: EncodedEntityFile): [string, string] => [
                file.fileRelativePath,
                new TextDecoder('utf-8', { ignoreBOM: true }).decode(file.bytes),
              ]),
          )
          assert.deepEqual(unchangedTexts, originalTexts)
          const group: BescriptDeviceContext['scriptGroups'][number] = Option.getOrThrow(
            Option.fromNullishOr(device.context.scriptGroups[0]),
          )
          const [run, copy]: readonly DeviceFunction[] = group.entries
          assert.ok(run !== undefined && copy !== undefined)
          const editedRun: DeviceFunction = {
            ...run,
            ast: { ...run.ast, header: { ...run.ast.header, name: 'Revised' } },
          }
          const context: BescriptDeviceContext = {
            ...device.context,
            metadata: { ...device.context.metadata, logicName: Option.some('目标') },
            globalVariables: [
              { name: 'count', typeName: VarTypeName.Long, comment: Option.none() },
            ],
            scriptGroups: [{ ...group, entries: [copy, editedRun] }],
          }
          const updated: DeviceEntity = device.withContext(context)
          const texts: ReadonlyMap<string, string> = new Map(
            updated
              .encode()
              .map((file: EncodedEntityFile): [string, string] => [
                file.fileRelativePath,
                new TextDecoder('utf-8', { ignoreBOM: true }).decode(file.bytes),
              ]),
          )
          assert.equal(texts.size, originalTexts.size + 1)
          assert.equal(
            BescriptConverter.parse(
              Option.getOrThrow(Option.fromNullishOr(texts.get('target.code'))),
            ).header.name,
            'Revised',
          )
          assert.equal(texts.get('target.code.guid'), guid)
          assert.equal(
            Option.getOrThrow(
              DeviceMetadataSchema.read(
                Option.getOrThrow(Option.fromNullishOr(texts.get('arena.map_/2/device.json'))),
              ).logicName,
            ),
            '目标',
          )
          assert.deepEqual(
            ScriptListSchema.read({
              directoryName: 'scripts',
              listText: Option.getOrThrow(Option.fromNullishOr(texts.get(listRelativePath))),
            }).entries,
            [
              {
                origin: ScriptOrigin.Repository,
                name: 'Copy',
                guid: Option.some(guid),
                isPrivate: true,
              },
              {
                origin: ScriptOrigin.Repository,
                name: 'Run',
                guid: Option.some(guid),
                isPrivate: false,
              },
            ],
          )
          assert.equal(copy.binding.sourceRelativePath, 'target.code')
          assert.equal(run.binding.sourceRelativePath, 'target.code')
          assert.deepEqual(
            GlobalVariableSchema.read(
              Option.getOrThrow(Option.fromNullishOr(texts.get('arena.map_/2/vars.json'))),
            ),
            context.globalVariables,
          )
          assert.equal(updated.baseline, device.baseline)
          const planInput: ChangePlanInput = {
            snapshot: view.entities,
            baseline: view.baseline,
            analysis: view.analysis,
            request: new DeviceChangePlanRequest(device, updated),
          }
          const plan: ChangePlanResult = ChangePlan.plan(planInput)
          assert.deepEqual(plan.operations, [
            new UpdateDeviceFields(device.id, updated.declaration.fields),
            new UpdateVariables(device.id, updated.declaration.variables),
            new UpdateScript(
              'code-repo-script:target.code',
              'begincodeV2\nname:Revised\nlines:\nendcode',
            ),
            new UpdateScriptList('script-group:arena.map_/2/scripts', [
              {
                name: 'Copy',
                origin: ScriptOrigin.Repository,
                guid: Option.some(guid),
                private: true,
                relativePath: Option.none(),
              },
              {
                name: 'Run',
                origin: ScriptOrigin.Repository,
                guid: Option.some(guid),
                private: false,
                relativePath: Option.none(),
              },
            ]),
          ])
          assert.equal(plan.baseline, view.baseline)
          assert.deepEqual(plan.diagnostics, [])
          const candidate: EntityCandidate = entities.prepareOperations(
            view.entities,
            device.sourceRelativePath,
            plan.operations,
            plan.baseline,
          )
          const candidateDevices: ReturnType<typeof SemanticAssembly.assemble> =
            SemanticAssembly.assemble(entities.analyzeCandidate(candidate))
          const candidateDevice: (typeof candidateDevices)[number] = Option.getOrThrow(
            Option.fromUndefinedOr(
              candidateDevices.find(
                (item: (typeof candidateDevices)[number]): boolean =>
                  item.declaration.id === device.id,
              ),
            ),
          )
          const candidateGroup: BescriptDeviceContext['scriptGroups'][number] = Option.getOrThrow(
            Option.fromUndefinedOr(candidateDevice.context.scriptGroups[0]),
          )
          assert.deepEqual(
            candidateGroup.entries.map(
              ({ binding, ast }: DeviceFunction): readonly [string, boolean, string] => [
                binding.name,
                binding.isPrivate,
                ast.header.name,
              ],
            ),
            [
              ['Copy', true, 'Revised'],
              ['Run', false, 'Revised'],
            ],
          )
          assert.deepEqual(candidateDevice.context.globalVariables, context.globalVariables)
          assert.deepEqual(candidate.readBaseline.fixedInputs, view.baseline.fixedInputs)
          assert.deepEqual(candidate.readBaseline.fixedInputs, [
            { name: 'sdk', revision: sdk.revision },
          ])
          assert.equal(workspace.writtenBytes(), before)
          expect((): readonly EncodedEntityFile[] =>
            device
              .withContext({
                ...context,
                scriptGroups: [
                  {
                    ...group,
                    entries: [
                      editedRun,
                      {
                        ...copy,
                        ast: { ...copy.ast, header: { ...copy.ast.header, name: 'Other' } },
                      },
                    ],
                  },
                ],
              })
              .encode(),
          ).toThrow('同一脚本来源有不同编辑结果: target.code')
          assert.deepEqual(view.baseline.fixedInputs, [{ name: 'sdk', revision: 'fixture-sdk:1' }])
          assert.deepEqual(
            view.baseline.files
              .map((file: EntityFileDeclaration): string => file.relativePath)
              .sort(),
            [
              'arena.map.guid',
              'arena.map_/1/device.json',
              'arena.map_/1/scripts/Invoke.code',
              'arena.map_/1/scripts/list.json',
              'arena.map_/2/device.json',
              listRelativePath,
              'arena.map_/mech.json',
              'target.code',
              'target.code.guid',
            ],
          )
          await workspace.write('unrelated.code', 'still outside the references')
          await using versioned: ProjectEntities = await ProjectEntities.make(
            workspace.files,
            Option.some({ ...sdk, revision: 'fixture-sdk:2' }),
          )
          const version: EntitySemanticSnapshot = versioned.publishedSemanticSnapshot()
          assert.deepEqual(version.baseline.files, view.baseline.files)
          assert.deepEqual(version.baseline.fixedInputs, [
            { name: 'sdk', revision: 'fixture-sdk:2' },
          ])
          await workspace.write(listRelativePath, JSON.stringify([{ name: 'Run', guid }]))
          assert.deepEqual(entities.publishedSemanticSnapshot().baseline, view.baseline)
          assert.deepEqual(entities.device('device:arena.map_/2').baseline, device.baseline)
          await entities.refresh([listRelativePath])
          await assert.rejects(entities.commit(candidate), { code: 'baseline-conflict' })
          const refreshed: EntitySemanticSnapshot = entities.publishedSemanticSnapshot()
          assert.notEqual(refreshed, view)
          assert.equal(refreshed.analysis.table.methods.length, 2)
          await workspace.files.makeDirectory('arena.map_/2/event_Start')
          assert.equal(entities.publishedSemanticSnapshot(), refreshed)
          await entities.refresh(['arena.map_/2/event_Start'])
          assert.notEqual(entities.publishedSemanticSnapshot(), refreshed)
        })()
        await workspace.files.removeDirectory('arena.map_/2/event_Start')
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(sdk),
        )
        try {
          const view: Awaited<ReturnType<Host['readView']>> = await host.readView(
            DerivedViewPaths.ts('arena.map_/1'),
            new AbortController().signal,
            Option.none(),
          )
          assert.ok(view instanceof TsViewEntity)
          assert.equal(view.viewRelativePath, 'temp/quillkit/views/arena.map_/1.ts')
          assert.deepEqual(view.baseline.fixedInputs, [{ name: 'sdk', revision: 'fixture-sdk:1' }])
          assert.ok(
            view.lineMap.some(
              (entry: TsViewEntity['lineMap'][number]): boolean =>
                Option.isSome(entry.source) &&
                entry.source.value.scriptRelativePath === 'arena.map_/1/scripts/Invoke.code' &&
                view.text.slice(entry.view.start, entry.view.end) ===
                  'Act.byId<arena.Device_anonymous_2>(2).Run();',
            ),
          )
        } finally {
          await host.close()
        }
        const derivedRelativePath: string = 'temp/quillkit/views/arena.map_'
        const bodyRelativePath: string = derivedRelativePath + '/1.ts'
        const indexRelativePath: string = bodyRelativePath + '.d.ts'
        const logs: string[] = []
        const logger: Logger = pino(
          { level: 'error' },
          {
            write(message: string): void {
              logs.push(message)
            },
          },
        )
        const filesHost: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          logger,
          Option.some(sdk),
        )
        const bodyFullPath: string = join(workspace.fullPath, bodyRelativePath)
        const indexFullPath: string = join(workspace.fullPath, indexRelativePath)
        const carrierIndexRelativePath: string = 'arena.map_/mech.json'
        let stage: string = '初始读取'
        try {
          const original: Awaited<ReturnType<Host['readView']>> = await filesHost.readView(
            DerivedViewPaths.ts('arena.map_/1'),
            new AbortController().signal,
            Option.none(),
          )
          assert.ok(original instanceof TsViewEntity)
          const call: string = 'Act.byId<arena.Device_anonymous_2>(2).Run();'
          const scriptRelativePath: string = 'arena.map_/1/scripts/Invoke.code'
          const scriptFullPath: string = join(workspace.fullPath, scriptRelativePath)
          const sourceBefore: Buffer = await readFile(scriptFullPath)
          const result: WorkspaceEditResult = await filesHost.patchView(
            bodyRelativePath,
            (view: Awaited<ReturnType<Host['readView']>>): Promise<string> =>
              Promise.resolve(view.text.replace(call, call + '\n' + call)),
            new AbortController().signal,
            '更新磁盘模式的脚本视图',
          )
          assert.equal(result.written, true)
          assert.ok(result.reread.updatedEntityIds.includes('inline-script:' + scriptRelativePath))
          const originalScript: string = sourceBefore.toString('utf8')
          const command: string = 'act 54.2.Run()\n'
          const twice: string = originalScript.replace(command, command.repeat(2))
          const thrice: string = originalScript.replace(command, command.repeat(3))
          assert.equal(await readFile(scriptFullPath, 'utf8'), twice)
          await vi.waitFor(
            async (): Promise<void> => {
              const delivered: Awaited<ReturnType<Host['readView']>> = await filesHost.readView(
                DerivedViewPaths.ts('arena.map_/1'),
                new AbortController().signal,
                Option.none(),
              )
              assert.ok(delivered instanceof TsViewEntity)
              assert.equal(await readFile(bodyFullPath, 'utf8'), delivered.text, logs.join('\n'))
            },
            { timeout: 3000 },
          )
          const body: string = await readFile(bodyFullPath, 'utf8')
          await assert.rejects(stat(indexFullPath), { code: 'ENOENT' })
          stage = '覆盖派生正文'
          await workspace.write(bodyRelativePath, 'edited derived text')
          await vi.waitFor(
            async (): Promise<void> => {
              assert.equal((await stat(bodyFullPath)).size, Buffer.byteLength(body))
            },
            { timeout: 15_000 },
          )
          assert.equal(await readFile(bodyFullPath, 'utf8'), body)
          stage = '清理多余索引'
          await workspace.write(indexRelativePath, '已移除的派生文件')
          await vi.waitFor(
            (): Promise<void> => assert.rejects(stat(indexFullPath), { code: 'ENOENT' }),
            { timeout: 3000 },
          )
          stage = '删除并恢复目录'
          await rm(join(workspace.fullPath, derivedRelativePath), { recursive: true })
          await vi.waitFor(
            async (): Promise<void> => {
              assert.equal((await stat(bodyFullPath)).size, Buffer.byteLength(body))
              assert.equal(
                (
                  await filesHost.readView(
                    DerivedViewPaths.ts('arena.map_/1'),
                    new AbortController().signal,
                    Option.none(),
                  )
                ).text,
                body,
              )
              await assert.rejects(stat(indexFullPath), { code: 'ENOENT' })
            },
            { timeout: 15_000 },
          )
          assert.equal(await readFile(bodyFullPath, 'utf8'), body)
          stage = '模拟发布失败'
          const publishError: Error = new Error('派生视图写入失败')
          let failPublication: boolean = false
          const write: ProjectFiles['write'] = Option.getOrThrow(
            Option.fromUndefinedOr(
              Object.getOwnPropertyDescriptors(ProjectFiles.prototype).write.value,
            ),
          )
          const publish: MockInstance<ProjectFiles['write']> = vi
            .spyOn(ProjectFiles.prototype, 'write')
            .mockImplementation(function (
              this: ProjectFiles,
              ...args: Parameters<ProjectFiles['write']>
            ): ReturnType<ProjectFiles['write']> {
              return failPublication && args[0] === bodyRelativePath
                ? Promise.reject(publishError)
                : write.apply(this, args)
            })
          try {
            await assert.rejects(
              filesHost.patchView(
                bodyRelativePath,
                async (view: ToolkitEntity): Promise<string> => {
                  failPublication = true
                  return Promise.resolve(view.text.replace(call, call + '\n' + call))
                },
                new AbortController().signal,
                'patch_mech_view',
              ),
              publishError,
            )
            assert.equal(await readFile(scriptFullPath, 'utf8'), thrice)
            assert.equal(await readFile(bodyFullPath, 'utf8'), body)
            assert.notEqual(
              (
                await filesHost.readView(
                  DerivedViewPaths.ts('arena.map_/1'),
                  new AbortController().signal,
                  Option.none(),
                )
              ).text,
              body,
            )
          } finally {
            publish.mockRestore()
          }
          stage = '恢复发布'
          await workspace.write(bodyRelativePath, '待纠偏')
          await vi.waitFor(
            async (): Promise<void> => {
              const recovered: Awaited<ReturnType<Host['readView']>> = await filesHost.readView(
                DerivedViewPaths.ts('arena.map_/1'),
                new AbortController().signal,
                Option.none(),
              )
              assert.ok(recovered instanceof TsViewEntity)
              assert.notEqual(recovered.text, body)
              assert.equal(await readFile(bodyFullPath, 'utf8'), recovered.text)
            },
            { timeout: 15_000 },
          )
          stage = '提交有效正文'
          const committed: WorkspaceEditResult = await filesHost.patchView(
            bodyRelativePath,
            (): Promise<string> => Promise.resolve(body),
            new AbortController().signal,
            'patch_mech_view',
          )
          assert.equal(committed.written, true)
          assert.ok(committed.reread.sourceChanged)
          assert.equal(
            (
              await filesHost.readView(
                DerivedViewPaths.ts('arena.map_/1'),
                new AbortController().signal,
                Option.none(),
              )
            ).text,
            body,
          )
          assert.equal(await readFile(scriptFullPath, 'utf8'), twice)
        } catch (cause: unknown) {
          throw new Error(stage + '\n' + logs.join('\n'), { cause })
        } finally {
          await filesHost.close()
        }
        const supportRelativePath: string = 'temp/quillkit/support.d.ts'
        await workspace.write(supportRelativePath, 'export {}')
        await workspace.write(carrierIndexRelativePath, 'invalid carrier index')
        const malformed: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          logger,
          Option.some(sdk),
        )
        try {
          await assert.rejects(stat(bodyFullPath), { code: 'ENOENT' })
        } finally {
          await malformed.close()
        }
        await workspace.write(carrierIndexRelativePath, 'list:["2-54"]')
        const restarted: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          logger,
          Option.some(sdk),
        )
        try {
          await assert.rejects(stat(bodyFullPath), { code: 'ENOENT' })
          await assert.rejects(stat(indexFullPath), { code: 'ENOENT' })
          await assert.rejects(stat(join(workspace.fullPath, supportRelativePath)), {
            code: 'ENOENT',
          })
          await workspace.write(carrierIndexRelativePath, 'list:[]')
          await vi.waitFor(
            async (): Promise<void> => {
              await assert.rejects(stat(join(workspace.fullPath, derivedRelativePath, '2.ts')), {
                code: 'ENOENT',
              })
              await assert.rejects(
                stat(join(workspace.fullPath, derivedRelativePath, '2.ts.d.ts')),
                { code: 'ENOENT' },
              )
            },
            { timeout: 3000 },
          )
        } finally {
          await restarted.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}
