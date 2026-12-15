import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CheckConfiguration } from '../../../tools/cli/checks/CheckConfiguration.ts'
import {
  ConfigurationCheckFixture,
  type ConfigurationCheckResult,
} from './ConfigurationCheckFixture.ts'
import type { RequirementSteps } from '../../../tools/cli/requirements/RequirementSteps.ts'

interface ConfigurationLanguageWorld {
  typescriptVersion: string
  aligned: ConfigurationCheckResult
  drifted: ConfigurationCheckResult
}

interface BackgroundConfigurationWorld {
  backgroundConfiguration: ConfigurationCheckResult
}

interface GlossaryWorld {
  glossaryDiagnostics: readonly string[]
}

export class ConfigurationLanguageSteps {
  private constructor() {}

  public static register(this: void, { When, Then }: RequirementSteps): void {
    When(
      '用根术语表检查正文 {string}',
      async function (this: GlossaryWorld, body: string): Promise<void> {
        using fixture: ConfigurationCheckFixture = await ConfigurationCheckFixture.create()
        const documentFullPath: string = join(fixture.repositoryFullPath, 'reference.html')
        writeFileSync(documentFullPath, '<html><body><p>' + body + '</p></body></html>')
        this.glossaryDiagnostics = CheckConfiguration.glossary(fixture.repositoryFullPath, [
          documentFullPath,
        ])
      },
    )
    Then('术语检查报告 {int} 项引用错误', function (this: GlossaryWorld, count: number): void {
      assert.equal(this.glossaryDiagnostics.length, count)
    })
    When(
      '撤掉 Node 的 pnpm 隐藏启动预加载并改变 pnpm 生命周期和版本策略',
      async function (this: BackgroundConfigurationWorld): Promise<void> {
        using fixture: ConfigurationCheckFixture = await ConfigurationCheckFixture.create()
        const miseFullPath: string = join(fixture.repositoryFullPath, 'mise.toml')
        const pnpmFullPath: string = join(fixture.repositoryFullPath, 'pnpm-workspace.yaml')
        writeFileSync(
          miseFullPath,
          readFileSync(miseFullPath, 'utf8').replace('NODE_OPTIONS =', 'OTHER_OPTIONS ='),
        )
        writeFileSync(
          pnpmFullPath,
          readFileSync(pnpmFullPath, 'utf8')
            .replace('shellEmulator: true', 'shellEmulator: false')
            .replace('pmOnFail: error', 'pmOnFail: download'),
        )
        this.backgroundConfiguration = await fixture.check()
      },
    )
    Then('配置检查拒绝三处后台启动漂移', function (this: BackgroundConfigurationWorld): void {
      assert.deepEqual(this.backgroundConfiguration, {
        code: 1,
        diagnostics: [
          'pnpm-workspace.yaml: shellEmulator 必须为 true，根脚本由 pnpm 解析',
          'pnpm-workspace.yaml: pmOnFail 必须为 error，pnpm 版本漂移直接失败',
          'mise.toml: NODE_OPTIONS 必须预加载 pnpm Windows 隐藏启动配置',
        ],
      })
    })
    When(
      '对齐工作区 TypeScript 版本与编译目标，执行配置检查后再故意使三处声明漂移并重跑',
      { timeout: 60_000 },
      async function (this: ConfigurationLanguageWorld): Promise<void> {
        using fixture: ConfigurationCheckFixture = await ConfigurationCheckFixture.create()
        this.typescriptVersion = fixture.typescriptVersion
        fixture.writeWorkspaceTypeScript(this.typescriptVersion)
        this.aligned = await fixture.check()
        fixture.writeWorkspaceTypeScript('0.0.0')
        fixture.writeCompilerTarget('ES2019')
        fixture.writeOlderEmitTarget()
        this.drifted = await fixture.check()
      },
    )
    Then(
      '对齐时检查通过，漂移时检查失败并分别指出三处错误',
      function (this: ConfigurationLanguageWorld): void {
        assert.deepEqual(this.aligned, { code: 0, diagnostics: [] })
        assert.deepEqual(this.drifted, {
          code: 1,
          diagnostics: [
            `src/frontend/package.json: typescript 必须是 ${this.typescriptVersion}`,
            'tsconfig.json compilerOptions.target 必须是 ES2022',
            'vitest.config.mjs: 编译产物 JS 目标必须是 ES2022 或 node20，实际=es2019',
          ],
        })
      },
    )
  }
}
