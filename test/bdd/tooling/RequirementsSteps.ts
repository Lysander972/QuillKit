import { ArchitectureLifecycleValidation } from '../../../tools/governance/architecture/ArchitectureLifecycleValidation.ts'
import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { Option, Result } from 'effect'
import { ESLint, type Linter } from 'eslint'
import { z } from 'zod'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { FileText } from '../../../src/toolkit/foundation/text/FileText.ts'
import type { RequirementSteps } from '@lilysandros/requirements-trace/RequirementSteps'
import { ExtensionPackagingSteps } from './ExtensionPackagingSteps.ts'
import { ArchitectureBehaviorSteps } from './ArchitectureBehaviorSteps.ts'
import { ConfigurationLanguageSteps } from './ConfigurationLanguageSteps.ts'
import { ConfigurationCheckFixture } from './ConfigurationCheckFixture.ts'
import { BddGitFixture } from './BddGitFixture.ts'
import { RequirementsTreeSteps } from './RequirementsTreeSteps.ts'
import {
  RequirementsGraph,
  type GraphNeed,
} from '@lilysandros/requirements-trace/RequirementsGraph'
import {
  RequirementsReviewBrief,
  RequirementsReviewContext,
  type NativeBrief,
  type RelatedNeed,
} from '@lilysandros/requirements-trace/RequirementsReviewBrief'
import {
  RequirementsConfig,
  type RequirementsQuality,
} from '@lilysandros/requirements-trace/RequirementsConfig'
import { RequirementsReview } from '@lilysandros/requirements-trace/RequirementsReviewProtocol'
import {
  RequirementsReviewStore,
  type ReviewPublication,
  type ReviewSnapshot,
  type ReviewTicket,
} from '@lilysandros/requirements-trace/RequirementsReviewStore'
import { WorkspaceInstall } from '../../../tools/cli/workspace/WorkspaceInstall.ts'
import {
  BddDesign,
  RequirementsBddCoverage,
} from '@lilysandros/requirements-trace/RequirementsBddCoverage'
import { CommitMessageGuard } from '../../../tools/cli/git/HookGuards.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { TestConcurrency } from '../../../tools/cli/runtime/TestConcurrency.ts'
import { MutationWorkers, type WorkerGroup } from '../../../tools/cli/runtime/MutationWorkers.ts'
import { TestMetrics } from '../../../tools/cli/reports/TestMetrics.ts'
import { LocalCiMonitor } from '../../../tools/cli/runtime/LocalCiMonitor.ts'
import { CodebaseConfiguration } from '../../../tools/governance/coding/eslint/CodebaseConfiguration.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import { BackgroundScripts } from '../../../tools/governance/boundaries/background-scripts.ts'
import { CognitiveComplexity } from '../../../tools/governance/coding/source/CognitiveComplexity.ts'
import { ServiceConstruction } from '../../../tools/governance/coding/eslint/ServiceConstruction.ts'
import {
  ModuleImportRules,
  type SourcePackage,
} from '../../../tools/governance/coding/eslint/StructuralRules.ts'
import { CheckTextNormalization } from '../../../tools/cli/checks/CheckTextNormalization.ts'
import { CheckDuplication } from '../../../tools/cli/checks/CheckDuplication.ts'
import { CheckLegacyFreeze } from '../../../tools/cli/checks/CheckLegacyFreeze.ts'
import { PullRequestFormat } from '../../../tools/cli/format/PullRequestFormat.ts'
import { CheckWorkspaceHygiene } from '../../../tools/cli/checks/CheckWorkspaceHygiene.ts'
import { HostProcess, PnpmLaunch, type HostLaunch } from '../../../tools/cli/runtime/HostProcess.ts'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '@lilysandros/requirements-trace/ArchitectureProject'
import {
  ArchitectureRules,
  type ArchitectureDeclarations,
} from '@lilysandros/requirements-trace/ArchitectureRules'
interface BddCoverageWorld {
  violations: readonly string[]
}
interface MiseConfigurationWorld {
  originalMiseCheck: Awaited<ReturnType<ConfigurationCheckFixture['check']>>
  restrictedMiseCheck: Awaited<ReturnType<ConfigurationCheckFixture['check']>>
}
interface CommitMessageWorld {
  result: Result.Result<number, unknown>
}
interface TestConcurrencyWorld {
  workers: Result.Result<number, unknown>
}
interface MutationWorld {
  concurrency: number
  completed: number[]
}
/** @anchor mutation-workers */
class MutationSlot extends AbortController {
  public dispose(): void {
    this.abort()
  }
}
interface LocalCiWorld {
  exitStatus: number
}
interface LintRuleWorld {
  diagnostics: readonly Linter.LintMessage[]
}
interface ConstructionWorld {
  service: string
  violations: readonly string[]
}
interface RepositoryTextWorld {
  relativePath: string
  inspection: ReturnType<typeof CheckTextNormalization.inspect>
}
interface GovernanceWorld {
  diagnostics: readonly string[]
}
interface DuplicationWorld {
  duplicationExitCode: number
  buildEntries: readonly string[]
}
interface MigratedSourceWorld {
  original: string
  migrated: string
}
interface ReviewContextWorld {
  context: ReturnType<typeof RequirementsReviewContext.read>
  graph: RequirementsGraph
  designBriefs: NativeBrief[]
  verificationBriefs: NativeBrief[]
}
interface PrepareWorkspaceWorld {
  hooksPath: string
  code: number
}
interface ReviewTransactionWorld {
  afterRejected: readonly ReviewPublication[]
  afterRetry: readonly ReviewPublication[]
}
export class RequirementsSteps {
  private constructor() {}
  public static register(this: void, steps: RequirementSteps): void {
    let rootArchitecture: Option.Option<Promise<ArchitectureSnapshot>> = Option.none()
    const architecture: () => Promise<ArchitectureSnapshot> = (): Promise<ArchitectureSnapshot> => {
      if (Option.isNone(rootArchitecture))
        rootArchitecture = Option.some(ArchitectureProject.load(process.cwd(), Option.none()))
      return Option.getOrThrow(rootArchitecture)
    }
    ArchitectureBehaviorSteps.register(steps)
    ConfigurationLanguageSteps.register(steps)
    RequirementsTreeSteps.register(steps)
    steps.When(
      '配置门禁依次检查原始 mise 配置和只保留 EXE 的配置',
      { timeout: 30_000 },
      async function (this: MiseConfigurationWorld): Promise<void> {
        using fixture: ConfigurationCheckFixture = await ConfigurationCheckFixture.create()
        const miseFullPath: string = join(fixture.repositoryFullPath, 'mise.toml')
        const original: string = readFileSync(miseFullPath, 'utf8')
        this.originalMiseCheck = await fixture.check()
        writeFileSync(miseFullPath, original.replace('.COM;.EXE;.BAT;.CMD', '.EXE'))
        this.restrictedMiseCheck = await fixture.check()
      },
    )
    steps.Then(
      '原始配置通过且缺少命令脚本扩展名的配置失败',
      function (this: MiseConfigurationWorld): void {
        assert.deepEqual(this.originalMiseCheck, { code: 0, diagnostics: [] })
        assert.deepEqual(this.restrictedMiseCheck, {
          code: 1,
          diagnostics: ['mise.toml: PATHEXT 必须声明 Windows 原生程序与命令脚本扩展名'],
        })
      },
    )
    steps.When(
      '登记一组包含无效令牌的检视意见，再用原令牌登记',
      function (this: ReviewTransactionWorld): void {
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([['README.md', '# 审计夹具\n']]),
        )
        Git.run(fixture.path, [
          '-c',
          'user.name=BDD',
          '-c',
          'user.email=bdd@example.invalid',
          'commit',
          '--quiet',
          '-m',
          'Review input',
        ])
        const snapshot: ReviewSnapshot = RequirementsReview.snapshot(fixture.path)
        const issuer: RequirementsReviewStore = new RequirementsReviewStore(fixture.path)
        const recorder: RequirementsReviewStore = new RequirementsReviewStore(fixture.path)
        try {
          const tickets: readonly ReviewTicket[] = issuer.issue(
            ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'].map(
              (id: string): Omit<ReviewTicket, 'token'> => ({
                id,
                snapshot,
                fingerprint: '作者正文',
                criteria: '评分标准',
                coverage: 'c'.repeat(64),
                subjects: [],
              }),
            ),
          )
          const opinions: ReviewPublication[] = tickets.map(
            (ticket: ReviewTicket): ReviewPublication => ({
              ticket,
              verdict: JSON.stringify({ summary: '事务夹具' }),
              recordedAt: new Date().toISOString(),
            }),
          )
          const [firstOpinion, secondOpinion]: ReviewPublication[] = opinions
          const first: ReviewPublication = Option.getOrThrow(Option.fromUndefinedOr(firstOpinion))
          const second: ReviewPublication = Option.getOrThrow(Option.fromUndefinedOr(secondOpinion))
          assert.throws((): void => {
            recorder.record([
              first,
              { ...second, ticket: { ...second.ticket, token: '0'.repeat(64) } },
            ])
          })
          this.afterRejected = issuer.pending()
          recorder.record(opinions)
          this.afterRetry = issuer.pending()
          assert.throws((): void => {
            issuer.record(opinions)
          })
        } finally {
          recorder.close()
          issuer.close()
        }
      },
    )
    steps.Then(
      '失败的整组意见不留下待发布记录，原令牌只产生一次待发布记录',
      function (this: ReviewTransactionWorld): void {
        assert.deepEqual(this.afterRejected, [])
        assert.deepEqual(
          this.afterRetry.map(({ ticket }: ReviewPublication): string => ticket.id),
          ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'],
        )
      },
    )
    steps.When(
      '对新的 Git 工作区连续执行两次安装生命周期',
      function (this: PrepareWorkspaceWorld): void {
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([['README.md', '# 工作区\n']]),
        )
        assert.equal(WorkspaceInstall.run(fixture.path), 0)
        this.code = WorkspaceInstall.run(fixture.path)
        this.hooksPath = Git.run(fixture.path, ['config', '--local', '--get', 'core.hooksPath'])
      },
    )
    steps.Then(
      '安装生命周期成功并保留唯一的仓库钩子入口',
      function (this: PrepareWorkspaceWorld): void {
        assert.equal(this.code, 0)
        assert.equal(this.hooksPath, 'tools/git-hooks')
      },
    )
    steps.When(
      '读取带有两层依据和自身设计投影的检视上下文',
      function (this: ReviewContextWorld): void {
        const source: GraphNeed = RequirementsSteps.reviewNeed('A', 'source', [])
        const decision: GraphNeed = RequirementsSteps.reviewNeed('B', 'decision', [source.id])
        const design: GraphNeed = RequirementsSteps.reviewNeed('C', 'design', [decision.id])
        const implementation: GraphNeed = RequirementsSteps.reviewNeed('D', 'implementation', [
          design.id,
        ])
        const verification: GraphNeed = RequirementsSteps.reviewNeed('E', 'verification', [
          implementation.id,
        ])
        this.graph = new RequirementsGraph(
          new Map([
            [source.id, source],
            [decision.id, decision],
            [design.id, { ...design, anchors: '设计实现投影' }],
            [implementation.id, implementation],
            [verification.id, verification],
          ]),
        )
        this.context = RequirementsReviewContext.read(this.graph, design.id)
      },
    )
    steps.Then(
      '只交付当前设计、直接依据正文及当前设计自身投影',
      function (this: ReviewContextWorld): void {
        assert.equal(this.context.anchor.body, 'C 作者正文')
        assert.equal(this.context.anchors, '设计实现投影')
        assert.deepEqual(
          this.context.related.map((item: RelatedNeed): readonly [string, string] => [
            item.id,
            item.body,
          ]),
          [['B', 'B 作者正文']],
        )
        assert.deepEqual(this.context.links.implements, ['B'])
      },
    )
    steps.When(
      '将设计投影与直接依据正文分别修改后生成检视简报',
      function (this: ReviewContextWorld): void {
        // @non-manual-path 此场景读取正式评分标准作为检视输入。
        const quality: RequirementsQuality = RequirementsConfig.load(
          resolve('requirements'),
        ).quality
        const changes: readonly GraphNeed[] = [
          { ...this.graph.need('C'), anchors: '新的设计投影' },
          { ...this.graph.need('B'), content: '修正后的依据正文' },
        ]
        const graphs: readonly RequirementsGraph[] = [
          this.graph,
          ...changes.map((changed: GraphNeed): RequirementsGraph => {
            const needs: Map<string, GraphNeed> = new Map()
            for (const need of this.graph.all()) needs.set(need.id, need)
            needs.set(changed.id, changed)
            return new RequirementsGraph(needs)
          }),
        ]
        this.designBriefs = []
        this.verificationBriefs = []
        for (const graph of graphs) {
          this.designBriefs.push(
            RequirementsReviewBrief.brief(
              graph,
              RequirementsReviewContext.read(graph, 'C'),
              quality,
            ),
          )
          this.verificationBriefs.push(
            RequirementsReviewBrief.brief(
              graph,
              RequirementsReviewContext.read(graph, 'E'),
              quality,
            ),
          )
        }
      },
    )
    steps.Then(
      '设计投影变化只更新设计自身指纹，直接依据正文变化只更新依据指纹',
      function (this: ReviewContextWorld): void {
        const [original, projection, prose]: NativeBrief[] = this.designBriefs
        assert.ok(original !== undefined && projection !== undefined && prose !== undefined)
        assert.notEqual(projection.fingerprints.C, original.fingerprints.C)
        assert.equal(projection.fingerprints.B, original.fingerprints.B)
        assert.equal(prose.fingerprints.C, original.fingerprints.C)
        assert.notEqual(prose.fingerprints.B, original.fingerprints.B)
      },
    )
    steps.Then('两次修改均不改变验证条目的检视简报', function (this: ReviewContextWorld): void {
      const [original, ...updated]: readonly NativeBrief[] = this.verificationBriefs
      for (const brief of updated) assert.deepEqual(brief, original)
    })
    steps.When(
      '检查标题为 {string} 的 PR 正文',
      function (this: GovernanceWorld, title: string, body: string): void {
        this.diagnostics = PullRequestFormat.validate(title, Option.some(body))
      },
    )
    steps.When(
      '将 Git 树中的需求原文从 {string} 迁到 {string}',
      function (this: MigratedSourceWorld, before: string, after: string): void {
        const [original, migrated]: readonly [string, string] =
          RequirementsSteps.moveSourceBetweenTrees(before, after)
        this.original = original
        this.migrated = migrated
      },
    )
    steps.Then(
      '迁移前后的 Git 树均交付原文，保留缩进及末尾空行',
      function (this: MigratedSourceWorld): void {
        assert.equal(this.original, '# 原文\n\n  保留缩进和末尾空行。\n\n')
        assert.equal(this.migrated, this.original)
      },
    )
    steps.When(
      '检查根脚本 {string} 的下列命令',
      function (this: GovernanceWorld, name: string, command: string): void {
        this.diagnostics = BackgroundScripts.check({ [name]: command })
      },
    )
    steps.When(
      '将已冻结的参考文件 {string} 修改为 {string} 并暂存',
      function (this: GovernanceWorld, relativePath: string, contents: string): void {
        using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
          new Map([[relativePath, '原始参考\n']]),
        )
        const fileFullPath: string = join(fixture.path, relativePath)
        Git.run(fixture.path, [
          '-c',
          'user.name=BDD',
          '-c',
          'user.email=bdd@example.invalid',
          'commit',
          '--quiet',
          '-m',
          'Freeze reference',
        ])
        const baseline: string = Git.run(fixture.path, ['rev-parse', 'HEAD'])
        writeFileSync(fileFullPath, contents + '\n')
        Git.run(fixture.path, ['add', relativePath])
        const index: string = Git.run(fixture.path, ['write-tree'])
        this.diagnostics = CheckLegacyFreeze.verify(fixture.path, baseline, index).map(
          (diagnostic: string): string => diagnostic.replace(baseline, '受检基线'),
        )
      },
    )
    steps.When('在未登记的源码子目录建立 node_modules', function (this: GovernanceWorld): void {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      using fixture: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
        resolve('_build/tests/bdd-nested-modules-'),
      )
      mkdirSync(join(fixture.path, 'src/toolkit/canvas/node_modules'), { recursive: true })
      mkdirSync(join(fixture.path, 'src/toolkit/node_modules'), { recursive: true })
      this.diagnostics = CheckWorkspaceHygiene.extraInstallDirectories(fixture.path, [
        '.',
        'src/toolkit',
      ])
    })
    steps.Then('工作区检查拒绝该安装目录', function (this: GovernanceWorld): void {
      assert.deepEqual(this.diagnostics, [
        'src/toolkit/canvas/node_modules: 禁止在登记包根以外建立依赖安装目录',
      ])
    })
    steps.When('只在仓库根和已登记包根建立 node_modules', function (this: GovernanceWorld): void {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      using fixture: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
        resolve('_build/tests/bdd-package-modules-'),
      )
      mkdirSync(join(fixture.path, 'node_modules'))
      mkdirSync(join(fixture.path, 'src/toolkit/node_modules'), { recursive: true })
      this.diagnostics = CheckWorkspaceHygiene.extraInstallDirectories(fixture.path, [
        '.',
        'src/toolkit',
      ])
    })
    steps.Then('工作区检查接受这些安装目录', function (this: GovernanceWorld): void {
      assert.deepEqual(this.diagnostics, [])
    })
    steps.When(
      '检查位于 {string} 并依赖 Host 的工作区包',
      { timeout: 15_000 },
      async function (this: GovernanceWorld, packageRelativePath: string): Promise<void> {
        mkdirSync(resolve('_build/tests'), { recursive: true })
        using fixture: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
          resolve('_build/tests/bdd-package-layout-'),
        )
        const manifests: readonly (readonly [string, string])[] = [
          ['package.json', JSON.stringify({ name: 'layout-fixture', private: true })],
          ['packages/host/package.json', JSON.stringify({ name: '@layout/host' })],
          [
            packageRelativePath + '/package.json',
            JSON.stringify({
              name: '@layout/mcp',
              dependencies: { '@layout/host': 'workspace:*' },
            }),
          ],
        ]
        writeFileSync(join(fixture.path, 'pnpm-workspace.yaml'), 'packages:\n  - packages/**\n')
        for (const [relativePath, manifest] of manifests) {
          const fileFullPath: string = join(fixture.path, relativePath)
          mkdirSync(dirname(fileFullPath), { recursive: true })
          writeFileSync(fileFullPath, manifest)
        }
        const launch: HostLaunch = PnpmLaunch.forPlatform(process.platform, [
          'install',
          '--lockfile-only',
          '--no-frozen-lockfile',
          '--ignore-scripts',
          '--offline',
        ])
        await HostProcess.output(launch.file, launch.args, { cwd: fixture.path })
        this.diagnostics = CheckWorkspaceHygiene.workspacePackages(
          fixture.path,
          Object.keys(manifests),
        )
      },
    )
    const compareFiles = async (
      world: DuplicationWorld,
      files: readonly string[],
      source: string,
    ): Promise<void> => {
      const { model }: ArchitectureSnapshot = await architecture()
      mkdirSync(resolve('_build/tests'), { recursive: true })
      using fixture: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
        resolve('_build/tests/bdd-duplication-'),
      )
      Git.run(fixture.path, ['init', '--quiet'])
      for (const relativePath of files) {
        const fileFullPath: string = join(fixture.path, relativePath)
        mkdirSync(dirname(fileFullPath), { recursive: true })
        writeFileSync(fileFullPath, source)
      }
      const buildFullPath: string = join(fixture.path, '_build')
      mkdirSync(buildFullPath)
      writeFileSync(join(buildFullPath, 'other-task.txt'), '其他任务的输入')
      world.duplicationExitCode = CheckDuplication.run(model, fixture.path, files, Option.none())
      world.buildEntries = readdirSync(buildFullPath)
    }
    steps.When(
      '检查两份包含下列相同代码的 TypeScript 文件',
      { timeout: 15_000 },
      function (this: DuplicationWorld, source: string): Promise<void> {
        return compareFiles(this, ['src/first.ts', 'src/second.ts'], source)
      },
    )
    steps.When(
      '查重比较 {string} 和 {string} 中的相同声明',
      { timeout: 15_000 },
      function (
        this: DuplicationWorld,
        first: string,
        second: string,
        source: string,
      ): Promise<void> {
        return compareFiles(this, [first, second], source)
      },
    )
    steps.Then('重复检查返回 {int}', function (this: DuplicationWorld, expected: number): void {
      assert.equal(this.duplicationExitCode, expected)
    })
    steps.Then('构建目录只保留其他任务的输入', function (this: DuplicationWorld): void {
      assert.deepEqual(this.buildEntries, ['other-task.txt'])
    })
    steps.When(
      'CI 比较模块 {string} 的分支覆盖率 {int} 与基线 {int}',
      function (this: GovernanceWorld, id: string, actual: number, minimum: number): void {
        const report: (
          branches: number,
          mutation: Option.Option<number>,
        ) => Parameters<typeof TestMetrics.compare>[0] = (
          branches: number,
          mutation: Option.Option<number>,
        ): Parameters<typeof TestMetrics.compare>[0] => ({
          schemaVersion: 1,
          modules: new Map([
            [
              id,
              {
                coverage: Option.some({ lines: 80, statements: 80, functions: 80, branches }),
                mutation,
              },
            ],
          ]),
        })
        this.diagnostics = TestMetrics.compare(
          report(actual, Option.none()),
          report(minimum, Option.some(80)),
          false,
          new Set<string>(),
          true,
        )
      },
    )
    ExtensionPackagingSteps.register(steps)
    steps.When(
      '在 {int} KiB 和 {float} 个逻辑核的预算下监视 {string} 进程',
      { timeout: 15_000 },
      async function (
        this: LocalCiWorld,
        memoryKiB: number,
        cpuCores: number,
        load: string,
      ): Promise<void> {
        const source: string =
          load === '忙等'
            ? 'const end = Date.now() + 5000; while (Date.now() < end) {}'
            : 'setTimeout(() => {}, 3500)'
        this.exitStatus = await LocalCiMonitor.run(
          load,
          { file: process.execPath, args: ['--eval', source], windowsHide: true },
          process.cwd(),
          { memoryKiB, cpuCores, heapMiB: Option.none() },
          AbortSignal.timeout(12_000),
        )
      },
    )
    steps.Then('监视阶段返回 {int}', function (this: LocalCiWorld, exitStatus: number): void {
      assert.equal(this.exitStatus, exitStatus)
    })
    steps.When(
      '比较函数 {string} 的 {int} 个独立分支与下一行同名函数的 {int} 个独立分支',
      function (this: GovernanceWorld, name: string, previous: number, current: number): void {
        const rule: CognitiveComplexity = new CognitiveComplexity()
        this.diagnostics = rule.check(
          TypeScriptSource.parse(
            '\n' + RequirementsSteps.branchFunction(name, current),
            RequirementsSteps.governanceFile,
          ),
          RequirementsSteps.branchFunction(name, previous),
        )
      },
    )
    steps.When(
      '解析下列 LikeC4 模型并检查生命周期声明',
      async function (this: GovernanceWorld, source: string): Promise<void> {
        const model: ArchitectureDeclarations = await ArchitectureRules.declarations(source)
        this.diagnostics = ArchitectureLifecycleValidation.lifecycleViolations(model)
      },
    )
    steps.Then('治理门禁通过', function (this: GovernanceWorld): void {
      assert.deepEqual(this.diagnostics, [])
    })
    steps.When(
      '来源包直接依赖 {string}，检查 TypeScript 模块声明',
      function (this: GovernanceWorld, dependency: string, declaration: string): void {
        const packages: readonly SourcePackage[] = [
          {
            name: '@demo/feature',
            rootRelativePath: 'src/feature',
            dependencies: [dependency].filter((name: string): boolean => name.length > 0),
          },
          { name: '@demo/shared', rootRelativePath: 'src/shared', dependencies: [] },
          { name: '@demo/nested', rootRelativePath: 'src/feature/nested', dependencies: [] },
        ]
        this.diagnostics = ModuleImportRules.checkImports(
          TypeScriptSource.parse(declaration, 'src/feature/Entry.ts'),
          packages,
        )
      },
    )
    steps.Then('治理门禁仅报告 {string}', function (this: GovernanceWorld, expected: string): void {
      assert.deepEqual(this.diagnostics, [expected])
    })
    steps.When(
      '同一设计的 BDD 场景从 {int} 个变为 {int} 个',
      function (this: BddCoverageWorld, previous: number, current: number): void {
        this.violations = RequirementsBddCoverage.regressions(
          [new BddDesign('验收设计', '验收设计', false, current)],
          [new BddDesign('验收设计', '验收设计', false, previous)],
        )
      },
    )
    steps.Then('BDD 棘轮通过', function (this: BddCoverageWorld): void {
      assert.deepEqual(this.violations, [])
    })
    steps.Then('BDD 棘轮报告场景减少', function (this: BddCoverageWorld): void {
      assert.ok(
        this.violations.some((violation: string): boolean =>
          violation.startsWith('验收设计: BDD 场景减少'),
        ),
      )
    })
    steps.When(
      '用 {string} 作为 Git 注释字符运行提交消息检查',
      function (this: CommitMessageWorld, commentCharacter: string, message: string): void {
        const repositoryFullPath: string = mkdtempSync(
          resolve('_build/requirements/gherkin/commit-message-'),
        )
        const messageFileRelativePath: string = 'message.txt'
        try {
          Git.run(repositoryFullPath, ['init'])
          Git.run(repositoryFullPath, ['config', 'core.commentChar', commentCharacter])
          writeFileSync(join(repositoryFullPath, messageFileRelativePath), message, 'utf8')
          try {
            this.result = Result.succeed(
              CommitMessageGuard.run(repositoryFullPath, messageFileRelativePath),
            )
          } catch (failure: unknown) {
            this.result = Result.fail(failure)
          }
        } finally {
          rmSync(repositoryFullPath, { recursive: true })
        }
      },
    )
    steps.Then('提交消息通过检查', function (this: CommitMessageWorld): void {
      assert.deepEqual(this.result, Result.succeed(0))
    })
    steps.Then('提交消息被拒绝', function (this: CommitMessageWorld): void {
      assert.ok(Result.isFailure(this.result))
      assert.ok(this.result.failure instanceof Failure)
      assert.equal(this.result.failure.code, 'hook-guards')
    })
    steps.When(
      '在 {int} 个 CPU 和 {int} MiB 可用内存下为 {string} 计算线程数，上限为 {string}',
      function (
        this: TestConcurrencyWorld,
        cpus: number,
        memoryMiB: number,
        task: string,
        limit: string,
      ): void {
        const coverage: boolean = z.enum(['测试', '覆盖率']).parse(task) === '覆盖率'
        try {
          this.workers = Result.succeed(
            TestConcurrency.workers(
              cpus,
              memoryMiB,
              coverage,
              Option.filter(Option.some(limit), (value: string): boolean => value.length > 0),
            ),
          )
        } catch (failure: unknown) {
          this.workers = Result.fail(failure)
        }
      },
    )
    steps.Then('测试并发度为 {int}', function (this: TestConcurrencyWorld, workers: number): void {
      assert.deepEqual(this.workers, Result.succeed(workers))
    })
    steps.Then('线程数上限输入被拒绝', function (this: TestConcurrencyWorld): void {
      assert.ok(Result.isFailure(this.workers))
      assert.ok(this.workers.failure instanceof z.ZodError)
    })
    steps.When(
      '两项变异工作共享一个起始槽位且预留 {int} MiB，采样可用内存为 {int} MiB',
      async function (this: MutationWorld, reserve: number, memory: number): Promise<void> {
        const workers: MutationWorkers = new MutationWorkers(2, reserve)
        const pool: WorkerGroup<MutationSlot> = workers.pool((): MutationSlot => new MutationSlot())
        const started: PromiseWithResolvers<void> = Promise.withResolvers()
        const release: PromiseWithResolvers<void> = Promise.withResolvers()
        this.completed = []
        const first: Promise<void> = pool.run(async (worker: AbortController): Promise<void> => {
          started.resolve()
          await release.promise
          worker.signal.throwIfAborted()
          this.completed.push(1)
        })
        const second: Promise<void> = pool.run((worker: AbortController): Promise<void> => {
          worker.signal.throwIfAborted()
          this.completed.push(2)
          return Promise.resolve()
        })
        await started.promise
        this.concurrency = await workers.sample(memory)
        release.resolve()
        await Promise.all([first, second])
        await pool.dispose()
      },
    )
    steps.Then(
      '变异工作的并发额度为 {int} 且两项工作都完成',
      function (this: MutationWorld, concurrency: number): void {
        assert.equal(this.concurrency, concurrency)
        assert.deepEqual(this.completed.sort(), [1, 2])
      },
    )
    steps.When(
      '用根 ESLint 的 {string} 检查以下 {string} 内容',
      async function (
        this: LintRuleWorld,
        ruleId: string,
        fileRelativePath: string,
        source: string,
      ): Promise<void> {
        const isTest: boolean = fileRelativePath.startsWith('test/')
        const hashSites: ReadonlyMap<string, readonly string[]> =
          ruleId === 'toolkit-hash/computation'
            ? (await architecture()).model.hashSites()
            : new Map()
        const eslint: ESLint = new ESLint({
          overrideConfigFile: true,
          overrideConfig: CodebaseConfiguration.create(
            isTest ? [] : [fileRelativePath],
            isTest ? [fileRelativePath] : [],
            hashSites,
          ),
        })
        const [result]: ESLint.LintResult[] = await eslint.lintText(source, {
          filePath: fileRelativePath,
        })
        assert.ok(result !== undefined)
        assert.equal(result.fatalErrorCount, 0)
        this.diagnostics = result.messages.filter(
          (message: Linter.LintMessage): boolean => message.ruleId === ruleId,
        )
      },
    )
    steps.Then(
      '该 ESLint 规则仅在第 {int} 行报告错误',
      function (this: LintRuleWorld, line: number): void {
        assert.deepEqual(
          this.diagnostics.map((message: Linter.LintMessage): readonly [number, number] => [
            message.line,
            message.severity,
          ]),
          [[line, 2]],
        )
      },
    )
    steps.Then('该 ESLint 规则没有诊断', function (this: LintRuleWorld): void {
      assert.deepEqual(this.diagnostics, [])
    })
    steps.When(
      '以分模块的 TypeScript 工程检查构造调用',
      function (this: ConstructionWorld, service: string): void {
        this.service = service
      },
    )
    steps.When(
      '消费模块使用下列构造调用',
      function (this: ConstructionWorld, consumer: string): void {
        const projectFullPath: string = mkdtempSync(resolve('_build/requirements/gherkin/ioc-'))
        try {
          writeFileSync(
            join(projectFullPath, 'tsconfig.json'),
            JSON.stringify({
              compilerOptions: {
                noLib: true,
                types: [],
                moduleResolution: 'bundler',
                module: 'esnext',
              },
              files: ['service.ts', 'consumer.ts'],
            }),
          )
          writeFileSync(join(projectFullPath, 'service.ts'), this.service, 'utf8')
          writeFileSync(join(projectFullPath, 'consumer.ts'), consumer, 'utf8')
          this.violations = ServiceConstruction.checkProject(projectFullPath)
        } finally {
          rmSync(projectFullPath, { recursive: true })
        }
      },
    )
    steps.Then('构造门禁只报告', function (this: ConstructionWorld, expected: string): void {
      assert.deepEqual(this.violations, expected.split('\n'))
    })
    steps.When(
      '检查仓库文件 {string} 的编码和换行',
      function (this: RepositoryTextWorld, relativePath: string, content: string): void {
        this.relativePath = relativePath
        this.inspection = CheckTextNormalization.inspect(
          relativePath,
          Buffer.from(z.string().parse(JSON.parse(content)), 'utf8'),
        )
      },
    )
    steps.When(
      '检查仓库文件 {string} 的十六进制字节 {string}',
      function (this: RepositoryTextWorld, relativePath: string, hex: string): void {
        this.relativePath = relativePath
        this.inspection = CheckTextNormalization.inspect(relativePath, Buffer.from(hex, 'hex'))
      },
    )
    steps.Then(
      '检查报告格式问题，建议的修复文本通过再次检查且字节为',
      function (this: RepositoryTextWorld, expected: string): void {
        assert.ok(this.inspection.violations.length > 0)
        const bytes: Buffer = Buffer.from(
          FileText.encode(Option.getOrThrow(this.inspection.repair)),
        )
        assert.deepEqual(bytes, Buffer.from(z.string().parse(JSON.parse(expected)), 'utf8'))
        assert.deepEqual(CheckTextNormalization.inspect(this.relativePath, bytes), {
          violations: [],
          repair: Option.none(),
        })
      },
    )
    steps.Then(
      '在第 {int} 行报告 {string} 且没有修复内容',
      function (this: RepositoryTextWorld, line: number, detail: string): void {
        assert.deepEqual(this.inspection, {
          violations: [{ relativePath: this.relativePath, line, detail }],
          repair: Option.none(),
        })
      },
    )
  }
  private static readonly governanceFile: string = 'src/feature.ts'
  private static reviewNeed(id: string, type: string, targets: readonly string[]): GraphNeed {
    return {
      id,
      type,
      title: id,
      status: Option.some('active'),
      tags: [],
      content: id + ' 作者正文',
      anchors: '',
      source: Option.none(),
      isImport: false,
      implements: targets,
      implementsBack: [],
      docname: Option.none(),
      lineno: Option.none(),
    }
  }
  private static moveSourceBetweenTrees(
    this: void,
    beforeRelativePath: string,
    afterRelativePath: string,
  ): readonly [string, string] {
    using fixture: ReturnType<typeof mkdtempDisposableSync> = BddGitFixture.create(
      new Map([[beforeRelativePath, '# 原文\n\n  保留缩进和末尾空行。\n\n']]),
    )
    const beforeFullPath: string = join(fixture.path, beforeRelativePath)
    const afterFullPath: string = join(fixture.path, afterRelativePath)
    const originalTree: string = Git.indexTree(fixture.path)
    mkdirSync(dirname(afterFullPath), { recursive: true })
    renameSync(beforeFullPath, afterFullPath)
    Git.run(fixture.path, ['add', '-A'])
    const migratedTree: string = Git.indexTree(fixture.path)
    writeFileSync(afterFullPath, '# 工作树草稿\n')
    return [
      Git.treeFile(fixture.path, originalTree, beforeRelativePath),
      Git.treeFile(fixture.path, migratedTree, afterRelativePath),
    ]
  }
  private static branchFunction(name: string, branchCount: number): string {
    const body: string = Array.from(
      { length: branchCount },
      (_value: unknown, index: number): string => 'if (input === ' + String(index) + ') return',
    ).join('\n')
    return 'function ' + name + '(input: number): void {\n' + body + '\n}'
  }
}
