import assert from 'node:assert/strict'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import type { SpawnSyncReturns } from 'node:child_process'
import { expect, test, vi } from 'vitest'
import type { MockInstance } from 'vitest'
import { z } from 'zod'
import { Option } from 'effect'
import { Git } from '../../../tools/cli/git/Git.ts'
import { RequirementsCli } from '../../../tools/cli/requirements/RequirementsCli.ts'
import { RequirementsReviewStore } from '../../../tools/cli/requirements/RequirementsReviewStore.ts'
import { CommandDiagnosticsFailure } from '../../../tools/cli/CommandDiagnosticsFailure.ts'

interface FixtureTicket {
  readonly id: string
  readonly token: string
}

interface FixtureReview {
  readonly ticket: FixtureTicket
}

interface FixtureAudit {
  readonly reviews: readonly FixtureReview[]
}

interface RelocationResult {
  readonly inherited: readonly string[]
}

interface FixtureReviewStatus {
  readonly id: string
  readonly valid: boolean
  readonly corrections: Option.Option<readonly string[]>
}

export class RequirementsDebtTest {
  private constructor() {}

  private static readonly first: string = 'c8a6967b-72f2-4419-ab40-22c3ec6a92eb'
  private static readonly second: string = 'c92070de-9d82-4229-b75f-c14965ba8696'
  private static readonly implementation: string = '288b8776-b0e5-4846-8f51-3c0242f86868'
  private static readonly auditSchema: z.ZodType<FixtureAudit> = z.object({
    reviews: z.array(z.object({ ticket: z.object({ id: z.string(), token: z.string() }) })),
  })

  private static document(second: boolean, body: string, linked: boolean = false): string {
    return (
      '.. needimport:: toolkit_sources\n\n.. design:: First\n   :id: ' +
      RequirementsDebtTest.first +
      '\n   :status: active\n\n   ' +
      body +
      '\n' +
      (second
        ? '\n.. design:: Second\n   :id: ' +
          RequirementsDebtTest.second +
          '\n   :status: active\n' +
          (linked ? '   :implements: ' + RequirementsDebtTest.implementation + '\n' : '') +
          '\n   Independent existing debt.\n'
        : '')
    )
  }

  private static project(committed: boolean = true, architecture: readonly string[] = []): string {
    mkdirSync(resolve('_build/requirements/tests'), { recursive: true })
    const rootFullPath: string = mkdtempSync(resolve('_build/requirements/tests/debt-'))
    mkdirSync(join(rootFullPath, 'requirements'))
    mkdirSync(join(rootFullPath, 'tools'))
    mkdirSync(join(rootFullPath, 'tools/architecture'))
    mkdirSync(join(rootFullPath, '_build/requirements'), { recursive: true })
    for (const name of [
      'ubproject.toml',
      'quality.toml',
      'conf.py',
      'gherkin_extract.py',
      'pyproject.toml',
      'uv.lock',
    ])
      copyFileSync(join('requirements', name), join(rootFullPath, 'requirements', name))
    symlinkSync(
      resolve('requirements/.venv'),
      join(rootFullPath, 'requirements/.venv'),
      process.platform === 'win32' ? 'junction' : 'dir',
    )
    writeFileSync(join(rootFullPath, '.gitignore'), '_build/\nrequirements/.venv/\n')
    writeFileSync(
      join(rootFullPath, 'tools/architecture/model.c4'),
      "specification { element system\n element container\n tag tool\n tag doc }\nmodel { app = system 'App' { description 'Root' metadata { sourcePath 'tools' checks 'selfcheck' }\n code = container 'Code' { #tool description 'Code' metadata { sourcePath 'tools' files ['tools/*.ts'] } }\n contract = container 'Contract' { #doc description 'Contract' metadata { specPath 'requirements/sources/fixture' files ['requirements/sources/fixture/spec.md'] } } }\n app.code -> app.contract }\n",
    )
    writeFileSync(join(rootFullPath, 'tools/value.ts'), 'export class Value {}\n')
    writeFileSync(
      join(rootFullPath, 'requirements/bindings.json'),
      JSON.stringify({
        current_version: '2',
        versions: {
          '2': {
            needs: {
              [RequirementsDebtTest.implementation]: {
                id: RequirementsDebtTest.implementation,
                type: 'implementation',
                title: 'Implementation',
                status: 'active',
                implements: [RequirementsDebtTest.first],
                content: 'Actual fixture.',
              },
            },
            designs: {
              [RequirementsDebtTest.first]: [
                { kind: 'typescript', relativePath: 'tools/value.ts', selector: 'Value' },
                { kind: 'architecture', element: 'app' },
                { kind: 'architecture', element: 'app.code' },
                { kind: 'architecture', element: 'app.contract' },
                { kind: 'architecture', element: 'relation::app.code->app.contract' },
                ...architecture.map((element: string): unknown => ({
                  kind: 'architecture',
                  element,
                })),
              ],
            },
          },
        },
      }),
    )
    writeFileSync(
      join(rootFullPath, 'requirements/index.rst'),
      RequirementsDebtTest.document(true, 'Original debt.'),
    )
    Git.run(rootFullPath, ['init', '--initial-branch=main'])
    Git.run(rootFullPath, ['config', 'user.name', 'Debt Fixture'])
    Git.run(rootFullPath, ['config', 'user.email', 'debt@example.invalid'])
    Git.run(rootFullPath, ['config', 'core.autocrlf', 'false'])
    if (committed) RequirementsDebtTest.commit(rootFullPath)
    return rootFullPath
  }

  private static commit(rootFullPath: string): void {
    Git.run(rootFullPath, ['add', '.'])
    Git.run(rootFullPath, ['-c', 'commit.gpgsign=false', 'commit', '-m', 'test: debt fixture'])
  }

  private static review(rootFullPath: string, args: readonly string[], input: string): string {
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
        input,
        windowsHide: true,
        env: Git.cleanEnv(false),
      },
    )
    process.stdout.write(
      JSON.stringify({
        command: ['requirements', 'review', ...args],
        milliseconds: performance.now() - started,
      }) + '\n',
    )
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return result.stdout
  }

  static {
    test(
      'BDD 门禁执行所选 Git 树的场景并比较提交基线',
      { timeout: 180_000 },
      async (): Promise<void> => {
        const rootFullPath: string = RequirementsDebtTest.project()
        const documentFullPath: string = join(rootFullPath, 'requirements/index.rst')
        const baseline: string = RequirementsDebtTest.document(true, 'Existing debt.')
        const scenario: string = [
          '',
          '   .. code-block:: gherkin',
          '',
          '      # language: zh-CN',
          '      功能: 工程路径',
          '        场景: 合法路径',
          '          当 校验工程相对路径 "地图/123/code"',
          '          那么 路径校验成功并返回 "地图/123/code"',
          '',
        ].join('\n')
        try {
          writeFileSync(documentFullPath, baseline + scenario)
          RequirementsDebtTest.commit(rootFullPath)
          const base: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
          writeFileSync(
            documentFullPath,
            baseline + scenario.replace('返回 "地图/123/code"', '返回 "错误结果"'),
          )
          RequirementsDebtTest.commit(rootFullPath)
          await assert.rejects(
            RequirementsCli.run(rootFullPath, ['verify', 'HEAD']),
            (failure: unknown): boolean =>
              failure instanceof CommandDiagnosticsFailure &&
              failure.details.diagnostics.some((item: string): boolean =>
                item.includes('路径校验成功并返回 "错误结果": FAILED'),
              ),
          )
          writeFileSync(documentFullPath, baseline)
          RequirementsDebtTest.commit(rootFullPath)
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD']), 0)
          assert.equal(
            await RequirementsCli.run(rootFullPath, ['verify', 'HEAD', '--base', base]),
            1,
          )
        } finally {
          rmSync(rootFullPath, { recursive: true })
        }
      },
    )

    test('已有未迁移输入仅警告，新增输入与非法证明阻断', async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project(true, [
        'app.pending',
        'app.old',
        'relation::app.pending->app.old',
      ])
      try {
        mkdirSync(join(rootFullPath, 'requirements/legacy/pending'), { recursive: true })
        mkdirSync(join(rootFullPath, 'src/pending'), { recursive: true })
        const legacyFullPath: string = join(rootFullPath, 'requirements/legacy/pending/spec.md')
        const pendingFullPath: string = join(rootFullPath, 'src/pending/value.ts')
        writeFileSync(legacyFullPath, '# Existing contract\n')
        writeFileSync(pendingFullPath, 'export class Pending {}\n')
        const modelFullPath: string = join(rootFullPath, 'tools/architecture/model.c4')
        writeFileSync(
          modelFullPath,
          readFileSync(modelFullPath, 'utf8') +
            "model { extend app { pending = container 'Pending' { #tool description 'Pending code' metadata { sourcePath 'src/pending' files ['src/pending/*.ts'] } } old = container 'Old' { #doc description 'Old contract' metadata { specPath 'requirements/legacy/pending' files ['requirements/legacy/pending/*.md'] } } } app.pending -> app.old }\n",
        )
        RequirementsDebtTest.commit(rootFullPath)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 0)
        writeFileSync(legacyFullPath, '# Changed contract\n')
        writeFileSync(pendingFullPath, 'export class Changed {}\n')
        const addedFullPath: string = join(rootFullPath, 'src/pending/added.ts')
        writeFileSync(addedFullPath, 'export class Added {}\n')
        const diagnostics: string[] = []
        const stderr: MockInstance<typeof process.stderr.write> = vi
          .spyOn(process.stderr, 'write')
          .mockImplementation((chunk: string | Uint8Array): boolean => {
            diagnostics.push(chunk.toString())
            return true
          })
        try {
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
        } finally {
          stderr.mockRestore()
        }
        const failures: string[] = diagnostics.join('').split('\n')
        for (const diagnosis of [
          'legacy: 新增或修改未迁移输入，须完成迁移 pending/spec.md',
          'pending: 新增或修改未迁移输入，须完成迁移 src/pending/value.ts',
          'pending: 新增或修改未迁移输入，须完成迁移 src/pending/added.ts',
        ])
          assert.ok(failures.includes(diagnosis), diagnostics.join(''))
        unlinkSync(addedFullPath)
        writeFileSync(legacyFullPath, '# Existing contract\n')
        writeFileSync(pendingFullPath, 'export class Pending {}\n')
        mkdirSync(join(rootFullPath, 'requirements/.pharaoh/receipts'), { recursive: true })
        writeFileSync(
          join(
            rootFullPath,
            'requirements/.pharaoh/receipts',
            RequirementsDebtTest.first + '.json',
          ),
          'invalid proof',
        )
        await assert.rejects(RequirementsCli.run(rootFullPath, ['verify']), SyntaxError)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test('基线直接读取 HEAD，未变旧账无需初始化，新增和修改欠账失败', async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project()
      try {
        assert.equal(
          await RequirementsCli.run(rootFullPath, ['verify', 'HEAD', '--base', 'HEAD']),
          0,
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 0)
        assert.notEqual(await RequirementsCli.run(rootFullPath, ['verify', '--strict']), 0)
        await expect(RequirementsCli.run(rootFullPath, ['debt', 'init'])).rejects.toThrow(
          '只读 status',
        )
        await expect(RequirementsCli.run(rootFullPath, ['debt', 'update'])).rejects.toThrow(
          '只读 status',
        )
        const documentFullPath: string = join(rootFullPath, 'requirements/index.rst')
        writeFileSync(documentFullPath, RequirementsDebtTest.document(true, 'Changed debt.'))
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD']), 0)
        const lockFullPath: string = join(rootFullPath, 'requirements/uv.lock')
        const lock: Buffer = readFileSync(lockFullPath)
        writeFileSync(lockFullPath, 'invalid lock file')
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD']), 0)
        Git.run(rootFullPath, ['add', 'requirements/uv.lock'])
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 2)
        writeFileSync(lockFullPath, lock)
        writeFileSync(
          documentFullPath,
          RequirementsDebtTest.document(false, 'Original debt.') +
            '\n.. design:: New\n   :id: a8bc5077-faa2-4b56-8481-e1bb1c097a04\n   :status: active\n\n   New debt.\n',
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
        writeFileSync(documentFullPath, RequirementsDebtTest.document(false, 'Original debt.'))
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 0)
        RequirementsDebtTest.commit(rootFullPath)
        writeFileSync(documentFullPath, RequirementsDebtTest.document(true, 'Original debt.'))
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    }, 120_000)

    test.each([false, true])(
      '架构声明搬迁保留待审状态或有效证明，已有证明 %s',
      async (reviewed: boolean): Promise<void> => {
        const rootFullPath: string = RequirementsDebtTest.project()
        try {
          const modelFullPath: string = join(rootFullPath, 'tools/architecture/model.c4')
          const extensionFullPath: string = join(rootFullPath, 'tools/architecture/extension.c4')
          const bindingsFullPath: string = join(rootFullPath, 'requirements/bindings.json')
          const valueFullPath: string = join(rootFullPath, 'tools/value.ts')
          const model: string = readFileSync(modelFullPath, 'utf8').replace(
            "files ['tools/*.ts']",
            "files ['tools/value.ts'] classes ['tools/value.ts#Value']",
          )
          writeFileSync(modelFullPath, model.replace('app.code -> app.contract', ''))
          writeFileSync(extensionFullPath, 'model { app.code -> app.contract }\n')
          RequirementsDebtTest.commit(rootFullPath)
          if (reviewed) {
            const audit: FixtureAudit = RequirementsDebtTest.auditSchema.parse(
              JSON.parse(
                RequirementsDebtTest.review(
                  rootFullPath,
                  ['audit', '--id', RequirementsDebtTest.first],
                  '',
                ),
              ),
            )
            const { id, token }: FixtureTicket = Option.getOrThrow(
              Option.fromUndefinedOr(audit.reviews[0]),
            ).ticket
            RequirementsDebtTest.review(
              rootFullPath,
              ['record', '--stdin'],
              JSON.stringify([
                {
                  id,
                  token,
                  verdict: {
                    axes: {
                      parent_fit: {
                        score: 5,
                        reason: 'Fixture scope is the Code element and its declared relation.',
                      },
                      reasoning: {
                        score: 5,
                        reason: 'The binding identifies Value as the declaration supporting Code.',
                      },
                      evidence: {
                        score: 5,
                        reason:
                          'The Code element owns Value and declares its dependency on Contract.',
                      },
                    },
                  },
                },
              ]),
            )
            RequirementsDebtTest.commit(rootFullPath)
          }
          renameSync(extensionFullPath, join(rootFullPath, 'tools/architecture/task.c4'))
          renameSync(valueFullPath, join(rootFullPath, 'tools/moved.ts'))
          writeFileSync(
            bindingsFullPath,
            readFileSync(bindingsFullPath, 'utf8').replace('tools/value.ts', 'tools/moved.ts'),
          )
          const movedModel: string = readFileSync(modelFullPath, 'utf8').replaceAll(
            'tools/value.ts',
            'tools/moved.ts',
          )
          writeFileSync(modelFullPath, movedModel)
          Git.run(rootFullPath, ['add', '--', 'tools', 'requirements/bindings.json'])
          if (reviewed) {
            const base: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
            const verdictPath: string =
              'requirements/.pharaoh/verdicts/' + RequirementsDebtTest.first + '.json'
            const receiptPath: string =
              'requirements/.pharaoh/receipts/' + RequirementsDebtTest.first + '.json'
            const verdictFullPath: string = join(rootFullPath, verdictPath)
            const original: unknown = JSON.parse(readFileSync(verdictFullPath, 'utf8'))
            const schema: z.ZodType<RelocationResult> = z.object({ inherited: z.array(z.string()) })
            const result: RelocationResult = schema.parse(
              JSON.parse(
                RequirementsDebtTest.review(rootFullPath, ['reconcile', '--relocate'], ''),
              ),
            )
            assert.deepEqual(result.inherited, [RequirementsDebtTest.first])
            const receipt: z.output<typeof RequirementsReviewStore.publicationSchema> =
              RequirementsReviewStore.publicationSchema.parse(
                JSON.parse(readFileSync(join(rootFullPath, receiptPath), 'utf8')),
              )
            assert.equal(receipt.ticket.snapshot.head, base)
            assert.deepEqual(JSON.parse(readFileSync(verdictFullPath, 'utf8')), {
              ...z.record(z.string(), z.json()).parse(original),
              reviewed_fingerprint: receipt.ticket.fingerprint,
            })
            Git.run(rootFullPath, ['add', '--', receiptPath, verdictPath])
          }
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)
          writeFileSync(join(rootFullPath, 'tools/other.ts'), 'export class Other {}\n')
          writeFileSync(
            modelFullPath,
            movedModel.replace(
              "files ['tools/moved.ts']",
              "files ['tools/moved.ts', 'tools/other.ts']",
            ),
          )
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
          writeFileSync(
            modelFullPath,
            movedModel.replace("description 'Code'", "description 'Changed responsibility'"),
          )
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
          if (reviewed) {
            Git.run(rootFullPath, ['add', '--', 'tools/architecture'])
            assert.deepEqual(
              JSON.parse(
                RequirementsDebtTest.review(rootFullPath, ['reconcile', '--relocate'], ''),
              ),
              { inherited: [], source: Git.run(rootFullPath, ['rev-parse', 'HEAD']) },
            )
          }
        } finally {
          rmSync(rootFullPath, { recursive: true })
        }
      },
      120_000,
    )

    test('绑定和导入追踪 Git 重命名，换绑到不同文件仍阻断', async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project()
      try {
        const valueFullPath: string = join(rootFullPath, 'tools/value.ts')
        const originalFullPath: string = join(rootFullPath, 'tools/original.ts')
        const alternativeFullPath: string = join(rootFullPath, 'tools/alternative.ts')
        const relocatedFullPath: string = join(rootFullPath, 'tools/relocated.ts')
        const copiedFullPath: string = join(rootFullPath, 'tools/copied.ts')
        const bindingsFullPath: string = join(rootFullPath, 'requirements/bindings.json')
        const bindings: string = readFileSync(bindingsFullPath, 'utf8')
        const original: string = 'export interface Contract { readonly original: number }\n'
        const alternative: string = 'export interface Contract { readonly alternative: string }\n'
        const declaration: string =
          'export class Value { public declare readonly value: Contract }\n'
        writeFileSync(originalFullPath, original)
        writeFileSync(alternativeFullPath, alternative)
        writeFileSync(
          valueFullPath,
          "import type { Contract } from './original.ts'\n" + declaration,
        )
        RequirementsDebtTest.commit(rootFullPath)

        renameSync(originalFullPath, join(rootFullPath, 'tools/moved.ts'))
        renameSync(valueFullPath, relocatedFullPath)
        const relocated: string = "import type { Contract } from './moved.ts'\n" + declaration
        writeFileSync(relocatedFullPath, relocated)
        writeFileSync(bindingsFullPath, bindings.replace('tools/value.ts', 'tools/relocated.ts'))
        Git.run(rootFullPath, ['add', '--', 'tools', 'requirements/bindings.json'])
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)

        writeFileSync(
          relocatedFullPath,
          "import type { Contract } from './alternative.ts'\n" + declaration,
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)

        writeFileSync(relocatedFullPath, relocated)
        writeFileSync(copiedFullPath, relocated)
        writeFileSync(bindingsFullPath, bindings.replace('tools/value.ts', 'tools/copied.ts'))
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    }, 120_000)

    test('没有 HEAD 时无历史欠账，所有现有缺口均为新增', async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project(false)
      try {
        assert.equal(Git.succeeds(rootFullPath, ['rev-parse', '--verify', 'HEAD']), false)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
        assert.equal(await RequirementsCli.run(rootFullPath, ['debt', 'status']), 1)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test('真实领取登记可分步还债，index 与 HEAD 独立，自身正文变化使证明过期', async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project()
      try {
        const audit: { reviews: readonly { ticket: { id: string; token: string } }[] } = z
          .object({
            reviews: z.array(z.object({ ticket: z.object({ id: z.string(), token: z.string() }) })),
          })
          .parse(
            JSON.parse(
              RequirementsDebtTest.review(
                rootFullPath,
                ['audit', '--id', RequirementsDebtTest.implementation],
                '',
              ),
            ),
          )
        const ticket: { id: string; token: string } = Option.getOrThrow(
          Option.fromNullishOr(audit.reviews[0]),
        ).ticket
        RequirementsDebtTest.review(
          rootFullPath,
          ['record', '--stdin'],
          JSON.stringify([
            {
              id: ticket.id,
              token: ticket.token,
              verdict: {
                axes: {
                  parent_fit: {
                    score: 4,
                    reason: 'The fixture implements the declared behavior.',
                    suggestion: 'Improve the implementation reference in the index.',
                  },
                  reasoning: {
                    score: 5,
                    reason: 'Fixture implementation states its original intent.',
                  },
                  evidence: {
                    score: 5,
                    reason:
                      'The implementation and its upstream design are present in the complete audit.',
                  },
                },
              },
            },
          ]),
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 0)
        RequirementsDebtTest.commit(rootFullPath)
        const base: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
        writeFileSync(
          join(rootFullPath, 'tools/value.ts'),
          '/** Changed contract */\nexport class Value {}\n',
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD']), 0)
        RequirementsDebtTest.commit(rootFullPath)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'HEAD', '--base', base]), 1)
        const reconciliation: { inherited: readonly string[]; pending: readonly string[] } = z
          .object({ inherited: z.array(z.string()), pending: z.array(z.string()) })
          .parse(JSON.parse(RequirementsDebtTest.review(rootFullPath, ['reconcile'], '')))
        assert.equal(reconciliation.inherited.includes(RequirementsDebtTest.implementation), false)
        assert.equal(
          reconciliation.pending.some((reason: string): boolean =>
            reason.startsWith(RequirementsDebtTest.implementation + ':'),
          ),
          false,
        )
        const implementationStatus: readonly { valid: boolean }[] = z
          .array(z.object({ valid: z.boolean() }))
          .parse(
            JSON.parse(
              RequirementsDebtTest.review(
                rootFullPath,
                ['status', '--id', RequirementsDebtTest.implementation],
                '',
              ),
            ),
          )
        assert.deepEqual(implementationStatus, [{ valid: true }])
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    }, 120_000)

    test('低分按基线逐轴棘轮，修正后凭新检视清偿', async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project()
      try {
        const sourceFullPath: string = join(rootFullPath, 'tools/value.ts')
        writeFileSync(
          sourceFullPath,
          'export class Value { public accepts(input: number): boolean { return true } }\n',
        )
        RequirementsDebtTest.commit(rootFullPath)
        const review: (args: readonly string[], input: string) => Promise<string> = async (
          args: readonly string[],
          input: string,
        ): Promise<string> => {
          const chunks: string[] = []
          const output: MockInstance<typeof process.stdout.write> = vi
            .spyOn(process.stdout, 'write')
            .mockImplementation((chunk: Parameters<typeof process.stdout.write>[0]): boolean => {
              chunks.push(chunk.toString())
              return true
            })
          try {
            assert.equal(
              await RequirementsCli.run(rootFullPath, ['review', ...args], (): string => input),
              0,
            )
          } finally {
            output.mockRestore()
          }
          return chunks.join('')
        }
        const assess: (score: number) => Promise<void> = async (score: number): Promise<void> => {
          const audit: FixtureAudit = RequirementsDebtTest.auditSchema.parse(
            JSON.parse(await review(['audit', '--id', RequirementsDebtTest.implementation], '')),
          )
          const ticket: FixtureTicket = Option.getOrThrow(
            Option.fromUndefinedOr(audit.reviews[0]),
          ).ticket
          await review(
            ['record', '--stdin'],
            JSON.stringify([
              {
                ...ticket,
                verdict: {
                  axes: {
                    parent_fit: {
                      score: 5,
                      reason: 'The implementation refers to the corresponding design.',
                    },
                    reasoning: { score: 5, reason: 'The fixture states its role.' },
                    evidence:
                      score < 4
                        ? {
                            score,
                            reason: 'The required rejection behavior is missing.',
                            suggestion: 'Add evidence that invalid input is rejected.',
                          }
                        : {
                            score,
                            reason:
                              'The implementation now documents the exercised rejection boundary.',
                          },
                  },
                },
              },
            ]),
          )
          Git.run(rootFullPath, ['add', 'requirements/.pharaoh'])
        }
        await assess(3)
        const pending: string = await review(['status', '--pending'], '')
        const states: readonly FixtureReviewStatus[] = z
          .array(
            z.object({
              id: z.string(),
              valid: z.boolean(),
              corrections: z.array(z.string()).optional().transform(Option.fromNullishOr),
            }),
          )
          .parse(JSON.parse(pending))
        const finding: FixtureReviewStatus = Option.getOrThrow(
          Option.fromUndefinedOr(
            states.find(
              (entry: FixtureReviewStatus): boolean =>
                entry.id === RequirementsDebtTest.implementation,
            ),
          ),
        )
        assert.equal(finding.valid, false)
        assert.deepEqual(Option.getOrThrow(finding.corrections), [
          'evidence 3/5，放行线 4：The required rejection behavior is missing.；纠偏：Add evidence that invalid input is rejected.',
        ])
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 1)
        RequirementsDebtTest.commit(rootFullPath)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', '--strict']), 1)
        await assess(2)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 1)
        for (const kind of ['verdicts', 'receipts'])
          unlinkSync(
            join(
              rootFullPath,
              'requirements/.pharaoh',
              kind,
              RequirementsDebtTest.implementation + '.json',
            ),
          )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
        Git.run(rootFullPath, ['add', 'requirements/.pharaoh'])
        writeFileSync(
          sourceFullPath,
          'export class Value { public accepts(input: number): boolean { return input > 0 } }\n',
        )
        Git.run(rootFullPath, ['add', 'tools/value.ts'])
        await assess(5)
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    }, 120_000)

    test('修改关联偿还结构义务后，剩余检视欠账仍阻断', async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project()
      try {
        writeFileSync(
          join(rootFullPath, 'requirements/index.rst'),
          RequirementsDebtTest.document(true, 'Original debt.', true),
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test('新增下游只产生自身欠账，不强制公共上游整项还债', (): void => {
      const rootFullPath: string = RequirementsDebtTest.project()
      try {
        const verificationId: string = '5beed55d-b6bd-41b2-baa3-eeb8747cdb11'
        const documentFullPath: string = join(rootFullPath, 'requirements/index.rst')
        writeFileSync(
          documentFullPath,
          readFileSync(documentFullPath, 'utf8') +
            '\n.. verification:: New downstream\n   :id: ' +
            verificationId +
            '\n   :status: active\n   :implements: ' +
            RequirementsDebtTest.implementation +
            '\n\n   New verification of the existing implementation.\n',
        )
        const status: SpawnSyncReturns<string> = spawnSync(
          process.execPath,
          [
            '--import',
            pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,
            resolve('tools/cli/main.ts'),
            'requirements',
            'debt',
            'status',
          ],
          { cwd: rootFullPath, encoding: 'utf8', windowsHide: true, env: Git.cleanEnv(false) },
        )
        assert.equal(status.status, 1, status.stdout + status.stderr)
        const report: { added: string[] } = z
          .object({ added: z.array(z.string()) })
          .parse(JSON.parse(status.stdout))
        assert.equal(report.added.length, 1)
        assert.ok(
          report.added.every((issue: string): boolean => issue.startsWith(verificationId + ':')),
        )
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test(
      '需求到验证全链自身变化须清偿，相邻正文变化不扩散旧账',
      { timeout: 120_000 },
      async (): Promise<void> => {
        const rootFullPath: string = RequirementsDebtTest.project()
        try {
          const stages: readonly { type: string; id: string }[] = [
            { type: 'source', id: '0b21b3c2-46bb-4f40-8734-dc23cdab0f11' },
            { type: 'interpretation', id: 'c8df9baa-f2e1-4ddd-aecc-9d9eb204ab11' },
            { type: 'decision', id: '17c6cb90-ab67-4d25-9641-4a936739ab11' },
            { type: 'design', id: '75596517-a847-452c-a882-5aa90a726b11' },
            { type: 'implementation', id: 'a62f7bed-579c-47ab-989c-95868c67bb11' },
            { type: 'verification', id: '5beed55d-b6bd-41b2-baa3-eeb8747cdb11' },
          ]
          const documentFullPath: string = join(rootFullPath, 'requirements/index.rst')
          const original: string =
            readFileSync(documentFullPath, 'utf8') +
            stages
              .map((stage: { type: string; id: string }, index: number): string => {
                const parent: Option.Option<{ type: string; id: string }> = Option.fromNullishOr(
                  stages[index - 1],
                )
                return (
                  '\n.. ' +
                  stage.type +
                  ':: ' +
                  stage.type +
                  '\n   :id: ' +
                  stage.id +
                  '\n   :status: active\n' +
                  Option.match(parent, {
                    onNone: (): string => '',
                    onSome: (value: { type: string; id: string }): string =>
                      '   :implements: ' + value.id + '\n',
                  }) +
                  '\n   Original ' +
                  stage.type +
                  ' body.\n'
                )
              })
              .join('')
          writeFileSync(documentFullPath, original)
          RequirementsDebtTest.commit(rootFullPath)
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 0)
          writeFileSync(
            documentFullPath,
            original.replace('Original source body.', 'Changed source body.'),
          )
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1)
          for (const stage of stages.slice(1)) {
            writeFileSync(
              documentFullPath,
              original.replace(
                'Original ' + stage.type + ' body.',
                'Changed ' + stage.type + ' body.',
              ),
            )
            assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 1, stage.type)
          }
          Git.run(rootFullPath, ['add', '.'])
          const submissions: { id: string; token: string; verdict: unknown }[] = []
          for (const stage of stages.slice(-1)) {
            const audit: FixtureAudit = RequirementsDebtTest.auditSchema.parse(
              JSON.parse(
                RequirementsDebtTest.review(rootFullPath, ['audit', '--id', stage.id], ''),
              ),
            )
            const ticket: FixtureTicket = Option.getOrThrow(
              Option.fromNullishOr(audit.reviews[0]),
            ).ticket
            submissions.push({
              ...ticket,
              verdict: {
                axes: {
                  parent_fit: { score: 5, reason: 'Fixture has its configured upstream type.' },
                  reasoning: { score: 5, reason: 'Fixture body explicitly states its stage.' },
                  evidence: { score: 5, reason: 'Complete adjacent fixture bodies are present.' },
                },
              },
            })
          }
          RequirementsDebtTest.review(
            rootFullPath,
            ['record', '--stdin'],
            JSON.stringify(submissions),
          )
          RequirementsDebtTest.commit(rootFullPath)
          assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 0)
          writeFileSync(
            documentFullPath,
            original
              .replace('Original implementation body.', 'Changed implementation body.')
              .replace('Original verification body.', 'Changed verification body.'),
          )
          const regression: SpawnSyncReturns<string> = spawnSync(
            process.execPath,
            [
              '--import',
              pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,
              resolve('tools/cli/main.ts'),
              'requirements',
              'debt',
              'status',
            ],
            { cwd: rootFullPath, encoding: 'utf8', windowsHide: true },
          )
          assert.equal(regression.status, 1, regression.stdout + regression.stderr)
          const added: readonly string[] = z
            .object({ added: z.array(z.string()) })
            .parse(JSON.parse(regression.stdout)).added
          assert.ok(
            added.some((issue: string): boolean =>
              issue.startsWith('5beed55d-b6bd-41b2-baa3-eeb8747cdb11: 新增欠账'),
            ),
            regression.stdout,
          )
        } finally {
          rmSync(rootFullPath, { recursive: true })
        }
      },
    )

    test('工作树审计持续移除已删除条目的证明', { timeout: 120_000 }, async (): Promise<void> => {
      const rootFullPath: string = RequirementsDebtTest.project()
      try {
        const ids: readonly string[] = [
          RequirementsDebtTest.first,
          RequirementsDebtTest.second,
          RequirementsDebtTest.implementation,
        ]
        const submissions: { id: string; token: string; verdict: unknown }[] = []
        const audit: FixtureAudit = RequirementsDebtTest.auditSchema.parse(
          JSON.parse(
            RequirementsDebtTest.review(
              rootFullPath,
              ['audit', ...ids.flatMap((id: string): string[] => ['--id', id])],
              '',
            ),
          ),
        )
        assert.deepEqual(
          audit.reviews.map((review: FixtureReview): string => review.ticket.id),
          ids,
        )
        for (const { ticket } of audit.reviews) {
          submissions.push({
            ...ticket,
            verdict: {
              axes: {
                parent_fit: { score: 5, reason: 'Fixture has its configured upstream type.' },
                reasoning: { score: 5, reason: 'Fixture body explicitly states its stage.' },
                evidence: { score: 5, reason: 'Complete adjacent fixture bodies are present.' },
              },
            },
          })
        }
        RequirementsDebtTest.review(
          rootFullPath,
          ['record', '--stdin'],
          JSON.stringify(submissions),
        )
        RequirementsDebtTest.commit(rootFullPath)
        const proof: (id: string, kind: 'verdicts' | 'receipts') => string = (
          id: string,
          kind: 'verdicts' | 'receipts',
        ): string => join(rootFullPath, 'requirements/.pharaoh', kind, id + '.json')
        const secondVerdict: string = readFileSync(
          proof(RequirementsDebtTest.second, 'verdicts'),
          'utf8',
        )
        const secondReceipt: string = readFileSync(
          proof(RequirementsDebtTest.second, 'receipts'),
          'utf8',
        )
        const secondToken: string = Option.getOrThrow(
          Option.fromNullishOr(
            submissions.find(
              (submission: { id: string }): boolean =>
                submission.id === RequirementsDebtTest.second,
            ),
          ),
        ).token
        writeFileSync(
          join(rootFullPath, 'requirements/index.rst'),
          RequirementsDebtTest.document(false, 'Original debt.'),
        )
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify']), 0)
        assert.equal(existsSync(proof(RequirementsDebtTest.second, 'verdicts')), false)
        assert.equal(existsSync(proof(RequirementsDebtTest.second, 'receipts')), false)
        assert.equal(existsSync(proof(RequirementsDebtTest.first, 'verdicts')), true)
        assert.equal(existsSync(proof(RequirementsDebtTest.implementation, 'verdicts')), true)
        mkdirSync(join(rootFullPath, 'requirements/.pharaoh/verdicts'), { recursive: true })
        mkdirSync(join(rootFullPath, 'requirements/.pharaoh/receipts'), { recursive: true })
        writeFileSync(proof(RequirementsDebtTest.second, 'verdicts'), secondVerdict)
        writeFileSync(proof(RequirementsDebtTest.second, 'receipts'), secondReceipt)
        Git.run(rootFullPath, ['add', 'requirements/index.rst'])
        writeFileSync(proof(RequirementsDebtTest.second, 'verdicts'), secondVerdict + '\n')
        const mismatched: SpawnSyncReturns<string> = spawnSync(
          process.execPath,
          [
            '--import',
            pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,
            resolve('tools/cli/main.ts'),
            'requirements',
            'review',
            'status',
            '--all',
          ],
          {
            cwd: rootFullPath,
            encoding: 'utf8',
            windowsHide: true,
            env: Git.cleanEnv(false),
          },
        )
        assert.notEqual(mismatched.status, 0, mismatched.stdout + mismatched.stderr)
        expect(mismatched.stderr).toContain('工作树意见与受检输入不同')
        assert.equal(existsSync(proof(RequirementsDebtTest.second, 'verdicts')), true)
        writeFileSync(proof(RequirementsDebtTest.second, 'verdicts'), secondVerdict)
        RequirementsDebtTest.review(rootFullPath, ['status', '--all'], '')
        assert.equal(existsSync(proof(RequirementsDebtTest.second, 'verdicts')), false)
        assert.equal(existsSync(proof(RequirementsDebtTest.second, 'receipts')), false)
        assert.equal(existsSync(proof(RequirementsDebtTest.first, 'verdicts')), true)
        const leftover: RequirementsReviewStore = new RequirementsReviewStore(rootFullPath)
        try {
          assert.throws((): void => {
            leftover.ticket(RequirementsDebtTest.second, secondToken)
          })
        } finally {
          leftover.close()
        }
        await expect(RequirementsCli.run(rootFullPath, ['verify', 'index'])).rejects.toThrow(
          '保留已删除或不再受审条目的证明',
        )
        Git.run(rootFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-m',
          'test: 历史树残留检视证明',
        ])
        await expect(RequirementsCli.run(rootFullPath, ['verify', 'HEAD'])).rejects.toThrow(
          '保留已删除或不再受审条目的证明',
        )
        Git.run(rootFullPath, ['add', 'requirements/.pharaoh'])
        assert.equal(await RequirementsCli.run(rootFullPath, ['verify', 'index']), 0)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })
  }
}
