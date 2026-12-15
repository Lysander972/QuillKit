import { CarrierStructure } from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'
import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import { firstValueFrom } from 'rxjs'
import { CanvasAssetRequestKind } from '../../../src/toolkit/assets/delivery/candidate_lifecycle/tasks/AssetTaskContracts.ts'
import { CompressionTable } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { TypeStorage } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { AwaitMode } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ToolkitMcp } from '../../../src/mcp/ToolkitMcp.ts'
import { ScriptListSchema } from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join, posix, resolve } from 'node:path'
import { expect, test, vi, type MockInstance } from 'vitest'
import { Readable } from 'node:stream'
import { setImmediate } from 'node:timers/promises'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import { AssetCandidates } from '../../../src/toolkit/assets/delivery/candidate_lifecycle/candidates/AssetCandidates.ts'
import type {
  AssetProvider,
  GenerationJob,
  GenerationOutput,
} from '../../../src/toolkit/assets/remote/generation/GenerationContracts.ts'
import type {
  AssetCandidate,
  AssetResource,
  AssetTaskStatus,
} from '../../../src/toolkit/assets/delivery/candidate_lifecycle/tasks/AssetTaskContracts.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import pino from 'pino'
import { Option, Result } from 'effect'
import type { InvocationRecord } from '../../../src/toolkit/workspace/host/composition/invocations/InvocationRecords.ts'

import { CanvasConverter } from '@quillkit/host/canvas'
import { StringVar, Vector3Var, type CanvasNode } from '../../../src/toolkit/canvas/CanvasValues.ts'
import type {
  EditingRequest,
  EditingCandidate,
} from '../../../src/toolkit/workspace/delivery/authoring/editing/Editing.ts'
import {
  ReplaceTsViewRequest,
  ReplaceCanvasViewRequest,
} from '../../../src/toolkit/workspace/delivery/authoring/editing/Editing.ts'

import {
  TsViewEntity,
  CanvasViewEntity,
} from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { RenameRefactorRequest } from '../../../src/toolkit/workspace/delivery/authoring/change_plan/RefactorRequest.ts'
import type { SemanticPlatformInput } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'

import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { RenameScope } from '../../../src/toolkit/workspace/delivery/authoring/change_plan/RefactorRequest.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import { AssetCapability } from '../../../src/toolkit/assets/remote/config/AssetGenerationConfig.ts'

/**
 * @anchor editing-service-contract
 * @anchor editing-request-contract
 * @anchor host-editing-dispatch
 */
export class EditingTest {
  private constructor() {}

  static {
    test('编辑拒绝缺少 SDK 或源实体的请求，保留请求及工程内容', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const workspaceFullPath: string = workspace.fullPath
      try {
        const files: ProjectFiles = workspace.files
        const originalSettings: string = 'guid: editing\nname: 原始\nmainMap: ""'
        await writeFile(join(workspaceFullPath, 'setting.json'), originalSettings, 'utf8')
        const settingsGuid: string = 'a'.repeat(32)
        await writeFile(join(workspaceFullPath, 'setting.json.guid'), settingsGuid, 'utf8')
        const revision: string = (await files.capture()).tree.metadata('setting.json').revision
        const sourceBaseline: TsViewEntity['baseline']['files'] = Object.freeze([
          Object.freeze({ relativePath: 'setting.json', revision }),
        ])
        const baseline: TsViewEntity['baseline'] = Object.freeze({
          files: sourceBaseline,
          directories: [{ relativePath: '.', entries: await readdir(workspaceFullPath) }],
          fixedInputs: [{ name: 'platform', revision: 'platform-v1' }],
        })
        const originalBaseline: TsViewEntity['baseline'] = structuredClone(baseline)
        const tsText: string = 'namespace 示例 {}\n'
        const htmlText: string = '<Canvas name="示例"></Canvas>'
        const tsView: TsViewEntity = new TsViewEntity(
          'device',
          'views/示例.ts',
          baseline,
          {
            text: tsText,
            lineMap: [],
            positions: [],
            language: { lines: [0], calls: [], scripts: [], globals: [], variables: [] },
          },
          new CompressionTable([]),
        )
        const htmlView: CanvasViewEntity = new CanvasViewEntity(
          'canvas',
          'views/示例.tsx',
          baseline,
          htmlText,
          CanvasTsx.read(htmlText),
        )
        const originalCanvas: Uint8Array = CanvasConverter.toBinary(htmlView.document)
        await (async (): Promise<void> => {
          const service: WorkspaceModule = (await workspace.open()).get(WorkspaceModule)
          const requests: readonly EditingRequest[] = [
            new ReplaceTsViewRequest(tsView, 'namespace 更新 {}\n'),
            new ReplaceCanvasViewRequest(htmlView, '<Canvas name="更新"></Canvas>'),
          ]
          for (const request of requests) {
            Object.freeze(request)
            const updatedText: string = request.updatedText
            const result: Result.Result<unknown, unknown> = await Promise.resolve()
              .then((): ReturnType<typeof service.editing.replace> =>
                service.editing.replace(request),
              )
              .then(Result.succeed, Result.fail)
            assert.ok(Result.isFailure(result))
            assert.ok(result.failure instanceof Error)
            assert.equal(
              result.failure.message,
              request instanceof ReplaceTsViewRequest
                ? '工作区缺少 SDK 平台输入'
                : 'GUID 未指向独立 Canvas: canvas',
            )
            assert.equal(request.updatedText, updatedText)
            assert.deepEqual(baseline, originalBaseline)
          }
        })()
        const host: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
        )
        try {
          await assert.rejects(
            host.applyRefactor(
              { kind: 'rename-local-variable', scriptRelativePath: 'missing.code', renames: [] },
              AbortSignal.abort('重构取消'),
              'refactor-test',
            ),
          )
          assert.equal((await host.readWorkspaceStatus()).settings.name, '原始')
        } finally {
          await host.close()
        }
        await expect(
          host.applyRefactor(
            { kind: 'rename-script', scriptRelativePath: 'missing.code', newName: '关闭后' },
            new AbortController().signal,
            'refactor-test',
          ),
        ).rejects.toThrow('Host 已关闭')
        assert.equal(tsView.text, tsText)
        assert.equal(htmlView.text, htmlText)
        assert.deepEqual(CanvasConverter.toBinary(htmlView.document), originalCanvas)
        assert.deepEqual(await readdir(workspaceFullPath), ['setting.json', 'setting.json.guid'])
        assert.equal(
          await readFile(join(workspaceFullPath, 'setting.json.guid'), 'utf8'),
          settingsGuid,
        )
        assert.equal((await files.capture()).tree.metadata('setting.json').revision, revision)

        assert.equal(
          new TextDecoder('utf-8', { fatal: true }).decode(files.current.read('setting.json')),
          originalSettings,
        )
      } finally {
        await workspace.close()
      }
    })

    test('按原基准改名并保留共享脚本的其他绑定', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const firstRelativePath: string = 'arena.map_/1'
        const secondRelativePath: string = 'arena.map_/2'
        const firstId: string = 'device:' + firstRelativePath
        const runRelativePath: string = firstRelativePath + '/scripts/Run.code'
        const firstListRelativePath: string = firstRelativePath + '/scripts/list.json'
        const secondListRelativePath: string = secondRelativePath + '/scripts/list.json'
        const guid: string = 'b'.repeat(32)
        const shared: string =
          'begincodeV2\nname:Shared\nlines:\nLong state=fun getValue()\nendcode\n'
        const run: string =
          'begincodeV2\nname:Run\nlines:\nLong local=fun getValue()\nact 54.this.Alias()\nendcode'
        for (const directory of [
          'arena.map_',
          firstRelativePath,
          secondRelativePath,
          firstRelativePath + '/scripts',
          secondRelativePath + '/scripts',
        ])
          await workspace.files.makeDirectory(directory)
        const arena: ReturnType<typeof CarrierStructure.create> = CarrierStructure.create(
          CarrierTs.read(
            'export default {kind:"map",name:"arena",settings:{groundType:2},children:[{kind:"device",id:1,type:54,fields:{}},{kind:"device",id:2,type:54,fields:{}}]}',
          ),
        )
        const fixture: readonly (readonly [string, string | Uint8Array])[] = [
          ['setting.json', 'guid: project\nname: Arena\nmainMap: ""\n'],
          ['arena.map', arena.bytes],
          ['arena.map_/map.json', Option.getOrThrow(arena.map)],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54","2-54"]'],
          [firstRelativePath + '/device.json', 'type:54'],
          [secondRelativePath + '/device.json', 'type:54'],
          [firstRelativePath + '/vars.json', '[{name: "state", type: "Long"}]'],
          [firstListRelativePath, JSON.stringify(['Run', { name: 'Alias', guid }])],
          [secondListRelativePath, JSON.stringify([{ name: 'Alias', guid }])],
          [runRelativePath, run],
          ['shared.code', shared],
          ['shared.code.guid', guid],
        ]
        for (const [relativePath, content] of fixture) await workspace.write(relativePath, content)
        const sdk: SemanticPlatformInput = {
          revision: 'rename-fixture:1',
          declaration: Option.none(),
          platform: {
            types: [
              { name: VarTypeName.Long, tsName: 'BeLong', bases: [], storage: TypeStorage.Value },
            ],
            methods: [
              {
                kind: CallKind.Function,
                ownerType: Option.none(),
                besName: 'getValue',
                tsName: 'getValue',
                receiver: 'G',
                typeArguments: [],
                parameters: [],
                argumentOrder: [],
                returnType: Option.some(VarTypeName.Long),
                awaitMode: AwaitMode.Sync,
                advisory: Option.none(),
                requiresCollision: false,
              },
            ],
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
          Option.none(),
          Option.some(sdk),
        )
        const service: WorkspaceModule = application.get(WorkspaceModule)
        try {
          const signal: AbortSignal = new AbortController().signal
          const view: TsViewEntity = service.views.readTs(firstId)
          const renameLocal: RenameRefactorRequest = new RenameRefactorRequest(
            'inline-script:' + runRelativePath,
            view.baseline,
            RenameScope.LocalVariable,
            [{ oldName: 'local', newName: 'message' }],
          )
          const before: RenameRefactorRequest = structuredClone(renameLocal)
          const candidate: EditingCandidate = await service.editing.rename(renameLocal)
          const stale: EditingCandidate = await service.editing.rename(renameLocal)
          assert.deepEqual(structuredClone(renameLocal), before)
          assert.equal(await readFile(join(workspace.fullPath, runRelativePath), 'utf8'), run)
          assert.equal(
            (
              await service.updates.commitEdit(
                (): Promise<EditingCandidate> => Promise.resolve(candidate),
                Option.some(signal),
              )
            ).written,
            true,
          )
          assert.equal(
            await readFile(join(workspace.fullPath, runRelativePath), 'utf8'),
            run.replace('Long local=', 'Long message='),
          )
          await assert.rejects(
            service.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve(stale),
              Option.some(signal),
            ),
            { code: 'baseline-conflict' },
          )
          expect((): Promise<EditingCandidate> => service.editing.rename(renameLocal)).toThrow(
            '变量不存在或重复改名: local',
          )

          const current: TsViewEntity = service.views.readTs(firstId)
          const globalConflict: RenameRefactorRequest = new RenameRefactorRequest(
            firstId,
            current.baseline,
            RenameScope.GlobalVariable,
            [{ oldName: 'state', newName: 'nextState' }],
          )
          assert.throws(
            (): Promise<EditingCandidate> => service.editing.rename(globalConflict),
            // eslint-disable-next-line toolkit-test-regex/usage -- 核对共享脚本冲突给出的实际文件名和诊断。
            /共享脚本在其他零件中的引用: shared.code/u,
          )

          const graph: ReturnType<typeof service.language.graph> = service.language.graph({
            kind: 'calls',
            name: 'Alias',
          })
          const binding: (typeof graph.methods)[number] = Option.getOrThrow(
            Option.fromUndefinedOr(
              graph.methods.find(
                (method: (typeof graph.methods)[number]): boolean => method.deviceId === firstId,
              ),
            ),
          )
          const renameBinding: RenameRefactorRequest = new RenameRefactorRequest(
            binding.key,
            current.baseline,
            RenameScope.Script,
            [{ oldName: 'Alias', newName: 'Next' }],
          )
          const bindingCandidate: EditingCandidate = await service.editing.rename(renameBinding)
          assert.equal(
            (
              await service.updates.commitEdit(
                (): Promise<EditingCandidate> => Promise.resolve(bindingCandidate),
                Option.some(signal),
              )
            ).written,
            true,
          )
          assert.equal(
            await readFile(join(workspace.fullPath, runRelativePath), 'utf8'),
            run
              .replace('Long local=', 'Long message=')
              .replace('act 54.this.Alias()', 'act 54.this.Next()'),
          )
          assert.deepEqual(
            ScriptListSchema.read({
              directoryName: 'scripts',
              listText: await readFile(join(workspace.fullPath, firstListRelativePath), 'utf8'),
            }).entries,
            [
              { name: 'Run', origin: ScriptOrigin.Inline, guid: Option.none(), isPrivate: false },
              {
                name: 'Next',
                origin: ScriptOrigin.Repository,
                guid: Option.some(guid),
                isPrivate: false,
              },
            ],
          )
          assert.equal(await readFile(join(workspace.fullPath, 'shared.code'), 'utf8'), shared)
          assert.equal(
            await readFile(join(workspace.fullPath, secondListRelativePath), 'utf8'),
            JSON.stringify([{ name: 'Alias', guid }]),
          )
        } finally {
          await application.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}

enum AssetImportScenarioName {
  Partial = '部分写入',
  NonError = '非 Error 拒绝',
  Conflict = '冲突',
  Cancel = '取消等待',
  Confirm = '确认',
  ConcurrentDiscard = '并发丢弃',
  CloseDiscard = '关闭时丢弃',
}

interface AssetImportScenario {
  readonly capability: AssetProvider['capabilities'][number]
  readonly scenario: AssetImportScenarioName
}

/** @anchor asset-import-contract */
export class AssetImportTest {
  private constructor() {}

  static {
    test.for<AssetImportScenario>([
      { capability: AssetCapability.ImageGeneration, scenario: AssetImportScenarioName.Confirm },
      { capability: AssetCapability.ImageGeneration, scenario: AssetImportScenarioName.Partial },
      { capability: AssetCapability.ImageGeneration, scenario: AssetImportScenarioName.NonError },
      { capability: AssetCapability.ImageGeneration, scenario: AssetImportScenarioName.Conflict },
      { capability: AssetCapability.ImageGeneration, scenario: AssetImportScenarioName.Cancel },
      {
        capability: AssetCapability.ImageGeneration,
        scenario: AssetImportScenarioName.ConcurrentDiscard,
      },
      {
        capability: AssetCapability.ImageGeneration,
        scenario: AssetImportScenarioName.CloseDiscard,
      },
      { capability: AssetCapability.UiTexture, scenario: AssetImportScenarioName.Confirm },
      { capability: AssetCapability.Spine, scenario: AssetImportScenarioName.Confirm },
    ])(
      '$capability 候选经 Host $scenario 后交付实际工程状态',
      async ({ capability, scenario }: AssetImportScenario): Promise<void> => {
        const pngBytes: Uint8Array = new Uint8Array(
          await readFile('test/data/canvas-render/typescript.png'),
        )
        const backend: CanvasKit = await CpuTestBackend.initialize()
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(pngBytes)),
        )
        const dimensions: { width: number; height: number } = {
          width: image.width(),
          height: image.height(),
        }
        image.delete()
        const skeleton: object = {
          skeleton: { spine: '3.8.99', width: 8, height: 8 },
          bones: [{ name: 'root' }],
          slots: [{ name: 'slot', bone: 'root', attachment: 'main' }],
          skins: [{ name: 'default', attachments: { slot: { main: { width: 8, height: 8 } } } }],
          animations: {
            idle: {
              bones: {
                root: {
                  rotate: [
                    { time: 0, angle: 0 },
                    { time: 1, angle: 30 },
                  ],
                },
              },
            },
          },
        }
        const atlas: string = [
          'image.png',
          `size: ${String(dimensions.width)},${String(dimensions.height)}`,
          'format: RGBA8888',
          'filter: Nearest,Nearest',
          'repeat: none',
          'main',
          '  rotate: false',
          '  xy: 0,0',
          '  size: 8,8',
          '  orig: 8,8',
          '  offset: 0,0',
          '  index: -1',
        ].join('\n')
        const spine: boolean = capability === AssetCapability.Spine
        const targetRelativePath: string = spine ? 'image/selected.spine_' : 'image/selected.png'
        const expected: Map<string, Uint8Array> = new Map([
          [spine ? targetRelativePath + '/image.png' : targetRelativePath, pngBytes],
        ])
        if (spine) {
          expected.set(targetRelativePath + '/actor.atlas', Buffer.from(atlas))
          expected.set(targetRelativePath + '/actor.json', Buffer.from(JSON.stringify(skeleton)))
        }
        await mkdir('_build/tests', { recursive: true })
        const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/asset-import-'))
        try {
          await writeFile(
            join(workspaceFullPath, 'setting.json'),
            'guid: asset-import\nname: 原始\nmainMap: ""',
            'utf8',
          )
          await mkdir(join(workspaceFullPath, 'image'))
          if (capability === AssetCapability.UiTexture) {
            await writeFile(
              join(workspaceFullPath, 'menu.canvas'),
              CanvasConverter.toBinary(
                CanvasTsx.read(
                  '<Canvas name="菜单"><UIRect name="窗口" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" pos={[20,-30,0]} size={[104,84,0]}></UIRect></Canvas>',
                ),
              ),
            )
            await writeFile(join(workspaceFullPath, 'menu.canvas.guid'), 'a'.repeat(32), 'utf8')
          }
          const provider: AssetProvider = {
            capabilities: [capability],
            submit: (request: Parameters<AssetProvider['submit']>[0]): Promise<GenerationJob> =>
              Promise.resolve({
                wait: (): Promise<GenerationOutput> =>
                  request.seed === 2
                    ? Promise.reject(new Error('provider-private-diagnostic'))
                    : Promise.resolve({
                        artifacts: [...expected].map(
                          ([relativePath, bytes]: [
                            string,
                            Uint8Array,
                          ]): GenerationOutput['artifacts'][number] => ({
                            name: posix.basename(relativePath),
                            content: Readable.from([bytes]),
                          }),
                        ),
                      }),
                cancel: (): Promise<Option.Option<boolean>> => Promise.resolve(Option.some(true)),
              }),
          }
          const invocationLog: string[] = []
          const host: Host = await Host.open(
            workspaceFullPath,
            ViewMode.Memory,
            pino(
              { base: null },
              {
                write: (line: string): void => {
                  invocationLog.push(line)
                },
              },
            ),
            Option.none(),
            Option.some({
              backend: (): Promise<typeof backend> => Promise.resolve(backend),
              fonts: [],
              player: Option.none(),
            }),
            Option.some(provider),
          )
          try {
            const signal: AbortSignal = new AbortController().signal
            const prompt: string = '私有素材提示词，不进入调用记录'
            const initial: AssetTaskStatus = await host.submitAsset(
              {
                capability,
                prompt,
                seed: 1,
                ...dimensions,
                transparent: false,
              },
              signal,
            )
            await vi.waitFor(async (): Promise<void> => {
              assert.equal(
                (await host.readAsset(initial.taskId, signal)).status,
                'ready',
                JSON.stringify((await host.readAsset(initial.taskId, signal)).diagnostics),
              )
            })
            assert.deepEqual(await readdir(join(workspaceFullPath, 'image')), [])
            const candidate: AssetCandidate = Option.getOrThrow(
              (await host.readAsset(initial.taskId, signal)).candidate,
            )
            if (
              scenario === AssetImportScenarioName.Confirm &&
              capability === AssetCapability.ImageGeneration
            ) {
              const client: Client = new Client({ name: 'asset-status-test', version: '1.0.0' })
              const server: McpServer = ToolkitMcp.create(host)
              const [clientTransport, serverTransport]: [InMemoryTransport, InMemoryTransport] =
                InMemoryTransport.createLinkedPair()
              try {
                await server.connect(serverTransport)
                await client.connect(clientTransport)
                await client.listTools()
                const result: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
                  name: 'read_asset_task',
                  arguments: { taskId: initial.taskId },
                })
                assert.equal(result.isError, undefined)
                assert.deepEqual(result, {
                  content: [],
                  structuredContent: {
                    taskId: initial.taskId,
                    status: 'ready',
                    candidate: { candidateId: candidate.candidateId, names: candidate.names },
                  },
                })
                const failed: AssetTaskStatus = await host.submitAsset(
                  { capability, prompt, seed: 2, ...dimensions, transparent: false },
                  signal,
                )
                await vi.waitFor(async (): Promise<void> => {
                  const response: Awaited<ReturnType<Client['callTool']>> = await client.callTool({
                    name: 'read_asset_task',
                    arguments: { taskId: failed.taskId },
                  })
                  assert.deepEqual(response, {
                    content: [],
                    structuredContent: {
                      taskId: failed.taskId,
                      status: 'failed',
                      advice: '请查看宿主日志中的任务记录，修正生成配置后重新提交。',
                    },
                  })
                })
                assert.ok(
                  invocationLog.some(
                    (line: string): boolean =>
                      line.includes(failed.taskId) && line.includes('provider-private-diagnostic'),
                  ),
                )
              } finally {
                await client.close()
                await server.close()
              }
            }
            const request: Parameters<Host['confirmAsset']>[0] = {
              taskId: initial.taskId,
              candidateId: candidate.candidateId,
              targetRelativePath,
              identity:
                capability === AssetCapability.UiTexture
                  ? Option.some({ styleVersion: 'bronze-v1', role: 'window' })
                  : Option.none(),
            }
            if (
              scenario === AssetImportScenarioName.ConcurrentDiscard ||
              scenario === AssetImportScenarioName.CloseDiscard
            ) {
              const entered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
              const resume: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
              const unlink: AssetCandidates['release'] = Option.getOrThrow(
                Option.fromUndefinedOr(
                  Object.getOwnPropertyDescriptors(AssetCandidates.prototype).release.value,
                ),
              )
              const held: MockInstance<AssetCandidates['release']> = vi
                .spyOn(AssetCandidates.prototype, 'release')
                .mockImplementationOnce(async function (
                  this: AssetCandidates,
                  storageId: string,
                ): Promise<void> {
                  entered.resolve(true)
                  await resume.promise
                  await unlink.call(this, storageId)
                })
              const confirmation: ReturnType<Host['confirmAsset']> = host.confirmAsset(
                request,
                signal,
              )
              const outcome: Promise<PromiseSettledResult<Awaited<typeof confirmation>>[]> =
                Promise.allSettled([confirmation])
              try {
                await Promise.race([
                  entered.promise,
                  outcome.then((): never => assert.fail('确认未进入暂存释放')),
                ])
                assert.equal((await host.readAsset(initial.taskId, signal)).status, 'confirmed')
                const discarded: Promise<PromiseSettledResult<void>[]> = Promise.allSettled([
                  host.discardAsset(initial.taskId, signal),
                ])
                await vi.waitFor((): Promise<void> =>
                  assert.rejects(
                    host.readAsset(initial.taskId, signal),
                    (cause: unknown): boolean =>
                      cause instanceof Error && cause.message === '资产任务不存在',
                  ),
                )
                const closing: Option.Option<Promise<PromiseSettledResult<void>[]>> =
                  scenario === AssetImportScenarioName.CloseDiscard
                    ? Option.some(Promise.allSettled([host.close()]))
                    : Option.none()
                if (Option.isSome(closing)) await setImmediate()
                resume.resolve(true)
                assert.equal((await discarded)[0]?.status, 'fulfilled')
                const [completed]: Awaited<typeof outcome> = await outcome
                assert.ok(
                  completed?.status === 'fulfilled',
                  completed?.status === 'rejected' ? String(completed.reason) : '确认没有结果',
                )
                assert.equal(completed.value.edit.written, true)
                assert.deepEqual(
                  await readFile(join(workspaceFullPath, targetRelativePath)),
                  Buffer.from(pngBytes),
                )
                if (Option.isSome(closing)) {
                  const [closed]: Awaited<Option.Option.Value<typeof closing>> = await closing.value
                  assert.ok(
                    closed?.status === 'fulfilled',
                    closed?.status === 'rejected' ? String(closed.reason) : '关闭没有结果',
                  )
                }
              } finally {
                resume.resolve(true)
                await outcome
                held.mockRestore()
              }
              return
            }
            if (capability === AssetCapability.UiTexture) {
              const preview: Awaited<ReturnType<Host['previewAsset']>> = await host.previewAsset(
                initial.taskId,
                candidate.candidateId,
                [{ width: 104, height: 84 }],
                signal,
              )
              assert.deepEqual(
                preview.images.map(
                  (entry: (typeof preview.images)[number]): readonly [number, number] => [
                    entry.width,
                    entry.height,
                  ],
                ),
                [[114, 93]],
              )
              const records: (readonly InvocationRecord[])[] = await Promise.all([
                firstValueFrom(host.invocationChanges()),
              ])
              const record: InvocationRecord = Option.getOrThrow(
                Option.fromUndefinedOr(
                  records[0]?.find(
                    (entry: InvocationRecord): boolean => entry.operation === 'preview_asset_slice',
                  ),
                ),
              )
              const completion: Option.Option.Value<InvocationRecord['completion']> =
                Option.getOrThrow(record.completion)
              assert.deepEqual(Object.assign({}, Option.getOrThrow(completion.summary)), {
                kind: 'asset',
                taskId: initial.taskId,
                candidateId: candidate.candidateId,
                status: 'previewed',
                resourceGuids: [],
              })
              const logged: string = Option.getOrThrow(
                Option.fromUndefinedOr(
                  invocationLog.find(
                    (line: string): boolean =>
                      line.includes(record.invocationId) && line.includes('"event":"finished"'),
                  ),
                ),
              )
              assert.ok(
                logged.includes(
                  JSON.stringify({
                    ...completion,
                    summary: Option.getOrNull(completion.summary),
                    performance: Option.getOrNull(completion.performance),
                  }),
                ),
              )
              assert.ok(!invocationLog.join('').includes(prompt))
              const image: (typeof preview.images)[number] = Option.getOrThrow(
                Option.fromUndefinedOr(preview.images[0]),
              )
              assert.ok(!invocationLog.join('').includes(Buffer.from(image.png).toString('base64')))
            }
            if (capability === AssetCapability.ImageGeneration) {
              const methods: ReturnType<typeof Object.getOwnPropertyDescriptors<ProjectFiles>> =
                Object.getOwnPropertyDescriptors(ProjectFiles.prototype)
              const write: ProjectFiles['write'] = Option.getOrThrow(
                Option.fromUndefinedOr(methods.write.value),
              )

              let writes: number = 0
              const partialGuids: string[] = []
              const entered: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
              const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
              const trackWrite: MockInstance<ProjectFiles['write']> = vi
                .spyOn(ProjectFiles.prototype, 'write')
                .mockImplementation(function (
                  this: ProjectFiles,
                  ...args: Parameters<ProjectFiles['write']>
                ): ReturnType<ProjectFiles['write']> {
                  if (
                    (scenario === AssetImportScenarioName.Partial ||
                      scenario === AssetImportScenarioName.NonError) &&
                    args[0] === targetRelativePath
                  ) {
                    return readFile(
                      join(workspaceFullPath, targetRelativePath + '.guid'),
                      'utf8',
                    ).then((companion: string): Promise<never> => {
                      partialGuids.push(GuidMetadataParser.parse(companion))
                      if (scenario === AssetImportScenarioName.NonError) {
                        // Promise 拒绝回调模拟外部调用方提供的非 Error 值。
                        const rejection: PromiseWithResolvers<never> =
                          Promise.withResolvers<never>()
                        rejection.reject('素材正文写入失败')
                        return rejection.promise
                      }
                      throw new Error('素材正文写入失败')
                    })
                  }
                  return write
                    .call(this, ...args)
                    .then(async (revision: string): Promise<string> => {
                      if (args[0] === targetRelativePath) {
                        writes += 1
                        entered.resolve(true)
                        if (scenario === AssetImportScenarioName.Cancel) await release.promise
                      }
                      return revision
                    })
                })

              try {
                if (scenario === AssetImportScenarioName.Cancel) {
                  const requestAbort: AbortController = new AbortController()
                  const canceled: Promise<void> = assert.rejects(
                    host.confirmAsset(request, requestAbort.signal),
                  )
                  await entered.promise
                  requestAbort.abort()
                  await canceled
                  assert.equal((await host.readAsset(initial.taskId, signal)).status, 'confirming')
                  release.resolve(true)
                  await vi.waitFor(async (): Promise<void> => {
                    assert.equal((await host.readAsset(initial.taskId, signal)).status, 'confirmed')
                  })
                  assert.equal(writes, 1)
                  assert.deepEqual(
                    await readFile(join(workspaceFullPath, targetRelativePath)),
                    Buffer.from(pngBytes),
                  )
                  const receipt: AssetTaskStatus['confirmation'] = (
                    await host.readAsset(initial.taskId, signal)
                  ).confirmation
                  assert.deepEqual(
                    Option.getOrThrow(receipt).resources.map(
                      (resource: AssetResource): string => resource.relativePath,
                    ),
                    [targetRelativePath],
                  )
                  return
                }
                if (scenario === AssetImportScenarioName.Conflict)
                  await writeFile(join(workspaceFullPath, targetRelativePath), '外部替换内容')
                if (scenario === AssetImportScenarioName.Confirm) {
                  await host.confirmAsset(request, signal)
                  const confirmed: AssetTaskStatus = await host.readAsset(initial.taskId, signal)
                  assert.equal(confirmed.status, 'confirmed')
                  assert.equal(writes, 1)
                  assert.deepEqual(Option.getOrThrow(confirmed.confirmation).resources, [
                    {
                      relativePath: targetRelativePath,
                      guid: (
                        await readFile(
                          join(workspaceFullPath, targetRelativePath + '.guid'),
                          'utf8',
                        )
                      ).trim(),
                    },
                  ])
                } else {
                  await assert.rejects(host.confirmAsset(request, signal))
                  const failed: AssetTaskStatus = await host.readAsset(initial.taskId, signal)
                  assert.equal(failed.status, 'failed')
                  if (scenario === AssetImportScenarioName.Conflict)
                    assert.equal(
                      await readFile(join(workspaceFullPath, targetRelativePath), 'utf8'),
                      '外部替换内容',
                    )
                  else {
                    assert.equal(partialGuids.length, 1)
                    assert.deepEqual(await readdir(join(workspaceFullPath, 'image')), [])
                  }
                  assert.equal(writes, 0)
                }
                await assert.rejects(host.confirmAsset(request, signal))
              } finally {
                release.resolve(true)

                trackWrite.mockRestore()
              }
              return
            }
            const result: Awaited<ReturnType<Host['confirmAsset']>> = await host.confirmAsset(
              request,
              signal,
            )
            assert.equal(result.edit.written, true)
            assert.deepEqual(
              result.resources.map(
                (resource: (typeof result.resources)[number]): string => resource.relativePath,
              ),
              [...expected.keys()],
            )
            for (const resource of result.resources) {
              const guid: string = GuidMetadataParser.parse(
                await readFile(join(workspaceFullPath, resource.relativePath + '.guid'), 'utf8'),
              )
              assert.equal(resource.guid, guid)
              const bytes: Buffer = await readFile(join(workspaceFullPath, resource.relativePath))
              if (capability === AssetCapability.UiTexture) {
                const composed: Image = Option.getOrThrow(
                  Option.fromNullishOr(backend.MakeImageFromEncoded(bytes)),
                )
                try {
                  assert.equal(composed.width(), 72)
                  assert.equal(composed.height(), 72)
                } finally {
                  composed.delete()
                }
              } else {
                assert.deepEqual(
                  bytes,
                  Buffer.from(
                    Option.getOrThrow(Option.fromUndefinedOr(expected.get(resource.relativePath))),
                  ),
                )
              }
            }
            await expect(host.confirmAsset(request, signal)).rejects.toThrow('候选已不可用')
            if (capability === AssetCapability.UiTexture) {
              await host.close()
              const reopened: Host = await Host.open(
                workspaceFullPath,
                ViewMode.Memory,
                pino({ level: 'silent' }),
                Option.none(),
                Option.some({
                  backend: (): Promise<typeof backend> => Promise.resolve(backend),
                  fonts: [],
                  player: Option.none(),
                }),
              )
              try {
                const guid: string = Option.getOrThrow(
                  Option.fromUndefinedOr(result.resources[0]),
                ).guid
                const applied: Awaited<ReturnType<Host['applyCanvasAssets']>> =
                  await reopened.applyCanvasAssets(
                    {
                      canvasGuid: 'a'.repeat(32),
                      styleVersion: 'bronze-v1',
                      resourceGuids: [guid],
                      kind: CanvasAssetRequestKind.Confirmed,
                      frameTargets: [{ nodeIndex: 0, role: 'window' }],
                      iconTargets: [],
                    },
                    signal,
                  )
                assert.equal(applied.written, true)
                const nodes: readonly CanvasNode[] = CanvasTsx.read(
                  (await reopened.readCanvas('a'.repeat(32))).text,
                ).root.children()
                assert.equal(nodes.length, 2)
                const [frame, window]: readonly CanvasNode[] = nodes
                assert.ok(frame !== undefined && window !== undefined)
                assert.deepEqual(frame.fields.get('slicedPicGuid'), Option.some(StringVar.of(guid)))
                assert.deepEqual(frame.fields.get('size'), Option.some(Vector3Var.of(114, 93, 0)))
                assert.deepEqual(
                  frame.fields.get('slicedBorderLB'),
                  Option.some(Vector3Var.of(12, 11, 0)),
                )
                assert.deepEqual(window.fields.get('size'), Option.some(Vector3Var.of(104, 84, 0)))
              } finally {
                await reopened.close()
              }
            }
          } finally {
            await host.close()
          }
        } finally {
          await rm(workspaceFullPath, { recursive: true })
        }
      },
    )
  }
}
import { GuidMetadataParser } from '../../../src/toolkit/project/FileEntities.ts'
