import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'
import { Option } from 'effect'
import type { ArchitectureContainer } from '@lilysandros/requirements-trace/ArchitectureRules'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '@lilysandros/requirements-trace/ArchitectureProject'
import { HostProcess } from '../runtime/HostProcess.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { z } from 'zod'

export class MaintainabilityReport {
  private constructor() {}

  /**
   * @throws {Failure<"architecture-model", { models: string[]; }>} LikeC4 项目必须包含唯一的 model.c4。
   * @throws {Failure<string, object>} 架构模型解析失败。
   * @throws {Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   * @throws {Failure<"git", { object: string; }>} git cat-file 输出不符合 batch 协议。
   * @throws {Failure<"git", {}>} git cat-file 输出包含未消费内容。
   */
  public static async run(repositoryFullPath: string): Promise<number> {
    const outputOptions: Parameters<typeof HostProcess.output>[2] = {
      cwd: repositoryFullPath,
      maxBuffer: 32 * 1024 * 1024,
    }
    const revision: string = Git.run(repositoryFullPath, ['rev-parse', 'HEAD'])
    const { model }: ArchitectureSnapshot = await ArchitectureProject.load(
      repositoryFullPath,
      Option.none(),
    )
    const flowScope: ArchitectureContainer = Option.getOrThrowWith(
      Option.fromUndefinedOr(
        model.containers.find(
          (container: ArchitectureContainer): boolean =>
            container.id === 'toolkit.workspace.delivery.presentation.ts',
        ),
      ),
      (): Error => new Failure('maintainability', 'LikeC4 缺少 TS 视图转换容器', {}),
    )
    const archiveFullPath: string = z.string().min(1).parse(process.env.TOOLKIT_CODE_MAAT)
    const javaHomeFullPath: string = z.string().min(1).parse(process.env.JAVA_HOME)
    const javaFullPath: string = join(
      javaHomeFullPath,
      'bin',
      process.platform === 'win32' ? 'java.exe' : 'java',
    )
    const outputFullPath: string = join(repositoryFullPath, '_build', 'maintainability')
    await mkdir(outputFullPath, { recursive: true })
    const reportFullPath: string = await mkdtemp(join(outputFullPath, 'report-'))
    const logFullPath: string = join(reportFullPath, 'history.log')
    const atomFullPath: string = join(reportFullPath, 'source.atom')
    try {
      const history: string = await HostProcess.output(
        'git',
        [
          '-c',
          'core.quotePath=false',
          'log',
          '--first-parent',
          '--diff-merges=first-parent',
          '-n',
          '500',
          '--numstat',
          '--date=short',
          '--pretty=format:--%H--%ad--%aN',
          '--no-renames',
          revision,
          '--',
          'src',
          'tools',
        ],
        outputOptions,
      )
      await writeFile(logFullPath, history)
      const coupling: string = await HostProcess.output(
        javaFullPath,
        ['-jar', archiveFullPath, '-l', logFullPath, '-c', 'git2', '-a', 'coupling'],
        outputOptions,
      )
      const eslint: ESLint = new ESLint({
        cwd: repositoryFullPath,
        overrideConfigFile: true,
        overrideConfig: [
          {
            files: ['**/*.{ts,tsx}'],
            languageOptions: { parser: tseslint.parser },
            plugins: { sonarjs },
            rules: { 'sonarjs/cognitive-complexity': ['warn', 0], complexity: ['warn', 0] },
            linterOptions: { noInlineConfig: true },
          },
        ],
      })
      const results: ESLint.LintResult[] = await eslint.lintFiles([
        'src/**/*.{ts,tsx}',
        'tools/**/*.ts',
      ])
      const failures: readonly ESLint.LintResult[] = results.filter(
        (result: ESLint.LintResult): boolean => result.errorCount > 0,
      )
      const formatter: ESLint.Formatter = await eslint.loadFormatter('json')
      const complexity: string = await formatter.format(
        results.map((result: ESLint.LintResult): ESLint.LintResult => ({
          ...result,
          filePath: relative(repositoryFullPath, result.filePath).split(sep).join('/'),
        })),
      )
      await Promise.all([
        writeFile(join(reportFullPath, 'coupling.csv'), coupling),
        writeFile(join(reportFullPath, 'complexity.json'), complexity),
        writeFile(join(reportFullPath, 'revision.txt'), revision + '\n'),
      ])
      await HostProcess.output(
        process.execPath,
        [
          fileURLToPath(import.meta.resolve('@appthreat/atom')),
          'data-flow',
          '-l',
          'ts',
          '--cache',
          'none',
          '--remove-atom',
          '--parse-report',
          join(reportFullPath, 'flow-coverage.json'),
          '-o',
          atomFullPath,
          '-s',
          join(reportFullPath, 'flow.json'),
          join(repositoryFullPath, flowScope.sourceRelativePath),
        ],
        outputOptions,
        Option.some(javaFullPath),
      )
      process.stdout.write(reportFullPath + '\n')
      return failures.length === 0 ? 0 : 1
    } finally {
      await Promise.all([rm(logFullPath, { force: true }), rm(atomFullPath, { force: true })])
    }
  }
}
