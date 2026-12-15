import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import { readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { WorkspaceFiles } from '../workspace/WorkspaceFiles.ts'
import { EnvironmentVariables } from '../runtime/EnvironmentVariables.ts'
import { EnvironmentScan } from '../../governance/boundaries/environment.ts'
import { ManualArchitecturePaths } from '../../governance/architecture/architecture-files.ts'
import {
  ModuleImportRules,
  UnionTypeRules,
  StructuralRules,
  type SourcePackage,
} from '../../governance/coding/eslint/StructuralRules.ts'
import { CognitiveComplexity } from '../../governance/coding/source/CognitiveComplexity.ts'
import { Git } from '../git/Git.ts'
import { WorkspaceTree, type WorkspaceTreeEntry } from '../workspace/WorkspaceTree.ts'
import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import type {
  ArchitectureDeclarations,
  ArchitectureElement,
} from '../../governance/architecture/derive-rules.ts'
import type { ReadonlyDeep } from 'type-fest'
import { GitNexusBoundary } from '../../governance/boundaries/gitnexus-boundary.ts'
import { ResourceBoundary } from '../../governance/boundaries/resource-boundary.ts'
import { TypeScriptSource } from '../../governance/source/typescript-source.ts'
import type ts from 'typescript'

interface SourcePackageManifest {
  readonly dependencies: Readonly<Record<string, string>>
  readonly name: string
}

/** @anchor selfcheck-gate */
export class CheckTask {
  private constructor() {}

  /**
   * @anchor selfcheck-gate
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"cognitive-complexity", { line: number; }>} SonarJS 诊断无法映射到函数。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", { object: string; }>} git cat-file 输出不符合 batch 协议。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", {}>} git cat-file 输出包含未消费内容。
   */
  public static run(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    workspaceFiles: readonly string[],
    strictStyle: boolean = false,
  ): number {
    const implementation: ReadonlySet<string> = new Set(
      WorkspaceFiles.implementationTypeScript(model, workspaceFiles),
    )
    const tests: ReadonlySet<string> = new Set(WorkspaceFiles.testTypeScript(model, workspaceFiles))
    const unionPaths: readonly string[] = WorkspaceFiles.select(
      WorkspaceFiles.scope(model).flatMap(
        (element: ReadonlyDeep<ArchitectureElement>): readonly string[] => element.files,
      ),
      workspaceFiles,
    ).filter(
      (relativePath: string): boolean =>
        relativePath.endsWith('.ts') || relativePath.endsWith('.tsx'),
    )
    const baseline: ReadonlyMap<string, string> = CheckTask.sourceBaseline(
      repositoryFullPath,
      unionPaths,
    )
    const environmentNames: ReadonlyMap<string, string> = new Map(
      EffectRecord.toEntries(EnvironmentVariables).map(
        ([key, name]: [string, EnvironmentVariables]): [string, string] => [
          'EnvironmentVariables.' + key,
          name,
        ],
      ),
    )
    const packages: readonly SourcePackage[] = workspaceFiles
      .filter(
        (relativePath: string): boolean =>
          relativePath.startsWith('src/') && relativePath.endsWith('/package.json'),
      )
      .map((relativePath: string): SourcePackage => {
        const manifest: SourcePackageManifest = z
          .object({
            dependencies: z.record(z.string(), z.string()).default({}),
            name: z.string().min(1),
          })
          .parse(JSON.parse(readFileSync(join(repositoryFullPath, relativePath), 'utf8')))
        return {
          dependencies: EffectRecord.keys(manifest.dependencies),
          name: manifest.name,
          rootRelativePath: posix.dirname(relativePath),
        }
      })
    const violations: string[] = []
    const complexity: CognitiveComplexity = new CognitiveComplexity()
    const typeScriptScope: ReadonlySet<string> = new Set(unionPaths)
    const resourcePaths: readonly string[] = WorkspaceFiles.select(
      [
        '*.{js,mjs,cjs,ts,tsx,mts,cts}',
        'test/*.mjs',
        '{src,tools,test/modules}/**/*.{js,mjs,cjs,ts,tsx,mts,cts}',
      ],
      workspaceFiles,
    )
    for (const relativePath of new Set([...unionPaths, ...resourcePaths])) {
      const text: string = readFileSync(join(repositoryFullPath, relativePath), 'utf8')
      const source: ts.SourceFile = TypeScriptSource.parse(text, relativePath)
      violations.push(...ResourceBoundary.check(source))
      if (!typeScriptScope.has(relativePath)) continue
      const before: Option.Option<string> = Option.fromUndefinedOr(baseline.get(relativePath))
      const previous: string = Option.getOrElse(before, (): string => '')
      const governed: boolean = implementation.has(relativePath)
      const checkTests: boolean = tests.has(relativePath)
      if (!governed && !checkTests && text === previous) continue
      if (governed || checkTests) violations.push(...StructuralRules.check(source, governed))
      if (governed) {
        violations.push(
          ...EnvironmentScan.check(source, [...environmentNames.values()], environmentNames),
          ...ManualArchitecturePaths.diagnose(model, source),
          ...ModuleImportRules.checkImports(source, packages),
          ...UnionTypeRules.checkBoundaries(source, strictStyle ? '' : previous),
          ...GitNexusBoundary.check(source),
          ...complexity.check(source, previous),
        )
      }
      violations.push(...UnionTypeRules.checkUnions(source, previous))
    }
    for (const violation of violations) {
      process.stderr.write(violation + '\n')
    }
    return violations.length === 0 ? 0 : 1
  }

  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", { object: string; }>} git cat-file 输出不符合 batch 协议。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", {}>} git cat-file 输出包含未消费内容。
   */
  private static sourceBaseline(
    repositoryFullPath: string,
    paths: readonly string[],
  ): ReadonlyMap<string, string> {
    const configured: Option.Option<string> = Git.sourceComparisonBase()
    if (
      Option.isNone(configured) &&
      !Git.succeeds(repositoryFullPath, ['rev-parse', '--verify', '--quiet', 'HEAD'])
    )
      return new Map()
    const revision: string = Git.run(repositoryFullPath, [
      'rev-parse',
      '--verify',
      '--end-of-options',
      (Option.isSome(configured) ? configured.value : 'HEAD') + '^{commit}',
    ])
    const tree: readonly WorkspaceTreeEntry[] = WorkspaceTree.list(repositoryFullPath, revision, [])
    const renamedPaths: ReadonlyMap<string, string> = Git.renames(repositoryFullPath, revision)
    const sources: Map<string, string> = new Map(
      WorkspaceTree.blobSources(
        repositoryFullPath,
        tree,
        Option.some(new Set([...paths, ...renamedPaths.keys()])),
      ),
    )
    for (const [previous, current] of renamedPaths) {
      const source: Option.Option<string> = Option.fromUndefinedOr(sources.get(previous))
      if (Option.isSome(source)) sources.set(current, source.value)
    }
    return sources
  }
}
