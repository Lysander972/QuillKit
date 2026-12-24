import { expect, test, vi } from 'vitest'
import type { MockInstance } from 'vitest'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Option } from 'effect'
import { ArchitectureRules } from '@lilysandros/requirements-trace/ArchitectureRules'
import { CheckLegacyFreeze } from '../../../tools/cli/checks/CheckLegacyFreeze.ts'
import { CommitCheck } from '../../../tools/cli/checks/CommitCheck.ts'
import { Git } from '@lilysandros/requirements-trace/Git'
import { GitFixture } from '../../support/GitFixture.ts'
import type { CommitGateWork } from '../../../tools/cli/checks/CommitCheck.ts'
import type { ArchitectureDeclarations } from '@lilysandros/requirements-trace/ArchitectureRules'
import type { ReadonlyDeep } from 'type-fest'

/** @anchor legacy-freeze */
class PassingWork implements CommitGateWork {
  /** @anchor legacy-freeze */
  public run(): Promise<number> {
    return Promise.resolve(0)
  }
}

/** @anchor legacy-freeze */
export class LegacyFreezeRulesTest {
  private constructor() {}

  private static model(freeze: string): string {
    return (
      'specification { element system\n element container\n element document\n tag tool\n tag doc }\nmodel {\n' +
      " app = system 'app' { description '工具系统；不接管产品' metadata { sourcePath 'tools'\n checks 'selfcheck' }\n" +
      " code = container 'code' { #tool\n description '治理实现；不承载产品状态' metadata { sourcePath 'tools/code'\n files ['tools/code/*.ts'] } } }\n" +
      " specs = system 'specs' { description '约束实现；不定义架构' registry = container 'registry' { #doc\n description '规范登记；不定义实现架构' metadata { specPath 'specs'\n files ['specs/*.md'] } } }\n" +
      " legacy = system '旧版参考区' { description '保存旧实现作为格式证据'" +
      (freeze.length > 0 ? " metadata { freeze '" + freeze + "' }" : '') +
      " renderer = document '旧渲染' { #doc\n description '旧版正式代码；只读参考' metadata { files ['legacy/*.ts'] } } }\n }\n"
    )
  }

  private static modelWithTwoFreezes(freeze: string): string {
    return (
      'specification { element system\n element container\n element document\n tag tool\n tag doc }\nmodel {\n' +
      " app = system 'app' { description '工具系统；不接管产品' metadata { sourcePath 'tools'\n checks 'selfcheck'\n freeze '" +
      freeze +
      "' }\n" +
      " code = container 'code' { #tool\n description '治理实现；不承载产品状态' metadata { sourcePath 'tools/code'\n files ['tools/code/*.ts'] } } }\n" +
      " specs = system 'specs' { description '约束实现；不定义架构' registry = container 'registry' { #doc\n description '规范登记；不定义实现架构' metadata { specPath 'specs'\n files ['specs/*.md'] } } }\n" +
      " legacy = system '旧版参考区' { description '保存旧实现作为格式证据' metadata { freeze '" +
      freeze +
      "' }\n" +
      " renderer = document '旧渲染' { #doc\n description '旧版正式代码；只读参考' metadata { files ['legacy/*.ts'] } } }\n }\n"
    )
  }

  private static fixtureModel(freeze: string, includeReference: boolean = true): string {
    return (
      'specification { element system\n element container\n element document\n tag tool\n tag doc }\nmodel {\n' +
      " app = system 'app' { description '执行治理；不承载产品状态' metadata { sourcePath 'tools'\n checks 'selfcheck' }\n" +
      " code = container 'code' { #tool\n description '受审源码；不管理审计状态' metadata { sourcePath 'tools/code'\n files ['tools/code/*.ts'] } } }\n" +
      " specs = system 'specs' { description '约束实现；不定义架构' document = container 'document' { #doc\n description '保存规范正文；不承载源码' metadata { specPath 'specs'\n files ['specs/*.md'] } } }\n" +
      " inputs = system 'inputs' { #doc\n description '保存治理输入' metadata { files ['tools/architecture/model.c4', '.gitignore'] } }\n" +
      " legacy = system '旧版参考区' { description '保存旧实现作为格式证据；永久冻结'" +
      (freeze.length > 0 ? " metadata { freeze '" + freeze + "' }" : '') +
      (includeReference
        ? " canvas_render = document '旧渲染' { #doc\n description '旧版正式代码；只读参考' metadata { files ['legacy/canvas_render/*.ts'] } }"
        : " retained = document '保留参考' { #doc\n description '保留的旧实现；只读参考' metadata { files ['legacy/retained.ts'] } }") +
      ' }\n }\n'
    )
  }

  private static async parse(source: string): Promise<ReadonlyDeep<ArchitectureDeclarations>> {
    return ArchitectureRules.declarations(source)
  }

  private static async stderrOf(
    action: () => number | Promise<number>,
  ): Promise<readonly [number, string]> {
    const output: string[] = []
    const spy: MockInstance<typeof process.stderr.write> = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation((value: string | Uint8Array): boolean => {
        output.push(value.toString())
        return true
      })
    try {
      return [await action(), output.join('')]
    } finally {
      spy.mockRestore()
    }
  }

  private static initRepository(rootFullPath: string): void {
    Git.run(rootFullPath, ['init', '--initial-branch=main'])
    Git.run(rootFullPath, ['config', 'user.name', 'Legacy Freeze Test'])
    Git.run(rootFullPath, ['config', 'user.email', 'freeze@example.invalid'])
    Git.run(rootFullPath, ['config', 'core.autocrlf', 'false'])
  }

  static {
    test('非首个节点首次引入参考区，以引入节点冻结并支持 index 检查', async (): Promise<void> => {
      const rootFullPath: string = mkdtempSync(join(tmpdir(), 'toolkit-legacy-introduction-'))
      try {
        GitFixture.create(rootFullPath)
        mkdirSync(join(rootFullPath, 'legacy'))
        writeFileSync(join(rootFullPath, 'legacy/old.ts'), 'export {}\n')
        Git.run(rootFullPath, ['add', 'legacy'])
        Git.run(rootFullPath, ['commit', '-m', 'introduce reference'])
        const frozen: ReadonlyDeep<ArchitectureDeclarations> = await LegacyFreezeRulesTest.parse(
          LegacyFreezeRulesTest.model(Git.run(rootFullPath, ['rev-parse', 'HEAD'])),
        )
        const introducedTree: string = Git.run(rootFullPath, ['write-tree'])
        assert.equal(CheckLegacyFreeze.check(frozen, rootFullPath, introducedTree), 0)
        assert.equal(CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'), 0)
        writeFileSync(join(rootFullPath, 'legacy/old.ts'), 'export const changed = 1\n')
        Git.run(rootFullPath, ['add', 'legacy'])
        const changedTree: string = Git.run(rootFullPath, ['write-tree'])
        const [code, diagnostic]: readonly [number, string] = await LegacyFreezeRulesTest.stderrOf(
          (): number => CheckLegacyFreeze.check(frozen, rootFullPath, changedTree),
        )
        assert.equal(code, 1)
        expect(diagnostic).toContain('legacy/old.ts: 旧版参考区已冻结，禁止修改')
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })
    test('工作树移除冻结声明后，提交门禁仍按暂存模型拦截参考区变化', async (): Promise<void> => {
      const rootFullPath: string = mkdtempSync(join(tmpdir(), 'toolkit-legacy-gate-'))
      try {
        GitFixture.create(rootFullPath)
        mkdirSync(join(rootFullPath, 'legacy/canvas_render'), { recursive: true })
        writeFileSync(join(rootFullPath, 'legacy/canvas_render/CanvasA.ts'), 'export {}\n')
        writeFileSync(
          join(rootFullPath, 'tools/architecture/model.c4'),
          LegacyFreezeRulesTest.fixtureModel(''),
        )
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'test: legacy baseline'])
        const baseline: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
        writeFileSync(
          join(rootFullPath, 'tools/architecture/model.c4'),
          LegacyFreezeRulesTest.fixtureModel(baseline),
        )
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'test: declare freeze'])
        writeFileSync(
          join(rootFullPath, 'legacy/canvas_render/CanvasA.ts'),
          'export const changed = 1\n',
        )
        Git.run(rootFullPath, ['add', 'legacy'])
        writeFileSync(
          join(rootFullPath, 'tools/architecture/model.c4'),
          LegacyFreezeRulesTest.fixtureModel(''),
        )
        const [code, diagnostic]: readonly [number, string] = await LegacyFreezeRulesTest.stderrOf(
          async (): Promise<number> => CommitCheck.index(rootFullPath),
        )
        assert.equal(code, 1)
        expect(diagnostic).toContain('旧版参考区已冻结，禁止修改')
        assert.equal(await CommitCheck.gate(rootFullPath, Option.some(new PassingWork())), 1)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })
    test('freeze 元数据解析：首次引入、缺失、多处与非法值', async (): Promise<void> => {
      const baseline: string = '0123456789abcdef0123456789abcdef01234567'
      const declared: ReadonlyDeep<ArchitectureDeclarations> = await LegacyFreezeRulesTest.parse(
        LegacyFreezeRulesTest.model(baseline),
      )
      const freeze: Option.Option<string> = Option.map(
        declared.legacyFreeze,
        (entry: { revision: string }): string => entry.revision,
      )
      assert.deepEqual(freeze, Option.some(baseline))
      const missing: ReadonlyDeep<ArchitectureDeclarations> = await LegacyFreezeRulesTest.parse(
        LegacyFreezeRulesTest.model(''),
      )
      assert.ok(Option.isNone(missing.legacyFreeze))
      await expect(
        LegacyFreezeRulesTest.parse(LegacyFreezeRulesTest.modelWithTwoFreezes(baseline)),
      ).rejects.toThrow('冻结基线至多声明一次')
      await assert.rejects(LegacyFreezeRulesTest.parse(LegacyFreezeRulesTest.model('z'.repeat(40))))
      await assert.rejects(LegacyFreezeRulesTest.parse(LegacyFreezeRulesTest.model('a'.repeat(39))))
    })

    test('首个提交包含参考区时通过，后续新增和修改拒绝，删除不掩盖违规', async (): Promise<void> => {
      const rootFullPath: string = mkdtempSync(join(tmpdir(), 'toolkit-legacy-freeze-'))
      try {
        mkdirSync(join(rootFullPath, 'legacy'), { recursive: true })
        writeFileSync(join(rootFullPath, 'legacy', 'old.ts'), 'export {}\n')
        LegacyFreezeRulesTest.initRepository(rootFullPath)
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'freeze baseline'])
        const frozen: ReadonlyDeep<ArchitectureDeclarations> = await LegacyFreezeRulesTest.parse(
          LegacyFreezeRulesTest.model(Git.run(rootFullPath, ['rev-parse', 'HEAD'])),
        )
        assert.equal(CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'), 0)
        writeFileSync(join(rootFullPath, 'note.txt'), '非 legacy 变更\n')
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'unrelated change'])
        const [clean, cleanLog]: readonly [number, string] = await LegacyFreezeRulesTest.stderrOf(
          (): number => CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'),
        )
        assert.equal(clean, 0)
        assert.equal(cleanLog.length, 0)

        writeFileSync(join(rootFullPath, 'legacy', 'old.ts'), 'export { changed }\n')
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'modify legacy'])
        const [modified, modifiedLog]: readonly [number, string] =
          await LegacyFreezeRulesTest.stderrOf((): number =>
            CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'),
          )
        assert.equal(modified, 1)
        expect(modifiedLog).toContain('legacy/old.ts: 旧版参考区已冻结，禁止修改（基线')

        writeFileSync(join(rootFullPath, 'legacy', 'added.ts'), 'export {}\n')
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'add legacy'])
        const [added, addedLog]: readonly [number, string] = await LegacyFreezeRulesTest.stderrOf(
          (): number => CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'),
        )
        assert.equal(added, 1)
        expect(addedLog).toContain('legacy/added.ts: 旧版参考区已冻结，禁止新增（基线')

        Git.run(rootFullPath, ['rm', '-q', 'legacy/old.ts'])
        Git.run(rootFullPath, ['commit', '-m', 'remove legacy'])
        const [removed, removedLog]: readonly [number, string] =
          await LegacyFreezeRulesTest.stderrOf((): number =>
            CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'),
          )
        assert.equal(removed, 1)
        expect(removedLog).toContain('legacy/added.ts: 旧版参考区已冻结，禁止新增（基线')
        expect(removedLog).not.toContain('禁止删除')

        const undeclared: ReadonlyDeep<ArchitectureDeclarations> =
          await LegacyFreezeRulesTest.parse(LegacyFreezeRulesTest.model(''))
        const [present, presentLog]: readonly [number, string] =
          await LegacyFreezeRulesTest.stderrOf((): number =>
            CheckLegacyFreeze.check(undeclared, rootFullPath, 'HEAD'),
          )
        assert.equal(present, 1)
        expect(presentLog).toContain('受检树存在旧版参考区文件但模型未声明冻结基线')

        writeFileSync(join(rootFullPath, 'note.txt'), '清空 legacy\n')
        Git.run(rootFullPath, ['rm', '-q', '-r', 'legacy'])
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'remove legacy tree'])
        const [absent, absentLog]: readonly [number, string] = await LegacyFreezeRulesTest.stderrOf(
          (): number => CheckLegacyFreeze.check(undeclared, rootFullPath, 'HEAD'),
        )
        assert.equal(absent, 0)
        assert.equal(absentLog.length, 0)

        mkdirSync(join(rootFullPath, 'legacy'))
        writeFileSync(join(rootFullPath, 'legacy/old.ts'), 'export const reintroduced = 1\n')
        Git.run(rootFullPath, ['add', 'legacy'])
        Git.run(rootFullPath, ['commit', '-m', 'reintroduce changed reference'])
        const [reintroduced, reintroducedLog]: readonly [number, string] =
          await LegacyFreezeRulesTest.stderrOf((): number =>
            CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'),
          )
        assert.equal(reintroduced, 1)
        expect(reintroducedLog).toContain('legacy/old.ts: 旧版参考区已冻结，禁止修改（基线')
      } finally {
        rmSync(rootFullPath, { recursive: true, force: true })
      }
    })

    test('迁移删除通过 index 与 HEAD 冻结检查，保留原冻结基线', async (): Promise<void> => {
      const rootFullPath: string = mkdtempSync(join(tmpdir(), 'toolkit-legacy-delete-'))
      try {
        GitFixture.create(rootFullPath)
        mkdirSync(join(rootFullPath, 'legacy/canvas_render'), { recursive: true })
        writeFileSync(join(rootFullPath, 'legacy/canvas_render/CanvasA.ts'), 'export {}\n')
        writeFileSync(join(rootFullPath, 'legacy/retained.ts'), 'export {}\n')
        writeFileSync(
          join(rootFullPath, 'tools/architecture/model.c4'),
          LegacyFreezeRulesTest.fixtureModel(''),
        )
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'test: reference baseline'])
        const baseline: string = Git.run(rootFullPath, ['rev-parse', 'HEAD'])
        const model: string = LegacyFreezeRulesTest.fixtureModel(baseline)
        writeFileSync(join(rootFullPath, 'tools/architecture/model.c4'), model)
        Git.run(rootFullPath, ['add', '.'])
        Git.run(rootFullPath, ['commit', '-m', 'test: declare reference freeze'])
        Git.run(rootFullPath, ['rm', 'legacy/canvas_render/CanvasA.ts'])
        writeFileSync(
          join(rootFullPath, 'tools/architecture/model.c4'),
          LegacyFreezeRulesTest.fixtureModel(baseline, false),
        )
        Git.run(rootFullPath, ['add', 'tools/architecture/model.c4'])
        const frozen: ReadonlyDeep<ArchitectureDeclarations> = await LegacyFreezeRulesTest.parse(
          LegacyFreezeRulesTest.fixtureModel(baseline, false),
        )
        assert.equal(
          CheckLegacyFreeze.check(frozen, rootFullPath, Git.run(rootFullPath, ['write-tree'])),
          0,
        )
        Git.run(rootFullPath, ['commit', '-m', 'test: remove migrated reference'])
        assert.equal(CheckLegacyFreeze.check(frozen, rootFullPath, 'HEAD'), 0)
        assert.equal(
          Git.run(rootFullPath, ['ls-tree', '-r', '--name-only', 'HEAD', '--', 'legacy']),
          'legacy/retained.ts',
        )
        mkdirSync(join(rootFullPath, 'legacy/canvas_render'), { recursive: true })
        writeFileSync(
          join(rootFullPath, 'legacy/canvas_render/CanvasA.ts'),
          'export const changed = 1\n',
        )
        Git.run(rootFullPath, ['add', 'legacy'])
        assert.equal(
          CheckLegacyFreeze.verify(rootFullPath, baseline, Git.run(rootFullPath, ['write-tree']))
            .length,
          1,
        )
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })
  }
}
