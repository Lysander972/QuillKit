import { test } from 'vitest'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { Option } from 'effect'
import { CheckWorkspaceHygiene } from '../../../tools/cli/checks/CheckWorkspaceHygiene.ts'
import { PnpmLaunch } from '../../../tools/cli/runtime/HostProcess.ts'
import type { HostLaunch } from '../../../tools/cli/runtime/HostProcess.ts'
import type { ManifestBoundary } from '../../../tools/cli/checks/CheckWorkspaceHygiene.ts'

/** @anchor deps-artifacts-quarantine */
export class WorkspaceHygieneHiddenLockFixture {
  private constructor() {}

  public static readonly path: string = 'node_modules/.package-lock.json'
}

/** @anchor deps-config-inheritance */
export class WorkspaceHygieneTest {
  private constructor() {}

  /** @anchor deps-config-inheritance */
  private static cleanManifests(): readonly ManifestBoundary[] {
    return [
      {
        relativePath: 'package.json',
        packageManager: Option.some('pnpm@11.1.2'),
        bypassKeys: [],
      },
      {
        relativePath: 'src/toolkit/assets/remote/config/package.json',
        packageManager: Option.none(),
        bypassKeys: [],
      },
    ]
  }

  /** @anchor deps-config-inheritance-positive */
  public static fullInheritancePasses(this: void): void {
    const entries: readonly string[] = [
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'tsconfig.json',
      'src/toolkit/assets/remote/config/package.json',
      'src/toolkit/assets/remote/config/src/ConfigSource.ts',
    ]
    assert.deepEqual(
      CheckWorkspaceHygiene.verify(entries, WorkspaceHygieneTest.cleanManifests()),
      [],
    )
  }

  /** @anchor deps-config-inheritance */
  public static localNpmrcRejected(this: void): void {
    const violations: readonly string[] = CheckWorkspaceHygiene.verify(
      ['src/toolkit/assets/remote/config/.npmrc'],
      [],
    )
    assert.deepEqual(violations, [
      'src/toolkit/assets/remote/config/.npmrc: 禁止任何层级 .npmrc；registry 等配置唯一写根 pnpm-workspace.yaml',
    ])
  }

  /** @anchor deps-config-inheritance */
  public static forkedLockRejected(this: void): void {
    const violations: readonly string[] = CheckWorkspaceHygiene.verify(
      [
        'pnpm-lock.yaml',
        'src/toolkit/workspace/host/pnpm-lock.yaml',
        'src/toolkit/mcp/package-lock.json',
      ],
      [],
    )
    assert.deepEqual(violations, [
      'src/toolkit/workspace/host/pnpm-lock.yaml: 锁文件唯一为根 pnpm-lock.yaml，禁止第二锁文件',
      'src/toolkit/mcp/package-lock.json: 锁文件唯一为根 pnpm-lock.yaml，禁止第二锁文件',
    ])
  }

  /** @anchor deps-artifacts-quarantine */
  public static nodeModulesRejected(this: void): void {
    const violations: readonly string[] = CheckWorkspaceHygiene.verify(
      [
        'node_modules/zod/package.json',
        'src/toolkit/assets/remote/config/node_modules/zod/index.js',
      ],
      [],
    )
    assert.deepEqual(violations, [
      'node_modules/zod/package.json: node_modules 为安装产物，禁止出现在工作区文件清单',
      'src/toolkit/assets/remote/config/node_modules/zod/index.js: node_modules 为安装产物，禁止出现在工作区文件清单',
    ])
  }

  /** @anchor deps-config-inheritance */
  public static localPackageManagerRejected(this: void): void {
    const violations: readonly string[] = CheckWorkspaceHygiene.verify(
      [],
      [
        ...WorkspaceHygieneTest.cleanManifests(),
        {
          relativePath: 'src/toolkit/workspace/host/package.json',
          packageManager: Option.some('pnpm@11.1.2'),
          bypassKeys: [],
        },
      ],
    )
    assert.deepEqual(violations, [
      'src/toolkit/workspace/host/package.json: packageManager 只允许根 package.json 声明，成员包必须继承',
    ])
  }

  /** @anchor deps-config-inheritance */
  public static manifestBypassKeysRejected(this: void): void {
    const violations: readonly string[] = CheckWorkspaceHygiene.verify(
      [],
      [
        {
          relativePath: 'src/toolkit/workspace/host/package.json',
          packageManager: Option.none(),
          bypassKeys: ['resolutions', 'pnpm'],
        },
      ],
    )
    assert.deepEqual(violations, [
      'src/toolkit/workspace/host/package.json: 禁止 resolutions 旁路依赖解析；依赖约束唯一写根配置',
      'src/toolkit/workspace/host/package.json: 禁止 pnpm 旁路依赖解析；依赖约束唯一写根配置',
    ])
  }

  /** @anchor deps-config-inheritance */
  public static rootManifestBypassKeysStillRejected(this: void): void {
    const violations: readonly string[] = CheckWorkspaceHygiene.verify(
      [],
      [
        {
          relativePath: 'package.json',
          packageManager: Option.some('pnpm@11.1.2'),
          bypassKeys: ['overrides'],
        },
      ],
    )
    assert.deepEqual(violations, [
      'package.json: 禁止 overrides 旁路依赖解析；依赖约束唯一写根配置',
    ])
  }

  /** @anchor deps-artifacts-quarantine */
  public static hiddenNpmLockRejected(this: void): void {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const root: string = mkdtempSync(resolve('_build/tests', 'hygiene-'))
    try {
      writeFileSync(join(root, 'package.json'), '{}')
      writeFileSync(join(root, 'pnpm-lock.yaml'), '')
      mkdirSync(join(root, 'node_modules'))
      writeFileSync(join(root, WorkspaceHygieneHiddenLockFixture.path), '')
      assert.deepEqual(CheckWorkspaceHygiene.forkedInstallArtifacts(root, ['package.json']), [
        'node_modules/.package-lock.json: npm 手搓隐藏锁；包管理唯一 pnpm',
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  /** @anchor deps-artifacts-quarantine */
  public static ignoredForkedLockRejected(this: void): void {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const root: string = mkdtempSync(resolve('_build/tests', 'hygiene-'))
    try {
      writeFileSync(join(root, 'package.json'), '{}')
      writeFileSync(join(root, 'pnpm-lock.yaml'), '')
      writeFileSync(join(root, 'package-lock.json'), '')
      assert.deepEqual(CheckWorkspaceHygiene.forkedInstallArtifacts(root, ['package.json']), [
        'package-lock.json: 分裂锁文件；锁文件唯一为根 pnpm-lock.yaml',
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  /** @anchor deps-config-inheritance */
  public static extraTypeScriptConfigsRejected(this: void): void {
    const violations: readonly string[] = CheckWorkspaceHygiene.verify(
      [
        'tsconfig.json',
        'tsconfig.base.json',
        'src/toolkit/mcp/tsconfig.json',
        'tools/tsconfig.build.json',
      ],
      [],
    )
    assert.deepEqual(violations, [
      'tsconfig.base.json: TypeScript 工程只使用根 tsconfig.json',
      'src/toolkit/mcp/tsconfig.json: TypeScript 工程只使用根 tsconfig.json',
      'tools/tsconfig.build.json: TypeScript 工程只使用根 tsconfig.json',
    ])
  }

  /** @anchor workspace-package-cycles */
  public static checksResolvedPackageCycles(this: void): void {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const repositoryFullPath: string = mkdtempSync(resolve('_build/tests', 'workspace-cycles-'))
    try {
      writeFileSync(
        join(repositoryFullPath, 'package.json'),
        '{"name":"cycle-fixture","private":true}',
      )
      writeFileSync(join(repositoryFullPath, 'pnpm-workspace.yaml'), 'packages:\n  - src/**\n')
      const manifests: Readonly<Record<string, unknown>> = {
        'src/host': { name: '@cycle/host' },
        'src/host/mcp': { name: '@cycle/mcp', dependencies: { '@cycle/host': 'workspace:*' } },
        'src/host/plugin': {
          name: '@cycle/plugin',
          devDependencies: { '@cycle/bridge': 'workspace:*' },
        },
        'src/bridge': {
          name: '@cycle/bridge',
          optionalDependencies: { '@cycle/host': 'workspace:*' },
        },
        'src/abc': { name: '@cycle/abc', dependencies: { '@cycle/def': 'workspace:*' } },
        'src/def': { name: '@cycle/def', dependencies: { '@cycle/abc': 'workspace:*' } },
        'src/host_client': {
          name: '@cycle/client',
          dependencies: { '@cycle/host': 'workspace:*' },
        },
        'src/host/core': { name: '@cycle/core' },
      }
      const entries: string[] = ['package.json']
      for (const [packageRelativePath, manifest] of Object.entries(manifests)) {
        mkdirSync(join(repositoryFullPath, packageRelativePath), { recursive: true })
        const manifestRelativePath: string = packageRelativePath + '/package.json'
        writeFileSync(join(repositoryFullPath, manifestRelativePath), JSON.stringify(manifest))
        entries.push(manifestRelativePath)
      }
      const launch: HostLaunch = PnpmLaunch.forPlatform(process.platform, [
        'install',
        '--lockfile-only',
        '--no-frozen-lockfile',
        '--ignore-scripts',
        '--offline',
      ])
      execFileSync(launch.file, [...launch.args], {
        cwd: repositoryFullPath,
        windowsHide: true,
      })
      assert.deepEqual(CheckWorkspaceHygiene.workspacePackages(repositoryFullPath, entries), [
        '工作区包循环依赖: src/abc --pnpm 链接--> src/def；src/def --pnpm 链接--> src/abc',
        '工作区包循环依赖: src/bridge --pnpm 链接--> src/host；src/host --目录包含--> src/host/mcp；src/host --目录包含--> src/host/plugin；src/host/mcp --pnpm 链接--> src/host；src/host/plugin --pnpm 链接--> src/bridge',
      ])
    } finally {
      rmSync(repositoryFullPath, { recursive: true, force: true })
    }
  }

  /** @anchor deps-artifacts-quarantine */
  public static nestedInstallDirectoryRejected(this: void): void {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const root: string = mkdtempSync(resolve('_build/tests', 'hygiene-nested-modules-'))
    try {
      mkdirSync(join(root, 'src/toolkit/canvas/node_modules'), { recursive: true })
      mkdirSync(join(root, 'src/toolkit/node_modules'), { recursive: true })
      assert.deepEqual(CheckWorkspaceHygiene.extraInstallDirectories(root, ['.', 'src/toolkit']), [
        'src/toolkit/canvas/node_modules: 禁止在登记包根以外建立依赖安装目录',
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  /** @anchor deps-artifacts-quarantine */
  public static packageRootInstallDirectoryAccepted(this: void): void {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const root: string = mkdtempSync(resolve('_build/tests', 'hygiene-root-modules-'))
    try {
      mkdirSync(join(root, 'node_modules'))
      mkdirSync(join(root, 'src/toolkit/node_modules'), { recursive: true })
      mkdirSync(join(root, 'src/frontend'), { recursive: true })
      assert.deepEqual(
        CheckWorkspaceHygiene.extraInstallDirectories(root, ['.', 'src/toolkit', 'src/frontend']),
        [],
      )
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  static {
    test(
      '按 pnpm 原生解析定位链接和目录包含形成的直接及间接环',
      WorkspaceHygieneTest.checksResolvedPackageCycles,
    )
    test('共用根配置的清单通过', WorkspaceHygieneTest.fullInheritancePasses)
    test('局部 .npmrc 被拒绝', WorkspaceHygieneTest.localNpmrcRejected)
    test('分叉锁文件被拒绝', WorkspaceHygieneTest.forkedLockRejected)
    test('node_modules 出现在工作区清单被拒绝', WorkspaceHygieneTest.nodeModulesRejected)
    test('成员包声明 packageManager 被拒绝', WorkspaceHygieneTest.localPackageManagerRejected)
    test('成员包 resolutions/pnpm 旁路键被拒绝', WorkspaceHygieneTest.manifestBypassKeysRejected)
    test(
      '根 manifest overrides 旁路键同样被拒绝',
      WorkspaceHygieneTest.rootManifestBypassKeysStillRejected,
    )
    test('重复 TypeScript 配置被拒绝', WorkspaceHygieneTest.extraTypeScriptConfigsRejected)
    test('npm 隐藏锁被拒绝', WorkspaceHygieneTest.hiddenNpmLockRejected)
    test('被藏分裂锁文件被拒绝', WorkspaceHygieneTest.ignoredForkedLockRejected)
    test('源码子目录 node_modules 被拒绝', WorkspaceHygieneTest.nestedInstallDirectoryRejected)
    test(
      '仓库根与登记包根 node_modules 通过',
      WorkspaceHygieneTest.packageRootInstallDirectoryAccepted,
    )
  }
}
