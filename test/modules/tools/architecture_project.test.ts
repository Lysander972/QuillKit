import { Linter } from 'eslint'
import { javaStyle } from 'ts-java-rules'
import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  ArchitectureProject,
  type ArchitectureSnapshot,
} from '../../../tools/cli/architecture/ArchitectureProject.ts'
import type { ArchitectureElement } from '../../../tools/governance/architecture/derive-rules.ts'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { GitFixture } from '../../support/GitFixture.ts'
import { Git } from '../../../tools/cli/git/Git.ts'
import { CheckTask } from '../../../tools/cli/checks/CheckTask.ts'

/** @anchor architecture-project */
export class ArchitectureProjectTest {
  private constructor() {}

  static {
    test('源码搬迁继承 Git 基线，搬迁后新增违规仍失败', (): void => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const repositoryFullPath: string = mkdtempSync(
        resolve('_build/tests', 'architecture-rename-'),
      )
      try {
        GitFixture.create(repositoryFullPath)
        const original: string =
          'export class Alpha { private constructor() {} public static value(input: string | number): string | number { return input } }\n'
        writeFileSync(join(repositoryFullPath, 'tools/code/alpha.ts'), original)
        Git.run(repositoryFullPath, ['add', '.'])
        Git.run(repositoryFullPath, [
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-m',
          'test: baseline',
        ])
        renameSync(
          join(repositoryFullPath, 'tools/code/alpha.ts'),
          join(repositoryFullPath, 'tools/code/moved.ts'),
        )
        Git.run(repositoryFullPath, ['add', '-A'])
        const moved: string = 'tools/code/moved.ts'
        const baseline: ReadonlyMap<string, string> = CheckTask.sourceBaseline(repositoryFullPath, [
          moved,
        ])
        const linter: Linter = new Linter({ cwd: repositoryFullPath })
        const unions: (source: string) => number[] = (source: string): number[] =>
          linter
            .verify(source, javaStyle({ typed: false, baseline }), join(repositoryFullPath, moved))
            .filter((item: Linter.LintMessage): boolean => item.ruleId === 'java-style/no-union')
            .map((item: Linter.LintMessage): number => item.line)
        assert.deepEqual(unions(original), [])
        assert.deepEqual(
          unions(original + 'export interface Added { readonly input: number | boolean }\n'),
          [2],
        )
      } finally {
        rmSync(repositoryFullPath, { recursive: true })
      }
    })
    test('纯函数源文件和产品骨架进入同一次模型', async (): Promise<void> => {
      await ArchitectureProjectTest.loads()
    })
    test('架构搬迁前后的投影保留各自 Git 树的真实来源', async (): Promise<void> => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const repositoryFullPath: string = mkdtempSync(resolve('_build/tests/architecture-source-'))
      try {
        GitFixture.create(repositoryFullPath)
        renameSync(
          join(repositoryFullPath, 'tools/architecture/model.c4'),
          join(repositoryFullPath, 'tools/model.c4'),
        )
        const [current, original]: readonly [ArchitectureSnapshot, ArchitectureSnapshot] =
          await ArchitectureProject.compare(repositoryFullPath, 'HEAD')
        assert.equal(
          (await current.model.reviewTargets()).get('app')?.[0]?.relativePath,
          'tools/model.c4',
        )
        assert.equal(
          (await original.model.reviewTargets()).get('app')?.[0]?.relativePath,
          'tools/architecture/model.c4',
        )
      } finally {
        rmSync(repositoryFullPath, { recursive: true })
      }
    })
  }

  /** @anchor architecture-project */
  private static async loads(): Promise<void> {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const repositoryFullPath: string = mkdtempSync(resolve('_build/tests', 'architecture-project-'))
    try {
      GitFixture.create(repositoryFullPath)
      mkdirSync(join(repositoryFullPath, 'src/pure'), { recursive: true })
      writeFileSync(join(repositoryFullPath, 'src/pure/value.ts'), 'export const value = 1\n')
      const [sourceOnly, original]: readonly [ArchitectureSnapshot, ArchitectureSnapshot] =
        await ArchitectureProject.compare(repositoryFullPath, 'HEAD')
      assert.equal(sourceOnly.model, original.model)
      assert.ok(sourceOnly.files.includes('src/pure/value.ts'))
      assert.ok(!original.files.includes('src/pure/value.ts'))
      writeFileSync(
        join(repositoryFullPath, 'tools/architecture/pure.c4'),
        "model { pure = system 'pure' { description '纯计算' } }",
      )
      mkdirSync(join(repositoryFullPath, 'tools/architecture'), { recursive: true })
      writeFileSync(
        join(repositoryFullPath, 'tools/architecture/value.c4'),
        "model { extend pure { logic = container 'logic' { #tool description '值计算' metadata { sourcePath 'src/pure' files ['src/pure/*.ts'] } } } }",
      )
      const [current, committed]: readonly [ArchitectureSnapshot, ArchitectureSnapshot] =
        await ArchitectureProject.compare(repositoryFullPath, 'HEAD')
      assert.notEqual(current.model, committed.model)
      assert.deepEqual(
        current.model.elements
          .filter((element: ArchitectureElement): boolean => element.id === 'pure.logic')
          .map((element: ArchitectureElement): readonly string[] => element.files),
        [['src/pure/*.ts']],
      )
      assert.equal(
        committed.model.elements.some(
          (element: ArchitectureElement): boolean => element.id === 'pure.logic',
        ),
        false,
      )
      assert.equal(current.model.rootElementId, committed.model.rootElementId)
      assert.ok(current.files.includes('src/pure/value.ts'))
      assert.equal(committed.files.includes('src/pure/value.ts'), false)
    } finally {
      rmSync(repositoryFullPath, { recursive: true })
    }
  }
}
