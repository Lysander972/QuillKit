import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Option, Record as EffectRecord } from 'effect'
import ts from 'typescript'
import { z, type ZodSafeParseResult } from 'zod'
import { getFileInfo } from 'prettier'
import { parsers as markdownParsers } from 'prettier/plugins/markdown'
import { parse as parseYaml } from 'yaml'
import { parse as parseToml } from 'smol-toml'
import { DOMParser, onErrorStopParsing } from '@xmldom/xmldom'
import type { Document, Node } from '@xmldom/xmldom'
import { parseShell } from '@yarnpkg/parsers'
import type {
  Argument,
  ArgumentSegment,
  CommandChain,
  CommandLine,
  ShellLine,
} from '@yarnpkg/parsers'
import { ArchitectureFiles } from '../../governance/architecture/architecture-files.ts'
import { BackgroundScripts } from '../../governance/boundaries/background-scripts.ts'
import { TypeScriptProjectConfiguration } from '../../governance/source/TypeScriptPrograms.ts'
import { LintFixtureProject } from '../../governance/boundaries/resource-boundary.ts'
import { StructuralRules } from '../../governance/coding/eslint/StructuralRules.ts'
import { CodebaseConfiguration } from '../../governance/coding/eslint/CodebaseConfiguration.ts'
import { WorkspaceFiles } from '../workspace/WorkspaceFiles.ts'
import { FormatCommand } from '../format/FormatCommand.ts'
import type {
  ArchitectureDeclarations,
  ArchitectureElement,
} from '../../governance/architecture/derive-rules.ts'
import type { ReadonlyDeep } from 'type-fest'

/** @anchor configuration-model */
interface PackageEngines {
  readonly node: string
  readonly pnpm: string
}

interface PackageManifest {
  readonly packageManager: string
  readonly engines: PackageEngines
  readonly scripts: Readonly<Record<string, string>>
  readonly devDependencies: Readonly<Record<string, string>>
}

interface PnpmWorkspaceConfiguration {
  readonly nodeLinker: string
  readonly dedupeDirectDeps: boolean
  readonly verifyDepsBeforeRun: string
  readonly shellEmulator: boolean
  readonly pmOnFail: string
}

interface MiseDownload {
  readonly version: string
  readonly url: string
}

interface MiseNodeSettings {
  readonly mirror_url: string
}

interface MiseSettings {
  readonly exec_auto_install: boolean
  readonly node: MiseNodeSettings
}

interface MiseTools {
  readonly node: string
  readonly 'npm:pnpm': string
  readonly 'http:uv': MiseDownload
}

interface MiseTask<T> {
  readonly run: T
}

interface MiseReportTools {
  readonly java: string
  readonly 'http:code-maat': MiseDownload
}

interface MiseReportTask extends MiseTask<string> {
  readonly tools: MiseReportTools
}

interface MiseTasks {
  readonly prepare: MiseTask<string>
  readonly 'prepare:mutation:sandbox': MiseTask<readonly string[]>
  readonly 'report:maintainability': MiseReportTask
}

interface MiseConfiguration {
  readonly settings: MiseSettings
  readonly env: Readonly<Record<string, string>>
  readonly tools: MiseTools
  readonly tasks: MiseTasks
}

/** @anchor configuration-model */
interface StandardConfiguration {
  readonly testProjects: readonly VitestProject[]
  readonly testExclude: readonly string[]
  readonly knipEntry: readonly string[]
  readonly knipProject: readonly string[]
  readonly eslintFiles: readonly string[]
}

/** @anchor configuration-model */
interface VitestProject {
  readonly name: string
  readonly include: readonly string[]
  readonly exclude: readonly string[]
}

/** @anchor configuration-model */
interface VitestProjectConfiguration {
  readonly test: VitestProject
}

/** @anchor configuration-model */
interface VitestTestConfiguration {
  readonly projects: readonly VitestProjectConfiguration[]
  readonly exclude: readonly string[]
  readonly pool: 'threads'
  readonly maxWorkers: number
  readonly isolate: true
  readonly fileParallelism: true
}

/** @anchor configuration-model */
interface VitestConfiguration {
  readonly test: VitestTestConfiguration
}
/** @anchor configuration-model */
interface KnipWorkspaceConfiguration {
  readonly entry: readonly string[]
  readonly project: readonly string[]
}

/** @anchor configuration-model */
interface KnipConfiguration {
  readonly workspaces: ReadonlyMap<string, KnipWorkspaceConfiguration>
}

/** @anchor configuration-model */
interface VitestModule {
  readonly default: VitestConfiguration
}

/** @anchor configuration-model */
interface EslintConfiguration {
  readonly files: Option.Option<readonly string[]>
}

/** @anchor configuration-model */
interface MarkdownParseOptions {
  readonly locStart: (node: object) => number
  readonly locEnd: (node: object) => number
  readonly originalText: string
}

/** @anchor configuration-model */
interface MarkdownParser {
  readonly parse: (
    text: string,
    options: MarkdownParseOptions,
  ) => ReturnType<typeof markdownParsers.markdown.parse>
  readonly locStart: (node: object) => number
  readonly locEnd: (node: object) => number
}

/** @anchor configuration-model */
interface WorkflowStep {
  readonly run: Option.Option<string>
  readonly uses: Option.Option<string>
}

interface WorkflowJob {
  readonly steps: Option.Option<readonly WorkflowStep[]>
}

interface WorkflowDocument {
  readonly jobs: Readonly<Record<string, WorkflowJob>>
}

interface PackageDependencies {
  readonly dependencies: Option.Option<Readonly<Record<string, string>>>
  readonly devDependencies: Option.Option<Readonly<Record<string, string>>>
}

interface GlossaryTerm {
  readonly group: string
  readonly zh: string
  readonly en: string
  readonly abbreviation: Option.Option<string>
  readonly description: string
}

interface GlossaryDocument {
  readonly terms: readonly GlossaryTerm[]
}

interface MarkdownNode {
  readonly type: string
  readonly value: Option.Option<string>
  readonly children: Option.Option<readonly MarkdownNode[]>
}

interface JsonSchemaReference {
  readonly $schema: Option.Option<string>
}

/** @anchor configuration-model */
export class CheckConfiguration {
  private static readonly pnpmNodeOptions: string =
    '--require="{{ config_root | replace(from="\\\\", to="/") }}/tools/pnpm-windows-process.mjs" {{ get_env(name="NODE_OPTIONS", default="") }}'
  public static readonly packageManifestSchema: z.ZodType<PackageManifest> = z.object({
    packageManager: z.string(),
    engines: z.object({ node: z.string(), pnpm: z.string() }),
    scripts: z.record(z.string(), z.string()),
    devDependencies: z.record(z.string(), z.string()),
  })

  private static readonly javascriptTarget: string = 'ES2022'
  private static readonly nodeBundleTarget: string = 'node20'
  private static readonly javascriptEmitTargets: ReadonlySet<string> = new Set([
    'ES2022',
    'es2022',
    'node20',
  ])
  private static readonly javascriptConsumers: readonly string[] = [
    'tools/cli/packaging/NodeBundles.ts',
    'src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts',
    'src/frontend/ui/vite.config.mjs',
    'src/preview/site/vite.config.mjs',
    'vitest.config.mjs',
    'src/preview/storybook/main.ts',
  ]

  private static readonly workspaceEnvironmentHooks: ReadonlyMap<string, string> = new Map([
    // jscpd:ignore-start — 不同 Git 生命周期各自校验登记的启动命令。
    ['post-checkout', 'sh tools/git-hooks/workspace-prepare'],
    ['post-merge', 'sh tools/git-hooks/workspace-prepare'],
    ['post-rewrite', 'sh tools/git-hooks/workspace-prepare </dev/null'],
    ['pre-rebase', 'sh tools/git-hooks/workspace-prepare'],
    ['pre-commit', 'exec node tools/workspace.mjs run check:commit'],
    ['pre-merge-commit', 'exec node tools/workspace.mjs run check:commit'],
    // jscpd:ignore-end
  ])

  private static readonly workspaceEnvironmentPipeline: readonly (readonly string[])[] = [
    ['set', '-e'],
    ['exec', 'node', 'tools/workspace.mjs', 'run', 'prepare:requirements'],
  ]

  private static readonly scripts: ReadonlyMap<string, string> = new Map([
    ['prepare', 'node tools/workspace.mjs exec -- pnpm run workspace:install'],
    ['workspace:install', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts install'],
    ['requirements:prepare', 'node tools/workspace.mjs exec -- pnpm run requirements prepare'],
    ['check:format', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts format-check'],
    ['format', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts format'],
    [
      'check:lint',
      'node tools/workspace.mjs exec -- pnpm run check:test-evidence && NODE_OPTIONS="$' +
        '{NODE_OPTIONS:-} --max-old-space-size=$' +
        '{TOOLKIT_LOCAL_CI_HEAP_MIB:-3072}" TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts check:lint && node tools/workspace.mjs exec -- pnpm run check:duplication',
    ],
    [
      'check:types',
      'NODE_OPTIONS="$' +
        '{NODE_OPTIONS:-} --max-old-space-size=$' +
        '{TOOLKIT_LOCAL_CI_HEAP_MIB:-2560}" TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts check:types',
    ],
    [
      'check:typed',
      'node tools/workspace.mjs exec -- pnpm run check:test-evidence && node tools/workspace.mjs exec -- pnpm run check:duplication && NODE_OPTIONS="$' +
        '{NODE_OPTIONS:-} --max-old-space-size=$' +
        '{TOOLKIT_LOCAL_CI_HEAP_MIB:-3072}" TSX_DISABLE_CACHE=1 node --optimize-for-size --import=tsx tools/cli/main.ts check:typed',
    ],
    [
      'check:test-evidence',
      'uv run --locked --project requirements --managed-python --group test-evidence semgrep scan --error --strict --metrics=off --disable-version-check --disable-nosem --no-git-ignore --project-root test/modules --config tools/governance/coding/eslint/test-evidence.yml test/modules',
    ],
    [
      'test:semgrep',
      'uv run --locked --project requirements --managed-python --group test-evidence semgrep scan --metrics=off --disable-version-check --test --config tools/governance/coding/eslint/test-evidence.yml test/data/semgrep/test-evidence.js',
    ],
    [
      'check:dead-code',
      'JITI_FS_CACHE=false TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts check:dead-code --config tools/governance/source/knip.json',
    ],
    ['check:ci', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts check:ci'],
    ['check:ci:local', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts check:ci:local'],
    [
      'test',
      'node tools/workspace.mjs run --silent build:test-artifacts && TSX_DISABLE_CACHE=1 node ./node_modules/vitest/vitest.mjs run --configLoader native',
    ],
    [
      'test:coverage',
      'node tools/workspace.mjs run --silent build:test-artifacts && TSX_DISABLE_CACHE=1 node ./node_modules/vitest/vitest.mjs run --configLoader native --coverage',
    ],
    ['check:metrics', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts metrics'],
    ['check', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts check'],
    ['check:commit', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts commit-check'],
    [
      'gitnexus:analyze',
      'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus analyze',
    ],
    ['gitnexus:status', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus status'],
    ['gitnexus:doctor', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus doctor'],
    ['gitnexus:query', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus query'],
    [
      'gitnexus:context',
      'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus context',
    ],
    ['gitnexus:impact', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus impact'],
    [
      'gitnexus:changes',
      'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus changes',
    ],
    ['gitnexus:cycles', 'TSX_DISABLE_CACHE=1 node --import=tsx tools/cli/main.ts gitnexus cycles'],
  ])

  private constructor() {}

  /**
   * @anchor configuration-model
   * @throws {Failure<"configuration-hooks", { source: string; }>} hook 命令不符合合同。
   * @throws {Failure<string, object>} 配置检查失败。
   */
  public static async run(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    workspaceFiles: readonly string[],
    report: (violation: string) => void = (violation: string): void => {
      process.stderr.write(violation + '\n')
    },
  ): Promise<number> {
    const violations: string[] = []
    violations.push(...CheckConfiguration.glossary(repositoryFullPath))
    const allTypeScript: readonly string[] = WorkspaceFiles.domainTypeScript(model, workspaceFiles)
    const testTypeScript: readonly string[] = WorkspaceFiles.testTypeScript(model, workspaceFiles)
    const configurationJavaScript: readonly string[] = WorkspaceFiles.select(
      ['*.mjs', 'tools/**/*.mjs', 'src/**/*.mjs', 'test/*.mjs'],
      workspaceFiles,
    )
    const jsonFiles: readonly string[] = CheckConfiguration.sorted([
      ...workspaceFiles.filter(
        (relativePath: string): boolean =>
          relativePath.endsWith('.json') &&
          (relativePath.startsWith('src/') ||
            relativePath.startsWith('res/') ||
            dirname(relativePath) === '.'),
      ),
      ...WorkspaceFiles.select(['tools/**/*.json'], workspaceFiles),
    ])
    const yamlFiles: readonly string[] = WorkspaceFiles.select(
      ['.github/**/*.yml', 'pnpm-workspace.yaml', 'res/QuillKit/agents/*.yaml'],
      workspaceFiles,
    )
    const htmlFiles: readonly string[] = WorkspaceFiles.select(['src/**/*.html'], workspaceFiles)
    const cssFiles: readonly string[] = WorkspaceFiles.select(['res/**/*.css'], workspaceFiles)
    const prettierCandidates: readonly string[] = CheckConfiguration.sorted([
      ...allTypeScript,
      ...configurationJavaScript,
      ...jsonFiles,
      ...yamlFiles,
      ...htmlFiles,
      ...cssFiles,
      ...WorkspaceFiles.select(['README.md', '.github/**/*.md'], workspaceFiles),
    ])
    const prettierFiles: string[] = []
    const ignoredFiles: Set<string> = new Set()
    const documentFiles: ReadonlySet<string> = new Set(
      WorkspaceFiles.select(
        model.elements
          .filter(
            (element: ReadonlyDeep<ArchitectureElement>): boolean => element.kind === 'document',
          )
          .flatMap(
            (element: ReadonlyDeep<ArchitectureElement>): readonly string[] => element.files,
          ),
        workspaceFiles,
      ),
    )
    for (const relativePath of prettierCandidates) {
      const info: Awaited<ReturnType<typeof getFileInfo>> = await getFileInfo(
        join(repositoryFullPath, relativePath),
        {
          ignorePath: join(repositoryFullPath, '.prettierignore'),
        },
      )
      if (info.ignored) {
        ignoredFiles.add(relativePath)
        if (!documentFiles.has(relativePath))
          violations.push(`Prettier: 非文档文件不得忽略: ${relativePath}`)
      } else prettierFiles.push(relativePath)
    }
    const lintFiles: readonly string[] = CheckConfiguration.sorted(allTypeScript)
    const packageManifest: PackageManifest = CheckConfiguration.packageManifestSchema.parse(
      JSON.parse(readFileSync(join(repositoryFullPath, 'package.json'), 'utf8')),
    )
    violations.push(...BackgroundScripts.check(packageManifest.scripts))
    const lintFixtureRelativePath: string = LintFixtureProject.relativePath
    if (workspaceFiles.includes(lintFixtureRelativePath)) {
      const fixture: string = readFileSync(
        join(repositoryFullPath, lintFixtureRelativePath),
        'utf8',
      )
      if (!LintFixtureProject.valid(fixture))
        violations.push(`${lintFixtureRelativePath}: 类型规则夹具仅允许一个源文件和标准库`)
    }
    violations.push(
      ...StructuralRules.checkBusinessWasmConfiguration(
        packageManifest.scripts,
        packageManifest.devDependencies,
      ),
    )
    for (const [name, expected] of CheckConfiguration.scripts)
      violations.push(...CheckConfiguration.script(packageManifest, name, expected))
    violations.push(
      ...(await CheckConfiguration.toolchain(packageManifest, repositoryFullPath, workspaceFiles)),
    )
    violations.push(...CheckConfiguration.workspaceHooks(repositoryFullPath))
    const tsConfig: ts.ParsedCommandLine = TypeScriptProjectConfiguration.read(repositoryFullPath)
    violations.push(
      ...CheckConfiguration.language(packageManifest, tsConfig, jsonFiles, repositoryFullPath),
    )
    violations.push(
      ...CheckConfiguration.patterns(
        'Prettier',
        FormatCommand.prettierPatterns,
        prettierFiles,
        workspaceFiles.filter((relativePath: string): boolean => !ignoredFiles.has(relativePath)),
      ),
    )
    violations.push(...CheckConfiguration.json(jsonFiles, repositoryFullPath))
    violations.push(
      ...CheckConfiguration.equal(
        'TypeScript',
        CheckConfiguration.relativeFiles(repositoryFullPath, tsConfig.fileNames),
        lintFiles,
      ),
    )
    const standard: StandardConfiguration = await CheckConfiguration.modules(
      repositoryFullPath,
      CodebaseConfiguration.create(
        WorkspaceFiles.implementationTypeScript(model, workspaceFiles),
        testTypeScript,
        model.hashSites(),
      ),
    )
    const includedTestCandidate: (relativePath: string) => boolean = (
      relativePath: string,
    ): boolean =>
      !standard.testExclude.some((pattern: string): boolean =>
        ArchitectureFiles.matches(relativePath, pattern),
      )
    const configuredTestTypeScript: readonly string[] = testTypeScript.filter(includedTestCandidate)
    const declaredEntries: readonly string[] = CheckConfiguration.sorted(
      model.elements.flatMap(
        (element: ReadonlyDeep<ArchitectureElement>): readonly string[] => element.entries,
      ),
    )
    violations.push(
      ...CheckConfiguration.equal(
        '构建入口',
        declaredEntries.filter((relativePath: string): boolean =>
          allTypeScript.includes(relativePath),
        ),
        declaredEntries,
      ),
    )
    violations.push(
      ...CheckConfiguration.patterns('ESLint', standard.eslintFiles, lintFiles, lintFiles),
    )
    violations.push(
      ...CheckConfiguration.testProjectCoverage(
        standard.testProjects,
        configuredTestTypeScript,
        workspaceFiles.filter(includedTestCandidate),
      ),
    )
    violations.push(
      ...CheckConfiguration.patterns(
        'Knip entry',
        standard.knipEntry,
        CheckConfiguration.sorted([...configuredTestTypeScript, ...declaredEntries]),
        workspaceFiles,
      ),
    )
    violations.push(
      ...CheckConfiguration.patterns(
        'Knip project',
        standard.knipProject,
        allTypeScript,
        workspaceFiles,
      ),
    )
    for (const violation of violations) report(violation)
    return violations.length === 0 ? 0 : 1
  }

  /** @anchor configuration-model */
  private static testProjectCoverage(
    projects: readonly VitestProject[],
    expected: readonly string[],
    workspaceFiles: readonly string[],
  ): readonly string[] {
    const assignments: Map<string, string[]> = new Map()
    for (const project of projects) {
      const paths: readonly string[] = WorkspaceFiles.select(project.include, workspaceFiles)
      for (const relativePath of paths) {
        if (
          project.exclude.some((pattern: string): boolean =>
            ArchitectureFiles.matches(relativePath, pattern),
          )
        )
          continue
        const names: Option.Option<string[]> = Option.fromUndefinedOr(assignments.get(relativePath))
        if (Option.isSome(names)) names.value.push(project.name)
        else assignments.set(relativePath, [project.name])
      }
    }
    return [
      ...CheckConfiguration.equal(
        'Vitest',
        CheckConfiguration.sorted([...assignments.keys()]),
        expected,
      ),
      ...[...assignments].flatMap(([file, names]: [string, string[]]): readonly string[] =>
        names.length > 1 ? ['Vitest: ' + file + ' 同时属于 ' + names.join(', ')] : [],
      ),
    ]
  }

  /**
   * @anchor configuration-model
   * @module-path-exempt 读取受检仓库的 Vitest 配置，以校验该仓库实际使用的线程池和任务配置。
   * @fallback ESLint 配置项没有 files 时以 Option.none 表达无范围，不制造隐式路径。
   */
  private static async modules(
    repositoryFullPath: string,
    eslintConfig: ReturnType<typeof CodebaseConfiguration.create>,
  ): Promise<StandardConfiguration> {
    const vitestTestSchema: z.ZodType<VitestTestConfiguration> = z.object({
      exclude: z.array(z.string()).default([]),
      projects: z
        .array(
          z.object({
            test: z.object({
              name: z.string().min(1),
              include: z.array(z.string()),
              exclude: z.array(z.string()).default([]),
            }),
          }),
        )
        .min(1),
      pool: z.literal('threads'),
      maxWorkers: z.int().positive(),
      fileParallelism: z.literal(true),
      isolate: z.literal(true),
    })
    const vitestSchema: z.ZodType<VitestConfiguration> = z.object({
      test: vitestTestSchema,
    })
    const knipWorkspaceSchema: z.ZodType<KnipWorkspaceConfiguration> = z.object({
      entry: z.array(z.string()),
      project: z.array(z.string()),
    })
    const knipSchema: z.ZodType<KnipConfiguration> = z.object({
      workspaces: z
        .record(z.string(), knipWorkspaceSchema)
        .transform(
          (
            entries: Record<string, KnipWorkspaceConfiguration>,
          ): ReadonlyMap<string, KnipWorkspaceConfiguration> =>
            new Map(EffectRecord.toEntries(entries)),
        ),
    })
    const eslintEntrySchema: z.ZodType<EslintConfiguration> = z.object({
      files: z.array(z.string()).optional().transform(Option.fromNullishOr),
    })
    const eslintSchema: z.ZodType<readonly EslintConfiguration[]> = z.array(eslintEntrySchema)
    const moduleSchema: z.ZodType<VitestModule> = z.object({ default: vitestSchema })
    const vitestConfig: VitestConfiguration = moduleSchema.parse(
      await import(pathToFileURL(join(repositoryFullPath, 'vitest.config.mjs')).href),
    ).default
    // @non-manual-path 直接读取受检工作区的显式 Knip 配置入口。
    const knipConfig: KnipConfiguration = knipSchema.parse(
      JSON.parse(
        readFileSync(join(repositoryFullPath, 'tools/governance/source/knip.json'), 'utf8'),
      ),
    )
    const eslintFiles: readonly string[] = eslintSchema
      .parse(eslintConfig)
      .flatMap((configuration: EslintConfiguration): readonly string[] =>
        Option.match(configuration.files, {
          onSome: (files: readonly string[]): readonly string[] => files,
          onNone: (): readonly string[] => [],
        }),
      )
    const knipEntries: string[] = []
    const knipProjects: string[] = []
    for (const [workspace, configuration] of knipConfig.workspaces) {
      const prefix: string = workspace === '.' ? '' : workspace + '/'
      knipEntries.push(...configuration.entry.map((pattern: string): string => prefix + pattern))
      knipProjects.push(...configuration.project.map((pattern: string): string => prefix + pattern))
    }
    return {
      testProjects: vitestConfig.test.projects.map(
        (project: VitestProjectConfiguration): VitestProject => project.test,
      ),
      testExclude: vitestConfig.test.exclude,
      knipEntry: knipEntries,
      knipProject: knipProjects,
      eslintFiles,
    }
  }

  /** @anchor configuration-model */
  private static patterns(
    name: string,
    patterns: readonly string[],
    expected: readonly string[],
    candidates: readonly string[],
  ): string[] {
    const actual: ReadonlySet<string> = new Set(
      candidates.filter((relativePath: string): boolean =>
        patterns.some((pattern: string): boolean =>
          ArchitectureFiles.matches(relativePath, pattern),
        ),
      ),
    )
    const targets: ReadonlySet<string> = new Set(expected)
    const missing: string[] = [...targets]
      .filter((item: string): boolean => !actual.has(item))
      .sort()
    const extra: string[] = [...actual].filter((item: string): boolean => !targets.has(item)).sort()
    return missing.length === 0 && extra.length === 0
      ? []
      : [`${name}: 配置范围与架构模型不一致；缺少=${missing.join('|')}；多出=${extra.join('|')}`]
  }

  /** @anchor configuration-model */
  public static glossary(
    repositoryFullPath: string,
    documentFullPaths: readonly string[] = [],
  ): readonly string[] {
    const nonempty: z.ZodString = z.string().min(1)
    const termSchema: z.ZodType<GlossaryTerm> = z
      .object({
        group: nonempty,
        zh: nonempty,
        en: nonempty,
        abbreviation: nonempty.optional().transform(Option.fromUndefinedOr),
        description: nonempty,
      })
      .strict()
    const documentSchema: z.ZodType<GlossaryDocument> = z
      .object({ terms: z.array(termSchema).min(1) })
      .strict()
    const parsed: ZodSafeParseResult<GlossaryDocument> = documentSchema.safeParse(
      parseToml(readFileSync(join(repositoryFullPath, 'GLOSSARY.toml'), 'utf8')),
    )
    if (!parsed.success) return ['GLOSSARY.toml: ' + parsed.error.message]
    const document: GlossaryDocument = parsed.data
    const names: Map<string, number> = new Map()
    const violations: string[] = []
    for (const [index, term] of document.terms.entries()) {
      const namesInTerm: readonly string[] = Option.match(term.abbreviation, {
        onSome: (value: string): readonly string[] => [term.zh, term.en, value],
        onNone: (): readonly string[] => [term.zh, term.en],
      })
      for (const name of namesInTerm) {
        const previous: Option.Option<number> = Option.fromUndefinedOr(names.get(name))
        if (Option.isSome(previous) && previous.value !== index)
          violations.push('GLOSSARY.toml: 术语名称重复：' + name)
        names.set(name, index)
      }
    }
    violations.push(
      ...CheckConfiguration.glossaryReferences(new Set(names.keys()), documentFullPaths),
    )
    return violations
  }

  private static readonly glossaryTextSchema: z.ZodString = z.string()

  /** @format-exempt 从 DOM 正文识别单行方括号术语标记，文档与代码结构由成熟解析器处理。 */
  private static glossaryReferences(
    names: ReadonlySet<string>,
    documentFullPaths: readonly string[],
  ): readonly string[] {
    const violations: string[] = []
    for (const documentFullPath of documentFullPaths) {
      const html: Document = new DOMParser({ onError: onErrorStopParsing }).parseFromString(
        readFileSync(documentFullPath, 'utf8'),
        'text/html',
      )
      // Sphinx-Needs 元数据包含源码投影，方括号术语标记属于作者正文。
      for (const metadata of Array.from(html.getElementsByTagName('span')))
        if (metadata.getAttribute('class') === 'needs_data') metadata.textContent = ''
      for (const body of Array.from(html.getElementsByTagName('body'))) {
        const text: string = CheckConfiguration.glossaryText(body)
        const references: IterableIterator<RegExpMatchArray> = text.matchAll(/\[([^\[\]\n]+)\]/gu)
        for (const reference of references) {
          const name: string = CheckConfiguration.glossaryTextSchema.parse(reference[1])
          if (!names.has(name))
            violations.push(documentFullPath + ': 未登记的术语引用 [' + name + ']')
        }
      }
    }
    return violations
  }

  private static glossaryText(node: Node): string {
    if (node.nodeName === 'code' || node.nodeName === 'pre' || node.nodeName === 'samp') return ''
    if (node.nodeType === node.TEXT_NODE)
      return CheckConfiguration.glossaryTextSchema.parse(node.nodeValue)
    return Array.from(node.childNodes)
      .map((child: Node): string => CheckConfiguration.glossaryText(child))
      .join('')
  }

  private static script(manifest: PackageManifest, name: string, expected: string): string[] {
    const violations: string[] = []
    if (EffectRecord.get(manifest.scripts, name).pipe(Option.getOrUndefined) !== expected) {
      violations.push(`${name}: 必须使用标准范围声明 ${expected}`)
    }
    return violations
  }

  /** @anchor configuration-model */
  private static checkTypeScriptVersions(
    jsonFiles: readonly string[],
    repositoryFullPath: string,
    declared: string,
    appendViolations: (value: string) => void,
  ): void {
    const packageSchema: z.ZodType<PackageDependencies> = z.object({
      dependencies: z.record(z.string(), z.string()).optional().transform(Option.fromNullishOr),
      devDependencies: z.record(z.string(), z.string()).optional().transform(Option.fromNullishOr),
    })
    for (const relativePath of jsonFiles.filter(
      (path: string): boolean =>
        path === 'package.json' || (path.startsWith('src/') && path.endsWith('/package.json')),
    )) {
      const parsed: ZodSafeParseResult<PackageDependencies> = packageSchema.safeParse(
        JSON.parse(readFileSync(join(repositoryFullPath, relativePath), 'utf8')),
      )
      if (!parsed.success) continue
      const fields: readonly [
        Option.Option<Readonly<Record<string, string>>>,
        Option.Option<Readonly<Record<string, string>>>,
      ] = [parsed.data.dependencies, parsed.data.devDependencies]
      for (const field of fields) {
        const version: Option.Option<string> = Option.flatMap(
          field,
          (dependencies: Readonly<Record<string, string>>): Option.Option<string> =>
            Option.fromUndefinedOr(dependencies.typescript),
        )
        if (Option.isSome(version) && version.value !== declared)
          appendViolations(`${relativePath}: typescript 必须是 ${declared}`)
      }
    }
  }

  private static language(
    manifest: PackageManifest,
    tsConfig: ts.ParsedCommandLine,
    jsonFiles: readonly string[],
    repositoryFullPath: string,
  ): readonly string[] {
    const violations: string[] = []
    const typescriptVersion: Option.Option<string> = Option.fromUndefinedOr(
      manifest.devDependencies.typescript,
    )
    if (
      Option.isNone(typescriptVersion) ||
      !CheckConfiguration.stableVersion(typescriptVersion.value)
    )
      violations.push('package.json: TypeScript 必须使用精确版本')
    else
      CheckConfiguration.checkTypeScriptVersions(
        jsonFiles,
        repositoryFullPath,
        typescriptVersion.value,
        violations.push.bind(violations),
      )
    if (tsConfig.options.target !== ts.ScriptTarget.ES2022)
      violations.push(
        `tsconfig.json compilerOptions.target 必须是 ${CheckConfiguration.javascriptTarget}`,
      )
    for (const relativePath of CheckConfiguration.javascriptConsumers) {
      const fullPath: string = join(repositoryFullPath, relativePath)
      if (!existsSync(fullPath)) continue
      const source: ts.SourceFile = ts.createSourceFile(
        relativePath,
        readFileSync(fullPath, 'utf8'),
        ts.ScriptTarget.ES2022,
        true,
        relativePath.endsWith('.mjs') ? ts.ScriptKind.JS : ts.ScriptKind.TS,
      )
      const declared: string[] = []
      const visit: (node: ts.Node) => void = (node: ts.Node): void => {
        if (
          ts.isPropertyAssignment(node) &&
          ((ts.isIdentifier(node.name) && node.name.text === 'target') ||
            (ts.isStringLiteral(node.name) && node.name.text === 'target')) &&
          ts.isStringLiteral(node.initializer)
        )
          declared.push(node.initializer.text)
        ts.forEachChild(node, visit)
      }
      visit(source)
      if (declared.length === 0) violations.push(`${relativePath}: 必须声明编译产物 JS 目标`)
      for (const value of declared) {
        if (!CheckConfiguration.javascriptEmitTargets.has(value))
          violations.push(
            `${relativePath}: 编译产物 JS 目标必须是 ${CheckConfiguration.javascriptTarget} 或 ${CheckConfiguration.nodeBundleTarget}，实际=${value}`,
          )
      }
    }
    return violations
  }

  /** @anchor configuration-model */
  private static async toolchain(
    manifest: PackageManifest,
    repositoryFullPath: string,
    workspaceFiles: readonly string[],
  ): Promise<readonly string[]> {
    const violations: string[] = []

    const pnpmWorkspace: PnpmWorkspaceConfiguration = z
      .object({
        nodeLinker: z.string(),
        dedupeDirectDeps: z.boolean(),
        verifyDepsBeforeRun: z.string(),
        shellEmulator: z.boolean(),
        pmOnFail: z.string(),
      })
      .parse(parseYaml(readFileSync(join(repositoryFullPath, 'pnpm-workspace.yaml'), 'utf8')))
    if (pnpmWorkspace.nodeLinker !== 'hoisted')
      violations.push('pnpm-workspace.yaml: nodeLinker 必须为 hoisted，依赖安装提升到仓库根')
    if (!pnpmWorkspace.dedupeDirectDeps)
      violations.push(
        'pnpm-workspace.yaml: dedupeDirectDeps 必须为 true，根已有的直接依赖不得在成员包再链一份',
      )
    if (pnpmWorkspace.verifyDepsBeforeRun !== 'install')
      violations.push(
        'pnpm-workspace.yaml: verifyDepsBeforeRun 必须为 install，运行命令前由 pnpm 建立匹配依赖',
      )
    if (!pnpmWorkspace.shellEmulator)
      violations.push('pnpm-workspace.yaml: shellEmulator 必须为 true，根脚本由 pnpm 解析')
    if (pnpmWorkspace.pmOnFail !== 'error')
      violations.push('pnpm-workspace.yaml: pmOnFail 必须为 error，pnpm 版本漂移直接失败')
    if (!CheckConfiguration.stableVersion(manifest.engines.node))
      violations.push('package.json engines.node 必须使用精确 Node.js 版本')
    const pnpmVersion: string = manifest.packageManager.slice('pnpm@'.length)
    if (
      !manifest.packageManager.startsWith('pnpm@') ||
      !CheckConfiguration.stableVersion(pnpmVersion)
    )
      violations.push('packageManager 必须使用精确 pnpm 版本')
    else if (manifest.engines.pnpm !== pnpmVersion)
      violations.push('package.json engines.pnpm 必须与 packageManager 一致')
    violations.push(
      ...(await CheckConfiguration.commandFamily(repositoryFullPath, manifest, workspaceFiles)),
    )
    return violations
  }

  /** @format-exempt 校验外部工具版本配置中的单行 x.y.z 格式。 */
  private static stableVersion(value: string): boolean {
    return /^\d+\.\d+\.\d+$/u.test(value)
  }

  /** @anchor configuration-model */
  private static async commandFamily(
    repositoryFullPath: string,
    manifest: PackageManifest,
    workspaceFiles: readonly string[],
  ): Promise<readonly string[]> {
    const violations: string[] = []
    violations.push(...CheckConfiguration.miseConfiguration(repositoryFullPath, manifest))

    for (const [name, source] of EffectRecord.toEntries(manifest.scripts))
      violations.push(
        ...CheckConfiguration.entryCommands(`package.json scripts.${name}`, source, true),
      )
    for (const relativePath of CheckConfiguration.instructionFiles(
      repositoryFullPath,
      workspaceFiles,
    ))
      violations.push(
        ...(await CheckConfiguration.instructionCommands(repositoryFullPath, relativePath)),
      )
    for (const relativePath of WorkspaceFiles.select(['.github/workflows/*.yml'], workspaceFiles))
      if (existsSync(join(repositoryFullPath, relativePath)))
        violations.push(...CheckConfiguration.workflowCommands(repositoryFullPath, relativePath))
    return violations
  }

  /** @anchor configuration-model */
  private static miseConfiguration(
    repositoryFullPath: string,
    manifest: PackageManifest,
  ): readonly string[] {
    const source: string = readFileSync(join(repositoryFullPath, 'mise.toml'), 'utf8')
    const download: z.ZodType<MiseDownload> = z.object({
      version: z.string(),
      url: z.string().startsWith('https://'),
    })
    const config: MiseConfiguration = z
      .object({
        settings: z.object({
          exec_auto_install: z.boolean(),
          node: z.object({ mirror_url: z.string() }),
        }),
        env: z.record(z.string(), z.string()),
        tools: z.object({
          node: z.string(),
          'npm:pnpm': z.string(),
          'http:uv': download,
        }),
        tasks: z.object({
          prepare: z.object({ run: z.string() }),
          'prepare:mutation:sandbox': z.object({ run: z.array(z.string()) }),
          'report:maintainability': z.object({
            run: z.string(),
            tools: z.object({ java: z.string(), 'http:code-maat': download }),
          }),
        }),
      })
      .parse(parseToml(source))
    const violations: string[] = []
    const { 'npm:pnpm': pnpm }: MiseTools = config.tools
    const { 'prepare:mutation:sandbox': sandbox }: MiseTasks = config.tasks
    if (!config.settings.exec_auto_install)
      violations.push(
        'mise.toml: settings.exec_auto_install 必须为 true，运行命令前自动补齐受管工具',
      )
    if (config.tools.node !== manifest.engines.node || pnpm !== manifest.engines.pnpm)
      violations.push('mise.toml: Node.js、pnpm 版本必须与根 package.json 一致')
    if (!config.settings.node.mirror_url.startsWith('https://'))
      violations.push('mise.toml: settings.node.mirror_url 必须指定 HTTPS 来源')
    if (config.env.PATHEXT !== '.COM;.EXE;.BAT;.CMD')
      violations.push('mise.toml: PATHEXT 必须声明 Windows 原生程序与命令脚本扩展名')
    if (config.env.NODE_OPTIONS !== CheckConfiguration.pnpmNodeOptions)
      violations.push('mise.toml: NODE_OPTIONS 必须预加载 pnpm Windows 隐藏启动配置')
    const environment: ReadonlyMap<string, string> = new Map(EffectRecord.toEntries(config.env))
    for (const sourceName of [
      'NPM_CONFIG_REGISTRY',
      'UV_DEFAULT_INDEX',
      'UV_PYTHON_INSTALL_MIRROR',
      'PLAYWRIGHT_DOWNLOAD_HOST',
    ]) {
      const sourceUrl: Option.Option<string> = Option.fromUndefinedOr(environment.get(sourceName))
      if (
        !Option.exists(
          sourceUrl,
          (url: string): boolean => URL.canParse(url) && new URL(url).protocol === 'https:',
        )
      )
        violations.push(`mise.toml: ${sourceName} 必须指定 HTTPS 来源`)
    }
    if (
      config.tasks.prepare.run !==
      'node tools/workspace.mjs exec -- pnpm install --frozen-lockfile --prefer-offline --optimistic-repeat-install'
    )
      violations.push('mise.toml: prepare 必须冻结安装，并在依赖已就绪时短路')
    violations.push(
      ...CheckConfiguration.equal('mise.toml: 变异沙箱准备步骤', sandbox.run, [
        'git init --quiet',
        'node tools/workspace.mjs exec -- pnpm install --offline --frozen-lockfile --ignore-scripts',
        'node tools/workspace.mjs exec -- pnpm requirements:prepare',
        'node tools/workspace.mjs run build:test-artifacts',
      ]),
    )
    return violations
  }

  /** @anchor configuration-model */
  private static parallelEntry(command: readonly string[]): boolean {
    const offset: number = command[0] === 'exec' ? 1 : 0
    return (
      command.includes('corepack') ||
      (command[offset] === 'pnpm' &&
        command[offset + 1] === 'install' &&
        !command.includes('--offline')) ||
      (command[offset] === 'uv' && command[offset + 1] === 'sync') ||
      (command[offset] === 'playwright' && command[offset + 1]?.startsWith('install') === true)
    )
  }

  /** @anchor configuration-model */
  private static markdownParser(): MarkdownParser {
    const isFunction: Parameters<typeof z.custom>[0] = (
      value: Parameters<NonNullable<Parameters<typeof z.custom>[0]>>[0],
    ): boolean => typeof value === 'function'
    const markdownParserSchema: z.ZodType<MarkdownParser> = z.object({
      parse: z.custom<MarkdownParser['parse']>(isFunction),
      locStart: z.custom<MarkdownParser['locStart']>(isFunction),
      locEnd: z.custom<MarkdownParser['locEnd']>(isFunction),
    })
    return markdownParserSchema.parse(markdownParsers.markdown)
  }

  /** @anchor configuration-model */
  private static sourceLines(source: string): readonly string[] {
    return (
      source
        .split('\n')
        // eslint-disable-next-line no-restricted-properties -- Shell 行协议允许外围空白，解析前统一移除。
        .map((line: string): string => line.trim())
        .filter((line: string): boolean => line.length > 0 && !line.startsWith('#'))
    )
  }

  /** @anchor configuration-model */
  private static shellTexts(source: string): Option.Option<readonly string[]> {
    try {
      return Option.some(CheckConfiguration.shellLineTexts(parseShell(source)))
    } catch (error: unknown) {
      if (error instanceof Error) {
        return Option.none()
      } else {
        throw error
      }
    }
  }

  /** @anchor configuration-model */
  private static shellLineTexts(shell: ShellLine): readonly string[] {
    const texts: string[] = []
    for (const entry of shell) {
      let line: Option.Option<CommandLine> = Option.some(entry.command)
      while (Option.isSome(line)) {
        let chain: Option.Option<CommandChain> = Option.some(line.value.chain)
        while (Option.isSome(chain)) {
          texts.push(...CheckConfiguration.commandNodeTexts(chain.value))
          chain = Option.fromUndefinedOr(chain.value.then?.chain)
        }
        line = Option.fromUndefinedOr(line.value.then?.line)
      }
    }
    return texts
  }

  /** @anchor configuration-model */
  private static commandNodeTexts(command: CommandChain): readonly string[] {
    if (command.type === 'subshell') return CheckConfiguration.shellLineTexts(command.subshell)
    if (command.type === 'group') return CheckConfiguration.shellLineTexts(command.group)
    if (command.type === 'envs') return []
    return command.args.flatMap((argument: Argument): readonly string[] => {
      if (argument.type !== 'argument') return []
      return argument.segments.flatMap((segment: ArgumentSegment): readonly string[] =>
        segment.type === 'text' ? [segment.text] : [],
      )
    })
  }

  /** @anchor configuration-model */
  private static entryCommands(
    label: string,
    source: string,
    rejectUnparsed: boolean,
  ): readonly string[] {
    const violations: string[] = []
    for (const line of CheckConfiguration.sourceLines(source)) {
      const texts: Option.Option<readonly string[]> = CheckConfiguration.shellTexts(line)
      if (Option.isNone(texts)) {
        if (rejectUnparsed) violations.push(`${label}: 命令无法解析`)
        continue
      }
      if (CheckConfiguration.parallelEntry(texts.value))
        violations.push(`${label}: 禁止并列入口 ${texts.value.join(' ')}`)
    }
    return violations
  }

  /** @anchor configuration-model */
  private static instructionFiles(
    repositoryFullPath: string,
    workspaceFiles: readonly string[],
  ): readonly string[] {
    return CheckConfiguration.sorted(
      [
        'AGENTS.md',
        'README.md',
        ...WorkspaceFiles.select(['.agents/skills/*/SKILL.md'], workspaceFiles),
      ].filter((relativePath: string): boolean =>
        existsSync(join(repositoryFullPath, relativePath)),
      ),
    )
  }

  /** @anchor configuration-model */
  private static async instructionCommands(
    repositoryFullPath: string,
    relativePath: string,
  ): Promise<readonly string[]> {
    const text: string = readFileSync(join(repositoryFullPath, relativePath), 'utf8')
    const parser: MarkdownParser = CheckConfiguration.markdownParser()
    const violations: string[] = []
    const document: ZodSafeParseResult<MarkdownNode> = CheckConfiguration.markdownNode.safeParse(
      await parser.parse(text, {
        locStart: parser.locStart,
        locEnd: parser.locEnd,
        originalText: text,
      }),
    )
    if (!document.success) return []
    for (const snippet of CheckConfiguration.markdownCode(document.data))
      violations.push(...CheckConfiguration.entryCommands(relativePath, snippet, false))
    return violations
  }

  private static readonly markdownNode: z.ZodType<MarkdownNode> = z.object({
    type: z.string(),
    value: z.string().optional().transform(Option.fromNullishOr),
    children: z
      .array(z.lazy((): z.ZodType<MarkdownNode> => CheckConfiguration.markdownNode))
      .optional()
      .transform(Option.fromNullishOr),
  })

  /** @anchor configuration-model */
  private static markdownCode(node: MarkdownNode): readonly string[] {
    const snippets: string[] = []
    if ((node.type === 'inlineCode' || node.type === 'code') && Option.isSome(node.value))
      snippets.push(node.value.value)
    if (Option.isSome(node.children))
      snippets.push(
        ...node.children.value.flatMap((child: MarkdownNode): readonly string[] =>
          CheckConfiguration.markdownCode(child),
        ),
      )
    return snippets
  }

  /** @anchor configuration-model */
  private static workflowCommands(
    repositoryFullPath: string,
    relativePath: string,
  ): readonly string[] {
    const parsed: ZodSafeParseResult<WorkflowDocument> = z
      .object({
        jobs: z.record(
          z.string(),
          z.object({
            steps: z
              .array(
                z.object({
                  run: z.string().optional().transform(Option.fromNullishOr),
                  uses: z.string().optional().transform(Option.fromNullishOr),
                }),
              )
              .optional()
              .transform(Option.fromNullishOr),
          }),
        ),
      })
      .safeParse(parseYaml(readFileSync(join(repositoryFullPath, relativePath), 'utf8')))
    if (!parsed.success) return [`${relativePath}: 工作流无法解析`]
    const violations: string[] = []
    for (const job of new Map(EffectRecord.toEntries(parsed.data.jobs)).values()) {
      if (Option.isNone(job.steps)) continue
      for (const step of job.steps.value) {
        if (
          Option.exists(
            step.uses,
            (action: string): boolean =>
              action.startsWith('actions/setup-node@') ||
              action.startsWith('actions/setup-python@') ||
              action.startsWith('actions/setup-java@') ||
              action.startsWith('astral-sh/setup-uv@') ||
              action.startsWith('pnpm/action-setup@'),
          )
        )
          violations.push(`${relativePath}: 开发工具只能由 mise 装配`)
        if (Option.isNone(step.run)) continue
        violations.push(...CheckConfiguration.entryCommands(relativePath, step.run.value, true))
      }
    }
    return violations
  }

  /**
   * @anchor configuration-model
   * @throws {Failure<"configuration-hooks", { source: string; }>} hook 命令不符合合同。
   */
  private static workspaceHooks(repositoryFullPath: string): readonly string[] {
    const violations: string[] = []
    // @non-manual-path 校验 Git 固定钩子路径。
    const hooksFullPath: string = join(repositoryFullPath, 'tools/git-hooks')
    const pipelineRelativePath: string = 'tools/git-hooks/workspace-prepare'
    const pipeline: readonly (readonly string[])[] = CheckConfiguration.shellCommands(
      pipelineRelativePath,
      readFileSync(join(repositoryFullPath, pipelineRelativePath), 'utf8'),
    )
    violations.push(
      ...CheckConfiguration.equal(
        '工作区环境准备流水线',
        pipeline.map((command: readonly string[]): string => command.join(' ')),
        CheckConfiguration.workspaceEnvironmentPipeline.map((command: readonly string[]): string =>
          command.join(' '),
        ),
      ),
    )
    for (const [name, invocation] of CheckConfiguration.workspaceEnvironmentHooks) {
      const relativePath: string = 'tools/git-hooks/' + name
      const source: string = readFileSync(join(hooksFullPath, name), 'utf8')
      const sourceLines: readonly string[] = CheckConfiguration.sourceLines(source)
      const prelude: readonly string[] = sourceLines.slice(0, 2).flatMap(
        /**
         * @throws {Failure<"configuration-hooks", { source: string; }>} hook 命令必须是单一直接执行步骤。
         */
        (line: string): readonly string[] =>
          CheckConfiguration.shellCommandPrefix(relativePath, line),
      )
      if (prelude.join(' ') !== 'set -e ' + invocation)
        violations.push(`${relativePath}: 必须使用统一的 mise 任务入口`)
      for (const line of sourceLines.slice(2)) {
        const words: Option.Option<readonly string[]> = CheckConfiguration.shellTexts(line)
        if (
          Option.exists(words, (tokens: readonly string[]): boolean =>
            CheckConfiguration.parallelEntry(tokens),
          )
        )
          violations.push(`${relativePath}: 环境准备只能位于 workspace-prepare`)
      }
    }
    return violations
  }

  /**
   * @anchor configuration-model
   * @throws {Failure<"configuration-hooks", { source: string; }>} hook 命令不符合合同。
   */
  private static shellCommands(
    relativePath: string,
    source: string,
  ): readonly (readonly string[])[] {
    return CheckConfiguration.sourceLines(source).map(
      /**
       * @throws {Failure<"configuration-hooks", { source: string; }>} hook 参数必须是静态文本。
       */
      (line: string): readonly string[] => CheckConfiguration.shellCommand(relativePath, line),
    )
  }

  /**
   * @anchor configuration-model
   * @throws {Failure<"configuration-hooks", { source: string; }>} hook 参数必须是静态文本。
   */
  private static shellCommand(relativePath: string, source: string): readonly string[] {
    const words: readonly string[] = CheckConfiguration.shellCommandPrefix(relativePath, source)
    if (words.includes('*'))
      throw new Failure('configuration-hooks', `${relativePath}: hook 参数必须是静态文本`, {
        source,
      })
    return words
  }

  /**
   * @anchor configuration-model
   * @throws {Failure<"configuration-hooks", { source: string; }>} hook 命令必须是单一直接执行步骤。
   */
  private static shellCommandPrefix(relativePath: string, source: string): readonly string[] {
    const shell: ShellLine = parseShell(source)
    if (shell.length !== 1 || shell[0]?.type !== ';')
      throw new Failure('configuration-hooks', `${relativePath}: hook 命令必须是单一顺序步骤`, {
        source,
      })
    const chain: CommandChain = shell[0].command.chain
    if (
      chain.type !== 'command' ||
      Option.isSome(Option.fromUndefinedOr(chain.then)) ||
      chain.envs.length > 0
    )
      throw new Failure('configuration-hooks', `${relativePath}: hook 命令必须直接执行`, {
        source,
      })
    return chain.args.map((argument: Argument): string => {
      if (
        argument.type === 'redirection' &&
        argument.subtype === '<' &&
        argument.fd === null &&
        argument.args.length === 1 &&
        argument.args[0]?.segments.length === 1
      ) {
        const target: Option.Option<ArgumentSegment> = Option.fromUndefinedOr(
          argument.args[0].segments[0],
        )
        if (
          Option.isSome(target) &&
          target.value.type === 'text' &&
          target.value.text === '/dev/null'
        )
          return '</dev/null'
      }
      if (argument.type !== 'argument' || argument.segments.length !== 1) return '*'
      const segment: Option.Option<ArgumentSegment> = Option.fromUndefinedOr(argument.segments[0])
      return Option.isSome(segment) && segment.value.type === 'text' ? segment.value.text : '*'
    })
  }

  private static readonly jsonSchemaReference: z.ZodType<JsonSchemaReference> = z.object({
    $schema: z
      .json()
      .optional()
      .transform(
        (
          value: ReturnType<typeof Option.getOrUndefined<z.output<z.ZodJSONSchema>>>,
        ): Option.Option<string> =>
          typeof value === 'string' ? Option.some(value) : Option.none(),
      ),
  })

  /** @anchor configuration-json-input */
  private static json(relativePaths: readonly string[], repositoryFullPath: string): string[] {
    const violations: string[] = []
    for (const relativePath of relativePaths) {
      try {
        const value: z.output<z.ZodJSONSchema> = z
          .json()
          .parse(JSON.parse(readFileSync(join(repositoryFullPath, relativePath), 'utf8')))
        if (typeof value !== 'object' || value === null || Array.isArray(value)) continue
        const schema: ReturnType<typeof Option.getOrUndefined<string>> = Option.getOrUndefined(
          CheckConfiguration.jsonSchemaReference.parse(value).$schema,
        )
        if (typeof schema !== 'string' || schema.includes('://')) continue
        const schemaPath: string =
          schema.startsWith('../') || schema.startsWith('./')
            ? join(repositoryFullPath, dirname(relativePath), schema)
            : join(repositoryFullPath, schema)
        readFileSync(schemaPath)
      } catch (error: unknown) {
        violations.push(`${relativePath}: JSON 或本地 schema 无法读取: ${String(error)}`)
      }
    }
    return violations
  }

  /** @anchor configuration-model */
  private static equal(
    name: string,
    actual: readonly string[],
    expected: readonly string[],
  ): string[] {
    const violations: string[] = []
    const actualText: string = actual.join('|')
    const expectedText: string = expected.join('|')
    if (actualText !== expectedText) {
      violations.push(`${name}: 配置范围与架构模型不一致；实际=${actualText}；期望=${expectedText}`)
    }
    return violations
  }

  /** @anchor configuration-model */
  private static relativeFiles(repositoryFullPath: string, files: readonly string[]): string[] {
    return CheckConfiguration.sorted(
      files.map((fileFullPath: string): string =>
        fileFullPath.slice(repositoryFullPath.length + 1).replaceAll('\\', '/'),
      ),
    )
  }

  /** @anchor configuration-model */
  private static sorted(files: readonly string[]): string[] {
    return [...new Set(files)].sort()
  }
}
