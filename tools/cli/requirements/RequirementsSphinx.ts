import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { HostProcessRunner } from '../runtime/HostProcess.ts'
import type { HostLaunch } from '../runtime/HostProcess.ts'
import { RequirementsConfig } from './RequirementsConfig.ts'

export interface RequirementsGraphBuild {
  readonly code: number
  readonly needsJsonFullPath: string
  readonly gherkinJsonFullPath: string
}

/** @anchor cli-boundary */
export class RequirementsSphinx {
  private constructor() {}

  public static launch(
    repositoryFullPath: string,
    command: string,
    args: readonly string[],
    projectFullPath: string = repositoryFullPath,
  ): HostLaunch {
    // 同锁定配置的 Git 快照共用仓库环境。历史依赖有变化时，uv 按该快照自己的锁安装。
    const sameEnvironment: boolean =
      projectFullPath === repositoryFullPath ||
      ['pyproject.toml', 'uv.lock'].every((name: string): boolean => {
        const repositoryFile: string = join(
          repositoryFullPath,
          RequirementsConfig.projectRelativePath,
          name,
        )
        return (
          existsSync(repositoryFile) &&
          readFileSync(repositoryFile).equals(
            readFileSync(join(projectFullPath, RequirementsConfig.projectRelativePath, name)),
          )
        )
      })
    // @non-manual-path uv 原生项目环境入口，在运行前同步锁定依赖和托管 Python。
    return {
      file: 'uv',
      args: [
        'run',
        '--locked',
        '--project',
        join(
          sameEnvironment ? repositoryFullPath : projectFullPath,
          RequirementsConfig.projectRelativePath,
        ),
        '--managed-python',
        command,
        ...args,
      ],
      windowsHide: true,
    }
  }

  /**
   * 同次 Sphinx 构建交付需求图和 Gherkin AST，调用方从独占产物读取机器结果。
   * @anchor cli-boundary
   * @throws {Failure<"requirements-sphinx", { needsJsonFullPath: string; }>} Sphinx 构建未生成 needs.json。
   */
  public static async graph(
    repositoryFullPath: string,
    projectFullPath: string,
    sourceRelativePath: string,
    slotFullPath: string,
  ): Promise<RequirementsGraphBuild> {
    // @non-manual-path Sphinx 正式项目入口，不是治理源码扫描范围。
    const sourceFullPath: string = join(projectFullPath, 'requirements')
    const outputFullPath: string = join(slotFullPath, 'graph')
    mkdirSync(outputFullPath, { recursive: true })
    // @non-manual-path 正式 CLI 的 Sphinx AST 适配器，不是治理源码扫描范围。
    const adapterFullPath: string = join(repositoryFullPath, 'requirements/gherkin_extract.py')
    // @non-manual-path 需求作者文件来自 ubproject.toml 声明的范围。
    const files: readonly string[] = RequirementsConfig.files(sourceFullPath).map(
      (file: string): string => join('requirements', file).replaceAll('\\', '/'),
    )
    const importRelativePath: string = relative(
      sourceFullPath,
      join(repositoryFullPath, sourceRelativePath),
    ).replaceAll('\\', '/')
    const code: number = await HostProcessRunner.run(
      RequirementsSphinx.launch(
        repositoryFullPath,
        'python',
        [
          '-X',
          'utf8',
          adapterFullPath,
          projectFullPath,
          outputFullPath,
          importRelativePath,
          'needs',
          ...files,
        ],
        projectFullPath,
      ),
      repositoryFullPath,
    )
    const needsJsonFullPath: string = join(outputFullPath, 'output/needs.json')
    const gherkinJsonFullPath: string = join(outputFullPath, 'gherkin.json')
    if (code === 0 && !existsSync(needsJsonFullPath))
      throw new Failure(
        'requirements-sphinx',
        'Sphinx 构建未生成 needs.json：' + needsJsonFullPath,
        { needsJsonFullPath },
      )
    return { code, needsJsonFullPath, gherkinJsonFullPath }
  }
}
