import { ArchitectureFiles } from '@lilysandros/requirements-trace/ArchitectureFiles'
import type { ArchitectureDeclarations } from '@lilysandros/requirements-trace/ArchitectureRules'
import { HashComputation } from '../../governance/coding/eslint/HashComputation.ts'
import type { ReadonlyDeep } from 'type-fest'
import { ArchitectureLifecycleValidation } from '../../governance/architecture/ArchitectureLifecycleValidation.ts'

/** @anchor architecture-files */
export class CheckArchitectureFiles {
  public static readonly solverRoot: string = 'toolkit'
  private constructor() {}

  /** @anchor architecture-files */
  public static run(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    files: readonly string[],
  ): number {
    const { violations, sources }: ReturnType<typeof ArchitectureFiles.inspect> =
      ArchitectureFiles.inspect(model, repositoryFullPath, files)
    violations.push(
      ...CheckArchitectureFiles.checkSourcePackageShape(files),
      ...ArchitectureLifecycleValidation.domainViolations(model),
      ...ArchitectureLifecycleValidation.lifecycleViolations(model),
      ...ArchitectureLifecycleValidation.lifecycleFactViolations(model, sources),
      ...HashComputation.missingSites(model.hashSites(), sources),
    )
    for (const line of violations) {
      process.stderr.write(line + '\n')
    }
    return violations.length === 0 ? 0 : 1
  }

  public static checkSourcePackageShape(files: readonly string[]): readonly string[] {
    const roots: ReadonlySet<string> = new Set(
      files
        .filter((file: string): boolean => file.startsWith('src/'))
        .map((file: string): string => file.split('/').slice(0, 2).join('/')),
    )
    return [...roots]
      .filter((root: string): boolean => !files.includes(root + '/package.json'))
      .sort()
      .map((root: string): string => `${root}: 顶层源码目录必须是独立包并包含 package.json`)
  }
}
