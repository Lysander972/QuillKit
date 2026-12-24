import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Option } from 'effect'
import { test, vi } from 'vitest'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '@lilysandros/requirements-trace/ArchitectureProject'
import { CheckDuplication } from '../../../tools/cli/checks/CheckDuplication.ts'
import { EnvironmentVariables } from '../../../tools/cli/runtime/EnvironmentVariables.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { DuplicateKnowledge } from '../../../tools/governance/coding/source/DuplicateKnowledge.ts'
import { GitFixture } from '../../support/GitFixture.ts'

/** @anchor duplicate-source-gate */
export class DuplicationTest {
  private constructor() {}

  static {
    test('跨文件定位跨语法的同一词表，复用枚举和不同的集合均通过', (): void => {
      const sources: Map<string, string> = new Map([
        [
          'model.ts',
          "enum Entity { Map = 'map', Mech = 'mech', Device = 'device', Canvas = 'canvas' }",
        ],
        ['runtime.ts', "class Api { static kind = z.enum(['canvas', 'device', 'mech', 'map']) }"],
        ['record.ts', "type Kind = 'canvas' | 'mech' | 'map' | 'world'"],
        ['reference.ts', 'class Other { static kind = z.enum(Entity) }'],
      ])
      assert.deepEqual(
        [...DuplicateKnowledge.scan(sources.entries()).values()],
        [
          'model.ts:1: Entity 与 runtime.ts:1 的 Api.kind 重复定义同一词表 ["canvas","device","map","mech"]。复用同一声明。',
        ],
      )
      sources.set('runtime.ts', 'class Api { static kind = z.enum(Entity) }')
      assert.equal(DuplicateKnowledge.scan(sources.entries()).size, 0)
    })

    test('两个成员的同值枚举直接阻断，复用同一枚举通过', (): void => {
      const duplicated: Map<string, string> = new Map([
        ['first.ts', "enum First { Open = 'open', Closed = 'closed' }"],
        ['second.ts', "enum Second { Closed = 'closed', Open = 'open' }"],
      ])
      assert.deepEqual(
        [...DuplicateKnowledge.scan(duplicated.entries()).values()],
        [
          'first.ts:1: First 与 second.ts:1 的 Second 重复定义同一词表 ["closed","open"]。复用同一声明。',
        ],
      )
      duplicated.set('second.ts', 'class State { public readonly value: First = First.Open }')
      assert.equal(DuplicateKnowledge.scan(duplicated.entries()).size, 0)
    })

    test('Git 基线保留历史命中，新增词表和跨文件函数各自使门禁失败', async (): Promise<void> => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests/duplication-'))
      try {
        GitFixture.create(rootFullPath)
        mkdirSync(join(rootFullPath, 'src'))
        const original: string = [
          '  const state: number[] = []',
          '  const score: number[] = []',
          '  for (const value of values) {',
          '    const weight: number = Math.abs(value) * 7 + 11',
          '    if (weight % 5 === 0) state.push(weight)',
          '    else score.push(weight)',
          '  }',
          '  state.sort((left: number, right: number): number => left - right)',
          '  return state.join("-") + ":" + score.join("/")',
        ].join('\n')
        const imports: string = [
          'import {',
          '  Alpha, Beta, Gamma, Delta, Epsilon, Zeta, Eta, Theta,',
          '  Iota, Kappa, Lambda, Mu, Nu, Xi, Omicron, Pi,',
          '} from "./dependencies.ts"',
          'import type { Schema, Result, Options } from "./types.ts"',
          'import Logger = require("./logger.ts")',
          'import "./register.ts"; ',
        ].join('\n')
        writeFileSync(
          join(rootFullPath, 'src/first.ts'),
          `${imports}export function first(values: number[]): string {\n${original}\n}\n`,
        )
        const modelFullPath: string = join(rootFullPath, 'tools/code/alpha.ts')
        const newFullPath: string = join(rootFullPath, 'tools/code/beta.ts')
        writeFileSync(modelFullPath, "export type Kind = 'a' | 'b' | 'c' | 'd'\n")
        writeFileSync(newFullPath, "export type Old = 'd' | 'c' | 'b' | 'a'\n")
        Git.run(rootFullPath, ['add', '--', 'src', 'tools'])
        Git.run(rootFullPath, ['-c', 'commit.gpgsign=false', 'commit', '-m', 'test: baseline'])
        const pushBase: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
        const { model, files }: ArchitectureSnapshot = await ArchitectureProject.load(
          rootFullPath,
          Option.none(),
        )
        const cloneRelativePath: string = 'tools/code/clone.ts'
        const cloneFullPath: string = join(rootFullPath, cloneRelativePath)
        const expanded: readonly string[] = [...files, cloneRelativePath]
        writeFileSync(cloneFullPath, imports)
        assert.equal(CheckDuplication.run(model, rootFullPath, expanded, Option.none()), 0)
        writeFileSync(
          newFullPath,
          "export type Old = 'd' | 'c' | 'b' | 'a'\nexport type Added = 'a' | 'c' | 'd' | 'b'\n",
        )
        assert.equal(CheckDuplication.run(model, rootFullPath, expanded, Option.none()), 1)
        writeFileSync(newFullPath, "export type Old = 'd' | 'c' | 'b' | 'a'\n")
        writeFileSync(
          cloneFullPath,
          `${imports}export function second(values: number[]): string {\n${original}\n}\n`,
        )
        assert.equal(CheckDuplication.run(model, rootFullPath, expanded, Option.none()), 1)
        Git.run(rootFullPath, ['add', '--', cloneRelativePath])
        Git.run(rootFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-m',
          'test: introduced clone',
        ])
        writeFileSync(join(rootFullPath, 'specs/spec.md'), '# Unrelated follow-up\n')
        Git.run(rootFullPath, ['add', '--', 'specs/spec.md'])
        Git.run(rootFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-m',
          'test: unrelated follow-up',
        ])
        assert.equal(CheckDuplication.run(model, rootFullPath, expanded, Option.none()), 0)
        vi.stubEnv('TOOLKIT_DUPLICATION_BASE', pushBase)
        assert.equal(CheckDuplication.run(model, rootFullPath, expanded), 1)
        writeFileSync(cloneFullPath, imports)
        assert.equal(CheckDuplication.run(model, rootFullPath, expanded), 0)
      } finally {
        vi.unstubAllEnvs()
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test('查重排除 TSX 页面并保留 TypeScript 重复，只忽略标注区间', async (): Promise<void> => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests/clone-threshold-'))
      try {
        Git.run(rootFullPath, ['init', '--quiet'])
        mkdirSync(join(rootFullPath, 'src'))
        const { model }: ArchitectureSnapshot = await ArchitectureProject.load(
          resolve('.'),
          Option.none(),
        )
        const tsRelativePath: string = 'src/frontend/ui/CanvasPreviewPlayer.ts'
        const tsxRelativePath: string = 'src/frontend/ui/Sidebar.tsx'
        mkdirSync(join(rootFullPath, 'src/frontend/ui'), { recursive: true })
        const metrics: readonly string[] = [
          'export const metrics = {',
          '  minimumBytes: limits.minimum * (1024 + 256),',
          '  maximumBytes: Math.ceil(limits.maximum * 1024),',
          '  defaultBytes: Math.max(limits.minimum, limits.preferred) * 1024,',
          '  reserveBytes: Math.ceil((limits.maximum - limits.minimum) * 1024),',
          '  averageBytes: Math.floor((limits.minimum + limits.maximum) * 512),',
        ]
        const timingFields: readonly string[] = [
          'export const timing = {',
          '  minimumMs: seconds.shortest * (1000 + 20),',
          '  maximumMs: Math.ceil(seconds.longest * 1000),',
          '  defaultMs: Math.max(seconds.shortest, seconds.normal) * 1000,',
          '  reserveMs: Math.ceil((seconds.longest - seconds.shortest) * 1000),',
          '  averageMs: Math.floor((seconds.shortest + seconds.longest) * 500),',
        ]
        const metricsFullPath: string = join(rootFullPath, tsRelativePath)
        const timingFullPath: string = join(rootFullPath, tsxRelativePath)
        const current: readonly string[] = [tsRelativePath, tsxRelativePath]
        writeFileSync(metricsFullPath, [...metrics.slice(0, 3), '}'].join('\n'))
        writeFileSync(timingFullPath, [...timingFields.slice(0, 3), '}'].join('\n'))
        assert.equal(CheckDuplication.run(model, rootFullPath, current, Option.none()), 0)
        writeFileSync(metricsFullPath, [...metrics, '}'].join('\n'))
        const timing: string = [...timingFields, '}'].join('\n')
        writeFileSync(
          timingFullPath,
          timing + '\nexport default <section><h1>Timing</h1></section>',
        )
        assert.equal(CheckDuplication.run(model, rootFullPath, current, Option.none()), 0)
        const ignored: string = `// jscpd:ignore-start — 独立计时参数表\n${timing}\n// jscpd:ignore-end\n`
        const timingTsRelativePath: string = 'src/timing.ts'
        const timingTsFullPath: string = join(rootFullPath, timingTsRelativePath)
        const typescriptCurrent: readonly string[] = [...current, timingTsRelativePath]
        writeFileSync(timingTsFullPath, timing)
        assert.equal(CheckDuplication.run(model, rootFullPath, typescriptCurrent, Option.none()), 1)
        writeFileSync(timingTsFullPath, ignored)
        assert.equal(CheckDuplication.run(model, rootFullPath, typescriptCurrent, Option.none()), 0)
        writeFileSync(timingTsFullPath, ignored + timing.replace('timing', 'otherTiming'))
        assert.equal(CheckDuplication.run(model, rootFullPath, typescriptCurrent, Option.none()), 1)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test('SDK 方法数据与 Worker 缺件步骤通过真实查重', async (): Promise<void> => {
      // @fallback 普通 Vitest 直接读取工作树，Stryker 从插桩前的工作树读取查重输入。
      const sourceRootFullPath: string = Option.getOrElse(
        Option.fromUndefinedOr(process.env[EnvironmentVariables.mutationSourceRoot]),
        (): string => process.cwd(),
      )
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests/ci-clones-'))
      try {
        GitFixture.create(rootFullPath)
        const directoryFullPath: string = join(rootFullPath, 'tools/code')
        const scanSources: readonly (readonly [string, string])[] = [
          ['src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts', 'SdkMockRegistry.ts'],
          ['src/toolkit/script/language/execution/sdk/GlobalFunc/float.mock.ts', 'float.mock.ts'],
          ['test/bdd/runtime/RuntimeAssetSteps.ts', 'RuntimeAssetSteps.ts'],
          ['test/bdd/runtime/WorkspaceComputeSteps.ts', 'WorkspaceComputeSteps.ts'],
        ]
        for (const [relativePath, fileName] of scanSources)
          copyFileSync(join(sourceRootFullPath, relativePath), join(directoryFullPath, fileName))
        const { model, files }: ArchitectureSnapshot = await ArchitectureProject.load(
          rootFullPath,
          Option.none(),
        )
        assert.equal(CheckDuplication.run(model, rootFullPath, files, Option.none()), 0)
        const copyRelativePath: string = 'tools/code/WorkspaceComputeStepsCopy.ts'
        copyFileSync(
          join(directoryFullPath, 'WorkspaceComputeSteps.ts'),
          join(rootFullPath, copyRelativePath),
        )
        assert.equal(
          CheckDuplication.run(model, rootFullPath, [...files, copyRelativePath], Option.none()),
          1,
        )
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })

    test('历史中已经存在的同值枚举仍使门禁失败', async (): Promise<void> => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests/duplicate-enum-'))
      try {
        GitFixture.create(rootFullPath)
        writeFileSync(
          join(rootFullPath, 'tools/code/first.ts'),
          "export enum First { Open = 'open', Closed = 'closed' }\n",
        )
        writeFileSync(
          join(rootFullPath, 'tools/code/second.ts'),
          "export enum Second { Closed = 'closed', Open = 'open' }\n",
        )
        Git.run(rootFullPath, ['add', '--', 'tools'])
        Git.run(rootFullPath, ['-c', 'commit.gpgsign=false', 'commit', '-m', 'test: enum baseline'])
        const { model, files }: ArchitectureSnapshot = await ArchitectureProject.load(
          rootFullPath,
          Option.none(),
        )
        assert.equal(CheckDuplication.run(model, rootFullPath, files, Option.none()), 1)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    }, 30000)
  }
}
