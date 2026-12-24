import assert from 'node:assert/strict'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { mkdtempDisposableSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { RequirementsFixture } from './RequirementsFixture.ts'
import { BddGitFixture } from './BddGitFixture.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { HostProcess } from '../../../tools/cli/runtime/HostProcess.ts'
import type { RequirementSteps } from '@lilysandros/requirements-trace/RequirementSteps'

interface RequirementsTreeWorld {
  result: RequirementsTreeResult
}

interface WorkflowSwitchWorld {
  pending: readonly string[]
  lint: PromiseSettledResult<string>
}

interface RequirementsDebtWorld {
  result: PromiseSettledResult<string>
}

interface RequirementsEnvironmentWorld {
  graphResult: PromiseSettledResult<string>
  astResult: PromiseSettledResult<string>
  environmentCreated: boolean
}

interface ColdReviewWorld {
  reviewStatus: readonly { id: string; valid: boolean }[]
}

interface RequirementsTreeResult {
  readonly headResult: PromiseSettledResult<string>
  readonly indexResult: PromiseSettledResult<string>
  readonly inputsUnchanged: boolean
}

export class RequirementsTreeSteps {
  private static readonly reviewId: string = '178b7b57-c358-461a-bfd8-30cb16c48a03'
  private static readonly document: string = 'requirements/index.rst'
  private static readonly changedDesign: string = '8fedf9b5-c95a-4f4d-8c7b-7462ada12b78'
  private static readonly existingDesign: string = 'aed68d4e-aa8b-4a09-ab17-c18a7cdd1bd5'

  private constructor() {}

  public static register({ When, Then }: RequirementSteps): void {
    When(
      '在隔离工程设置审计为 {string} 和 BDD 为 {string} 后检查错误方言',
      { timeout: 60_000 },
      async function (this: WorkflowSwitchWorld, audit: string, bdd: string): Promise<void> {
        const document: string = [
          '.. design:: 工作流开关',
          '   :id: ' + RequirementsTreeSteps.changedDesign,
          '   :status: active',
          '',
          '   .. code-block:: gherkin',
          '',
          '      # language: en',
          '      Feature: dialect',
        ].join('\n')
        using fixture: ReturnType<typeof mkdtempDisposableSync> =
          RequirementsTreeSteps.committedProject(document)
        RequirementsFixture.install(
          fixture.path,
          z.enum(['off', 'on', 'required']).parse(audit),
          z.enum(['true', 'false']).parse(bdd) === 'true',
        )
        Git.run(fixture.path, ['add', 'requirements/ubproject.toml'], false)
        const status: string = await RequirementsTreeSteps.requirements(fixture.path, [
          'review',
          'status',
          '--pending',
        ])
        this.pending = z
          .array(z.object({ id: z.string() }))
          .parse(JSON.parse(status))
          .map((entry: { id: string }): string => entry.id)
        const [lint]: [PromiseSettledResult<string>] = await Promise.allSettled([
          RequirementsTreeSteps.requirements(fixture.path, ['bdd', 'lint', 'index']),
        ])
        this.lint = lint
      },
    )
    Then(
      '待审条目为 {int} 项且方言检查结果为 {string}',
      function (this: WorkflowSwitchWorld, count: number, outcome: string): void {
        assert.deepEqual(this.pending, count === 0 ? [] : [RequirementsTreeSteps.changedDesign])
        assert.equal(this.lint.status, outcome)
        if (this.lint.status === 'rejected') {
          const failure: unknown = this.lint.reason
          assert.ok(
            failure instanceof Error && failure.message.includes('必须使用 # language: zh-CN'),
          )
        } else assert.ok(this.lint.value.includes('BDD 已关闭'))
      },
    )
    When(
      '在暂存区设置强制全部暂存为 {string} 后保留源码修改和未跟踪文件',
      { timeout: 60_000 },
      async function (this: RequirementsDebtWorld, setting: string): Promise<void> {
        using fixture: ReturnType<typeof mkdtempDisposableSync> =
          RequirementsTreeSteps.committedProject('需求夹具\n========\n')
        const required: boolean = z.enum(['true', 'false']).parse(setting) === 'true'
        RequirementsFixture.install(fixture.path, 'on', false, required)
        Git.run(fixture.path, ['add', 'requirements/ubproject.toml'], false)
        RequirementsFixture.install(fixture.path, 'on', false, !required)
        writeFileSync(join(fixture.path, 'tools/scenario/entry.ts'), 'export const actual = 2\n')
        writeFileSync(join(fixture.path, 'tools/scenario/draft.ts'), 'export const draft = 3\n')
        const before: string = Git.run(fixture.path, ['status', '--porcelain'], false)
        const [result]: [PromiseSettledResult<string>] = await Promise.allSettled([
          RequirementsTreeSteps.requirements(fixture.path, ['verify', 'index']),
        ])
        assert.equal(Git.run(fixture.path, ['status', '--porcelain'], false), before)
        this.result = result
      },
    )
    Then(
      '暂存区验证结果为 {string} 且保留工作树草稿',
      function (this: RequirementsDebtWorld, outcome: string): void {
        assert.equal(this.result.status, outcome)
        if (this.result.status === 'rejected') {
          const failure: unknown = this.result.reason
          assert.ok(failure instanceof Error, String(failure))
          assert.ok(failure.message.includes('治理输入尚未全部暂存'), failure.message)
          assert.ok(failure.message.includes('tools/scenario/entry.ts'), failure.message)
          assert.ok(failure.message.includes('tools/scenario/draft.ts'), failure.message)
        }
      },
    )
    When(
      '从无依赖的检出经根入口领取并登记需求检视',
      { timeout: 180_000 },
      function (this: ColdReviewWorld): void {
        this.reviewStatus = RequirementsTreeSteps.coldReview()
      },
    )
    Then('检视命令交付可直接解析的结果且登记通过回读', function (this: ColdReviewWorld): void {
      assert.deepEqual(this.reviewStatus, [{ id: RequirementsTreeSteps.reviewId, valid: true }])
    })
    When(
      '已提交的需求场景有效，暂存的需求场景无效，分别检查 HEAD 与 index',
      { timeout: 60_000 },
      async function (this: RequirementsTreeWorld): Promise<void> {
        this.result = await RequirementsTreeSteps.verify()
      },
    )
    Then(
      '已提交场景检查通过，暂存场景因方言错误被拒绝，Git 输入保持原样',
      function (this: RequirementsTreeWorld): void {
        assert.equal(this.result.headResult.status, 'fulfilled')
        assert.equal(this.result.indexResult.status, 'rejected')
        const failure: unknown = this.result.indexResult.reason
        assert.ok(failure instanceof Error, String(failure))
        assert.ok(failure.message.includes('必须使用 # language: zh-CN'), failure.message)
        assert.equal(this.result.inputsUnchanged, true)
      },
    )
    When(
      '在没有需求虚拟环境的 worktree 运行需求构图',
      { timeout: 60_000 },
      async function (this: RequirementsEnvironmentWorld): Promise<void> {
        const document: string = [
          '需求夹具',
          '========',
          '',
          '.. design:: 读取工程文件',
          '   :id: 4d795da0-7774-4f82-8692-b2f4a4cb98ec',
          '   :status: active',
          '',
          '   .. code-block:: gherkin',
          '',
          '      # language: zh-CN',
          '      功能: 工程文件',
          '        场景: 读取文件',
          '          当 读取工程文件',
          '          那么 交付文件内容',
          '',
        ].join('\n')
        using fixture: ReturnType<typeof mkdtempDisposableSync> =
          RequirementsTreeSteps.committedProject(document)
        const environmentFullPath: string = join(fixture.path, 'requirements/.venv')
        assert.equal(existsSync(environmentFullPath), false)
        const [graphResult]: [PromiseSettledResult<string>] = await Promise.allSettled([
          RequirementsTreeSteps.requirements(fixture.path, [
            'context',
            '--id',
            '4d795da0-7774-4f82-8692-b2f4a4cb98ec',
          ]),
        ])
        const [astResult]: [PromiseSettledResult<string>] = await Promise.allSettled([
          RequirementsTreeSteps.requirements(fixture.path, ['bdd', 'lint', 'HEAD']),
        ])
        this.graphResult = graphResult
        this.astResult = astResult
        this.environmentCreated = existsSync(environmentFullPath)
      },
    )
    Then(
      '需求构图和 Gherkin 检查成功且未创建虚拟环境',
      function (this: RequirementsEnvironmentWorld): void {
        assert.equal(this.graphResult.status, 'fulfilled', JSON.stringify(this.graphResult))
        assert.equal(this.astResult.status, 'fulfilled', JSON.stringify(this.astResult))
        assert.equal(this.environmentCreated, false)
      },
    )
    When(
      '只修改两项已有欠账设计之一的正文，再运行需求验收',
      { timeout: 60_000 },
      async function (this: RequirementsDebtWorld): Promise<void> {
        const originalBody: string = '原有待检视的设计正文。'
        const original: string = `需求夹具
========

.. design:: 正文将修改的设计
   :id: ${RequirementsTreeSteps.changedDesign}
   :status: active

   ${originalBody}

.. design:: 正文保持原样的设计
   :id: ${RequirementsTreeSteps.existingDesign}
   :status: active

   同样留有既存的检视与追踪欠账。
`
        using fixture: ReturnType<typeof mkdtempDisposableSync> =
          RequirementsTreeSteps.committedProject(original)
        writeFileSync(
          join(fixture.path, RequirementsTreeSteps.document),
          original.replace(originalBody, '修订后的设计正文。'),
        )
        const [result]: [PromiseSettledResult<string>] = await Promise.allSettled([
          RequirementsTreeSteps.requirements(fixture.path, ['verify']),
        ])
        this.result = result
      },
    )
    Then('验收仅要求正文变化的设计清偿全部欠账', function (this: RequirementsDebtWorld): void {
      assert.equal(this.result.status, 'rejected')
      const failure: unknown = this.result.reason
      assert.ok(failure instanceof Error, String(failure))
      assert.ok(
        failure.message.includes(
          RequirementsTreeSteps.changedDesign +
            ': 正文、投影、关联或标准变化，必须消除该条目的全部欠账',
        ),
        failure.message,
      )
      assert.ok(!failure.message.includes(RequirementsTreeSteps.existingDesign), failure.message)
    })
  }

  private static async verify(): Promise<RequirementsTreeResult> {
    const original: string = [
      '需求夹具',
      '========',
      '',
      '.. design:: 读取工程文件',
      '   :id: 4d795da0-7774-4f82-8692-b2f4a4cb98ec',
      '   :status: active',
      '',
      '   .. code-block:: gherkin',
      '',
      '      # language: zh-CN',
      '      功能: 工程文件',
      '        场景: 读取文件',
      '          当 读取工程文件',
      '          那么 交付文件内容',
      '',
    ].join('\n')
    using fixture: ReturnType<typeof mkdtempDisposableSync> =
      RequirementsTreeSteps.committedProject(original)
    const documentFullPath: string = join(fixture.path, RequirementsTreeSteps.document)
    writeFileSync(documentFullPath, original.replace('# language: zh-CN', '# language: en'))
    Git.run(fixture.path, ['add', '--', RequirementsTreeSteps.document], false)
    writeFileSync(documentFullPath, original)
    const head: string = Git.run(fixture.path, ['rev-parse', 'HEAD'], false)
    const index: string = Git.indexTree(fixture.path)
    const [headResult, indexResult]: [PromiseSettledResult<string>, PromiseSettledResult<string>] =
      await Promise.allSettled([
        RequirementsTreeSteps.requirements(fixture.path, ['bdd', 'lint', 'HEAD']),
        RequirementsTreeSteps.requirements(fixture.path, ['bdd', 'lint', 'index']),
      ])
    return {
      headResult,
      indexResult,
      inputsUnchanged:
        Git.run(fixture.path, ['rev-parse', 'HEAD'], false) === head &&
        Git.indexTree(fixture.path) === index &&
        readFileSync(documentFullPath, 'utf8') === original,
    }
  }

  private static coldReview(): ColdReviewWorld['reviewStatus'] {
    const id: string = RequirementsTreeSteps.reviewId
    const paths: readonly string[] = Git.run(process.cwd(), [
      'ls-files',
      '--',
      'mise.toml',
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'tsconfig.json',
      'patches',
      'src',
      'tools/cli',
      'tools/governance',
      'tools/workspace.mjs',
      'tools/pnpm-windows-process.mjs',
    ]).split('\n')
    const sources: Map<string, string> = new Map(
      paths.map((path: string): [string, string] => [path, readFileSync(path, 'utf8')]),
    )
    using fixture: ReturnType<typeof mkdtempDisposableSync> =
      RequirementsTreeSteps.committedProject('Review fixture\n==============\n\n', sources)
    for (const path of ['node_modules', 'requirements/.venv'])
      assert.equal(existsSync(join(fixture.path, path)), false)
    const documentFullPath: string = join(fixture.path, RequirementsTreeSteps.document)
    const stagedBody: string = 'Review this staged requirement.'
    const document: string = `Review fixture\n==============\n\n.. source:: Cold review\n   :id: ${id}\n   :status: active\n\n   ${stagedBody}\n`
    writeFileSync(documentFullPath, document)
    Git.run(fixture.path, ['add', RequirementsTreeSteps.document], false)
    writeFileSync(documentFullPath, document.replace(stagedBody, 'This change is unstaged.'))
    const status: z.ZodArray<z.ZodObject<{ id: z.ZodString; valid: z.ZodBoolean }>> = z.array(
      z.object({ id: z.string(), valid: z.boolean() }),
    )
    const pending: unknown = JSON.parse(
      RequirementsTreeSteps.review(fixture.path, ['status', '--pending'], ''),
    )
    assert.deepEqual(status.parse(pending), [{ id, valid: false }])
    assert.equal(existsSync(join(fixture.path, 'node_modules/.modules.yaml')), true)
    const bundle = z
      .object({
        documents: z.record(z.string(), z.object({ body: z.string() })),
        reviews: z.tuple([z.object({ ticket: z.object({ id: z.string(), token: z.string() }) })]),
      })
      .parse(JSON.parse(RequirementsTreeSteps.review(fixture.path, ['audit', '--id', id], '')))
    assert.equal(
      z.object({ body: z.string() }).parse(bundle.documents[id]).body.trimEnd(),
      stagedBody,
    )
    const { ticket } = bundle.reviews[0]
    assert.equal(ticket.id, id)
    RequirementsTreeSteps.review(
      fixture.path,
      ['record', '--stdin'],
      JSON.stringify([
        {
          ...ticket,
          verdict: {
            axes: {
              parent_fit: { score: 5, reason: 'Source is the staged requirement.' },
              reasoning: { score: 5, reason: 'Source describes the fixture review.' },
              evidence: { score: 5, reason: 'The cold entry returned the staged text.' },
            },
          },
        },
      ]),
    )
    Git.run(fixture.path, ['add', 'requirements/.pharaoh'], false)
    const finalStatus: unknown = JSON.parse(
      RequirementsTreeSteps.review(fixture.path, ['status', '--id', id], ''),
    )
    return status.parse(finalStatus)
  }

  private static review(cwd: string, args: readonly string[], input: string): string {
    const result: SpawnSyncReturns<string> = spawnSync(
      process.execPath,
      ['tools/workspace.mjs', 'exec', '--', 'pnpm', 'requirements', 'review', ...args],
      {
        cwd,
        env: Git.cleanEnv(false),
        input,
        encoding: 'utf8',
        timeout: 120_000,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
    )
    assert.ifError(result.error)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return result.stdout
  }

  private static committedProject(
    document: string,
    sources: ReadonlyMap<string, string> = new Map(),
  ): ReturnType<typeof mkdtempDisposableSync> {
    const fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
      new Map([
        ...sources,
        ['GLOSSARY.toml', readFileSync('GLOSSARY.toml', 'utf8')],
        ...RequirementsFixture.files(),
        ['.gitignore', '_build/\nnode_modules/\n'],
        [
          'tools/architecture/model.c4',
          `specification { element system
            element container
            tag tool
            tag doc
          }
          model { app = system 'App' {
            description '需求场景验收夹具'
            metadata { checks 'selfcheck' sourcePath 'tools' }
            code = container '验收实现' {
              #tool description '场景使用的工具'
              metadata { sourcePath 'tools/scenario' files ['tools/scenario/*.ts'] }
            }
            contract = container '规范来源' {
              #doc description '验收工程使用的规范'
              metadata { specPath 'requirements/sources/fixture' files ['requirements/sources/fixture/spec.md'] }
            }
          } app.code -> app.contract }`,
        ],
        ['tools/scenario/entry.ts', 'export const actual = 1\n'],
        ['requirements/sources/fixture/spec.md', '# 验收规范\n'],
        [
          'requirements/bindings.json',
          JSON.stringify({ current_version: '2', versions: { '2': { needs: {}, designs: {} } } }),
        ],
        [RequirementsTreeSteps.document, document],
      ]),
    )
    try {
      Git.run(
        fixture.path,
        [
          '-c',
          'user.name=BDD',
          '-c',
          'user.email=bdd@example.invalid',
          '-c',
          'commit.gpgsign=false',
          'commit',
          '--quiet',
          '-m',
          'test: commit requirements fixture',
        ],
        false,
      )
      return fixture
    } catch (error: unknown) {
      fixture.remove()
      throw error
    }
  }

  private static requirements(cwd: string, args: readonly string[]): Promise<string> {
    const launcher: readonly string[] = [
      '--import',
      import.meta.resolve('tsx'),
      fileURLToPath(new URL('../../../tools/cli/main.ts', import.meta.url)),
      'requirements',
      ...args,
    ]
    return HostProcess.output(process.execPath, launcher, {
      cwd,
      maxBuffer: 1024 * 1024,
      timeout: 45_000,
    })
  }
}
