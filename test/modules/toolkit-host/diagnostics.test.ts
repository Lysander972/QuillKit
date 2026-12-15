import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'

import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Result } from 'effect'
import { expect, test } from 'vitest'
import pino from 'pino'
import {
  type DiagnosticsPort,
  type DiagnosticRequest,
} from '../../../src/toolkit/workspace/delivery/inspection/diagnostics/Diagnostics.ts'

import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'

/**
 * @anchor diagnostics-service-contract
 * @anchor host-diagnostics-dispatch
 */
export class DiagnosticsTests {
  private constructor() {}

  static {
    test('仅注入实体即可装配诊断，空范围与显式范围失败且保留请求和工程', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const original: string = 'guid: diagnostics\nname: 诊断\nmainMap: ""'
        await workspace.write('setting.json', original)
        await workspace.write('setting.json.guid', 'e'.repeat(32))
        const revision: string = (await workspace.files.capture()).tree.metadata(
          'setting.json',
        ).revision
        const written: number = workspace.writtenBytes()
        const entries: readonly string[] = await readdir(workspace.fullPath)
        const requests: readonly DiagnosticRequest[] = [[], ['root']].map(
          (entityIds: readonly string[]): DiagnosticRequest => ({
            entityIds,
            baseline: {
              files: [{ relativePath: 'setting.json', revision }],
              directories: [{ relativePath: '.', entries }],
              fixedInputs: [],
            },
          }),
        )
        await (async (): Promise<void> => {
          const service: WorkspaceModule['diagnostics'] = (await workspace.open()).get(
            WorkspaceModule,
          ).diagnostics
          for (const request of requests) {
            const before: DiagnosticRequest = structuredClone(request)
            const result: Result.Result<
              Awaited<ReturnType<DiagnosticsPort['inspect']>>,
              unknown
            > = await Promise.resolve()
              .then((): ReturnType<typeof service.inspect> => service.inspect(request))
              .then(Result.succeed, Result.fail)
            assert.ok(Result.isFailure(result))
            assert.ok(result.failure instanceof Error)
            assert.equal(result.failure.message, '工作区缺少 SDK 平台输入')
            assert.deepEqual(request, before)
          }
        })()
        assert.equal(await readFile(join(workspace.fullPath, 'setting.json'), 'utf8'), original)
        assert.deepEqual(await readdir(workspace.fullPath), entries)
        assert.equal(workspace.writtenBytes(), written)
        assert.equal(
          (await workspace.files.capture()).tree.metadata('setting.json').revision,
          revision,
        )
      } finally {
        await workspace.close()
      }
    })

    test('两种模式的 Host 诊断明确失败，关闭后拒绝调用且工程零写入', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const original: string = 'guid: diagnostics\nname: 诊断\nmainMap: ""'
        await workspace.write('setting.json', original)
        const revision: string = (await workspace.files.capture()).tree.metadata(
          'setting.json',
        ).revision
        const request: DiagnosticRequest = {
          entityIds: ['root'],
          baseline: {
            files: [{ relativePath: 'setting.json', revision }],
            directories: [{ relativePath: '.', entries: ['setting.json'] }],
            fixedInputs: [],
          },
        }
        const before: DiagnosticRequest = structuredClone(request)
        const modes: readonly ViewMode[] = [ViewMode.Files, ViewMode.Memory]
        for (const mode of modes) {
          const host: Host = await Host.open(workspace.fullPath, mode, pino({ enabled: false }))
          const controller: AbortController = new AbortController()
          const originalEntries: readonly string[] = await readdir(workspace.fullPath)
          const written: number = workspace.writtenBytes()
          try {
            await assert.rejects(host.inspect(request, controller.signal), {
              message: '工作区缺少 SDK 平台输入',
            })
            assert.deepEqual(request, before)
          } finally {
            await host.close()
          }
          await expect(host.inspect(request, controller.signal)).rejects.toThrow('Host 已关闭')
          assert.deepEqual(await readdir(workspace.fullPath), originalEntries)
          assert.equal(workspace.writtenBytes(), written)
        }
        assert.equal(await readFile(join(workspace.fullPath, 'setting.json'), 'utf8'), original)
      } finally {
        await workspace.close()
      }
    })
  }
}
