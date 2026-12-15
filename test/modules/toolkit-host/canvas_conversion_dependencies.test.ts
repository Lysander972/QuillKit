import { Result } from 'effect'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { LogicalDiagnosticKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import assert from 'node:assert/strict'
import { test } from 'vitest'
import { Option } from 'effect'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'

import type { CanvasConversionPort } from '../../../src/toolkit/workspace/delivery/presentation/conversion/canvas/CanvasConversion.ts'
import type { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import type { EntitySnapshot, FileEntity } from '../../../src/toolkit/project/FileEntities.ts'
import { MoveEntity, DeleteEntity } from '../../../src/toolkit/project/LogicalEntities.ts'
import type {
  LogicalEntity,
  LogicalEntitySnapshot,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import type { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { CanvasTestWorkspace } from '../toolkit-file-support/CanvasTestWorkspace.ts'

/**
 * @anchor canvas-conversion-dependencies
 * @anchor workspace-canvas-computation-shortcuts
 */
export class CanvasFileDependencyTests {
  private constructor() {}

  static {
    test('图片与 Spine 资源变化不改变纯转换结果', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasConversionPort = fixture.conversion
        const entities: ProjectEntities = fixture.entities
        const workspace: FileTestWorkspace = fixture.workspace
        const relativePaths: readonly string[] = [
          'picture.png',
          'mask.png',
          'texture.png',
          'animation.atlas',
          'animation.skel',
          'animation.json',
        ]
        const guids: readonly [string, string, string, string, string, string] = [
          '1'.repeat(32),
          '2'.repeat(32),
          '3'.repeat(32),
          '4'.repeat(32),
          '5'.repeat(32),
          '6'.repeat(32),
        ]
        const [picture, mask, texture, atlas, skeleton, json]: typeof guids = guids
        await (async (): Promise<void> => {
          for (const [index, relativePath] of relativePaths.entries()) {
            await workspace.write(relativePath, Uint8Array.of(index, 1))
            await workspace.write(
              relativePath + '.guid',
              Option.getOrThrow(Option.fromNullishOr(guids[index])),
            )
          }
        })()
        await entities.refresh(['.'])
        assert.equal(
          entities
            .snapshot()
            .entities.filter((item: FileEntity): boolean => item.relativePath !== 'setting.json')
            .length,
          6,
        )
        const html: string = `<Canvas name="资源"><UIRawImage name="图片" fileGuid="${picture}" softMaskGuid="${mask}"></UIRawImage><UISpine name="动画" pngGuids={["${texture}", "${texture}"]} atlasGuid="${atlas}" skelGuid="${skeleton}" jsonGuid="${json}"></UISpine></Canvas>`
        const expected: string = CanvasConverter.toInlineBase64(CanvasTsx.read(html))
        assert.equal(await service.tsxToBase64(html), expected)
        assert.equal(await service.tsxToBase64(html), expected)
        assert.equal(fixture.compute.completed, 2)
        for (const [index, relativePath] of relativePaths.entries()) {
          const before: FileEntity = Option.getOrThrow(
            entities.resolve(Option.getOrThrow(Option.fromNullishOr(guids[index]))),
          )
          await workspace.write(relativePath, Uint8Array.of(index, 2))
          await entities.refresh(['.'])
          assert.equal(
            entities
              .snapshot()
              .entities.some(
                (entity: FileEntity): boolean =>
                  entity.relativePath === relativePath && entity.revision !== before.revision,
              ),
            true,
          )
          assert.equal(await service.tsxToBase64(html), expected)
          assert.equal(fixture.compute.completed, index + 3)
        }
        const before: FileEntity = Option.getOrThrow(entities.resolve('1'.repeat(32)))
        await workspace.write('picture.png', Uint8Array.of(0, 2))
        await entities.refresh(['.'])
        assert.equal(
          entities
            .snapshot()
            .entities.some(
              (entity: FileEntity): boolean =>
                entity.relativePath === 'picture.png' && entity.revision !== before.revision,
            ),
          true,
        )
        assert.equal(await service.tsxToBase64(html), expected)
        const snapshot: EntitySnapshot = entities.snapshot()
        await workspace.write('unrelated.txt', '无关')
        await entities.refresh(['.'])
        const current: EntitySnapshot = entities.snapshot()
        assert.notEqual(current, snapshot)
        assert.equal(
          current.directories.some((directory: EntitySnapshot['directories'][number]): boolean =>
            directory.entries.some(
              (entry: EntitySnapshot['directories'][number]['entries'][number]): boolean =>
                entry.relativePath === 'unrelated.txt',
            ),
          ),
          true,
        )
        assert.equal(await service.tsxToBase64(html), expected)
        assert.equal(fixture.compute.completed, relativePaths.length + 4)
      })()
    })

    test('资源身份变化由实体层校验，纯格式转换保持稳定', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasConversionPort = fixture.conversion
        const entities: ProjectEntities = fixture.entities
        const workspace: FileTestWorkspace = fixture.workspace
        const guid: string = '1'.repeat(32)
        const html: string = `<Canvas name="身份"><UIRawImage name="图片" fileGuid="${guid}"></UIRawImage></Canvas>`
        await service.tsxToBase64(html)
        await (async (): Promise<void> => {
          await workspace.write('image.png', Uint8Array.of(1))
          await workspace.write('image.png.guid', guid)
        })()
        await entities.refresh(['.'])
        assert.equal(
          entities.snapshot().entities.some((entity: FileEntity): boolean => entity.guid === guid),
          true,
        )
        await service.tsxToBase64(html)
        assert.equal(fixture.compute.completed, 2)
        const baseline: FileEntity = Option.getOrThrow(entities.resolve(guid))
        await entities.commit(entities.prepare(baseline, Uint8Array.of(2)))
        const stale: Result.Result<Uint8Array, unknown> = await Promise.resolve()
          .then((): ReturnType<typeof entities.read> => entities.read(baseline))
          .then(Result.succeed, Result.fail)
        assert.deepEqual(Result.getOrThrow(stale), Uint8Array.of(1))
        await service.tsxToBase64(html)
        assert.equal(fixture.compute.completed, 3)
        const logical: LogicalEntitySnapshot = entities.logicalSnapshot()
        const image: LogicalEntity = Option.getOrThrow(
          Option.fromNullishOr(
            logical.entities.find(
              (entity: LogicalEntity): boolean => entity.primaryRelativePath === 'image.png',
            ),
          ),
        )
        await entities.commit(
          entities.prepareOperation(logical, new MoveEntity(image.id, 'root', 'renamed.png')),
        )
        await service.tsxToBase64(html)
        assert.equal(fixture.compute.completed, 4)
        await (async (): Promise<void> => {
          await workspace.write('duplicate.png', Uint8Array.of(2))
          await workspace.write('duplicate.png.guid', guid)
        })()
        await entities.refresh(['.'])
        assert.equal(
          entities
            .snapshot()
            .diagnostics.some(
              (diagnostic: EntitySnapshot['diagnostics'][number]): boolean =>
                diagnostic.kind === LogicalDiagnosticKind.DuplicateGuid,
            ),
          true,
        )
        assert.equal(
          await service.tsxToBase64(html),
          CanvasConverter.toInlineBase64(CanvasTsx.read(html)),
        )
        await workspace.write('duplicate.png.guid', '9'.repeat(32))
        await entities.refresh(['.'])
        const snapshot: EntitySnapshot = entities.snapshot()
        assert.equal(
          snapshot.entities.some((entity: FileEntity): boolean => entity.guid === '9'.repeat(32)),
          true,
        )
        assert.equal(
          snapshot.diagnostics.every(
            (diagnostic: EntitySnapshot['diagnostics'][number]): boolean =>
              diagnostic.kind !== LogicalDiagnosticKind.DuplicateGuid,
          ),
          true,
        )
        const resolvedSnapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
        const duplicate: LogicalEntity = Option.getOrThrow(
          Option.fromNullishOr(
            resolvedSnapshot.entities.find(
              (entity: LogicalEntity): boolean => entity.primaryRelativePath === 'duplicate.png',
            ),
          ),
        )
        await entities.commit(
          entities.prepareOperation(resolvedSnapshot, new DeleteEntity(duplicate.id)),
        )
        const finalSnapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
        const renamed: LogicalEntity = Option.getOrThrow(
          Option.fromNullishOr(
            finalSnapshot.entities.find(
              (entity: LogicalEntity): boolean => entity.primaryRelativePath === 'renamed.png',
            ),
          ),
        )
        await entities.commit(
          entities.prepareOperation(finalSnapshot, new DeleteEntity(renamed.id)),
        )
        await service.tsxToBase64(html)
        assert.equal(fixture.compute.completed, 6)
      })()
    })
  }
}

/** @anchor canvas-conversion-dependencies */
export class CanvasDependencyFailureTests {
  private constructor() {}

  static {
    test('真实转换失败不缓存，关闭作用域后拒绝交付', async (): Promise<void> => {
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasConversionPort = fixture.conversion
        const invalid: string = '<Canvas name="失败"><UIUnknown /></Canvas>'
        assert.ok(
          Result.isFailure(
            await Promise.resolve()
              .then((): ReturnType<typeof service.tsxToBase64> => service.tsxToBase64(invalid))
              .then(Result.succeed, Result.fail),
          ),
        )
        assert.ok(
          Result.isFailure(
            await Promise.resolve()
              .then((): ReturnType<typeof service.tsxToBase64> => service.tsxToBase64(invalid))
              .then(Result.succeed, Result.fail),
          ),
        )
        assert.equal(fixture.compute.completed, 2)
        const otherFixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const other: CanvasConversionPort = otherFixture.conversion
        const html: string = '<Canvas name="正常" />'
        assert.equal(
          await other.tsxToBase64(html),
          CanvasConverter.toInlineBase64(CanvasTsx.read(html)),
        )
        await otherFixture[Symbol.asyncDispose]()
        assert.ok(
          Result.isFailure(
            await Promise.resolve()
              .then((): ReturnType<typeof other.tsxToBase64> => other.tsxToBase64(html))
              .then(Result.succeed, Result.fail),
          ),
        )
      })()
    })
  }
}
