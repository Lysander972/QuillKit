import { WorkspaceModule } from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'

import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'vitest'
import { Result } from 'effect'
import type { EntityFileMetadata } from '../../../src/toolkit/project/FileEntities.ts'
import {
  NavigationQueryRequest,
  DocumentDiagnosticsRequest,
  type LanguageQueriesPort,
  type LanguageDocument,
  type LanguageQueryRequest,
} from '../../../src/toolkit/workspace/delivery/presentation/language/LanguageQueries.ts'

import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { LanguageNavigationKind } from '../../../src/toolkit/workspace/delivery/presentation/language/LanguageQueries.ts'

/**
 * @anchor language-query-contract
 * @anchor host-language-dispatch
 */
export class LanguageQueriesTest {
  private constructor() {}

  static {
    test('缺少 SDK 的语言查询保留文本、基准及工程', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const original: string = 'guid: language\nname: 查询\nmainMap: ""'
        await workspace.write('setting.json', original)
        await workspace.write('setting.json.guid', 'e'.repeat(32))
        const files: ProjectFiles = workspace.files
        const controller: AbortController = new AbortController()
        const sourceMetadata: EntityFileMetadata = (await files.capture()).tree.metadata(
          'setting.json',
        )

        const revision: string = sourceMetadata.revision

        const written: number = workspace.writtenBytes()
        const document: LanguageDocument = Object.freeze({
          entityId: 'device',
          documentRelativePath: 'views/查询.ts',
          text: 'namespace 查询 {}\n',
          textVersion: 7,
          baseline: Object.freeze({
            files: Object.freeze([Object.freeze({ relativePath: 'setting.json', revision })]),
            directories: [{ relativePath: '.', entries: await readdir(workspace.fullPath) }],
            fixedInputs: [{ name: 'platform', revision: 'platform-v1' }],
          }),
        })
        const originalDocument: LanguageDocument = structuredClone(document)
        const requests: readonly LanguageQueryRequest[keyof LanguageQueryRequest][] = [
          new NavigationQueryRequest(
            LanguageNavigationKind.Definition,
            Object.freeze({ line: 0, character: 10 }),
            document,
            controller.signal,
          ),
          new NavigationQueryRequest(
            LanguageNavigationKind.References,
            Object.freeze({ line: 0, character: 10 }),
            document,
            controller.signal,
          ),
          new NavigationQueryRequest(
            LanguageNavigationKind.Hover,
            Object.freeze({ line: 0, character: 10 }),
            document,
            controller.signal,
          ),
          new DocumentDiagnosticsRequest(document, controller.signal),
        ]
        await (async (): Promise<void> => {
          const service: LanguageQueriesPort = (await workspace.open()).get(
            WorkspaceModule,
          ).language
          for (const request of requests) {
            Object.freeze(request)
            const result: Result.Result<unknown, unknown> = await Promise.resolve()
              .then((): ReturnType<typeof service.query> => service.query(request))
              .then(Result.succeed, Result.fail)
            assert.ok(Result.isFailure(result))
            assert.ok(result.failure instanceof Error)
            assert.equal(result.failure.message, '工作区缺少 SDK 平台输入')
            assert.deepEqual(request.document, originalDocument)
            assert.equal(request.signal, controller.signal)
            assert.equal(request.signal.aborted, false)
            if (request instanceof NavigationQueryRequest) {
              assert.deepEqual(request.position, { line: 0, character: 10 })
            }
          }
        })()
        assert.equal(await readFile(join(workspace.fullPath, 'setting.json'), 'utf8'), original)
        assert.deepEqual(await readdir(workspace.fullPath), ['setting.json', 'setting.json.guid'])
        assert.equal(workspace.writtenBytes(), written)
        assert.equal((await files.capture()).tree.metadata('setting.json').revision, revision)
      } finally {
        await workspace.close()
      }
    })
  }
}
