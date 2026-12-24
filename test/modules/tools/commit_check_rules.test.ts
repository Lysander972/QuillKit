import { expect, test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Option } from 'effect'
import { CommitCheck } from '../../../tools/cli/checks/CommitCheck.ts'
import { HostProcessRunner, PnpmLaunch } from '../../../tools/cli/runtime/HostProcess.ts'
import type { HostLaunch } from '../../../tools/cli/runtime/HostProcess.ts'
import type { CommitGateWork } from '../../../tools/cli/checks/CommitCheck.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { RequirementsFixture } from '../../bdd/tooling/RequirementsFixture.ts'
import { GitFixture } from '../../support/GitFixture.ts'
import {
  LintFixtureProject,
  ResourceBoundary,
} from '../../../tools/governance/boundaries/resource-boundary.ts'
import { TestConcurrency } from '../../../tools/cli/runtime/TestConcurrency.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import { TypeScriptPrograms } from '../../../tools/governance/source/TypeScriptPrograms.ts'

/** @anchor selfcheck-gate */
class RefuseWork implements CommitGateWork {
  /** @anchor selfcheck-gate */
  public run(): Promise<number> {
    return Promise.resolve(1)
  }
}

/** @anchor selfcheck-gate */
class RestageWork implements CommitGateWork {
  /** @anchor selfcheck-gate */
  public constructor(private readonly repositoryFullPath: string) {}

  /** @anchor selfcheck-gate */
  public run(): Promise<number> {
    const relativePath: string = 'tools/code/alpha.ts'
    const text: string = '/** @anchor alpha */\nexport function alpha(): number { return 2 }\n'
    CommitCheckRulesTest.record(text)
    writeFileSync(join(this.repositoryFullPath, relativePath), text)
    Git.run(this.repositoryFullPath, ['add', '--', relativePath])
    return Promise.resolve(0)
  }
}

/** @anchor selfcheck-gate */
export class CommitCheckRulesTest {
  private static files: number = 0
  private static bytes: number = 0
  private static maximum: number = 0

  private constructor() {}

  /** @anchor selfcheck-gate */
  public static record(text: string): void {
    const size: number = Buffer.byteLength(text)
    CommitCheckRulesTest.files += 1
    CommitCheckRulesTest.bytes += size
    if (size > CommitCheckRulesTest.maximum) CommitCheckRulesTest.maximum = size
  }

  static {
    test('同一源码对象的符号消费者借用同一个检查器', (): void => {
      const source: ReturnType<typeof TypeScriptSource.parse> = TypeScriptSource.parse(
        'export const value = 1',
        'entry.ts',
      )
      const updated: ReturnType<typeof TypeScriptSource.parse> = TypeScriptSource.parse(
        'export const value = 2',
        source.fileName,
      )
      const checker: ReturnType<typeof TypeScriptPrograms.singleSource> =
        TypeScriptPrograms.singleSource(source)
      assert.equal(TypeScriptPrograms.singleSource(source), checker)
      assert.notEqual(TypeScriptPrograms.singleSource(updated), checker)
    })

    test('静态自举将 LikeC4 构造入口留给 ArchitectureRules', (): void => {
      const samples: readonly string[] = [
        "import { LikeC4 as Model } from 'likec4'; Model.fromSource(source)",
        "import * as services from '@likec4/language-server'; services.createLanguageServices()",
        "const { LikeC4 } = await import('likec4'); LikeC4['fromWorkspace']()",
        "const { createLanguageServices: create } = require('@likec4/language-server'); create()",
      ]
      for (const sample of samples)
        assert.ok(
          ResourceBoundary.check(TypeScriptSource.parse(sample, 'tools/cli/probe.ts')).some(
            (diagnostic: string): boolean => diagnostic.includes('必须由 ArchitectureRules 构造'),
          ),
        )
      assert.deepEqual(
        ResourceBoundary.check(
          TypeScriptSource.parse(
            "import type { ElementModel } from 'likec4/model'",
            'tools/cli/probe.ts',
          ),
        ),
        [],
      )
    })

    test('静态自举拒绝所有者新增第二个整仓构造点', (): void => {
      const source: ReturnType<typeof TypeScriptSource.parse> = TypeScriptSource.parse(
        'RepositoryTypeScript.open(root); RepositoryTypeScript.open(root)',
        'tools/cli/checks/TypedCheck.ts',
      )
      assert.deepEqual(ResourceBoundary.check(source), [
        'tools/cli/checks/TypedCheck.ts:1: 重对象在其所有者中只能有一个构造点：open',
      ])
    })

    test('静态自举拒绝在 Program 提供者之外直接或间接引用创建 API', (): void => {
      const samples: readonly string[] = [
        "import ts from 'typescript'; ts.createProgram([], {})",
        "import ts from 'typescript'; const create = ts['createIncrementalProgram']; create(options)",
        "import { createLanguageService as create } from 'typescript'; create(host)",
        "import ts from 'typescript'; const { createProgram: create } = ts; create([], {})",
      ]
      for (const sample of samples) {
        const violations: readonly string[] = ResourceBoundary.check(
          TypeScriptSource.parse(sample, 'tools/cli/probe.ts'),
        )
        assert.equal(violations.length, 1)
        assert.ok(violations.join('\n').includes('只能从 TypeScriptPrograms 创建 Program'))
      }
      assert.deepEqual(
        ResourceBoundary.check(
          TypeScriptSource.parse(
            samples.join('\n'),
            'tools/governance/source/TypeScriptPrograms.ts',
          ),
        ),
        [],
      )
    })

    test('测试并发按 CPU、内存、覆盖率和显式上限确定', (): void => {
      const ampleMemory: number = 16 * 1024
      assert.equal(TestConcurrency.workers(12, ampleMemory, false, Option.none()), 12)
      assert.equal(TestConcurrency.workers(12, ampleMemory, true, Option.none()), 10)
      assert.equal(TestConcurrency.workers(4, ampleMemory, true, Option.none()), 4)
      assert.equal(TestConcurrency.workers(12, 3072, false, Option.none()), 2)
      assert.equal(TestConcurrency.workers(12, 1024, true, Option.none()), 1)
      assert.equal(TestConcurrency.workers(12, ampleMemory, true, Option.some('6')), 6)
      assert.equal(TestConcurrency.workers(4, ampleMemory, true, Option.some('6')), 4)
      assert.throws((): number => TestConcurrency.workers(4, ampleMemory, false, Option.some('0')))
    })

    test('Vitest 配置拒绝固定 workers 以及覆盖调度结果', (): void => {
      const file: string = 'vitest.config.mjs'
      const prefix: string = 'export default defineConfig({ test: { fileParallelism: true, '
      const suffix: string = '} })'
      const adaptive: string = 'maxWorkers: TestConcurrency.forRun(coverage)'
      assert.deepEqual(
        ResourceBoundary.check(TypeScriptSource.parse(prefix + adaptive + suffix, file)),
        [],
      )
      for (const fields of [
        'maxWorkers: 2',
        'maxWorkers: process.env.CI ? 2 : 8',
        adaptive + ', ...defaults',
        adaptive + ', maxWorkers: 4',
        adaptive + ', ["maxWorkers"]: 4',
        adaptive + ', fileParallelism: false',
      ]) {
        assert.equal(
          ResourceBoundary.check(TypeScriptSource.parse(prefix + fields + suffix, file)).length,
          1,
        )
      }
    })

    test('浏览器预算拒绝逐用例启动和用例并发', (): void => {
      const file: string = 'test/modules/canvas-render/fixture.test.ts'
      const source: string = "import { chromium as engine } from 'playwright'\n"
      const shared: string =
        'class Suite { static { beforeAll(async () => { await engine.launch() }) } }'
      assert.deepEqual(ResourceBoundary.check(TypeScriptSource.parse(source + shared, file)), [])
      for (const invalid of [
        "test.each(items)('%s', () => engine.launch())",
        shared + "\ntest.concurrent('render', run)",
        shared + '\nclass Second { static { beforeAll(() => engine.launch()) } }',
        'class Suite { static { beforeAll(async () => { for (const item of items) await engine.launch() }) } }',
      ]) {
        assert.equal(
          ResourceBoundary.check(TypeScriptSource.parse(source + invalid, file)).length,
          1,
        )
      }
    })

    test('解包预算拒绝测试绕过受控入口', (): void => {
      const file: string = 'test/modules/vscode-frontend/extension.test.ts'
      const source: string = "import { unzipSync as extract } from 'fflate'\n"
      assert.deepEqual(
        ResourceBoundary.check(
          TypeScriptSource.parse(
            source + 'class Test { static unpack() { extract(bytes) } }',
            file,
          ),
        ),
        [],
      )
      assert.equal(
        ResourceBoundary.check(
          TypeScriptSource.parse(source + 'test("archive", () => extract(bytes))', file),
        ).length,
        1,
      )
    })

    test('资源门禁隔离规则测试与整仓 ESLint 配置', (): void => {
      const file: string = 'test/modules/tools/example.test.ts'
      const source: string = "import { ESLint as Engine } from 'eslint'\n"
      assert.equal(
        ResourceBoundary.check(TypeScriptSource.parse(source + 'new Engine()', file)).length,
        1,
      )
      assert.deepEqual(
        ResourceBoundary.check(
          TypeScriptSource.parse(source + 'new Engine({ overrideConfigFile: true })', file),
        ),
        [],
      )
      assert.equal(
        ResourceBoundary.check(
          TypeScriptSource.parse(
            'new Engine({ overrideConfigFile: true, overrideConfig: { languageOptions: { parserOptions: { projectService: true } } } })',
            file,
          ),
        ).length,
        1,
      )
    })

    test('资源门禁拒绝重任务在异步回调内并发启动', (): void => {
      const file: string = 'tools/cli/checks/CommitCheck.ts'
      assert.equal(
        ResourceBoundary.check(
          TypeScriptSource.parse(
            'class CommitCheck { async ci() { await Promise.all(tasks.map(async (name) => await CommitCheck.script(root, name))) } }',
            file,
          ),
        ).length,
        1,
      )
      assert.deepEqual(
        ResourceBoundary.check(
          TypeScriptSource.parse(
            'class CommitCheck { async ci() { for (const name of tasks) { await CommitCheck.script(root, name) } } }',
            file,
          ),
        ),
        [],
      )
      assert.equal(
        ResourceBoundary.check(
          TypeScriptSource.parse(
            "class CommitCheck { async run() { await CommitCheck.script(root, 'test:coverage') } }",
            file,
          ),
        ).length,
        1,
      )
    })

    test('类型规则夹具禁止继承或重新枚举项目源码', (): void => {
      const compilerOptions: { readonly types: readonly string[]; readonly noResolve: boolean } = {
        types: [],
        noResolve: true,
      }
      const files: readonly string[] = ['../../modules/tools/style_rules.test.ts']
      assert.equal(LintFixtureProject.valid(JSON.stringify({ compilerOptions, files })), true)
      assert.equal(
        LintFixtureProject.valid(
          JSON.stringify({
            compilerOptions,
            files,
            extends: '../../../tsconfig.json',
          }),
        ),
        false,
      )
      assert.equal(
        LintFixtureProject.valid(JSON.stringify({ compilerOptions, files, include: ['**/*.ts'] })),
        false,
      )
    })

    test('关闭强制暂存允许草稿，检查失败不写 index，检查期间重新暂存仍拒绝', async (): Promise<void> => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests/commit-gate-'))
      try {
        GitFixture.create(rootFullPath)
        mkdirSync(join(rootFullPath, 'requirements'))
        RequirementsFixture.install(rootFullPath, 'on', true, true)
        Git.run(rootFullPath, ['add', 'requirements'])
        writeFileSync(join(rootFullPath, 'tools/code/draft.ts'), 'export const draft = 1\n')
        await expect(CommitCheck.gate(rootFullPath, Option.some(new RefuseWork()))).rejects.toThrow(
          '治理输入尚未全部暂存',
        )
        RequirementsFixture.install(rootFullPath, 'on', true, false)
        Git.run(rootFullPath, ['add', 'requirements/ubproject.toml'])
        const initial: string = Git.run(rootFullPath, ['write-tree'])
        assert.equal(await CommitCheck.gate(rootFullPath, Option.some(new RefuseWork())), 1)
        assert.equal(Git.run(rootFullPath, ['write-tree']), initial)
        await expect(
          CommitCheck.gate(rootFullPath, Option.some(new RestageWork(rootFullPath))),
        ).rejects.toThrow('检查期间受检 index 已变化')
        assert.notEqual(Git.run(rootFullPath, ['write-tree']), initial)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test('死代码检查通过后启动一次共享类型检查', async (): Promise<void> => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests', 'toolkit-commit-tools-'))
      try {
        const manifest: string = JSON.stringify({
          scripts: {
            'check:dead-code': "node --eval \"require('fs').writeFileSync('dead-code.ok','1')\"",
            'check:typed':
              "node --eval \"const fs = require('fs'); fs.accessSync('dead-code.ok'); fs.writeFileSync('lint.ok','1')\"",
          },
        })
        CommitCheckRulesTest.record(manifest)
        writeFileSync(join(rootFullPath, 'package.json'), manifest)
        assert.equal(await CommitCheck.tools(rootFullPath), 0)
        assert.equal(readFileSync(join(rootFullPath, 'lint.ok'), 'utf8'), '1')
        const failing: string = JSON.stringify({
          scripts: {
            'check:typed': "node --eval \"require('fs').writeFileSync('lint.ok','2')\"",
            'check:dead-code': 'node --eval "process.exit(2)"',
          },
        })
        CommitCheckRulesTest.record(failing)
        writeFileSync(join(rootFullPath, 'package.json'), failing)
        assert.equal(await CommitCheck.tools(rootFullPath), 1)
        assert.equal(readFileSync(join(rootFullPath, 'lint.ok'), 'utf8'), '1')
      } finally {
        rmSync(rootFullPath, { recursive: true, force: true })
      }
    })

    test('pnpm 按宿主平台表启动，缺失进程返回 1', async (): Promise<void> => {
      const args: readonly string[] = ['--dir', 'repo', '--ignore-workspace', 'run', 'check:format']
      const windows: HostLaunch = PnpmLaunch.forPlatform('win32', args)
      assert.deepEqual(windows, {
        file: process.execPath,
        args: [process.env.npm_execpath, ...args],
        windowsHide: true,
      })
      const posix: readonly NodeJS.Platform[] = [
        'aix',
        'android',
        'cygwin',
        'darwin',
        'freebsd',
        'haiku',
        'linux',
        'netbsd',
        'openbsd',
        'sunos',
      ]
      for (const platform of posix) {
        assert.deepEqual(PnpmLaunch.forPlatform(platform, args), {
          file: 'pnpm',
          args: [...args],
          windowsHide: true,
        })
      }
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests', 'toolkit-commit-spawn-'))
      const unhandled: unknown[] = []
      const listener: (error: unknown) => void = (error: unknown): void => {
        unhandled.push(error)
      }
      process.on('unhandledRejection', listener)
      const errors: unknown[] = []
      vi.spyOn(console, 'error').mockImplementation((error: unknown): void => {
        errors.push(error)
      })
      try {
        assert.equal(
          await HostProcessRunner.run(
            { file: join(rootFullPath, 'missing-pnpm'), args: [], windowsHide: true },
            rootFullPath,
          ),
          1,
        )
        assert.equal(errors.length, 1)
        assert.ok(errors[0] instanceof Error)
        expect(errors[0].message).toContain('ENOENT')
        expect(errors[0].message).toContain('missing-pnpm')
        await new Promise((resolve: (value: number) => void): void => {
          setImmediate((): void => {
            resolve(0)
          })
        })
        assert.equal(unhandled.length, 0)
      } finally {
        vi.restoreAllMocks()
        process.off('unhandledRejection', listener)
        rmSync(rootFullPath, { recursive: true, force: true })
      }
    })
  }
}
