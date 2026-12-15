import { availableParallelism } from 'node:os'
import type { FileReference } from '../../../src/toolkit/project/FileEntities.ts'
import assert from 'node:assert/strict'
import { mkdir, mkdtempDisposable } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

import type { DataTable, supportCodeLibraryBuilder } from '@cucumber/cucumber'
import { Option, Result } from 'effect'
import { z } from 'zod'
import { FileText } from '../../../src/toolkit/foundation/text/FileText.ts'
import type { CallEdge } from '../../../src/toolkit/script/analysis/CallGraph.ts'
import {
  ProjectEntities,
  type EntityCandidate,
} from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import type { EntitySemanticSnapshot } from '../../../src/toolkit/workspace/state/entities/sources/EntityReadBaseline.ts'
import type { EntityCommitResult } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import type { ScriptEntity } from '../../../src/toolkit/workspace/state/entities/formats/ScriptEntity.ts'
import type { EncodedEntityFile } from '../../../src/toolkit/workspace/state/entities/formats/FormatEntity.ts'
import { ReferenceViewEntity } from '../../../src/toolkit/workspace/state/entities/formats/ToolkitEntity.ts'
import {
  BaselineConflict,
  type EntityReadBaseline,
  LogicalEntityId,
  LogicalEntityKind,
  UpdateBytes,
  type EntityFileDeclaration,
  type LogicalEntity,
  type LogicalEntitySnapshot,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import type { SemanticPlatformInput } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'

interface ScriptBatchRegistration {
  readonly When: typeof supportCodeLibraryBuilder.methods.When
  readonly Then: typeof supportCodeLibraryBuilder.methods.Then
}

interface ScriptBatchWorld {
  result: Result.Result<readonly ScriptEntity[], Error>
}

interface SemanticSnapshotWorld {
  semantics: EntitySemanticSnapshot
}

interface EntityCandidateWorld {
  preparedBytes: Uint8Array
  finalBytes: Uint8Array
  commit: Result.Result<EntityCommitResult, Error>
}

interface ViewDeliveryWorld {
  expected: readonly [string, Uint8Array][]
  published: readonly [string, Result.Result<Uint8Array, Error>][]
  obsoleteDirectory: Option.Option<unknown>
  previousSource: Uint8Array
  currentSource: Uint8Array
}

export class ScriptBatchSteps {
  private constructor() {}

  public static register(steps: ScriptBatchRegistration): void {
    ScriptBatchSteps.registerCandidate(steps)
    ScriptBatchSteps.registerViewDelivery(steps)
    steps.When(
      '从下列工程文件和 SDK 修订 {string} 读取实体语义快照',
      async function (
        this: SemanticSnapshotWorld,
        revision: string,
        fixture: DataTable,
      ): Promise<void> {
        const sources: readonly [string, string][] = z
          .array(z.tuple([z.string(), z.string()]))
          .parse(fixture.rows())
        const sdk: SemanticPlatformInput = {
          revision,
          declaration: Option.none(),
          platform: { types: [], methods: [], events: [], enums: [], collidable: new Map() },
          coreDeviceTypes: new Map([[LogicalEntityKind.Map, '0']]),
          actionOwners: new Map(),
          callbackRules: [],
        }
        this.semantics = await ScriptBatchSteps.inProject(
          'semantic',
          sources.map(([relativePath]: [string, string]): string => dirname(relativePath)),
          async function (files: ProjectFiles): Promise<EntitySemanticSnapshot> {
            for (const [relativePath, source] of sources)
              await files.write(relativePath, FileText.encode(source), Option.none())
            await using entities = await ProjectEntities.make(files, Option.some(sdk))
            return entities.publishedSemanticSnapshot()
          },
        )
      },
    )
    steps.Then(
      '快照解析出调用 {string}，并保留 SDK 修订 {string} 和下列文件基准',
      function (
        this: SemanticSnapshotWorld,
        methodName: string,
        revision: string,
        baseline: DataTable,
      ): void {
        assert.deepEqual(this.semantics.analysis.unresolved, [])
        assert.deepEqual(
          this.semantics.analysis.edges.map((edge: CallEdge): string => edge.call.functionName),
          [methodName],
        )
        assert.deepEqual(this.semantics.baseline.fixedInputs, [{ name: 'sdk', revision }])
        assert.deepEqual(
          this.semantics.baseline.files
            .map((file: EntityFileDeclaration): string => file.relativePath)
            .sort(),
          baseline.rows().flat().sort(),
        )
      },
    )
    steps.When(
      '按下表读取仓库脚本来源',
      async function (this: ScriptBatchWorld, order: DataTable): Promise<void> {
        this.result = await ScriptBatchSteps.read(order, Option.none())
      },
    )
    steps.When(
      '创建快照后变更伴生文件 {string}，再按下表读取仓库脚本来源',
      async function (
        this: ScriptBatchWorld,
        changedRelativePath: string,
        order: DataTable,
      ): Promise<void> {
        this.result = await ScriptBatchSteps.read(order, Option.some(changedRelativePath))
      },
    )
    steps.Then(
      '批次只交付下列表中的脚本和依赖',
      function (this: ScriptBatchWorld, expected: DataTable): void {
        const scripts: readonly ScriptEntity[] = Result.getOrThrow(this.result)
        assert.deepEqual(
          scripts.map((script: ScriptEntity): string[] => [
            script.ast.header.name,
            script.sourceRelativePath,
            ...script.baseline.files.map(
              (file: EntityFileDeclaration): string => file.relativePath,
            ),
          ]),
          expected.rows(),
        )
      },
    )
    steps.Then(
      '批次中 {string} 的原始正文字节对应以下 UTF-8 文本',
      function (this: ScriptBatchWorld, relativePath: string, expected: string): void {
        const originals: readonly EncodedEntityFile[] = Result.getOrThrow(this.result)
          .flatMap((script: ScriptEntity): readonly EncodedEntityFile[] =>
            script.originals.map((file: FileReference): EncodedEntityFile => ({
              fileRelativePath: file.fileRelativePath,
              bytes: file.copyBytes(),
            })),
          )
          .filter((file: EncodedEntityFile): boolean => file.fileRelativePath === relativePath)
        assert.deepEqual(originals, [
          { fileRelativePath: relativePath, bytes: FileText.encode(expected) },
        ])
      },
    )
  }

  private static registerViewDelivery(steps: ScriptBatchRegistration): void {
    steps.When(
      '发布下列 Toolkit 派生文件，工程已存在被修改的参考文件和失效目录',
      async function (this: ViewDeliveryWorld, declaration: DataTable): Promise<void> {
        const outputs: readonly [string, string][] = z
          .array(z.tuple([z.string(), z.string()]))
          .parse(declaration.rows())
        const modifiedRelativePath: string = 'temp/quillkit/bescript_reference/custom-logic.d.ts'
        const obsoleteRelativePath: string = 'temp/quillkit/views/obsolete'
        const sourceRelativePath: string = 'source.code'
        const original: Uint8Array = FileText.encode('工程源文件')
        const observation: ViewDeliveryWorld = await ScriptBatchSteps.inProject(
          'view-delivery',
          [dirname(modifiedRelativePath), obsoleteRelativePath],
          async function (files: ProjectFiles): Promise<ViewDeliveryWorld> {
            await files.write(sourceRelativePath, original, Option.none())
            await files.write(modifiedRelativePath, FileText.encode('外部修改'), Option.none())
            await files.write(
              obsoleteRelativePath + '/lost.ts',
              FileText.encode('失效产物'),
              Option.none(),
            )
            await using entities = await ProjectEntities.make(files, Option.none())
            const baseline: EntityReadBaseline = {
              files: [
                {
                  relativePath: sourceRelativePath,
                  revision: files.current.metadata(sourceRelativePath).revision,
                },
              ],
              directories: [],
              fixedInputs: [],
            }
            const declared = new Map<string, Promise<ReferenceViewEntity>>()
            for (const [relativePath, source] of outputs)
              declared.set(
                relativePath,
                Promise.resolve(new ReferenceViewEntity(relativePath, baseline, source)),
              )
            await entities.commitDerived(declared)
            const published: [string, Result.Result<Uint8Array, Error>][] = []
            for (const [relativePath] of outputs)
              published.push([
                relativePath,
                await Promise.resolve()
                  .then(() => files.current.read(relativePath))
                  .then(Result.succeed, Result.fail),
              ])
            return {
              expected: outputs.map(
                ([relativePath, source]: [string, string]): [string, Uint8Array] => [
                  relativePath,
                  FileText.encode(source),
                ],
              ),
              published,
              obsoleteDirectory: files.current.find(obsoleteRelativePath),
              previousSource: original,
              currentSource: files.current.read(sourceRelativePath),
            }
          },
        )
        Object.assign(this, observation)
      },
    )
    steps.Then(
      '交付的文件与声明一致，失效目录被清除且源文件保持原字节',
      function (this: ViewDeliveryWorld): void {
        assert.deepEqual(
          this.published.map(
            ([relativePath, result]: [string, Result.Result<Uint8Array, Error>]): [
              string,
              Uint8Array,
            ] => [relativePath, Result.getOrThrow(result)],
          ),
          this.expected,
        )
        assert.ok(Option.isNone(this.obsoleteDirectory))
        assert.deepEqual(this.currentSource, this.previousSource)
      },
    )
  }

  private static registerCandidate(steps: ScriptBatchRegistration): void {
    steps.When(
      '准备修改资源字节，外部修改同一资源后提交旧候选',
      async function (this: EntityCandidateWorld): Promise<void> {
        const relativePath: string = 'resource.png'
        const observation: EntityCandidateWorld = await ScriptBatchSteps.inProject(
          'entity-candidate',
          [],
          async function (files: ProjectFiles): Promise<EntityCandidateWorld> {
            await files.write(relativePath, Uint8Array.of(1), Option.none())
            await files.write(
              relativePath + '.guid',
              FileText.encode('a'.repeat(32)),
              Option.none(),
            )
            await using entities = await ProjectEntities.make(files, Option.none())
            const entityId: string = LogicalEntityId.fromPath(
              LogicalEntityKind.Resource,
              relativePath,
            )
            const candidate: EntityCandidate = entities.prepareOperations(
              entities.logicalSnapshot(),
              relativePath,
              [new UpdateBytes(entityId, Uint8Array.of(2))],
              { files: [], directories: [], fixedInputs: [] },
            )
            const preparedBytes: Uint8Array = files.current.read(relativePath)
            await files.write(
              relativePath,
              Uint8Array.of(3, 4),
              Option.some(files.current.metadata(relativePath).revision),
            )
            await entities.refresh([relativePath])
            const commit: EntityCandidateWorld['commit'] = await Promise.resolve()
              .then(() => entities.commit(candidate))
              .then(Result.succeed, Result.fail)
            return { preparedBytes, commit, finalBytes: files.current.read(relativePath) }
          },
        )
        this.preparedBytes = observation.preparedBytes
        this.finalBytes = observation.finalBytes
        this.commit = observation.commit
      },
    )
    steps.Then(
      '准备保留资源原字节，过期提交报告基准冲突并保留外部写入',
      function (this: EntityCandidateWorld): void {
        assert.deepEqual(this.preparedBytes, Uint8Array.of(1))
        assert.ok(Result.isFailure(this.commit))
        assert.ok(this.commit.failure instanceof BaselineConflict)
        assert.deepEqual(this.finalBytes, Uint8Array.of(3, 4))
      },
    )
  }

  private static async inProject<Output>(
    name: string,
    directories: readonly string[],
    run: (files: ProjectFiles) => Promise<Output>,
  ): Promise<Output> {
    await mkdir(resolve('_build/tests'), { recursive: true })
    await using fixture: Awaited<ReturnType<typeof mkdtempDisposable>> = await mkdtempDisposable(
      resolve('_build/tests/bdd-' + name + '-'),
    )
    for (const relativePath of directories)
      await mkdir(resolve(fixture.path, relativePath), { recursive: true })
    const files: ProjectFiles = ProjectFiles.open(
      await PlatformFiles.open(fixture.path, availableParallelism()),
    )
    await files.capture()
    return await run(files)
  }

  private static async read(
    order: DataTable,
    changedRelativePath: Option.Option<string>,
  ): Promise<Result.Result<readonly ScriptEntity[], Error>> {
    const names: readonly string[] = z
      .array(z.tuple([z.string()]))
      .parse(order.rows())
      .map(([name]: [string]): string => name)
    return ScriptBatchSteps.inProject(
      'script-batch',
      [],
      async function (files: ProjectFiles): Promise<Result.Result<readonly ScriptEntity[], Error>> {
        const sources: readonly (readonly [string, string])[] = [
          ['first', 'a'],
          ['second', 'b'],
        ]
        for (const [name, guidCharacter] of sources) {
          const source: string = 'begincode\nname:' + name + '\nlines:\nendcode'
          await files.write(name + '.code', FileText.encode(source), Option.none())
          await files.write(
            name + '.code.guid',
            FileText.encode(guidCharacter.repeat(32)),
            Option.none(),
          )
        }
        await using entities = await ProjectEntities.make(files, Option.none())
        const snapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
        const ids: readonly string[] = names.map(
          (name: string): string =>
            Option.getOrThrow(
              Option.fromUndefinedOr(
                snapshot.entities.find(
                  (entity: LogicalEntity): boolean => entity.primaryRelativePath === name,
                ),
              ),
            ).id,
        )
        if (Option.isSome(changedRelativePath)) {
          await files.write(
            changedRelativePath.value,
            FileText.encode('c'.repeat(32)),
            Option.some(files.current.metadata(changedRelativePath.value).revision),
          )
        }
        return await Promise.resolve()
          .then(() => entities.scripts(snapshot, ids))
          .then(Result.succeed, Result.fail)
      },
    )
  }
}
