import { expect, test, vi } from 'vitest'
import { FileText, BomPolicy } from '../../../src/toolkit/foundation/text/FileText.ts'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { link, mkdir, readFile, readdir, stat, symlink, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { Option } from 'effect'
import type { MockInstance } from 'vitest'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'
import type { ProjectFileTree } from '../../../src/toolkit/workspace/state/files/ProjectFileTree.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import type { FileMetadata } from '../../../src/toolkit/workspace/state/files/FileContracts.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { EntityFileKind, type FileReference } from '../../../src/toolkit/project/FileEntities.ts'

/**
 * @anchor workspace-file-cache
 * @anchor workspace-file-cache-inventory
 * @anchor workspace-computation-shortcuts
 */
export class FileCacheTests {
  private constructor() {}

  static {
    test('文本共享一次解码，写副本与换代隔离，BOM 按读者要求处理', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const decode: MockInstance<typeof FileText.decode> = vi.spyOn(FileText, 'decode')
      try {
        const text: string = '共享正文'.repeat(65536)
        await workspace.write('source.code', new TextEncoder().encode('\uFEFF' + text))
        const first: ProjectFileTree = (await workspace.files.capture()).tree
        const original: FileReference = first.content('source.code')
        assert.equal(original.text(BomPolicy.Preserve), '\uFEFF' + text)
        first.read('source.code').fill(0)
        assert.equal(first.text('source.code'), text)
        await workspace.write('other.code', '另一个文件')
        const next: ProjectFileTree = (await workspace.files.capture()).tree
        assert.equal(next.content('source.code'), original)
        assert.equal(next.text('source.code'), text)
        assert.equal(decode.mock.calls.length, 1)
        await workspace.write('source.code', '新正文')
        const changed: ProjectFileTree = (await workspace.files.capture()).tree
        assert.equal(changed.text('source.code'), '新正文')
        assert.equal(original.text(BomPolicy.Strip), text)
        assert.equal(decode.mock.calls.length, 2)
      } finally {
        decode.mockRestore()
        await workspace.close()
      }
    })
    test('并发读取共享预读节点并返回独立字节副本', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write('source.code', 'first')
        const spy: MockInstance<PlatformFiles['read']> = vi.spyOn(workspace.platform, 'read')
        const tree: ProjectFileTree = (await files.capture()).tree
        const reference: FileReference = tree.content('source.code')
        const listing: readonly FileMetadata[] = tree.directory('.')
        const metadata: FileMetadata = tree.metadata('source.code')
        assert.equal(Reflect.set(reference, 'fileRelativePath', 'wrong.code'), false)
        assert.equal(Reflect.set(metadata, 'revision', 'wrong'), false)
        assert.equal(Reflect.deleteProperty(listing, '0'), false)
        assert.equal(reference.fileRelativePath, metadata.relativePath)
        const contents: Uint8Array[] = Array.from({ length: 8 }, (): Uint8Array =>
          tree.read('source.code'),
        )
        assert.equal(spy.mock.calls.length, 1)
        for (const content of contents) assert.equal(new TextDecoder().decode(content), 'first')
        for (const content of contents) content.fill(0)
        assert.equal(new TextDecoder().decode(tree.read('source.code')), 'first')
        assert.equal(spy.mock.calls.length, 1)
      } finally {
        await workspace.close()
      }
    })

    test('重读根目录时未变分支保留完整子树且不重新枚举', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const files: ProjectFiles = workspace.files
        await mkdir(join(workspace.fullPath, 'assets/nested'), { recursive: true })
        await mkdir(join(workspace.fullPath, 'temp/quillkit'), { recursive: true })
        await workspace.write('assets/nested/support.code', 'support')
        await workspace.write('temp/quillkit/generated.code', 'generated')
        await workspace.write('source.code', 'before')
        const first: ProjectFileTree = (await files.capture()).tree
        assert.equal(
          new TextDecoder().decode(first.read('temp/quillkit/generated.code')),
          'generated',
        )
        assert.equal(new TextDecoder().decode(first.read('assets/nested/support.code')), 'support')
        await workspace.write('source.code', 'after!')
        const directories: MockInstance<PlatformFiles['directory']> = vi.spyOn(
          workspace.platform,
          'directory',
        )
        const next: ProjectFileTree = (await files.capture(Option.some(['.']))).tree
        assert.deepEqual(
          next.directory('assets/nested').map((entry: FileMetadata): string => entry.relativePath),
          ['assets/nested/support.code'],
        )
        assert.equal(new TextDecoder().decode(next.read('assets/nested/support.code')), 'support')
        assert.deepEqual(
          directories.mock.calls.map(
            ([relativePath]: Parameters<PlatformFiles['directory']>): string => relativePath,
          ),
          ['.'],
        )
      } finally {
        await workspace.close()
      }
    })
    test('读取期间增删硬链接保持正文版本与原始字节', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('source.code', 'value')
        const baseline: ProjectFileTree = (await workspace.files.capture()).tree
        const linkFullPath: string = join(workspace.fullPath, 'staging.code')
        await link(join(workspace.fullPath, 'source.code'), linkFullPath)
        const linked: ProjectFileTree = (await workspace.files.capture()).tree
        assert.equal(linked.content('source.code'), baseline.content('source.code'))
        await unlink(linkFullPath)
        const tree: ProjectFileTree = (await workspace.files.capture()).tree
        assert.equal(tree.content('source.code'), baseline.content('source.code'))
        assert.equal(new TextDecoder().decode(tree.read('source.code')), 'value')
        assert.deepEqual(await readdir(workspace.fullPath), ['source.code'])
      } finally {
        await workspace.close()
      }
    })

    test('发布后外部替换只在下次捕获生效，旧代保持原文', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write('source.code', 'old')
        const original: ProjectFileTree = (await files.capture()).tree
        await workspace.write('source.code', 'new-content')
        assert.equal(new TextDecoder().decode(original.read('source.code')), 'old')
        const tree: ProjectFileTree = (await files.capture()).tree
        assert.equal(new TextDecoder().decode(tree.read('source.code')), 'new-content')
      } finally {
        await workspace.close()
      }
    })

    test('受管正文预读一次，跨容量和大小边界复用，未维护类型只跟踪元数据', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const files: ProjectFiles = workspace.files
        for (let index: number = 0; index < 129; index += 1)
          await workspace.write(`file-${String(index)}.code`, String(index))
        await workspace.write('large.canvas', 'x'.repeat(1048577))
        await workspace.write('ignored.unknown', 'unused')
        const reads: MockInstance<PlatformFiles['read']> = vi.spyOn(workspace.platform, 'read')
        const first: ProjectFileTree = (await files.capture()).tree
        assert.equal(reads.mock.calls.length, 130)
        assert.equal(first.metadata('ignored.unknown').size, 6n)
        expect((): ReturnType<typeof first.read> => first.read('ignored.unknown')).toThrow(
          '文件类型不由 Toolkit 维护正文',
        )
        assert.equal(reads.mock.calls.length, 130)
        assert.equal(first.read('large.canvas').byteLength, 1048577)
        assert.equal(new TextDecoder().decode(first.read('file-0.code')), '0')
        const next: ProjectFileTree = (await files.capture()).tree
        assert.equal(next.read('large.canvas').byteLength, 1048577)
        assert.equal(reads.mock.calls.length, 130)
      } finally {
        await workspace.close()
      }
    })

    test('刷新失败不发布半棵树，稳定读不访问平台，下一代只加载变化正文', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const files: ProjectFiles = workspace.files
        await workspace.write('a.code', 'old')
        await workspace.write('b.code', 'keep')
        const first: ProjectFileTree = (await files.capture()).tree
        await workspace.write('a.code', 'new')
        const reads: MockInstance<PlatformFiles['read']> = vi.spyOn(workspace.platform, 'read')
        const stats: MockInstance<typeof fs.promises.lstat> = vi.spyOn(fs.promises, 'lstat')
        const bytes: Uint8Array = first.read('a.code')
        assert.equal(new TextDecoder().decode(bytes), 'old')
        bytes.fill(0)
        assert.equal(stats.mock.calls.length, 0)
        assert.equal(reads.mock.calls.length, 0)
        reads.mockRejectedValueOnce(new Error('read failed'))
        await expect(files.capture()).rejects.toThrow('read failed')
        assert.equal(files.current, first)
        assert.equal(new TextDecoder().decode(first.read('a.code')), 'old')
        const next: ProjectFileTree = (await files.capture()).tree
        assert.equal(new TextDecoder().decode(next.read('a.code')), 'new')
        assert.deepEqual(reads.mock.calls, [['a.code'], ['a.code']])
        assert.equal(first.content('b.code'), next.content('b.code'))
        assert.notEqual(first.content('a.code'), next.content('a.code'))
      } finally {
        await workspace.close()
      }
    })

    test('目录元数据读取真实并发执行', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      const original: typeof fs.promises.lstat = fs.promises.lstat
      let active: number = 0
      let peak: number = 0
      const spy: MockInstance<typeof fs.promises.lstat> = vi.spyOn(fs.promises, 'lstat')
      spy.mockImplementation(
        async (
          fullPath: Parameters<typeof fs.promises.lstat>[0],
          options: Parameters<typeof fs.promises.lstat>[1],
        ): ReturnType<typeof fs.promises.lstat> => {
          active += 1
          peak = Math.max(peak, active)
          try {
            return await original(fullPath, options)
          } finally {
            active -= 1
          }
        },
      )
      try {
        for (let index: number = 0; index < 8; index += 1)
          await workspace.write(`entry-${String(index)}.code`, 'value')
        await files.capture()
        assert.ok(peak > 1)
      } finally {
        spy.mockRestore()
        await workspace.close()
      }
    })
  }
}

/** @anchor workspace-file-paths */
export class FilePathTests {
  private constructor() {}

  static {
    test('枚举后删除的条目不影响其他条目的元数据', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('ui.canvas.guid', 'a'.repeat(32))
        await workspace.write('retained.code', 'retained')
        const removedFullPath: string = join(workspace.fullPath, 'ui.canvas.guid')
        const nativeLstat: typeof fs.promises.lstat = fs.promises.lstat
        const spy: MockInstance<typeof fs.promises.lstat> = vi
          .spyOn(fs.promises, 'lstat')
          .mockImplementation(
            async (
              ...args: Parameters<typeof fs.promises.lstat>
            ): ReturnType<typeof fs.promises.lstat> => {
              if (args[0] === removedFullPath) await unlink(removedFullPath)
              return nativeLstat(...args)
            },
          )
        try {
          const entries: readonly FileMetadata[] = (await workspace.files.capture()).tree.directory(
            '.',
          )
          assert.deepEqual(
            entries.map((entry: FileMetadata): string => entry.relativePath),
            ['retained.code'],
          )
        } finally {
          spy.mockRestore()
        }
        await assert.rejects(stat(removedFullPath), { code: 'ENOENT' })
        assert.equal(await readFile(join(workspace.fullPath, 'retained.code'), 'utf8'), 'retained')
      } finally {
        await workspace.close()
      }
    })

    test('目录与正文一起发布，硬链接按路径保留', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write('z.code', 'z')
        await link(join(workspace.fullPath, 'z.code'), join(workspace.fullPath, 'a.code'))
        const tree: ProjectFileTree = (await files.capture()).tree
        const entries: readonly FileMetadata[] = tree.directory('.')
        assert.deepEqual(
          entries.map((entry: FileMetadata): string => entry.relativePath),
          ['a.code', 'z.code'],
        )
        assert.equal(
          entries.every((entry: FileMetadata): boolean => entry.kind === EntityFileKind.File),
          true,
        )
        await mkdir(join(workspace.fullPath, 'nested'))
        assert.deepEqual(tree.directory('.'), entries)
        const next: ProjectFileTree = (await files.capture()).tree
        assert.deepEqual(
          next.directory('.').map((entry: FileMetadata): string => entry.relativePath),
          ['a.code', 'nested', 'z.code'],
        )
        assert.throws((): ReturnType<typeof tree.directory> => tree.directory('z.code'))
      } finally {
        await workspace.close()
      }
    })

    test('非法路径和工程根修改直接失败', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await files.capture()
        for (const relativePath of [
          '',
          '../outside',
          'a//b',
          'a\\b',
          './a',
          'a/./b',
          'a/../b',
          'a\0b',
          workspace.fullPath,
        ]) {
          assert.throws((): ReturnType<typeof files.current.metadata> =>
            files.current.metadata(relativePath),
          )
        }
        await assert.rejects(files.remove('.', 'root'))
        await assert.rejects(files.removeDirectory('.'))
        await assert.rejects(files.makeDirectory('.'))
      } finally {
        await workspace.close()
      }
    })

    test('枚举与查找跳过隐藏项、依赖目录和工程内外的链接', async (): Promise<void> => {
      const outside: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await outside.write('external.code', 'outside')
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const files: ProjectFiles = workspace.files
        try {
          await mkdir(join(workspace.fullPath, 'nested'))
          await workspace.write('nested/source.code', 'inside')
          await symlink(
            join(workspace.fullPath, 'nested'),
            join(workspace.fullPath, 'alias'),
            'junction',
          )
          await symlink(outside.fullPath, join(workspace.fullPath, 'outside'), 'junction')
          await workspace.write('.gitignore', 'ignored')
          for (const name of ['.git', '.svn', '.cache', 'node_modules']) {
            await mkdir(join(workspace.fullPath, 'nested', name))
            await workspace.write(`nested/${name}/unrelated.code`, 'ignored')
          }
          await symlink(
            join(workspace.fullPath, 'missing'),
            join(workspace.fullPath, 'nested/dangling'),
            'junction',
          )
          await symlink(
            join(workspace.fullPath, 'nested'),
            join(workspace.fullPath, 'nested/cycle'),
            'junction',
          )
          assert.deepEqual(
            (await files.capture()).tree
              .directory('.')
              .map((entry: FileMetadata): string => entry.relativePath),
            ['nested'],
          )
          const tree: ProjectFileTree = files.current
          assert.deepEqual(
            tree.directory('nested').map((entry: FileMetadata): string => entry.relativePath),
            ['nested/source.code'],
          )
          for (const relativePath of [
            'alias',
            'alias/source.code',
            'outside/external.code',
            'nested/cycle/source.code',
            'nested/dangling',
            '.gitignore',
            'nested/.svn',
            'nested/node_modules/unrelated.code',
          ])
            assert.ok(Option.isNone(tree.find(relativePath)))
          await expect(
            files.write('outside/new.code', new TextEncoder().encode('x'), Option.none()),
          ).rejects.toThrow('路径不在工程维护范围')
        } finally {
          await workspace.close()
        }
      } finally {
        await outside.close()
      }
    })

    test('写入与删除不得经过工程内链接', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await mkdir(join(workspace.fullPath, 'nested'))
        await workspace.write('nested/source.code', 'inside')
        await symlink(
          join(workspace.fullPath, 'nested'),
          join(workspace.fullPath, 'alias'),
          'junction',
        )
        await files.capture()
        await expect(
          files.write('alias/source.code', new TextEncoder().encode('updated'), Option.none()),
        ).rejects.toThrow('路径不在工程维护范围')
        await expect(files.removeDirectory('alias')).rejects.toThrow('路径不在工程维护范围')
        assert.equal(
          await readFile(join(workspace.fullPath, 'nested/source.code'), 'utf8'),
          'inside',
        )
      } finally {
        await workspace.close()
      }
    })
  }
}

/** @anchor workspace-file-writes */
export class FileWriteTests {
  private constructor() {}

  static {
    test('替换失败立即交付原生错误并清除暂存，原稿保持不变', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('source.code', 'old')
        const before: FileMetadata = (await workspace.files.capture()).tree.metadata('source.code')
        const failure: Error = Object.assign(new Error('occupied'), { code: 'EPERM' })
        const rename: MockInstance<typeof fs.renameSync> = vi
          .spyOn(fs, 'renameSync')
          .mockImplementationOnce((): never => {
            throw failure
          })
        try {
          await assert.rejects(
            workspace.files.write('source.code', Buffer.from('new'), Option.some(before.revision)),
            { code: 'EPERM' },
          )
        } finally {
          rename.mockRestore()
        }
        assert.equal(await readFile(join(workspace.fullPath, 'source.code'), 'utf8'), 'old')
        assert.deepEqual(await readdir(workspace.fullPath), ['source.code'])
      } finally {
        await workspace.close()
      }
    })

    test('四类原语支持实体层自行编排，失败保留已完成结果', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await files.makeDirectory('nested')
        const revision: string = await files.write(
          'nested/value.code',
          new TextEncoder().encode('value'),
          Option.none(),
        )
        assert.equal((await files.capture()).tree.metadata('nested/value.code').revision, revision)
        await assert.rejects(files.removeDirectory('nested'))
        assert.equal(await readFile(join(workspace.fullPath, 'nested/value.code'), 'utf8'), 'value')
        await assert.rejects(files.remove('nested', revision))
        await files.remove('nested/value.code', revision)
        await files.removeDirectory('nested')
        await assert.rejects(stat(join(workspace.fullPath, 'nested')))
        await assert.rejects(files.remove('missing.code', revision))
        await assert.rejects(files.removeDirectory('missing-directory'))
        await assert.rejects(
          files.write('missing-parent/value.code', new Uint8Array(1), Option.none()),
        )
      } finally {
        await workspace.close()
      }
    })

    test('候选新文件与外部创建争用时保留外部文件', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const bytes: Uint8Array = new TextEncoder().encode('toolkit')
        await workspace.write('asset.canvas.guid', 'a'.repeat(32))
        await expect(
          workspace.files.write('asset.canvas.guid', bytes, Option.none()),
        ).rejects.toThrow('EEXIST')
        assert.equal(
          await readFile(join(workspace.fullPath, 'asset.canvas.guid'), 'utf8'),
          'a'.repeat(32),
        )
        assert.deepEqual(await readdir(workspace.fullPath), ['asset.canvas.guid'])
      } finally {
        await workspace.close()
      }
    })

    test('候选暂存期间另一进程原子保存时保留其正文和伴生', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const sync: typeof fs.fsync = fs.fsync
      try {
        const sourceFullPath: string = join(workspace.fullPath, 'source.code')
        const companionFullPath: string = sourceFullPath + '.guid'
        await workspace.write('source.code', 'original')
        await workspace.write('source.code.guid', 'a'.repeat(32))
        const original: FileMetadata = (await workspace.files.capture()).tree.metadata(
          'source.code',
        )
        const pause: MockInstance<typeof fs.fsync> = vi
          .spyOn(fs, 'fsync')
          .mockImplementationOnce(
            (descriptor: number, callback: (error: NodeJS.ErrnoException | null) => void): void => {
              execFileSync(
                process.execPath,
                [
                  '-e',
                  'const {writeFileSync, renameSync} = require("node:fs"); const target = process.argv[1]; writeFileSync(target + ".game-save", "external-save"); renameSync(target + ".game-save", target)',
                  sourceFullPath,
                ],
                { windowsHide: true, timeout: 5000 },
              )
              sync(descriptor, callback)
            },
          )
        try {
          await expect(
            workspace.files.write(
              'source.code',
              Buffer.from('toolkit-edit'),
              Option.some(original.revision),
            ),
          ).rejects.toThrow('候选文件基准已变化')
        } finally {
          pause.mockRestore()
        }
        assert.equal(await readFile(sourceFullPath, 'utf8'), 'external-save')
        assert.equal(await readFile(companionFullPath, 'utf8'), 'a'.repeat(32))
        assert.deepEqual(await readdir(workspace.fullPath), ['source.code', 'source.code.guid'])
      } finally {
        await workspace.close()
      }
    })

    test('过期基准禁止覆盖和删除外部新版本', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const files: ProjectFiles = workspace.files
      try {
        await workspace.write('source.code', 'original')
        const before: FileMetadata = (await files.capture()).tree.metadata('source.code')
        await workspace.write('source.code', 'external-save')
        await expect(
          files.write('source.code', Buffer.from('new'), Option.some(before.revision)),
        ).rejects.toThrow('候选文件基准已变化')
        await expect(files.remove('source.code', before.revision)).rejects.toThrow(
          '候选文件基准已变化',
        )
        assert.equal(
          await readFile(join(workspace.fullPath, 'source.code'), 'utf8'),
          'external-save',
        )
      } finally {
        await workspace.close()
      }
    })
  }
}

type FileError = Parameters<NonNullable<Parameters<typeof fs.close>[1]>>[0]

enum WriteOverload {
  String = 'string',
  Buffer = 'buffer',
  Options = 'options',
}

/** @anchor workspace-file-test-resources */
export class FileResourceTests {
  private constructor() {}

  static {
    test('夹具替换文件保持完整正文且不执行磁盘同步', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      const sync: MockInstance<typeof fs.fsync> = vi.spyOn(fs, 'fsync')
      try {
        await workspace.write('source.code', 'first')
        await workspace.write('source.code', 'replacement')
        assert.equal(await readFile(join(workspace.fullPath, 'source.code'), 'utf8'), 'replacement')
        assert.deepEqual(await readdir(workspace.fullPath), ['source.code'])
        assert.equal(sync.mock.calls.length, 0)
      } finally {
        sync.mockRestore()
        await workspace.close()
      }
    })

    test.each(Object.values(WriteOverload))(
      '写入统计保留 fs.write 的 %s 重载及真实字节',
      async (kind: WriteOverload): Promise<void> => {
        const workspace: FileTestWorkspace = await FileTestWorkspace.make()
        const fullPath: string = join(workspace.fullPath, 'overload.txt')
        const content: string = '原文 😀'
        const bytes: Buffer = Buffer.from(content)
        const descriptor: number = fs.openSync(fullPath, 'wx')
        try {
          const before: number = workspace.writtenBytes()
          const completion: PromiseWithResolvers<readonly [number, unknown]> =
            Promise.withResolvers()
          const done: (error: FileError, count: number, result: unknown) => void = (
            error: FileError,
            count: number,
            result: unknown,
          ): void => {
            if (error !== null) completion.reject(error)
            else completion.resolve([count, result])
          }
          switch (kind) {
            case WriteOverload.String:
              fs.write(descriptor, content, done)
              break
            case WriteOverload.Buffer:
              fs.write(descriptor, bytes, 0, bytes.length, null, done)
              break
            case WriteOverload.Options:
              fs.write(descriptor, bytes, { offset: 0, length: bytes.length, position: null }, done)
              break
          }
          const [written, output]: readonly [number, unknown] = await completion.promise
          assert.equal(written, bytes.length)
          assert.equal(output, kind === WriteOverload.String ? content : bytes)
          assert.equal(workspace.writtenBytes() - before, bytes.length)
          assert.deepEqual(await readFile(fullPath), bytes)
        } finally {
          try {
            fs.closeSync(descriptor)
          } finally {
            await workspace.close()
          }
        }
      },
    )

    test('写入统计保留真实 IO 错误并保持字节计数', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const descriptor: number = fs.openSync(join(workspace.fullPath, 'closed.txt'), 'wx')
        fs.closeSync(descriptor)
        const before: number = workspace.writtenBytes()
        const completion: PromiseWithResolvers<FileError> = Promise.withResolvers()
        fs.write(descriptor, '失败写入', (cause: FileError): void => {
          completion.resolve(cause)
        })
        const error: FileError = await completion.promise
        assert.ok(error !== null)
        assert.equal(error.code, 'EBADF')
        assert.equal(workspace.writtenBytes(), before)
        assert.equal(await readFile(join(workspace.fullPath, 'closed.txt'), 'utf8'), '')
      } finally {
        await workspace.close()
      }
    })

    test('独占资源在成功和失败后释放，另一实例保持可读', async (): Promise<void> => {
      const other: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await other.write('retained.code', 'retained')
        for (const fails of [false, true]) {
          const workspace: FileTestWorkspace = await FileTestWorkspace.make()
          const failure: Error = new Error('资源内操作失败')
          try {
            await workspace.write('source.code', 'source')
            assert.notEqual(workspace.fullPath, other.fullPath)
            if (fails) throw failure
          } catch (cause: unknown) {
            assert.equal(cause, failure)
            assert.equal(fails, true)
          } finally {
            await workspace.close()
          }
          await assert.rejects(stat(workspace.fullPath), { code: 'ENOENT' })
          assert.equal(await readFile(join(other.fullPath, 'retained.code'), 'utf8'), 'retained')
        }
      } finally {
        await other.close()
      }
      await assert.rejects(stat(other.fullPath), { code: 'ENOENT' })
    })
  }
}
