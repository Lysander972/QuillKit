import { CommandDiagnosticsFailure } from '../../../tools/cli/CommandDiagnosticsFailure.ts'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Option } from 'effect'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '@lilysandros/requirements-trace/ArchitectureProject'
import { expect, test } from 'vitest'
import { TestMetrics } from '../../../tools/cli/reports/TestMetrics.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import type { FileResult } from 'mutation-testing-report-schema'

/** @anchor phase-three-metrics */
export class TestMetricsTest {
  private constructor() {}

  static {
    test('官方计数按模块合并，首次 record 建立基线，check 只读并拒绝下降', async (): Promise<void> => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const repositoryFullPath: string = mkdtempSync(resolve('_build/tests', 'metrics-'))
      try {
        Git.run(repositoryFullPath, ['init'])
        mkdirSync(join(repositoryFullPath, 'tools/code'), { recursive: true })
        mkdirSync(join(repositoryFullPath, 'tools/architecture'))
        mkdirSync(join(repositoryFullPath, '_build/testing/coverage'), { recursive: true })
        mkdirSync(join(repositoryFullPath, '_build/testing/mutation'), { recursive: true })
        writeFileSync(join(repositoryFullPath, '.gitignore'), '/_build/\n')
        writeFileSync(
          join(repositoryFullPath, 'tools/architecture/model.c4'),
          "specification { element system\n element container\n tag tool\n tag doc\n tag todo }\nmodel { app = system 'app' { description '测试模块' metadata { sourcePath 'tools' checks 'selfcheck' } code = container 'code' { #tool description '计算' metadata { sourcePath 'tools/code' files ['tools/code/*.ts'] floorOpen 'true' } } specs = container 'specs' { #doc description '规范' metadata { specPath 'specs' files ['specs/*.md'] } } } }",
        )
        const files: readonly string[] = ['tools/code/first.ts', 'tools/code/second.ts']
        const source: string = 'export const value = 1\n'
        const coverage: Record<string, unknown> = {}
        const mutants: Record<string, FileResult> = {}
        for (const [index, file] of files.entries()) {
          writeFileSync(join(repositoryFullPath, file), source)
          const counter: { total: number; covered: number; skipped: number; pct: number } =
            index === 0
              ? { total: 1, covered: 1, skipped: 0, pct: 100 }
              : { total: 9, covered: 0, skipped: 0, pct: 0 }
          coverage[join(repositoryFullPath, 'producer', file)] = {
            lines: counter,
            statements: counter,
            functions: counter,
            branches: counter,
          }
          mutants[file] = {
            language: 'typescript',
            source,
            mutants: [
              {
                id: String(index),
                mutatorName: 'NumberLiteral',
                location: { start: { line: 1, column: 22 }, end: { line: 1, column: 23 } },
                status: index === 0 ? 'Killed' : 'Survived',
              },
            ],
          }
        }
        writeFileSync(
          join(repositoryFullPath, '_build/testing/coverage/coverage-summary.json'),
          JSON.stringify(coverage),
        )
        writeFileSync(
          join(repositoryFullPath, '_build/testing/mutation/mutation.json'),
          JSON.stringify({
            schemaVersion: '1',
            projectRoot: join(repositoryFullPath, 'producer'),
            thresholds: { high: 80, low: 60 },
            config: { mutate: files },
            files: mutants,
          }),
        )
        const snapshot: ArchitectureSnapshot = await ArchitectureProject.load(
          repositoryFullPath,
          Option.none(),
        )
        const actual: ReturnType<typeof TestMetrics.measure> = TestMetrics.measure(
          repositoryFullPath,
          snapshot,
        )
        const module: NonNullable<ReturnType<typeof actual.modules.get>> = Option.getOrThrow(
          Option.fromNullishOr(actual.modules.get('app.code')),
        )
        assert.deepEqual(Option.getOrThrow(module.coverage), {
          lines: 10,
          statements: 10,
          functions: 10,
          branches: 10,
        })
        assert.equal(Option.getOrThrow(module.mutation), 50)
        writeFileSync(
          join(repositoryFullPath, '_build/testing/mutation/mutation.json'),
          JSON.stringify({
            schemaVersion: '1',
            projectRoot: join(repositoryFullPath, 'producer'),
            thresholds: { high: 80, low: 60 },
            config: { mutate: files },
            files: Object.fromEntries(
              Object.entries(mutants).map(
                ([file, result]: [string, FileResult]): [string, FileResult] => [
                  file,
                  { ...result, mutants: [] },
                ],
              ),
            ),
          }),
        )
        const withoutMutants: typeof actual = TestMetrics.measure(repositoryFullPath, snapshot)
        assert.equal(
          Option.isNone(
            Option.getOrThrow(Option.fromNullishOr(withoutMutants.modules.get('app.code')))
              .mutation,
          ),
          true,
        )
        assert.equal(TestMetrics.compare(withoutMutants, actual).length, 1)
        writeFileSync(
          join(repositoryFullPath, '_build/testing/mutation/mutation.json'),
          JSON.stringify({
            schemaVersion: '1',
            projectRoot: join(repositoryFullPath, 'producer'),
            thresholds: { high: 80, low: 60 },
            config: { mutate: files },
            files: {},
          }),
        )
        expect((): void => {
          TestMetrics.measure(repositoryFullPath, snapshot)
        }).toThrow('变异报告为空')
        writeFileSync(
          join(repositoryFullPath, '_build/testing/mutation/mutation.json'),
          JSON.stringify({
            schemaVersion: '1',
            projectRoot: join(repositoryFullPath, 'producer'),
            thresholds: { high: 80, low: 60 },
            config: { mutate: files },
            files: mutants,
          }),
        )
        assert.equal(await TestMetrics.run(repositoryFullPath, ['record']), 0)
        const baseline: string = readFileSync(
          join(repositoryFullPath, TestMetrics.baselineRelativePath),
          'utf8',
        )
        assert.equal(await TestMetrics.run(repositoryFullPath, ['check']), 0)
        assert.equal(
          readFileSync(join(repositoryFullPath, TestMetrics.baselineRelativePath), 'utf8'),
          baseline,
        )
        const current: typeof actual = {
          ...actual,
          modules: new Map([
            [
              'app.code',
              {
                coverage: Option.some({ lines: 9, statements: 10, functions: 10, branches: 10 }),
                mutation: Option.some(49),
              },
            ],
          ]),
        }
        assert.equal(TestMetrics.compare(current, actual).length, 2)
        assert.equal(TestMetrics.compare({ ...actual, modules: new Map() }, actual).length, 1)
        assert.equal(TestMetrics.compare({ ...actual, modules: new Map() }, actual, true).length, 1)
        assert.deepEqual(
          TestMetrics.compare(
            { ...actual, modules: new Map() },
            actual,
            true,
            new Set(['app.code']),
          ),
          [],
        )
        assert.equal(TestMetrics.compare(actual, { ...actual, modules: new Map() }).length, 1)
        assert.deepEqual(TestMetrics.compare(actual, { ...actual, modules: new Map() }, true), [])
        const pending: typeof actual = {
          ...actual,
          modules: new Map([['app.code', { coverage: Option.none(), mutation: Option.none() }]]),
        }
        assert.equal(TestMetrics.compare(pending, actual).length, 1)
        assert.equal(TestMetrics.compare(pending, actual, true).length, 1)
        assert.equal(TestMetrics.compare(actual, pending).length, 1)
        assert.deepEqual(TestMetrics.compare(actual, pending, true), [])
        Git.run(repositoryFullPath, ['add', '.gitignore', 'tools'])
        Git.run(repositoryFullPath, [
          '-c',
          'user.name=Metrics Test',
          '-c',
          'user.email=metrics@example.invalid',
          'commit',
          '-m',
          'metrics baseline',
        ])
        const acceptedRevision: string = Git.run(repositoryFullPath, ['rev-parse', 'HEAD'])
        assert.equal(Git.run(repositoryFullPath, ['rev-list', '--count', 'HEAD']), '1')
        assert.equal(
          await TestMetrics.run(repositoryFullPath, ['check', '--base', acceptedRevision]),
          0,
        )
        rmSync(join(repositoryFullPath, '_build/testing/mutation/mutation.json'))
        assert.equal(
          await TestMetrics.run(repositoryFullPath, ['coverage', '--base', acceptedRevision]),
          0,
        )
        await assert.rejects(
          TestMetrics.run(repositoryFullPath, ['check', '--base', '0'.repeat(40)]),
        )
        const lowered: Record<string, unknown> = { ...coverage }
        const zero: { total: number; covered: number; skipped: number; pct: number } = {
          total: 1,
          covered: 0,
          skipped: 0,
          pct: 0,
        }
        const firstFile: string = Option.getOrThrow(Option.fromNullishOr(files[0]))
        lowered[join(repositoryFullPath, 'producer', firstFile)] = {
          lines: zero,
          statements: zero,
          functions: zero,
          branches: zero,
        }
        writeFileSync(
          join(repositoryFullPath, '_build/testing/coverage/coverage-summary.json'),
          JSON.stringify(lowered),
        )
        const reportsDecline: (failure: unknown) => boolean = (failure: unknown): boolean => {
          assert.ok(failure instanceof CommandDiagnosticsFailure)
          assert.equal(failure.code, 'test-metrics-diagnostics')
          expect(failure.details.diagnostics.join('\n')).toContain('lines 0 < 10')
          return true
        }
        await assert.rejects(
          TestMetrics.run(repositoryFullPath, ['coverage', '--base', acceptedRevision]),
          reportsDecline,
        )
        writeFileSync(
          join(repositoryFullPath, '_build/testing/mutation/mutation.json'),
          JSON.stringify({
            schemaVersion: '1',
            projectRoot: join(repositoryFullPath, 'producer'),
            thresholds: { high: 80, low: 60 },
            config: { mutate: files },
            files: mutants,
          }),
        )
        await assert.rejects(TestMetrics.run(repositoryFullPath, ['record']), reportsDecline)
        assert.equal(
          readFileSync(join(repositoryFullPath, TestMetrics.baselineRelativePath), 'utf8'),
          baseline,
        )
        writeFileSync(
          join(repositoryFullPath, TestMetrics.baselineRelativePath),
          JSON.stringify({
            schemaVersion: 1,
            modules: {
              'app.code': {
                coverage: { lines: 0, statements: 0, functions: 0, branches: 0 },
                mutation: 50,
              },
            },
          }),
        )
        Git.run(repositoryFullPath, ['add', 'tools/test-metrics.json'])
        Git.run(repositoryFullPath, [
          '-c',
          'user.name=Metrics Test',
          '-c',
          'user.email=metrics@example.invalid',
          'commit',
          '-m',
          'lower baseline with source',
        ])
        await assert.rejects(
          TestMetrics.run(repositoryFullPath, ['check', '--base', acceptedRevision]),
          reportsDecline,
        )
        const secondFile: string = Option.getOrThrow(Option.fromNullishOr(files[1]))
        writeFileSync(join(repositoryFullPath, secondFile), 'export type Value = string\n')
        writeFileSync(
          join(repositoryFullPath, '_build/testing/mutation/mutation.json'),
          JSON.stringify({
            schemaVersion: '1',
            projectRoot: join(repositoryFullPath, 'producer'),
            thresholds: { high: 80, low: 60 },
            config: { mutate: files },
            files: { [firstFile]: mutants[firstFile] },
          }),
        )
        const withTypeOnlyFile: typeof actual = TestMetrics.measure(repositoryFullPath, snapshot)
        assert.equal(
          Option.getOrThrow(
            Option.getOrThrow(Option.fromNullishOr(withTypeOnlyFile.modules.get('app.code')))
              .mutation,
          ),
          100,
        )
        writeFileSync(
          join(repositoryFullPath, 'tools/architecture/model.c4'),
          "specification { element system\n element container\n tag tool\n tag doc\n tag todo }\nmodel { app = system 'app' { description '测试模块' metadata { sourcePath 'tools' checks 'selfcheck' } code = container 'code' { #tool #todo description '计算' metadata { sourcePath 'tools/code' files ['tools/code/*.ts'] floorOpen 'true' todo '待完成' } } specs = container 'specs' { #doc description '规范' metadata { specPath 'specs' files ['specs/*.md'] } } } }",
        )
        const changed: ArchitectureSnapshot = await ArchitectureProject.load(
          repositoryFullPath,
          Option.none(),
        )
        expect((): void => {
          TestMetrics.measure(repositoryFullPath, changed)
        }).toThrow('floorOpen 要求完成 TODO')
      } finally {
        rmSync(repositoryFullPath, { recursive: true })
      }
    })
  }
}
