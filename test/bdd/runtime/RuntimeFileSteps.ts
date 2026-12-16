import { firstValueFrom } from 'rxjs'
import { availableParallelism } from 'node:os'
import assert from 'node:assert/strict'
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { Option, Result } from 'effect'

import pino from 'pino'
import { z } from 'zod'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { PatchMatcher, PatchMatchFailure, type PatchEdit } from '../../../src/mcp/PatchMatcher.ts'
import {
  FinishedInvocationEvent,
  InvocationOutcome,
  InvocationRecordsService,
  StartedInvocationEvent,
  type InvocationRecord,
  type InvocationStatistics,
} from '../../../src/toolkit/workspace/host/composition/invocations/InvocationRecords.ts'
import { RuntimePerformance } from '../../../src/toolkit/workspace/compute/performance/RuntimePerformance.ts'
import type { FileMetadata } from '../../../src/toolkit/workspace/state/files/FileContracts.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import { EntityChange } from '../../../src/toolkit/workspace/state/entities/transactions/EntityChange.ts'
import type { ProjectFileTree } from '../../../src/toolkit/workspace/state/files/ProjectFileTree.ts'
import type { RequirementSteps } from '../../../tools/cli/requirements/RequirementSteps.ts'
interface PatchWorld {
  result: Result.Result<string, unknown>
}
interface PatchInput {
  readonly source: string
  readonly edits: readonly PatchEdit[]
}
interface InvocationPerformanceWorld {
  statistics: InvocationStatistics
}
interface InvocationTerminalWorld {
  repeated: Result.Result<InvocationRecord, unknown>
  published: readonly InvocationRecord[]
}
interface VersionedFileWorld {
  fixture: Option.Option<string>
  relativePath: string
  original: Buffer
  updated: Buffer
  revision: string
  files: ProjectFiles
  tree: ProjectFileTree
}
export class RuntimeFileSteps {
  private constructor() {}
  public static register(this: void, steps: RequirementSteps): void {
    steps.Before(function (this: VersionedFileWorld): void {
      this.fixture = Option.none()
    })
    steps.After(function (this: VersionedFileWorld): void {
      if (Option.isSome(this.fixture)) rmSync(this.fixture.value, { recursive: true })
    })
    steps.When(
      '工程文件 {string} 的初始字节为 {string}',
      async function (this: VersionedFileWorld, relativePath: string, hex: string): Promise<void> {
        mkdirSync(resolve('_build/tests'), { recursive: true })
        const projectFullPath: string = mkdtempSync(resolve('_build/tests/bdd-files-'))
        this.fixture = Option.some(projectFullPath)
        this.relativePath = relativePath
        this.original = Buffer.from(hex, 'hex')
        this.files = ProjectFiles.open(
          await PlatformFiles.open(projectFullPath, availableParallelism()),
        )
        writeFileSync(join(projectFullPath, relativePath), this.original)
        this.tree = await (await this.files.capture()).tree
        this.revision = this.tree.metadata(relativePath).revision
      },
    )
    steps.Then(
      '取得文件树后在磁盘替换正文为 {string}',
      function (this: VersionedFileWorld, hex: string): void {
        this.updated = Buffer.from(hex, 'hex')
        const targetFullPath: string = join(Option.getOrThrow(this.fixture), this.relativePath)
        const replacementFullPath: string = targetFullPath + '.new'
        writeFileSync(replacementFullPath, this.updated)
        renameSync(replacementFullPath, targetFullPath)
      },
    )
    steps.Then(
      '原树仍交付初始字节，新树交付替换后的字节',
      async function (this: VersionedFileWorld): Promise<void> {
        const next: ProjectFileTree = await (await this.files.capture()).tree
        assert.deepEqual(Buffer.from(this.tree.read(this.relativePath)), this.original)
        assert.deepEqual(Buffer.from(await next.read(this.relativePath)), this.updated)
      },
    )
    steps.Then(
      '文件树保留大小并拒绝读取未维护正文',
      async function (this: VersionedFileWorld): Promise<void> {
        const metadata: FileMetadata = this.tree.metadata(this.relativePath)
        assert.equal(metadata.size, BigInt(this.original.byteLength))
        assert.throws(() => this.tree.read(this.relativePath), {
          message: '文件类型不由 Toolkit 维护正文: ' + this.relativePath,
        })
      },
    )
    steps.Then(
      '修改已交付的字节副本不改变后续读取',
      async function (this: VersionedFileWorld): Promise<void> {
        const first: Uint8Array = this.tree.read(this.relativePath)
        assert.deepEqual(Buffer.from(first), this.original)
        first.fill(0)
        await RuntimeFileSteps.assertCurrentFileBytes(this, this.original)
      },
    )
    steps.When(
      '在工程中创建指向真实目录的链接及版本库、依赖和隐藏条目',
      function (this: VersionedFileWorld): void {
        const projectFullPath: string = Option.getOrThrow(this.fixture)
        for (const name of ['真实目录', '.git', '.svn', 'node_modules']) {
          const directoryFullPath: string = join(projectFullPath, name)
          mkdirSync(directoryFullPath)
          writeFileSync(join(directoryFullPath, '条目.bin'), 'data')
        }
        symlinkSync(join(projectFullPath, '真实目录'), join(projectFullPath, '链接'), 'junction')
        writeFileSync(join(projectFullPath, '.gitignore'), 'hidden')
      },
    )
    steps.Then(
      '工程文件服务只枚举真实目录和资源，并将屏蔽项视为不存在',
      async function (this: VersionedFileWorld): Promise<void> {
        this.tree = await (await this.files.capture()).tree
        const entries: readonly FileMetadata[] = this.tree.directory('.')
        assert.deepEqual(
          entries.map((entry: FileMetadata): string => entry.relativePath),
          ['真实目录', this.relativePath],
        )
        for (const relativePath of [
          '链接',
          '链接/条目.bin',
          '.git/条目.bin',
          '.svn/条目.bin',
          'node_modules/条目.bin',
          '.gitignore',
        ]) {
          assert.equal(Option.isNone(this.tree.find(relativePath)), true)
        }
      },
    )
    steps.Then(
      '另一个文件在被枚举后读取元数据前删除，枚举仍交付资源',
      async function (this: VersionedFileWorld): Promise<void> {
        const deletedRelativePath: string = '删除.bin'
        const deletedFullPath: string = join(Option.getOrThrow(this.fixture), deletedRelativePath)
        writeFileSync(deletedFullPath, this.original)
        const entries: readonly FileMetadata[] = (
          await this.files.capture(
            Option.none(),
            Option.none(),
            (relativePath: string): boolean => {
              if (relativePath === deletedRelativePath) unlinkSync(deletedFullPath)
              return true
            },
          )
        ).tree.directory('.')
        assert.deepEqual(
          entries.map((entry: FileMetadata): string => entry.relativePath),
          [this.relativePath],
        )
        this.tree = await (await this.files.capture()).tree
        assert.ok(Option.isNone(this.tree.find(deletedRelativePath)))
        await RuntimeFileSteps.assertCurrentFileBytes(this, this.original)
      },
    )
    steps.Then(
      '按原版本读取返回初始字节',
      async function (this: VersionedFileWorld): Promise<void> {
        const bytes: Uint8Array = this.tree.read(this.relativePath)
        assert.deepEqual(Buffer.from(bytes), this.original)
      },
    )
    steps.When('为该工程文件增删硬链接', async function (this: VersionedFileWorld): Promise<void> {
      const projectFullPath: string = Option.getOrThrow(this.fixture)
      const linkFullPath: string = join(projectFullPath, '暂存链接.bin')
      linkSync(join(projectFullPath, this.relativePath), linkFullPath)
      const linked: FileMetadata = (await this.files.capture()).tree.metadata(this.relativePath)
      assert.equal(linked.revision, this.revision)
      await RuntimeFileSteps.assertCurrentFileBytes(this, this.original)
      unlinkSync(linkFullPath)
      const after: FileMetadata = (await this.files.capture()).tree.metadata(this.relativePath)
      assert.equal(after.revision, this.revision)
    })
    steps.Then(
      '重写相同字节返回未写入且文件版本不变',
      async function (this: VersionedFileWorld): Promise<void> {
        const written: boolean = await RuntimeFileSteps.writeOriginalRevision(this, this.original)
        assert.equal(written, false)
        const metadata: FileMetadata = (await this.files.capture()).tree.metadata(this.relativePath)
        assert.equal(metadata.revision, this.revision)
      },
    )
    steps.When(
      '按原版本将该工程文件更新为 {string}',
      async function (this: VersionedFileWorld, hex: string): Promise<void> {
        this.updated = Buffer.from(hex, 'hex')
        const changed: boolean = await RuntimeFileSteps.writeOriginalRevision(this, this.updated)
        assert.equal(changed, true)
        this.tree = await (await this.files.capture()).tree
      },
    )
    steps.Then(
      '按原版本再次写入被拒绝，磁盘和文件服务均返回新字节',
      async function (this: VersionedFileWorld): Promise<void> {
        await assert.rejects(RuntimeFileSteps.writeOriginalRevision(this, this.original), {
          code: 'baseline-conflict',
          message: '候选文件基准已变化: ' + this.relativePath,
        })
        const fullPath: string = join(Option.getOrThrow(this.fixture), this.relativePath)
        assert.deepEqual(readFileSync(fullPath), this.updated)
        await RuntimeFileSteps.assertCurrentFileBytes(this, this.updated)
      },
    )
    steps.When(
      '登记一次耗时 {int} 毫秒的成功调用，再登记耗时从 {int} 到 {int} 毫秒的成功调用，每次写入 {int} 字节',
      async function (
        this: InvocationPerformanceWorld,
        oldest: number,
        maximum: number,
        minimum: number,
        bytes: number,
      ): Promise<void> {
        const durations: number[] = [
          oldest,
          ...Array.from(
            { length: maximum - minimum + 1 },
            (_value: unknown, index: number): number => maximum - index,
          ),
        ]
        const performance: RuntimePerformance = new RuntimePerformance()
        performance.add('writtenBytes', bytes)
        const statistics: readonly InvocationStatistics[] = await (async (): Promise<
          readonly InvocationStatistics[]
        > => {
          await using records = InvocationRecordsService.open(pino({ level: 'silent' }))
          for (const [index, durationMs] of durations.entries()) {
            const id: string = String(index)
            records.run(new StartedInvocationEvent(id, 'edit', index))
            records.run(
              new FinishedInvocationEvent(
                id,
                index + 1,
                InvocationOutcome.Succeeded,
                [],
                Option.none(),
                Option.some({ ...performance.snapshot(), durationMs }),
              ),
            )
          }
          return records.statistics()
        })()
        assert.equal(statistics.length, 1)
        this.statistics = Option.getOrThrow(Option.fromUndefinedOr(statistics[0]))
      },
    )
    steps.Then(
      '性能统计保留 {int} 个样本，P50 为 {int}，P95 为 {int}，最大值为 {int}，累计写入 {int} 字节',
      function (
        this: InvocationPerformanceWorld,
        count: number,
        p50Ms: number,
        p95Ms: number,
        maxMs: number,
        writtenBytes: number,
      ): void {
        assert.partialDeepStrictEqual(Option.getOrThrow(this.statistics.latency), {
          count,
          p50Ms,
          p95Ms,
          maxMs,
          writtenBytes,
        })
      },
    )
    steps.Then(
      '会话累计有 {int} 次成功',
      function (this: InvocationPerformanceWorld, count: number): void {
        assert.equal(this.statistics.succeeded, count)
      },
    )
    steps.When(
      '调用 {string} 以诊断 {string} 失败后再次登记成功',
      async function (
        this: InvocationTerminalWorld,
        id: string,
        diagnostic: string,
      ): Promise<void> {
        const terminal: InvocationTerminalWorld =
          await (async (): Promise<InvocationTerminalWorld> => {
            await using records = InvocationRecordsService.open(pino({ level: 'silent' }))
            records.run(new StartedInvocationEvent(id, 'edit', 1))
            records.run(new FinishedInvocationEvent(id, 2, InvocationOutcome.Failed, [diagnostic]))
            const repeated: InvocationTerminalWorld['repeated'] = await Promise.resolve()
              .then(() =>
                records.run(new FinishedInvocationEvent(id, 3, InvocationOutcome.Succeeded, [])),
              )
              .then(Result.succeed, Result.fail)
            return {
              repeated,
              published: await firstValueFrom(records.changes()),
            }
          })()
        this.repeated = terminal.repeated
        this.published = terminal.published
      },
    )
    steps.Then('重复终态被拒绝', function (this: InvocationTerminalWorld): void {
      assert.ok(Result.isFailure(this.repeated))
      const failure: unknown = this.repeated.failure
      assert.ok(failure instanceof Failure)
      assert.equal(failure.code, 'invocation-records')
    })
    steps.Then(
      '订阅仍交付调用 {string} 的失败终态和诊断 {string}',
      function (this: InvocationTerminalWorld, id: string, diagnostic: string): void {
        assert.equal(this.published.length, 1)
        const record: InvocationRecord = Option.getOrThrow(
          Option.fromUndefinedOr(this.published[0]),
        )
        assert.equal(record.invocationId, id)
        const completion: Option.Option.Value<InvocationRecord['completion']> = Option.getOrThrow(
          record.completion,
        )
        assert.equal(completion.outcome, InvocationOutcome.Failed)
        assert.deepEqual(completion.diagnostics, [diagnostic])
      },
    )
    steps.When('应用以下文本补丁', function (this: PatchWorld, source: string): void {
      const { source: text, edits }: PatchInput = RuntimeFileSteps.patchInput.parse(
        JSON.parse(source),
      )
      try {
        this.result = Result.succeed(PatchMatcher.apply(text, edits))
      } catch (failure: unknown) {
        this.result = Result.fail(failure)
      }
    })
    steps.Then('最终文本为', function (this: PatchWorld, expected: string): void {
      assert.deepEqual(this.result, Result.succeed(z.string().parse(JSON.parse(expected))))
    })
    steps.Then(
      '补丁整体失败，诊断为 {string}，编辑序号为 {int}，偏移为',
      function (this: PatchWorld, code: string, editNumber: number, offsets: string): void {
        assert.ok(Result.isFailure(this.result))
        assert.ok(this.result.failure instanceof PatchMatchFailure)
        assert.equal(this.result.failure.code, code)
        assert.deepEqual(this.result.failure.details, {
          editNumber,
          offsets: z.array(z.number().int()).parse(JSON.parse(offsets)),
        })
      },
    )
  }
  private static readonly patchInput: z.ZodType<PatchInput> = z.strictObject({
    source: z.string(),
    edits: z.array(
      z.strictObject({ oldText: z.string(), newText: z.string(), replaceAll: z.boolean() }),
    ),
  })
  private static async assertCurrentFileBytes(
    world: VersionedFileWorld,
    expected: Buffer,
  ): Promise<void> {
    const bytes: Uint8Array = await world.tree.read(world.relativePath)
    assert.deepEqual(Buffer.from(bytes), expected)
  }
  private static async writeOriginalRevision(
    world: VersionedFileWorld,
    bytes: Buffer,
  ): Promise<boolean> {
    const change: EntityChange = await EntityChange.open(
      world.tree,
      world.relativePath,
      [{ relativePath: world.relativePath, revision: world.revision }],
      [],
    )
    change.write(world.relativePath, bytes)
    const paths: readonly string[] = await change.commit(world.files)
    return paths.length > 0
  }
}
