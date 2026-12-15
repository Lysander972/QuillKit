import { execFileSync } from 'node:child_process'
import { Graph, alg } from '@dagrejs/graphlib'
import type { Edge } from '@dagrejs/graphlib'
import { existsSync, readdirSync, readFileSync, type Dirent } from 'node:fs'
import { join, posix, relative } from 'node:path'
import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import { PnpmLaunch } from '../runtime/HostProcess.ts'
import type { HostLaunch } from '../runtime/HostProcess.ts'
import { ArchitectureFiles } from '../../governance/architecture/architecture-files.ts'
import {
  type ArchitectureDeclarations,
  ArchitecturePurpose,
} from '../../governance/architecture/derive-rules.ts'
import type { ReadonlyDeep } from 'type-fest'

/** @anchor deps-config-inheritance */
export interface ManifestBoundary {
  readonly relativePath: string
  readonly packageManager: Option.Option<string>
  readonly bypassKeys: readonly string[]
}

/** @anchor workspace-package-cycles */
interface WorkspaceMember {
  readonly packageRelativePath: string
  readonly dependencyRelativePaths: readonly string[]
}

/** @anchor workspace-package-cycles */
interface WorkspaceDependency {
  readonly path: string
}

/** @anchor workspace-package-cycles */
interface WorkspaceListing {
  readonly path: string
  readonly dependencies: Readonly<Record<string, WorkspaceDependency>>
  readonly devDependencies: Readonly<Record<string, WorkspaceDependency>>
  readonly optionalDependencies: Readonly<Record<string, WorkspaceDependency>>
}

/** @anchor deps-config-inheritance */
interface ManifestShape {
  readonly packageManager: Option.Option<string>
  readonly resolutions: Option.Option<z.output<z.ZodJSONSchema>>
  readonly overrides: Option.Option<z.output<z.ZodJSONSchema>>
  readonly pnpm: Option.Option<z.output<z.ZodJSONSchema>>
}

/** @anchor deps-config-inheritance */
export class CheckWorkspaceHygiene {
  private static readonly rootManifest: string = 'package.json'
  private static readonly rootLockFile: string = 'pnpm-lock.yaml'
  private static readonly authority: string = 'tsconfig.json'
  private static readonly activePrefix: string = 'src/'
  private static readonly lockFiles: readonly string[] = [
    'pnpm-lock.yaml',
    'npm-shrinkwrap.json',
    'package-lock.json',
    'yarn.lock',
    'bun.lockb',
    'bun.lock',
  ]
  private static readonly npmHiddenLock: string = 'node_modules/.package-lock.json'

  private constructor() {}

  /** @anchor deps-config-inheritance */
  public static verify(
    entries: readonly string[],
    manifests: readonly ManifestBoundary[],
  ): readonly string[] {
    return [
      ...CheckWorkspaceHygiene.npmrc(entries),
      ...CheckWorkspaceHygiene.locks(entries),
      ...CheckWorkspaceHygiene.nodeModules(entries),
      ...CheckWorkspaceHygiene.manifestBoundary(manifests),
      ...CheckWorkspaceHygiene.typeScriptConfigBoundary(entries),
    ]
  }

  /** @anchor deps-config-inheritance */
  public static check(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    entries: readonly string[],
  ): number {
    const maintained: readonly string[] = entries.filter((relativePath: string): boolean =>
      model.elements.some(
        (element: ReadonlyDeep<ArchitectureDeclarations>['elements'][number]): boolean =>
          element.purpose !== ArchitecturePurpose.Doc &&
          element.files.some((declaration: string): boolean =>
            ArchitectureFiles.matches(relativePath, declaration),
          ),
      ),
    )
    const members: readonly WorkspaceMember[] =
      CheckWorkspaceHygiene.listMembers(repositoryFullPath)
    const violations: readonly string[] = [
      ...CheckWorkspaceHygiene.verify(
        entries,
        maintained
          .filter((relativePath: string): boolean => relativePath.endsWith('package.json'))
          .map((relativePath: string): ManifestBoundary =>
            CheckWorkspaceHygiene.manifest(repositoryFullPath, relativePath),
          ),
      ),
      ...CheckWorkspaceHygiene.forkedInstallArtifacts(repositoryFullPath, maintained),
      ...CheckWorkspaceHygiene.packageDiagnostics(entries, members),
      ...CheckWorkspaceHygiene.extraInstallDirectories(
        repositoryFullPath,
        members.map((member: WorkspaceMember): string => member.packageRelativePath),
      ),
    ]
    for (const violation of violations) {
      process.stderr.write(violation + '\n')
    }
    return violations.length === 0 ? 0 : 1
  }

  /** @anchor deps-config-inheritance */
  private static manifest(repositoryFullPath: string, relativePath: string): ManifestBoundary {
    const parsed: ManifestShape = z
      .object({
        packageManager: z.string().optional().transform(Option.fromNullishOr),
        resolutions: z.json().optional().transform(Option.fromNullishOr),
        overrides: z.json().optional().transform(Option.fromNullishOr),
        pnpm: z.json().optional().transform(Option.fromNullishOr),
      })
      .parse(JSON.parse(readFileSync(join(repositoryFullPath, relativePath), 'utf8')))
    const present: string[] = []
    if (Option.isSome(parsed.resolutions)) present.push('resolutions')
    if (Option.isSome(parsed.overrides)) present.push('overrides')
    if (Option.isSome(parsed.pnpm)) present.push('pnpm')
    return { relativePath, packageManager: parsed.packageManager, bypassKeys: present }
  }

  /** @anchor deps-config-inheritance */
  private static npmrc(entries: readonly string[]): readonly string[] {
    return entries
      .filter((relativePath: string): boolean => relativePath.endsWith('.npmrc'))
      .map(
        (relativePath: string): string =>
          `${relativePath}: 禁止任何层级 .npmrc；registry 等配置唯一写根 pnpm-workspace.yaml`,
      )
  }

  /** @anchor deps-config-inheritance */
  private static locks(entries: readonly string[]): readonly string[] {
    return entries
      .filter((relativePath: string): boolean =>
        CheckWorkspaceHygiene.lockFiles.some(
          (lockFile: string): boolean =>
            relativePath === lockFile || relativePath.endsWith('/' + lockFile),
        ),
      )
      .filter(
        (relativePath: string): boolean => relativePath !== CheckWorkspaceHygiene.rootLockFile,
      )
      .map(
        (relativePath: string): string =>
          `${relativePath}: 锁文件唯一为根 pnpm-lock.yaml，禁止第二锁文件`,
      )
  }

  /** @anchor deps-artifacts-quarantine */
  private static nodeModules(entries: readonly string[]): readonly string[] {
    return entries
      .filter((relativePath: string): boolean => relativePath.split('/').includes('node_modules'))
      .map(
        (relativePath: string): string =>
          `${relativePath}: node_modules 为安装产物，禁止出现在工作区文件清单`,
      )
  }

  /** @anchor deps-config-inheritance */
  private static manifestBoundary(manifests: readonly ManifestBoundary[]): readonly string[] {
    const violations: string[] = manifests
      .filter(
        (manifest: ManifestBoundary): boolean =>
          manifest.relativePath !== CheckWorkspaceHygiene.rootManifest &&
          Option.isSome(manifest.packageManager),
      )
      .map(
        (manifest: ManifestBoundary): string =>
          `${manifest.relativePath}: packageManager 只允许根 package.json 声明，成员包必须继承`,
      )
    for (const manifest of manifests) {
      for (const key of manifest.bypassKeys) {
        violations.push(`${manifest.relativePath}: 禁止 ${key} 旁路依赖解析；依赖约束唯一写根配置`)
      }
    }
    return violations
  }

  /** @anchor deps-config-inheritance */
  private static typeScriptConfigBoundary(entries: readonly string[]): readonly string[] {
    return entries
      .filter(
        (relativePath: string): boolean =>
          relativePath !== CheckWorkspaceHygiene.authority &&
          (relativePath.startsWith(CheckWorkspaceHygiene.activePrefix) ||
            relativePath.startsWith('tools/') ||
            relativePath.startsWith('test/modules/') ||
            !relativePath.includes('/')) &&
          posix.basename(relativePath).split('.')[0] === 'tsconfig' &&
          posix.extname(relativePath) === '.json',
      )
      .map(
        (relativePath: string): string =>
          `${relativePath}: TypeScript 工程只使用根 ${CheckWorkspaceHygiene.authority}`,
      )
  }

  /** @anchor deps-artifacts-quarantine */
  public static forkedInstallArtifacts(
    repositoryFullPath: string,
    entries: readonly string[],
  ): readonly string[] {
    const violations: string[] = []
    for (const relativePath of entries.filter((entry: string): boolean =>
      entry.endsWith('package.json'),
    )) {
      for (const lockFile of CheckWorkspaceHygiene.lockFiles) {
        const candidate: string = CheckWorkspaceHygiene.besideManifest(relativePath, lockFile)
        if (
          candidate !== CheckWorkspaceHygiene.rootLockFile &&
          existsSync(join(repositoryFullPath, candidate))
        ) {
          violations.push(`${candidate}: 分裂锁文件；锁文件唯一为根 pnpm-lock.yaml`)
        }
      }
      const hiddenLock: string = CheckWorkspaceHygiene.besideManifest(
        relativePath,
        CheckWorkspaceHygiene.npmHiddenLock,
      )
      if (existsSync(join(repositoryFullPath, hiddenLock))) {
        violations.push(`${hiddenLock}: npm 手搓隐藏锁；包管理唯一 pnpm`)
      }
    }
    return violations
  }

  /**
   * manifest 路径以 package.json 结尾，砍掉尾部即得目录前缀（根为空段，成员包带 /），直接拼接。
   * @anchor deps-artifacts-quarantine
   */
  private static besideManifest(relativePath: string, fileName: string): string {
    return relativePath.slice(0, -'package.json'.length) + fileName
  }

  /** @anchor deps-artifacts-quarantine */
  public static extraInstallDirectories(
    repositoryFullPath: string,
    packageRelativePaths: readonly string[],
  ): readonly string[] {
    const allowed: ReadonlySet<string> = new Set(
      packageRelativePaths.map((packageRelativePath: string): string =>
        packageRelativePath === '.'
          ? 'node_modules'
          : posix.join(packageRelativePath, 'node_modules'),
      ),
    )
    const violations: string[] = []
    CheckWorkspaceHygiene.visitInstallDirectories(
      repositoryFullPath,
      '',
      allowed,
      (message: string): void => {
        violations.push(message)
      },
    )
    return violations.sort()
  }

  /** @anchor deps-artifacts-quarantine */
  private static visitInstallDirectories(
    repositoryFullPath: string,
    relativePath: string,
    allowed: ReadonlySet<string>,
    report: (message: string) => void,
  ): void {
    const directoryFullPath: string =
      relativePath.length === 0
        ? repositoryFullPath
        : join(repositoryFullPath, ...relativePath.split('/'))
    const entries: readonly Dirent[] = readdirSync(directoryFullPath, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue
      const name: string = entry.name
      if (
        name === '.git' ||
        name === '_build' ||
        name === '.venv' ||
        name === '.gitnexus' ||
        (relativePath === 'docs' && name === 'reference')
      )
        continue
      const childRelativePath: string =
        relativePath.length === 0 ? name : posix.join(relativePath, name)
      if (name === 'node_modules') {
        if (!allowed.has(childRelativePath))
          report(`${childRelativePath}: 禁止在登记包根以外建立依赖安装目录`)
        continue
      }
      if (entry.isSymbolicLink()) continue
      CheckWorkspaceHygiene.visitInstallDirectories(
        repositoryFullPath,
        childRelativePath,
        allowed,
        report,
      )
    }
  }

  /** @anchor workspace-package-cycles */
  public static workspacePackages(
    repositoryFullPath: string,
    entries: readonly string[],
  ): readonly string[] {
    return CheckWorkspaceHygiene.packageDiagnostics(
      entries,
      CheckWorkspaceHygiene.listMembers(repositoryFullPath),
    )
  }

  /** @anchor workspace-package-cycles */
  private static listMembers(repositoryFullPath: string): readonly WorkspaceMember[] {
    const dependencies: z.ZodType<Record<string, WorkspaceDependency>> = z.record(
      z.string(),
      z.object({ path: z.string().min(1) }),
    )
    // pnpm 省略没有依赖的类别，空类别向图中加入零条边。
    const memberSchema: z.ZodType<WorkspaceListing> = z.object({
      path: z.string().min(1),
      dependencies: dependencies.default({}),
      devDependencies: dependencies.default({}),
      optionalDependencies: dependencies.default({}),
    })
    const launch: HostLaunch = PnpmLaunch.forPlatform(process.platform, [
      'ls',
      '-r',
      '--depth',
      '0',
      '--json',
      '--only-projects',
      '--lockfile-only',
    ])
    const members: readonly WorkspaceListing[] = z.array(memberSchema).parse(
      JSON.parse(
        execFileSync(launch.file, [...launch.args], {
          cwd: repositoryFullPath,
          encoding: 'utf8',
          maxBuffer: 16 * 1024 * 1024,
          windowsHide: true,
        }),
      ),
    )
    const relativeToWorkspace: (fullPath: string) => string = (fullPath: string): string =>
      posix.normalize(relative(repositoryFullPath, fullPath).replaceAll('\\', '/'))
    return members.map((member: WorkspaceListing): WorkspaceMember => ({
      packageRelativePath: relativeToWorkspace(member.path),
      dependencyRelativePaths: EffectRecord.values({
        ...member.dependencies,
        ...member.devDependencies,
        ...member.optionalDependencies,
      }).map((dependency: WorkspaceDependency): string => relativeToWorkspace(dependency.path)),
    }))
  }

  /** @anchor workspace-package-cycles */
  private static packageDiagnostics(
    entries: readonly string[],
    packages: readonly WorkspaceMember[],
  ): readonly string[] {
    const memberPaths: ReadonlySet<string> = new Set(
      packages.map((member: WorkspaceMember): string => member.packageRelativePath),
    )
    const dangling: readonly string[] = entries
      .filter(
        (relativePath: string): boolean =>
          relativePath.startsWith(CheckWorkspaceHygiene.activePrefix) &&
          relativePath.endsWith('package.json'),
      )
      .filter(
        (relativePath: string): boolean =>
          !memberPaths.has(relativePath.slice(0, relativePath.lastIndexOf('/'))),
      )
      .map(
        (relativePath: string): string =>
          `${relativePath}: 不在 pnpm-workspace 注册范围内，禁止游离包`,
      )
    return [...dangling, ...CheckWorkspaceHygiene.workspaceCycles(packages, memberPaths)]
  }

  /** @anchor workspace-package-cycles */
  private static workspaceCycles(
    members: readonly WorkspaceMember[],
    memberPaths: ReadonlySet<string>,
  ): readonly string[] {
    const graph: Graph<string, string, string> = new Graph({ directed: true, multigraph: true })
    for (const member of members) {
      const packageRelativePath: string = member.packageRelativePath
      graph.setNode(packageRelativePath)
      for (const dependencyRelativePath of member.dependencyRelativePaths) {
        if (memberPaths.has(dependencyRelativePath)) {
          graph.setEdge(packageRelativePath, dependencyRelativePath, 'pnpm 链接', 'link')
        }
      }
      for (const parentRelativePath of memberPaths) {
        const isAncestor: boolean =
          parentRelativePath === '.'
            ? packageRelativePath !== '.'
            : packageRelativePath.startsWith(parentRelativePath + '/')
        if (isAncestor) {
          graph.setEdge(parentRelativePath, packageRelativePath, '目录包含', 'directory')
        }
      }
    }
    const edges: readonly Edge[] = graph.edges()
    const cycles: string[] = alg.findCycles(graph).map((component: readonly string[]): string => {
      const paths: ReadonlySet<string> = new Set(component)
      const cycleEdges: readonly string[] = edges
        .filter((edge: Edge): boolean => paths.has(edge.v) && paths.has(edge.w))
        .map((edge: Edge): string => edge.v + ' --' + graph.edge(edge) + '--> ' + edge.w)
        .sort()
      return '工作区包循环依赖: ' + cycleEdges.join('；')
    })
    return cycles.sort()
  }
}
