import { CommandDiagnosticsFailure } from '../../../tools/cli/CommandDiagnosticsFailure.ts'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { expect, afterEach, test } from 'vitest'
import { Git } from '../../../tools/cli/git/Git.ts'
import { RequirementsCli } from '../../../tools/cli/requirements/RequirementsCli.ts'
import { RequirementsConfig } from '../../../tools/cli/requirements/RequirementsConfig.ts'
import type { RequirementsConfiguration } from '../../../tools/cli/requirements/RequirementsConfig.ts'
import { RequirementsGaps } from '../../../tools/cli/requirements/RequirementsGaps.ts'
import {
  RequirementsGraphReader,
  type RequirementsGraph,
} from '../../../tools/cli/requirements/RequirementsGraph.ts'
import { RequirementsReview } from '../../../tools/cli/requirements/RequirementsReviewProtocol.ts'
import { RequirementsReviewContext } from '../../../tools/cli/requirements/RequirementsReviewBrief.ts'
import type { NativeContext } from '../../../tools/cli/requirements/RequirementsReviewBrief.ts'
import { RequirementsSphinx } from '../../../tools/cli/requirements/RequirementsSphinx.ts'
import type { RequirementsGraphBuild } from '../../../tools/cli/requirements/RequirementsSphinx.ts'

/** @anchor cli-boundary */
export class RequirementsIntegrationTest {
  private constructor() {}

  private static readonly sourceId: string = '638c682e-d34a-4136-8e59-44ec8e540131'
  private static readonly interpretationId: string = 'c20c846a-557e-4fe7-8ed0-ba72f195689e'
  private static readonly projects: string[] = []

  private static project(): string {
    mkdirSync(resolve('_build/requirements/tests'), { recursive: true })
    const projectFullPath: string = mkdtempSync(resolve('_build/requirements/tests/native-'))
    RequirementsIntegrationTest.projects.push(projectFullPath)
    const requirementsFullPath: string = join(projectFullPath, 'requirements')
    mkdirSync(requirementsFullPath)
    for (const name of [
      'ubproject.toml',
      'quality.toml',
      'conf.py',
      'gherkin_extract.py',
      'pyproject.toml',
      'uv.lock',
    ])
      copyFileSync(join('requirements', name), join(requirementsFullPath, name))
    mkdirSync(join(projectFullPath, '_build/requirements'), { recursive: true })
    writeFileSync(
      join(projectFullPath, '_build/requirements/sources.json'),
      JSON.stringify({ current_version: '2', versions: { '2': { needs: {} } }, anchors: {} }),
    )
    writeFileSync(
      join(requirementsFullPath, 'index.rst'),
      `Fixture\n=======\n\n.. source:: Original\n   :id: ${RequirementsIntegrationTest.sourceId}\n   :status: active\n\n   Original complete body.\n\n.. interpretation:: Interpretation\n   :id: ${RequirementsIntegrationTest.interpretationId}\n   :status: active\n   :implements: ${RequirementsIntegrationTest.sourceId}\n\n   Interpretation complete body.\n`,
    )
    writeFileSync(join(projectFullPath, '.gitignore'), '_build/\nrequirements/.venv/\n')
    Git.run(projectFullPath, ['init', '--initial-branch=main'])
    Git.run(projectFullPath, ['config', 'user.name', 'Requirements Fixture'])
    Git.run(projectFullPath, ['config', 'user.email', 'requirements@example.invalid'])
    Git.run(projectFullPath, ['config', 'core.autocrlf', 'false'])
    Git.run(projectFullPath, ['add', '.'])
    Git.run(projectFullPath, ['-c', 'commit.gpgsign=false', 'commit', '-m', 'test: graph fixture'])
    return projectFullPath
  }

  private static async graph(projectFullPath: string): Promise<RequirementsGraph> {
    const slot: string = mkdtempSync(resolve('_build/requirements/tests/graph-'))
    try {
      const build: RequirementsGraphBuild = await RequirementsSphinx.graph(
        Git.repositoryRoot(),
        projectFullPath,
        relative(
          Git.repositoryRoot(),
          join(projectFullPath, '_build/requirements/sources.json'),
        ).replaceAll('\\', '/'),
        slot,
      )
      assert.equal(build.code, 0)
      return RequirementsGraphReader.load(build.needsJsonFullPath)
    } finally {
      rmSync(slot, { recursive: true })
    }
  }

  static {
    afterEach((): void => {
      for (const projectFullPath of RequirementsIntegrationTest.projects.splice(0))
        rmSync(projectFullPath, { recursive: true })
    })

    test('仓库需求文档在严格模式下生成 HTML 和需求图', async (): Promise<void> => {
      const repositoryFullPath: string = resolve('.')
      const buildsFullPath: string = join(repositoryFullPath, '_build/requirements/sphinx')
      mkdirSync(buildsFullPath, { recursive: true })
      const buildFullPath: string = mkdtempSync(join(buildsFullPath, 'integration-'))
      try {
        const code: number = await RequirementsCli.run(repositoryFullPath, [
          'build',
          basename(buildFullPath),
        ])
        assert.equal(code, 0)
        assert.ok(statSync(join(buildFullPath, 'html/index.html')).isFile())
        assert.ok(statSync(join(buildFullPath, 'html/needs.json')).isFile())
      } finally {
        rmSync(buildFullPath, { recursive: true })
      }
    }, 60_000)

    test('check 通过唯一解读夹具，重复解读被硬拒绝', async (): Promise<void> => {
      const projectFullPath: string = RequirementsIntegrationTest.project()
      const configuration: RequirementsConfiguration = RequirementsConfig.load(
        join(projectFullPath, 'requirements'),
      )
      RequirementsGaps.validate(
        configuration,
        await RequirementsIntegrationTest.graph(projectFullPath),
      )
      writeFileSync(
        join(projectFullPath, 'requirements/index.rst'),
        readFileSync(join(projectFullPath, 'requirements/index.rst'), 'utf8') +
          `\n.. interpretation:: Duplicate\n   :id: b616041f-b3d5-4fad-80eb-9de1d4b206ce\n   :status: active\n   :implements: ${RequirementsIntegrationTest.sourceId}\n\n   Conflicting interpretation.\n`,
      )
      const duplicated: RequirementsGraph = await RequirementsIntegrationTest.graph(projectFullPath)
      assert.throws(
        (): void => {
          RequirementsGaps.validate(configuration, duplicated)
        },
        (failure: unknown): boolean => {
          assert.ok(failure instanceof CommandDiagnosticsFailure)
          assert.equal(failure.code, 'requirements-gaps-diagnostics')
          expect(failure.details.diagnostics.join('\n')).toContain('one-active-interpretation')
          return true
        },
      )
    })

    test('缺少解读被 validate 硬拒绝', async (): Promise<void> => {
      const projectFullPath: string = RequirementsIntegrationTest.project()
      writeFileSync(
        join(projectFullPath, 'requirements/index.rst'),
        `Fixture\n=======\n\n.. source:: Original\n   :id: ${RequirementsIntegrationTest.sourceId}\n   :status: active\n\n   Original complete body.\n`,
      )
      const graph: RequirementsGraph = await RequirementsIntegrationTest.graph(projectFullPath)
      const configuration: RequirementsConfiguration = RequirementsConfig.load(
        join(projectFullPath, 'requirements'),
      )
      assert.throws(
        (): void => {
          RequirementsGaps.validate(configuration, graph)
        },
        (failure: unknown): boolean => {
          assert.ok(failure instanceof CommandDiagnosticsFailure)
          assert.equal(failure.code, 'requirements-gaps-diagnostics')
          expect(failure.details.diagnostics.join('\n')).toContain('one-active-interpretation')
          return true
        },
      )
    })

    test('context 从本地图返回关联正文和指纹', async (): Promise<void> => {
      const projectFullPath: string = RequirementsIntegrationTest.project()
      const graph: RequirementsGraph = await RequirementsIntegrationTest.graph(projectFullPath)
      const context: NativeContext = RequirementsReviewContext.read(
        graph,
        RequirementsIntegrationTest.interpretationId,
      )
      assert.equal(context.anchor.id, RequirementsIntegrationTest.interpretationId)
      assert.deepEqual(
        context.related.map((need: NativeContext['related'][number]): string => need.id),
        [RequirementsIntegrationTest.sourceId],
      )
      assert.equal(context.links.implements?.[0], RequirementsIntegrationTest.sourceId)
      assert.equal(context.fingerprint.length, 64)
    })

    test('review audit 对 authored 目标签发 ticket 且不写 verdict', async (): Promise<void> => {
      const projectFullPath: string = RequirementsIntegrationTest.project()
      const requirementsFullPath: string = join(projectFullPath, 'requirements')
      const graph: RequirementsGraph = await RequirementsIntegrationTest.graph(projectFullPath)
      const authoredFullPath: string = join(requirementsFullPath, 'index.rst')
      const authored: Buffer = readFileSync(authoredFullPath)
      const audit: number = await RequirementsReview.run(
        projectFullPath,
        requirementsFullPath,
        (): Promise<Option.Option<RequirementsGraph>> => Promise.resolve(Option.some(graph)),
        RequirementsConfig.load(requirementsFullPath),
        ['audit', '--id', RequirementsIntegrationTest.interpretationId],
        RequirementsReview.snapshot(projectFullPath),
        (): Promise<never> => {
          throw new Error('audit does not load a relocation baseline')
        },
        (): never => assert.fail('audit does not read stdin'),
      )
      assert.equal(audit, 0)
      assert.deepEqual(readFileSync(authoredFullPath), authored)
    })
  }
}
