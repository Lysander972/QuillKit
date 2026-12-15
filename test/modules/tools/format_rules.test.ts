import { expect, test } from 'vitest'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { ExecFileException } from 'node:child_process'
import type { TestContext } from 'vitest'
import { z } from 'zod'
import { Cli } from '../../../tools/cli/Cli.ts'
import { Git } from '../../../tools/cli/git/Git.ts'

enum FormatCommand {
  Check = 'format-check',
  Write = 'format',
}

export class FormatTest {
  private constructor() {}

  private static runProcess(
    repositoryFullPath: string,
    command: FormatCommand,
    stage: string,
    signal: AbortSignal,
  ): Promise<string> {
    const start: number = performance.now()
    return new Promise(
      (resolveOutput: (output: string) => void, reject: (error: Error) => void): void => {
        execFile(
          process.execPath,
          ['--import=tsx', resolve('tools/cli/main.ts'), command],
          {
            cwd: repositoryFullPath,
            encoding: 'utf8',
            signal,
            windowsHide: true,
            env: Git.cleanEnv(false),
          },
          (error: ExecFileException | null, stdout: string, stderr: string): void => {
            const output: string = stdout + stderr
            const elapsedMs: string = String(Math.round(performance.now() - start))
            const diagnostic: string = `${stage} (${command}, ${elapsedMs} ms)\n${output}`
            if (error?.code !== 1) reject(new Error(diagnostic, { cause: error }))
            else resolveOutput(output)
          },
        )
      },
    )
  }

  private static async fixture(
    verify: (
      repositoryFullPath: string,
      samples: Readonly<Record<string, string>>,
    ) => Promise<void>,
  ): Promise<void> {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const repositoryFullPath: string = mkdtempSync(resolve('_build/tests/toolkit-format-'))
    const samples: Readonly<Record<string, string>> = {
      'tools/code/sample.ts': '\uFEFFexport class Example{ } \t\n',
      'src/toolkit/sample.ts': 'export class Sample{ }',
      'src/toolkit/canvas/render/sample.ts': 'export class Canvas{ }',
      'test/modules/sample.test.ts': 'export class Test{ }',
      'test/bdd/domain/SampleSteps.ts': 'export class SampleSteps{ }',
      'test/support/SampleFixture.ts': 'export class SampleFixture{ }',
      'src/frontend/sample.tsx': 'export const view=<p>sample</p>;',
      'src/preview/sample.tsx': 'export const view=<section>preview</section>;',
      'src/frontend/index.html': '<!doctype html><html><body><p>example</p></body></html>',
      'res/sample.json': '{"value":1}',
      'res/sample.css': 'p{color:red}',
      'src/sample.json': '{"value":1}',
      'tools/sample.json': '{"value":1}',
      'sample.mjs': 'export const value=1;',
      '.github/workflows/sample.yml': 'name:   example',
      'pnpm-workspace.yaml': 'packages:   []',
      'res/QuillKit/agents/sample.yaml': 'name:   example',
      'README.md': '#   Example',
      '.github/sample.md': '#   Example',
      'tools/governance/source/knip.json': '{ "workspaces" : { }}',
      '.editorconfig': '\uFEFFroot = true \t\r\n\r\n',
      'tools/git-hooks/pre-commit': '#!/bin/sh \t\nexit 0 \t\n',
      'res/binary.bin': 'binary\u0000 \t\n',
      'test/data/original.txt': '\uFEFForiginal \t\n',
      'reference/original.txt': '\uFEFForiginal \t\n',
      'tools/architecture/model.c4': `specification { element system element container element document tag tool tag doc }
model {
  app = system '格式测试' {
  #tool
  description '真实 CLI 格式化工程'
  metadata { sourcePath 'tools' checks 'selfcheck' files ['tools/architecture/model.c4', '.editorconfig', 'tools/git-hooks/*', 'res/binary.bin'] }
  code = container '源码' { #tool description '受检文本' metadata { sourcePath 'tools/code' files ['tools/code/*.ts'] } }
  fixtures = container '夹具' { #tool description '原始字节' metadata { files ['test/data/*.txt'] textExempt '保留原始测试数据字节' } }
  reference = document '参考' { #doc metadata { files ['reference/*.txt'] } }
  }
  specs = system '合同' { description '规范来源' documents = container '规范' { #doc description '测试合同' metadata { specPath 'specs' files ['specs/*.md'] } } }
}
`,
    }
    try {
      for (const [relativePath, content] of Object.entries(samples)) {
        mkdirSync(dirname(join(repositoryFullPath, relativePath)), { recursive: true })
        writeFileSync(join(repositoryFullPath, relativePath), content)
      }
      const manifest: { readonly prettier: unknown; readonly packageManager: string } = z
        .object({ prettier: z.unknown(), packageManager: z.string() })
        .parse(JSON.parse(readFileSync('package.json', 'utf8')))
      writeFileSync(
        join(repositoryFullPath, 'package.json'),
        JSON.stringify({
          type: 'module',
          packageManager: manifest.packageManager,
          prettier: manifest.prettier,
        }),
      )
      writeFileSync(
        join(repositoryFullPath, '.gitignore'),
        '_build/\nnode_modules/\nrequirements/.venv/\n',
      )
      writeFileSync(join(repositoryFullPath, '.prettierignore'), 'reference/\n')
      Git.run(repositoryFullPath, ['init'], false)
      await verify(repositoryFullPath, samples)
    } finally {
      rmSync(repositoryFullPath, { recursive: true })
    }
  }

  static {
    test('统一 CLI 修复全部格式并保持只读检查、幂等和范围隔离', async ({
      signal,
    }: TestContext): Promise<void> => {
      await FormatTest.fixture(
        async (
          repositoryFullPath: string,
          samples: Readonly<Record<string, string>>,
        ): Promise<void> => {
          await FormatTest.runProcess(
            repositoryFullPath,
            FormatCommand.Check,
            '拒绝未格式化的输入',
            signal,
          )
          for (const [relativePath, content] of Object.entries(samples))
            assert.equal(readFileSync(join(repositoryFullPath, relativePath), 'utf8'), content)
          assert.equal(await Cli.run([FormatCommand.Write], repositoryFullPath), 0, '修复所有格式')
          assert.equal(await Cli.run([FormatCommand.Check], repositoryFullPath), 0, '复查实际输出')
          assert.equal(
            readFileSync(join(repositoryFullPath, '.editorconfig'), 'utf8'),
            'root = true\n',
          )
          assert.equal(
            readFileSync(join(repositoryFullPath, 'tools/git-hooks/pre-commit'), 'utf8'),
            '#!/bin/sh\nexit 0\n',
          )
          for (const relativePath of [
            'res/binary.bin',
            'test/data/original.txt',
            'reference/original.txt',
          ])
            assert.equal(
              readFileSync(join(repositoryFullPath, relativePath), 'utf8'),
              samples[relativePath],
            )
          const canonical: ReadonlyMap<string, Buffer> = new Map(
            Object.keys(samples).map((relativePath: string): [string, Buffer] => [
              relativePath,
              readFileSync(join(repositoryFullPath, relativePath)),
            ]),
          )
          assert.equal(
            await Cli.run([FormatCommand.Write], repositoryFullPath),
            0,
            '再次修复已规范的输入',
          )
          for (const [relativePath, content] of canonical)
            assert.deepEqual(readFileSync(join(repositoryFullPath, relativePath)), content)
        },
      )
    })

    test('CLI 检查和修复均拒绝语法损坏并在修正后恢复', async ({
      signal,
    }: TestContext): Promise<void> => {
      await FormatTest.fixture(async (repositoryFullPath: string): Promise<void> => {
        assert.equal(await Cli.run([FormatCommand.Write], repositoryFullPath), 0, '准备有效输入')
        const sampleFullPath: string = join(repositoryFullPath, 'tools/code/sample.ts')
        writeFileSync(sampleFullPath, 'export class {')
        const invalid: string = await FormatTest.runProcess(
          repositoryFullPath,
          FormatCommand.Check,
          '拒绝语法损坏',
          signal,
        )
        expect(invalid).toContain('SyntaxError')
        expect(invalid).toContain('likec4')
        assert.equal(readFileSync(sampleFullPath, 'utf8'), 'export class {')
        const invalidWrite: string = await FormatTest.runProcess(
          repositoryFullPath,
          FormatCommand.Write,
          '拒绝修复损坏语法',
          signal,
        )
        expect(invalidWrite).toContain('SyntaxError')
        assert.equal(readFileSync(sampleFullPath, 'utf8'), 'export class {')
        writeFileSync(sampleFullPath, 'export class Example {}\n')
        assert.equal(
          await Cli.run([FormatCommand.Check], repositoryFullPath),
          0,
          '复查修正后的语法',
        )
      })
    })

    test('修复拒绝非法 UTF-8 并保留原始字节', async ({ signal }: TestContext): Promise<void> => {
      await FormatTest.fixture(async (repositoryFullPath: string): Promise<void> => {
        const invalidEncoding: Buffer = Buffer.from([0xc3, 0x28])
        const editorConfigFullPath: string = join(repositoryFullPath, '.editorconfig')
        writeFileSync(editorConfigFullPath, invalidEncoding)
        const rejected: string = await FormatTest.runProcess(
          repositoryFullPath,
          FormatCommand.Write,
          '拒绝非法 UTF-8',
          signal,
        )
        expect(rejected).toContain('文件不是有效 UTF-8')
        assert.deepEqual(readFileSync(editorConfigFullPath), invalidEncoding)
      })
    })
  }
}
