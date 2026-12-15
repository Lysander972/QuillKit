import type { MockInstance } from 'vitest'
import { firstValueFrom } from 'rxjs'
import { expect, test, vi } from 'vitest'

import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'

import pino from 'pino'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import type { WorkspaceStatus } from '../../../src/toolkit/workspace/host/composition/WorkspaceStatus.ts'

import {
  FrontendContainer,
  type FrontendComponent,
} from '../../../src/frontend/plugin/FrontendContainer.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

/** @anchor frontend-component-layer */
enum CloseSource {
  Request = 'request',
  Component = 'component',
  Container = 'container',
}

/**
 * @anchor frontend-container-layer
 * @anchor frontend-component-layer
 */
export class FrontendContainerTest {
  private constructor() {}

  static {
    test('具名组件资源持有同一 Host，状态请求读取实际变化，关闭只释放所属前端资源', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/frontend-stack-'))
      try {
        const settingFullPath: string = join(workspaceFullPath, 'setting.json')
        await writeFile(settingFullPath, 'guid: first\nname: 工程\nmainMap: ""', 'utf8')
        const frontendContainer: FrontendContainer = new FrontendContainer()
        const host: Host = await Host.open(
          workspaceFullPath,
          ViewMode.Files,
          pino({ enabled: false }),
        )
        try {
          const first: FrontendComponent = await frontendContainer.openComponent(host)
          const second: FrontendComponent = await frontendContainer.openComponent(host)
          try {
            assert.equal(first.host(), host)
            assert.equal(second.host(), host)
            assert.notEqual(first, second)
            const signal: AbortSignal = new AbortController().signal
            const before: WorkspaceStatus = await first.readWorkspaceStatus(signal)
            assert.deepEqual(before, {
              viewMode: 'files',
              settings: { guid: 'first', name: '工程', mainMap: '' },
            })
            await writeFile(settingFullPath, 'guid: changed\nname: 新工程\nmainMap: map', 'utf8')
            await vi.waitFor(async (): Promise<void> => {
              assert.equal((await second.readWorkspaceStatus(signal)).settings.name, '新工程')
            })
            const after: WorkspaceStatus = await second.readWorkspaceStatus(signal)
            assert.deepEqual(after, {
              viewMode: 'files',
              settings: { guid: 'changed', name: '新工程', mainMap: 'map' },
            })
            await assert.rejects(first.readWorkspaceStatus(AbortSignal.abort('请求取消')))
            await first.close()
            expect((): Host => first.host()).toThrow('前端组件已关闭')
            await expect(first.readWorkspaceStatus(signal)).rejects.toThrow('前端组件已关闭')
            assert.deepEqual(await second.readWorkspaceStatus(signal), after)
            await frontendContainer.close()
            await expect(frontendContainer.openComponent(host)).rejects.toThrow('前端容器已关闭')
            expect((): Host => second.host()).toThrow('前端容器已关闭')
            assert.deepEqual(await host.readWorkspaceStatus(), after)
            assert.deepEqual(await Promise.all([firstValueFrom(host.invocationChanges())]), [[]])
          } finally {
            await first.close()
            await second.close()
          }
        } finally {
          await frontendContainer.close()
          await host.close()
        }
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })
  }
}

/** @anchor frontend-component-layer */
export class FrontendRequestScopeTest {
  private constructor() {}

  static {
    test.each<CloseSource>([CloseSource.Request, CloseSource.Component, CloseSource.Container])(
      '%s 取消传到实际 Host 读取操作，并释放正在运行的前端请求',
      async (closeSource: CloseSource): Promise<void> => {
        await mkdir('_build/tests', { recursive: true })
        const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/frontend-scope-'))
        try {
          await writeFile(
            join(workspaceFullPath, 'setting.json'),
            'guid: scope\nname: 取消验证\nmainMap: ""',
            'utf8',
          )
          const frontendContainer: FrontendContainer = new FrontendContainer()
          const host: Host = await Host.open(
            workspaceFullPath,
            ViewMode.Memory,
            pino({ enabled: false }),
          )
          try {
            const component: FrontendComponent = await frontendContainer.openComponent(host)
            const started: PromiseWithResolvers<void> = Promise.withResolvers()
            let aborted: boolean = false
            const reading: MockInstance<typeof host.readWorkspaceStatus> = vi
              .spyOn(host, 'readWorkspaceStatus')
              .mockImplementationOnce(
                (signal: AbortSignal = new AbortController().signal): Promise<WorkspaceStatus> => {
                  started.resolve()
                  return new Promise<WorkspaceStatus>(
                    (
                      _resolve: (value: WorkspaceStatus) => void,
                      reject: (error: Error) => void,
                    ): void => {
                      signal.addEventListener(
                        'abort',
                        (): void => {
                          aborted = true
                          reject(new DOMException('请求取消', 'AbortError'))
                        },
                        { once: true },
                      )
                    },
                  )
                },
              )
            try {
              const controller: AbortController = new AbortController()
              const pending: Promise<WorkspaceStatus> = component.readWorkspaceStatus(
                controller.signal,
              )
              const rejected: Promise<void> = assert.rejects(pending)
              await started.promise
              switch (closeSource) {
                case CloseSource.Request:
                  controller.abort('请求取消')
                  break
                case CloseSource.Component:
                  await component.close()
                  break
                case CloseSource.Container:
                  await frontendContainer.close()
                  break
              }
              await rejected
              assert.equal(aborted, true)
              reading.mockRestore()
              const current: WorkspaceStatus = await host.readWorkspaceStatus()
              assert.equal(current.settings.name, '取消验证')
              if (closeSource === CloseSource.Request) {
                assert.deepEqual(
                  await component.readWorkspaceStatus(new AbortController().signal),
                  current,
                )
                await host.close()
                assert.equal(component.host(), host)
                await expect(
                  component.readWorkspaceStatus(new AbortController().signal),
                ).rejects.toThrow('Host 已关闭')
              } else {
                await expect(
                  component.readWorkspaceStatus(new AbortController().signal),
                ).rejects.toThrow(
                  closeSource === CloseSource.Container ? '前端容器已关闭' : '前端组件已关闭',
                )
              }
            } finally {
              reading.mockRestore()
              await component.close()
            }
          } finally {
            await frontendContainer.close()
            await host.close()
          }
        } finally {
          await rm(workspaceFullPath, { recursive: true })
        }
      },
    )
  }
}
