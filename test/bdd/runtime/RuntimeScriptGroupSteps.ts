import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Option } from 'effect'
import type { DataTable } from '@cucumber/cucumber'
import pino from 'pino'
import ts from 'typescript'
import { z } from 'zod'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import {
  ScriptListSchema,
  type ScriptEntry,
  type ScriptGroup,
} from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import {
  SdkDocument,
  type SemanticPlatformInput,
} from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import type { RuntimeStepRegistration } from './WorkspaceComputeSteps.ts'
import { RuntimeWorkspace } from './RuntimeWorkspace.ts'

interface ScriptGroupWorld {
  created: readonly string[]
  entries: readonly ScriptEntry[]
  source: string
  removed: boolean
  methodIndexAfterCreate: ts.SourceFile
  methodIndexAfterRemove: ts.SourceFile
}

interface CarrierIndexWorld {
  logic: ts.SourceFile
}

export class RuntimeScriptGroupSteps {
  private constructor() {}

  public static register(steps: RuntimeStepRegistration): void {
    steps.Then(
      'files Host 合并旧渲染参考目录并交付下列支持文件',
      { timeout: 20_000 },
      async function (expected: DataTable): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('support-references')
        const toolkitFullPath: string = join(workspace.path, 'temp/quillkit')
        await mkdir(join(toolkitFullPath, 'canvas_render'), { recursive: true })
        await writeFile(join(toolkitFullPath, 'canvas_render/CanvasRenderer.ts'), '旧参考')
        await writeFile(
          join(workspace.path, 'setting.json'),
          'guid: references\nname: 参考\nmainMap: ""',
        )
        const host: Host = await Host.open(
          workspace.path,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const files: readonly (readonly [string, number, number])[] = z
            .array(z.tuple([z.string(), z.coerce.number(), z.coerce.number()]))
            .parse(expected.rows())
          assert.deepEqual((await readdir(toolkitFullPath)).sort(), [
            'bescript_reference',
            'tsconfig.json',
            'views',
          ])
          assert.deepEqual(
            (await readdir(join(toolkitFullPath, 'bescript_reference'))).sort(),
            files
              .map(([relativePath]: readonly [string, number, number]): string => relativePath)
              .filter((relativePath: string): boolean =>
                relativePath.startsWith('bescript_reference/'),
              )
              .map((relativePath: string): string =>
                relativePath.substring('bescript_reference/'.length),
              )
              .sort(),
          )
          for (const [relativePath, minimum, maximum] of files) {
            const text: string = await readFile(join(toolkitFullPath, relativePath), 'utf8')
            const lines: number = text.split('\n').length
            assert.ok(lines >= minimum && lines <= maximum, relativePath + ' 行数为 ' + lines)
            assert.equal(
              (
                await host.readView(
                  'temp/quillkit/' + relativePath,
                  AbortSignal.timeout(10_000),
                  Option.none(),
                )
              ).text,
              text,
            )
          }
        } finally {
          await host.close()
        }
      },
    )
    steps.When(
      '通过 Host 的零件视图创建首个自定义方法 {string}，再删除该方法',
      { timeout: 20_000 },
      async function (this: ScriptGroupWorld, name: string, member: string): Promise<void> {
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('script-group')
        const deviceRelativePath: string = 'arena.map_/1'
        const groupFullPath: string = join(workspace.path, deviceRelativePath, 'scripts')
        await mkdir(join(workspace.path, deviceRelativePath), { recursive: true })
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Arena\nmainMap: ""'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54"]'],
          [deviceRelativePath + '/device.json', 'type:54'],
        ]
        for (const [relativePath, content] of files)
          await writeFile(join(workspace.path, relativePath), content)
        const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
        const host: Host = await Host.open(
          workspace.path,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(sdk),
        )
        try {
          const signal: AbortSignal = AbortSignal.timeout(12_000)
          const original: Awaited<ReturnType<Host['readView']>> = await host.readView(
            'temp/quillkit/views/' + deviceRelativePath + '.ts',
            signal,
            Option.none(),
          )
          const scope: ReturnType<typeof TsSyntax.namespace> = TsSyntax.namespace(
            TsSyntax.parse(original.text),
          )
          const scriptClass: ts.ClassDeclaration = Option.getOrThrow(
            Option.fromUndefinedOr(scope.block.statements.find(ts.isClassDeclaration)),
          )
          const offset: number = scriptClass.members.end
          const edited: string =
            original.text.slice(0, offset) + '\n' + member + '\n' + original.text.slice(offset)
          await assert.rejects(readdir(groupFullPath), { code: 'ENOENT' })
          const created: Awaited<ReturnType<Host['writeView']>> = await host.writeView(
            original.viewRelativePath,
            edited,
            signal,
            'bdd-script-create',
          )
          assert.equal(created.written, true)
          this.created = await readdir(groupFullPath)
          const manifest: ScriptGroup<ScriptEntry> = ScriptListSchema.read({
            directoryName: 'scripts',
            listText: await readFile(join(groupFullPath, 'list.json'), 'utf8'),
          })
          this.entries = manifest.entries
          this.source = await readFile(join(groupFullPath, name + '.code'), 'utf8')
          const indexRelativePath: string = 'temp/quillkit/bescript_reference/custom-logic.d.ts'
          this.methodIndexAfterCreate = TsSyntax.parse(
            (await host.readView(indexRelativePath, signal, Option.none())).text,
          )
          const removed: Awaited<ReturnType<Host['writeView']>> = await host.writeView(
            original.viewRelativePath,
            original.text,
            signal,
            'bdd-script-remove',
          )
          this.removed = removed.written
          await assert.rejects(readdir(groupFullPath), { code: 'ENOENT' })
          this.methodIndexAfterRemove = TsSyntax.parse(
            (await host.readView(indexRelativePath, signal, Option.none())).text,
          )
        } finally {
          await host.close()
        }
      },
    )
    steps.Then(
      '新增时写入只含 {string} 的清单和下列 V2 源码，删除后移除整组',
      function (this: ScriptGroupWorld, name: string, source: string): void {
        assert.deepEqual(new Set(this.created), new Set(['list.json', name + '.code']))
        assert.deepEqual(
          this.entries.map((entry: ScriptEntry): string => entry.name),
          [name],
        )
        assert.equal(this.source, source)
        assert.equal(this.removed, true)
      },
    )
    steps.Then(
      '地图命名空间的零件接口新增方法 {string}，删除后移除该签名',
      function (this: ScriptGroupWorld, name: string): void {
        const snapshots: readonly (readonly [ts.SourceFile, readonly string[]])[] = [
          [this.methodIndexAfterCreate, [name]],
          [this.methodIndexAfterRemove, []],
        ]
        for (const [index, methods] of snapshots) {
          assert.deepEqual(
            index.referencedFiles.map((reference: ts.FileReference): string => reference.fileName),
            ['./sdk.ts'],
          )
          const [scope]: ts.ModuleDeclaration[] = index.statements.filter(ts.isModuleDeclaration)
          assert.ok(scope?.body !== undefined && ts.isModuleBlock(scope.body))
          assert.ok(ts.isIdentifier(scope.name))
          assert.equal(scope.name.text, 'arena')
          const [kind]: ts.TypeAliasDeclaration[] = scope.body.statements.filter(
            ts.isTypeAliasDeclaration,
          )
          assert.ok(
            kind !== undefined &&
              ts.isLiteralTypeNode(kind.type) &&
              ts.isStringLiteral(kind.type.literal),
          )
          assert.equal(kind.name.text, 'Kind')
          assert.equal(kind.type.literal.text, 'map')
          const [device]: ts.InterfaceDeclaration[] = scope.body.statements.filter(
            ts.isInterfaceDeclaration,
          )
          assert.ok(device !== undefined)
          assert.equal(device.name.text, 'Device_anonymous_1')
          assert.deepEqual(
            device.members
              .filter(ts.isMethodSignature)
              .map((method: ts.MethodSignature): string => method.name.getText(index)),
            methods,
          )
        }
      },
    )
    steps.When(
      '刷新包含空地图、嵌套空机械、source map 和损坏索引的工程',
      { timeout: 20_000 },
      async function (this: CarrierIndexWorld): Promise<void> {
        const [map, mech]: readonly [Buffer, Buffer] = await Promise.all([
          readFile('test/data/projects/颜色对对碰/test.map'),
          readFile('test/data/projects/颜色对对碰/机械/空.mech'),
        ])
        await using workspace: Awaited<ReturnType<typeof RuntimeWorkspace.create>> =
          await RuntimeWorkspace.create('carrier-index')
        const sourceMap: string = '{"version":3,"sources":["index.ts"],"names":[],"mappings":""}'
        const files: readonly (readonly [string, Uint8Array])[] = [
          ['setting.json', Buffer.from('guid: project\nname: Arena\nmainMap: ""')],
          ['arena.map', map],
          ['arena.map.guid', Buffer.from('a'.repeat(32))],
          ['arena.map_/mech.json', Buffer.from('list:[]')],
          ['arena.map_/map.json', Buffer.from('version:1\nsetting:{}')],
          ['units/ship.mech', mech],
          ['units/ship.mech.guid', Buffer.from('b'.repeat(32))],
          ['units/ship.mech_/mech.json', Buffer.from('list:[]')],
          ['tools/deps/dist/index.js.map', Buffer.from(sourceMap)],
          ['tools/deps/dist/index.js.map.guid', Buffer.from('c'.repeat(32))],
          ['units/dead/broken.mech', mech],
          ['units/dead/broken.mech.guid', Buffer.from('d'.repeat(32))],
          ['units/dead/broken.mech_/mech.json', Buffer.from('list: ["invalid"]')],
        ]
        await mkdir(join(workspace.path, 'empty', 'nested'), { recursive: true })
        for (const [relativePath, content] of files) {
          const fullPath: string = join(workspace.path, relativePath)
          await mkdir(dirname(fullPath), { recursive: true })
          await writeFile(fullPath, content)
        }
        const host: Host = await Host.open(
          workspace.path,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          this.logic = TsSyntax.parse(
            await readFile(
              join(workspace.path, 'temp/quillkit/bescript_reference/custom-logic.d.ts'),
              'utf8',
            ),
          )
        } finally {
          await host.close()
        }
      },
    )
    steps.Then('自定义逻辑索引仅保留有效载体及其父目录', function (this: CarrierIndexWorld): void {
      const declarations: string[] = []
      const visit: (node: ts.Node, scope: string) => void = (
        node: ts.Node,
        scope: string,
      ): void => {
        if (ts.isModuleDeclaration(node)) {
          const name: string = scope + node.name.text
          declarations.push(name)
          ts.forEachChild(node, (child: ts.Node): void => {
            visit(child, name + '.')
          })
        } else if (ts.isTypeAliasDeclaration(node)) {
          declarations.push(scope + node.name.text + '=' + node.type.getText(this.logic))
        } else
          ts.forEachChild(node, (child: ts.Node): void => {
            visit(child, scope)
          })
      }
      visit(this.logic, '')
      assert.deepEqual(declarations, [
        'arena',
        'arena.Kind="map"',
        'units',
        'units.ship',
        'units.ship.Kind="mech"',
      ])
    })
  }
}
