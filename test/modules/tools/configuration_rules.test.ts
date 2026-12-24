import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'vitest'
import { z } from 'zod'
import { WorkspaceFailure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { CheckConfiguration } from '../../../tools/cli/checks/CheckConfiguration.ts'
import {
  ConfigurationCheckFixture,
  type ConfigurationCheckResult,
} from '../../bdd/tooling/ConfigurationCheckFixture.ts'

interface VitestModuleUrlPlugin {
  readonly name: 'vitest-module-url'
  readonly resolveId: (specifier: string) => unknown
}

/** @anchor configuration-model */
export class ConfigurationRulesTest {
  private constructor() {}

  static {
    test('Vitest 将根相对 node_modules 说明符解析到仓库内模块', async (): Promise<void> => {
      const pluginSchema: z.ZodType<VitestModuleUrlPlugin> = z.object({
        name: z.literal('vitest-module-url'),
        resolveId: z.custom<(specifier: string) => unknown>(
          (value: unknown): boolean => typeof value === 'function',
        ),
      })
      /** @external-input-exempt Vite 插件项是联合结构，测试在边界用 schema 识别套件里的解析插件。 */
      const vitePluginEntries: (value: unknown) => readonly unknown[] = (
        value: unknown,
      ): readonly unknown[] => (Array.isArray(value) ? value.flatMap(vitePluginEntries) : [value])
      const configModule: { default: { plugins: unknown } } = z
        .object({ default: z.object({ plugins: z.unknown() }) })
        .parse(await import(new URL('../../../vitest.config.mjs', import.meta.url).href))
      const plugin: VitestModuleUrlPlugin = pluginSchema.parse(
        vitePluginEntries(configModule.default.plugins).find(
          (entry: unknown): boolean => pluginSchema.safeParse(entry).success,
        ),
      )
      const resolvedFullPath: string = z
        .string()
        .parse(plugin.resolveId('/node_modules/zod/index.js'))
      const zodModule: z.ZodType<{ z: typeof z }> = z.object({
        z: z.custom<typeof z>((candidate: unknown): boolean => candidate === z),
      })
      const namespace: { z: typeof z } = zodModule.parse(
        await import(pathToFileURL(resolvedFullPath).href),
      )
      assert.equal(
        namespace.z.object({ n: namespace.z.number() }).safeParse({ n: 1 }).success,
        true,
      )
      assert.equal(
        namespace.z.object({ n: namespace.z.number() }).safeParse({ n: 'x' }).success,
        false,
      )
      const viteSpecifier: string =
        '/' + relative(process.cwd(), resolvedFullPath).replaceAll('\\', '/')
      const fromVite: { z: typeof z } = zodModule.parse(await import(viteSpecifier))
      assert.equal(fromVite.z.object({ n: fromVite.z.number() }).safeParse({ n: 1 }).success, true)
      const cause: unknown = await readFile(join(tmpdir(), 'toolkit-missing-' + randomUUID())).then(
        (): never => {
          throw new Error('existed')
        },
        (error: unknown): unknown => error,
      )
      assert.equal(WorkspaceFailure.isMissingFile(cause), true)
    })

    test('根术语表校验结构、名称和正文引用并隔离代码', async (): Promise<void> => {
      using fixture: ConfigurationCheckFixture = await ConfigurationCheckFixture.create()
      const glossaryFullPath: string = join(fixture.repositoryFullPath, 'GLOSSARY.toml')
      const documentFullPath: string = join(fixture.repositoryFullPath, 'reference.html')
      const valid: string =
        '[[terms]]\ngroup = "入口"\nzh = "Host"\nen = "Host"\ndescription = "工程服务"\n'
      writeFileSync(glossaryFullPath, valid)
      writeFileSync(
        documentFullPath,
        '<html><body><p>[Host] <code>[code]</code></p><pre>[source]</pre><details><summary>Host</summary><pre>[projection]</pre></details></body></html>',
      )
      assert.deepEqual(
        CheckConfiguration.glossary(fixture.repositoryFullPath, [documentFullPath]),
        [],
      )
      writeFileSync(documentFullPath, '<html><body><p>[缺失术语]</p></body></html>')
      assert.deepEqual(
        CheckConfiguration.glossary(fixture.repositoryFullPath, [documentFullPath]),
        [documentFullPath + ': 未登记的术语引用 [缺失术语]'],
      )
      writeFileSync(
        documentFullPath,
        '<html><body><h2>[标题术语]</h2><ul><li>[列表术语]</li></ul><table><tr><td>[表格术语]</td></tr></table></body></html>',
      )
      assert.deepEqual(
        CheckConfiguration.glossary(fixture.repositoryFullPath, [documentFullPath]),
        ['标题术语', '列表术语', '表格术语'].map(
          (name: string): string => documentFullPath + ': 未登记的术语引用 [' + name + ']',
        ),
      )
      writeFileSync(glossaryFullPath, valid.replace('description = "工程服务"', ''))
      assert.equal(CheckConfiguration.glossary(fixture.repositoryFullPath).length, 1)
      writeFileSync(glossaryFullPath, valid + valid)
      assert.deepEqual(CheckConfiguration.glossary(fixture.repositoryFullPath), [
        'GLOSSARY.toml: 术语名称重复：Host',
      ])
      writeFileSync(glossaryFullPath, valid + 'abbreviation = "H"\n')
      writeFileSync(documentFullPath, '<html><body><p>[H]</p></body></html>')
      assert.deepEqual(
        CheckConfiguration.glossary(fixture.repositoryFullPath, [documentFullPath]),
        [],
      )
      writeFileSync(glossaryFullPath, 'name = "unterminated\n')
      assert.throws((): readonly string[] =>
        CheckConfiguration.glossary(fixture.repositoryFullPath),
      )
    })

    test('配置范围与原生忽略按架构和标准声明校验', async (): Promise<void> => {
      using fixture: ConfigurationCheckFixture = await ConfigurationCheckFixture.create()
      const repositoryFullPath: string = fixture.repositoryFullPath
      assert.deepEqual(await fixture.check(), { code: 0, diagnostics: [] })
      const pnpmWorkspaceFullPath: string = join(repositoryFullPath, 'pnpm-workspace.yaml')
      const originalPnpmWorkspace: string = readFileSync(pnpmWorkspaceFullPath, 'utf8')
      writeFileSync(
        pnpmWorkspaceFullPath,
        originalPnpmWorkspace.replace('verifyDepsBeforeRun: install', 'verifyDepsBeforeRun: warn'),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: [
          'pnpm-workspace.yaml: verifyDepsBeforeRun 必须为 install，运行命令前由 pnpm 建立匹配依赖',
        ],
      })
      writeFileSync(pnpmWorkspaceFullPath, originalPnpmWorkspace)
      writeFileSync(
        pnpmWorkspaceFullPath,
        originalPnpmWorkspace.replace('nodeLinker: hoisted', 'nodeLinker: isolated'),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['pnpm-workspace.yaml: nodeLinker 必须为 hoisted，依赖安装提升到仓库根'],
      })
      writeFileSync(pnpmWorkspaceFullPath, originalPnpmWorkspace)
      for (const relativePath of ['src/toolkit/sample.ts', 'test/modules/tools/sample.test.ts']) {
        writeFileSync(
          join(repositoryFullPath, '.prettierignore'),
          `res/reference.json\n${relativePath}\n`,
        )
        assert.deepEqual(await fixture.check(), {
          code: 1,
          diagnostics: [`Prettier: 非文档文件不得忽略: ${relativePath}`],
        })
      }
      writeFileSync(join(repositoryFullPath, '.prettierignore'), '')
      assert.deepEqual(await fixture.check(), { code: 0, diagnostics: [] })
      const miseFullPath: string = join(repositoryFullPath, 'mise.toml')
      const originalMise: string = readFileSync(miseFullPath, 'utf8')
      writeFileSync(
        miseFullPath,
        originalMise.replace('PATHEXT = ".COM;.EXE;.BAT;.CMD"', 'PATHEXT = ".EXE"'),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['mise.toml: PATHEXT 必须声明 Windows 原生程序与命令脚本扩展名'],
      })
      writeFileSync(miseFullPath, originalMise.replace('--frozen-lockfile', '--no-frozen-lockfile'))
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['mise.toml: prepare 必须冻结安装，并在依赖已就绪时短路'],
      })
      writeFileSync(
        miseFullPath,
        originalMise.replace('exec_auto_install = true', 'exec_auto_install = false'),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: [
          'mise.toml: settings.exec_auto_install 必须为 true，运行命令前自动补齐受管工具',
        ],
      })
      writeFileSync(
        miseFullPath,
        originalMise.replace('https://registry.npmmirror.com/', 'http://example.test/'),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['mise.toml: NPM_CONFIG_REGISTRY 必须指定 HTTPS 来源'],
      })
      writeFileSync(miseFullPath, originalMise)
      mkdirSync(join(repositoryFullPath, '.github/workflows'), { recursive: true })
      const workflowFullPath: string = join(repositoryFullPath, '.github/workflows/ci.yml')
      writeFileSync(workflowFullPath, 'jobs:\n  tools:\n    steps:\n      - run: corepack enable\n')
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['.github/workflows/ci.yml: 禁止并列入口 corepack enable'],
      })
      rmSync(workflowFullPath)
      const manifestFullPath: string = join(repositoryFullPath, 'package.json')
      const originalManifest: string = readFileSync(manifestFullPath, 'utf8')
      const manifest: z.output<typeof CheckConfiguration.packageManifestSchema> =
        CheckConfiguration.packageManifestSchema.parse(JSON.parse(originalManifest))
      const scripts: Record<string, string> = { ...manifest.scripts, format: 'corepack enable' }
      writeFileSync(manifestFullPath, JSON.stringify({ ...manifest, scripts }))
      const corepackResult: ConfigurationCheckResult = await fixture.check()
      assert.equal(corepackResult.code, 1)
      assert.ok(
        corepackResult.diagnostics.includes(
          'package.json scripts.format: 禁止并列入口 corepack enable',
        ),
      )
      scripts.format = 'prettier --write "*.ts"'
      writeFileSync(manifestFullPath, JSON.stringify({ ...manifest, scripts }))
      const formatResult: ConfigurationCheckResult = await fixture.check()
      assert.equal(formatResult.code, 1)
      assert.ok(
        formatResult.diagnostics.some((diagnostic: string): boolean =>
          diagnostic.startsWith('format: 必须使用标准范围声明 '),
        ),
      )
      writeFileSync(
        manifestFullPath,
        JSON.stringify({
          ...manifest,
          scripts: { ...manifest.scripts, bypass: 'pnpm exec run-p check && cmd /c start node' },
        }),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: [
          'package.json scripts.bypass: pnpm 必须经 node tools/workspace.mjs exec -- pnpm 执行',
          'package.json scripts.bypass: 未登记的后台入口 cmd; 使用根脚本或已登记的原生命令',
        ],
      })
      /** @not-escape 构造非法 packageManager 字面量以触发版本互锁失败，不是 BES 转义。 */
      writeFileSync(
        manifestFullPath,
        JSON.stringify({ ...manifest, packageManager: 'pnpm@11.1.1' }),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['package.json engines.pnpm 必须与 packageManager 一致'],
      })
      writeFileSync(manifestFullPath, originalManifest)
      const postMergeFullPath: string = join(repositoryFullPath, 'tools/git-hooks/post-merge')
      const originalPostMerge: string = readFileSync(postMergeFullPath, 'utf8')
      writeFileSync(
        postMergeFullPath,
        originalPostMerge.replace(
          'sh tools/git-hooks/workspace-prepare',
          'sh tools/git-hooks/workspace-prepare\npnpm install --frozen-lockfile',
        ),
      )
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['tools/git-hooks/post-merge: 环境准备只能位于 workspace-prepare'],
      })
      writeFileSync(postMergeFullPath, originalPostMerge)
      fixture.writeWorkspaceTypeScript('0.0.0')
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: [`src/frontend/package.json: typescript 必须是 ${fixture.typescriptVersion}`],
      })
      fixture.writeWorkspaceTypeScript(fixture.typescriptVersion)
      fixture.writeCompilerTarget('ES2019')
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['tsconfig.json compilerOptions.target 必须是 ES2022'],
      })
      fixture.writeCompilerTarget('ES2022')
      fixture.writeOlderEmitTarget()
      assert.deepEqual(await fixture.check(), {
        code: 1,
        diagnostics: ['vitest.config.mjs: 编译产物 JS 目标必须是 ES2022 或 node20，实际=es2019'],
      })
    }, 60_000)
  }
}
