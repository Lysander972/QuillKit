import { RuntimePerformance } from '../../../src/toolkit/workspace/compute/performance/RuntimePerformance.ts'
import {
  WorkspaceModule,
  WorkspaceService,
} from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import { WorkspaceCompute } from '../../../src/toolkit/workspace/compute/WorkspaceCompute.ts'
import { availableParallelism } from 'node:os'
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'

import { CanvasConverter } from '@quillkit/host/canvas'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import { Option } from 'effect'
import pino from 'pino'
import {
  ReplaceCanvasViewRequest,
  type EditingCandidate,
} from '../../../src/toolkit/workspace/delivery/authoring/editing/Editing.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import { CanvasPreviewBackend } from '../../../src/toolkit/workspace/compute/CanvasPreviewBackend.ts'
import type {
  CanvasPreviewContent,
  CanvasPreviewDisplay,
  OpenCanvasPreviewRequest,
} from '../../../src/toolkit/workspace/delivery/inspection/preview/WorkspaceDisplays.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { WorkspaceComputeSteps, type RuntimeStepRegistration } from './WorkspaceComputeSteps.ts'
import { RuntimeAssetSteps } from './RuntimeAssetSteps.ts'
import { RuntimeScriptGroupSteps } from './RuntimeScriptGroupSteps.ts'
import { RuntimeMcpSteps } from './RuntimeMcpSteps.ts'
import { SdkValueSteps } from './SdkValueSteps.ts'
import { RuntimePiSteps } from './RuntimePiSteps.ts'
import { RuntimeWorkspace } from './RuntimeWorkspace.ts'

interface HostLifecycleWorld {
  settingsName: string
  canvasName: string
  entries: readonly string[]
}

interface ReconciliationWorld {
  delivered: string
}

interface EditingOwnershipWorld {
  bytesBefore: Buffer
  bytesAfterPrepare: Buffer
  bytesAfterRejections: Buffer
  bytesAfterCommit: Buffer
  written: boolean
}

interface PreviewWorld {
  first: CanvasPreviewContent
  repeated: CanvasPreviewContent
  size: readonly [number, number]
}

interface GuidMaintenanceWorld {
  sidecarsAfterStartup: readonly string[]
  sidecarsAfterRefresh: readonly string[]
  originalGuid: string
  retainedGuid: string
  generatedGuid: string
  refreshedGuid: string
  originalBodies: readonly string[]
  removedIdentity: boolean
}

export class RuntimeHostSteps {
  private static readonly canvasGuid: string = 'a'.repeat(32)
  private static readonly canvasRelativePath: string = 'ui.canvas'

  private constructor() {}

  public static register(steps: RuntimeStepRegistration): void {
    WorkspaceComputeSteps.register(steps)
    RuntimeAssetSteps.register(steps)
    RuntimeScriptGroupSteps.register(steps)
    RuntimeMcpSteps.register(steps)
    SdkValueSteps.register(steps)
    RuntimePiSteps.register(steps)
    RuntimeHostSteps.registerPreview(steps)
    steps.When(
      '扫描包含缺失、有效和冗余伴生文件的工程，再删除一个资产正文并刷新',
      async function (this: GuidMaintenanceWorld): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('guid-maintenance')
        const paths: readonly string[] = [
          'present.png',
          'missing.png',
          '~$sheet.xlsx',
          'README',
          'temp/unmanaged.txt',
          'demo.mech_/1/device.json',
          'temp/quillkit/tests/user.ts',
        ]
        this.originalGuid = 'b'.repeat(32)
        const redundant: readonly string[] = [
          'AGENTS.md.125171213.guid',
          '~$sheet.xlsx.guid',
          'README.guid',
          'temp/unmanaged.txt.guid',
          'demo.mech_/1/device.json.guid',
          'temp/quillkit/tests/user.ts.guid',
        ]
        await writeFile(
          join(workspace.path, 'setting.json'),
          '{"guid":"maintenance","name":"GUID 自愈","mainMap":""}',
        )
        for (const relativePath of ['demo.mech_/1', 'temp/quillkit/tests'])
          await mkdir(join(workspace.path, relativePath), { recursive: true })
        for (const relativePath of paths)
          await writeFile(join(workspace.path, relativePath), '正文\n')
        for (const relativePath of ['present.png.guid', ...redundant])
          await writeFile(join(workspace.path, relativePath), this.originalGuid)
        const files: ProjectFiles = ProjectFiles.open(
          await PlatformFiles.open(workspace.path, availableParallelism()),
        )
        await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
        this.sidecarsAfterStartup = (await readdir(workspace.path, { recursive: true }))
          .filter((name: string): boolean => name.endsWith('.guid'))
          .sort()
        this.retainedGuid = await readFile(join(workspace.path, 'present.png.guid'), 'utf8')
        this.generatedGuid = await readFile(join(workspace.path, 'missing.png.guid'), 'utf8')
        this.originalBodies = await Promise.all(
          paths.map((name: string): Promise<string> =>
            readFile(join(workspace.path, name), 'utf8'),
          ),
        )
        await unlink(join(workspace.path, 'present.png'))
        await entities.refresh(['present.png'])
        this.sidecarsAfterRefresh = (await readdir(workspace.path, { recursive: true }))
          .filter((name: string): boolean => name.endsWith('.guid'))
          .sort()
        this.refreshedGuid = await readFile(join(workspace.path, 'missing.png.guid'), 'utf8')
        this.removedIdentity = Option.isNone(entities.resolve(this.originalGuid))
      },
    )
    steps.Then(
      '缺失伴生获补齐，有效伴生和正文保留，冗余伴生和被删正文的伴生被清除',
      function (this: GuidMaintenanceWorld): void {
        assert.deepEqual(this.sidecarsAfterStartup, [
          'missing.png.guid',
          'present.png.guid',
          'setting.json.guid',
        ])
        assert.deepEqual(this.sidecarsAfterRefresh, ['missing.png.guid', 'setting.json.guid'])
        assert.equal(this.retainedGuid, this.originalGuid)
        assert.equal(this.generatedGuid.length, 32)
        assert.equal(Buffer.from(this.generatedGuid, 'hex').toString('hex'), this.generatedGuid)
        assert.equal(this.refreshedGuid, this.generatedGuid)
        assert.deepEqual(this.originalBodies, Array<string>(7).fill('正文\n'))
        assert.equal(this.removedIdentity, true)
      },
    )
    steps.Then(
      '实体快照刷新失败后，工程设置读取仍返回已发布的名称',
      async function (): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeHostSteps.workspace('设置读取')
        const files: ProjectFiles = ProjectFiles.open(
          await PlatformFiles.open(workspace.path, availableParallelism()),
        )
        await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
        await writeFile(
          join(workspace.path, 'setting.json'),
          'guid: changed\nname: 新名称\nmainMap: ""',
        )
        await entities.refresh(['setting.json'])
        const failure: Failure<'fixture-refresh', object> = new Failure(
          'fixture-refresh',
          '装配期间资产正文变化',
          {},
        )
        await entities.fail(failure)
        assert.throws((): ReturnType<ProjectEntities['snapshot']> => entities.snapshot(), failure)
        assert.equal(entities.settings().name, '新名称')
      },
    )
    steps.When(
      '外部用同大小内容覆盖已发布的画布视图',
      { timeout: 20_000 },
      async function (this: ReconciliationWorld): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeHostSteps.workspace('原始')
        const host: Host = await Host.open(workspace.path, ViewMode.Files, pino({ enabled: false }))
        try {
          const relativePath: string = (await host.readCanvas(RuntimeHostSteps.canvasGuid))
            .viewRelativePath
          const viewFullPath: string = join(workspace.path, relativePath)
          const expected: string = await readFile(viewFullPath, 'utf8')
          const publishedInode: bigint = (await stat(viewFullPath, { bigint: true })).ino
          const edited: string = expected.replace('原始', '改动')
          assert.notEqual(edited, expected)
          assert.equal(Buffer.byteLength(edited), Buffer.byteLength(expected))
          await writeFile(viewFullPath, edited)
          const signal: AbortSignal = AbortSignal.timeout(15_000)
          do {
            await setTimeout(25, undefined, { signal })
          } while ((await stat(viewFullPath, { bigint: true })).ino === publishedInode)
          this.delivered = await readFile(viewFullPath, 'utf8')
          assert.equal(this.delivered, expected)
        } finally {
          await host.close()
        }
      },
    )
    steps.Then('真实派生文件恢复源画布内容', function (this: ReconciliationWorld): void {
      assert.equal(CanvasTsx.read(this.delivered).name, '原始')
    })
    steps.When(
      '以 memory 模式打开包含画布 {string} 的真实工作区，再关闭 Host',
      { timeout: 15_000 },
      async function (this: HostLifecycleWorld, name: string): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeHostSteps.workspace(name)
        const host: Host = await Host.open(
          workspace.path,
          ViewMode.Memory,
          pino({ enabled: false }),
        )
        try {
          this.settingsName = (await host.readWorkspaceStatus()).settings.name
          this.canvasName = (await host.readCanvas(RuntimeHostSteps.canvasGuid)).document.name
        } finally {
          await host.close()
        }
        await assert.rejects(
          (): ReturnType<Host['readWorkspaceStatus']> => host.readWorkspaceStatus(),
          { message: 'Host 已关闭' },
        )
        this.entries = await readdir(workspace.path)
      },
    )
    steps.Then(
      '首次读取交付工程设置与画布 {string}，工程只含原始文件',
      function (this: HostLifecycleWorld, name: string): void {
        assert.equal(this.settingsName, '行为验证')
        assert.equal(this.canvasName, name)
        assert.deepEqual(
          new Set(this.entries),
          new Set(['setting.json', 'setting.json.guid', 'ui.canvas', 'ui.canvas.guid']),
        )
      },
    )
    steps.When(
      '为画布 {string} 准备改名候选 {string}，依次提交复制件和原候选',
      { timeout: 15_000 },
      async function (
        this: EditingOwnershipWorld,
        original: string,
        updated: string,
      ): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeHostSteps.workspace(original)
        const canvasFullPath: string = join(workspace.path, RuntimeHostSteps.canvasRelativePath)
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        const application: Awaited<ReturnType<typeof WorkspaceService.open>> =
          await WorkspaceService.open({
            initialTree: Option.none(),
            workspaceFullPath: workspace.path,
            mode: ViewMode.Memory,
            logger: pino({ enabled: false }),
            sdk: Option.none(),
            canvasPublish: Option.some({
              backend: (): Promise<CanvasKit> => Promise.resolve(backend),
              fonts: [],
            }),
            computeWorker: WorkspaceCompute.entry,
            timing: new RuntimePerformance(),
          })
        const service: WorkspaceModule = application.get(WorkspaceModule)
        try {
          const signal: AbortSignal = new AbortController().signal
          await service.updates.start(Option.none())
          const view: ReturnType<WorkspaceModule['views']['readCanvas']> = service.views.readCanvas(
            RuntimeHostSteps.canvasGuid,
          )
          this.bytesBefore = await readFile(canvasFullPath)
          const candidate: EditingCandidate = await service.editing.replace(
            new ReplaceCanvasViewRequest(view, RuntimeHostSteps.canvasText(updated)),
          )
          this.bytesAfterPrepare = await readFile(canvasFullPath)
          await assert.rejects(
            (): ReturnType<typeof service.updates.commitEdit> =>
              service.updates.commitEdit(
                (): Promise<EditingCandidate> => Promise.resolve({ ...candidate }),
                Option.some(signal),
              ),
            { message: '候选不属于当前工作区编辑服务' },
          )
          this.bytesAfterRejections = await readFile(canvasFullPath)
          this.written = (
            await service.updates.commitEdit(
              (): Promise<EditingCandidate> => Promise.resolve(candidate),
              Option.some(signal),
            )
          ).written
          this.bytesAfterCommit = await readFile(canvasFullPath)
        } finally {
          await application.close()
        }
      },
    )
    steps.Then(
      '准备和拒绝复制件后源字节不变，原候选提交新版画布 {string}',
      function (this: EditingOwnershipWorld, expected: string): void {
        assert.deepEqual(this.bytesAfterPrepare, this.bytesBefore)
        assert.deepEqual(this.bytesAfterRejections, this.bytesBefore)
        assert.equal(this.written, true)
        assert.notDeepEqual(this.bytesAfterCommit, this.bytesBefore)
        assert.deepEqual(
          this.bytesAfterCommit,
          Buffer.from(
            CanvasConverter.toBinary(CanvasTsx.read(RuntimeHostSteps.canvasText(expected))),
          ),
        )
      },
    )
  }

  private static registerPreview(steps: RuntimeStepRegistration): void {
    steps.When(
      '打开 {int} × {int} 画布预览，再携首帧指纹重开同一预览',
      { timeout: 15_000 },
      async function (this: PreviewWorld, width: number, height: number): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeHostSteps.workspace('预览页')
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        const host: Host = await RuntimeHostSteps.openWithCanvas(workspace.path, backend)
        try {
          const signal: AbortSignal = AbortSignal.timeout(10_000)
          const request: OpenCanvasPreviewRequest = {
            sourceEntityId: RuntimeHostSteps.canvasGuid,
            viewport: { width, height },
            previousFingerprint: Option.none(),
          }
          this.first = await RuntimeHostSteps.preview(host, request, signal)
          const snapshot: Option.Option.Value<CanvasPreviewContent['snapshot']> = Option.getOrThrow(
            this.first.snapshot,
          )
          const image: Image = Option.getOrThrow(
            Option.fromNullishOr(backend.MakeImageFromEncoded(snapshot.firstFrame.png)),
          )
          try {
            this.size = [image.width(), image.height()]
          } finally {
            image.delete()
          }
          this.repeated = await RuntimeHostSteps.preview(
            host,
            { ...request, previousFingerprint: Option.some(this.first.fingerprint) },
            signal,
          )
        } finally {
          await host.close()
        }
      },
    )
    steps.Then(
      '首帧是 {int} × {int} PNG，重开交付同一指纹与基准且无首帧数据',
      function (this: PreviewWorld, width: number, height: number): void {
        assert.deepEqual(this.size, [width, height])
        assert.ok(this.first.fingerprint.length > 0)
        assert.equal(this.repeated.fingerprint, this.first.fingerprint)
        assert.deepEqual(this.repeated.baseline, this.first.baseline)
        const files: Set<string> = new Set()
        for (const file of this.first.baseline.files) files.add(file.relativePath)
        assert.ok(files.has(RuntimeHostSteps.canvasRelativePath))
        assert.ok(Option.isNone(this.repeated.snapshot))
      },
    )
  }

  private static async preview(
    host: Host,
    request: OpenCanvasPreviewRequest,
    signal: AbortSignal,
  ): Promise<CanvasPreviewContent> {
    const display: CanvasPreviewDisplay = await host.openPreview(request, signal)
    try {
      return Option.getOrThrow(await display.take(signal))
    } finally {
      await display.close()
    }
  }

  private static openWithCanvas(workspaceFullPath: string, backend: CanvasKit): Promise<Host> {
    return Host.open(
      workspaceFullPath,
      ViewMode.Memory,
      pino({ enabled: false }),
      Option.none(),
      Option.some({ backend: (): Promise<typeof backend> => Promise.resolve(backend), fonts: [] }),
    )
  }

  private static canvasText(name: string): string {
    return `<Canvas name=${JSON.stringify(name)}></Canvas>`
  }

  private static async workspace(
    canvasName: string,
  ): Promise<Awaited<ReturnType<typeof RuntimeWorkspace.create>>> {
    const canvasBytes: Uint8Array = CanvasConverter.toBinary(
      CanvasTsx.read(RuntimeHostSteps.canvasText(canvasName)),
    )
    const workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
      await RuntimeWorkspace.create('host')
    try {
      await writeFile(
        join(workspace.path, 'setting.json'),
        'guid: runtime\nname: 行为验证\nmainMap: ""',
      )
      await writeFile(join(workspace.path, 'setting.json.guid'), 'b'.repeat(32))
      await writeFile(join(workspace.path, RuntimeHostSteps.canvasRelativePath), canvasBytes)
      await writeFile(
        join(workspace.path, RuntimeHostSteps.canvasRelativePath + '.guid'),
        RuntimeHostSteps.canvasGuid,
      )
      return workspace
    } catch (cause: unknown) {
      await workspace.remove()
      throw cause
    }
  }
}
