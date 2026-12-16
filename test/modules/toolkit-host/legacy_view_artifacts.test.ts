import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import assert from 'node:assert/strict'
import type { Dirent } from 'node:fs'
import { mkdir, readdir, readFile, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import { CanvasConverter } from '@quillkit/host/canvas'
import { Option } from 'effect'
import pino from 'pino'
import ts from 'typescript'
import { test, vi } from 'vitest'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { CanvasPreviewFont } from '../../../src/toolkit/workspace/delivery/inspection/preview/CanvasPreviewInputs.ts'
import { SdkDocument } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { CpuTestBackend } from '../canvas-render-support/CpuTestBackend.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { LintSeverity } from '../../../src/toolkit/script/lint/LintContracts.ts'

export class LegacyViewArtifactsTest {
  private constructor() {}

  private static readonly revision: string = 'c199b0e8ee7dfc055b5c55d582e2fcab34ab7526'
  private static readonly deviceRelativePath: string = 'views/demo.map_/0.ts'
  private static readonly content: readonly string[] = [
    'bescript_reference/CodeRepo.ts',
    'bescript_reference/custom-logic.d.ts',
  ]

  // @not-escape 这些是固定旧版样本的逐字节补丁，只登记用户授权的成员变化。
  private static readonly approvedDeviceEdits: readonly (readonly [string, string])[] = [
    [' * - outer: Map Map_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n', ''],
    ['namespace Map_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'namespace demo'],
    ['BeBool.fromBeConst("1")', 'new BeBool.Const(true)'],
    ['     * name: Hello\n', ''],
    [
      '     * potentialPreviewPath: temp/toolkit/views/demo.map_/0/scripts/Hello_inline_{N}.png\n',
      '',
    ],
    ['         * name: Tick\n', ''],
    [
      '         * potentialPreviewPath: temp/toolkit/views/demo.map_/0/event_start/Tick_inline_{N}.png\n',
      '',
    ],
    [
      '    @bsVar({ name: "state" })\n    private state: BeBool = BeBool.GlobalVarInitialize();',
      '    readonly #globals = {\n      state: BeBool.GlobalVarInitialize(),\n    };',
    ],
    [
      [
        '        Tick: BeScript({ name: "Tick" })(function (this: Device_anonymous_0) {',
        '          G.debug.enable(this.state);',
        '          return;',
        '        })',
      ].join('\n'),
      [
        '        Tick: BeScript({ name: "Tick" })(function (this: Device_anonymous_0) {',
        '          G.debug.enable(this.#globals.state);',
        '          return;',
        '        })',
      ].join('\n'),
    ],
  ]

  private static async expectedDevice(): Promise<Buffer> {
    const fixture: Buffer = await readFile('test/data/legacy-view/device-with-members.ts.txt')
    // 文本夹具以换行结尾；旧版产物在最后一个右括号处结束。
    const original: Buffer = fixture.subarray(0, -1)
    assert.equal(fixture.at(-1), 10)
    let expected: string = original.toString('utf8')
    for (const [before, after] of LegacyViewArtifactsTest.approvedDeviceEdits) {
      assert.equal(expected.split(before).length, 2, '旧版样本必须恰好包含一处授权改动的原文')
      expected = expected.replace(before, (): string => after)
    }
    return Buffer.from(expected)
  }

  static {
    test('同一工程的工作区派生产物与固定旧版逐路径、逐字节一致', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const mapGuid: string = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
        const settingGuid: string = '0123456789abcdef0123456789abcdef'
        const script: string =
          'begincodeV2\nname:Hello\nlines:\nfun debug.enable(Bool 1)\nendcode\n'
        await Promise.all(
          ['demo.map_/0/scripts', 'demo.map_/0/event_start', 'library/my-tools', 'textures'].map(
            async (directory: string): Promise<void> => {
              await mkdir(join(workspace.fullPath, directory), { recursive: true })
            },
          ),
        )
        const inputs: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid:' + settingGuid + '\nname:test\nmainMap:' + mapGuid],
          ['setting.json.guid', settingGuid],
          ['panel.canvas.guid', '33333333333333333333333333333333'],
          ['demo.map.guid', mapGuid],
          ['demo.map_/demo.map.guid', mapGuid],
          ['demo.map_/map.json', '{"list":[]}'],
          ['demo.map_/mech.json', '{"list":["0-0"]}'],
          ['demo.map_/0/device.json', 'type: 0'],
          ['demo.map_/0/vars.json', '[{"name":"state","type":"Bool"}]'],
          ['demo.map_/0/scripts/list.json', '["Hello"]'],
          ['demo.map_/0/scripts/Hello.code', script],
          ['demo.map_/0/event_start/list.json', '["Tick"]'],
          [
            'demo.map_/0/event_start/Tick.code',
            'begincodeV2\nname:Tick\nlines:\nfun debug.enable(var state)\nendcode\n',
          ],
          ['library/Hello.code', script],
          ['library/Hello.code.guid', '11111111111111111111111111111111'],
          [
            'library/my-tools/3-name.code',
            'begincodeV2\nname:Run\nlines:\nfun debug.enable(Bool 1)\n\nfun debug.enable(Bool 0)\nendcode\n',
          ],
          ['library/my-tools/3-name.code.guid', '44444444444444444444444444444444'],
          [
            'textures/swatch.png.guid',
            'guid:"22222222222222222222222222222222"\nmaxTextureSize:64\n',
          ],
        ]
        await Promise.all([
          ...inputs.map(([relativePath, content]: (typeof inputs)[number]): Promise<void> =>
            workspace.write(relativePath, content),
          ),
          workspace.write('demo.map', Uint8Array.of(1, 2, 3, 4)),
          workspace.write(
            'panel.canvas',
            CanvasConverter.toBinary(CanvasTsx.read('export default <Canvas name="Panel" />;')),
          ),
          workspace.write(
            'textures/swatch.png',
            Buffer.from(
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQioAAAAASUVORK5CYII=',
              'base64',
            ),
          ),
        ])
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [],
          }),
        )
        try {
          const toolkitFullPath: string = join(workspace.fullPath, 'temp/quillkit')
          const actual: Set<string> = new Set(
            (await readdir(toolkitFullPath, { recursive: true, withFileTypes: true })).map(
              (entry: Dirent): string =>
                relative(toolkitFullPath, join(entry.parentPath, entry.name)).split(sep).join('/') +
                (entry.isDirectory() ? '/' : ''),
            ),
          )
          const expected: Set<string> = new Set([
            'bescript_reference/',
            'views/',
            'views/demo.map_/',
            LegacyViewArtifactsTest.deviceRelativePath,
            'views/panel.tsx',
            'views/panel.png',
            'bescript_reference/sdk.ts',
            'bescript_reference/palette.d.ts',
            'tsconfig.json',
            'bescript_reference/canvas.ts',
            'bescript_reference/CanvasRenderer.ts',
            ...LegacyViewArtifactsTest.content,
          ])
          for (const relativePath of LegacyViewArtifactsTest.content) {
            if (!actual.has(relativePath)) continue
            const bytes: Buffer = await readFile(join(toolkitFullPath, relativePath))
            if (relativePath.endsWith('.ts')) assert.notEqual(bytes.at(-1), 10, relativePath)
          }
          const deviceRelativePath: string = LegacyViewArtifactsTest.deviceRelativePath
          const repository: string = await readFile(
            join(toolkitFullPath, 'bescript_reference/CodeRepo.ts'),
            'utf8',
          )
          const parsedRepository: ts.SourceFile = ts.createSourceFile(
            'CodeRepo.ts',
            repository,
            ts.ScriptTarget.ES2022,
            true,
          )
          const namespace: ts.ModuleDeclaration = Option.getOrThrow(
            Option.fromUndefinedOr(parsedRepository.statements.find(ts.isModuleDeclaration)),
          )
          assert.ok(namespace.body !== undefined && ts.isModuleBlock(namespace.body))
          const library: ts.ModuleDeclaration = Option.getOrThrow(
            Option.fromUndefinedOr(namespace.body.statements.find(ts.isModuleDeclaration)),
          )
          assert.ok(ts.isIdentifier(library.name))
          assert.equal(library.name.text, 'library')
          assert.ok(library.body !== undefined && ts.isModuleBlock(library.body))
          const declaration: ts.FunctionDeclaration = Option.getOrThrow(
            Option.fromUndefinedOr(library.body.statements.find(ts.isFunctionDeclaration)),
          )
          assert.equal(declaration.name?.text, 'Hello')
          assert.equal(
            ts.getJSDocCommentsAndTags(declaration).find(ts.isJSDoc)?.comment,
            'sourcePath: library/Hello.code',
          )
          if (actual.has(deviceRelativePath)) {
            const bytes: Buffer = await readFile(join(toolkitFullPath, deviceRelativePath))
            assert.equal(
              bytes.toString('utf8'),
              (await LegacyViewArtifactsTest.expectedDevice()).toString('utf8'),
              deviceRelativePath,
            )
          }
          assert.deepEqual(
            {
              missing: [...expected]
                .filter((relativePath: string): boolean => !actual.has(relativePath))
                .sort(),
              extra: [...actual]
                .filter((relativePath: string): boolean => !expected.has(relativePath))
                .sort(),
            },
            { missing: [], extra: [] },
            '工作区派生产物偏离旧版 ' + LegacyViewArtifactsTest.revision,
          )
          const signal: AbortSignal = AbortSignal.timeout(10000)
          const initial: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            signal,
            'support-diagnostics',
          )
          assert.equal(initial.tsc.status, 'checked')
          assert.deepEqual(initial.tsc.diagnostics, [])
          await workspace.write(
            'demo.map_/0/scripts/Hello.code',
            'begincodeV2\nname:Hello\nlines:\nif{fun create.bool(Bool 1)\n  Bool branchValue=fun create.bool(Bool 1)\n}\nfun debug.enable(var branchValue)\nendcode\n',
          )
          await vi.waitFor(
            async (): Promise<void> => {
              assert.ok(
                (
                  await readFile(
                    join(toolkitFullPath, LegacyViewArtifactsTest.deviceRelativePath),
                    'utf8',
                  )
                ).includes('branchValue'),
              )
            },
            { timeout: 5000 },
          )
          const result: typeof initial = await host.readDiagnostics(
            signal,
            'view-lifecycle-diagnostic',
          )
          assert.deepEqual(
            result.diagnostics.filter(
              (item: (typeof result.diagnostics)[number]): boolean =>
                item.severity === LintSeverity.Error || item.severity === LintSeverity.Fatal,
            ),
            [],
          )
          assert.deepEqual(
            result.tsc.diagnostics.map(
              (
                item: (typeof result.tsc.diagnostics)[number],
              ): readonly [string, string, string] => [
                item.code,
                Option.getOrThrow(item.sourceRelativePath),
                item.message,
              ],
            ),
            [
              [
                'TS2454',
                'temp/quillkit/' + LegacyViewArtifactsTest.deviceRelativePath,
                "Variable 'branchValue' is used before being assigned.",
              ],
            ],
          )
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('独立 TSX 保留布局字节并发布首帧及类型声明', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid:empty\nname:test\nmainMap:""')
        const input: Buffer = await readFile(
          'test/data/projects/姓氏玩法/布局/通用组件/UI_背景图_3D.canvas',
        )
        await workspace.write('panel.canvas', input)
        await workspace.write('panel.canvas.guid', '33333333333333333333333333333333')
        const texture: Buffer = await readFile('test/data/canvas-render/level-select.png')
        await workspace.write('background.png', texture)
        await workspace.write('background.png.guid', '0529a38c5b04477e84e4d1e4d9251e2d')
        await mkdir(join(workspace.fullPath, 'temp/quillkit/views'), { recursive: true })
        await mkdir(join(workspace.fullPath, 'temp/quillkit/canvas_render'), { recursive: true })
        await workspace.write('temp/quillkit/stale.txt', 'stale')
        await workspace.write('temp/quillkit/views/stale.js', 'window.STALE = true;')
        await workspace.write('temp/quillkit/canvas_render/stale.js', 'window.STALE = true;')
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.none(),
          Option.some({
            backend: (): ReturnType<typeof CpuTestBackend.initialize> =>
              CpuTestBackend.initialize(),
            fonts: [await CanvasPreviewFont.load('res/fonts/Alibaba-Puhui_Medium.ttf')],
          }),
        )
        try {
          const viewsFullPath: string = join(workspace.fullPath, 'temp/quillkit/views')
          const canvasArtifacts: readonly string[] = (await readdir(viewsFullPath)).sort()
          await assert.rejects(stat(join(workspace.fullPath, 'temp/quillkit/stale.txt')), {
            code: 'ENOENT',
          })
          await assert.rejects(stat(join(workspace.fullPath, 'temp/quillkit/views/stale.js')), {
            code: 'ENOENT',
          })
          await assert.rejects(stat(join(workspace.fullPath, 'temp/quillkit/canvas_render')), {
            code: 'ENOENT',
          })
          const htmlFullPath: string = join(viewsFullPath, 'panel.tsx')
          const html: string = await readFile(htmlFullPath, 'utf8')
          assert.equal(html.at(-1), ';')
          assert.deepEqual(canvasArtifacts, ['panel.png', 'panel.tsx'])
          assert.deepEqual(
            CanvasConverter.toBinary(CanvasTsx.read(html)),
            CanvasConverter.toBinary(CanvasConverter.fromBinary(input)),
          )
          assert.equal(
            (await readFile(join(viewsFullPath, 'panel.png'))).subarray(1, 4).toString(),
            'PNG',
          )
          assert.ok(
            (await readFile(join(viewsFullPath, '../bescript_reference/canvas.ts'))).length > 0,
          )
          const configFullPath: string = join(workspace.fullPath, 'temp/quillkit/tsconfig.json')
          const parsed: ts.ParsedCommandLine = Option.getOrThrow(
            Option.fromUndefinedOr(
              ts.getParsedCommandLineOfConfigFile(
                configFullPath,
                {},
                {
                  ...ts.sys,
                  onUnRecoverableConfigFileDiagnostic: (diagnostic: ts.Diagnostic): never => {
                    throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
                  },
                },
              ),
            ),
          )
          assert.deepEqual(parsed.errors, [])
          const program: ts.Program = ts.createProgram(parsed.fileNames, parsed.options)
          const renderer: ts.SourceFile = Option.getOrThrow(
            Option.fromUndefinedOr(
              program.getSourceFile(join(viewsFullPath, '../bescript_reference/CanvasRenderer.ts')),
            ),
          )
          const rendererLines: number =
            renderer.getLineAndCharacterOfPosition(renderer.end).line + 1
          assert.ok(rendererLines >= 800)
          assert.deepEqual(
            ts
              .getPreEmitDiagnostics(program)
              .map((diagnostic: ts.Diagnostic): string =>
                ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
              ),
            [],
          )
          const layout: ts.SourceFile = Option.getOrThrow(
            Option.fromUndefinedOr(program.getSourceFile(htmlFullPath)),
          )
          assert.deepEqual(program.getSyntacticDiagnostics(layout), [])
          assert.deepEqual(program.getSemanticDiagnostics(layout), [])
          const declaration: ts.Statement = Option.getOrThrow(
            Option.fromUndefinedOr(layout.statements[0]),
          )
          assert.ok(ts.isImportDeclaration(declaration))
          assert.ok(ts.isStringLiteral(declaration.moduleSpecifier))
          assert.equal(declaration.moduleSpecifier.text, '../bescript_reference/canvas.ts')
          const module: ts.Symbol = Option.getOrThrow(
            Option.fromUndefinedOr(
              program.getTypeChecker().getSymbolAtLocation(declaration.moduleSpecifier),
            ),
          )
          const source: ts.Declaration = Option.getOrThrow(
            Option.fromUndefinedOr(module.declarations?.[0]),
          )
          assert.equal(
            source.getSourceFile().fileName,
            join(workspace.fullPath, 'temp/quillkit/bescript_reference/canvas.ts').replaceAll(
              '\\',
              '/',
            ),
          )
          assert.ok(
            program
              .getTypeChecker()
              .getExportsOfModule(module)
              .some(
                (item: ts.Symbol): boolean =>
                  item.name === 'TextAnchor' && (item.flags & ts.SymbolFlags.Enum) !== 0,
              ),
          )
          const rogueRelativePath: string = 'temp/quillkit/views/rogue.js'
          await workspace.write(rogueRelativePath, 'window.ROGUE = true;')
          await vi.waitFor(
            async (): Promise<void> => {
              await assert.rejects(stat(join(workspace.fullPath, rogueRelativePath)), {
                code: 'ENOENT',
              })
            },
            { timeout: 3000 },
          )
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}
