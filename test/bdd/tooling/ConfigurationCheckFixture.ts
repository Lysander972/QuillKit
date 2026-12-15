import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { mkdtempDisposableSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import {
  ArchitectureRules,
  type ArchitectureDeclarations,
} from '../../../tools/governance/architecture/derive-rules.ts'
import { ArchitectureProject } from '../../../tools/cli/architecture/ArchitectureProject.ts'
import { BddGitFixture } from './BddGitFixture.ts'
import { CheckConfiguration } from '../../../tools/cli/checks/CheckConfiguration.ts'

export interface ConfigurationCheckResult {
  readonly code: number
  readonly diagnostics: readonly string[]
}

export class ConfigurationCheckFixture implements Disposable {
  private constructor(
    private readonly fixture: ReturnType<typeof mkdtempDisposableSync>,
    private readonly model: ArchitectureDeclarations,
    public readonly typescriptVersion: string,
  ) {}

  public static async create(): Promise<ConfigurationCheckFixture> {
    const manifest: z.output<typeof CheckConfiguration.packageManifestSchema> =
      CheckConfiguration.packageManifestSchema.parse(
        JSON.parse(readFileSync('package.json', 'utf8')),
      )
    const typescriptVersion: string = z.string().parse(manifest.devDependencies.typescript)
    const files: Map<string, string> = new Map([
      ['README.md', '# Project\n'],
      ['.github/pull_request_template.md', '## 变更\n'],
      [
        'package.json',
        JSON.stringify({
          type: 'module',
          ...manifest,
          devDependencies: { typescript: typescriptVersion },
        }),
      ],
      ['src/toolkit/sample.ts', 'export class Sample {}\n'],
      ['test/modules/tools/sample.test.ts', 'export {}\n'],
      ['res/reference.json', '{"original":true}\n'],
      ['tsconfig.json', ConfigurationCheckFixture.compilerConfig('ES2022')],
      [
        'tools/governance/source/knip.json',
        '{"workspaces":{".":{"entry":["test/modules/tools/*.test.ts"],"project":["src/toolkit/*.ts","test/modules/tools/*.test.ts"]}}}\n',
      ],
      [
        'vitest.config.mjs',
        'export default { test: { projects: [{ test: { name: "regression", include: ["test/modules/tools/*.test.ts"] } }], pool: "threads", isolate: true, fileParallelism: true, maxWorkers: 8 }, esbuild: { target: "es2022" } }\n',
      ],
      ['.prettierignore', 'res/reference.json\n'],
    ])
    for (const relativePath of [
      'GLOSSARY.toml',
      'mise.toml',
      'pnpm-workspace.yaml',
      'tools/workspace.mjs',
      'tools/git-hooks/commit-msg',
      'tools/git-hooks/post-checkout',
      'tools/git-hooks/post-merge',
      'tools/git-hooks/post-rewrite',
      'tools/git-hooks/pre-commit',
      'tools/git-hooks/pre-merge-commit',
      'tools/git-hooks/pre-rebase',
      'tools/git-hooks/workspace-prepare',
    ])
      files.set(relativePath, readFileSync(relativePath, 'utf8'))
    const model: ArchitectureDeclarations = await ArchitectureRules.declarations(`
specification { element system element container element document tag tool tag common tag test tag doc }
model {
  tools = system '检查' {
    #tool
    description '测试范围'
    metadata { sourcePath 'tools' checks 'selfcheck' specPath ['specs'] files ['tsconfig.json'] }
    implementation = container '实现' {
      #common
      description '实际实现'
      metadata { sourcePath 'src/toolkit' files ['src/toolkit/*.ts'] }
    }
    source = container '分析配置' {
      #common
      description '显式 Knip 配置'
      metadata { sourcePath 'tools/governance/source' files ['tools/governance/source/knip.json'] }
    }
    tests = container '测试' {
      #test
      description '实际测试'
      metadata { sourcePath 'test/modules/tools' files ['test/modules/tools/*.test.ts'] }
    }
    reference = document '原文' {
      #doc
      metadata { files ['res/reference.json', 'README.md', '.github/*.md'] }
    }
  }
}`)
    return new ConfigurationCheckFixture(BddGitFixture.create(files), model, typescriptVersion)
  }

  public get repositoryFullPath(): string {
    return this.fixture.path
  }

  public writeWorkspaceTypeScript(version: string): void {
    // @non-manual-path 单个工作区清单夹具用于验证 TypeScript 版本检查。
    const manifestFullPath: string = join(this.repositoryFullPath, 'src/frontend/package.json')
    mkdirSync(dirname(manifestFullPath), { recursive: true })
    writeFileSync(manifestFullPath, JSON.stringify({ dependencies: { typescript: version } }))
  }

  public writeCompilerTarget(target: string): void {
    const tsconfigFullPath: string = join(this.repositoryFullPath, 'tsconfig.json')
    writeFileSync(tsconfigFullPath, ConfigurationCheckFixture.compilerConfig(target))
  }

  private static compilerConfig(target: string): string {
    return JSON.stringify({
      compilerOptions: { target },
      files: ['src/toolkit/sample.ts', 'test/modules/tools/sample.test.ts'],
    })
  }

  public writeOlderEmitTarget(): void {
    const vitestFullPath: string = join(this.repositoryFullPath, 'vitest.config.mjs')
    writeFileSync(
      vitestFullPath,
      readFileSync(vitestFullPath, 'utf8').replace('"es2022"', '"es2019"'),
    )
  }

  public async check(): Promise<ConfigurationCheckResult> {
    const diagnostics: string[] = []
    const code: number = await CheckConfiguration.run(
      this.model,
      this.repositoryFullPath,
      ArchitectureProject.worktreeFiles(this.repositoryFullPath),
      (violation: string): void => {
        diagnostics.push(violation)
      },
    )
    return { code, diagnostics }
  }

  public [Symbol.dispose](): void {
    this.fixture.remove()
  }
}
