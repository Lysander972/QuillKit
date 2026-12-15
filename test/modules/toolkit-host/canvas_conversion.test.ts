import { Result } from 'effect'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { Option } from 'effect'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { StringVar } from '../../../src/toolkit/canvas/CanvasValues.ts'
import type { CanvasDocument, CanvasNode } from '../../../src/toolkit/canvas/CanvasValues.ts'
import { CanvasEntity } from '../../../src/toolkit/workspace/state/entities/formats/CanvasEntity.ts'
import type { CanvasConversionPort } from '../../../src/toolkit/workspace/delivery/presentation/conversion/canvas/CanvasConversion.ts'
import {
  CanvasEntityFixture,
  CanvasTestWorkspace,
} from '../toolkit-file-support/CanvasTestWorkspace.ts'

/** @anchor canvas-service-contract */
export class CanvasContractTests {
  private constructor() {}

  static {
    test('六向连续转换保持纯函数结果，片段不带文档壳', async (): Promise<void> => {
      const html: string =
        '<Canvas name="四向"><UIButton name="按钮" label="甲&乙" color={palette("危险")}></UIButton><UILabel name="文本" text={"第一行\\n第二行"}></UILabel></Canvas>'
      const document: CanvasDocument = CanvasTsx.read(html)
      const entity: CanvasEntity = CanvasEntityFixture.fromDocument(document)
      const fragment: string = CanvasTsx.write(document, Option.none())
      const base64: string = CanvasConverter.toInlineBase64(document)
      const hjson: string = CanvasConverter.toInlineHjson(document)
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasConversionPort = fixture.conversion
        for (let repeat: number = 0; repeat < 2; repeat += 1) {
          assert.equal(await service.toTsx(entity, Option.none()), fragment)
          assert.equal(await service.base64ToTsx(base64), fragment)
          assert.equal(await service.hjsonToTsx(hjson), fragment)
          assert.equal(await service.tsxToBase64(html), base64)
          assert.equal(await service.tsxToHjson(html), hjson)
          assert.deepEqual(
            CanvasConverter.toBinary((await service.fromTsx(html, entity, Option.none())).document),
            CanvasConverter.toBinary(document),
          )
        }
      })()
    })

    test('明确格式入口拒绝错形态和损坏输入，原始错误不驻留', async (): Promise<void> => {
      const html: string = '<Canvas name="有效"></Canvas>'
      const document: CanvasDocument = CanvasTsx.read(html)
      const entity: CanvasEntity = CanvasEntityFixture.fromDocument(document)
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasConversionPort = fixture.conversion
        const invalid: readonly Promise<unknown>[] = [
          service.base64ToTsx(CanvasConverter.toInlineHjson(document)),
          service.hjsonToTsx(CanvasConverter.toInlineBase64(document)),
          service.base64ToTsx('canvas:bad=****'),
          service.hjsonToTsx('==hjson:bad:\n{}=='),
          service.tsxToBase64('<html></html>'),
          service.tsxToHjson('<Canvas name="bad"><Unknown /></Canvas>'),
          service.fromTsx(
            '<Canvas name="bad"><UIRect name="r" color={palette("")}></UIRect></Canvas>',
            entity,
            Option.none(),
          ),
        ]
        for (const result of await Promise.allSettled(invalid))
          assert.equal(result.status, 'rejected')
        const completed: number = fixture.compute.completed
        const invalidTsx: string = '<Canvas name="bad"><Unknown /></Canvas>'
        for (let retry: number = 1; retry <= 2; retry += 1) {
          const failed: Result.Result<string, unknown> = await Promise.resolve()
            .then((): ReturnType<typeof service.tsxToBase64> => service.tsxToBase64(invalidTsx))
            .then(Result.succeed, Result.fail)
          assert.ok(Result.isFailure(failed))
          const error: unknown = Option.getOrThrow(Option.some(failed.failure))
          assert.ok(error instanceof Failure)
          assert.equal(error.code, 'canvas-tsx')
          expect(error.message).toContain('Unknown')
          assert.equal(fixture.compute.completed, completed + retry)
        }
        assert.equal(await service.tsxToBase64(html), CanvasConverter.toInlineBase64(document))
        assert.equal(await service.tsxToBase64(html), CanvasConverter.toInlineBase64(document))
        assert.equal(fixture.compute.completed, completed + 4)
      })()
    })
  }
}

/** @anchor canvas-conversion-result */
export class CanvasEntityResultTests {
  private constructor() {}

  static {
    test('反向保留每次调用基准与来源，模型和字节副本隔离，语义变化重新转换', async (): Promise<void> => {
      const html: string =
        '<Canvas name="编辑"><UILabel name="文本" text="新值"></UILabel></Canvas>'
      const baseline: CanvasEntity = CanvasEntityFixture.fromDocument(
        CanvasTsx.read(html.replace('新值', '旧值')),
      )
      const secondGuid: string = 'b'.repeat(32)
      const secondBaseline: CanvasEntity = new CanvasEntity(
        {
          guid: secondGuid,
          relativePath: 'second.canvas',
          revision: 'second-body',
          guidRelativePath: 'second.canvas.guid',
          guidRevision: 'second-identity',
        },
        CanvasTsx.read(html),
        [
          CanvasEntityFixture.reference(
            'second.canvas',
            CanvasConverter.toBinary(CanvasTsx.read(html)),
          ),
          CanvasEntityFixture.reference('second.canvas.guid', new TextEncoder().encode(secondGuid)),
        ],
        {
          files: [
            { relativePath: 'second.canvas', revision: 'second-body' },
            { relativePath: 'second.canvas.guid', revision: 'second-identity' },
          ],
          directories: [{ relativePath: '', entries: ['second.canvas', 'second.canvas.guid'] }],
          fixedInputs: [{ name: 'platform', revision: 'platform-v2' }],
        },
      )
      await (async (): Promise<void> => {
        await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
        const service: CanvasConversionPort = fixture.conversion
        const first: CanvasEntity = await service.fromTsx(html, baseline, Option.none())
        assert.deepEqual(first.declaration, baseline.declaration)
        assert.deepEqual(first.baseline, baseline.baseline)
        assert.equal(first.originals, baseline.originals)
        const node: CanvasNode = Option.getOrThrow(
          Option.fromNullishOr(first.document.root.children()[0]),
        )
        node.fields.set('text', StringVar.of('独立修改'))
        Option.getOrThrow(Option.fromNullishOr(first.originals[0])).copyBytes().fill(0)
        const second: CanvasEntity = await service.fromTsx(html, secondBaseline, Option.none())
        assert.deepEqual(second.declaration, secondBaseline.declaration)
        assert.deepEqual(second.baseline, secondBaseline.baseline)
        assert.equal(second.id, secondBaseline.id)
        assert.equal(second.sourceRelativePath, secondBaseline.sourceRelativePath)
        assert.deepEqual(second.originals, secondBaseline.originals)
        assert.equal(
          CanvasTsx.write(second.document, Option.none()),
          CanvasTsx.write(CanvasTsx.read(html), Option.none()),
        )
        assert.deepEqual(
          CanvasConverter.toBinary(baseline.document),
          baseline.originals[0]?.copyBytes(),
        )
        assert.notEqual(
          await service.toTsx(first, Option.none()),
          await service.toTsx(second, Option.none()),
        )
        assert.deepEqual(second.encode(), secondBaseline.encode())
      })()
    })
  }
}

interface ReleasedConversion {
  readonly workspace: CanvasTestWorkspace['workspace']
  readonly service: CanvasConversionPort
}

/** @anchor canvas-conversion-test-resources */
export class CanvasResourceTests {
  private constructor() {}

  static {
    test('转换成功和解析失败均关闭服务并释放独占目录', async (): Promise<void> => {
      for (const fails of [false, true]) {
        let released: Option.Option<ReleasedConversion> = Option.none()
        const result: Result.Result<string, unknown> = await Promise.resolve()
          .then((): Promise<string> =>
            (async (): Promise<string> => {
              await using fixture: CanvasTestWorkspace = await CanvasTestWorkspace.make()
              const service: CanvasConversionPort = fixture.conversion
              released = Option.some({ workspace: fixture.workspace, service })
              return await service.tsxToBase64(
                fails ? '<Canvas name="">' : '<Canvas name="资源"></Canvas>',
              )
            })(),
          )
          .then(Result.succeed, Result.fail)
        assert.equal(Result.isFailure(result), fails)
        const fixture: ReleasedConversion = Option.getOrThrow(released)
        await assert.rejects(stat(fixture.workspace.fullPath), { code: 'ENOENT' })
        await expect(fixture.service.tsxToBase64('<Canvas name="关闭"></Canvas>')).rejects.toThrow(
          '工作区计算池已关闭',
        )
      }
    })
  }
}
