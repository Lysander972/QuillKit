import assert from 'node:assert/strict'
import { mkdir, mkdtempDisposable, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Option } from 'effect'
import { parse } from 'smol-toml'
import { ProjectRoot } from '../../../src/toolkit/workspace/state/files/ProjectRoot.ts'
import {
  ConfigurationEditor,
  type ConfigurationPlan,
} from '../../../src/frontend/host/ConfigurationEditor.ts'
import { OneClickSetup } from '../../../src/frontend/host/OneClickSetup.ts'
import {
  SetupCardId,
  SetupStatus,
  type SetupCard,
  ConfigurationFormat,
  SetupTargetId,
  SetupTargets,
  type SetupTarget,
} from '../../../src/frontend/host_client/SetupTargets.ts'
import type { supportCodeLibraryBuilder } from '@cucumber/cucumber'

export interface FrontendStepRegistration {
  readonly When: typeof supportCodeLibraryBuilder.methods.When
  readonly Then: typeof supportCodeLibraryBuilder.methods.Then
}

interface FrontendConfigurationWorld {
  original: string
  plan: ConfigurationPlan
}

interface WorkspaceCardWorld {
  previousCards: readonly SetupCard[]
  currentCards: readonly SetupCard[]
  agents: string
  claude: string
  guide: string
  gitignore: string
  attributes: string
  workspaceEntries: string[]
}

interface ProjectRootWorld {
  recognizedWithNestedSettings: boolean
  recognizedWithRootSettings: boolean
}

export class FrontendConfigurationSteps {
  private constructor() {}

  public static register(steps: FrontendStepRegistration): void {
    FrontendConfigurationSteps.registerWorkspaceCard(steps)
    steps.When(
      '检查只有子目录包含完整设置的工作区，再把相同设置写到根目录',
      async function (this: ProjectRootWorld): Promise<void> {
        await using fixture: Awaited<ReturnType<typeof mkdtempDisposable>> =
          await FrontendConfigurationSteps.projectFixture('project-root')
        const nestedFullPath: string = join(fixture.path, 'nested')
        const settings: string = JSON.stringify({ guid: 'workspace', name: '工程', mainMap: '' })
        await mkdir(nestedFullPath)
        await writeFile(join(nestedFullPath, 'setting.json'), settings)
        this.recognizedWithNestedSettings = Option.isSome(await ProjectRoot.validate(fixture.path))
        await writeFile(join(fixture.path, 'setting.json'), settings)
        this.recognizedWithRootSettings = Option.isSome(await ProjectRoot.validate(fixture.path))
      },
    )
    steps.Then('仅写入根目录的完整设置通过工程识别', function (this: ProjectRootWorld): void {
      assert.equal(this.recognizedWithNestedSettings, false)
      assert.equal(this.recognizedWithRootSettings, true)
    })
    steps.When(
      '为以下 Codex 配置规划 MCP 地址 {string}',
      function (this: FrontendConfigurationWorld, endpoint: string, source: string): void {
        const target: SetupTarget = SetupTargets.forTarget(SetupTargetId.Codex, endpoint)
        this.original = source
        this.plan = ConfigurationEditor.plan(
          target.configRelativePath,
          ConfigurationFormat.Toml,
          Option.some(source),
          target.fields,
        )
        SetupTargets.validateConfiguration(target, this.plan.previous, this.plan.next)
      },
    )
    steps.Then(
      '配置计划写出下列 TOML 值',
      function (this: FrontendConfigurationWorld, expected: string): void {
        assert.equal(this.plan.changed, true)
        assert.deepEqual(parse(this.plan.next), parse(expected))
      },
    )
    steps.Then('配置计划保持原有 TOML 字节', function (this: FrontendConfigurationWorld): void {
      assert.equal(this.plan.changed, false)
      assert.equal(this.plan.next, this.original)
    })
  }

  private static registerWorkspaceCard(steps: FrontendStepRegistration): void {
    steps.When(
      '对已有 AGENTS.md 和 CLAUDE.md 的工程应用工作区配置卡',
      async function (this: WorkspaceCardWorld): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof mkdtempDisposable>> =
          await FrontendConfigurationSteps.projectFixture('workspace-card')
        // @non-manual-path 配置卡场景使用实际发布的 Skill 和工程指引。
        const skillSourceFullPath: string = resolve('res/QuillKit')
        const guideSourceFullPath: string = join(skillSourceFullPath, 'workspace-guide.md')
        const agentsFullPath: string = join(workspace.path, 'AGENTS.md')
        const claudeFullPath: string = join(workspace.path, 'CLAUDE.md')
        await writeFile(agentsFullPath, '# 项目指引\n')
        await writeFile(claudeFullPath, '# Claude 指引\n')
        const setup: OneClickSetup = new OneClickSetup({
          workspaceFullPath: workspace.path,
          homeFullPath: join(workspace.path, 'home'),
          skillSourceFullPath,
          guideSourceFullPath,
        })
        const endpoint: string = 'http://127.0.0.1:5050/mcp'
        this.previousCards = await setup.inspect(endpoint)
        await setup.applyCard(SetupCardId.WorkspaceFiles, endpoint)
        this.currentCards = await setup.inspect(endpoint)
        this.agents = await readFile(agentsFullPath, 'utf8')
        this.claude = await readFile(claudeFullPath, 'utf8')
        this.guide = await readFile(guideSourceFullPath, 'utf8')
        this.gitignore = await readFile(join(workspace.path, '.gitignore'), 'utf8')
        this.attributes = await readFile(join(workspace.path, '.gitattributes'), 'utf8')
        this.workspaceEntries = (await readdir(workspace.path)).sort()
      },
    )
    steps.Then('首卡由待写入且可用变为已就绪且禁用', function (this: WorkspaceCardWorld): void {
      const before: SetupCard = Option.getOrThrow(Option.fromUndefinedOr(this.previousCards[0]))
      const after: SetupCard = Option.getOrThrow(Option.fromUndefinedOr(this.currentCards[0]))
      assert.equal(before.id, SetupCardId.WorkspaceFiles)
      assert.equal(after.id, SetupCardId.WorkspaceFiles)
      assert.equal(before.status, SetupStatus.Pending)
      assert.equal(after.status, SetupStatus.Ready)
      assert.equal(before.canApply, true)
      assert.equal(after.canApply, false)
    })
    steps.Then(
      '保留项目指引和 Claude 指引，并补齐 Git 忽略和 LF 属性',
      function (this: WorkspaceCardWorld): void {
        assert.equal(this.agents, '# 项目指引\n\n' + this.guide)
        assert.equal(this.claude, '# Claude 指引\n')
        assert.ok(this.gitignore.startsWith('temp/*\n!temp/quillkit/\n!temp/quillkit/**\n'))
        assert.equal(this.attributes, '* text=auto\n* eol=lf\n')
        assert.deepEqual(this.workspaceEntries, [
          '.gitattributes',
          '.gitignore',
          'AGENTS.md',
          'CLAUDE.md',
        ])
      },
    )
  }

  public static async projectFixture(
    name: string,
  ): Promise<Awaited<ReturnType<typeof mkdtempDisposable>>> {
    await mkdir('_build/tests', { recursive: true })
    return mkdtempDisposable(resolve('_build/tests/bdd-' + name + '-'))
  }
}
