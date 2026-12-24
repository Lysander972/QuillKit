import { CommandDiagnosticsFailure } from '../../../tools/cli/CommandDiagnosticsFailure.ts'
import { expect, test, vi } from 'vitest'
import type { MockInstance } from 'vitest'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Git } from '@lilysandros/requirements-trace/Git'
import { CheckGitlink } from '../../../tools/cli/checks/CheckGitlink.ts'

/** @anchor submodule-gate */
export class GitlinkTest {
  private constructor() {}

  private static synchronize(this: void): void {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const rootFullPath: string = mkdtempSync(resolve('_build/tests', 'gitlink-lifecycle-'))
    const sourceFullPath: string = join(rootFullPath, 'source')
    const repositoryFullPath: string = join(rootFullPath, 'repository')
    const receiverFullPath: string = join(rootFullPath, 'receiver')
    const remoteFullPath: string = join(rootFullPath, 'main.git')
    const childRemoteFullPath: string = join(rootFullPath, 'child.git')
    try {
      vi.stubEnv('HOME', rootFullPath)
      writeFileSync(
        join(rootFullPath, '.gitconfig'),
        '[protocol "file"]\n\tallow = always\n[user]\n\tname = Gitlink Test\n\temail = gitlink@example.invalid\n',
      )
      for (const fullPath of [sourceFullPath, repositoryFullPath]) {
        mkdirSync(fullPath)
        Git.run(fullPath, ['init', '--initial-branch=main'])
      }
      Git.run(rootFullPath, ['init', '--bare', '--initial-branch=main', remoteFullPath])
      writeFileSync(join(sourceFullPath, 'source.txt'), 'first')
      Git.run(sourceFullPath, ['add', '.'])
      Git.run(sourceFullPath, ['commit', '-m', 'test: first child'])
      Git.run(rootFullPath, ['clone', '--bare', sourceFullPath, childRemoteFullPath])
      Git.run(repositoryFullPath, [
        '-c',
        'protocol.file.allow=always',
        'submodule',
        'add',
        childRemoteFullPath,
        'reference',
      ])
      Git.run(repositoryFullPath, ['commit', '-m', 'test: parent'])
      Git.run(repositoryFullPath, ['remote', 'add', 'origin', remoteFullPath])
      Git.run(repositoryFullPath, ['config', '--local', 'push.recurseSubmodules', 'on-demand'])
      Git.run(repositoryFullPath, ['config', '--local', 'fetch.recurseSubmodules', 'on-demand'])
      assert.equal(
        Git.run(repositoryFullPath, ['config', '--get', 'push.recurseSubmodules']),
        'on-demand',
      )
      assert.equal(
        Git.run(repositoryFullPath, ['config', '--get', 'fetch.recurseSubmodules']),
        'on-demand',
      )
      const childFullPath: string = join(repositoryFullPath, 'reference')
      const first: string = Git.run(childFullPath, ['rev-parse', 'HEAD'])
      writeFileSync(join(childFullPath, 'source.txt'), 'second')
      Git.run(childFullPath, ['commit', '-am', 'test: clean drift'])
      const published: string = Git.run(childFullPath, ['rev-parse', 'HEAD'])
      assert.notEqual(published, first)
      Git.run(repositoryFullPath, ['add', 'reference'])
      Git.run(repositoryFullPath, ['commit', '-m', 'test: publish parent'])
      Git.run(repositoryFullPath, ['push', '-u', 'origin', 'main'])
      assert.equal(
        Git.run(rootFullPath, ['--git-dir=' + childRemoteFullPath, 'cat-file', '-t', published]),
        'commit',
      )
      Git.run(repositoryFullPath, ['update-index', '--cacheinfo', '160000,' + first + ',reference'])
      assert.equal(CheckGitlink.synchronize(repositoryFullPath), 0)
      assert.equal(Git.run(childFullPath, ['rev-parse', 'HEAD']), first)
      Git.run(rootFullPath, ['clone', remoteFullPath, receiverFullPath])
      assert.equal(CheckGitlink.synchronize(receiverFullPath), 0)
      assert.equal(Git.run(join(receiverFullPath, 'reference'), ['rev-parse', 'HEAD']), published)
      assert.equal(CheckGitlink.run(receiverFullPath, 'HEAD'), 0)
    } finally {
      vi.unstubAllEnvs()
      rmSync(rootFullPath, { recursive: true })
    }
  }

  static {
    test('真实子模块同步干净失配、缺失初始化与 on-demand 推送', GitlinkTest.synchronize)
    test('gitlink 接受未物化；已物化时拒绝脏工作树和 HEAD 漂移', (): void => {
      mkdirSync(resolve('_build/tests'), { recursive: true })
      const rootFullPath: string = mkdtempSync(resolve('_build/tests', 'toolkit-gitlink-'))
      const childFullPath: string = join(rootFullPath, 'reference')
      const absentFullPath: string = join(rootFullPath, 'absent')
      try {
        Git.run(rootFullPath, ['init'])
        writeFileSync(
          join(rootFullPath, '.gitmodules'),
          '[submodule "reference"]\n path = reference\n url = ../child.git\n',
        )
        Git.run(rootFullPath, ['add', '.gitmodules'])
        Git.run(rootFullPath, [
          'update-index',
          '--add',
          '--cacheinfo',
          '160000,' + 'a'.repeat(40) + ',reference',
        ])
        assert.equal(CheckGitlink.run(rootFullPath, Git.run(rootFullPath, ['write-tree'])), 0)
        const missingCalls: MockInstance<typeof Git.run> = vi.spyOn(Git, 'run')
        assert.equal(CheckGitlink.maintain(rootFullPath), 0)
        assert.equal(CheckGitlink.maintain(rootFullPath), 0)
        assert.equal(
          missingCalls.mock.calls.some(([, args]: Parameters<typeof Git.run>): boolean =>
            args.includes('submodule'),
          ),
          false,
        )
        missingCalls.mockRestore()
        mkdirSync(childFullPath)
        Git.run(childFullPath, ['init'])
        Git.run(childFullPath, ['config', 'user.name', 'Gitlink Test'])
        Git.run(childFullPath, ['config', 'user.email', 'gitlink@example.invalid'])
        writeFileSync(join(childFullPath, 'source.txt'), 'first')
        Git.run(childFullPath, ['add', 'source.txt'])
        Git.run(childFullPath, ['commit', '-m', 'test: first'])
        const first: string = Git.run(childFullPath, ['rev-parse', 'HEAD'])
        Git.run(rootFullPath, ['update-index', '--cacheinfo', '160000,' + first + ',reference'])
        const index: string = Git.run(rootFullPath, ['write-tree'])
        assert.equal(CheckGitlink.run(rootFullPath, index), 0)
        writeFileSync(join(childFullPath, 'source.txt'), 'second')
        assert.equal(CheckGitlink.run(rootFullPath, index), 1)
        writeFileSync(
          join(rootFullPath, '.gitmodules'),
          '[submodule "reference"]\n path = reference\n url = ../child.git\n[submodule "absent"]\n path = absent\n url = ../child.git\n',
        )
        Git.run(rootFullPath, ['add', '.gitmodules'])
        Git.run(rootFullPath, [
          'update-index',
          '--add',
          '--cacheinfo',
          '160000,' + first + ',absent',
        ])
        assert.throws(
          (): number => CheckGitlink.synchronize(rootFullPath),
          (failure: unknown): boolean => {
            assert.ok(failure instanceof CommandDiagnosticsFailure)
            assert.equal(failure.code, 'check-gitlink-diagnostics')
            expect(failure.details.diagnostics.join('\n')).toContain('未提交修改')
            return true
          },
        )
        assert.equal(existsSync(absentFullPath), false)
        Git.run(rootFullPath, ['update-index', '--force-remove', 'absent'])
        Git.run(rootFullPath, [
          'config',
          '--file',
          '.gitmodules',
          '--remove-section',
          'submodule.absent',
        ])
        Git.run(rootFullPath, ['add', '.gitmodules'])
        Git.run(childFullPath, ['add', 'source.txt'])
        Git.run(childFullPath, ['commit', '-m', 'test: second'])
        assert.equal(CheckGitlink.run(rootFullPath, index), 1)
        Git.run(rootFullPath, [
          'update-index',
          '--cacheinfo',
          '160000,' + Git.run(childFullPath, ['rev-parse', 'HEAD']) + ',reference',
        ])
        assert.equal(CheckGitlink.run(rootFullPath, Git.run(rootFullPath, ['write-tree'])), 0)
        Git.run(rootFullPath, ['update-index', '--force-remove', 'reference'])
        assert.equal(CheckGitlink.run(rootFullPath, Git.run(rootFullPath, ['write-tree'])), 1)
        writeFileSync(join(rootFullPath, '.gitmodules'), '')
        Git.run(rootFullPath, ['add', '.gitmodules'])
        assert.equal(CheckGitlink.maintain(rootFullPath), 0)
      } finally {
        rmSync(rootFullPath, { recursive: true })
      }
    })
  }
}
