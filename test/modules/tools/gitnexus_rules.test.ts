import { TypeScriptSource } from '../../../tools/governance/source/typescript-source.ts'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'vitest'
import { GitNexusCommand } from '../../../tools/cli/git/GitNexusCommand.ts'
import { GitNexusBoundary } from '../../../tools/governance/boundaries/gitnexus-boundary.ts'
import { BackgroundScripts } from '../../../tools/governance/boundaries/background-scripts.ts'

/** @anchor gitnexus-boundary */
export class GitNexusRulesTest {
  private constructor() {}

  /** @anchor gitnexus-boundary */
  private static fixture(): string {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const repositoryFullPath: string = mkdtempSync(resolve('_build/tests/gitnexus-'))
    const packageFullPath: string = join(repositoryFullPath, 'node_modules/gitnexus')
    const entryRelativePath: string = 'dist/cli/index.js'
    mkdirSync(dirname(join(packageFullPath, entryRelativePath)), { recursive: true })
    writeFileSync(
      join(repositoryFullPath, 'package.json'),
      JSON.stringify({ name: 'gitnexus-fixture', private: true, type: 'module' }),
    )
    writeFileSync(
      join(packageFullPath, 'package.json'),
      JSON.stringify({ name: 'gitnexus', type: 'module', bin: { gitnexus: entryRelativePath } }),
    )
    writeFileSync(
      join(packageFullPath, entryRelativePath),
      "import { writeFileSync } from 'node:fs'; writeFileSync('observed.json', JSON.stringify(process.argv.slice(2)))",
    )
    return repositoryFullPath
  }

  static {
    test('根 CLI 用本地依赖增量分析当前仓库且不注入治理文件', async (): Promise<void> => {
      const repositoryFullPath: string = GitNexusRulesTest.fixture()
      try {
        assert.equal(await GitNexusCommand.run(repositoryFullPath, ['analyze']), 0)
        assert.deepEqual(
          JSON.parse(readFileSync(join(repositoryFullPath, 'observed.json'), 'utf8')),
          ['analyze', repositoryFullPath, '--index-only', '--name', 'gitnexus-fixture'],
        )
      } finally {
        rmSync(repositoryFullPath, { recursive: true })
      }
    })

    test('查询命令强制绑定当前仓库', async (): Promise<void> => {
      const repositoryFullPath: string = GitNexusRulesTest.fixture()
      try {
        assert.equal(await GitNexusCommand.run(repositoryFullPath, ['query', '调用图']), 0)
        assert.deepEqual(
          JSON.parse(readFileSync(join(repositoryFullPath, 'observed.json'), 'utf8')),
          ['query', '调用图', '--repo', repositoryFullPath],
        )
        assert.equal(await GitNexusCommand.run(repositoryFullPath, ['cycles']), 0)
        assert.deepEqual(
          JSON.parse(readFileSync(join(repositoryFullPath, 'observed.json'), 'utf8')),
          ['check', '--cycles'],
        )
      } finally {
        rmSync(repositoryFullPath, { recursive: true })
      }
    })

    test('源码门禁拒绝直接包调用和全局命令', (): void => {
      assert.deepEqual(
        GitNexusBoundary.check(
          TypeScriptSource.parse(
            "import value from 'gitnexus'; spawn('gitnexus', [])",
            'tools/example.ts',
          ),
        ),
        [
          'tools/example.ts:1: GitNexus 只能通过根 CLI 的 GitNexusCommand 调用',
          'tools/example.ts:1: GitNexus 只能通过根 CLI 的 GitNexusCommand 调用',
        ],
      )
      assert.deepEqual(
        GitNexusBoundary.check(
          TypeScriptSource.parse("const value: string = 'ordinary'", 'tools/example.ts'),
        ),
        [],
      )
    })

    test('根脚本拒绝直接 GitNexus 命令，只接受正式 CLI', (): void => {
      assert.deepEqual(
        BackgroundScripts.check({
          direct: 'gitnexus analyze .',
          managed: 'node --import=tsx tools/cli/main.ts gitnexus analyze',
        }),
        ['package.json scripts.direct: 未登记的后台入口 gitnexus; 使用根脚本或已登记的原生命令'],
      )
    })
  }
}
