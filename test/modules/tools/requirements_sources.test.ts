import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import type { SpawnSyncReturns } from 'node:child_process'
import {
  copyFileSync,
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  unlinkSync,
  symlinkSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { Ajv } from 'ajv'
import type { ValidateFunction } from 'ajv'
import { Option } from 'effect'
import { expect, afterEach, test, vi, type MockInstance } from 'vitest'
import { z } from 'zod'
import { Git } from '../../../tools/cli/git/Git.ts'
import { RequirementsCli } from '../../../tools/cli/requirements/RequirementsCli.ts'
import {
  RequirementsSources,
  type RequirementsInventorySlice,
} from '../../../tools/cli/requirements/RequirementsSources.ts'
import { RequirementsSphinx } from '../../../tools/cli/requirements/RequirementsSphinx.ts'
import type { RequirementsGraphBuild } from '../../../tools/cli/requirements/RequirementsSphinx.ts'
import { RequirementsReviewStore } from '../../../tools/cli/requirements/RequirementsReviewStore.ts'
import {
  HostProcessRunner,
  PnpmLaunch,
  HostProcess,
} from '../../../tools/cli/runtime/HostProcess.ts'
import {
  RequirementsGraphReader,
  type RequirementsGraph,
} from '../../../tools/cli/requirements/RequirementsGraph.ts'
import { RequirementsReviewContext } from '../../../tools/cli/requirements/RequirementsReviewBrief.ts'
import type { NativeContext } from '../../../tools/cli/requirements/RequirementsReviewBrief.ts'

interface SourceContext {
  readonly anchor: { readonly body: string }
  readonly anchors: string
  readonly fingerprint: string
}

interface AuditReview {
  readonly ticket: { readonly id: string; readonly token: string }
  readonly context: {
    readonly anchor: string
    readonly related: readonly { readonly id: string }[]
  }
}

interface FixtureSubmission {
  readonly id: string
  readonly token: string
  readonly verdict: Record<string, unknown>
}

interface FixtureVerdictAxes {
  readonly axes: Readonly<Record<string, unknown>>
}

interface FixtureReviewState {
  readonly id: string
  readonly valid: boolean
  readonly changes: readonly { readonly change: string }[]
}

/** @anchor cli-boundary */
export class RequirementsSourcesTest {
  private constructor() {}

  private static readonly verdictAxesSchema: z.ZodType<FixtureVerdictAxes> = z.object({
    axes: z.record(z.string(), z.unknown()),
  })

  private static readonly id: string = '0e304048-d922-4b0c-9fc7-c2e7ab6f7802'
  private static readonly projects: string[] = []

  private static project(): string {
    mkdirSync(resolve('_build/requirements/tests'), { recursive: true })
    const rootFullPath: string = mkdtempSync(resolve('_build/requirements/tests/sources-'))
    RequirementsSourcesTest.projects.push(rootFullPath)
    mkdirSync(join(rootFullPath, 'requirements'))
    mkdirSync(join(rootFullPath, 'tools'))
    mkdirSync(join(rootFullPath, 'tools/architecture'))
    for (const name of [
      'ubproject.toml',
      'quality.toml',
      'conf.py',
      'gherkin_extract.py',
      'pyproject.toml',
      'uv.lock',
    ])
      copyFileSync(join('requirements', name), join(rootFullPath, 'requirements', name))
    copyFileSync('GLOSSARY.toml', join(rootFullPath, 'GLOSSARY.toml'))
    mkdirSync(join(rootFullPath, '_build/requirements'), { recursive: true })
    symlinkSync(
      resolve('requirements/.venv'),
      join(rootFullPath, 'requirements/.venv'),
      process.platform === 'win32' ? 'junction' : 'dir',
    )
    writeFileSync(join(rootFullPath, '.gitignore'), '_build/\nrequirements/.venv/\n')
    writeFileSync(join(rootFullPath, 'requirements/index.rst'), '.. needimport:: toolkit_sources\n')
    writeFileSync(
      join(rootFullPath, 'requirements/bindings.json'),
      JSON.stringify({
        current_version: '2',
        versions: {
          '2': {
            needs: {
              [RequirementsSourcesTest.id]: {
                id: RequirementsSourcesTest.id,
                type: 'implementation',
                title: 'Actual source',
                status: 'active',
                implements: ['96840b50-0dbe-41d9-8805-e7613236017f'],
                content: 'Complete implementation and architecture.',
              },
              '96840b50-0dbe-41d9-8805-e7613236017f': {
                id: '96840b50-0dbe-41d9-8805-e7613236017f',
                type: 'design',
                title: 'Source projection',
                status: 'active',
                implements: ['b616041f-b3d5-4fad-80eb-9de1d4b206ce'],
                content: 'Declaration and direct architecture projection.',
              },
            },
            designs: {
              '96840b50-0dbe-41d9-8805-e7613236017f': [
                { kind: 'typescript', relativePath: 'tools/value.ts', selector: 'Value' },
                { kind: 'typescript', relativePath: 'tools/value.ts', selector: 'Value/result' },
                { kind: 'architecture', element: 'app' },
                { kind: 'architecture', element: 'app.code' },
                { kind: 'architecture', element: 'app.contract' },
                { kind: 'architecture', element: 'relation::app.code->app.contract' },
              ],
            },
          },
        },
      }),
    )
    writeFileSync(
      join(rootFullPath, 'tools/value.ts'),
      '\nexport class Value {\n  public result(): number { return 17 }\n}\n\n',
    )
    writeFileSync(
      join(rootFullPath, 'tools/architecture/model.c4'),
      "specification { element system\n element container\n tag tool\n tag doc }\nmodel { app = system 'App' { description 'Root' metadata { sourcePath 'tools' checks 'selfcheck' }\n code = container 'Code' { #tool description 'Actual architecture body' metadata { sourcePath 'tools' files ['tools/*.ts'] } }\n contract = container 'Contract' { #doc description 'Fixture source contract' metadata { specPath 'requirements/sources/fixture' files ['requirements/sources/fixture/spec.md'] } } }\n app.code -> app.contract }\n",
    )
    Git.run(rootFullPath, ['init', '--initial-branch=main'])
    Git.run(rootFullPath, ['config', 'user.name', 'Requirements Fixture'])
    Git.run(rootFullPath, ['config', 'user.email', 'requirements@example.invalid'])
    Git.run(rootFullPath, ['config', 'core.autocrlf', 'false'])
    Git.run(rootFullPath, ['add', '.'])
    Git.run(rootFullPath, ['-c', 'commit.gpgsign=false', 'commit', '-m', 'test: original sources'])
    return rootFullPath
  }

  private static review(
    rootFullPath: string,
    args: readonly string[],
    input: Option.Option<string>,
  ): SpawnSyncReturns<string> {
    const started: number = performance.now()
    const result: SpawnSyncReturns<string> = spawnSync(
      process.execPath,
      [
        '--import',
        pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,
        resolve('tools/cli/main.ts'),
        'requirements',
        'review',
        ...args,
      ],
      {
        cwd: rootFullPath,
        encoding: 'utf8',
        windowsHide: true,
        input: Option.getOrUndefined(input),
      },
    )
    process.stdout.write(
      JSON.stringify({
        command: ['requirements', 'review', ...args],
        milliseconds: performance.now() - started,
      }) + '\n',
    )
    return result
  }

  private static context(
    rootFullPath: string,
    sourceRelativePath: string,
    id: string = '96840b50-0dbe-41d9-8805-e7613236017f',
  ): SourceContext {
    const graph: RequirementsGraph = RequirementsGraphReader.load(
      join(rootFullPath, sourceRelativePath),
    )
    const context: NativeContext = RequirementsReviewContext.read(graph, id)
    return { anchor: context.anchor, anchors: context.anchors, fingerprint: context.fingerprint }
  }

  static {
    afterEach((): void => {
      for (const rootFullPath of RequirementsSourcesTest.projects.splice(0))
        rmSync(rootFullPath, { recursive: true })
    })

    test('未选源码只提示，未声明规范归属与待迁移范围分别报告', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      const original: ReturnType<RequirementsSources['coverage']> = (
        await RequirementsSources.load(rootFullPath, Option.none())
      ).coverage()
      assert.deepEqual(original.unbound, [])
      assert.deepEqual(original.unassigned, [])
      writeFileSync(join(rootFullPath, 'tools/addition.ts'), 'export class Addition {}\n')
      const sources: RequirementsSources = await RequirementsSources.load(
        rootFullPath,
        Option.none(),
      )
      const missing: ReturnType<RequirementsSources['coverage']> = sources.coverage()
      assert.deepEqual(missing.unbound, ['tools/addition.ts#Addition'])
      assert.equal(await RequirementsCli.run(rootFullPath, ['coverage']), 0)
      await sources.generate('_build/unselected/needs.json')
      mkdirSync(join(rootFullPath, 'src'))
      writeFileSync(join(rootFullPath, 'src/unowned.ts'), 'export class Unowned {}\n')
      const modelFullPath: string = join(rootFullPath, 'tools/architecture/model.c4')
      const model: string = readFileSync(modelFullPath, 'utf8')
      writeFileSync(
        modelFullPath,
        model +
          "model { extend app { orphan = container 'Orphan' { #tool description 'No contract yet' metadata { sourcePath 'src' files ['src/*.ts'] } } } }\n",
      )
      const unowned: ReturnType<RequirementsSources['coverage']> = (
        await RequirementsSources.load(rootFullPath, Option.none())
      ).coverage()
      assert.deepEqual(unowned.unassigned, ['app.orphan'])
      assert.ok(!unowned.unbound.includes('tools/architecture/model.c4#app.orphan'))
      await expect(RequirementsCli.run(rootFullPath, ['check'])).rejects.toThrow(
        '现役源码未声明规范归属',
      )
      writeFileSync(
        modelFullPath,
        readFileSync(modelFullPath, 'utf8') +
          "model { extend app { old = container 'Pending contract' { #doc description 'Not migrated' metadata { specPath 'requirements/legacy/pending' files ['requirements/legacy/pending/spec.md'] } } } app.orphan -> app.old }\n",
      )
      const pendingSources: RequirementsSources = await RequirementsSources.load(
        rootFullPath,
        Option.none(),
      )
      const pending: ReturnType<RequirementsSources['coverage']> = pendingSources.coverage()
      assert.deepEqual(pendingSources.ownership(), {
        unassigned: [],
        pending: ['requirements/legacy/pending/spec.md'],
        pendingFiles: ['src/unowned.ts'],
      })
      assert.deepEqual(pending.unassigned, [])
      assert.deepEqual(pending.pending, ['requirements/legacy/pending/spec.md'])
      assert.ok(!pending.unbound.includes('src/unowned.ts#Unowned'))
      assert.ok(!pending.unbound.includes('tools/architecture/model.c4#app.orphan'))
      assert.ok(!pending.unbound.includes('tools/architecture/model.c4#app.old'))
      assert.ok(
        !pending.unbound.includes('tools/architecture/model.c4#relation::app.orphan->app.old'),
      )
      assert.deepEqual(pending.pendingFiles, ['src/unowned.ts'])
      writeFileSync(
        modelFullPath,
        readFileSync(modelFullPath, 'utf8') +
          "model { extend app.code { added = container 'Migrated child' { #tool description 'Must be bound' metadata { files ['tools/value.ts'] } } } }\n",
      )
      const migrated: ReturnType<RequirementsSources['coverage']> = (
        await RequirementsSources.load(rootFullPath, Option.none())
      ).coverage()
      assert.ok(migrated.unbound.includes('tools/architecture/model.c4#app.code.added'))
    })

    test('同文件未选类和方法只在清单提示，不自动进入设计投影', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      writeFileSync(
        join(rootFullPath, 'tools/value.ts'),
        'export class Value { public result(): number { return 17 } }\n' +
          'export class Other { public missing(): string { return "unbound" } }\n',
      )
      const sources: RequirementsSources = await RequirementsSources.load(
        rootFullPath,
        Option.none(),
      )
      const coverage: ReturnType<RequirementsSources['coverage']> = sources.coverage()
      assert.deepEqual(coverage.unbound, ['tools/value.ts#Other', 'tools/value.ts#Other/missing'])
      assert.equal(await RequirementsCli.run(rootFullPath, ['coverage']), 0)
      const inventory: Awaited<ReturnType<typeof RequirementsSources.inventory>> =
        await RequirementsSources.inventory(rootFullPath, ['tools/value.ts'])
      const method: RequirementsInventorySlice = Option.getOrThrow(
        Option.fromUndefinedOr(
          inventory.find(
            (slice: RequirementsInventorySlice): boolean => slice.selector === 'Other/missing',
          ),
        ),
      )
      expect(method.body).toContain('public missing(): string')
      expect(method.body).not.toContain('return "unbound"')
      await sources.generate('_build/unselected/needs.json')
      const context: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/unselected/needs.json',
      )
      assert.ok(context.anchors.includes('class Value'))
      assert.ok(!context.anchors.includes('class Other'))
    })

    test.each(['typescript', 'architecture'])(
      '常规门禁拒绝已声明的无效 %s 选择器',
      async (kind: string): Promise<void> => {
        const rootFullPath: string = RequirementsSourcesTest.project()
        const bindingsFullPath: string = join(rootFullPath, 'requirements/bindings.json')
        const bindings: { versions: { '2': { designs: Record<string, unknown> } } } = z
          .looseObject({
            versions: z.looseObject({
              '2': z.looseObject({ designs: z.record(z.string(), z.unknown()) }),
            }),
          })
          .parse(JSON.parse(readFileSync(bindingsFullPath, 'utf8')))
        bindings.versions['2'].designs['96840b50-0dbe-41d9-8805-e7613236017f'] =
          kind === 'typescript'
            ? [{ kind, relativePath: 'tools/value.ts', selector: 'Value/missing' }]
            : [{ kind, element: 'app.missing' }]
        writeFileSync(bindingsFullPath, JSON.stringify(bindings))
        await expect(RequirementsCli.run(rootFullPath, ['check'])).rejects.toThrow('missing')
      },
    )

    test('历史版本按自己的完整绑定读取，当前输入拒绝旧绑定格式', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      writeFileSync(
        join(rootFullPath, 'requirements/bindings.json'),
        JSON.stringify({
          current_version: '1',
          versions: {
            '1': {
              needs: {
                [RequirementsSourcesTest.id]: {
                  id: RequirementsSourcesTest.id,
                  type: 'implementation',
                  title: 'Historical input',
                  status: 'active',
                  implements: [],
                  content: 'Historical whole-file contract.',
                  bindings: [{ kind: 'file', relativePath: 'tools/value.ts' }],
                },
              },
            },
          },
        }),
      )
      const configurationFullPath: string = join(rootFullPath, 'requirements/ubproject.toml')
      writeFileSync(
        configurationFullPath,
        readFileSync(configurationFullPath, 'utf8').replace(
          '[needs.fields.anchors]\nschema = {type = "string"}\ndefault = ""\n\n',
          '',
        ),
      )
      writeFileSync(
        join(rootFullPath, 'requirements/conf.py'),
        "project = 'Historical fixture'\nextensions = ['sphinx_needs']\nneeds_from_toml = 'ubproject.toml'\nroot_doc = 'index'\nexclude_patterns = ['.venv/**']\ndef configure_sources(app, config):\n    config.needs_import_keys['toolkit_sources'] = config.toolkit_sources_file\ndef setup(app):\n    app.add_config_value('toolkit_sources_file', '../_build/requirements/sources.json', 'env', types=[str])\n    app.connect('config-inited', configure_sources, priority=20)\n",
      )
      Git.run(rootFullPath, ['add', 'requirements'])
      Git.run(rootFullPath, [
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-m',
        'test: historical format',
      ])
      const sources: RequirementsSources = await RequirementsSources.load(
        rootFullPath,
        Option.some('HEAD'),
      )
      await sources.generate('_build/history/needs.json')
      const historical: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/history/needs.json',
        RequirementsSourcesTest.id,
      )
      assert.ok(historical.anchor.body.includes('return 17'))
      const built: RequirementsGraphBuild = await RequirementsSphinx.graph(
        rootFullPath,
        rootFullPath,
        '_build/history/needs.json',
        join(rootFullPath, '_build/history/build'),
      )
      assert.equal(built.code, 0)
      assert.ok(
        RequirementsGraphReader.load(built.needsJsonFullPath)
          .need(RequirementsSourcesTest.id)
          .content.includes('return 17'),
      )
      await assert.rejects(RequirementsSources.load(rootFullPath, Option.none()))
    })

    test('迁移原文绑定保全 Markdown 全文，Git blob 与工作树各自提供正文', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      const original: string =
        '# 原始合同\n\n第一段保持原文。\n\n<!-- @anchor id=original -->\n\n最后一段。\n'
      mkdirSync(join(rootFullPath, 'requirements/sources/fixture'), { recursive: true })
      writeFileSync(join(rootFullPath, 'requirements/sources/fixture/spec.md'), original)
      writeFileSync(
        join(rootFullPath, 'requirements/bindings.json'),
        JSON.stringify({
          current_version: '2',
          versions: {
            '2': {
              needs: {
                [RequirementsSourcesTest.id]: {
                  id: RequirementsSourcesTest.id,
                  type: 'source',
                  title: '迁移原文',
                  status: 'active',
                  implements: [],
                  content: '原文来源由 Git 保留。',
                  source: 'requirements/sources/fixture/spec.md',
                },
              },
              designs: {},
            },
          },
        }),
      )
      Git.run(rootFullPath, ['add', 'requirements'])
      const tree: string = Git.run(rootFullPath, ['write-tree'])
      const originalFullPath: string = join(rootFullPath, 'requirements/sources/fixture/spec.md')
      writeFileSync(originalFullPath, original.replaceAll('\n', '\r\n'))
      const historicalSources: RequirementsSources = await RequirementsSources.load(
        rootFullPath,
        Option.some(tree),
      )
      await historicalSources.generate('_build/original/needs.json')
      const previous: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/original/needs.json',
        RequirementsSourcesTest.id,
      )
      const sources: RequirementsSources = await RequirementsSources.load(
        rootFullPath,
        Option.none(),
      )
      await sources.generate('_build/current/needs.json')
      assert.deepEqual(
        RequirementsSourcesTest.context(
          rootFullPath,
          '_build/current/needs.json',
          RequirementsSourcesTest.id,
        ),
        previous,
      )
      writeFileSync(originalFullPath, original.replace('最后一段。', '授权纠偏后的末段。'))
      await sources.generate('_build/current/needs.json')
      const current: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/current/needs.json',
        RequirementsSourcesTest.id,
      )
      assert.ok(previous.anchor.body.includes(original.replaceAll('\n', '\n   ').trimEnd()))
      assert.ok(current.anchor.body.includes('授权纠偏后的末段。'))
      assert.ok(!previous.anchor.body.includes('授权纠偏后的末段。'))
      assert.notEqual(previous.fingerprint, current.fingerprint)
    })

    test(
      '完整原生检视允许一致的 HEAD/index，源码暂存变化仍使检视失败',
      { timeout: 300_000 },
      async (): Promise<void> => {
        const rootFullPath: string = RequirementsSourcesTest.project()
        const cwd: string = join(rootFullPath, 'requirements')
        const ids: readonly string[] = [
          '638c682e-d34a-4136-8e59-44ec8e540131',
          'c20c846a-557e-4fe7-8ed0-ba72f195689e',
          'b616041f-b3d5-4fad-80eb-9de1d4b206ce',
          '96840b50-0dbe-41d9-8805-e7613236017f',
          RequirementsSourcesTest.id,
          '30782fb3-42e2-46b0-baf0-6a45be6b043e',
          'd361d461-f453-4324-890d-9df41670d46c',
        ]
        writeFileSync(
          join(cwd, 'index.rst'),
          ['source', 'interpretation', 'decision']
            .map(
              (type: string, index: number): string =>
                '.. ' +
                type +
                ':: Fixture ' +
                type +
                '\n   :id: ' +
                z.string().parse(ids[index]) +
                '\n   :status: active\n' +
                (index === 0 ? '' : '   :implements: ' + z.string().parse(ids[index - 1]) + '\n') +
                '\n   Full fixture body for ' +
                type +
                '.\n\n',
            )
            .join('') +
            '.. needimport:: toolkit_sources\n\n.. verification:: Fixture verification\n   :id: ' +
            z.string().parse(ids[5]) +
            '\n   :status: active\n   :implements: ' +
            RequirementsSourcesTest.id +
            ', ' +
            z.string().parse(ids[6]) +
            '\n\n   Fixture verification body.\n\n.. implementation:: Sibling\n   :id: ' +
            z.string().parse(ids[6]) +
            '\n   :status: active\n   :implements: ' +
            z.string().parse(ids[3]) +
            '\n\n   Independent sibling implementation body.\n',
        )
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-m',
          'test: complete reviewed graph',
        ])
        const tree: string = Git.run(rootFullPath, ['write-tree'])
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD', '--strict']), 1)
        const indexFingerprint: string = Git.indexTree(rootFullPath)
        const concurrent: readonly PromiseSettledResult<string>[] = await Promise.allSettled(
          ids.slice(0, 2).map(async (id: string): Promise<string> => {
            const stdout: string = await HostProcess.output(
              process.execPath,
              [
                '--import',
                pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,
                resolve('tools/cli/main.ts'),
                'requirements',
                'review',
                'audit',
                '--id',
                id,
              ],
              { cwd: rootFullPath },
            )
            const bundle: { snapshot: { tree: string } } = z
              .object({ snapshot: z.object({ tree: z.string() }) })
              .parse(JSON.parse(stdout))
            return bundle.snapshot.tree
          }),
        )
        for (const result of concurrent) {
          assert.ok(
            result.status === 'fulfilled',
            result.status === 'rejected' ? String(result.reason) : '',
          )
          assert.equal(result.value, tree)
        }
        assert.equal(Git.indexTree(rootFullPath), indexFingerprint)
        assert.deepEqual(readdirSync(join(rootFullPath, '_build/git')), [])
        const selectedAudit: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          [
            'audit',
            '--id',
            z.string().parse(ids[3]),
            '--id',
            RequirementsSourcesTest.id,
            '--id',
            RequirementsSourcesTest.id,
          ],
          Option.none(),
        )
        assert.equal(selectedAudit.status, 0, selectedAudit.stdout + selectedAudit.stderr)
        const selectedBundle: {
          documents: Record<string, unknown>
          projections: Record<string, string>
          reviews: { ticket: { id: string } }[]
        } = z
          .object({
            documents: z.record(z.string(), z.unknown()),
            projections: z.record(z.string(), z.string()),
            reviews: z.array(z.object({ ticket: z.object({ id: z.string() }) })),
          })
          .parse(JSON.parse(selectedAudit.stdout))
        assert.deepEqual(
          selectedBundle.reviews.map(
            (entry: { ticket: { id: string } }): string => entry.ticket.id,
          ),
          [ids[3], RequirementsSourcesTest.id],
        )
        assert.deepEqual(
          new Set(Object.keys(selectedBundle.documents)),
          new Set([ids[2], ids[3], RequirementsSourcesTest.id]),
        )
        assert.deepEqual(Object.keys(selectedBundle.projections), [ids[3]])
        const mixedSelectors: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['audit', '--id', RequirementsSourcesTest.id, '--pending'],
          Option.none(),
        )
        assert.notEqual(mixedSelectors.status, 0)
        const audit: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['audit', '--all'],
          Option.none(),
        )
        assert.equal(audit.status, 0, audit.stdout + audit.stderr)
        const bundle: {
          documents: Record<string, { body: string }>
          projections: Record<string, string>
          reviews: AuditReview[]
          verdict_schema: Record<string, unknown>
        } = z
          .object({
            documents: z.record(z.string(), z.object({ body: z.string() })),
            projections: z.record(z.string(), z.string()),
            verdict_schema: z.record(z.string(), z.unknown()),
            reviews: z.array(
              z.object({
                ticket: z.object({ id: z.string(), token: z.string() }).strict(),
                context: z
                  .object({
                    anchor: z.string(),
                    related: z.array(z.object({ id: z.string(), relation: z.string() })),
                  })
                  .strict(),
              }),
            ),
          })
          .parse(JSON.parse(audit.stdout))
        assert.deepEqual(
          new Set(bundle.reviews.map((review: AuditReview): string => review.ticket.id)),
          new Set(ids),
        )
        assert.deepEqual(new Set(Object.keys(bundle.documents)), new Set(ids))
        assert.deepEqual(Object.keys(bundle.projections), [ids[3]])
        assert.ok(
          z
            .string()
            .parse(bundle.projections[z.string().parse(ids[3])])
            .includes('public result(): number'),
        )
        assert.equal(
          z
            .object({ body: z.string() })
            .parse(bundle.documents[z.string().parse(ids[3])])
            .body.trimEnd(),
          'Declaration and direct architecture projection.',
        )
        const submissions: FixtureSubmission[] = bundle.reviews.map(
          (reviewed: AuditReview): FixtureSubmission => {
            assert.ok(
              z.object({ body: z.string().min(1) }).parse(bundle.documents[reviewed.context.anchor])
                .body.length > 0,
            )
            assert.ok(
              reviewed.context.related.every(
                (need: { readonly id: string }): boolean =>
                  z.object({ body: z.string().min(1) }).parse(bundle.documents[need.id]).body
                    .length > 0,
              ),
            )
            return {
              id: reviewed.ticket.id,
              token: reviewed.ticket.token,
              verdict: {
                axes: {
                  parent_fit: { score: 5, reason: 'Fixture graph has its complete upstream body.' },
                  reasoning: {
                    score: 5,
                    reason:
                      '夹具包含双引号 "schema"、单引号 \'ticket\'、反斜杠 \\ 与换行\n第二行 😀。',
                  },
                  evidence: {
                    score: 5,
                    reason: 'The real CLI issued and consumed this fixture ticket.',
                  },
                },
              },
            }
          },
        )
        const validateSubmission: ValidateFunction = new Ajv().compile(bundle.verdict_schema)
        for (const submission of submissions) {
          assert.equal(validateSubmission(submission.verdict), true)
          for (const field of [
            'schema',
            'need',
            'criteria',
            'criteria_fingerprint',
            'reviewed_fingerprint',
          ])
            assert.equal(
              validateSubmission({ ...submission.verdict, [field]: 'forged' }),
              false,
              field,
            )
        }
        const forged: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['record', '--stdin'],
          Option.some(
            JSON.stringify(
              submissions.map((submission: FixtureSubmission): FixtureSubmission => ({
                ...submission,
                verdict: { ...submission.verdict, need: submission.id },
              })),
            ),
          ),
        )
        assert.notEqual(forged.status, 0)
        assert.ok(forged.stderr.includes('additionalProperties'), forged.stderr)
        assert.equal(readdirSync(join(rootFullPath, 'requirements')).includes('.pharaoh'), false)
        const unexpectedEnvelope: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['record', '--stdin'],
          Option.some(
            JSON.stringify(
              submissions.map((submission: FixtureSubmission): unknown => ({
                ...submission,
                receipt: {},
              })),
            ),
          ),
        )
        assert.notEqual(unexpectedEnvelope.status, 0)
        assert.ok(
          unexpectedEnvelope.stderr.includes('unrecognized_keys'),
          unexpectedEnvelope.stderr,
        )
        const malformed: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['record', '--stdin'],
          Option.some(
            JSON.stringify(
              submissions.map((submission: FixtureSubmission, index: number): FixtureSubmission =>
                index === submissions.length - 1
                  ? { ...submission, verdict: { axes: {} } }
                  : submission,
              ),
            ),
          ),
        )
        assert.notEqual(malformed.status, 0)
        writeFileSync(join(rootFullPath, 'unrelated.txt'), 'Independent staged content.\n')
        Git.run(rootFullPath, ['add', 'unrelated.txt'])
        Git.run(rootFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-m',
          'test: unrelated content',
        ])
        const blockedVerdictFullPath: string = join(
          rootFullPath,
          'requirements/.pharaoh/verdicts',
          Option.getOrThrow(Option.fromNullishOr(submissions[0])).id + '.json',
        )
        mkdirSync(blockedVerdictFullPath, { recursive: true })
        const firstRecorded: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['record', '--stdin'],
          Option.some(JSON.stringify(submissions.slice(0, 1))),
        )
        assert.notEqual(firstRecorded.status, 0)
        const interrupted: RequirementsReviewStore = new RequirementsReviewStore(rootFullPath)
        try {
          assert.equal(interrupted.pending().length, 1)
        } finally {
          interrupted.close()
        }
        rmSync(blockedVerdictFullPath, { recursive: true })
        writeFileSync(
          join(rootFullPath, 'unrelated.txt'),
          'Independent content after interruption.\n',
        )
        Git.run(rootFullPath, ['add', 'unrelated.txt'])
        const published: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['publish'],
          Option.none(),
        )
        assert.equal(published.status, 0, published.stdout + published.stderr)
        const recovered: RequirementsReviewStore = new RequirementsReviewStore(rootFullPath)
        try {
          assert.deepEqual(recovered.pending(), [])
        } finally {
          recovered.close()
        }
        Git.run(rootFullPath, ['add', 'requirements/.pharaoh'])
        const recorded: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['record', '--stdin'],
          Option.some(JSON.stringify(submissions.slice(1))),
        )
        assert.equal(recorded.status, 0, recorded.stdout + recorded.stderr)
        for (const submission of submissions) {
          const stored: FixtureVerdictAxes = RequirementsSourcesTest.verdictAxesSchema.parse(
            JSON.parse(
              readFileSync(
                join(rootFullPath, 'requirements/.pharaoh/verdicts', submission.id + '.json'),
                'utf8',
              ),
            ),
          )
          assert.deepEqual(stored.axes, submission.verdict.axes)
        }
        const duplicate: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['record', '--stdin'],
          Option.some(JSON.stringify(submissions)),
        )
        assert.notEqual(duplicate.status, 0)
        const locked: DatabaseSync = new DatabaseSync(
          Git.privatePath(rootFullPath, 'requirements-review.sqlite'),
        )
        try {
          locked.exec('BEGIN IMMEDIATE')
          const denied: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
            rootFullPath,
            ['audit', '--id', RequirementsSourcesTest.id],
            Option.none(),
          )
          assert.notEqual(denied.status, 0)
          assert.equal(denied.stdout, '')
          assert.ok(denied.stderr.includes('database is locked'), denied.stderr)
        } finally {
          locked.exec('ROLLBACK')
          locked.close()
        }
        Git.run(rootFullPath, ['add', 'requirements'])
        Git.run(rootFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-m',
          'test: atomic review proofs',
        ])
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD']), 0)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)
        const proofRelativePath: string =
          'requirements/.pharaoh/receipts/' + RequirementsSourcesTest.id + '.json'
        const proof: string = readFileSync(join(rootFullPath, proofRelativePath), 'utf8')
        unlinkSync(join(rootFullPath, proofRelativePath))
        Git.run(rootFullPath, ['add', proofRelativePath])
        const inherited: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['reconcile'],
          Option.none(),
        )
        assert.equal(inherited.status, 0, inherited.stdout + inherited.stderr)
        assert.deepEqual(
          z.object({ inherited: z.array(z.string()) }).parse(JSON.parse(inherited.stdout))
            .inherited,
          [RequirementsSourcesTest.id],
        )
        assert.equal(readFileSync(join(rootFullPath, proofRelativePath), 'utf8'), proof)
        Git.run(rootFullPath, ['add', proofRelativePath])
        writeFileSync(
          join(rootFullPath, 'package.json'),
          JSON.stringify({
            private: true,
            packageManager: z
              .object({ packageManager: z.string() })
              .parse(JSON.parse(readFileSync('package.json', 'utf8'))).packageManager,
            scripts: {
              requirements:
                'node --import="' +
                pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href +
                '" "' +
                resolve('tools/cli/main.ts').replaceAll('\\', '/') +
                '" requirements',
            },
          }),
        )
        writeFileSync(
          join(rootFullPath, 'pnpm-workspace.yaml'),
          'verifyDepsBeforeRun: install\nfrozenLockfile: true\nshellEmulator: true\n',
        )
        assert.equal(
          await HostProcessRunner.run(
            PnpmLaunch.forPlatform(process.platform, [
              'install',
              '--lockfile-only',
              '--no-frozen-lockfile',
              '--offline',
              '--ignore-scripts',
            ]),
            rootFullPath,
          ),
          0,
        )
        mkdirSync(join(rootFullPath, 'tools/git-hooks'))
        copyFileSync('tools/workspace.mjs', join(rootFullPath, 'tools/workspace.mjs'))
        writeFileSync(
          join(rootFullPath, 'mise.toml'),
          '[tasks."prepare:requirements"]\nrun = "node tools/workspace.mjs exec -- pnpm install --offline --frozen-lockfile --optimistic-repeat-install"\n',
        )
        for (const name of ['pre-rebase', 'post-rewrite', 'workspace-prepare']) {
          copyFileSync(join('tools/git-hooks', name), join(rootFullPath, 'tools/git-hooks', name))
          chmodSync(join(rootFullPath, 'tools/git-hooks', name), 0o755)
        }
        Git.run(rootFullPath, ['config', 'core.hooksPath', 'tools/git-hooks'])
        const priorHead: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
        Git.run(rootFullPath, ['hook', 'run', 'pre-rebase', '--', priorHead])
        Git.run(rootFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '--allow-empty',
          '-m',
          'test: rewritten tip',
        ])
        const rewrittenHead: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
        const mappingFullPath: string = Git.privatePath(rootFullPath, 'rewrite-mapping')
        writeFileSync(mappingFullPath, priorHead + ' ' + rewrittenHead + '\n')
        const rewritten: SpawnSyncReturns<string> = spawnSync(
          'git',
          ['hook', 'run', '--to-stdin=' + mappingFullPath, 'post-rewrite', '--', 'rebase'],
          {
            cwd: rootFullPath,
            encoding: 'utf8',
            windowsHide: true,
          },
        )
        assert.equal(rewritten.status, 0, rewritten.stdout + rewritten.stderr)
        const local: RequirementsReviewStore = new RequirementsReviewStore(rootFullPath)
        try {
          assert.equal(Option.isNone(local.rewriteHead()), true)
        } finally {
          local.close()
        }
        writeFileSync(
          join(rootFullPath, 'tools/value.ts'),
          'export class Value { public result(input: string): number { return input.length } }\n',
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD']), 0)
        Git.run(rootFullPath, ['add', 'tools/value.ts'])
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 1)
        const statuses: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['status', '--all'],
          Option.none(),
        )
        assert.equal(statuses.status, 0, statuses.stdout + statuses.stderr)
        const states: readonly FixtureReviewState[] = z
          .array(
            z.object({
              id: z.string(),
              valid: z.boolean(),
              changes: z.array(z.object({ change: z.string() })),
            }),
          )
          .parse(JSON.parse(statuses.stdout))
        const diagnostic: FixtureReviewState = Option.getOrThrow(
          Option.fromUndefinedOr(
            states.find((state: FixtureReviewState): boolean => state.id === ids[3]),
          ),
        )
        assert.equal(diagnostic.valid, false)
        assert.ok(
          diagnostic.changes.some(
            (change: { change: string }): boolean => change.change === 'modified',
          ),
        )
        assert.deepEqual(
          new Set(
            states
              .filter((state: { id: string; valid: boolean }): boolean => !state.valid)
              .map((state: { id: string; valid: boolean }): string => state.id),
          ),
          new Set([ids[3]]),
        )
        const bindingsFullPath: string = join(cwd, 'bindings.json')
        const bindings: { versions: { '2': { needs: Record<string, { content: string }> } } } = z
          .looseObject({
            versions: z.looseObject({
              '2': z.looseObject({
                needs: z.record(z.string(), z.looseObject({ content: z.string() })),
              }),
            }),
          })
          .parse(JSON.parse(readFileSync(bindingsFullPath, 'utf8')))
        const design: { content: string } = Option.getOrThrow(
          Option.fromNullishOr(bindings.versions['2'].needs[z.string().parse(ids[3])]),
        )
        design.content = 'Changed authored design contract.'
        writeFileSync(bindingsFullPath, JSON.stringify(bindings))
        Git.run(rootFullPath, ['add', 'requirements/bindings.json'])
        const proseStatuses: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
          rootFullPath,
          ['status', '--all'],
          Option.none(),
        )
        assert.equal(proseStatuses.status, 0, proseStatuses.stdout + proseStatuses.stderr)
        const proseStates: { id: string; valid: boolean }[] = z
          .array(z.object({ id: z.string(), valid: z.boolean() }))
          .parse(JSON.parse(proseStatuses.stdout))
        assert.deepEqual(
          new Set(
            proseStates
              .filter((state: { id: string; valid: boolean }): boolean => !state.valid)
              .map((state: { id: string; valid: boolean }): string => state.id),
          ),
          new Set([ids[3], RequirementsSourcesTest.id, ids[6]]),
        )
        assert.notEqual(Git.run(rootFullPath, ['write-tree']), tree)
        assert.equal(Git.run(rootFullPath, ['diff', '--name-only']), '')
      },
    )

    test('非法登记输入在源码投影之前拒绝并释放独占目录', (): void => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      writeFileSync(join(rootFullPath, 'tools/value.ts'), 'export class MissingBinding {}\n')
      Git.run(rootFullPath, ['add', 'tools/value.ts'])
      const rejected: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
        rootFullPath,
        ['record', '--stdin'],
        Option.some(JSON.stringify([{ unexpected: true }])),
      )
      assert.notEqual(rejected.status, 0)
      assert.ok(rejected.stderr.includes('unrecognized_keys'), rejected.stderr)
      assert.equal(rejected.stdout, '')
      const unknownTicket: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
        rootFullPath,
        ['record', '--stdin'],
        Option.some(
          JSON.stringify([
            {
              id: RequirementsSourcesTest.id,
              token: 'a'.repeat(64),
              verdict: {
                axes: {
                  parent_fit: { score: 5, reason: 'The fixture validates the ticket.' },
                  reasoning: { score: 5, reason: 'The ticket has not been issued.' },
                  evidence: { score: 5, reason: 'The missing ticket must be rejected.' },
                },
              },
            },
          ]),
        ),
      )
      assert.notEqual(unknownTicket.status, 0)
      assert.equal(unknownTicket.stdout, '')
      assert.ok(!unknownTicket.stderr.includes('MissingBinding'), unknownTicket.stderr)
      assert.deepEqual(readdirSync(join(rootFullPath, '_build/requirements/inputs')), [])
    })

    test('直接上游名称、标签和状态变化均使已登记证明过期', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      const indexFullPath: string = join(rootFullPath, 'requirements/index.rst')
      const original: string =
        '.. source:: Source\n   :id: 638c682e-d34a-4136-8e59-44ec8e540131\n\n   Original.\n\n' +
        '.. interpretation:: Interpretation\n   :id: c20c846a-557e-4fe7-8ed0-ba72f195689e\n   :implements: 638c682e-d34a-4136-8e59-44ec8e540131\n\n   Interpretation.\n\n' +
        '.. decision:: Original title\n   :id: b616041f-b3d5-4fad-80eb-9de1d4b206ce\n   :status: active\n   :tags: original\n   :implements: c20c846a-557e-4fe7-8ed0-ba72f195689e\n\n   Decision body.\n\n' +
        '.. needimport:: toolkit_sources\n'
      writeFileSync(indexFullPath, original)
      Git.run(rootFullPath, ['add', 'requirements'])
      const designId: string = '96840b50-0dbe-41d9-8805-e7613236017f'
      const audit: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
        rootFullPath,
        ['audit', '--id', designId],
        Option.none(),
      )
      assert.equal(audit.status, 0, audit.stdout + audit.stderr)
      const bundle: { reviews: { ticket: { token: string } }[] } = z
        .object({
          reviews: z.array(z.object({ ticket: z.object({ token: z.string() }) })),
        })
        .parse(JSON.parse(audit.stdout))
      const recorded: SpawnSyncReturns<string> = RequirementsSourcesTest.review(
        rootFullPath,
        ['record', '--stdin'],
        Option.some(
          JSON.stringify([
            {
              id: designId,
              token: Option.getOrThrow(Option.fromNullishOr(bundle.reviews[0])).ticket.token,
              verdict: {
                axes: {
                  parent_fit: { score: 5, reason: 'The fixture design refers to its decision.' },
                  reasoning: { score: 5, reason: 'The fixture isolates metadata invalidation.' },
                  evidence: { score: 5, reason: 'The real CLI issues and consumes the ticket.' },
                },
              },
            },
          ]),
        ),
      )
      assert.equal(recorded.status, 0, recorded.stdout + recorded.stderr)
      Git.run(rootFullPath, ['add', 'requirements'])
      // 领取和登记走真实 stdin/stdout 进程。状态查询直接执行同一 CLI，复用已加载模块。
      const status: () => Promise<string> = async (): Promise<string> => {
        const chunks: string[] = []
        const output: MockInstance<typeof process.stdout.write> = vi
          .spyOn(process.stdout, 'write')
          .mockImplementation((chunk: Parameters<typeof process.stdout.write>[0]): boolean => {
            chunks.push(chunk.toString())
            return true
          })
        try {
          assert.equal(
            await RequirementsCli.run(rootFullPath, ['review', 'status', '--id', designId]),
            0,
          )
        } finally {
          output.mockRestore()
        }
        return chunks.join('')
      }
      assert.equal(
        z.array(z.object({ valid: z.literal(true) })).parse(JSON.parse(await status())).length,
        1,
      )
      const changes: readonly (readonly [string, string])[] = [
        ['Original title', 'Changed title'],
        [':tags: original', ':tags: changed'],
        [':status: active', ':status: draft'],
      ]
      const stateSchema: z.ZodType<
        { valid: boolean; changes: { id: string; change: string }[] }[]
      > = z.array(
        z.object({
          valid: z.boolean(),
          changes: z.array(z.object({ id: z.string(), change: z.string() })),
        }),
      )
      for (const [before, after] of changes) {
        writeFileSync(indexFullPath, original.replace(before, after))
        Git.run(rootFullPath, ['add', 'requirements'])
        const states: { valid: boolean; changes: { id: string; change: string }[] }[] =
          stateSchema.parse(JSON.parse(await status()))
        const state: (typeof states)[number] = Option.getOrThrow(Option.fromNullishOr(states[0]))
        assert.equal(state.valid, false)
        assert.ok(
          state.changes.some(
            (subject: { id: string; change: string }): boolean =>
              subject.id === 'b616041f-b3d5-4fad-80eb-9de1d4b206ce' &&
              subject.change === 'modified',
          ),
        )
      }
    })

    test('正式增量构建读取变更后的需求且保留可更新环境', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      const indexFullPath: string = join(rootFullPath, 'requirements/index.rst')
      writeFileSync(
        indexFullPath,
        '.. decision:: Decision\n   :id: b616041f-b3d5-4fad-80eb-9de1d4b206ce\n\n   Original decision body.\n\n.. needimport:: toolkit_sources\n',
      )
      assert.equal(await RequirementsCli.run(rootFullPath, ['build', 'incremental']), 0)
      writeFileSync(
        indexFullPath,
        readFileSync(indexFullPath, 'utf8').replace(
          'Original decision body.',
          'Changed decision body.',
        ),
      )
      assert.equal(await RequirementsCli.run(rootFullPath, ['build', 'incremental']), 0)
      const graph: RequirementsGraph = RequirementsGraphReader.load(
        join(rootFullPath, '_build/requirements/sphinx/incremental/html/needs.json'),
      )
      assert.equal(
        graph.need('b616041f-b3d5-4fad-80eb-9de1d4b206ce').content,
        'Changed decision body.',
      )
      assert.equal(
        await RequirementsCli.run(rootFullPath, ['build', 'incremental', '--fresh-env']),
        0,
      )
    })

    test('增量构建在导入与正文之间迁移同一设计身份', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      const indexFullPath: string = join(rootFullPath, 'requirements/index.rst')
      const authoredFullPath: string = join(rootFullPath, 'requirements/authored.rst')
      const bindingsFullPath: string = join(rootFullPath, 'requirements/bindings.json')
      const designId: string = '96840b50-0dbe-41d9-8805-e7613236017f'
      const document: { versions: { '2': { needs: Record<string, unknown> } } } = z
        .looseObject({
          versions: z.looseObject({
            '2': z.looseObject({ needs: z.record(z.string(), z.unknown()) }),
          }),
        })
        .parse(JSON.parse(readFileSync(bindingsFullPath, 'utf8')))
      const imported: unknown = document.versions['2'].needs[designId]
      writeFileSync(
        indexFullPath,
        '.. toctree::\n\n   authored\n\n.. decision:: Decision\n   :id: b616041f-b3d5-4fad-80eb-9de1d4b206ce\n\n   Decision.\n\n.. needimport:: toolkit_sources\n',
      )
      writeFileSync(authoredFullPath, 'Authored design\n===============\n')
      assert.equal(await RequirementsCli.run(rootFullPath, ['build', 'relocation']), 0)
      Reflect.deleteProperty(document.versions['2'].needs, designId)
      writeFileSync(bindingsFullPath, JSON.stringify(document))
      writeFileSync(
        authoredFullPath,
        'Authored design\n===============\n\n.. design:: Authored projection\n   :id: ' +
          designId +
          '\n   :implements: b616041f-b3d5-4fad-80eb-9de1d4b206ce\n\n   Authored contract.\n',
      )
      assert.equal(await RequirementsCli.run(rootFullPath, ['build', 'relocation']), 0)
      const graphFullPath: string = join(
        rootFullPath,
        '_build/requirements/sphinx/relocation/html/needs.json',
      )
      assert.ok(
        RequirementsGraphReader.load(graphFullPath)
          .need(designId)
          .content.startsWith('Authored contract.'),
      )
      document.versions['2'].needs[designId] = imported
      writeFileSync(bindingsFullPath, JSON.stringify(document))
      writeFileSync(authoredFullPath, 'Authored design\n===============\n')
      assert.equal(await RequirementsCli.run(rootFullPath, ['build', 'relocation']), 0)
      assert.ok(
        RequirementsGraphReader.load(graphFullPath)
          .need(designId)
          .content.startsWith('Declaration and direct architecture projection.'),
      )
    })

    test.each(['不存在', '非设计'])(
      '%s绑定目标在正式构图时被拒绝',
      async (target: string): Promise<void> => {
        const rootFullPath: string = RequirementsSourcesTest.project()
        writeFileSync(
          join(rootFullPath, 'requirements/index.rst'),
          '.. decision:: Decision\n   :id: b616041f-b3d5-4fad-80eb-9de1d4b206ce\n\n   Decision.\n\n.. needimport:: toolkit_sources\n',
        )
        const bindingsFullPath: string = join(rootFullPath, 'requirements/bindings.json')
        const document: { versions: { '2': { designs: Record<string, unknown> } } } = z
          .looseObject({
            versions: z.looseObject({
              '2': z.looseObject({ designs: z.record(z.string(), z.unknown()) }),
            }),
          })
          .parse(JSON.parse(readFileSync(bindingsFullPath, 'utf8')))
        const invalidId: string =
          target === '不存在' ? '30782fb3-42e2-46b0-baf0-6a45be6b043e' : RequirementsSourcesTest.id
        document.versions['2'].designs[invalidId] = [
          { kind: 'typescript', relativePath: 'tools/value.ts', selector: 'Value' },
        ]
        writeFileSync(bindingsFullPath, JSON.stringify(document))
        assert.equal(await RequirementsCli.run(rootFullPath, ['build', 'invalid-design']), 1)
      },
    )

    test('TS 声明与直接 LikeC4 正文进入设计，独占导入位置不改变内容指纹', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      const sources: RequirementsSources = await RequirementsSources.load(
        rootFullPath,
        Option.none(),
      )
      await Promise.all([
        sources.generate('_build/one/needs.json'),
        sources.generate('_build/two/needs.json'),
      ])
      const first: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/one/needs.json',
      )
      const second: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/two/needs.json',
      )
      assert.ok(first.anchors.includes('public result(): number {\n   }'))
      assert.ok(!first.anchors.includes('return 17'))
      assert.ok(first.anchors.includes("description 'Actual architecture body'"))
      assert.equal(first.anchor.body.trimEnd(), 'Declaration and direct architecture projection.')
      assert.equal(first.fingerprint, second.fingerprint)
      assert.deepEqual(
        readFileSync(join(rootFullPath, '_build/one/needs.json')),
        readFileSync(join(rootFullPath, '_build/two/needs.json')),
      )
    })

    test.each(['TS 方法', 'LikeC4 正文', 'LikeC4 扩展', 'LikeC4 外部关系'])(
      '%s 改动使正文指纹变化，隔离输入不互相污染',
      async (change: string): Promise<void> => {
        const rootFullPath: string = RequirementsSourcesTest.project()
        const originalSources: RequirementsSources = await RequirementsSources.load(
          rootFullPath,
          Option.none(),
        )
        await originalSources.generate('_build/one/needs.json')
        const original: SourceContext = RequirementsSourcesTest.context(
          rootFullPath,
          '_build/one/needs.json',
        )
        if (change === 'TS 方法')
          writeFileSync(
            join(rootFullPath, 'tools/value.ts'),
            'export class Value { public result(input: string): number { return input.length } }\n',
          )
        else if (change === 'LikeC4 正文')
          writeFileSync(
            join(rootFullPath, 'tools/architecture/model.c4'),
            readFileSync(join(rootFullPath, 'tools/architecture/model.c4'), 'utf8').replace(
              'Actual architecture body',
              'Changed architecture responsibility',
            ),
          )
        else if (change === 'LikeC4 扩展')
          writeFileSync(
            join(rootFullPath, 'tools/extension.c4'),
            "model { extend app.code { extra = container 'Extra' { #tool description 'Extended responsibility' metadata { files ['tools/extra.json'] } } } }\n",
          )
        else
          writeFileSync(
            join(rootFullPath, 'tools/architecture/model.c4'),
            readFileSync(join(rootFullPath, 'tools/architecture/model.c4'), 'utf8').replace(
              'app.code -> app.contract',
              "app.code -> app.contract 'Changed dependency'",
            ),
          )
        const changedSources: RequirementsSources = await RequirementsSources.load(
          rootFullPath,
          Option.none(),
        )
        await changedSources.generate('_build/two/needs.json')
        const changed: SourceContext = RequirementsSourcesTest.context(
          rootFullPath,
          '_build/two/needs.json',
        )
        assert.notEqual(changed.fingerprint, original.fingerprint)
        assert.equal(
          RequirementsSourcesTest.context(rootFullPath, '_build/one/needs.json').fingerprint,
          original.fingerprint,
        )
      },
    )

    test('HEAD 与 index 的全文来自各自 blob，未暂存正文不能替代正式受检输入', async (): Promise<void> => {
      const rootFullPath: string = RequirementsSourcesTest.project()
      writeFileSync(
        join(rootFullPath, 'tools/value.ts'),
        '\nexport class Value { public result(): string { return "index" } }\n',
      )
      Git.run(rootFullPath, ['add', 'tools/value.ts'])
      const indexTree: string = Git.run(rootFullPath, ['write-tree'])
      writeFileSync(
        join(rootFullPath, 'tools/value.ts'),
        'export class Value { public result(): boolean { return true } }\n',
      )
      const [headSources, indexSources, worktreeSources]: readonly [
        RequirementsSources,
        RequirementsSources,
        RequirementsSources,
      ] = await Promise.all([
        RequirementsSources.load(rootFullPath, Option.some('HEAD')),
        RequirementsSources.load(rootFullPath, Option.some(indexTree)),
        RequirementsSources.load(rootFullPath, Option.none()),
      ])
      await Promise.all([
        headSources.generate('_build/head/needs.json'),
        indexSources.generate('_build/index/needs.json'),
        worktreeSources.generate('_build/worktree/needs.json'),
      ])
      const head: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/head/needs.json',
      )
      const index: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/index/needs.json',
      )
      const worktree: SourceContext = RequirementsSourcesTest.context(
        rootFullPath,
        '_build/worktree/needs.json',
      )
      assert.ok(head.anchors.includes('result(): number'))
      assert.ok(index.anchors.includes('result(): string'))
      assert.ok(worktree.anchors.includes('result(): boolean'))
      assert.notEqual(head.fingerprint, index.fingerprint)
      assert.notEqual(index.fingerprint, worktree.fingerprint)
      assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD']), 1)
      assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 1)
      assert.equal(Git.run(rootFullPath, ['write-tree']), indexTree)
    })
  }
}
