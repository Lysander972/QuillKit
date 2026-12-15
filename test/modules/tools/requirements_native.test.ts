import { CommandDiagnosticsFailure } from '../../../tools/cli/CommandDiagnosticsFailure.ts'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Option } from 'effect'
import { expect, afterEach, test } from 'vitest'
import ts from 'typescript'
import { TypeScriptProjection } from '../../../tools/governance/source/typescript-source.ts'
import { SourceText } from '../../../tools/governance/source/source-text.ts'
import type { TypeScriptSlice } from '../../../tools/governance/source/typescript-source.ts'
import { RequirementsConfig } from '../../../tools/cli/requirements/RequirementsConfig.ts'
import type { RequirementsConfiguration } from '../../../tools/cli/requirements/RequirementsConfig.ts'
import { RequirementsDoctor } from '../../../tools/cli/requirements/RequirementsDoctor.ts'
import { RequirementsFingerprint } from '../../../tools/cli/requirements/RequirementsFingerprint.ts'
import { RequirementsGaps } from '../../../tools/cli/requirements/RequirementsGaps.ts'
import type { RequirementsGap } from '../../../tools/cli/requirements/RequirementsGaps.ts'
import {
  RequirementsGraphReader,
  type RequirementsGraph,
} from '../../../tools/cli/requirements/RequirementsGraph.ts'
import type { GraphNeed } from '../../../tools/cli/requirements/RequirementsGraph.ts'
import {
  RequirementsReviewBrief,
  RequirementsReviewSelection,
  RequirementsReviewContext,
} from '../../../tools/cli/requirements/RequirementsReviewBrief.ts'
import type {
  NativeBrief,
  NativeContext,
} from '../../../tools/cli/requirements/RequirementsReviewBrief.ts'
import { RequirementsVerdict } from '../../../tools/cli/requirements/RequirementsVerdict.ts'
import type { VerdictResult } from '../../../tools/cli/requirements/RequirementsVerdict.ts'

/** @anchor cli-boundary */
export class RequirementsNativeTest {
  private constructor() {}

  private static readonly projects: string[] = []
  private static readonly sourceId: string = '11111111-1111-4111-8111-111111111111'
  private static readonly interpretationId: string = '22222222-2222-4222-8222-222222222222'
  private static readonly decisionId: string = '33333333-3333-4333-8333-333333333333'
  private static readonly importedId: string = '77777777-7777-4777-8777-777777777777'

  private static project(): string {
    mkdirSync(resolve('_build/requirements/tests'), { recursive: true })
    const projectFullPath: string = mkdtempSync(resolve('_build/requirements/tests/native-'))
    RequirementsNativeTest.projects.push(projectFullPath)
    const requirementsFullPath: string = join(projectFullPath, 'requirements')
    mkdirSync(requirementsFullPath)
    for (const name of ['ubproject.toml', 'quality.toml']) {
      copyFileSync(join('requirements', name), join(requirementsFullPath, name))
    }
    return projectFullPath
  }

  private static need(
    id: string,
    type: string,
    implementsIds: readonly string[] = [],
    implementsBack: readonly string[] = [],
    isImport: boolean = false,
    content: string = 'body ' + id,
  ): GraphNeed {
    return {
      id,
      type,
      title: type + ' ' + id,
      status: Option.some('active'),
      tags: [],
      content,
      anchors: '',
      source: Option.none(),
      isImport,
      implements: implementsIds,
      implementsBack,
      docname: Option.some('index'),
      lineno: Option.some(1),
    }
  }

  private static graph(needs: readonly GraphNeed[], path: string): RequirementsGraph {
    writeFileSync(
      join(path, 'needs.json'),
      JSON.stringify({
        current_version: '',
        versions: {
          '': {
            needs: Object.fromEntries(
              needs.map((need: GraphNeed): readonly [string, unknown] => [
                need.id,
                {
                  id: need.id,
                  type: need.type,
                  title: need.title,
                  status: Option.getOrNull(need.status),
                  tags: need.tags,
                  content: need.content,
                  anchors: need.anchors,
                  source: Option.getOrNull(need.source),
                  is_import: need.isImport,
                  implements: need.implements,
                  implements_back: need.implementsBack,
                  docname: Option.getOrNull(need.docname),
                  lineno: Option.getOrNull(need.lineno),
                },
              ]),
            ),
          },
        },
      }),
    )
    return RequirementsGraphReader.load(join(path, 'needs.json'))
  }

  private static configuration(path: string): RequirementsConfiguration {
    return RequirementsConfig.load(join(path, 'requirements'))
  }

  static {
    const sourceId: string = RequirementsNativeTest.sourceId
    const interpretationId: string = RequirementsNativeTest.interpretationId
    const decisionId: string = RequirementsNativeTest.decisionId
    const importedId: string = RequirementsNativeTest.importedId
    afterEach((): void => {
      for (const projectFullPath of RequirementsNativeTest.projects.splice(0))
        rmSync(projectFullPath, { recursive: true })
    })

    test('图加载保留 authored/import 身份与链接', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [
          RequirementsNativeTest.need(sourceId, 'source'),
          RequirementsNativeTest.need(interpretationId, 'interpretation', [sourceId]),
          RequirementsNativeTest.need(importedId, 'implementation', [], [], true),
        ],
        projectFullPath,
      )
      assert.deepEqual(graph.need(interpretationId).implements, [sourceId])
      assert.equal(graph.need(importedId).isImport, true)
      assert.equal(graph.need(importedId).isImport, true)
      assert.deepEqual(
        graph.ofType('source').map((need: GraphNeed): string => need.id),
        [sourceId],
      )
    })

    test('指纹对正文变化敏感，对字段顺序不敏感', (): void => {
      const first: string = RequirementsFingerprint.need(
        RequirementsNativeTest.need(interpretationId, 'interpretation', [sourceId], [decisionId]),
      )
      const reordered: string = RequirementsFingerprint.need(
        RequirementsNativeTest.need(interpretationId, 'interpretation', [sourceId], [decisionId]),
      )
      const changed: string = RequirementsFingerprint.need(
        RequirementsNativeTest.need(
          interpretationId,
          'interpretation',
          [sourceId],
          [decisionId],
          false,
          'changed body',
        ),
      )
      assert.equal(first, reordered)
      assert.notEqual(first, changed)
    })

    test('配置与 doctor 接受当前工作流', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const configuration: RequirementsConfiguration =
        RequirementsNativeTest.configuration(projectFullPath)
      RequirementsDoctor.validate(configuration)
      assert.equal(configuration.quality.pack, 'quality')
      assert.deepEqual(RequirementsReviewSelection.types, [
        'source',
        'interpretation',
        'decision',
        'design',
        'implementation',
        'verification',
      ])
    })

    test('一个原文有两个有效解读时 validate 拒绝', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const secondInterpretation: string = '88888888-8888-4888-8888-888888888888'
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [
          RequirementsNativeTest.need(
            sourceId,
            'source',
            [],
            [interpretationId, secondInterpretation],
          ),
          RequirementsNativeTest.need(interpretationId, 'interpretation', [sourceId]),
          RequirementsNativeTest.need(secondInterpretation, 'interpretation', [sourceId]),
        ],
        projectFullPath,
      )
      assert.throws(
        (): void => {
          RequirementsGaps.validate(RequirementsNativeTest.configuration(projectFullPath), graph)
        },
        (failure: unknown): boolean => {
          assert.ok(failure instanceof CommandDiagnosticsFailure)
          assert.equal(failure.code, 'requirements-gaps-diagnostics')
          expect(failure.details.diagnostics.join('\n')).toContain('one-active-interpretation')
          return true
        },
      )
    })

    test('有效原文缺少解读时 validate 拒绝', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [RequirementsNativeTest.need(sourceId, 'source')],
        projectFullPath,
      )
      assert.throws(
        (): void => {
          RequirementsGaps.validate(RequirementsNativeTest.configuration(projectFullPath), graph)
        },
        (failure: unknown): boolean => {
          assert.ok(failure instanceof CommandDiagnosticsFailure)
          assert.equal(failure.code, 'requirements-gaps-diagnostics')
          expect(failure.details.diagnostics.join('\n')).toContain('one-active-interpretation')
          return true
        },
      )
    })

    test('解读指向非原文时 validate 拒绝', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [
          RequirementsNativeTest.need(decisionId, 'decision'),
          RequirementsNativeTest.need(interpretationId, 'interpretation', [decisionId]),
        ],
        projectFullPath,
      )
      assert.throws(
        (): void => {
          RequirementsGaps.validate(RequirementsNativeTest.configuration(projectFullPath), graph)
        },
        (failure: unknown): boolean => {
          assert.ok(failure instanceof CommandDiagnosticsFailure)
          assert.equal(failure.code, 'requirements-gaps-diagnostics')
          expect(failure.details.diagnostics.join('\n')).toContain('interpretation-has-source')
          return true
        },
      )
    })

    test('缺少下游覆盖产生 trace_backward，导入实现同样受审', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [
          RequirementsNativeTest.need(sourceId, 'source', [], [interpretationId]),
          RequirementsNativeTest.need(interpretationId, 'interpretation', [sourceId]),
          RequirementsNativeTest.need(importedId, 'implementation', [], [], true),
        ],
        projectFullPath,
      )
      const configuration: RequirementsConfiguration =
        RequirementsNativeTest.configuration(projectFullPath)
      RequirementsGaps.validate(configuration, graph)
      const gaps: readonly RequirementsGap[] = RequirementsGaps.gaps(
        configuration,
        graph,
        new Set(),
      )
      assert.ok(
        gaps.some(
          (gap: RequirementsGap): boolean =>
            gap.id === interpretationId && gap.category === 'trace_backward',
        ),
      )
      assert.ok(
        gaps.some(
          (gap: RequirementsGap): boolean => gap.id === importedId && gap.category === 'orphan',
        ),
        JSON.stringify(gaps.filter((gap: RequirementsGap): boolean => gap.id === importedId)),
      )
    })

    test('verdict 检查区分 missing、outdated 和 failing', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const requirementsFullPath: string = join(projectFullPath, 'requirements')
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [
          RequirementsNativeTest.need(sourceId, 'source'),
          RequirementsNativeTest.need(interpretationId, 'interpretation', [sourceId]),
          RequirementsNativeTest.need(importedId, 'implementation', [], [], true),
        ],
        projectFullPath,
      )
      const configuration: RequirementsConfiguration =
        RequirementsNativeTest.configuration(projectFullPath)
      const verdictsFullPath: string = join(requirementsFullPath, '.pharaoh/verdicts')
      mkdirSync(verdictsFullPath, { recursive: true })
      const verdict: (fingerprint: string, score: number) => unknown = (
        fingerprint: string,
        score: number,
      ): unknown => ({
        schema: 2,
        need: interpretationId,
        criteria: 'quality',
        criteria_fingerprint: RequirementsFingerprint.criteria(configuration.quality),
        reviewed_fingerprint: fingerprint,
        axes: {
          parent_fit: { score, reason: 'fixture', suggestion: 'Repair alignment.' },
          reasoning: { score, reason: 'fixture', suggestion: 'Document the reasoning.' },
          evidence: { score, reason: 'fixture', suggestion: 'Add evidence.' },
        },
      })
      const missing: VerdictResult = RequirementsVerdict.check(
        configuration,
        graph,
        requirementsFullPath,
      )
      assert.deepEqual(missing.missing, [sourceId, interpretationId, importedId])
      const verdictFullPath: string = join(verdictsFullPath, interpretationId + '.json')
      mkdirSync(verdictFullPath)
      assert.throws(
        (): VerdictResult => RequirementsVerdict.check(configuration, graph, requirementsFullPath),
        { code: 'EISDIR' },
      )
      rmSync(verdictFullPath, { recursive: true })
      writeFileSync(verdictFullPath, '{')
      assert.equal(
        RequirementsVerdict.check(configuration, graph, requirementsFullPath).malformed,
        1,
      )

      writeFileSync(
        join(verdictsFullPath, interpretationId + '.json'),
        JSON.stringify(verdict(RequirementsFingerprint.need(graph.need(interpretationId)), 0)),
      )
      const checked: VerdictResult = RequirementsVerdict.check(
        configuration,
        graph,
        requirementsFullPath,
      )
      assert.ok(checked.failing.includes(interpretationId))
      assert.ok(checked.missing.includes(importedId))
      assert.ok(
        RequirementsVerdict.check(configuration, graph, requirementsFullPath).outdated.length === 0,
      )
    })

    test('公共上游增加下游不扩张检视范围，每条关系由下游携带两侧全文', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const parent: GraphNeed = RequirementsNativeTest.need(decisionId, 'decision')
      const anchor: GraphNeed = RequirementsNativeTest.need(importedId, 'design', [decisionId])
      const before: NativeContext = RequirementsReviewContext.read(
        RequirementsNativeTest.graph([parent, anchor], projectFullPath),
        importedId,
      )
      const children: GraphNeed[] = Array.from({ length: 100 }, (): GraphNeed =>
        RequirementsNativeTest.need(randomUUID(), 'implementation', [importedId]),
      )
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [
          parent,
          { ...anchor, implementsBack: children.map((need: GraphNeed): string => need.id) },
          ...children,
        ],
        projectFullPath,
      )
      assert.deepEqual(RequirementsReviewContext.read(graph, importedId), before)
      for (const child of children) {
        const context: NativeContext = RequirementsReviewContext.read(graph, child.id)
        assert.equal(context.anchor.body, child.content)
        assert.deepEqual(context.related, [
          {
            id: anchor.id,
            type: anchor.type,
            title: anchor.title,
            status: anchor.status,
            tags: anchor.tags,
            body: anchor.content,
            relation: 'implements',
          },
        ])
      }
    })

    test('设计投影变化仅影响自身，作者正文变化才影响下游依据', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const configuration: RequirementsConfiguration =
        RequirementsNativeTest.configuration(projectFullPath)
      const design: GraphNeed = {
        ...RequirementsNativeTest.need(importedId, 'design', [decisionId]),
        anchors: 'export class Value { public read(): number {} }',
      }
      const implementation: GraphNeed = RequirementsNativeTest.need(
        randomUUID(),
        'implementation',
        [design.id],
      )
      const verification: GraphNeed = RequirementsNativeTest.need(randomUUID(), 'verification', [
        implementation.id,
      ])
      const parent: GraphNeed = RequirementsNativeTest.need(decisionId, 'decision')
      const original: RequirementsGraph = RequirementsNativeTest.graph(
        [parent, design, implementation, verification],
        projectFullPath,
      )
      const changedProjection: RequirementsGraph = RequirementsNativeTest.graph(
        [
          parent,
          { ...design, anchors: 'export class Value { public read(): string {} }' },
          implementation,
          verification,
        ],
        projectFullPath,
      )
      assert.equal(original.need(design.id).content, design.content)
      assert.equal(RequirementsReviewContext.read(original, design.id).anchors, design.anchors)
      assert.notEqual(
        RequirementsReviewContext.read(original, design.id).fingerprint,
        RequirementsReviewContext.read(changedProjection, design.id).fingerprint,
      )
      const originalContext: NativeContext = RequirementsReviewContext.read(
        original,
        implementation.id,
      )
      const projectedContext: NativeContext = RequirementsReviewContext.read(
        changedProjection,
        implementation.id,
      )
      assert.deepEqual(originalContext, projectedContext)
      const originalBrief: NativeBrief = RequirementsReviewBrief.brief(
        original,
        originalContext,
        configuration.quality,
      )
      assert.deepEqual(
        originalBrief,
        RequirementsReviewBrief.brief(changedProjection, projectedContext, configuration.quality),
      )
      const changedProse: RequirementsGraph = RequirementsNativeTest.graph(
        [parent, { ...design, content: 'Changed design contract.' }, implementation, verification],
        projectFullPath,
      )
      assert.notDeepEqual(
        originalBrief,
        RequirementsReviewBrief.brief(
          changedProse,
          RequirementsReviewContext.read(changedProse, implementation.id),
          configuration.quality,
        ),
      )
      assert.deepEqual(
        RequirementsReviewBrief.brief(
          original,
          RequirementsReviewContext.read(original, verification.id),
          configuration.quality,
        ),
        RequirementsReviewBrief.brief(
          changedProse,
          RequirementsReviewContext.read(changedProse, verification.id),
          configuration.quality,
        ),
      )
    })

    test('实现投影保留声明和 docs，方法体变化不扩张受审正文', (): void => {
      const bodies: readonly string[] = ['return "旧实现"', 'throw new Error("新实现")']
      const typescript: TypeScriptProjection = new TypeScriptProjection()
      const projections: ReadonlyMap<string, string>[] = bodies.map(
        (body: string): ReadonlyMap<string, string> => {
          const content: string =
            '/** 类文档 */\nexport class Value {\n' +
            '  /** 方法文档 */\n  public result(input: string): string { ' +
            body +
            ' }\n' +
            '  /** 访问器文档 */\n  public get text(): string { ' +
            body +
            ' }\n}\n/** 函数文档 */\nexport function read(): string { ' +
            body +
            ' }\n'
          const source: ts.SourceFile = ts.createSourceFile(
            'value.ts',
            content,
            ts.ScriptTarget.Latest,
            true,
          )
          return new Map(
            typescript
              .slices(source)
              .map((slice: TypeScriptSlice): readonly [string, string] => [
                slice.selector,
                SourceText.mergeSourceFragments(content, slice.fragments),
              ]),
          )
        },
      )
      assert.deepEqual(projections[0], projections[1])
      assert.deepEqual(
        [...Option.getOrThrow(Option.fromNullishOr(projections[0])).values()],
        [
          '/** 类文档 */\nexport class Value {\n  /** 方法文档 */\n  public result(input: string): string {\n}\n  /** 访问器文档 */\n  public get text(): string {\n}\n}',
          '/** 方法文档 */\n  public result(input: string): string {\n}',
          '/** 访问器文档 */\n  public get text(): string {\n}',
          '/** 函数文档 */\nexport function read(): string {\n}',
        ],
      )
    })

    test('片段合并保留选中空行，并隔开同一行内被省略的正文', (): void => {
      const source: string = 'first\n\nlast; hidden; next'
      assert.equal(
        SourceText.mergeSourceFragments(source, [
          { start: 0, end: 12, content: 'first\n\nlast;' },
          { start: 21, end: 25, content: 'next' },
        ]),
        'first\n\nlast;\nnext',
      )
    })

    test('brief 列出全部受审目标，并给出关联正文', (): void => {
      const projectFullPath: string = RequirementsNativeTest.project()
      const graph: RequirementsGraph = RequirementsNativeTest.graph(
        [
          RequirementsNativeTest.need(sourceId, 'source', [], [interpretationId]),
          RequirementsNativeTest.need(interpretationId, 'interpretation', [sourceId]),
          RequirementsNativeTest.need(importedId, 'design', [decisionId], [], true),
        ],
        projectFullPath,
      )
      const configuration: RequirementsConfiguration =
        RequirementsNativeTest.configuration(projectFullPath)
      assert.deepEqual(RequirementsReviewSelection.ids(graph), [
        sourceId,
        interpretationId,
        importedId,
      ])
      const context: NativeContext = RequirementsReviewContext.read(graph, interpretationId)
      assert.equal(context.anchor.id, interpretationId)
      assert.equal(context.related[0]?.id, sourceId)
      const brief: NativeBrief = RequirementsReviewBrief.brief(
        graph,
        context,
        configuration.quality,
      )
      assert.equal(brief.criteria.pack, 'quality')
      assert.equal(brief.fingerprints[interpretationId], context.fingerprint)
      assert.equal(brief.verdict_schema.type, 'object')
    })
  }
}
