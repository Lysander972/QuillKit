import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { expect, test, vi, type MockInstance } from 'vitest'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import fs, { type FSWatcher } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import fsPromises from 'node:fs/promises'
import { resolve, join, sep } from 'node:path'
import { Option } from 'effect'
import { ProjectWatcher } from '../../../src/toolkit/workspace/state/files/ProjectWatcher.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import type { EntityRefreshResult } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'

import type { EntitySnapshot, FileEntity } from '../../../src/toolkit/project/FileEntities.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import pino from 'pino'
import { z } from 'zod'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import type { WorkspaceStatus } from '../../../src/toolkit/workspace/host/composition/WorkspaceStatus.ts'

interface StartupWork {
  readonly canvasCount: number
  readonly entityCount: number
  readonly viewCount: number
  readonly computedViewCount: number
}

interface StartupStage {
  readonly stage: string
}

interface StartupPerformance {
  readonly durationMs: number
  readonly stages: readonly StartupStage[]
  readonly work: StartupWork
}

/**
 * @anchor host-lifecycle
 * @anchor workspace-view-mode-startup
 * @anchor workspace-view-mode-binding
 * @anchor workspace-cold-start
 */
export class HostTest {
  private constructor() {}

  static {
    test('漏掉目录通知后按期限重读，监听失效后继续交付新通知', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-reconcile-'))
      const handles: FSWatcher[] = []
      const nativeWatch: typeof fs.watch = fs.watch.bind(fs)
      const watch: MockInstance<typeof fs.watch> = vi.spyOn(fs, 'watch')
      const recursiveOptions: z.ZodType<{ recursive: true }> = z.object({
        recursive: z.literal(true),
      })
      watch.mockImplementation((...args: Parameters<typeof fs.watch>): FSWatcher => {
        const handle: FSWatcher = nativeWatch(...args)
        if (recursiveOptions.safeParse(args[1]).success) handles.push(handle)
        return handle
      })
      syncBuiltinESMExports()
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
      try {
        const settingsFullPath: string = join(workspaceFullPath, 'setting.json')
        await writeFile(settingsFullPath, 'guid: root\nname: Alpha\nmainMap: ""')
        await writeFile(settingsFullPath + '.guid', 'c'.repeat(32))
        const host: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
        )
        try {
          const handle: FSWatcher = Option.getOrThrow(Option.fromUndefinedOr(handles.at(0)))
          handle.removeAllListeners('change')
          await writeFile(settingsFullPath, 'guid: root\nname: Bravo\nmainMap: ""')
          await vi.advanceTimersByTimeAsync(10_000)
          await vi.waitFor(async (): Promise<void> => {
            assert.equal((await host.readWorkspaceStatus()).settings.name, 'Bravo')
          })
          await writeFile(settingsFullPath, 'guid: root\nname: Delta\nmainMap: ""')
          handle.emit('error', new Error('监听中断'))
          await vi.waitFor(async (): Promise<void> => {
            assert.equal((await host.readWorkspaceStatus()).settings.name, 'Delta')
          })
          assert.equal(handles.length, 2)
          await writeFile(settingsFullPath, 'guid: root\nname: Gamma\nmainMap: ""')
          await vi.waitFor(async (): Promise<void> => {
            assert.equal((await host.readWorkspaceStatus()).settings.name, 'Gamma')
          })
        } finally {
          await host.close()
        }
        assert.equal(vi.getTimerCount(), 0)
      } finally {
        watch.mockRestore()
        syncBuiltinESMExports()
        vi.useRealTimers()
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test('首次写出视图的文件事件继续触发整区收敛', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-view-events-'))
      const viewRelativePath: string = 'temp/quillkit/views/ui.tsx'
      const viewFullPath: string = join(workspaceFullPath, viewRelativePath)
      const staleFullPath: string = join(workspaceFullPath, 'temp/quillkit/views/stale.tsx')
      const events: MockInstance<ProjectWatcher['drain']> = vi.spyOn(
        ProjectWatcher.prototype,
        'drain',
      )
      try {
        await mkdir(join(workspaceFullPath, 'temp/quillkit/views'), { recursive: true })
        await writeFile(
          join(workspaceFullPath, 'setting.json'),
          'guid: test\nname: 收敛\nmainMap: ""',
        )
        await writeFile(join(workspaceFullPath, 'setting.json.guid'), 'a'.repeat(32))
        await writeFile(
          join(workspaceFullPath, 'ui.canvas'),
          CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="源画面" />')),
        )
        await writeFile(join(workspaceFullPath, 'ui.canvas.guid'), 'b'.repeat(32))
        const host: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Files,
          pino({ enabled: false }),
        )
        try {
          const published: string = await readFile(viewFullPath, 'utf8')
          const fileId: bigint = (await stat(viewFullPath, { bigint: true })).ino
          assert.equal(CanvasTsx.read(published).name, '源画面')
          await vi.waitFor(
            (): void => {
              assert.ok(
                events.mock.results.some(
                  (entry: (typeof events.mock.results)[number]): boolean =>
                    entry.type === 'return' &&
                    entry.value.changedRelativePaths.includes(viewRelativePath),
                ),
              )
            },
            { timeout: 5000 },
          )
          await writeFile(staleFullPath, '<Canvas name="过时产物" />')
          await vi.waitFor(
            (): Promise<void> => assert.rejects(stat(staleFullPath), { code: 'ENOENT' }),
            { timeout: 5000 },
          )
          assert.equal(await readFile(viewFullPath, 'utf8'), published)
          assert.equal((await stat(viewFullPath, { bigint: true })).ino, fileId)
        } finally {
          await host.close()
        }
      } finally {
        events.mockRestore()
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test('首次批量发布从快照规划，不单独探测不存在的目标', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-first-publish-'))
      const canvasCount: number = 64
      const missingViews: string[] = []
      const nativeLstat: typeof fsPromises.lstat = fsPromises.lstat.bind(fsPromises)
      const lstat: MockInstance<typeof fsPromises.lstat> = vi.spyOn(fsPromises, 'lstat')
      lstat.mockImplementation(
        async (...args: Parameters<typeof nativeLstat>): ReturnType<typeof nativeLstat> => {
          const [target]: Parameters<typeof nativeLstat> = args
          try {
            return await nativeLstat(...args)
          } catch (error: unknown) {
            if (
              typeof target === 'string' &&
              target.startsWith(join(workspaceFullPath, 'temp/quillkit/views') + sep) &&
              target.endsWith('.tsx') &&
              error instanceof Error &&
              'code' in error &&
              error.code === 'ENOENT'
            )
              missingViews.push(target)
            throw error
          }
        },
      )
      try {
        await writeFile(
          join(workspaceFullPath, 'setting.json'),
          'guid: startup\nname: Startup\nmainMap: ""',
        )
        await writeFile(join(workspaceFullPath, 'setting.json.guid'), 'a'.repeat(32))
        const bytes: Uint8Array = CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="启动" />'))
        const names: string[] = Array.from(
          { length: canvasCount },
          (_: unknown, index: number): string => `ui-${String(index)}`,
        )
        for (const [index, name] of names.entries()) {
          await writeFile(join(workspaceFullPath, name + '.canvas'), bytes)
          await writeFile(
            join(workspaceFullPath, name + '.canvas.guid'),
            (index + 1).toString(16).padStart(32, '0'),
          )
        }
        const host: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Files,
          pino({ enabled: false }),
        )
        await host.close()
        for (const name of names)
          assert.equal(
            CanvasTsx.read(
              await readFile(join(workspaceFullPath, `temp/quillkit/views/${name}.tsx`), 'utf8'),
            ).name,
            '启动',
          )
        assert.deepEqual(missingViews, [])
      } finally {
        lstat.mockRestore()
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test('前一批重读未结束时保留后续路径，并按批次顺序发布实体', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-refresh-order-'))
      const first: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const delivered: string[] = []
      const refresh: ProjectEntities['refresh'] = z
        .custom<ProjectEntities['refresh']>(
          (method: unknown): boolean => typeof method === 'function',
        )
        .parse(Object.getOwnPropertyDescriptor(ProjectEntities.prototype, 'refresh')?.value)
      const tapped: MockInstance<ProjectEntities['refresh']> = vi.spyOn(
        ProjectEntities.prototype,
        'refresh',
      )
      tapped.mockImplementation(function (
        this: ProjectEntities,
        changedRelativePaths: readonly string[],
      ): Promise<EntityRefreshResult> {
        const wait: Promise<void> = changedRelativePaths.includes('left/ui.canvas')
          ? (async (): Promise<void> => {
              first.resolve(true)
              await release.promise
            })()
          : Promise.resolve()
        return wait
          .then((): Promise<EntityRefreshResult> => refresh.call(this, changedRelativePaths))
          .then((result: EntityRefreshResult): EntityRefreshResult => {
            delivered.push(...changedRelativePaths)
            return result
          })
      })
      try {
        await writeFile(
          join(workspaceFullPath, 'setting.json'),
          'guid: root\nname: 工程\nmainMap: ""',
        )
        await writeFile(join(workspaceFullPath, 'setting.json.guid'), 'c'.repeat(32))
        const leftFullPath: string = join(workspaceFullPath, 'left/ui.canvas')
        const rightFullPath: string = join(workspaceFullPath, 'right/ui.canvas')
        const bytes: Uint8Array = CanvasConverter.toBinary(CanvasTsx.read('<Canvas name="夹具" />'))
        const assets: ReadonlyArray<readonly [string, string]> = [
          [leftFullPath, 'a'],
          [rightFullPath, 'b'],
        ]
        for (const [assetFullPath, guid] of assets) {
          await mkdir(resolve(assetFullPath, '..'))
          await writeFile(assetFullPath + '.guid', guid.repeat(32))
          await writeFile(assetFullPath, bytes)
        }
        const host: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
        )
        try {
          await rm(leftFullPath)
          await first.promise
          await rm(rightFullPath)
          assert.equal(await host.canvasId('right/ui.canvas'), 'b'.repeat(32))
          release.resolve(true)
          await vi.waitFor(
            async (): Promise<void> => {
              // 首批枚举父目录时可能已发现两次删除，仍需等待第二批通知实际交付。
              assert.deepEqual(
                delivered.filter((path: string): boolean => path.endsWith('.canvas')),
                ['left/ui.canvas', 'right/ui.canvas'],
              )
              await assert.rejects(host.canvasId('right/ui.canvas'), {
                message: 'Canvas 实体未命中：right/ui.canvas',
              })
            },
            { timeout: 3000 },
          )
          await assert.rejects(host.canvasId('left/ui.canvas'), {
            message: 'Canvas 实体未命中：left/ui.canvas',
          })
          for (const directory of ['left', 'right'])
            await assert.rejects(stat(join(workspaceFullPath, directory, 'ui.canvas.guid')), {
              code: 'ENOENT',
            })
          const expected: Set<string> = new Set(
            ['left', 'right'].flatMap((directory: string): string[] => [
              directory,
              directory + '/ui.canvas',
              directory + '/ui.canvas.guid',
            ]),
          )
          for (const path of delivered) assert.ok(expected.has(path), path)
        } finally {
          release.resolve(true)
          await host.close()
        }
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test.each<ViewMode>([ViewMode.Files, ViewMode.Memory])(
      '%s 首次实体装配等待监听 ready，启动期间变化继续交付',
      async (mode: ViewMode): Promise<void> => {
        await mkdir('_build/tests', { recursive: true })
        const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-ready-'))
        const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const watching: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
        const snapshots: EntitySnapshot[] = []
        const startupLogs: StartupPerformance[] = []
        const stageSchema: z.ZodType<StartupStage> = z.object({ stage: z.string() })
        const workSchema: z.ZodType<StartupWork> = z.object({
          canvasCount: z.number(),
          entityCount: z.number(),
          viewCount: z.number(),
          computedViewCount: z.number(),
        })
        const startupSchema: z.ZodType<StartupPerformance> = z.object({
          durationMs: z.number(),
          stages: z.array(stageSchema),
          work: workSchema,
        })
        const makeWatcher: typeof ProjectWatcher.make = ProjectWatcher.make.bind(ProjectWatcher)
        const makeEntities: typeof ProjectEntities.make = ProjectEntities.make.bind(ProjectEntities)
        vi.spyOn(ProjectWatcher, 'make').mockImplementation(
          async (rootFullPath: string): Promise<ProjectWatcher> => {
            const watcher: ProjectWatcher = await makeWatcher(rootFullPath)
            watching.resolve(true)
            await release.promise
            return watcher
          },
        )
        vi.spyOn(ProjectEntities, 'make').mockImplementation(
          async (...args: Parameters<typeof makeEntities>): Promise<ProjectEntities> => {
            const entities: ProjectEntities = await makeEntities(...args)
            snapshots.push(entities.snapshot())
            return entities
          },
        )
        try {
          await writeFile(
            join(workspaceFullPath, 'setting.json'),
            'guid: ready\nname: 启动\nmainMap: ""',
          )
          const opening: Promise<Host> = Host.open(
            workspaceFullPath,
            mode,
            pino(
              { level: 'info' },
              {
                write(line: string): void {
                  const entry: unknown = JSON.parse(line)
                  if (
                    typeof entry === 'object' &&
                    entry !== null &&
                    'event' in entry &&
                    entry.event === 'host-startup' &&
                    'performance' in entry
                  )
                    startupLogs.push(startupSchema.parse(entry.performance))
                },
              },
            ),
          )
          try {
            await watching.promise
            assert.deepEqual(snapshots, [])
            const guid: string = 'a'.repeat(32)
            const canvasFullPath: string = join(workspaceFullPath, 'ui.canvas')
            const html: string = '<Canvas name="启动"></Canvas>'
            await writeFile(canvasFullPath, CanvasConverter.toBinary(CanvasTsx.read(html)))
            await writeFile(canvasFullPath + '.guid', guid)
            release.resolve(true)
            const host: Host = await opening
            const timing: StartupPerformance = Option.getOrThrow(
              Option.fromUndefinedOr(startupLogs[0]),
            )
            assert.ok(timing.durationMs > 0)
            assert.equal(timing.work.canvasCount, 1)
            assert.ok(timing.work.entityCount > 0)
            assert.ok(timing.work.viewCount > 0)
            assert.equal(timing.work.computedViewCount, timing.work.viewCount)
            assert.ok(
              timing.stages.some((entry: StartupStage): boolean => entry.stage === 'watch-ready'),
            )
            assert.ok(
              timing.stages.some(
                (entry: StartupStage): boolean => entry.stage === 'entity-initial-scan',
              ),
            )
            assert.equal(
              timing.stages.some((entry: StartupStage): boolean => entry.stage === 'view-delivery'),
              mode === ViewMode.Files,
            )
            assert.equal((await host.readWorkspaceStatus()).settings.name, '启动')
            assert.deepEqual(
              snapshots.flatMap((snapshot: EntitySnapshot): readonly string[] =>
                snapshot.entities.map((entity: FileEntity): string => entity.relativePath),
              ),
              ['setting.json', 'ui.canvas'],
            )
            await vi.waitFor(
              async (): Promise<void> => {
                assert.equal((await host.readCanvas(guid)).document.name, '启动')
              },
              { timeout: 3000 },
            )
            await writeFile(
              canvasFullPath,
              CanvasConverter.toBinary(CanvasTsx.read(html.replace('启动', '后续变化'))),
            )
            await vi.waitFor(
              async (): Promise<void> => {
                assert.equal((await host.readCanvas(guid)).document.name, '后续变化')
              },
              { timeout: 3000 },
            )
          } finally {
            release.resolve(true)
            const host: Host = await opening
            await host.close()
          }
        } finally {
          await rm(workspaceFullPath, { recursive: true })
        }
      },
    )

    test('两个 Host 独立持有工作区与视图模式，查询读到外部修改', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-'))
      try {
        const settingFullPath: string = join(workspaceFullPath, 'setting.json')
        await writeFile(settingFullPath, 'guid: first\nname: 工程\nmainMap: ""', 'utf8')
        const fileHost: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Files,
          pino({ enabled: false }),
        )
        const memoryHost: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
        )
        try {
          assert.equal((await fileHost.readWorkspaceStatus()).viewMode, 'files')
          assert.equal((await memoryHost.readWorkspaceStatus()).viewMode, 'memory')
          await writeFile(settingFullPath, 'guid: changed\nname: 新名称\nmainMap: ""', 'utf8')
          await vi.waitFor(async (): Promise<void> => {
            assert.equal((await fileHost.readWorkspaceStatus()).settings.name, '新名称')
            assert.equal((await memoryHost.readWorkspaceStatus()).settings.guid, 'changed')
          })
        } finally {
          await fileHost.close()
          await memoryHost.close()
        }
        await expect((): Promise<WorkspaceStatus> =>
          fileHost.readWorkspaceStatus(),
        ).rejects.toThrow('Host 已关闭')
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test('工程设置缺失时启动失败，不创建可用 Host', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-missing-'))
      try {
        await assert.rejects((): Promise<Host> =>
          Host.open(workspaceFullPath, ViewMode.Memory, pino({ enabled: false })),
        )
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })
  }
}

/**
 * @anchor backend-container-stack
 * @anchor workspace-computation-concurrency
 */
export class BackendContainerStackTest {
  private constructor() {}

  static {
    test('Host 读取工程状态，支持取消并在关闭后拒绝状态查询', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/host-request-'))
      try {
        await writeFile(
          join(workspaceFullPath, 'setting.json'),
          'guid: named\nname: 具名\nmainMap: ""',
          'utf8',
        )
        const host: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
        )
        try {
          const signal: AbortSignal = new AbortController().signal
          assert.equal((await host.readWorkspaceStatus(signal)).settings.guid, 'named')
          await assert.rejects(host.readWorkspaceStatus(AbortSignal.abort('请求取消')))
          assert.equal((await host.readWorkspaceStatus(signal)).settings.name, '具名')
        } finally {
          await host.close()
        }
        await expect(host.readWorkspaceStatus(new AbortController().signal)).rejects.toThrow(
          'Host 已关闭',
        )
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })
  }
}
