import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { setTimeout } from 'node:timers/promises'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import { Option } from 'effect'
import pino from 'pino'
import { getShortestPaths } from 'xstate/graph'
import type {
  AssetProvider,
  GenerationJob,
  GenerationOutput,
  GenerationRequest,
} from '../../../src/toolkit/assets/remote/generation/GenerationContracts.ts'
import {
  AssetTaskState,
  type AssetCandidate,
  type AssetResource,
  type AssetTaskStatus,
} from '../../../src/toolkit/assets/delivery/candidate_lifecycle/tasks/AssetTaskContracts.ts'
import { AssetTaskLifecycle } from '../../../src/toolkit/assets/delivery/candidate_lifecycle/tasks/AssetTaskLifecycle.ts'
import { AssetCapability } from '../../../src/toolkit/assets/remote/config/AssetGenerationConfig.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { CanvasPreviewBackend } from '../../../src/toolkit/workspace/compute/CanvasPreviewBackend.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import type { RuntimeStepRegistration } from './WorkspaceComputeSteps.ts'
import { RuntimeWorkspace } from './RuntimeWorkspace.ts'

interface AssetImportWorld {
  before: readonly string[]
  after: readonly string[]
  original: Buffer
  imported: Buffer
  guid: string
  resources: readonly AssetResource[]
  status: AssetTaskState
}

interface AssetLifecycleWorld {
  reachable: ReadonlySet<unknown>
  lifecycle: AssetTaskLifecycle
}

interface AssetQueueWorld {
  queuedStatus: AssetTaskState
  stopped: Option.Option<boolean>
  nextStatus: AssetTaskState
}

export class RuntimeAssetSteps {
  private constructor() {}

  public static register(steps: RuntimeStepRegistration): void {
    steps.When(
      '从素材任务的实际状态机枚举初始状态的可达路径',
      function (this: AssetLifecycleWorld): void {
        const paths: ReturnType<typeof getShortestPaths<typeof AssetTaskLifecycle.machine>> =
          getShortestPaths(AssetTaskLifecycle.machine)
        const reachable: Set<unknown> = new Set()
        for (const path of paths) reachable.add(path.state.value)
        this.reachable = reachable
      },
    )
    steps.Then('路径覆盖全部公开的素材任务状态', function (this: AssetLifecycleWorld): void {
      assert.deepEqual(this.reachable, new Set(Object.values(AssetTaskState)))
    })
    steps.When('素材任务进入确认阶段', function (this: AssetLifecycleWorld): void {
      this.lifecycle = new AssetTaskLifecycle()
      for (const state of [AssetTaskState.running, AssetTaskState.ready, AssetTaskState.confirming])
        this.lifecycle.enter(state)
    })
    steps.Then('确认中拒绝取消并保留确认状态', function (this: AssetLifecycleWorld): void {
      assert.throws(
        (): void => {
          this.lifecycle.enter(AssetTaskState.canceled)
        },
        {
          code: 'asset-task-transition',
        },
      )
      assert.equal(this.lifecycle.status, AssetTaskState.confirming)
    })
    steps.Then('确认写入成功使素材任务完成', function (this: AssetLifecycleWorld): void {
      this.lifecycle.enter(AssetTaskState.confirmed)
      assert.equal(this.lifecycle.status, AssetTaskState.confirmed)
    })
    steps.When(
      '通过 Host 生成 PNG 候选并确认导入 {string}',
      { timeout: 20_000 },
      async function (this: AssetImportWorld, fileName: string): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('asset')
        const imageFullPath: string = join(workspace.path, 'image')
        await mkdir(imageFullPath)
        this.original = await readFile('test/data/canvas-render/typescript.png')
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(this.original)),
        )
        const width: number = image.width()
        const height: number = image.height()
        image.delete()
        const bytes: Buffer = this.original
        const provider: AssetProvider = {
          capabilities: [AssetCapability.ImageGeneration],
          submit: (): Promise<GenerationJob> =>
            Promise.resolve({
              wait: (): Promise<GenerationOutput> =>
                Promise.resolve({
                  artifacts: [{ name: fileName, content: Readable.from([bytes]) }],
                }),
              cancel: (): Promise<Option.Option<boolean>> => Promise.resolve(Option.some(true)),
            }),
        }
        const host: Host = await RuntimeAssetSteps.open(workspace.path, backend, provider)
        try {
          const signal: AbortSignal = AbortSignal.timeout(12_000)
          const task: AssetTaskStatus = await host.submitAsset(
            {
              capability: AssetCapability.ImageGeneration,
              prompt: '透明图标',
              seed: 1,
              width,
              height,
              transparent: false,
            },
            signal,
          )
          const candidate: AssetCandidate = await RuntimeAssetSteps.ready(host, task, signal)
          this.before = await readdir(imageFullPath)
          const result: Awaited<ReturnType<Host['confirmAsset']>> = await host.confirmAsset(
            {
              taskId: task.taskId,
              candidateId: candidate.candidateId,
              targetRelativePath: 'image/' + fileName,
              identity: Option.none(),
            },
            signal,
          )
          assert.equal(result.edit.written, true)
          this.resources = result.resources
          this.status = (await host.readAsset(task.taskId, signal)).status
          this.after = await readdir(imageFullPath)
          this.imported = await readFile(join(imageFullPath, fileName))
          this.guid = await readFile(join(imageFullPath, fileName + '.guid'), 'utf8')
        } finally {
          await host.close()
        }
      },
    )
    steps.Then(
      '确认前工程图片目录为空，确认后 {string} 的字节及 GUID 与回执一致',
      function (this: AssetImportWorld, fileName: string): void {
        assert.deepEqual(this.before, [])
        assert.deepEqual(new Set(this.after), new Set([fileName, fileName + '.guid']))
        assert.equal(this.status, AssetTaskState.confirmed)
        assert.deepEqual(this.imported, this.original)
        assert.equal(this.guid.length, 32)
        assert.deepEqual(this.resources, [{ relativePath: 'image/' + fileName, guid: this.guid }])
      },
    )
    steps.When(
      '通过同一 Host 占满生成许可并取消首个运行任务',
      { timeout: 20_000 },
      async function (this: AssetQueueWorld): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('asset-queue')
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        const started: Map<string, PromiseWithResolvers<void>> = new Map()
        const provider: AssetProvider = {
          capabilities: [AssetCapability.ImageGeneration],
          submit: (request: GenerationRequest): Promise<GenerationJob> => {
            Option.getOrThrow(Option.fromUndefinedOr(started.get(request.prompt))).resolve()
            return Promise.resolve({
              wait: async (signal: AbortSignal): Promise<never> => {
                signal.throwIfAborted()
                await once(signal, 'abort')
                throw new DOMException('测试提供者已停止生成', 'AbortError')
              },
              cancel: (): Promise<Option.Option<boolean>> => Promise.resolve(Option.some(true)),
            })
          },
        }
        const host: Host = await RuntimeAssetSteps.open(workspace.path, backend, provider)
        try {
          const signal: AbortSignal = AbortSignal.timeout(12_000)
          const request: GenerationRequest = {
            capability: AssetCapability.ImageGeneration,
            prompt: '首个',
            seed: 1,
            width: 8,
            height: 8,
            transparent: false,
          }
          const waiting: PromiseWithResolvers<void> = Promise.withResolvers()
          started.set(request.prompt, waiting)
          const first: AssetTaskStatus = await host.submitAsset(request, signal)
          await waiting.promise
          let queued: Option.Option<AssetTaskStatus> = Option.none()
          for (let index: number = 0; index < availableParallelism(); index += 1) {
            const prompt: string = '生成任务 ' + String(index + 2)
            started.set(prompt, Promise.withResolvers())
            const submitted: AssetTaskStatus = await host.submitAsset(
              { ...request, prompt },
              signal,
            )
            const current: AssetTaskStatus = await host.readAsset(submitted.taskId, signal)
            if (current.status === AssetTaskState.pending) {
              queued = Option.some(current)
              this.queuedStatus = current.status
              this.stopped = await host.cancelAsset(first.taskId, signal)
              const entered: PromiseWithResolvers<void> = Option.getOrThrow(
                Option.fromUndefinedOr(started.get(prompt)),
              )
              await entered.promise
              this.nextStatus = (await host.readAsset(current.taskId, signal)).status
              break
            }
            assert.equal(current.status, AssetTaskState.running)
          }
          assert.ok(Option.isSome(queued), '超过 CPU 并行度的生成任务应等待许可')
        } finally {
          await host.close()
        }
      },
    )
    steps.Then(
      '超出许可的任务先等待，取消运行中的任务后开始运行',
      function (this: AssetQueueWorld): void {
        assert.equal(this.queuedStatus, AssetTaskState.pending)
        assert.deepEqual(this.stopped, Option.some(true))
        assert.equal(this.nextStatus, AssetTaskState.running)
      },
    )
  }

  private static async open(
    workspaceFullPath: string,
    backend: CanvasKit,
    provider: AssetProvider,
  ): Promise<Host> {
    await writeFile(
      join(workspaceFullPath, 'setting.json'),
      'guid: assets\nname: 素材\nmainMap: ""',
    )
    return Host.open(
      workspaceFullPath,
      ViewMode.Memory,
      pino({ enabled: false }),
      Option.none(),
      Option.some({ backend: (): Promise<typeof backend> => Promise.resolve(backend), fonts: [] }),
      Option.some(provider),
    )
  }

  private static async ready(
    host: Host,
    task: AssetTaskStatus,
    signal: AbortSignal,
  ): Promise<AssetCandidate> {
    let current: AssetTaskStatus = task
    while (current.status === AssetTaskState.pending || current.status === AssetTaskState.running) {
      await setTimeout(10, undefined, { signal })
      current = await host.readAsset(task.taskId, signal)
    }
    assert.equal(current.status, AssetTaskState.ready, current.diagnostics.join('\n'))
    return Option.getOrThrow(current.candidate)
  }
}
