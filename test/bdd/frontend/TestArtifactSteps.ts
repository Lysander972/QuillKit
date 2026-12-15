import assert from 'node:assert/strict'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { mkdir, mkdtempDisposable, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse, stringify, type TomlTable } from 'smol-toml'
import { z } from 'zod'
import type { FrontendStepRegistration } from './FrontendConfigurationSteps.ts'
import { FrontendConfigurationSteps } from './FrontendConfigurationSteps.ts'

interface ArtifactWorld {
  initial: readonly (readonly [string, string])[]
  next: readonly (readonly [string, string])[]
  preview: string
  worker: string
}

enum ArtifactState {
  Complete = '完整产物',
  Missing = '缺失文件',
  Stale = '变更输入',
}
interface ArtifactTaskReport {
  readonly name: string
  readonly status: string
}

interface ArtifactReport {
  readonly tasks: readonly ArtifactTaskReport[]
}

interface ArtifactTask {
  readonly sources: readonly string[]
  readonly outputs: readonly string[]
}

interface ArtifactTaskGroup {
  readonly depends: readonly string[]
}

interface ArtifactTasks {
  readonly 'build:preview': ArtifactTask
  readonly 'build:integration': ArtifactTask
  readonly 'build:test-artifacts': ArtifactTaskGroup
}

export class TestArtifactSteps {
  private static readonly build: z.ZodType<ArtifactTask> = z.looseObject({
    sources: z.array(z.string()),
    outputs: z.array(z.string()),
  })
  private static readonly buildGroup: z.ZodType<ArtifactTaskGroup> = z.looseObject({
    depends: z.array(z.string()),
  })
  private static readonly tasks: z.ZodType<ArtifactTasks> = z.object({
    'build:preview': TestArtifactSteps.build,
    'build:integration': TestArtifactSteps.build,
    'build:test-artifacts': TestArtifactSteps.buildGroup,
  })
  private static readonly taskReport: z.ZodType<ArtifactTaskReport> = z.object({
    name: z.string(),
    status: z.string(),
  })
  private static readonly report: z.ZodType<ArtifactReport> = z.object({
    tasks: z.array(TestArtifactSteps.taskReport),
  })

  private constructor() {}

  public static register(steps: FrontendStepRegistration): void {
    steps.When(
      '正式产物任务从空目录构建后遇到 {string}',
      async function (this: ArtifactWorld, state: string): Promise<void> {
        await using fixture: Awaited<ReturnType<typeof mkdtempDisposable>> =
          await FrontendConfigurationSteps.projectFixture('artifacts')
        const config: TomlTable = parse(await readFile('mise.toml', 'utf8'))
        const {
          'build:preview': previewTask,
          'build:integration': integrationTask,
          'build:test-artifacts': group,
        }: ArtifactTasks = TestArtifactSteps.tasks.parse(config.tasks)
        const preview: string = '_build/preview/site/index.html'
        const worker: string = '_build/frontend/development/ComputeWorker.mjs'
        const input: string = 'tools/cli/input.txt'
        await writeFile(
          join(fixture.path, 'mise.toml'),
          stringify({
            settings: config.settings,
            tasks: {
              prepare: { run: 'node --version' },
              'build:preview': { ...previewTask, run: 'node build.mjs preview' },
              'build:integration': {
                ...integrationTask,
                run: 'node build.mjs integration',
              },
              'build:test-artifacts': group,
            },
          }),
        )
        // @non-manual-path 在独占夹具中建立集成任务的实际输入目录。
        await mkdir(join(fixture.path, 'tools/cli'), { recursive: true })
        await writeFile(join(fixture.path, input), 'old')
        await writeFile(
          join(fixture.path, 'build.mjs'),
          `
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
const files = process.argv[2] === 'preview'
  ? [[${JSON.stringify(preview)}, 'preview']]
  : [[${JSON.stringify(worker)}, await readFile(${JSON.stringify(input)}, 'utf8')],
     ['_build/integration/quillkit-pi.tgz', 'npm'], ['_build/integration/quillkit.vsix', 'archive']]
for (const [file, body] of files) {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, body)
}
`,
        )
        this.initial = await TestArtifactSteps.run(fixture.path)
        const change: ArtifactState = z.enum(ArtifactState).parse(state)
        if (change === ArtifactState.Missing) await unlink(join(fixture.path, worker))
        if (change === ArtifactState.Stale) await writeFile(join(fixture.path, input), 'new')
        this.next = await TestArtifactSteps.run(fixture.path)
        this.preview = await readFile(join(fixture.path, preview), 'utf8')
        this.worker = await readFile(join(fixture.path, worker), 'utf8')
      },
    )
    steps.Then(
      '两组产物首次生成，预览保持命中，集成状态为 {string} 且内容为 {string}',
      function (this: ArtifactWorld, status: string, content: string): void {
        assert.deepEqual(this.initial, [
          ['build:integration', 'passed'],
          ['build:preview', 'passed'],
        ])
        assert.deepEqual(this.next, [
          ['build:integration', status],
          ['build:preview', 'skipped'],
        ])
        assert.equal(this.preview, 'preview')
        assert.equal(this.worker, content)
      },
    )
  }

  private static async run(
    fixtureFullPath: string,
  ): Promise<readonly (readonly [string, string])[]> {
    const reportFullPath: string = join(fixtureFullPath, 'report.json')
    const result: SpawnSyncReturns<Buffer> = spawnSync(
      'mise',
      ['--yes', 'run', '--report-file', reportFullPath, 'build:test-artifacts'],
      { cwd: fixtureFullPath, windowsHide: true, timeout: 10_000 },
    )
    assert.equal(result.status, 0, result.stderr.toString())
    const report: ArtifactReport = TestArtifactSteps.report.parse(
      JSON.parse(await readFile(reportFullPath, 'utf8')),
    )
    return report.tasks
      .filter((task: ArtifactTaskReport): boolean =>
        ['build:integration', 'build:preview'].includes(task.name),
      )
      .sort((left: ArtifactTaskReport, right: ArtifactTaskReport): number =>
        left.name.localeCompare(right.name),
      )
      .map((task: ArtifactTaskReport): readonly [string, string] => [task.name, task.status])
  }
}
