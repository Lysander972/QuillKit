import { CommandDiagnosticsFailure } from '../CommandDiagnosticsFailure.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import { Ajv, type ValidateFunction } from 'ajv'
import { createCoverageSummary } from 'istanbul-lib-coverage'
import type { CoverageSummary, CoverageSummaryData, Totals } from 'istanbul-lib-coverage'
import { calculateMetrics } from 'mutation-testing-metrics'
import { schema } from 'mutation-testing-report-schema'
import type {
  FileResult,
  MutantResult,
  MutationTestResult,
  TestFileDefinitionDictionary,
} from 'mutation-testing-report-schema'
import writeFileAtomic from 'write-file-atomic'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '@lilysandros/requirements-trace/ArchitectureProject'
import { WorkspaceFiles } from '@lilysandros/requirements-trace/WorkspaceFiles'
import { Git } from '@lilysandros/requirements-trace/Git'
import { ArchitectureFiles } from '@lilysandros/requirements-trace/ArchitectureFiles'
import {
  type ArchitectureDeclarations,
  type ArchitectureElement,
  type ArchitectureGap,
  ArchitectureGapKind,
} from '@lilysandros/requirements-trace/ArchitectureRules'
import type { ReadonlyDeep } from 'type-fest'
import { ArchitecturePurpose } from '@lilysandros/requirements-trace/ArchitectureRules'

enum CoverageMetric {
  Lines = 'lines',
  Statements = 'statements',
  Functions = 'functions',
  Branches = 'branches',
}

/** @anchor phase-three-metrics */
interface Measurement {
  readonly coverage: Option.Option<
    Readonly<Record<'lines' | 'statements' | 'functions' | 'branches', number>>
  >
  readonly mutation: Option.Option<number>
}

/** @anchor phase-three-metrics */
interface Baseline {
  readonly schemaVersion: 1
  readonly modules: ReadonlyMap<string, Measurement>
}

interface MutationConfiguration {
  readonly mutate: string[]
}

/** @anchor phase-three-metrics */
export class TestMetrics {
  public static readonly baselineRelativePath: string = 'tools/test-metrics.json'
  private static readonly percentage: z.ZodNumber = z.number().min(0).max(100)
  private static readonly coverageValue: z.ZodType<
    Readonly<Record<'lines' | 'statements' | 'functions' | 'branches', number>>
  > = z.object({
    lines: TestMetrics.percentage,
    statements: TestMetrics.percentage,
    functions: TestMetrics.percentage,
    branches: TestMetrics.percentage,
  })
  private static readonly baselineSchema: z.ZodType<Baseline> = z.object({
    schemaVersion: z.literal(1),
    modules: z
      .record(
        z.string(),
        z.object({
          coverage: TestMetrics.coverageValue.nullable().transform(Option.fromNullishOr),
          mutation: TestMetrics.percentage.nullable().transform(Option.fromNullishOr),
        }),
      )
      .transform(
        (modules: Record<string, Measurement>): ReadonlyMap<string, Measurement> =>
          new Map(EffectRecord.toEntries(modules)),
      ),
  })
  private static readonly counter: z.ZodType<Totals> = z.object({
    total: z.number().int().nonnegative(),
    covered: z.number().int().nonnegative(),
    skipped: z.number().int().nonnegative(),
    pct: TestMetrics.percentage,
  })
  private static readonly coverageSchema: z.ZodType<Record<string, CoverageSummaryData>> = z.record(
    z.string(),
    z.object({
      lines: TestMetrics.counter,
      statements: TestMetrics.counter,
      functions: TestMetrics.counter,
      branches: TestMetrics.counter,
    }),
  )
  private static readonly validateMutation: ValidateFunction<MutationTestResult> = new Ajv({
    strict: false,
    validateFormats: false,
  }).compile<MutationTestResult>(schema)
  /** @external-input-exempt Ajv 校验外部 Stryker 报告，schema 来自 Stryker。 */
  private static validMutation(this: void, value: unknown): boolean {
    return TestMetrics.validateMutation(value)
  }

  private static readonly mutationSchema: z.ZodType<MutationTestResult> =
    z.custom<MutationTestResult>(TestMetrics.validMutation, 'Stryker 报告不符合官方 schema')

  private constructor() {}

  /** @anchor phase-three-metrics */
  public static isTodo(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    element: ReadonlyDeep<ArchitectureElement>,
  ): boolean {
    if (
      model.gaps.some(
        (gap: ArchitectureGap): boolean =>
          gap.kind === ArchitectureGapKind.Todo && gap.target === element.id,
      )
    )
      return true
    if (Option.isNone(element.parentId)) return false
    const parentId: string = element.parentId.value
    return TestMetrics.isTodo(
      model,
      Option.getOrThrow(
        Option.fromNullishOr(
          model.elements.find(
            (parent: ReadonlyDeep<ArchitectureElement>): boolean => parent.id === parentId,
          ),
        ),
      ),
    )
  }

  /** @anchor phase-three-metrics */
  public static measuredFiles(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    files: readonly string[],
  ): readonly string[] {
    const tests: ReadonlySet<string> = new Set(WorkspaceFiles.testTypeScript(model, files))
    const production: ReadonlySet<string> = new Set(
      WorkspaceFiles.purposeFiles(
        model,
        [ArchitecturePurpose.Tool, ArchitecturePurpose.Common, ArchitecturePurpose.Acl],
        files,
      ),
    )
    const todo: readonly string[] = WorkspaceFiles.scope(model)
      .filter((element: ReadonlyDeep<ArchitectureElement>): boolean =>
        TestMetrics.isTodo(model, element),
      )
      .flatMap((element: ReadonlyDeep<ArchitectureElement>): readonly string[] => element.files)
    return WorkspaceFiles.domainTypeScript(model, files).filter(
      (file: string): boolean =>
        production.has(file) &&
        !tests.has(file) &&
        !file.endsWith('.d.ts') &&
        !todo.some((pattern: string): boolean => ArchitectureFiles.matches(file, pattern)),
    )
  }

  /** @anchor phase-three-metrics */
  private static compareCoverage(
    id: string,
    next: Option.Option.Value<Measurement['coverage']>,
    previous: Option.Option.Value<Measurement['coverage']>,
    appendFailures: (value: string) => void,
  ): void {
    const comparisons: ReadonlyArray<readonly [CoverageMetric, number, number]> = [
      [CoverageMetric.Lines, next.lines, previous.lines],
      [CoverageMetric.Statements, next.statements, previous.statements],
      [CoverageMetric.Functions, next.functions, previous.functions],
      [CoverageMetric.Branches, next.branches, previous.branches],
    ]
    for (const [metric, actual, minimum] of comparisons) {
      if (actual < minimum)
        appendFailures(`${id}: ${metric} ${String(actual)} < ${String(minimum)}`)
    }
  }

  private static compareModule(
    id: string,
    next: Measurement,
    previous: Option.Option<Measurement>,
    record: boolean,
    coverageOnly: boolean,
    appendFailures: (value: string) => void,
  ): void {
    if (Option.isNone(next.coverage)) {
      if (Option.isSome(previous) && Option.isSome(previous.value.coverage))
        appendFailures(`${id}: 已测量模块缺少覆盖率`)
      return
    }
    if (Option.isNone(previous) || Option.isNone(previous.value.coverage)) {
      if (!record) appendFailures(`${id}: 需要 record 建立首次实测基线`)
      return
    }
    TestMetrics.compareCoverage(
      id,
      next.coverage.value,
      previous.value.coverage.value,
      appendFailures,
    )
    if (
      !coverageOnly &&
      Option.isSome(previous.value.mutation) &&
      (Option.isNone(next.mutation) || next.mutation.value < previous.value.mutation.value)
    )
      appendFailures(`${id}: mutation 低于基线 ${String(previous.value.mutation.value)}`)
  }

  public static compare(
    current: Baseline,
    baseline: Baseline,
    record: boolean = false,
    removed: ReadonlySet<string> = new Set(),
    coverageOnly: boolean = false,
  ): readonly string[] {
    const failures: string[] = []
    for (const id of new Set([...current.modules.keys(), ...baseline.modules.keys()])) {
      const previous: Option.Option<Measurement> = Option.fromNullishOr(baseline.modules.get(id))
      const next: Option.Option<Measurement> = Option.fromNullishOr(current.modules.get(id))
      if (Option.isNone(next)) {
        if (!removed.has(id)) failures.push(`${id}: 当前测量缺少模块`)
        continue
      }
      TestMetrics.compareModule(
        id,
        next.value,
        previous,
        record,
        coverageOnly,
        failures.push.bind(failures),
      )
    }
    return failures
  }

  /**
   * @anchor phase-three-metrics
   * @throws {Failure<"test-metrics", { file: string; }>} 变异报告超出范围、源码已变化或尚未完成。
   */
  private static checkMutationInputs(
    repositoryFullPath: string,
    mutation: MutationTestResult,
    files: readonly string[],
  ): void {
    for (const [file, result] of EffectRecord.toEntries(mutation.files)) {
      if (!files.includes(file))
        throw new Failure('test-metrics', `变异报告超出范围: ${file}`, { file })
      if (result.source !== readFileSync(join(repositoryFullPath, file), 'utf8'))
        throw new Failure('test-metrics', `变异报告源码已变化: ${file}`, { file })
      if (result.mutants.some((mutant: MutantResult): boolean => mutant.status === 'Pending'))
        throw new Failure('test-metrics', `变异报告尚未完成: ${file}`, { file })
    }
    const tests: Option.Option<TestFileDefinitionDictionary> = Option.fromNullishOr(
      mutation.testFiles,
    )
    if (Option.isSome(tests))
      for (const [file, result] of EffectRecord.toEntries(tests.value))
        if (result.source !== readFileSync(join(repositoryFullPath, file), 'utf8'))
          throw new Failure('test-metrics', `变异报告测试已变化: ${file}`, { file })
  }

  private static measureModules(
    model: ArchitectureSnapshot['model'],
    files: readonly string[],
    normalized: ReadonlyMap<string, CoverageSummaryData>,
    mutation: Option.Option<MutationTestResult>,
  ): ReadonlyMap<string, Measurement> {
    const modules: Map<string, Measurement> = new Map()
    for (const element of WorkspaceFiles.scope(model)) {
      const moduleFiles: readonly string[] = files.filter((file: string): boolean =>
        element.files.some((pattern: string): boolean => ArchitectureFiles.matches(file, pattern)),
      )
      if (TestMetrics.isTodo(model, element)) {
        modules.set(element.id, { coverage: Option.none(), mutation: Option.none() })
        continue
      }
      if (moduleFiles.length === 0) continue
      const summary: CoverageSummary = createCoverageSummary()
      const mutants: Map<string, FileResult> = new Map()
      for (const file of moduleFiles) {
        summary.merge(
          createCoverageSummary(Option.getOrThrow(Option.fromNullishOr(normalized.get(file)))),
        )
        const result: Option.Option<FileResult> = Option.flatMap(
          mutation,
          (report: MutationTestResult): Option.Option<FileResult> =>
            EffectRecord.get<string, FileResult>(report.files, file),
        )
        if (Option.isSome(result)) mutants.set(file, result.value)
      }
      const score: number = calculateMetrics(Object.fromEntries(mutants)).metrics.mutationScore
      modules.set(element.id, {
        coverage: Option.some(
          TestMetrics.coverageValue.parse({
            lines: summary.lines.pct,
            statements: summary.statements.pct,
            functions: summary.functions.pct,
            branches: summary.branches.pct,
          }),
        ),
        mutation: Number.isNaN(score) ? Option.none() : Option.some(score),
      })
    }
    return modules
  }

  /**
   * @throws {Failure<"test-metrics", { id: string; }>} floorOpen 要求完成 TODO 后登记实测基线。
   * @throws {Failure<"test-metrics", { file: string; }>} 覆盖率报告必须唯一包含源码。
   * @throws {Failure<"test-metrics", {}>} 变异报告为空或范围与现役源码不一致。
   */
  public static measure(
    repositoryFullPath: string,
    { model, files: workspaceFiles }: ArchitectureSnapshot,
    coverageOnly: boolean = false,
  ): Baseline {
    for (const element of model.elements)
      if (element.floorOpen && TestMetrics.isTodo(model, element))
        throw new Failure('test-metrics', `${element.id}: floorOpen 要求完成 TODO 后登记实测基线`, {
          id: element.id,
        })
    const coverage: Record<string, CoverageSummaryData> = TestMetrics.coverageSchema.parse(
      JSON.parse(
        readFileSync(
          join(repositoryFullPath, '_build/testing/coverage/coverage-summary.json'),
          'utf8',
        ),
      ),
    )
    const files: readonly string[] = TestMetrics.measuredFiles(model, workspaceFiles)
    const mutation: Option.Option<MutationTestResult> = coverageOnly
      ? Option.none()
      : Option.some(TestMetrics.readMutation(repositoryFullPath, files))
    const normalized: Map<string, CoverageSummaryData> = new Map()
    for (const file of files) {
      const matches: [string, CoverageSummaryData][] = EffectRecord.toEntries(coverage).filter(
        ([name]: [string, CoverageSummaryData]): boolean =>
          name.replaceAll('\\', '/').endsWith('/' + file),
      )
      if (matches.length !== 1)
        throw new Failure('test-metrics', `覆盖率报告必须唯一包含源码: ${file}`, { file })
      normalized.set(file, Option.getOrThrow(Option.fromNullishOr(matches[0]))[1])
    }
    return {
      schemaVersion: 1,
      modules: TestMetrics.measureModules(model, files, normalized, mutation),
    }
  }

  /**
   * @throws {Failure<"test-metrics", {}>} 变异报告为空或范围与现役源码不一致。
   * @throws {Failure<"test-metrics", { file: string; }>} 变异报告输入与源码不一致。
   */
  private static readMutation(
    repositoryFullPath: string,
    files: readonly string[],
  ): MutationTestResult {
    const mutation: MutationTestResult = TestMetrics.mutationSchema.parse(
      JSON.parse(
        readFileSync(join(repositoryFullPath, '_build/testing/mutation/mutation.json'), 'utf8'),
      ),
    )
    if (EffectRecord.size(mutation.files) === 0)
      throw new Failure('test-metrics', '变异报告为空', {})
    const config: MutationConfiguration = z
      .object({ mutate: z.array(z.string()) })
      .parse(mutation.config)
    if (
      files.length !== config.mutate.length ||
      files.some((file: string): boolean => !config.mutate.includes(file))
    )
      throw new Failure('test-metrics', '变异报告范围与现役源码不一致', {})
    TestMetrics.checkMutationInputs(repositoryFullPath, mutation, files)
    return mutation
  }

  /**
   * @anchor phase-three-record
   * @throws {Failure<"test-metrics", {}>} metrics 只接受 check、record 或 coverage。
   * @throws {CommandDiagnosticsFailure} 指标比较失败。
   * @throws {Failure<string, object>} 指标检查失败。
   */
  public static async run(repositoryFullPath: string, args: readonly string[]): Promise<number> {
    const parsed: ReturnType<typeof parseArgs> = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: { base: { type: 'string' } },
    })
    const action: string = z
      .enum(['check', 'record', 'coverage'])
      .parse(parsed.positionals.length === 0 ? 'check' : parsed.positionals[0])
    if (parsed.positionals.length > 1)
      throw new Failure('test-metrics', 'metrics 只接受 check、record 或 coverage', {})
    const coverageOnly: boolean = action === 'coverage'
    const revision: string = z.string().min(1).default('HEAD').parse(parsed.values.base)
    if (Option.isSome(Option.fromUndefinedOr(parsed.values.base)))
      Git.run(repositoryFullPath, ['rev-parse', '--verify', revision + '^{commit}'])
    const workspace: ArchitectureSnapshot = await ArchitectureProject.load(
      repositoryFullPath,
      Option.none(),
    )
    const current: Baseline = TestMetrics.measure(repositoryFullPath, workspace, coverageOnly)
    const committed: Option.Option<Baseline> = Git.succeeds(repositoryFullPath, [
      'cat-file',
      '-e',
      revision + ':' + TestMetrics.baselineRelativePath,
    ])
      ? Option.some(
          TestMetrics.baselineSchema.parse(
            JSON.parse(
              Git.treeFile(repositoryFullPath, revision, TestMetrics.baselineRelativePath),
            ),
          ),
        )
      : Option.none()
    const removed: ReadonlySet<string> = new Set(
      Option.isSome(committed)
        ? [...committed.value.modules.keys()].filter(
            (id: string): boolean =>
              !workspace.model.elements.some(
                (element: ArchitectureElement): boolean => element.id === id,
              ),
          )
        : [],
    )
    const failures: string[] = Option.isSome(committed)
      ? [...TestMetrics.compare(current, committed.value, true, removed, coverageOnly)]
      : []
    if (action !== 'record') {
      const baseline: Baseline = TestMetrics.baselineSchema.parse(
        JSON.parse(
          readFileSync(join(repositoryFullPath, TestMetrics.baselineRelativePath), 'utf8'),
        ),
      )
      failures.push(...TestMetrics.compare(current, baseline, false, new Set(), coverageOnly))
      if (Option.isSome(committed))
        failures.push(
          ...TestMetrics.compare(baseline, committed.value, true, removed, coverageOnly),
        )
    }
    if (failures.length > 0)
      throw new CommandDiagnosticsFailure('test-metrics-diagnostics', failures)
    if (action === 'record')
      await writeFileAtomic(
        join(repositoryFullPath, TestMetrics.baselineRelativePath),
        JSON.stringify(
          {
            ...current,
            modules: Object.fromEntries(
              [...current.modules].map(([id, value]: [string, Measurement]): [string, object] => [
                id,
                {
                  coverage: Option.getOrNull(value.coverage),
                  mutation: Option.getOrNull(value.mutation),
                },
              ]),
            ),
          },
          null,
          2,
        ) + '\n',
      )
    process.stdout.write(`测试指标 ${action}: ${String(current.modules.size)} 个模块\n`)
    return 0
  }
}
