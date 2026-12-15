import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { expect, test, vi, type MockInstance } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { Option } from 'effect'
import { OneClickSetup } from '../../../src/frontend/host/OneClickSetup.ts'
import type { SetupPlan } from '../../../src/frontend/host/OneClickSetup.ts'
import { SetupTargets } from '../../../src/frontend/host_client/SetupTargets.ts'
import type { SetupCard, SetupTarget } from '../../../src/frontend/host_client/SetupTargets.ts'
import { SetupCardId, SetupTargetId } from '../../../src/frontend/host_client/SetupTargets.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import pino from 'pino'

/** @anchor frontend-setup */
export class OneClickSetupTest {
  private constructor() {}

  static {
    test('配置写入与工程扫描交错时只保留正式指引的 GUID', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/configuration-scan-'))
      try {
        const guid: string = 'a'.repeat(32)
        const settingsGuid: string = 'b'.repeat(32)
        await writeFile(
          join(workspaceFullPath, 'setting.json'),
          '{"guid":"config","name":"配置","mainMap":""}',
        )
        await writeFile(join(workspaceFullPath, 'setting.json.guid'), settingsGuid)
        await writeFile(join(workspaceFullPath, 'AGENTS.md'), '# 项目指引\n')
        await writeFile(join(workspaceFullPath, 'AGENTS.md.guid'), guid)
        const setup: OneClickSetup = new OneClickSetup({
          workspaceFullPath,
          homeFullPath: join(workspaceFullPath, 'home'),
          skillSourceFullPath: resolve('res/QuillKit'),
          guideSourceFullPath: resolve('res/QuillKit/workspace-guide.md'),
        })
        const staged: PromiseWithResolvers<void> = Promise.withResolvers()
        const scanned: PromiseWithResolvers<void> = Promise.withResolvers()
        const rename: typeof fs.rename = fs.rename
        const barrier: MockInstance<typeof fs.rename> = vi
          .spyOn(fs, 'rename')
          .mockImplementationOnce((...args: Parameters<typeof fs.rename>): void => {
            staged.resolve()
            void scanned.promise.then((): void => {
              rename(...args)
            })
          })
        const saving: Promise<void> = setup.applyCard(
          SetupCardId.WorkspaceFiles,
          'http://127.0.0.1:5050/mcp',
        )
        let duringSave: string[]
        try {
          await Promise.race([staged.promise, saving])
          assert.equal(await readFile(join(workspaceFullPath, 'AGENTS.md'), 'utf8'), '# 项目指引\n')
          const host: Host = await Host.open(
            workspaceFullPath,
            ViewMode.Memory,
            pino({ enabled: false }),
          )
          try {
            duringSave = (await readdir(workspaceFullPath))
              .filter((name: string): boolean => name.endsWith('.guid'))
              .sort()
          } finally {
            await host.close()
          }
        } finally {
          scanned.resolve()
          try {
            await saving
          } finally {
            barrier.mockRestore()
          }
        }
        const afterSave: string[] = (await readdir(workspaceFullPath))
          .filter((name: string): boolean => name.endsWith('.guid'))
          .sort()
        assert.deepEqual(duringSave, ['AGENTS.md.guid', 'setting.json.guid'])
        assert.deepEqual(afterSave, ['AGENTS.md.guid', 'setting.json.guid'])
        assert.ok(
          (await readFile(join(workspaceFullPath, 'AGENTS.md'), 'utf8')).includes('# 项目指引\n\n'),
        )
        assert.equal(await readFile(join(workspaceFullPath, 'AGENTS.md.guid'), 'utf8'), guid)
        assert.ok(
          (await readdir(workspaceFullPath)).every(
            (name: string): boolean => !name.startsWith('.toolkit-write-'),
          ),
        )
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test('工作区及 Pi 配置按实际文件切换状态并保留现有内容', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const workspaceFullPath: string = await mkdtemp(resolve('_build/tests/frontend-cards-'))
      try {
        const guideSourceFullPath: string = resolve('res/QuillKit/workspace-guide.md')
        const setup: OneClickSetup = new OneClickSetup({
          workspaceFullPath,
          homeFullPath: join(workspaceFullPath, 'home'),
          skillSourceFullPath: resolve('res/QuillKit'),
          guideSourceFullPath,
        })
        const endpoint: string = 'http://127.0.0.1:5050/mcp'
        const inspect: (id: SetupCard['id']) => Promise<SetupCard> = async (
          id: SetupCard['id'],
        ): Promise<SetupCard> =>
          Option.getOrThrow(
            Option.fromUndefinedOr(
              (await setup.inspect(endpoint)).find((card: SetupCard): boolean => card.id === id),
            ),
          )
        const gitignoreFullPath: string = join(workspaceFullPath, '.gitignore')
        const attributesFullPath: string = join(workspaceFullPath, '.gitattributes')
        const agentsFullPath: string = join(workspaceFullPath, 'AGENTS.md')
        const ignoreRules: string = 'temp/\r\ntemp/quillkit/mcp.log\r\nprivate/\r\n.vscode/\r\n'
        await writeFile(gitignoreFullPath, ignoreRules)
        await writeFile(attributesFullPath, '*.png -text\r\n*.code eol=crlf\r\n')
        await writeFile(agentsFullPath, '# 项目自己的指引\n')
        const initialCards: readonly SetupCard[] = await setup.inspect(endpoint)
        const initialWorkspace: SetupCard = Option.getOrThrow(
          Option.fromUndefinedOr(initialCards[0]),
        )
        assert.equal(initialWorkspace.id, 'workspaceFiles')
        assert.equal(initialWorkspace.canApply, true)
        assert.equal(initialWorkspace.detail, '需要写入：AGENTS.md、.gitignore、.gitattributes')
        assert.equal((await inspect(SetupCardId.Pi)).status, 'pending')
        await setup.applyCard(SetupCardId.WorkspaceFiles, endpoint)
        const expectedGuide: string = await readFile(guideSourceFullPath, 'utf8')
        assert.equal(await readFile(agentsFullPath, 'utf8'), '# 项目自己的指引\n\n' + expectedGuide)
        assert.equal(
          await readFile(gitignoreFullPath, 'utf8'),
          [
            'private/',
            'temp/*',
            '!temp/quillkit/',
            '!temp/quillkit/**',
            'temp/quillkit/views/**/*.draft',
            '.claude/',
            '.cursor/',
            '.gemini/',
            '.codex/',
            '.factory/',
            '.clinerules/',
            '.kilo/',
            '.crush/',
            '.vscode/',
            'trae/',
            'opencode.json',
            '',
          ].join('\n'),
        )
        assert.equal(
          await readFile(attributesFullPath, 'utf8'),
          '* text=auto\n*.png -text\n*.code eol=crlf\n* eol=lf\n',
        )
        assert.deepEqual((await readdir(workspaceFullPath)).sort(), [
          '.gitattributes',
          '.gitignore',
          'AGENTS.md',
        ])
        const claudeFullPath: string = join(workspaceFullPath, 'CLAUDE.md')
        await writeFile(claudeFullPath, '# Claude 自用指引\n')
        assert.equal((await inspect(SetupCardId.WorkspaceFiles)).status, 'ready')
        const revision: number = (await stat(agentsFullPath)).mtimeMs
        await setup.applyCard(SetupCardId.WorkspaceFiles, endpoint)
        assert.equal((await stat(agentsFullPath)).mtimeMs, revision)
        assert.equal(await readFile(claudeFullPath, 'utf8'), '# Claude 自用指引\n')
        const git: (args: readonly string[]) => string = (args: readonly string[]): string =>
          execFileSync('git', [...args], {
            cwd: workspaceFullPath,
            encoding: 'utf8',
            windowsHide: true,
          })
        git(['init', '--quiet'])
        git(['config', 'core.autocrlf', 'true'])
        await writeFile(join(workspaceFullPath, 'line.code'), '第一行\r\n第二行\r\n')
        const object: string = git(['hash-object', '-w', 'line.code']).trimEnd()
        assert.equal(git(['cat-file', '--filters', '--path=line.code', object]), '第一行\n第二行\n')
        assert.equal(git(['check-attr', 'text', '--', 'image.png']), 'image.png: text: unset\n')

        const piSettingsFullPath: string = join(workspaceFullPath, '.pi/settings.json')
        await mkdir(dirname(piSettingsFullPath))
        await writeFile(piSettingsFullPath, '{"packages":["../other-quillkit"],"theme":"dark"}')
        assert.equal((await inspect(SetupCardId.Pi)).status, 'pending')
        await setup.applyCard(SetupCardId.Pi, endpoint)
        assert.deepEqual(JSON.parse(await readFile(piSettingsFullPath, 'utf8')), {
          packages: ['../other-quillkit', 'npm:quillkit-pi'],
          theme: 'dark',
        })
        const pi: SetupCard = await inspect(SetupCardId.Pi)
        assert.equal(pi.status, 'ready')
        assert.equal(pi.canApply, false)
        const pinned: string = '{"packages":[{"source":"npm:quillkit-pi@0.1.0","skills":false}]}'
        await writeFile(piSettingsFullPath, pinned)
        assert.equal((await inspect(SetupCardId.Pi)).status, 'ready')
        await setup.applyCard(SetupCardId.Pi, endpoint)
        assert.equal(await readFile(piSettingsFullPath, 'utf8'), pinned)
        await writeFile(piSettingsFullPath, '{"packages":false}')
        assert.equal((await inspect(SetupCardId.Pi)).status, 'blocked')
      } finally {
        await rm(workspaceFullPath, { recursive: true })
      }
    })

    test('真实安装只改管理字段和 Skill，重复执行不写入', async (): Promise<void> => {
      await mkdir('_build/tests', { recursive: true })
      const directoryFullPath: string = await mkdtemp(resolve('_build/tests/frontend-setup-'))
      const skillText: string = '# QuillKit\n'
      const original: string = '{"unmanaged":{"enabled":true}}'
      let fileCount: number = 0
      let bytes: number = 0
      let maximum: number = 0
      try {
        const skillSourceFullPath: string = join(directoryFullPath, 'source')
        const homeFullPath: string = join(directoryFullPath, 'home')
        await mkdir(skillSourceFullPath)
        await mkdir(homeFullPath)
        await writeFile(join(skillSourceFullPath, 'SKILL.md'), skillText)
        fileCount += 1
        bytes += Buffer.byteLength(skillText)
        maximum = Buffer.byteLength(skillText)
        const target: SetupTarget = Option.getOrThrow(
          Option.fromNullishOr(
            SetupTargets.forEndpoint('http://127.0.0.1:5050/mcp').find(
              (entry: SetupTarget): boolean => entry.id === SetupTargetId.Cursor,
            ),
          ),
        )
        const configFullPath: string = join(directoryFullPath, target.configRelativePath)
        await mkdir(join(directoryFullPath, '.cursor'))
        await writeFile(configFullPath, original)
        fileCount += 1
        bytes += Buffer.byteLength(original)
        maximum = Math.max(maximum, Buffer.byteLength(original))
        const setup: OneClickSetup = new OneClickSetup({
          workspaceFullPath: directoryFullPath,
          homeFullPath,
          skillSourceFullPath,
          guideSourceFullPath: join(directoryFullPath, 'guide.md'),
        })
        const badEndpoint: SetupTarget = Option.getOrThrow(
          Option.fromUndefinedOr(
            SetupTargets.forEndpoint('file:///tmp/mcp').find(
              (entry: SetupTarget): boolean => entry.id === SetupTargetId.Cursor,
            ),
          ),
        )
        await expect(setup.plan(badEndpoint)).rejects.toThrow('MCP 地址须使用 HTTP 或 HTTPS')
        const plan: SetupPlan = await setup.plan(target)
        await setup.apply(plan)
        fileCount += 2
        bytes += Buffer.byteLength(plan.configuration.next) + Buffer.byteLength(skillText)
        maximum = Math.max(maximum, Buffer.byteLength(plan.configuration.next))
        assert.equal(
          await readFile(join(homeFullPath, '.cursor/skills/quillkit/SKILL.md'), 'utf8'),
          skillText,
        )
        assert.deepEqual(await readdir(join(directoryFullPath, '.cursor')), ['mcp.json'])
        assert.deepEqual(JSON.parse(await readFile(configFullPath, 'utf8')), {
          unmanaged: { enabled: true },
          mcpServers: { quillkit: { url: 'http://127.0.0.1:5050/mcp' } },
        })
        const modifiedAt: number = (await stat(configFullPath)).mtimeMs
        const skillModifiedAt: number = (
          await stat(join(homeFullPath, '.cursor/skills/quillkit/SKILL.md'))
        ).mtimeMs
        const skillFullPath: string = join(homeFullPath, '.cursor/skills/quillkit')
        await mkdir(join(skillFullPath, 'obsolete'))
        await writeFile(join(skillFullPath, 'obsolete/old.md'), 'old')
        await writeFile(join(dirname(skillFullPath), 'other-skill.md'), 'outside')
        await setup.apply(await setup.plan(target))
        assert.deepEqual(await readdir(skillFullPath), ['SKILL.md'])
        assert.equal(
          await readFile(join(dirname(skillFullPath), 'other-skill.md'), 'utf8'),
          'outside',
        )
        assert.equal(
          (await stat(join(homeFullPath, '.cursor/skills/quillkit/SKILL.md'))).mtimeMs,
          skillModifiedAt,
        )
        assert.equal((await stat(configFullPath)).mtimeMs, modifiedAt)
      } finally {
        await rm(directoryFullPath, { recursive: true })
        process.stdout.write(
          `前端配置测试实际写入：${String(fileCount)} 文件，累计 ${String(bytes)} 字节，最大 ${String(maximum)} 字节；重复执行新增 0 字节\n`,
        )
      }
    })

    test.each<readonly [SetupTarget['id'], string, string]>([
      [SetupTargetId.ClaudeCode, '{"mcpServers":{"another":false}}', 'mcpServers'],
      [SetupTargetId.Codex, '[mcp_servers]\nanother = false', 'mcp_servers'],
      [SetupTargetId.Cursor, '{"mcpServers":{"another":false}}', 'mcpServers'],
    ])(
      '一键配置 %s 拒绝损坏的 MCP 服务表',
      async (id: SetupTarget['id'], original: string, field: string): Promise<void> => {
        await mkdir('_build/tests', { recursive: true })
        const directoryFullPath: string = await mkdtemp(resolve('_build/tests/frontend-setup-'))
        try {
          const target: SetupTarget = Option.getOrThrow(
            Option.fromUndefinedOr(
              SetupTargets.forEndpoint('http://127.0.0.1:5050/mcp').find(
                (entry: SetupTarget): boolean => entry.id === id,
              ),
            ),
          )
          const configFullPath: string = join(directoryFullPath, target.configRelativePath)
          await mkdir(dirname(configFullPath), { recursive: true })
          await writeFile(configFullPath, original)
          const setup: OneClickSetup = new OneClickSetup({
            workspaceFullPath: directoryFullPath,
            homeFullPath: directoryFullPath,
            skillSourceFullPath: join(directoryFullPath, 'source'),
            guideSourceFullPath: join(directoryFullPath, 'guide.md'),
          })
          await assert.rejects(
            setup.plan(target),
            (cause: unknown): boolean => cause instanceof Error && cause.message.includes(field),
          )
          assert.equal(await readFile(configFullPath, 'utf8'), original)
          await assert.rejects(stat(join(directoryFullPath, target.skillRelativePath)), {
            code: 'ENOENT',
          })
        } finally {
          await rm(directoryFullPath, { recursive: true })
        }
      },
    )
  }
}
