import { DerivedViewPaths } from '../../../src/toolkit/project/DerivedViewPaths.ts'
import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import { sdk as registeredSdk } from '../../../src/toolkit/sdk_registry/sdk.ts'
import { TsSyntax } from '../../../src/toolkit/script/language/format/ts_text/TsSyntax.ts'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import {
  AwaitMode,
  ConstantKind,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import assert from 'node:assert/strict'
import type { Dirent } from 'node:fs'
import { mkdir, readdir, readFile, unlink } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { Option } from 'effect'
import { CanvasConverter } from '@quillkit/host/canvas'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import pino from 'pino'
import ts from 'typescript'
import { expect, test, vi } from 'vitest'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import {
  CompressionTable,
  type PlatformMethod,
  type ParameterSemantics,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import {
  SdkDocument,
  SdkWorkspace,
  type SemanticPlatformInput,
} from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import { LintSeverity } from '../../../src/toolkit/script/lint/LintContracts.ts'
import { CarrierStructure } from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'

/** @anchor sdk-document-contract */
export class SdkDocumentTests {
  private constructor() {}

  private static findNode(
    node: ts.Node,
    matches: (candidate: ts.Node) => boolean,
  ): ReturnType<typeof ts.forEachChild<ts.Node>> {
    if (matches(node)) return node
    return ts.forEachChild(node, (child: ts.Node): ReturnType<typeof SdkDocumentTests.findNode> =>
      SdkDocumentTests.findNode(child, matches),
    )
  }

  static {
    test('工程调色板断开时零件 TS 与 Canvas TSX 同时报告无效引用', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const paletteGuid: string = 'a'.repeat(32)
        const settings: string = 'guid: palette-test\nname: 颜色\nmainMap: ""\n'
        const configured: string = settings + 'paletteExcel: ' + paletteGuid + '\n'
        const structure: ReturnType<typeof CarrierStructure.create> = CarrierStructure.create(
          CarrierTs.read(
            'export default {kind:"map",name:"arena",settings:{},children:[{kind:"device",id:0,type:0,fields:{}}]}',
          ),
        )
        await mkdir(join(workspace.fullPath, 'arena.map_/0/scripts'), { recursive: true })
        await workspace.write('setting.json', configured)
        // @non-manual-path 工作区颜色表的原生 XLSX 夹具。
        await workspace.write(
          'palette.xlsx',
          await readFile('test/data/projects/水果切切切/表格/颜色表.xlsx'),
        )
        await workspace.write('palette.xlsx.guid', paletteGuid)
        await workspace.write('arena.map', structure.bytes)
        await workspace.write('arena.map.guid', 'b'.repeat(32))
        await workspace.write('arena.map_/map.json', Option.getOrThrow(structure.map))
        await workspace.write('arena.map_/mech.json', structure.index)
        await workspace.write(
          'arena.map_/0/device.json',
          Option.getOrThrow(Option.fromUndefinedOr(structure.devices.get(0))),
        )
        await workspace.write('arena.map_/0/scripts/list.json', '["Paint"]')
        await workspace.write(
          'arena.map_/0/scripts/Paint.code',
          'begincodeV2\nname:Paint\nlines:\nColor tint=fun create.color(Color UI-蓝色)\nendcode\n',
        )
        await workspace.write('ui.canvas.guid', 'c'.repeat(32))
        await workspace.write(
          'ui.canvas',
          CanvasConverter.toBinary(
            CanvasTsx.read(
              '<Canvas name="UI"><UIRect name="面板" color={palette("UI-蓝色")} /></Canvas>',
            ),
          ),
        )
        await workspace.write(
          'palette-check.tsx',
          '/// <reference path="./temp/quillkit/bescript_reference/sdk.ts" />\n' +
            'import { UIRect } from "./temp/quillkit/bescript_reference/canvas.ts"\n' +
            'new BeColor.Const("UI-蓝色")\n' +
            'export default <UIRect name="边框" color={"UI-蓝色"} />\n',
        )
        const checkPaletteSyntax: () => number[] = (): number[] =>
          ts
            .getPreEmitDiagnostics(
              ts.createProgram([join(workspace.fullPath, 'palette-check.tsx')], {
                noEmit: true,
                noLib: true,
                strict: true,
                jsx: ts.JsxEmit.Preserve,
                types: [],
                allowImportingTsExtensions: true,
              }),
            )
            .map((diagnostic: ts.Diagnostic): number => diagnostic.code)
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const paletteFullPath: string = join(
            workspace.fullPath,
            'temp/quillkit/bescript_reference/palette.d.ts',
          )
          const palette: string = await readFile(paletteFullPath, 'utf8')
          const check: () => ReturnType<Host['readDiagnostics']> = (): ReturnType<
            Host['readDiagnostics']
          > => host.readDiagnostics(AbortSignal.timeout(10_000), 'palette-diagnostics')
          assert.deepEqual((await check()).tsc.diagnostics, [])
          assert.deepEqual(checkPaletteSyntax(), [2345])

          await workspace.write('setting.json', settings)
          await vi.waitFor(
            async (): Promise<void> => {
              assert.notEqual(await readFile(paletteFullPath, 'utf8'), palette)
              const broken: (readonly [string, string])[] = []
              for (const entry of (await check()).tsc.diagnostics)
                broken.push([entry.code, Option.getOrThrow(entry.sourceRelativePath)])
              assert.deepEqual(broken, [
                ['TS2345', 'temp/quillkit/views/arena.map_/0.ts'],
                ['TS2345', 'temp/quillkit/views/ui.tsx'],
              ])
            },
            { timeout: 10_000 },
          )
          assert.deepEqual(checkPaletteSyntax(), [2345, 2322])

          await workspace.write('setting.json', configured)
          await vi.waitFor(
            async (): Promise<void> => {
              assert.equal(await readFile(paletteFullPath, 'utf8'), palette)
              assert.deepEqual((await check()).tsc.diagnostics, [])
            },
            { timeout: 10_000 },
          )
          assert.deepEqual(checkPaletteSyntax(), [2345])
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('空工程发布完整固定产物，删除后恢复原字节', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        await workspace.write('setting.json', 'guid: empty\nname: 空工程\nmainMap: ""\n')
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.some(SdkDocument.prepare(SdkMockRegistry.support)),
        )
        try {
          const toolkitFullPath: string = join(workspace.fullPath, 'temp/quillkit')
          const delivered: readonly string[] = [
            'bescript_reference/CanvasRenderer.ts',
            'bescript_reference/CodeRepo.ts',
            'bescript_reference/canvas.ts',
            'bescript_reference/custom-logic.d.ts',
            'bescript_reference/palette.d.ts',
            'bescript_reference/sdk.ts',
            'tsconfig.json',
          ]
          const actual: readonly string[] = (
            await readdir(toolkitFullPath, {
              recursive: true,
              withFileTypes: true,
            })
          )
            .filter((entry: Dirent): boolean => entry.isFile())
            .map((entry: Dirent): string =>
              relative(toolkitFullPath, join(entry.parentPath, entry.name)).split(sep).join('/'),
            )
            .sort()
          assert.deepEqual(actual, delivered)
          const lineRanges: Readonly<Record<string, readonly [number, number]>> = {
            'bescript_reference/CanvasRenderer.ts': [800, 3000],
            'bescript_reference/CodeRepo.ts': [1, 20],
            'bescript_reference/canvas.ts': [15, 40],
            'bescript_reference/custom-logic.d.ts': [1, 20],
            'bescript_reference/palette.d.ts': [5, 20],
            'bescript_reference/sdk.ts': [1000, 100000],
            'tsconfig.json': [20, 60],
          }
          for (const relativePath of delivered) {
            const text: string = await readFile(join(toolkitFullPath, relativePath), 'utf8')
            const [minimum, maximum]: readonly [number, number] = Option.getOrThrow(
              Option.fromUndefinedOr(lineRanges[relativePath]),
            )
            const lines: number = text.split('\n').length
            assert.ok(
              lines >= minimum && lines <= maximum,
              relativePath + ' 实际行数 ' + String(lines),
            )
            assert.equal(
              (
                await host.readView(
                  'temp/quillkit/' + relativePath,
                  new AbortController().signal,
                  Option.none(),
                )
              ).text,
              text,
            )
          }
          const configFullPath: string = join(toolkitFullPath, 'tsconfig.json')
          const config: ts.ParsedCommandLine = Option.getOrThrow(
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
          assert.deepEqual(config.errors, [])
          assert.deepEqual(
            config.fileNames
              .map((file: string): string => relative(toolkitFullPath, file).split(sep).join('/'))
              .sort(),
            delivered.filter((file: string): boolean => file.endsWith('.ts')).sort(),
          )
          const compiler: ts.Program = ts.createProgram(config.fileNames, config.options)
          assert.deepEqual(
            compiler
              .getSourceFiles()
              .map((file: ts.SourceFile): string =>
                relative(toolkitFullPath, file.fileName).split(sep).join('/'),
              )
              .sort(),
            delivered.filter((file: string): boolean => file.endsWith('.ts')).sort(),
          )
          assert.deepEqual(
            ts
              .getPreEmitDiagnostics(compiler)
              .map((diagnostic: ts.Diagnostic): string =>
                ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
              ),
            [],
          )
          const contents: readonly Buffer[] = await Promise.all(
            delivered.map((relativePath: string): Promise<Buffer> =>
              readFile(join(toolkitFullPath, relativePath)),
            ),
          )
          await Promise.all(
            delivered.map((relativePath: string): Promise<void> =>
              unlink(join(toolkitFullPath, relativePath)),
            ),
          )
          await expect
            .poll(
              async (): Promise<readonly Buffer[]> =>
                Promise.all(
                  delivered.map((relativePath: string): Promise<Buffer> =>
                    readFile(join(toolkitFullPath, relativePath)),
                  ),
                ),
              { timeout: 5000 },
            )
            .toEqual(contents)
        } finally {
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })

    test('同一 SDK 原文提供 Notes、别名、枚举、回调、继承动作和事件', (): void => {
      const motion: object = {
        params: [
          ['A@B', 'Enum', '方向', { enum: 'Direction' }],
          ['Callback', 'String', '完成后', { callback: true }],
        ],
        async: 'TsAsync',
        notes: '原样保留中文及换行\n下一行',
      }
      const methods: Readonly<Record<string, object>> = {
        GlobalFunc: {
          'Motion.Start': motion,
        },
        VarFunc: {},
        DeviceAction: {
          Base: { Ping: { params: [['Value', 'Long']] }, Reset: {} },
          Zone: { Ping: { params: [['Value', 'String']] } },
        },
        EditorFunc: {},
      }
      const source: object = {
        formatVersion: 3,
        sourceRevision: 'test',
        types: registeredSdk.types,
        methods,
        events: {
          Zone: {
            Entered: { allow: [10], params: [['A@B', 'Enum', '方向', { enum: 'Direction' }]] },
            Ignored: { allow: [] },
          },
        },
        enums: { Direction: { members: ['A@B', ['East', { alias: '东' }]] } },
        deviceTypes: { 10: ['Zone', 'Base'], 11: ['Base'] },
      }
      const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support, source)
      const declaration: ts.SourceFile = TsSyntax.parse(Option.getOrThrow(sdk.declaration))
      const notes: string[] = []
      const readNotes: (node: ts.Node) => void = (node: ts.Node): void => {
        if (ts.isFunctionDeclaration(node) && node.name?.text === 'Start') {
          for (const part of ts.getJSDocCommentsAndTags(node))
            if (ts.isJSDoc(part) && typeof part.comment === 'string') notes.push(part.comment)
        }
        ts.forEachChild(node, readNotes)
      }
      readNotes(declaration)
      assert.deepEqual(notes, ['⚠ 原样保留中文及换行\n下一行'])
      const { platform }: ReturnType<typeof SdkWorkspace.select> = SdkWorkspace.select(
        sdk,
        new Set(['10', '11']),
      )
      assert.deepEqual(
        platform.methods.map(
          (method: PlatformMethod): readonly [string, string, readonly string[]] => [
            method.besName,
            method.receiver,
            method.parameters.map((parameter: ParameterSemantics): string => parameter.typeName),
          ],
        ),
        [
          ['Motion.Start', 'G.Motion', ['Enum', 'String']],
          ['Ping', 'Act', ['String']],
          ['Reset', 'Act', []],
          ['Ping', 'Act', ['Long']],
          ['Reset', 'Act', []],
        ],
      )
      assert.equal(sdk.platform.methods[0]?.awaitMode, AwaitMode.TsAsync)
      assert.deepEqual(sdk.platform.enums[0]?.values, [
        { value: '0', tsName: 'A@B' },
        { value: '1', tsName: '东' },
      ])
      assert.deepEqual(sdk.platform.events, [
        {
          deviceTypeId: 10,
          name: 'Entered',
          registrationName: 'Entered',
          summary: Option.none(),
          parameters: [{ typeName: 'Enum', name: 'A@B' }],
        },
      ])
      assert.equal(sdk.callbackRules[0]?.argumentIndex, 1)
      assert.equal(
        SdkDocument.prepare(SdkMockRegistry.support, {
          ...source,
          methods: {
            ...methods,
            GlobalFunc: {
              'Motion.Start': { ...motion, notes: '更新说明' },
            },
          },
        }).revision,
        sdk.revision,
      )
      assert.notEqual(
        SdkDocument.prepare(SdkMockRegistry.support, { ...source, sourceRevision: 'updated' })
          .revision,
        sdk.revision,
      )
    })

    test('同一动作属主出现不同父类时拒绝装配', (): void => {
      const source: unknown = {
        formatVersion: 3,
        sourceRevision: 'ambiguous-parents',
        types: registeredSdk.types,
        methods: { GlobalFunc: {}, VarFunc: {}, DeviceAction: {}, EditorFunc: {} },
        events: {},
        enums: {},
        deviceTypes: { 10: ['Zone', 'Base'], 11: ['Zone', 'OtherBase'] },
      }
      expect((): SemanticPlatformInput =>
        SdkDocument.prepare(SdkMockRegistry.support, source),
      ).toThrow('父类不一致: Zone')
    })

    test('正式 SDK 使用已登记的方法和零件类型', (): void => {
      const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
      assert.ok(
        sdk.platform.methods.some(
          (method: PlatformMethod): boolean =>
            method.besName === 'AppID' && method.tsName === 'AppID',
        ),
      )
      assert.ok(
        sdk.platform.methods.some(
          (method: PlatformMethod): boolean =>
            method.besName === 'create.canvas' &&
            method.parameters[0]?.constant === ConstantKind.Canvas,
        ),
      )
      assert.equal(sdk.coreDeviceTypes.get(LogicalEntityKind.Map), '0')
      assert.equal(sdk.coreDeviceTypes.get(LogicalEntityKind.Mech), '1')
      const { platform }: ReturnType<typeof SdkWorkspace.select> = SdkWorkspace.select(
        sdk,
        new Set(sdk.actionOwners.keys()),
      )
      assert.ok(platform.methods.length > sdk.platform.methods.length * 10)
      const table: CompressionTable = SdkDocument.validatePlatform(platform)
      for (const method of platform.methods) {
        const name: string =
          method.kind === CallKind.Function || method.kind === CallKind.ToolFunction
            ? method.receiver + '.' + method.tsName
            : method.tsName
        assert.equal(
          Option.getOrThrow(table.forward(method.kind, method.ownerType, method.besName)),
          method,
        )
        assert.equal(
          Option.getOrThrow(
            table.reverse(
              method.kind,
              method.ownerType,
              name,
              method.typeArguments,
              method.parameters.length,
            ),
          ),
          method,
        )
      }
      const examples: readonly (readonly [...Parameters<CompressionTable['reverse']>, string])[] = [
        [CallKind.Function, Option.none(), 'G.create.listN', [], 3, 'create.list3'],
        [CallKind.VariableFunction, Option.some('Device'), 'callFun', [], 3, 'callFun2'],
        [
          CallKind.VariableFunction,
          Option.some('Device'),
          'callReturn',
          [VarTypeName.Long],
          3,
          'callReturnLong2',
        ],
        [CallKind.VariableFunction, Option.some('UIButton'), 'clickCB', [], 3, 'clickCB2'],
        [CallKind.VariableFunction, Option.some('List'), 'add', [], 3, 'add2'],
      ]
      for (const [kind, owner, name, generic, count, original] of examples) {
        assert.equal(
          Option.getOrThrow(table.reverse(kind, owner, name, generic, count)).besName,
          original,
        )
      }
      const uiOwners: readonly string[] = [
        'UIAvatar',
        'UIButton',
        'UICircle',
        'UIInput',
        'UILabel',
        'UILine',
        'UIRawImage',
        'UIRect',
        'UISpine',
      ]
      for (const owner of uiOwners) {
        const active: PlatformMethod = Option.getOrThrow(
          table.forward(CallKind.VariableFunction, Option.some(owner), 'active'),
        )
        assert.deepEqual(
          active.parameters.map((parameter: ParameterSemantics): string => parameter.valueType),
          ['Bool'],
        )
        assert.equal(
          Option.getOrThrow(
            table.reverse(CallKind.VariableFunction, Option.some(owner), 'active', [], 1),
          ),
          active,
        )
        assert.ok(
          Option.isNone(
            table.reverse(CallKind.VariableFunction, Option.some(owner), 'active', [], 0),
          ),
        )
      }
      assert.ok(
        Option.isNone(table.forward(CallKind.VariableFunction, Option.some('String'), 'active')),
      )
      assert.ok(
        Option.isNone(table.forward(CallKind.VariableFunction, Option.some('UIRect'), 'clickCB0')),
      )
      assert.ok(
        Option.isNone(table.reverse(CallKind.Function, Option.none(), 'G.create.listN', [], 11)),
      )
      assert.ok(
        Option.isNone(
          table.reverse(
            CallKind.VariableFunction,
            Option.some('Device'),
            'callReturn',
            [VarTypeName.Void],
            3,
          ),
        ),
      )
      const duplicate: PlatformMethod = Option.getOrThrow(
        table.forward(CallKind.Function, Option.none(), 'create.list3'),
      )
      expect(
        (): CompressionTable =>
          new CompressionTable([duplicate, { ...duplicate, besName: 'duplicate' }]),
      ).toThrow('不是双射')
    })

    test('发行 SDK 的枚举、继承动作与回调贯穿工程读取、TS 提交和重读', async (): Promise<void> => {
      const sdk: SemanticPlatformInput = SdkDocument.prepare(SdkMockRegistry.support)
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        const guid: string = 'b'.repeat(32)
        const shared: string =
          'begincodeV2\nname:Shared\nlines:\nBool pressed=fun keyboard.keyDown2(Enum 0)\nendcode'
        /** @not-escape 该字符串是 BES Canvas GUID 夹具，必须保持原始格式。 */
        const start: string =
          'begincodeV2\nname:Start\nlines:\nString label=fun create.string(var count)\nString empty=fun create.string(String )\nList items=fun create.list1(var label)\nString joined=fun string.join(var items:String )\nvarf List.items.add(var title)\n=varf List.items.readFloat(Float 0)\nvarf Device.target.callFun0(String Run)\n=varf Device.target.callReturnLong0(String Run)\nvarf UIButton.button.clickCB0(String Run)\nvarf UIButton.button.active(Bool 1)\nact 1.this.fixedLoopAct(String Tick:Float 2)\nact 1.this.addForce(Vector3 1,0,0:Enum 1)\n' +
          'UIRect parent=varf Canvas.gm_canvas.readUIRect(String Parent)\nUIRect gmRoot=varf Canvas.gm_canvas.readUIRect(String Root)\nvarf UIRect.parent.addSon(var gmRoot)\n' +
          'String current=varf Dict.level_state.readString(String phase:Bool 1)\nif{fun create.bool(Bool 1)\n  String phase=fun create.string(var current)\n  String phase=fun create.string(var empty)\n}\n' +
          '/*String paused=fun create.string(String Later)\n' +
          'while{Bool running=fun create.bool(Bool 0)\n  fun break()\n}\n' +
          'fun debug.focusUILog(UI )\nfun map.setCustomDatetime(String stamp:Datetime 0)\n' +
          'fun map.setRank(Number ?:Dict :Enum 0:Long 0)\n' +
          'Long lower=fun create.long(Long -9223372036854775808)\n' +
          'Long upper=fun create.long(Long 9223372036854775807)\n' +
          'Long adjacent=fun create.long(Long 9007199254740993)\n' +
          'Float precise=fun create.float(Float 0.1234567890123456789)\n' +
          'Float signedZero=fun create.float(Float -0)\n' +
          'Canvas hud=fun create.canvas(Canvas ==guid@1' +
          'e'.repeat(32) +
          '==)\nendcode'
        const expectedStart: string = start
          .replace('create.list1(var label)', 'create.list2(var title:Any )')
          .replace('items.add(var title)', 'items.add1(var title:Any )')
          .replace('readFloat', 'readLong')
          .replace('callFun0(String Run)', 'callFun1(String Run:Any )')
          .replace('callReturnLong0', 'callReturnFloat0')
          .replace('clickCB0(String Run)', 'clickCB1(String Run:Any )')
          .replace('UIButton.button.active(Bool 1)', 'UIRect.surface.active(Bool 0)')
          .replace('string.join(var items:String )', 'string.join(var items:String ,)')
          .replace('gm_canvas.readUIRect(String Root)', 'gm_canvas.readUIRect(String Main)')
          .replace('level_state.readString(String phase:', 'level_state.readString(String next:')
          .replace('String Later', 'String Paused')
          .replace('Bool running=fun create.bool(Bool 0)', 'Bool running=fun create.bool(Bool 1)')
          .replace('Enum 1', 'Enum 2')
          .replace('Long 9007199254740993', 'Long -9007199254740993')
          .replace('Float 0.1234567890123456789', 'Float -1.234567890123456789E-7')
          .replace('e'.repeat(32), 'f'.repeat(32))
        for (const directory of [
          'ui',
          'ui/world',
          'ui/world/mec.mech_',
          'ui/world/mec.mech_/0',
          'ui/world/mec.mech_/0/scripts',
          'ui/world/mec.mech_/0/event_start',
          'ui/world/arena.map_',
          'ui/world/arena.map_/0',
          'ui/world/arena.map_/0/scripts',
          'ui/world/arena.map_/54',
          'ui/world/arena.map_/54/scripts',
          'ui/world/arena.map_/54/event_clientStart',
          'library',
          'temp',
          'temp/quillkit',
          'temp/quillkit/views',
          'ui/world/arena',
        ])
          await workspace.files.makeDirectory(directory)
        const firstList: string = JSON.stringify(['Tick', 'Run', { name: 'MechForce', guid }])
        const secondList: string = JSON.stringify(['Push', { name: 'MapForce', guid }])
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: SDK Example\nmainMap: ""\n'],
          ['ui/world/mec.mech', 'carrier'],
          ['ui/world/mec.mech.guid', 'a'.repeat(32)],
          ['ui/world/mec.mech_/mech.json', 'list:["0-1"]'],
          ['ui/world/mec.mech_/0/device.json', 'type:1'],
          [
            'ui/world/mec.mech_/0/vars.json',
            '[{name:"target",type:"Device"},{name:"button",type:"UIButton"},{name:"surface",type:"UIRect"},{name:"count",type:"Long"},{name:"title",type:"String"},{name:"gm_canvas",type:"Canvas"},{name:"level_state",type:"Dict"}]',
          ],
          ['ui/world/mec.mech_/0/scripts/list.json', firstList],
          ['ui/world/mec.mech_/0/scripts/Tick.code', 'begincodeV2\nname:Tick\nlines:\nendcode'],
          ['ui/world/mec.mech_/0/scripts/Run.code', 'begincodeV2\nname:Run\nlines:\nendcode'],
          ['ui/world/mec.mech_/0/event_start/list.json', '["Start"]'],
          ['ui/world/mec.mech_/0/event_start/Start.code', start],
          ['ui/world/arena.map', 'carrier'],
          ['ui/world/arena.map.guid', 'c'.repeat(32)],
          ['ui/world/arena.map_/mech.json', 'list:["0-0","54-1101"]'],
          ['ui/world/arena.map_/0/device.json', 'type:0'],
          ['ui/world/arena.map_/0/scripts/list.json', secondList],
          [
            'ui/world/arena.map_/0/scripts/Push.code',
            'begincodeV2\nname:Push\nlines:\nact 0.this.addForce(Vector3 1,0,0:Enum 1)\nact 1101.54.SharedAction()\nendcode',
          ],
          ['ui/world/arena.map_/54/device.json', 'type:1101'],
          ['ui/world/arena.map_/54/scripts/list.json', '["SharedAction","PrivateAction"]'],
          [
            'ui/world/arena.map_/54/scripts/SharedAction.code',
            'begincodeV2\nname:SharedAction\nlines:\nendcode',
          ],
          [
            'ui/world/arena.map_/54/scripts/PrivateAction.code',
            'begincodeV2\nname:PrivateAction\nprivate:1\nlines:\nendcode\n',
          ],
          ['ui/world/arena.map_/54/event_clientStart/list.json', '["Client"]'],
          [
            'ui/world/arena.map_/54/event_clientStart/Client.code',
            'begincodeV2\nname:Client\nlines:\nString platform=fun platform()\nendcode\n',
          ],
          ['shared.code', shared],
          ['shared.code.guid', guid],
          [
            'library/unbound.code',
            'begincodeV2\nname:Unbound\nparams:Long value\nreturn:Long value\nlines:\nendcode\n',
          ],
          ['library/unbound.code.guid', 'd'.repeat(32)],
          ['temp/quillkit/views/removed.tsx', '<html></html>'],
          ['temp/quillkit/views/removed.html.png', 'old preview'],
          ['temp/quillkit/views/removed.html.js', 'old playback'],
          ['temp/quillkit/views/sdk.json', '{}'],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        await workspace.write(
          'ui/world/arena/AchievementCanvas.canvas',
          CanvasConverter.toBinary(
            CanvasTsx.read(
              '<Canvas name="布局"><UIRect name="Parent"/><UIRect name="Root"/></Canvas>',
            ),
          ),
        )
        await workspace.write('ui/world/arena/AchievementCanvas.canvas.guid', 'e'.repeat(32))
        await workspace.write(
          'ui/world/arena/NextCanvas.canvas',
          CanvasConverter.toBinary(
            CanvasTsx.read(
              '<Canvas name="Next"><UIRect name="Parent"/><UIRect name="Main"/></Canvas>',
            ),
          ),
        )
        await workspace.write('ui/world/arena/NextCanvas.canvas.guid', 'f'.repeat(32))
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Files,
          pino({ enabled: false }),
          Option.some(sdk),
        )
        try {
          const signal: AbortSignal = new AbortController().signal
          const reference: string = join(workspace.fullPath, 'temp/quillkit/bescript_reference')
          const views: string = join(workspace.fullPath, 'temp/quillkit/views')
          for (const file of ['removed.tsx', 'removed.html.png', 'removed.html.js', 'sdk.json'])
            await assert.rejects(readFile(join(views, file)), { code: 'ENOENT' })
          const repository: Awaited<ReturnType<Host['readView']>> = await host.readView(
            'temp/quillkit/bescript_reference/CodeRepo.ts',
            signal,
            Option.some('repo-reference'),
          )
          assert.equal(await readFile(join(reference, 'CodeRepo.ts'), 'utf8'), repository.text)
          const location: Awaited<ReturnType<Host['readRepositoryLocation']>> =
            await host.readRepositoryLocation('library/unbound.code', signal)
          assert.equal(location.relativePath, repository.viewRelativePath)
          const mapFullPath: string = join(views, 'ui/world/arena.map_/0.ts')
          const probeFullPath: string = join(workspace.fullPath, 'reference-probe.ts')
          const probe: string =
            '/// <reference path="./temp/quillkit/bescript_reference/CodeRepo.ts" />\n' +
            'CodeRepo.library.unbound();\n' +
            'const viaGuid: BrandedRepo<"' +
            'd'.repeat(32) +
            '"> = guid_' +
            'd'.repeat(32) +
            ';\n' +
            'declare const list: BeList, device: BeDevice, button: BeUIButton, player: BePlayer;\n' +
            'const readValue: BeLong = list.read<BeLong>(new BeFloat.Const(0));\n' +
            'const returned: Promise<BeLong> = device.callReturn<BeLong>(new BeString.Const("Run"));\n' +
            'device.callFun(new BeString.Const("Run"));\n' +
            'button.clickCB(new BeString.Const("Run"));\n' +
            'list.add(new BeAny.Const());\n' +
            'G.create.listN(readValue); G.create.string(readValue);\n' +
            'G.create.canvas(new BeCanvas.Const(CanvasFormat.Guid, ui.world.arena.AchievementCanvas));\n' +
            'G.create.icon(new BeIcon.Const("icon_star"));\n' +
            'player.setPlayerData<BeCanvas>(new BeString.Const("hud"), new BeCanvas.Const());\n' +
            'Act.byName<ui.world.arena.Device_anonymous_54>("client").SharedAction();\n' +
            'const literal: Const<BeLong> = new BeLong.Const(1n);\n' +
            'BeScript({ name: "Set" })(function (value: BeLong) { return value; })(literal);\n' +
            'const invalidAssignment: BeLong = new BeLong.Const(1n);\n' +
            'const invalidUI: BeUI = BeUI.Empty;\n' +
            'player.setPlayerData<BeCanvas>(new BeString.Const("hud"), new BeCanvas.Const(CanvasFormat.Guid, ui.world.arena.AchievementCanvas));\n' +
            'G.ui.icon(new BeVector3.Const("0,0,0"), new BeVector3.Const("1,1,1"), new BeIcon.Const("icon_star"), new BeColor.Const(255,255,255,255));\n' +
            'G.create.listN(new BeString.Const("text"));\n' +
            'G.create.string(new BeLong.Const(1n));\n' +
            'Act.byId<ui.world.mec.Device_anonymous_0>(0).setDensity(new BeFloat.Const(1));\n' +
            'CodeRepo.library.unbound(new BeString.Const("x"));\n' +
            'Act.byId<ui.world.arena.Device_anonymous_54>(54).PrivateAction();\n' +
            'Act.byId<ui.world.arena.Device_anonymous_0>(0).setDensity(new BeFloat.Const(1));\n' +
            'Act.byId<DeviceType_0>(0);\n' +
            'device.callReturn<BeEnum<KeyCode>>(new BeString.Const("Run"));\n' +
            'G.keyboard.keyDown2(new BeEnum.Const<KeyCode>(CanvasFormat.Guid));\n' +
            'new BeUI(); new BeUI("value"); new BeBool.Const(); new BeLong.Const();\n' +
            'new BeAny.Const("value"); new BeNumber.Const("?"); new BeDatetime.Const("0");\n' +
            'new BeBool.Const("1"); new BeLong.Const("1"); new BeLong.Const(1); new BeFloat.Const("1");\n' +
            'new BeEnum.Const<KeyCode>(); new BeUICircle(); new BeMesh.Const();\n' +
            'G.create.listN(' +
            Array<string>(11).fill('new BeAny.Const()').join(', ') +
            ');\n'
          await expect(
            host.writeView(repository.viewRelativePath, '', signal, 'repo-read-only'),
          ).rejects.toThrow('只读资源')
          const lint: Awaited<ReturnType<Host['readDiagnostics']>> = await host.readDiagnostics(
            signal,
            'generated-tsconfig',
          )
          assert.equal(lint.tsc.status, 'checked')
          assert.deepEqual(
            lint.diagnostics.filter(
              (diagnostic: (typeof lint.diagnostics)[number]): boolean =>
                diagnostic.severity === LintSeverity.Error ||
                diagnostic.severity === LintSeverity.Fatal,
            ),
            [],
          )
          assert.deepEqual(lint.tsc.diagnostics, [])
          const mech: Awaited<ReturnType<Host['readView']>> = await host.readView(
            DerivedViewPaths.ts('ui/world/mec.mech_/0'),
            new AbortController().signal,
            Option.none(),
          )
          const generated: ts.SourceFile = TsSyntax.parse(mech.text)
          const canvasCalls: string[][] = []
          const declarations: [string, string][] = []
          const collectCanvasCalls: (node: ts.Node) => void = (node: ts.Node): void => {
            assert.equal(ts.isElementAccessExpression(node), false, node.getText(generated))
            if (ts.isVariableDeclaration(node)) {
              assert.ok(node.initializer !== undefined)
              declarations.push([node.name.getText(generated), node.initializer.getText(generated)])
            }
            if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
              const receiver: ts.Expression = node.expression.expression
              const method: string = node.expression.name.text
              if (['read', 'addSon'].includes(method))
                canvasCalls.push([
                  receiver.getText(generated),
                  method,
                  ...Option.toArray(Option.fromUndefinedOr(node.typeArguments)).flatMap(
                    (argumentsList: readonly ts.TypeNode[]): string[] =>
                      argumentsList.map((type: ts.TypeNode): string => type.getText(generated)),
                  ),
                  ...node.arguments.map((argument: ts.Expression): string =>
                    argument.getText(generated),
                  ),
                ])
            }
            ts.forEachChild(node, collectCanvasCalls)
          }
          collectCanvasCalls(generated)
          assert.deepEqual(
            declarations.filter(([name]: [string, string]): boolean =>
              ['lower', 'upper', 'adjacent', 'precise', 'signedZero'].includes(name),
            ),
            [
              ['lower', 'G.create.long(new BeLong.Const(-9223372036854775808n))'],
              ['upper', 'G.create.long(new BeLong.Const(9223372036854775807n))'],
              ['adjacent', 'G.create.long(new BeLong.Const(9007199254740993n))'],
              ['precise', 'G.create.float(new BeFloat.Const(0.1234567890123456789))'],
              ['signedZero', 'G.create.float(new BeFloat.Const(-0))'],
            ],
          )
          assert.deepEqual(canvasCalls, [
            ['items', 'read', 'BeFloat', 'new BeFloat.Const(0)'],
            ['this.#globals.gm_canvas', 'read', 'BeUIRect', 'new BeString.Const("Parent")'],
            ['this.#globals.gm_canvas', 'read', 'BeUIRect', 'new BeString.Const("Root")'],
            ['parent', 'addSon', 'gmRoot'],
            [
              'this.#globals.level_state',
              'read',
              'BeString',
              'new BeString.Const("phase")',
              'new BeBool.Const(true)',
            ],
          ])
          assert.deepEqual(
            declarations.filter(([name]: [string, string]): boolean =>
              ['current', 'phase', 'running', 'hud'].includes(name),
            ),
            [
              [
                'current',
                'this.#globals.level_state.read<BeString>(new BeString.Const("phase"), new BeBool.Const(true))',
              ],
              ['phase', 'G.create.string(current)'],
              ['running', 'G.create.bool(new BeBool.Const(false))'],
              [
                'hud',
                'G.create.canvas(new BeCanvas.Const(CanvasFormat.Guid, ui.world.arena.AchievementCanvas))',
              ],
            ],
          )
          const oldString: string = mech.text.replace(
            'new BeString.Const("")',
            'BeString.fromBeConst("")',
          )
          assert.notEqual(oldString, mech.text)
          await expect(
            host.writeView(mech.viewRelativePath, oldString, signal, 'reject-old-constant'),
          ).rejects.toThrow('常量必须使用 new 构造器')
          const fragmented: string = mech.text.replace(
            'var current: BeString =',
            'var current: BeString;\n        current =',
          )
          assert.notEqual(fragmented, mech.text)
          await expect(
            host.writeView(mech.viewRelativePath, fragmented, signal, 'reject-fragmented-local'),
          ).rejects.toThrow('局部变量声明必须带初始化式: current')
          const invalidConstants: readonly (readonly [string, string])[] = [
            ['G.create.string(new BeString.Const(""))', 'G.create.string(new BeLong.Const(1n))'],
            ['G.create.listN(label)', 'G.create.listN(new BeString.Const("text"))'],
          ]
          for (const [original, invalid] of invalidConstants) {
            const invalidView: string = mech.text.replace(original, invalid)
            assert.notEqual(invalidView, mech.text)
            await expect(
              host.writeView(mech.viewRelativePath, invalidView, signal, 'reject-constant-slot'),
            ).rejects.toThrow('不支持的常量表达式')
          }
          const invalidConstructions: readonly (readonly [string, string, string])[] = [
            ['new BeString.Const("")', 'new BeString("")', '不支持的常量表达式'],
            ['BeUI.Empty', 'new BeUI()', 'UI 空值必须使用 BeUI.Empty'],
            ['new BeDatetime.Const()', 'new BeDatetime.Const("0")', '此参数的空常量不接受实参'],
            ['new BeNumber.Const()', 'new BeNumber.Const("?")', '此参数的空常量不接受实参'],
            ['new BeFloat.Const(0)', 'new BeFloat.Const()', '此常量构造器必须传值'],
            ['new BeBool.Const(true)', 'new BeBool.Const("1")', 'Bool 常量必须使用 boolean 字面量'],
            [
              'new BeLong.Const(9007199254740993n)',
              'new BeLong.Const("9007199254740993")',
              'Long 常量必须使用 bigint 字面量',
            ],
            [
              'new BeLong.Const(9007199254740993n)',
              'new BeLong.Const(9007199254740993)',
              'Long 常量必须使用 bigint 字面量',
            ],
            [
              'new BeLong.Const(9223372036854775807n)',
              'new BeLong.Const(9223372036854775808n)',
              'Long 常量超出有符号 64 位范围',
            ],
            [
              'new BeLong.Const(-9223372036854775808n)',
              'new BeLong.Const(-9223372036854775809n)',
              'Long 常量超出有符号 64 位范围',
            ],
            ['new BeFloat.Const(0)', 'new BeFloat.Const("0")', 'Float 常量必须使用 number 字面量'],
            ['new BeFloat.Const(0)', 'new BeFloat.Const(1e39)', 'Float 常量超出有限 float32 范围'],
          ]
          for (const [original, invalid, diagnostic] of invalidConstructions) {
            const invalidView: string = mech.text.replace(original, invalid)
            assert.notEqual(invalidView, mech.text)
            await expect(
              host.writeView(mech.viewRelativePath, invalidView, signal, 'reject-constructor'),
            ).rejects.toThrow(diagnostic)
          }
          const canvasConstructor: string =
            'new BeCanvas.Const(CanvasFormat.Guid, ui.world.arena.AchievementCanvas)'
          const invalidCanvases: readonly (readonly [string, string])[] = [
            ['BeCanvas.fromGuidConst("' + 'e'.repeat(32) + '")', '常量必须使用 new 构造器'],
            [
              'new BeCanvas.Const(CanvasFormat.Guid, "' + 'e'.repeat(32) + '")',
              '不支持的调用属主或成员表达式',
            ],
          ]
          for (const [replacement, diagnostic] of invalidCanvases) {
            const invalidView: string = mech.text.replace(canvasConstructor, replacement)
            assert.notEqual(invalidView, mech.text)
            await expect(
              host.writeView(mech.viewRelativePath, invalidView, signal, 'reject-old-canvas'),
            ).rejects.toThrow(diagnostic)
          }
          const map: typeof mech = await host.readView(
            DerivedViewPaths.ts('ui/world/arena.map_/0'),
            new AbortController().signal,
            Option.none(),
          )
          await expect(
            host.writeView(
              map.viewRelativePath,
              map.text.replace('namespace ui.world.arena', 'namespace Map_' + 'c'.repeat(32)),
              signal,
              'reject-old-map-namespace',
            ),
          ).rejects.toThrow('零件 namespace 与转换依据不一致')
          await expect(
            host.writeView(
              mech.viewRelativePath,
              mech.text.replace('namespace ui.world.mec', 'namespace Mech_' + 'a'.repeat(32)),
              signal,
              'reject-old-mech-namespace',
            ),
          ).rejects.toThrow('零件 namespace 与转换依据不一致')
          const client: typeof mech = await host.readView(
            DerivedViewPaths.ts('ui/world/arena.map_/54'),
            new AbortController().signal,
            Option.none(),
          )
          const logic: ts.SourceFile = TsSyntax.parse(
            await readFile(join(reference, 'custom-logic.d.ts'), 'utf8'),
          )
          const namespaces: string[] = []
          const visitScope: (node: ts.Node, parent: string) => void = (
            node: ts.Node,
            parent: string,
          ): void => {
            if (ts.isModuleDeclaration(node)) {
              const name: string = parent + node.name.text
              namespaces.push(name)
              ts.forEachChild(node, (child: ts.Node): void => {
                visitScope(child, name + '.')
              })
            } else
              ts.forEachChild(node, (child: ts.Node): void => {
                visitScope(child, parent)
              })
          }
          visitScope(logic, '')
          assert.deepEqual(namespaces, ['ui', 'ui.world', 'ui.world.arena', 'ui.world.mec'])
          const deviceViews: readonly (readonly [typeof mech, string])[] = [
            [map, 'ui.world.arena'],
            [client, 'ui.world.arena'],
            [mech, 'ui.world.mec'],
          ]
          for (const [view, namespace] of deviceViews) {
            const syntax: ReturnType<typeof TsSyntax.namespace> = TsSyntax.namespace(
              TsSyntax.parse(view.text),
            )
            assert.equal(syntax.name, namespace)
            assert.equal(syntax.declaration.getFullText().includes('* - outer:'), false)
          }
          const sdkSyntax: ts.SourceFile = TsSyntax.parse(
            await readFile(join(reference, 'sdk.ts'), 'utf8'),
          )
          const declarationNames: string[] = sdkSyntax.statements.flatMap(
            (statement: ts.Statement): string[] => {
              if (ts.isVariableStatement(statement))
                return statement.declarationList.declarations.map(
                  (declaration: ts.VariableDeclaration): string =>
                    declaration.name.getText(sdkSyntax),
                )
              if (
                ts.isClassDeclaration(statement) ||
                ts.isInterfaceDeclaration(statement) ||
                ts.isTypeAliasDeclaration(statement) ||
                ts.isFunctionDeclaration(statement) ||
                ts.isModuleDeclaration(statement) ||
                ts.isEnumDeclaration(statement)
              )
                return statement.name === undefined ? [] : [statement.name.text]
              return []
            },
          )
          for (const { tsName, name } of sdk.platform.types) {
            if (name === VarTypeName.Void) continue
            assert.equal(
              declarationNames.filter((item: string): boolean => item === tsName).length,
              // Number 的类型联合与常量命名空间共同提供类型和值入口。
              name === VarTypeName.Number ? 2 : 1,
            )
            assert.ok(
              sdkSyntax.statements.some(
                (statement: ts.Statement): boolean =>
                  (ts.isClassDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) &&
                  statement.name?.text === tsName,
              ),
              tsName,
            )
          }
          const deviceFullPath: string = join(views, 'ui/world/mec.mech_/0.ts')
          await workspace.write('reference-probe.ts', probe)
          const configFullPath: string = join(views, '../tsconfig.json')
          const compilation: ts.ParsedCommandLine = Option.getOrThrow(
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
          assert.deepEqual(compilation.errors, [])
          const service: ts.LanguageService = ts.createLanguageService({
            fileExists: ts.sys.fileExists.bind(ts.sys),
            readFile: ts.sys.readFile.bind(ts.sys),
            getCurrentDirectory: ts.sys.getCurrentDirectory.bind(ts.sys),
            getScriptFileNames: (): string[] => [deviceFullPath, mapFullPath, probeFullPath],
            getScriptVersion: (): string => '0',
            getScriptSnapshot: (
              fileName: string,
            ): ReturnType<ts.LanguageServiceHost['getScriptSnapshot']> =>
              Option.getOrUndefined(
                Option.map(
                  Option.fromUndefinedOr(ts.sys.readFile(fileName)),
                  ts.ScriptSnapshot.fromString,
                ),
              ),
            getCompilationSettings: (): ts.CompilerOptions => compilation.options,
            getDefaultLibFileName: ts.getDefaultLibFilePath,
          })
          try {
            const position: number = mech.text.indexOf('keyDown2')
            assert.deepEqual(service.getSemanticDiagnostics(deviceFullPath), [])
            assert.deepEqual(
              service
                .getSemanticDiagnostics(mapFullPath)
                .map((diagnostic: ts.Diagnostic): string =>
                  ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
                ),
              [],
            )
            const canvasSymbol: ts.Node = Option.getOrThrow(
              Option.fromUndefinedOr(
                SdkDocumentTests.findNode(
                  generated,
                  (node: ts.Node): boolean =>
                    ts.isIdentifier(node) && node.text === 'AchievementCanvas',
                ),
              ),
            )
            const canvasDefinition: ts.DefinitionInfo = Option.getOrThrow(
              Option.fromUndefinedOr(
                service.getDefinitionAtPosition(
                  deviceFullPath,
                  canvasSymbol.getStart(generated),
                )?.[0],
              ),
            )
            assert.equal(relative(reference, canvasDefinition.fileName), 'custom-logic.d.ts')
            const logicText: string = await readFile(canvasDefinition.fileName, 'utf8')
            const canvasModule: string = '../views/ui/world/arena/AchievementCanvas.tsx'
            const logicFile: ts.SourceFile = ts.createSourceFile(
              canvasDefinition.fileName,
              logicText,
              ts.ScriptTarget.Latest,
              true,
              ts.ScriptKind.TS,
            )
            const importLiteral: ts.Node = Option.getOrThrow(
              Option.fromUndefinedOr(
                SdkDocumentTests.findNode(
                  logicFile,
                  (node: ts.Node): boolean =>
                    ts.isStringLiteral(node) && node.text === canvasModule,
                ),
              ),
            )
            const canvasTsx: ts.DefinitionInfo = Option.getOrThrow(
              Option.fromUndefinedOr(
                service.getDefinitionAtPosition(
                  canvasDefinition.fileName,
                  importLiteral.getStart(logicFile) + 1,
                )?.[0],
              ),
            )
            assert.equal(
              relative(views, canvasTsx.fileName).replaceAll('\\', '/'),
              'ui/world/arena/AchievementCanvas.tsx',
            )
            const completions: ts.CompletionInfo = Option.getOrThrow(
              Option.fromUndefinedOr(
                service.getCompletionsAtPosition(deviceFullPath, position, {}),
              ),
            )
            assert.ok(
              completions.entries.some(
                (entry: ts.CompletionEntry): boolean => entry.name === 'keyDown2',
              ),
            )
            const definitions: readonly ts.DefinitionInfo[] = Option.getOrThrow(
              Option.fromUndefinedOr(service.getDefinitionAtPosition(deviceFullPath, position + 1)),
            )
            assert.deepEqual(
              definitions.map((definition: ts.DefinitionInfo): readonly [string, string] => [
                relative(reference, definition.fileName),
                definition.name,
              ]),
              [['sdk.ts', 'keyDown2']],
            )
            const crossDevice: number = map.text.indexOf('.SharedAction(') + 2
            const crossDeviceDefinition: ts.DefinitionInfo = Option.getOrThrow(
              Option.fromUndefinedOr(
                service.getDefinitionAtPosition(mapFullPath, crossDevice)?.[0],
              ),
            )
            assert.equal(relative(reference, crossDeviceDefinition.fileName), 'custom-logic.d.ts')
            assert.equal(crossDeviceDefinition.name, 'SharedAction')
            const repoDefinition: ts.DefinitionInfo = Option.getOrThrow(
              Option.fromUndefinedOr(
                service.getDefinitionAtPosition(probeFullPath, probe.indexOf('unbound') + 1)?.[0],
              ),
            )
            assert.equal(relative(reference, repoDefinition.fileName), 'CodeRepo.ts')
            assert.equal(repoDefinition.name, 'unbound')
            const repoFile: ts.SourceFile = Option.getOrThrow(
              Option.fromUndefinedOr(service.getProgram()?.getSourceFile(repoDefinition.fileName)),
            )
            assert.equal(
              repoFile.getLineAndCharacterOfPosition(repoDefinition.textSpan.start).line,
              location.line,
            )
            assert.deepEqual(
              service
                .getSemanticDiagnostics(probeFullPath)
                .map((diagnostic: ts.Diagnostic): number => diagnostic.code),
              [
                2322, 2322, 2345, 2345, 2345, 2345, 2554, 2339, 2339, 2344, 2344, 2345, 2674, 2674,
                2554, 2554, 2554, 2554, 2554, 2345, 2345, 2345, 2345, 2554, 2673, 2554,
              ],
            )
          } finally {
            service.dispose()
          }
          const graph: Awaited<ReturnType<Host['readCallGraph']>> = await host.readCallGraph(
            { kind: 'calls', name: 'Tick' },
            signal,
            'sdk-callback',
          )
          assert.deepEqual(
            graph.calls.map(
              ({ kind, relativePath }: (typeof graph.calls)[number]): readonly [string, string] => [
                kind,
                relativePath,
              ],
            ),
            [['dynamic', 'ui/world/mec.mech_/0/event_start/Start.code']],
          )
          let edited: string = mech.text
            .replace('ui.world.arena.AchievementCanvas', 'ui.world.arena.NextCanvas')
            .replace(
              'G.create.listN(label)',
              'G.create.listN(this.#globals.title, new BeAny.Const())',
            )
            .replace('.read<BeFloat>', '.read<BeLong>')
            .replace('.callReturn<BeLong>', '.callReturn<BeFloat>')
            .replace('KeyCode.Backspace', 'KeyCode.Tab')
            .replace('ForceMode.Impulse', 'ForceMode.VelocityChange')
            .replace('new BeString.Const("Root")', 'new BeString.Const("Main")')
            .replace('new BeString.Const("phase")', 'new BeString.Const("next")')
            .replace('new BeString.Const("Later")', 'new BeString.Const("Paused")')
            .replace(
              'var running: BeBool = G.create.bool(new BeBool.Const(false));',
              'var running: BeBool = G.create.bool(new BeBool.Const(true));',
            )
            .replace('new BeLong.Const(9007199254740993n)', 'new BeLong.Const(-9007199254740993n)')
            .replace(
              'new BeFloat.Const(0.1234567890123456789)',
              'new BeFloat.Const(-1.234567890123456789E-7)',
            )
            .replace(
              'this.#globals.button.active(new BeBool.Const(true))',
              'this.#globals.surface.active(new BeBool.Const(false))',
            )
            .replace(
              'G.string.join(items, new BeString.Const(""))',
              'G.string.join(items, new BeString.Const(","))',
            )
          const tree: ts.SourceFile = ts.createSourceFile(
            'edit.ts',
            edited,
            ts.ScriptTarget.Latest,
            true,
          )
          const argumentEnds: number[] = []
          const collect: (node: ts.Node) => void = (node: ts.Node): void => {
            if (
              ts.isCallExpression(node) &&
              ts.isPropertyAccessExpression(node.expression) &&
              ['add', 'callFun', 'clickCB'].includes(node.expression.name.text)
            )
              argumentEnds.push(node.arguments.end)
            ts.forEachChild(node, collect)
          }
          collect(tree)
          assert.equal(argumentEnds.length, 3)
          for (const end of argumentEnds.reverse())
            edited = edited.slice(0, end) + ', new BeAny.Const()' + edited.slice(end)
          const changed: Awaited<ReturnType<Host['writeView']>> = await host.writeView(
            'temp/quillkit/views/ui/world/mec.mech_/0.ts',
            edited,
            signal,
            'sdk-write',
          )
          assert.equal(changed.written, true)
          assert.equal(
            await readFile(join(workspace.fullPath, 'shared.code'), 'utf8'),
            shared.replace('Enum 0', 'Enum 1'),
          )
          assert.equal(
            await readFile(
              join(workspace.fullPath, 'ui/world/mec.mech_/0/event_start/Start.code'),
              'utf8',
            ),
            expectedStart,
          )
          assert.equal(
            await readFile(
              join(workspace.fullPath, 'ui/world/mec.mech_/0/scripts/list.json'),
              'utf8',
            ),
            firstList,
          )
          assert.equal(
            await readFile(
              join(workspace.fullPath, 'ui/world/arena.map_/0/scripts/list.json'),
              'utf8',
            ),
            secondList,
          )
          const printer: ts.Printer = ts.createPrinter({ removeComments: true })
          const reread: typeof map = await host.readView(
            DerivedViewPaths.ts('ui/world/arena.map_/0'),
            new AbortController().signal,
            Option.none(),
          )
          assert.notEqual(
            printer.printFile(TsSyntax.parse(reread.text)),
            printer.printFile(TsSyntax.parse(map.text)),
          )
          assert.equal(
            printer.printFile(TsSyntax.parse(reread.text)),
            printer.printFile(TsSyntax.parse(map.text)).replace('KeyCode.Backspace', 'KeyCode.Tab'),
          )
          const updatedRepository: string = await readFile(join(reference, 'CodeRepo.ts'), 'utf8')
          assert.notEqual(updatedRepository, repository.text)
          await unlink(join(reference, 'CodeRepo.ts'))
          await expect
            .poll(async (): Promise<string> => readFile(join(reference, 'CodeRepo.ts'), 'utf8'), {
              timeout: 5000,
            })
            .toBe(updatedRepository)
          const current: typeof mech = await host.readView(
            DerivedViewPaths.ts('ui/world/mec.mech_/0'),
            new AbortController().signal,
            Option.none(),
          )
          await expect(
            host.writeView(
              'temp/quillkit/views/ui/world/mec.mech_/0.ts',
              current.text.replace('"Tick"', '"Missing"'),
              signal,
              'sdk-reject-callback',
            ),
          ).rejects.toThrow('脚本名称不能修改')
          await assert.rejects(
            host.writeView(
              'temp/quillkit/views/ui/world/arena.map_/0.ts',
              (
                await host.readView(
                  DerivedViewPaths.ts('ui/world/arena.map_/0'),
                  new AbortController().signal,
                  Option.none(),
                )
              ).text.replace('addForce', 'fixedLoopAct'),
              signal,
              'sdk-reject-action',
            ),
          )
          await expect(
            host.writeView(
              'temp/quillkit/views/ui/world/arena.map_/54.ts',
              client.text.replace('$mapIndex: BeFloat', '$mapIndex: BeString'),
              signal,
              'sdk-reject-event',
            ),
          ).rejects.toThrow('事件签名由平台决定')
          assert.equal(
            await readFile(join(workspace.fullPath, 'shared.code'), 'utf8'),
            shared.replace('Enum 0', 'Enum 1'),
          )
          assert.equal(
            await readFile(
              join(workspace.fullPath, 'ui/world/mec.mech_/0/event_start/Start.code'),
              'utf8',
            ),
            expectedStart,
          )
          assert.equal(
            (
              await host.readView(
                DerivedViewPaths.ts('ui/world/arena.map_/54'),
                new AbortController().signal,
                Option.none(),
              )
            ).text,
            client.text,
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
