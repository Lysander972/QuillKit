import { availableParallelism } from 'node:os'
import { readFile, stat } from 'node:fs/promises'
import pino from 'pino'
import assert from 'node:assert/strict'
import { posix, resolve } from 'node:path'

import { Array as EffectArray, Option } from 'effect'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import { aroundAll, describe, test } from 'vitest'
import { CanvasDocument, CanvasNode, LongVar } from '../../../src/toolkit/canvas/CanvasValues.ts'
import {
  LogicalGuidAsset,
  LogicalEntityKind,
  type LogicalEntitySnapshot,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import type { CanvasEntity } from '../../../src/toolkit/workspace/state/entities/formats/CanvasEntity.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import {
  CanvasPreviewService,
  type CanvasPreviewPort,
} from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreview.ts'
import {
  CanvasPreviewInputs,
  CanvasPreviewFont,
} from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreviewInputs.ts'
import type { CanvasFont } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { CanvasRenderer } from '../../../src/toolkit/canvas/render/CanvasRenderer.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import {
  CanvasCorpusFixtures,
  type BinaryCanvasFixture,
} from '../toolkit-file-support/CanvasCorpus.ts'

interface ProjectPixels {
  readonly nodeIndices: readonly number[]
  readonly timeSeconds: number
  readonly pixels: readonly (readonly [number, number, readonly number[]])[]
}

interface RenderProject {
  readonly backend: CanvasKit
  readonly font: CanvasFont
  readonly entities: ProjectEntities
  readonly snapshot: LogicalEntitySnapshot
  readonly preview: CanvasPreviewPort
  readonly sources: ReadonlyMap<string, LogicalGuidAsset>
}

/** @anchor canvas-render-rabbit-project-pixels */
export class CanvasProjectRenderTest {
  private constructor() {}

  private static readonly samples: ReadonlyMap<string, readonly ProjectPixels[]> = new Map([
    [
      'ui/SceneRabbit.canvas',
      [
        {
          nodeIndices: [0, 0, 0],
          timeSeconds: 0,
          pixels: [
            [300, 240, [235, 215, 194, 255]],
            [260, 270, [215, 192, 169, 255]],
          ],
        },
        {
          nodeIndices: [0, 0, 0],
          timeSeconds: 0.2,
          pixels: [
            [300, 240, [230, 210, 188, 255]],
            [260, 270, [0, 0, 0, 0]],
          ],
        },
      ],
    ],
    [
      'ui/SceneHomeBeaver.canvas',
      [
        {
          nodeIndices: [0, 0, 0],
          timeSeconds: 0,
          pixels: [
            [360, 240, [234, 189, 161, 255]],
            [420, 240, [174, 218, 129, 255]],
            [300, 300, [0, 0, 0, 0]],
          ],
        },
      ],
    ],
    [
      'ui/LevelCanvas.canvas',
      [
        {
          nodeIndices: [0, 4, 0, 4, 1],
          timeSeconds: 0,
          pixels: [
            [310, 360, [239, 240, 236, 255]],
            [280, 360, [0, 0, 0, 0]],
          ],
        },
      ],
    ],
    [
      'ui/SceneObstacle.canvas',
      [
        {
          nodeIndices: [0, 0, 0],
          timeSeconds: 0,
          pixels: [
            [300, 300, [68, 65, 70, 253]],
            [300, 420, [26, 22, 22, 70]],
            [170, 160, [0, 0, 0, 0]],
          ],
        },
      ],
    ],
  ])

  static {
    test('真实实体自愈只清扫独占工程，保留原始语料字节', async (): Promise<void> => {
      const fixtureFullPath: string = resolve('test/data/projects/姓氏玩法/模型/锤子')
      const orphanRelativePath: string = '锤子贴图.png.guid'
      const fixtureGuidFullPath: string = resolve(fixtureFullPath, orphanRelativePath)
      const expected: Buffer = await readFile(fixtureGuidFullPath)
      const workspace: Awaited<ReturnType<typeof CanvasCorpusFixtures.copyProject>> =
        await CanvasCorpusFixtures.copyProject(fixtureFullPath)
      {
        await using project: typeof workspace = workspace
        const guidFullPath: string = resolve(project.path, orphanRelativePath)
        assert.deepEqual(await readFile(guidFullPath), expected)
        const files: ProjectFiles = ProjectFiles.open(
          await PlatformFiles.open(project.path, availableParallelism()),
        )
        await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
        assert.equal(
          entities.logicalSnapshot().entity('resource:锤子.fbx').primaryRelativePath,
          '锤子.fbx',
        )
        await assert.rejects(stat(guidFullPath), { code: 'ENOENT' })
        assert.deepEqual(await readFile(fixtureGuidFullPath), expected)
      }
      await assert.rejects(stat(workspace.path), { code: 'ENOENT' })
    })

    describe('兔兔回家_release 的工程资源出图', (): void => {
      const projectRelativePath: string = 'test/data/projects/兔兔回家_release'
      const canvasRelativePaths: string[] = CanvasCorpusFixtures.binaryCanvasFixtures()
        .filter((fixture: BinaryCanvasFixture): boolean =>
          fixture.relativePath.startsWith(projectRelativePath + '/'),
        )
        .map((fixture: BinaryCanvasFixture): string =>
          posix.relative(projectRelativePath, fixture.relativePath),
        )
      let project: RenderProject
      aroundAll((runSuite: () => Promise<void>): Promise<void> =>
        (async (): Promise<void> => {
          await using scope: AsyncDisposableStack = new AsyncDisposableStack()
          project = await CanvasProjectRenderTest.open(resolve(projectRelativePath), scope)
          assert.deepEqual(new Set(project.sources.keys()), new Set(canvasRelativePaths))
          for (const canvasRelativePath of CanvasProjectRenderTest.samples.keys())
            assert.ok(project.sources.has(canvasRelativePath), canvasRelativePath)
          await runSuite()
        })(),
      )
      test.each(canvasRelativePaths)('%s', (canvasRelativePath: string): Promise<void> =>
        CanvasProjectRenderTest.render(project, canvasRelativePath),
      )
    })
  }

  private static open(
    projectFullPath: string,
    scope: AsyncDisposableStack,
  ): Promise<RenderProject> {
    return (async (): Promise<RenderProject> => {
      const [backend, font]: [CanvasKit, CanvasFont] = await Promise.all([
        CpuTestBackend.initialize(),
        CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf'),
      ])
      const workspace: Awaited<ReturnType<typeof CanvasCorpusFixtures.copyProject>> = scope.use(
        await CanvasCorpusFixtures.copyProject(projectFullPath),
      )
      const files: ProjectFiles = ProjectFiles.open(
        await PlatformFiles.open(workspace.path, availableParallelism()),
      )
      const entities: ProjectEntities = scope.use(await ProjectEntities.make(files, Option.none()))
      const snapshot: LogicalEntitySnapshot = entities.logicalSnapshot()
      const preview: CanvasPreviewPort = scope.use(
        await CanvasPreviewService.open(entities, pino({ enabled: false })),
      )
      const sources: Map<string, LogicalGuidAsset> = new Map()
      for (const source of snapshot.entities)
        if (source instanceof LogicalGuidAsset && source.kind === LogicalEntityKind.Canvas)
          sources.set(source.primaryRelativePath, source)
      return { backend, font, entities, snapshot, preview, sources }
    })()
  }

  private static render(
    { backend, font, entities, snapshot, preview, sources }: RenderProject,
    canvasRelativePath: string,
  ): Promise<void> {
    const source: LogicalGuidAsset = Option.getOrThrow(
      Option.fromUndefinedOr(sources.get(canvasRelativePath)),
    )
    return (async (): Promise<void> => {
      const canvas: CanvasEntity = entities.canvasSource(snapshot, source)
      const input: Parameters<CanvasPreviewPort['render']>[0] = CanvasPreviewInputs.firstFrame(
        {
          sourceEntityId: source.id,
          baseline: canvas.baseline,
          document: canvas.document,
        },
        [font],
      )
      await preview.render(input, backend, snapshot)
      const samples: Option.Option<readonly ProjectPixels[]> = Option.fromUndefinedOr(
        CanvasProjectRenderTest.samples.get(canvasRelativePath),
      )
      if (Option.isNone(samples)) return
      for (const sample of samples.value) {
        const isolated: CanvasDocument = CanvasProjectRenderTest.isolate(
          canvas.document,
          sample.nodeIndices,
        )
        const prepared: Awaited<ReturnType<CanvasPreviewPort['prepare']>> = await preview.prepare(
          {
            ...input,
            view: { ...input.view, document: isolated },
            viewport: { width: 600, height: 600 },
          },
          snapshot,
        )
        const frame: Awaited<ReturnType<typeof CanvasRenderer.render>> =
          await CanvasRenderer.render(
            { ...prepared.input(), timeSeconds: sample.timeSeconds },
            backend,
          )
        CanvasProjectRenderTest.assertPixels(backend, frame.png, sample, canvasRelativePath)
      }
    })()
  }

  private static isolate(document: CanvasDocument, indices: readonly number[]): CanvasDocument {
    const original: CanvasNode = indices.reduce(
      (node: CanvasNode, index: number): CanvasNode =>
        EffectArray.getUnsafe(node.children(), index),
      document.root,
    )
    const node: CanvasNode = new CanvasNode(original.typeName)
    for (const [field, value] of original.fields.entries())
      if (field !== 'Pos' && field !== 'pos') node.fields.set(field, value)
    node.fields.set('anchor', LongVar.of(4n))
    node.fields.set('parentAnchor', LongVar.of(4n))
    const root: CanvasNode = new CanvasNode('Canvas')
    root.addChild(node)
    return new CanvasDocument(document.name, root)
  }

  private static assertPixels(
    backend: CanvasKit,
    png: Uint8Array,
    sample: ProjectPixels,
    sourceRelativePath: string,
  ): void {
    const image: Image = Option.getOrThrow(Option.fromNullishOr(backend.MakeImageFromEncoded(png)))
    try {
      for (const [column, row, rgba] of sample.pixels) {
        const actual: Uint8Array | Float32Array = Option.getOrThrow(
          Option.fromNullishOr(
            image.readPixels(column, row, {
              width: 1,
              height: 1,
              alphaType: backend.AlphaType.Unpremul,
              colorType: backend.ColorType.RGBA_8888,
              colorSpace: backend.ColorSpace.SRGB,
            }),
          ),
        )
        assert.deepEqual(
          Array.from(actual),
          rgba,
          sourceRelativePath +
            ' ' +
            String(sample.timeSeconds) +
            's ' +
            JSON.stringify([column, row]),
        )
      }
    } finally {
      image.delete()
    }
  }
}
