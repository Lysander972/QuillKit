import { sdk } from '../../../src/toolkit/sdk_registry/sdk.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { expect, test, type TestContext } from 'vitest'
import {
  copyFile,
  link,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import type { Dirent } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { Option } from 'effect'
import { EnvironmentVariables } from '../../../tools/cli/runtime/EnvironmentVariables.ts'
import { CanvasConverter } from '@quillkit/host/canvas'
import { unzipSync, zipSync } from 'fflate'
import type { UnzipFileInfo, Unzipped } from 'fflate'
import { CarrierStructure } from '../../../src/toolkit/project/CarrierStructure.ts'
import { CarrierTs } from '../../../src/toolkit/project/CarrierTs.ts'
import { CanvasRendererReference } from '../../../src/toolkit/workspace/delivery/presentation/views/references/CanvasRendererReference.ts'

/**
 * @anchor vscode-host-bootstrap
 * @anchor host-shell-logging
 * @anchor vscode-canvas-display-boundary
 * @anchor frontend-setup
 */
export class ExtensionBundleTest {
  private static readonly archiveBytes: number = 16 * 1024 * 1024
  private static readonly expandedBytes: number = 64 * 1024 * 1024
  private static readonly memberBytes: number = 12 * 1024 * 1024
  private static readonly members: number = 512
  private static readonly fixtureBytes: number = 96 * 1024 * 1024
  private static readonly integrationTimeoutMs: number = 420_000
  private static readonly fixtureTimeoutMs: number = 30_000

  private constructor() {}

  private static unpack(bytes: Uint8Array): Unzipped {
    let total: number = 0
    let count: number = 0
    return unzipSync(bytes, {
      filter: (entry: UnzipFileInfo): boolean => {
        if (!entry.name.startsWith('extension/') || entry.name.endsWith('/')) return false
        count += 1
        total += entry.originalSize
        assert.ok(count <= ExtensionBundleTest.members, 'VSIX 解包成员数超出预算')
        assert.ok(
          entry.originalSize <= ExtensionBundleTest.memberBytes,
          'VSIX 归档成员超出字节预算 ' + entry.name,
        )
        assert.ok(total <= ExtensionBundleTest.expandedBytes, 'VSIX 解包总量超出字节预算')
        return true
      },
    })
  }

  static {
    test('VSIX 解包拒绝超出成员预算的归档', (): void => {
      const file: Uint8Array = new Uint8Array([1])
      const entries: Record<string, Uint8Array> = { 'extension/a.js': file }
      assert.deepEqual(ExtensionBundleTest.unpack(zipSync(entries)), entries)

      for (let index: number = 0; index < ExtensionBundleTest.members; index += 1)
        entries['extension/assets/' + String(index)] = file
      expect((): Unzipped => ExtensionBundleTest.unpack(zipSync(entries))).toThrow('成员数超出预算')
    })

    const verifyRelease: (context: TestContext) => Promise<void> = async (
      context: TestContext,
    ): Promise<void> => {
      const { signal }: TestContext = context
      await mkdir('_build/tests', { recursive: true })
      const fixtureFullPath: string = await mkdtemp(resolve('_build/tests/extension-'))
      const workspaceFullPath: string = join(fixtureFullPath, 'project')
      const homeFullPath: string = join(fixtureFullPath, 'home')
      const settings: string = 'guid: extension\nname: 扩展验证\nmainMap: ""'
      const archiveFullPath: string = resolve('_build/integration/quillkit.vsix')
      const integrationFullPath: string = join(fixtureFullPath, 'integration.mjs')
      const extensionFullPath: string = join(fixtureFullPath, 'extension')
      const developmentFullPath: string = join(fixtureFullPath, 'src/frontend')
      const atlasGuid: string = 'e'.repeat(32)
      const spineGuid: string = 'f'.repeat(32)
      const textureGuid: string = 'a3'.repeat(16)
      const projectFiles: Readonly<Record<string, string>> = {
        'arena.map.guid': 'a'.repeat(32),
        'arena.map_/map.json': 'version:1\nsetting:{groundType:4}',
        'arena.map_/mech.json': 'list:["1-10","2-10"]',
        'arena.map_/1/device.json': 'type:10',
        'arena.map_/1/scripts/list.json': '["run","other"]',
        'arena.map_/1/scripts/run.code':
          'begincodeV2\nname:run\nlines:\nString local=fun AppID()\nact 10.1.other()\nendcode\n',
        'arena.map_/2/device.json': 'type:10',
        'arena.map_/2/scripts/list.json': '["layout","otherLayout"]',
        'arena.map_/2/scripts/otherLayout.code':
          'begincodeV2\nname:otherLayout\nlines:\nfun create.canvas(Canvas guid@1cccccccccccccccccccccccccccccccc)\nendcode\n',
        'arena.map_/2/scripts/layout.code':
          'begincodeV2\nname:layout\nlines:\nfun create.canvas(Canvas guid@1cccccccccccccccccccccccccccccccc)\nendcode\n',
        'arena.map_/1/scripts/other.code': 'begincodeV2\nname:other\nlines:\nendcode\n',
        'actor.atlas':
          'texture.png\nsize: 296,300\nformat: RGBA8888\nfilter: Nearest,Nearest\nrepeat: none\nregion\n  rotate: false\n  xy: 74,75\n  size: 2,2\n  orig: 2,2\n  offset: 0,0\n  index: -1',
        'actor.atlas.guid': atlasGuid,
        'actor.json': JSON.stringify({
          skeleton: { spine: '3.8.99', width: 8, height: 8 },
          bones: [{ name: 'root' }],
          slots: [{ name: 'slot', bone: 'root', attachment: 'region' }],
          skins: [{ name: 'default', attachments: { slot: { region: { width: 4, height: 4 } } } }],
          animations: {
            still: {
              bones: {
                root: {
                  translate: [
                    { x: 0, y: 0 },
                    { time: 1, x: 0, y: 0 },
                  ],
                },
              },
            },
            move: {
              bones: {
                root: {
                  translate: [
                    { x: 0, y: 0 },
                    { time: 1, x: 32, y: 0 },
                  ],
                },
              },
            },
          },
        }),
        'actor.json.guid': spineGuid,
        'texture.png.guid': JSON.stringify({ guid: textureGuid }),
      }
      try {
        assert.ok(
          (await stat(archiveFullPath)).size <= ExtensionBundleTest.archiveBytes,
          'VSIX 压缩产物超出字节预算',
        )
        const archive: ReturnType<typeof ExtensionBundleTest.unpack> = ExtensionBundleTest.unpack(
          await readFile(archiveFullPath),
        )
        const nodeModules: readonly string[] = Object.keys(archive).filter(
          (name: string): boolean =>
            name.endsWith('.mjs') && !name.startsWith('extension/node_modules/'),
        )
        assert.ok(nodeModules.length <= 32, 'VSIX Node 模块超过发行分块预算')
        const entries: [string, Uint8Array][] = Object.entries(archive)
        for (const [name, bytes] of entries) {
          if (nodeModules.includes(name)) {
            const lines: number = new TextDecoder().decode(bytes).split('\n').length
            assert.ok(lines <= 160, name + ' 未保持发行压缩，实际行数 ' + String(lines))
          }
          assert.ok(
            !['extension/pi/', 'extension/src/', 'extension/node_modules/piscina/src/'].some(
              (prefix: string): boolean => name.startsWith(prefix),
            ) && !name.endsWith('.map'),
            name,
          )
        }
        const directories: Set<string> = new Set(
          entries.map(([name]: [string, Uint8Array]): string =>
            dirname(join(fixtureFullPath, name)),
          ),
        )
        await Promise.all(
          [...directories].map(async (directory: string): Promise<void> => {
            await mkdir(directory, { recursive: true })
          }),
        )
        await Promise.all(
          entries.map(([name, bytes]: [string, Uint8Array]): Promise<void> =>
            writeFile(join(fixtureFullPath, name), bytes),
          ),
        )
        await mkdir(developmentFullPath, { recursive: true })
        await mkdir(homeFullPath)
        await mkdir(join(fixtureFullPath, 'res/fonts'), { recursive: true })
        await link(
          join(extensionFullPath, 'res/fonts/Alibaba-Puhui_Medium.ttf'),
          join(fixtureFullPath, 'res/fonts/Alibaba-Puhui_Medium.ttf'),
        )
        const skill: string = await readFile(
          join(extensionFullPath, 'skill/QuillKit/SKILL.md'),
          'utf8',
        )
        await mkdir(join(workspaceFullPath, 'arena.map_/1/scripts'), { recursive: true })
        await mkdir(join(workspaceFullPath, 'arena.map_/2/scripts'), { recursive: true })
        await mkdir(join(workspaceFullPath, 'repository'))
        await writeFile(join(workspaceFullPath, 'setting.json'), settings)
        for (const [relativePath, text] of Object.entries(projectFiles))
          await writeFile(join(workspaceFullPath, relativePath), text, 'utf8')
        await writeFile(
          join(workspaceFullPath, 'arena.map'),
          CarrierStructure.create(
            CarrierTs.read(`export default { kind: 'map', name: 'arena', settings: { groundType: 4 }, children: [
              { kind: 'device', id: 1, type: 10, fields: {} },
              { kind: 'device', id: 2, type: 10, fields: {} },
            ] }`),
          ).bytes,
        )
        const nativeFixtureFullPath: string = resolve('test/data/projects/方法汇总')
        for (const relativePath of [
          'mec.mech',
          'mec.mech.guid',
          'mec.mech_/mech.json',
          'mec.mech_/0/device.json',
        ]) {
          const fullPath: string = join(workspaceFullPath, relativePath)
          await mkdir(dirname(fullPath), { recursive: true })
          await copyFile(join(nativeFixtureFullPath, relativePath), fullPath)
        }
        const mapFixtureFullPath: string = resolve('test/data/projects/姓氏玩法')
        for (const relativePath of [
          'test.map',
          'test.map.guid',
          'test.map_/map.json',
          'test.map_/mech.json',
          'test.map_/0/device.json',
          'test.map_/2/device.json',
        ]) {
          const fullPath: string = join(workspaceFullPath, relativePath)
          await mkdir(dirname(fullPath), { recursive: true })
          await copyFile(join(mapFixtureFullPath, relativePath), fullPath)
        }
        await copyFile(
          resolve('res/frontend/icons/codex.png'),
          join(workspaceFullPath, 'texture.png'),
        )
        await writeFile(
          join(workspaceFullPath, 'preview.canvas'),
          CanvasConverter.toBinary(
            CanvasTsx.read(
              `<Canvas name={"面板"}>
<UIRect name={"红色方框"} size={[20, 20, 1]} color={rgba(255,0,0,255)}>
<UIRect name={"红色方框"} size={[4, 4, 1]} />
</UIRect>
</Canvas>`,
            ),
          ),
        )
        await writeFile(join(workspaceFullPath, 'preview.canvas.guid'), 'b'.repeat(32), 'utf8')
        await copyFile(
          join(workspaceFullPath, 'preview.canvas'),
          join(workspaceFullPath, 'source.canvas'),
        )
        await writeFile(join(workspaceFullPath, 'source.canvas.guid'), 'c'.repeat(32), 'utf8')
        await writeFile(
          join(workspaceFullPath, 'spine.canvas'),
          CanvasConverter.toBinary(
            CanvasTsx.read(
              `<Canvas name={"姿态"}>
<UISpine name={"骨架"} size={[2, 8, 1]} atlasGuid={"${atlasGuid}"} jsonGuid={"${spineGuid}"} pngGuids={["${textureGuid}"]} animIndex={1n} />
</Canvas>`,
            ),
          ),
        )
        await writeFile(join(workspaceFullPath, 'spine.canvas.guid'), 'd'.repeat(32), 'utf8')
        const beaverFullPath: string = resolve(
          'test/data/projects/兔兔回家_release/res/场景物体/河狸',
        )
        for (const file of ['beaver.atlas', 'beaver.skel', 'beaver.png']) {
          await copyFile(join(beaverFullPath, file), join(workspaceFullPath, file))
          await copyFile(
            join(beaverFullPath, file + '.guid'),
            join(workspaceFullPath, file + '.guid'),
          )
        }
        await writeFile(
          join(workspaceFullPath, 'beaver.canvas'),
          CanvasConverter.toBinary(
            CanvasTsx.read(
              `<Canvas name={"河狸"}>
<UISpine name={"二进制骨架"} size={[232.37608, 240, 1]} anchor={TextAnchor.MIDDLE_CENTER} parentAnchor={TextAnchor.MIDDLE_CENTER} atlasGuid={"ce34e8cdd78a46a4a8b702ddccd9e859"} skelGuid={"7f2762d2211d4bc9bf5c6f1b5337d369"} pngGuids={["9284a9d68e8d42e48c17cde67fe9beaa"]} animIndex={3n} skinIndex={0n} />
</Canvas>`,
            ),
          ),
        )
        await writeFile(join(workspaceFullPath, 'beaver.canvas.guid'), 'a1'.repeat(16), 'utf8')
        const script: string = `
          import assert from 'node:assert/strict';
          import { AsyncLocalStorage } from 'node:async_hooks';
          import childProcess from 'node:child_process';
          import { createHash } from 'node:crypto';
           import { createRequire, registerHooks, syncBuiltinESMExports } from 'node:module';
          import { createServer, Socket } from 'node:net';
          import fs from 'node:fs';
          import fsPromises from 'node:fs/promises';
          import { mkdir, readFile, readdir, rmdir, stat, unlink, writeFile } from 'node:fs/promises';
          import { join, relative, resolve, sep } from 'node:path';
          import { createContext, SourceTextModule } from 'node:vm';
          import { pathToFileURL } from 'node:url';
          const reservation = createServer();
          await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
          const port = reservation.address().port;
          await new Promise(resolve => reservation.close(resolve));
          const registrations = [];
          const commands = new Map();
          const contexts = new Map();
          const callFrames = [];
          let shownOutput = 0;
          let openedCallPages = 0;
          let revealedCallPages = 0;
          let callPage;
          let requestCalls;
          const startupLog = [];
          let workspaceConfigReads = 0;
          let assetWorkflows = {};
          const disposable = { dispose() {} };
          let sidebar;
          let canvas;
          let receive;
          const uri = fsPath => ({ scheme: 'file', fsPath, toString() { return fsPath; } });
          const gitCanvasRevisions = new Map();
          globalThis.extensionTestApi = {
            window: {
              createOutputChannel(name, options) {
                assert.equal(name, 'QuillKit');
                assert.deepEqual(options, { log: true });
                return {
                  ...Object.fromEntries(['trace', 'debug', 'info', 'warn', 'error'].map(level =>
                    [level, message => startupLog.push({ level, message })]
                  )),
                  dispose() {}, show() { shownOutput++; }
                };
              },
              tabGroups: { all: [] },
              onDidChangeActiveTextEditor() { return disposable; },
              showErrorMessage(message) { process.stderr.write(String(message)); return Promise.resolve(); },
              createWebviewPanel(kind, title, column) {
                assert.equal(kind, 'quillkit.callLog');
                assert.equal(title, 'QuillKit 调用记录');
                assert.equal(column, -1);
                openedCallPages++;
                let close;
                callPage = {
                  reveal() { revealedCallPages++; },
                  dispose() { close(); },
                  onDidDispose(callback) { close = callback; return disposable; },
                  webview: {
                    cspSource: 'test:',
                    asWebviewUri(value) { return value; },
                    onDidReceiveMessage(callback) { requestCalls = callback; return { dispose() { requestCalls = undefined; } }; },
                    async postMessage(frame) { callFrames.push(frame); return true; }
                  },
                };
                return callPage;
              },
              registerCustomEditorProvider(name, provider) { registrations.push(name); canvas = provider; return disposable; },
              registerWebviewViewProvider(name, provider, options) {
                assert.equal(options.webviewOptions.retainContextWhenHidden, true);
                registrations.push(name); sidebar = provider; return disposable;
              },
              async showTextDocument(value, options) { this.opened = { value, options }; }
            },
            workspace: {
              workspaceFolders: [{ uri: { fsPath: ${JSON.stringify(workspaceFullPath)} } }],
              textDocuments: [],
              getWorkspaceFolder() { return this.workspaceFolders[0]; },
              onDidChangeConfiguration() { return disposable; },
              onDidChangeWorkspaceFolders() { return disposable; },
              onDidOpenTextDocument() { return disposable; },
              onDidCloseTextDocument() { return disposable; },
              onDidChangeTextDocument() { return disposable; },
              asRelativePath(value) {
                return value.scheme === 'file' ? relative(project, value.fsPath).split(sep).join('/') : value.fsPath;
              },
              fs: {
                async readFile(value) {
                  assert.equal(value.scheme, 'git');
                  return readFile(gitCanvasRevisions.get(value.toString()));
                },
              },
              getConfiguration(section) { workspaceConfigReads++; return { get(key, defaultValue) { if (key === 'quillkit.assets.comfyCloud.workflows') return assetWorkflows; return section === 'quillkit' ? defaultValue : port; } }; }
            },
            languages: {
              createDiagnosticCollection() { return { clear() {}, dispose() {} }; },
              registerDefinitionProvider() { return disposable; },
              registerReferenceProvider() { return disposable; },
              registerHoverProvider() { return disposable; },
              registerDocumentLinkProvider() { return disposable; },
              registerDocumentSymbolProvider() { return disposable; },
              registerDocumentSemanticTokensProvider() { return disposable; },
              registerSignatureHelpProvider() { return disposable; },
            },
            commands: {
              registerCommand(name, callback) { registrations.push(name); commands.set(name, callback); return disposable; },
              async executeCommand(name, key, value) { assert.equal(name, 'setContext'); contexts.set(key, value); },
            },
            Disposable: class {
              constructor(dispose) { this.dispose = dispose; }
              static from(...items) { return new this(() => { for (const item of items) item.dispose(); }); }
            },
            Uri: { file: uri, joinPath(base, ...segments) { return uri(base.fsPath + '/' + segments.join('/')); } }
          };
          const stub = 'data:text/javascript,' + encodeURIComponent('export const ViewColumn={Active:-1}; export const window=globalThis.extensionTestApi.window; export const workspace=globalThis.extensionTestApi.workspace; export const languages=globalThis.extensionTestApi.languages; export const commands=globalThis.extensionTestApi.commands; export const Disposable=globalThis.extensionTestApi.Disposable; export const Uri=globalThis.extensionTestApi.Uri; export const ExtensionMode={Production:1,Development:2,Test:3}; export const version="1.100.0"; export const env={appName:"VS Code",language:"zh-cn"}; export class EventEmitter { event() { return { dispose() {} }; } fire() {} dispose() {} } export class CancellationError extends Error {} export class CompletionItem {} export class CodeLens {} export class CallHierarchyItem {} export class CodeAction {} export class DocumentLink {} export class TypeHierarchyItem {} export class Diagnostic {} export class InlayHint {} export class SymbolInformation {}');
          const vscodeStub = stub + encodeURIComponent(' export class Range { constructor(line) { this.start = { line }; } } export const CodeActionKind = { Empty: "", QuickFix: "quickfix", Refactor: "refactor", RefactorExtract: "refactor.extract", RefactorInline: "refactor.inline", RefactorRewrite: "refactor.rewrite", Source: "source", SourceOrganizeImports: "source.organizeImports" };');
          const osStub = 'data:text/javascript,' + encodeURIComponent('export * from "os"; export function homedir() { return ' + ${JSON.stringify(JSON.stringify(homeFullPath))} + '; }');
          registerHooks({ resolve(specifier, context, nextResolve) { if (specifier === 'node:os') return { url: osStub, format: 'module', shortCircuit: true }; return specifier === 'vscode' ? { url: vscodeStub, format: 'module', shortCircuit: true } : nextResolve(specifier, context); }, load(url, context, nextLoad) { return url === vscodeStub || url === osStub ? { format: 'module', source: decodeURIComponent(url.slice('data:text/javascript,'.length)), shortCircuit: true } : nextLoad(url, context); } });
          const manifest = JSON.parse(await readFile(${JSON.stringify(join(extensionFullPath, 'package.json'))}, 'utf8'));
          const iconBytes = icon => readFile(join(${JSON.stringify(extensionFullPath)}, icon));
          assert.deepEqual(await iconBytes(manifest.icon), await readFile(${JSON.stringify(resolve('res/frontend/icons/quillkit.png'))}));
          const sidebarIcon = await readFile(${JSON.stringify(resolve('res/frontend/icons/quillkit-sidebar.svg'))});
          const [container] = manifest.contributes.viewsContainers.activitybar;
          assert.deepEqual(await iconBytes(container.icon), sidebarIcon);
          assert.deepEqual(await iconBytes(manifest.contributes.views[container.id][0].icon), sidebarIcon);
          assert.equal(manifest.files.some(file => /^ToolkitKernel[.](mjs|wasm)$/.test(file)), false);
          assert.equal((await readdir(${JSON.stringify(extensionFullPath)})).some(file => file.startsWith('ToolkitKernel')), false);
          const titleActions = manifest.contributes.menus['view/title'].filter(action => action.when === 'view == quillkit.mcpLog' && action.group.startsWith('navigation@')).sort((left, right) => left.group.localeCompare(right.group));
          assert.deepEqual(titleActions.map(action => action.command), ['quillkit.showCallLog', 'quillkit.showLogs', 'quillkit.restartHost']);
          for (const action of titleActions) assert.match(manifest.contributes.commands.find(entry => entry.command === action.command).icon, /^[$][(][a-z-]+[)]$/);
          assert.equal(manifest.contributes.commands.find(entry => entry.command === 'quillkit.restartHost').enablement, '!quillkit.hostStarting');
          const extension = await import(new URL(manifest.main, ${JSON.stringify(pathToFileURL(join(extensionFullPath, 'package.json')).href)}));
          assert.equal(typeof extension.activate, 'function');
          assert.equal(typeof extension.deactivate, 'function');
          {
            const { Piscina } = await import(${JSON.stringify(pathToFileURL(join(extensionFullPath, 'node_modules/piscina/dist/index.js')).href)});
             const require = createRequire(${JSON.stringify(join(extensionFullPath, 'ComputeWorker.mjs'))});
             assert.equal(require.resolve('canvaskit-wasm/bin/canvaskit.wasm'), ${JSON.stringify(join(extensionFullPath, 'node_modules/canvaskit-wasm/bin/canvaskit.wasm'))});
            const worker = new Piscina({filename: ${JSON.stringify(join(extensionFullPath, 'ComputeWorker.mjs'))}, minThreads: 0, maxThreads: 1, execArgv: []});
            const compute = async (name, input) => {
              const { result, queueMs, runMs } = await worker.run({ input, submittedAt: performance.now() }, {name});
              assert.ok(queueMs >= 0 && runMs >= 0);
              return result;
            };
            try {
            const diff = await compute('tsDiff', { original: 'old', updated: 'new' });
            assert.deepEqual(diff.success, [{ start: 0, end: 3, text: 'new' }]);
            const repeated = await compute('tsDiff', { original: '甲😀甲😀甲\\r\\n', updated: '😀甲😀甲😀\\n' });
            assert.deepEqual(repeated.success, [
              { start: 0, end: 1, text: '' },
              { start: 6, end: 6, text: '😀' },
              { start: 8, end: 10, text: '\\n' },
            ]);
            const layout = '<Canvas name={"验证"}><UIRect name={"中文😀"} size={[2.25, 4.5, 0]} /></Canvas>';
            const canvas = await compute('canvasConversion', { direction: 'tsx-entity', content: layout, module: [], imageSlices: [] });
            const canvasTsx = await compute('canvasConversion', { direction: 'entity-tsx', content: canvas.success.text, module: [], imageSlices: [] });
            assert.match(canvasTsx.success.text, /验证/);
            assert.match(canvasTsx.success.text, /2[.]25/);
            const base64 = await compute('canvasConversion', { direction: 'tsx-base64', content: layout, module: [], imageSlices: [] });
            const fromInline = await compute('canvasConversion', { direction: 'base64-tsx', content: base64.success.text, module: [], imageSlices: [] });
            assert.match(fromInline.success.text, /2[.]25/);
            const invalidUtf8 = await compute('canvasConversion', {
              direction: 'entity-tsx',
              content: Buffer.from([2, 118, 49, 1, 255, 16, 0, 0]).toString('base64'),
              module: [],
              imageSlices: [],
            });
            assert.equal(invalidUtf8.failure.code, 'ERR_ENCODING_INVALID_ENCODED_DATA');
            assert.deepEqual(invalidUtf8.failure.details, { offset: 4, length: 1 });
            const invalid = await compute('canvasConversion', { direction: 'base64-tsx', content: 'invalid', module: [], imageSlices: [] });
            assert.equal(invalid.failure.code, 'canvas-conversion');
            } finally { await worker.destroy(); }
          }
          const context = { subscriptions: [], globalStorageUri: { fsPath: ${JSON.stringify(join(workspaceFullPath, 'storage'))} }, extensionUri: { fsPath: ${JSON.stringify(extensionFullPath)} }, extensionMode: 1, extension: { packageJSON: manifest } };
          const states = [];
          let disposeSidebar;
          const mountSidebar = () => {
            let visibilityChanged;
            const view = {
              visible: true,
              onDidChangeVisibility(callback) { visibilityChanged = callback; return disposable; },
              onDidDispose(callback) { disposeSidebar = callback; return disposable; },
              webview: {
                cspSource: 'test:',
                asWebviewUri(value) { return value; },
                onDidReceiveMessage(callback) { receive = callback; return disposable; },
                async postMessage(message) {
                  if (!view.visible) return false;
                  if (message.kind === 'state') {
                    states.push(message.payload);
                    globalThis.configuredState = message;
                  }
                  assert.notEqual(message.kind, 'calls');
                  return true;
                }
              }
            };
            sidebar.resolveWebviewView(view);
            assert.ok(view.webview.html.includes('正在连接插件…'));
            receive({ action: 'ready', target: null });
            return visible => {
              view.visible = visible;
              visibilityChanged();
            };
          };
          const waitFor = async predicate => {
            const deadline = Date.now() + 30000;
            while (!predicate(states.at(-1))) {
              if (Date.now() > deadline) throw new Error('侧栏状态未交付: ' + JSON.stringify(states.at(-1)));
              await new Promise(resolve => setTimeout(resolve, 10));
            }
            return states.at(-1);
          };
          const originalFetch = globalThis.fetch;
          globalThis.fetch = (url, ...options) => String(url).startsWith('https://api.github.com/')
            ? Promise.resolve(Response.json({ tag_name: 'v0.1.0', html_url: 'https://github.com/Lysander972/QuillKit/releases/tag/v0.1.0' }))
            : originalFetch(url, ...options);
          const project = ${JSON.stringify(workspaceFullPath)};
          const setting = join(project, 'setting.json');
          const originalSettings = await readFile(setting);
          const nestedSetting = join(project, 'repository', 'setting.json');
          await writeFile(nestedSetting, originalSettings);
          await unlink(setting);
          const workspaceActivity = [];
          const originalWatch = fs.watch;
          const originalReaddir = fs.promises.readdir;
          const directoryRead = (path, operation) => {
            const target = resolve(String(path));
            if (target === project || target.startsWith(project + sep))
              workspaceActivity.push([operation, target]);
          };
          fs.watch = (path, ...args) => {
            directoryRead(path, 'watch');
            return originalWatch(path, ...args);
          };
          fs.promises.readdir = (path, ...args) => {
            directoryRead(path, 'readdir');
            return originalReaddir(path, ...args);
          };
          syncBuiltinESMExports();
          const rejected = async (status, error) => {
            const state = await waitFor(state => state?.status === status && !contexts.get('quillkit.hostStarting'));
            assert.equal(state.endpoint, '');
            if (error) assert.match(state.error, error);
            assert.deepEqual(workspaceActivity, []);
            assert.equal(workspaceConfigReads, 0);
          };
          extension.activate(context);
          process.send('启动与重试');
          assert.deepEqual(registrations, ['quillkit.mcpLog','quillkit.canvasPreview','quillkit.showCallLog','quillkit.showLogs','quillkit.restartHost','quillkit.openCodeRepository','quillkit.setComfyCloudKey']);
          const changeSidebarVisibility = mountSidebar();
          assert.equal(contexts.get('quillkit.hostStarting'), true);
          assert.equal(states[0].status, '正在检查工程设置…');
          assert.equal(states[0].starting, true);
          assert.deepEqual(workspaceActivity, []);
          await rejected('请打开包含 setting.json 的 CreatAI 工程');
          await mkdir(setting);
          commands.get('quillkit.restartHost')();
          await rejected('请打开包含 setting.json 的 CreatAI 工程');
          await rmdir(setting);
          await writeFile(setting, '{');
          commands.get('quillkit.restartHost')();
          await rejected('Host 启动失败', /Hjson|line|column|position/i);
          await writeFile(setting, JSON.stringify({ guid: 'other', name: 'Other' }));
          commands.get('quillkit.restartHost')();
          await rejected('Host 启动失败', /mainMap/);
          await unlink(nestedSetting);
          await writeFile(setting, originalSettings);
          commands.get('quillkit.showLogs')();
          assert.equal(shownOutput, 1);
          try {
            await new Promise(resolve => reservation.listen(port, '127.0.0.1', resolve));
            commands.get('quillkit.restartHost')();
            assert.match((await waitFor(state => state?.status === 'Host 启动失败')).error, /EADDRINUSE/);
            await new Promise(resolve => reservation.close(resolve));
            const scan = Promise.withResolvers();
            fs.promises.readdir = async (path, ...args) => {
              directoryRead(path, 'readdir');
              if (resolve(String(path)) === project) await scan.promise;
              return originalReaddir(path, ...args);
            };
            syncBuiltinESMExports();
            states.length = 0;
            workspaceActivity.length = 0;
            commands.get('quillkit.restartHost')();
            try {
              const scanning = await waitFor(state => state?.status === '正在扫描工程…');
              const elapsed = scanning.startupStages.at(-1).elapsedMs;
              const tick = await waitFor(state => state?.status === scanning.status &&
                state.startupStages.at(-1).elapsedMs >= elapsed + 100);
              assert.deepEqual(tick.startupStages.slice(0, -1), scanning.startupStages.slice(0, -1));
              assert.equal(tick.startupStages.at(-1).progress, null);
              changeSidebarVisibility(false);
              const hiddenFrames = states.length;
              changeSidebarVisibility(true);
              assert.equal(states.length, hiddenFrames + 1);
              assert.equal(states.at(-1).status, scanning.status);
              assert.ok(states.at(-1).startupStages.at(-1).elapsedMs >= tick.startupStages.at(-1).elapsedMs);
            } finally {
              scan.resolve();
            }
            const startup = await waitFor(state => !!state?.endpoint && !state.starting);
            assert.equal(workspaceActivity.filter(([operation, path]) => operation === 'readdir' && path === project).length, 1);
            const { Window } = await import('happy-dom');
            const { HjsonDocument: Hjson } = await import(${JSON.stringify(pathToFileURL(resolve('src/toolkit/foundation/hjson/HjsonDocument.ts')).href)});
            const { CarrierBinary } = await import(${JSON.stringify(pathToFileURL(resolve('src/toolkit/project/CarrierBinary.ts')).href)});
            assert.deepEqual(startup.startupStages.map(stage => stage.label), [
              '正在检查工程设置…', '正在读取插件配置…', '正在加载 Host 模块…',
              '正在加载插件资源…', '正在扫描工程…', '正在生成工程视图…', '正在发布工程视图…',
              '正在启动 MCP…', '正在启动语言服务…', '正在读取工程与工具信息…', '正在检测一键配置…',
            ]);
            for (const stage of startup.startupStages) {
              assert.ok(Number.isFinite(stage.elapsedMs) && stage.elapsedMs >= 0);
              assert.ok(states.some(state => state.status === stage.label));
            }
            const viewProgress = states
              .filter(state => state.status === '正在生成工程视图…')
              .map(state => state.startupStages.at(-1).progress)
              .filter(progress => progress !== null);
            const total = viewProgress.at(-1).total;
            assert.ok(total > 0);
            assert.ok(viewProgress.every(progress => progress.total === total));
            assert.deepEqual([...new Set(viewProgress.map(progress => progress.completed))],
              Array.from({ length: total + 1 }, (_, completed) => completed));
            assert.ok(states.some(state => state.status === '正在启动语言服务…' && state.endpoint));
            assert.ok(states.some(state => state.status === '正在检测一键配置…' && state.tools.length));
            changeSidebarVisibility(false);
            const readyFrames = states.length;
            changeSidebarVisibility(true);
            assert.equal(states.length, readyFrames + 1);
            assert.deepEqual(states.at(-1).startupStages, startup.startupStages);
            assert.ok(workspaceActivity.some(([operation]) => operation === 'readdir'));
            assert.ok(workspaceActivity.some(([operation]) => operation === 'watch'));
            fs.watch = originalWatch;
            fs.promises.readdir = originalReaddir;
            syncBuiltinESMExports();
            assert.ok(states.some(state => state.starting && state.status.startsWith('正在扫描工程')));
            assert.ok(states.some(state => state.starting && state.status.startsWith('正在生成工程视图')));
            assert.equal((await waitFor(state => state?.update.status === 'current')).update.label, '已是最新');
            const toolkitRoot = join(project, 'temp/quillkit');
            const expectedFiles = [
              'tsconfig.json',
              'bescript_reference/CodeRepo.ts',
              'views/arena.map.ts',
              'views/arena.map_/1.ts',
              'views/arena.map_/2.ts',
              'views/mec.mech.ts',
              'views/mec.mech_/0.ts',
              'views/test.map.ts',
              'views/test.map_/0.ts',
              'views/test.map_/2.ts',
              'bescript_reference/custom-logic.d.ts',
              'bescript_reference/canvas.ts',
              'bescript_reference/CanvasRenderer.ts',
              'views/preview.tsx',
              'views/preview.png',
              'bescript_reference/sdk.ts',
              'bescript_reference/palette.d.ts',
              'views/source.tsx',
              'views/source.png',
              'views/spine.tsx',
              'views/spine.png',
              'views/beaver.tsx',
              'views/beaver.png',
            ];
            const assertViewFiles = async expected => {
              const entries = await readdir(toolkitRoot, { recursive: true, withFileTypes: true });
              const files = entries
                .filter(entry => !entry.isDirectory())
                .map(entry => relative(toolkitRoot, join(entry.parentPath, entry.name)).split(sep).join('/'));
              assert.deepEqual(files.sort(), [...expected].sort(), 'Toolkit 产物清单与合同不符');
              assert.ok(files.filter(file => file.startsWith('views/') && file.endsWith('.js')).length === 0, 'views/ 禁止生成碎片化 JavaScript');
              assert.deepEqual(
                files.filter(file => file.endsWith('.js')).sort(),
                [],
                '支持区 JavaScript 必须严格匹配白名单',
              );
            };
            const liveHost = (await canvas.session()).host;
            for (const viewPath of ['views/test.map.ts', 'views/mec.mech.ts']) {
              const view = await liveHost.readView('temp/quillkit/' + viewPath, new AbortController().signal);
              assert.equal(view.text, await readFile(join(toolkitRoot, viewPath), 'utf8'));
            }
            await assertViewFiles(expectedFiles);
            const supportLineRanges = {
              'bescript_reference/CanvasRenderer.ts': [800, 3000],
              'bescript_reference/CodeRepo.ts': [1, 100],
              'bescript_reference/canvas.ts': [15, 40],
              'bescript_reference/custom-logic.d.ts': [10, 500],
              'bescript_reference/palette.d.ts': [5, 20],
              'bescript_reference/sdk.ts': [1000, 100000],
              'tsconfig.json': [20, 60],
            };
            for (const [file, [minimum, maximum]] of Object.entries(supportLineRanges)) {
              const text = await readFile(join(toolkitRoot, file), 'utf8');
              const lines = text.split('\\n').length;
              assert.ok(lines >= minimum && lines <= maximum, file + ' 实际行数 ' + lines);
              assert.equal((await liveHost.readView('temp/quillkit/' + file, new AbortController().signal)).text, text);
            }
            const typesFile = 'temp/quillkit/bescript_reference/canvas.ts';
            const types = await liveHost.readView(typesFile, new AbortController().signal);
            assert.equal(types.text, await readFile(join(project, typesFile), 'utf8'));
            const previewRequest = new AsyncLocalStorage();
            const connect = Socket.prototype.connect;
            const spawnChild = childProcess.ChildProcess.prototype.spawn;
            const open = fsPromises.open;
            const read = fsPromises.readFile;
            const derivedViews = join(toolkitRoot, 'views') + sep;
            const requireSource = file => {
              if (previewRequest.getStore() && typeof file === 'string' && resolve(file).startsWith(derivedViews)) {
                throw new Error('预览读取了派生文件: ' + file);
              }
            };
            Socket.prototype.connect = function (...args) {
              if (previewRequest.getStore()) throw new Error('预览启动了网络连接');
              return connect.apply(this, args);
            };
            childProcess.ChildProcess.prototype.spawn = function (...args) {
              if (previewRequest.getStore()) throw new Error('预览启动了子进程');
              return spawnChild.apply(this, args);
            };
            fsPromises.open = function (file, ...args) {
              requireSource(file);
              return open.call(this, file, ...args);
            };
            fsPromises.readFile = function (file, ...args) {
              requireSource(file);
              return read.call(this, file, ...args);
            };
            syncBuiltinESMExports();
            async function openCanvasPreview(sourceUri) {
              const document = canvas.openCustomDocument(sourceUri);
              const deliveries = [];
              let receivePreview;
              let disposePanel;
              const panel = {
                webview: {
                  asWebviewUri(value) { return value; },
                  cspSource: 'https://extension-test',
                  onDidReceiveMessage(callback) { receivePreview = callback; return disposable; },
                  async postMessage(message) { deliveries.push(structuredClone(message)); return true; },
                },
                onDidDispose(callback) { disposePanel = callback; return disposable; },
              };
              await previewRequest.run(true, async () => {
                await canvas.resolveCustomEditor(document, panel, { isCancellationRequested: false, onCancellationRequested() { return disposable; } });
                assert.ok(receivePreview, panel.webview.html);
                await receivePreview('ready');
                await waitFor(() => deliveries.length);
              });
              const frame = deliveries[0];
              assert.equal(frame.kind, 'layout', frame.detail);
              assert.ok(frame.nodes.length > 0, '面板应从 Host 取得节点几何');
              return {
                frame,
                html: panel.webview.html,
                close() { disposePanel(); document.dispose(); },
              };
            }
          async function assertSpinePlayback() {
            const skeletons = [
              { canvasName: 'spine', middle: 500, period: 1000 },
              { canvasName: 'beaver', middle: 200, period: Math.fround(0.72) * 1000 },
            ];
            const first = await openCanvasPreview(uri(join(project, skeletons[0].canvasName + '.canvas')));
            try {
              const { Option } = await import('effect');
              const signal = new AbortController().signal;
              const sourceEntityId = await liveHost.canvasId(skeletons[0].canvasName + '.canvas');
              const request = { sourceEntityId, viewport: { width: first.frame.width, height: first.frame.height }, previousFingerprint: Option.none() };
              const direct = await previewRequest.run(true, () => liveHost.openPreview(request, signal));
              try {
                const content = Option.getOrThrow(await direct.take(signal));
                const { firstFrame } = Option.getOrThrow(content.snapshot);
                assert.deepEqual(firstFrame.nodes, first.frame.nodes);
                assert.equal(Buffer.from(firstFrame.png).toString('base64'), first.frame.png.split(',')[1]);
                const repeated = await previewRequest.run(true, () => liveHost.openPreview(request, signal));
                try {
                  const second = Option.getOrThrow(await repeated.take(signal));
                  assert.equal(second.fingerprint, content.fingerprint);
                  assert.equal(Option.getOrThrow(second.snapshot).firstFrame.nodes, firstFrame.nodes);
                } finally {
                  await repeated.close();
                }
              } finally {
                await direct.close();
              }
              const window = new Window();
              try {
                window.document.write(first.html);
                const previewCanvas = window.document.querySelector('canvas');
                const image = window.document.querySelector('img');
                const entry = pathToFileURL(window.document.querySelector('script[type=module]').getAttribute('src'));
                const wasm = await readFile(previewCanvas.dataset.wasm);
                const events = new EventTarget();
                const frames = [];
                const scheduled = new Map();
                let sequence = 0;
                let playerError;
                const page = createContext({
                  window, document: window.document, location: window.location,
                  console, URL, TextDecoder, TextEncoder, Event, CustomEvent, AbortController, AbortSignal, setTimeout,
                  Uint8ClampedArray,
                  performance: { now: () => 0 },
                  addEventListener: events.addEventListener.bind(events),
                  dispatchEvent: events.dispatchEvent.bind(events),
                  fetch: async () => new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } }),
                  ImageData: window.ImageData,
                  requestAnimationFrame(callback) { scheduled.set(++sequence, callback); return sequence; },
                  cancelAnimationFrame(id) { scheduled.delete(id); },
                });
                previewCanvas.getContext = (kind) => {
                  assert.equal(kind, '2d');
                  return { putImageData(frame) { frames.push(createHash('sha256').update(frame.data).digest('hex')); } };
                };
                events.addEventListener('canvas-player-error', ({ detail }) => { playerError = detail; });
                const modules = new Map();
                async function loadModule(url) {
                  if (!modules.has(url.href)) {
                    const source = await readFile(url, 'utf8');
                    modules.set(url.href, new SourceTextModule(source, {
                      context: page, identifier: url.href,
                      initializeImportMeta(meta) { meta.url = url.href; },
                    }));
                  }
                  return modules.get(url.href);
                }
                const player = await loadModule(entry);
                await player.link((specifier, importer) => loadModule(new URL(specifier, importer.identifier)));
                await player.evaluate();
                for (const [index, { canvasName, middle, period }] of skeletons.entries()) {
                  const preview = index === 0 ? first : await openCanvasPreview(uri(join(project, canvasName + '.canvas')));
                  try {
                    assert.ok(preview.frame.playback[0].document instanceof ArrayBuffer);
                    assert.deepEqual(Buffer.from(preview.frame.png.split(',')[1], 'base64'), await readFile(join(toolkitRoot, 'views', canvasName + '.png')));
                    frames.length = 0;
                    events.dispatchEvent(new MessageEvent('message', { data: preview.frame }));
                    await waitFor(() => scheduled.size || playerError);
                    assert.equal(playerError, undefined);
                    for (const time of [0, middle, period]) {
                      assert.equal(scheduled.size, 1, playerError);
                      const [[id, draw]] = scheduled;
                      scheduled.delete(id);
                      draw(time);
                    }
                    assert.equal(playerError, undefined);
                    assert.equal(frames.length, 3);
                    assert.notEqual(frames[1], frames[0], canvasName + ' 在中间帧没有发生像素变化');
                    assert.equal(frames[2], frames[0], canvasName + ' 在循环终点没有回到首帧');
                    assert.equal(previewCanvas.hidden, false);
                    assert.equal(image.hidden, true);
                    events.dispatchEvent(new MessageEvent('message', { data: { kind: 'clear', playback: [] } }));
                    assert.equal(scheduled.size, 0);
                    assert.equal(previewCanvas.hidden, true);
                  } finally {
                    if (preview !== first) preview.close();
                  }
                }
              } finally {
                await window.happyDOM.close();
              }
            } finally {
              first.close();
            }
          }
            process.send('Canvas 播放与 Git 对比');
            await assertSpinePlayback();
            const gitDocuments = ['HEAD', '~'].map((ref) => {
              const fsPath = join(project, 'ui', '已删除.canvas');
              const query = JSON.stringify({ path: fsPath, ref });
              return { scheme: 'git', fsPath, query, toString() { return 'git:' + fsPath + '?' + query; } };
            });
            gitCanvasRevisions.set(gitDocuments[0].toString(), join(project, 'preview.canvas'));
            gitCanvasRevisions.set(gitDocuments[1].toString(), join(project, 'spine.canvas'));
            const left = await openCanvasPreview(gitDocuments[0]);
            try {
              const right = await openCanvasPreview(gitDocuments[1]);
              try {
                assert.equal(left.frame.nodes[0].name, '红色方框');
                assert.equal(right.frame.nodes[0].name, '骨架');
                assert.notEqual(left.frame.png, right.frame.png);
              } finally {
                right.close();
              }
            } finally {
              left.close();
            }
            await assertViewFiles(expectedFiles);
            const activeHost = (await canvas.session()).host;
            const view = await activeHost.readView('temp/quillkit/views/arena.map_/1.ts', new AbortController().signal, (await import('effect')).Option.none());
            assert.equal(JSON.parse(view.baseline.fixedInputs[0].revision)[1], ${JSON.stringify(sdk.sourceRevision)});
            const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
            const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
            const transport = new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + port + '/mcp'));
            const client = new Client({ name: 'extension-test', version: '1.0.0' });
            process.send('MCP 连接与载体重构');
            await client.connect(transport);
            assert.equal((await waitFor(state => state?.sessions.some(session => session.name === 'extension-test'))).sessions[0].version, '1.0.0');
            const mcp = (name, args) => {
              process.send('MCP ' + name);
              return client.callTool({ name, arguments: args }).catch(error => {
                throw new Error(name + ': ' + error.message, { cause: error });
              });
            };
            const mapPath = 'views/test.map.ts';
            const mapPatch = await mcp('patch_mech_view', {
              view_path: mapPath, old_string: '"groundType": 4', new_string: '"groundType": 2',
            });
            assert.ok(mapPatch.structuredContent?.changed_relative_paths?.length, JSON.stringify(mapPatch));
            const mapSettings = Hjson.parse(await readFile(join(project, 'test.map_/map.json'), 'utf8'));
            assert.equal(mapSettings.setting.groundType, 2);
            const mapTree = CarrierBinary.read(await readFile(join(project, 'test.map')));
            const groundType = mapTree.children.find(node => node.name === 'setting').children.find(node => node.name === 'groundType');
            assert.equal(Buffer.from(groundType.payload).readInt32LE(), 2);
            const nativeMechGuid = await readFile(join(project, 'mec.mech.guid'), 'utf8');
            const nativeMechPath = 'views/mec.mech.ts';
            const nativeMech = await readFile(join(toolkitRoot, nativeMechPath), 'utf8');
            const renamedMechPath = 'views/renamed.mech.ts';
            const renameMech = await mcp('patch_mech_view', {
              view_path: nativeMechPath, old_string: nativeMech,
              new_string: 'export default { kind: "mech", name: "renamed", children: [' +
                '{ kind: "device", id: 0, type: 1, fields: { pos: [1, 2, 3], ext: {} } },' +
                '{ kind: "device", id: 9, type: 2, fields: { pos: [4, 5, 6] } }] }',
            });
            assert.ok(renameMech.structuredContent?.changed_relative_paths?.length, JSON.stringify(renameMech));
            assert.equal(await readFile(join(project, 'renamed.mech.guid'), 'utf8'), nativeMechGuid);
            assert.equal(CarrierBinary.read(await readFile(join(project, 'renamed.mech'))).name, 'renamed');
            assert.deepEqual(Hjson.parse(await readFile(join(project, 'renamed.mech_/0/device.json'), 'utf8')).pos, [1, 2, 3]);
            assert.deepEqual(Hjson.parse(await readFile(join(project, 'renamed.mech_/9/device.json'), 'utf8')).pos, [4, 5, 6]);
            await assert.rejects(readFile(join(toolkitRoot, nativeMechPath)), { code: 'ENOENT' });
            const renamedMech = await readFile(join(toolkitRoot, renamedMechPath), 'utf8');
            const restoreMech = await mcp('patch_mech_view', {
              view_path: renamedMechPath, old_string: renamedMech, new_string: nativeMech,
            });
            assert.ok(restoreMech.structuredContent?.changed_relative_paths?.length, JSON.stringify(restoreMech));
            await assert.rejects(readFile(join(project, 'renamed.mech_/9/device.json')), { code: 'ENOENT' });
            const scratchPath = 'views/scratch.map.ts';
            const createMap = await mcp('patch_mech_view', {
              view_path: scratchPath, old_string: '',
              new_string: 'export default { kind: "map", name: "scratch", settings: { groundType: 4 }, children: [] }',
            });
            assert.ok(createMap.structuredContent?.changed_relative_paths?.length, JSON.stringify(createMap));
            const scratchMap = await readFile(join(toolkitRoot, scratchPath), 'utf8');
            const deleteMap = await mcp('patch_mech_view', {
              view_path: scratchPath, old_string: scratchMap, new_string: '',
            });
            assert.ok(deleteMap.structuredContent?.changed_relative_paths?.length, JSON.stringify(deleteMap));
            await assert.rejects(readFile(join(project, 'scratch.map')), { code: 'ENOENT' });
            await assert.rejects(readFile(join(toolkitRoot, scratchPath)), { code: 'ENOENT' });
            await assertViewFiles(expectedFiles);
            assert.match(await readFile(join(toolkitRoot, 'bescript_reference/sdk.ts'), 'utf8'), /BeScript/);
            const device_relative_path = 'arena.map_/1';
            const outline = (await mcp('read_device_script_outline', { device_relative_path })).structuredContent;
            assert.deepEqual(outline.script_groups[0].scripts.map(script => script.name), ['run', 'other']);
            const reorderedOutline = {
              script_groups: outline.script_groups.map(group => ({
                group_name: group.group_name,
                ordered_names: group.scripts.map(script => script.name).reverse(),
              })),
              global_variables: outline.global_variables.map(variable => ({ name: variable.name })),
            };
            assert.ok(!Object.hasOwn(outline.script_groups[0], 'ordered_names'));
            const reordered = await mcp('refactor_apply_device_outline', { device_relative_path, outline: reorderedOutline });
            assert.ok(reordered.structuredContent.changed_relative_paths.length > 0);
            assert.ok(reordered.structuredContent.changed_relative_paths.includes(device_relative_path + '/scripts/list.json'));
            assert.deepEqual(Hjson.parse(await readFile(${JSON.stringify(join(workspaceFullPath, 'arena.map_/1/scripts/list.json'))}, 'utf8')), ['other', 'run']);
            const source = ${JSON.stringify(workspaceFullPath)} + '/';
            const script_relative_path = device_relative_path + '/scripts/run.code';
            const originalTarget = device_relative_path + '/scripts/other.code';
            process.send('MCP 脚本和 Canvas 重构');
            const originalScript = await readFile(source + script_relative_path, 'utf8');
            const targetScript = await readFile(source + originalTarget, 'utf8');
            const nextName = '下一步';
            const repositoryPath = nextName + '.code';
            const renamed = await mcp('refactor_rename_script', { script_relative_path: originalTarget, new_name: nextName });
            assert.ok(renamed.structuredContent?.changed_relative_paths?.length, JSON.stringify(renamed));
            assert.equal(originalScript.charCodeAt(originalScript.length - 1), 10);
            const renamedScript = originalScript.slice(0, -1).replace('act 10.1.other()', 'act 10.1.' + nextName + '()');
            assert.equal(await readFile(source + script_relative_path, 'utf8'), renamedScript);
            assert.equal(targetScript.charCodeAt(targetScript.length - 1), 10);
            assert.equal(await readFile(source + device_relative_path + '/scripts/' + repositoryPath, 'utf8'), targetScript.slice(0, -1).replace('name:other', 'name:' + nextName));
            const graph = await mcp('read_call_graph_method_calls', { method_name: nextName });
            assert.ok(graph.structuredContent.methods.some(method => method.name === nextName));
            assert.deepEqual(Object.keys(graph.structuredContent).sort(), ['calls', 'methods']);
            const target = { device_relative_path, script_group: 'scripts', script_name: nextName };
            assert.ok((await mcp('refactor_script_to_repository', target)).structuredContent?.changed_relative_paths?.length);
            const target_guid = await readFile(source + repositoryPath + '.guid', 'utf8');
            const editorApi = globalThis.extensionTestApi.window;
            editorApi.activeTextEditor = { document: { uri: uri(join(project, repositoryPath)) } };
            await commands.get('quillkit.openCodeRepository')();
            const opened = editorApi.opened;
              assert.equal(opened.value.fsPath, join(project, 'temp/quillkit/bescript_reference/CodeRepo.ts'));
            assert.equal(opened.options.selection.start.line, (await activeHost.readRepositoryLocation(repositoryPath, new AbortController().signal)).line);
            await assert.rejects(readFile(source + device_relative_path + '/scripts/' + repositoryPath), {code: 'ENOENT'});
            assert.equal((await mcp('refactor_script_delete_repository', { target_guid })).isError, true);
            assert.equal((await mcp('refactor_script_delete', target)).isError, true);
            const forceDelete = await mcp('refactor_script_delete', {...target, force: true});
            assert.ok(forceDelete.structuredContent?.changed_relative_paths?.length, JSON.stringify(forceDelete));
            assert.ok((await mcp('refactor_script_link_repository', { ...target, target_guid })).structuredContent?.changed_relative_paths?.length);
            const linked = (await mcp('read_device_script_outline', { device_relative_path })).structuredContent;
            assert.equal(linked.script_groups[0].scripts.find(script => script.name === nextName).guid, target_guid);
            const beforeViewEdit = await readFile(source + script_relative_path, 'utf8');
            const revisedScript = await mcp('patch_mech_view', {
              view_path: 'views/arena.map_/1.ts', old_string: 'local',
              new_string: '临时', replace_all: true,
            });
            assert.ok(revisedScript.structuredContent?.changed_relative_paths?.length, JSON.stringify(revisedScript));
            assert.equal(await readFile(source + script_relative_path, 'utf8'), beforeViewEdit.replace('String local=', 'String 临时='));
            assert.ok((await mcp('refactor_script_delete', {...target, force: true})).structuredContent?.changed_relative_paths?.length);
            assert.ok((await mcp('refactor_script_delete_repository', { target_guid })).structuredContent?.changed_relative_paths?.length);
             await assert.rejects(readFile(source + repositoryPath + '.guid'), {code: 'ENOENT'});
            const beforeLocal = await readFile(source + script_relative_path, 'utf8');
            assert.ok((await mcp('refactor_rename_var', { script_relative_path, renames: [{old_name:'临时', new_name:'消息'}] })).structuredContent?.changed_relative_paths?.length);
            const local = await readFile(source + script_relative_path, 'utf8');
            assert.notEqual(local, beforeLocal);
            assert.equal(local, beforeLocal.replace('String 临时=', 'String 消息='));
            assert.ok((await mcp('refactor_var_to_global', { script_group_path: device_relative_path + '/scripts', script_name: 'run', var_name: '消息' })).structuredContent?.changed_relative_paths?.length);
            assert.equal(await readFile(source + script_relative_path, 'utf8'), local);
            assert.equal((await mcp('refactor_vars_to_local', { device_relative_path, var_names: ['消息'], require_no_refs: true })).isError, true);
            assert.ok((await mcp('refactor_rename_global_var', { device_relative_path, renames: [{old_name:'消息', new_name:'状态'}] })).structuredContent?.changed_relative_paths?.length);
            const global = await readFile(source + script_relative_path, 'utf8');
            assert.equal(global, local.replace('String 消息=', 'String 状态='));
            assert.ok((await mcp('refactor_vars_to_local', { device_relative_path, var_names: ['状态'], require_no_refs: false })).structuredContent?.changed_relative_paths?.length);
            assert.equal(await readFile(source + script_relative_path, 'utf8'), global);
            const canvasSite = { script_relative_path: 'arena.map_/2/scripts/layout.code', line: 4 };
            const originalLayout = await readFile(source + canvasSite.script_relative_path, 'utf8');
            assert.equal(originalLayout.charCodeAt(originalLayout.length - 1), 10);
            const firstInline = await mcp('refactor_canvas_inline', {...canvasSite, script_relative_path: 'arena.map_/2/scripts/otherLayout.code'});
            assert.ok(firstInline.structuredContent?.changed_relative_paths?.length, JSON.stringify(firstInline));
            assert.ok((await readFile(source + 'source.canvas')).length > 0);
            const otherInline = 'views/arena.map_/2/scripts/otherLayout_inline_0.png';
            const layoutInline = 'views/arena.map_/2/scripts/layout_inline_0.png';
            const failedView = 'views/arena.map_/1.ts';
            await assert.rejects(liveHost.readView('temp/quillkit/' + failedView, new AbortController().signal), {message: '缺少平台方法映射: act 10.下一步'});
            const published = expectedFiles.filter(file => file !== failedView);
            await assertViewFiles([...published, otherInline]);
            const inlined = await mcp('refactor_canvas_inline', canvasSite);
            assert.ok(inlined.structuredContent?.changed_relative_paths?.length, JSON.stringify(inlined));
            await assert.rejects(readFile(source + 'source.canvas'), {code: 'ENOENT'});
            const filesAfterInline = [...published.filter(file => !['views/source.tsx', 'views/source.png'].includes(file)), otherInline, layoutInline];
            await assertViewFiles(filesAfterInline);
            const extracted = await mcp('refactor_canvas_extract', canvasSite);
            assert.ok(extracted.structuredContent?.changed_relative_paths?.length, JSON.stringify(extracted));
            const canvasGuid = await readFile(source + '面板.canvas.guid', 'utf8');
            const filesAfterExtract = [...filesAfterInline.filter(file => file !== layoutInline), 'views/面板.tsx', 'views/面板.png'];
            await assertViewFiles(filesAfterExtract);
            const rebound = await mcp('refactor_canvas_import_by_path', {...canvasSite, source_canvas_relative_path: 'preview.canvas'});
            assert.ok(rebound.structuredContent?.changed_relative_paths?.length, JSON.stringify(rebound));
            assert.equal(await readFile(source + canvasSite.script_relative_path, 'utf8'), originalLayout.slice(0, -1).replace('c'.repeat(32), 'b'.repeat(32)));
            const byGuid = await mcp('refactor_canvas_import_by_guid', {...canvasSite, target_guid: canvasGuid});
            assert.ok(byGuid.structuredContent?.changed_relative_paths?.length, JSON.stringify(byGuid));
            assert.equal(await readFile(source + canvasSite.script_relative_path, 'utf8'), originalLayout.slice(0, -1).replace('c'.repeat(32), canvasGuid));
            const created = await mcp('patch_mech_view', {
              view_path: 'views/repository/new.tsx', old_string: '',
              new_string: '<Canvas name="New" />',
            });
            assert.ok(created.structuredContent.changed_relative_paths.length > 0, JSON.stringify(created));
            assert.ok(created.structuredContent.changed_relative_paths.includes('repository/new.canvas'));
            assert.deepEqual(created.content.map(block => [block.type, block.mimeType]), [['image', 'image/png']]);
            assert.ok((await readFile(source + 'repository/new.canvas')).length > 0);
            const filesWithNewCanvas = [...filesAfterExtract, 'views/repository/new.tsx', 'views/repository/new.png'];
            await assertViewFiles(filesWithNewCanvas);
            const updated = await mcp('patch_mech_view', {
              view_path: 'views/repository/new.tsx', old_string: '"New"', new_string: '"更新"',
            });
            assert.ok(updated.structuredContent?.changed_relative_paths?.length, JSON.stringify(updated));
            assert.match(await readFile(join(toolkitRoot, 'views/repository/new.tsx'), 'utf8'), /更新/);
            const canvasDocument = canvas.openCustomDocument(uri(${JSON.stringify(join(workspaceFullPath, 'unavailable.canvas'))}));
            const originalFiles = await readdir(${JSON.stringify(workspaceFullPath)}, { recursive: true });
            const panel = { webview: {} };
            await canvas.resolveCustomEditor(canvasDocument, panel, { isCancellationRequested: false, onCancellationRequested() { return disposable; } });
            const window = new Window();
            try {
              window.document.write(panel.webview.html);
              assert.match(window.document.querySelector('[role=alert]').textContent, /Canvas 实体未命中：unavailable.canvas/);
              assert.equal(window.document.querySelector('img'), null);
              assert.equal(window.document.querySelector('script'), null);
            } finally {
              await window.happyDOM.close();
              canvasDocument.dispose();
            }
            const valid = canvas.openCustomDocument(uri(${JSON.stringify(join(workspaceFullPath, 'preview.canvas'))}));
            let disposePanel;
            let receivePreview;
            const deliveries = [];
            const previewPanel = {
              visible: true,
              webview: {
                asWebviewUri(value) { return value; },
                cspSource: 'https://extension-test',
                onDidReceiveMessage(callback) { receivePreview = callback; return { dispose() { receivePreview = undefined; } }; },
                async postMessage(message) { deliveries.push(message); return true; }
              },
              onDidDispose(callback) { disposePanel = callback; return disposable; }
            };
            await canvas.resolveCustomEditor(valid, previewPanel, { isCancellationRequested: false, onCancellationRequested() { return disposable; } });
            await receivePreview('ready');
            try {
              await waitFor(() => deliveries.some(message => message.kind === 'layout'));
              const frame = deliveries.find(message => message.kind === 'layout');
              const bytes = Buffer.from(frame.png.split(',')[1], 'base64');
              assert.equal(bytes.readUInt32BE(16), 1080);
              assert.equal(bytes.readUInt32BE(20), 2160);
              assert.equal(frame.nodes[0].name, '红色方框');
              assert.deepEqual(frame.nodes[0].corners, [{x:0,y:2140},{x:20,y:2140},{x:20,y:2160},{x:0,y:2160}]);
              assert.deepEqual(frame.nodes[0].parentOrigin, {x:0,y:2160});
              assert.deepEqual(frame.nodes[0].nodeOrigin, {x:0,y:2160});
              assert.deepEqual(frame.playback, []);
              await unlink(join(project, 'preview.canvas'));
              await waitFor(() => deliveries.some(message => message.kind === 'clear' && message.detail.includes('Canvas 源已删除')));
            } finally {
              disposePanel();
              valid.dispose();
            }
            assert.equal((await (await canvas.session()).host.readWorkspaceStatus()).settings.name, '扩展验证');
            process.send('调用记录、配置与重启');
            const descriptors = (await client.listTools()).tools;
            const displayed = (await waitFor(state => state?.tools.length > 0)).tools.flatMap(group => group.tools);
            assert.deepEqual(displayed.map(tool => tool.name).sort(), descriptors.map(tool => tool.name).sort());
            const declaration = descriptors.find(tool => tool.name === 'read_device_script_outline');
            const detail = displayed.find(tool => tool.name === 'read_device_script_outline');
            assert.equal(detail.description, declaration.description);
            assert.deepEqual(JSON.parse(detail.inputSchema), declaration.inputSchema);
            assert.deepEqual(JSON.parse(detail.outputSchema), declaration.outputSchema);
            const toolStats = (state, name) => state?.toolStatistics.find(item => item.name === name);
            assert.equal(toolStats(states.at(-1), 'read_entities_by_guid'), undefined);
            commands.get('quillkit.showCallLog')();
            assert.match(callPage.webview.html, /data-view="calls"/);
            commands.get('quillkit.showCallLog')();
            assert.equal(openedCallPages, 1);
            assert.equal(revealedCallPages, 1);
            requestCalls({ action: 'ready' });
            await mcp('read_entities_by_guid', { entity_guids: ['a'.repeat(32)] });
            await waitFor(state => toolStats(state, 'read_entities_by_guid')?.successRate === 1);
            const deadlineForCalls = Date.now() + 4000;
            while (!callFrames.at(-1)?.payload.some(item => item.tool === 'read_entities_by_guid' && item.status === 'succeeded')) {
              if (Date.now() > deadlineForCalls) throw new Error('独立页面未收到成功调用');
              await new Promise(resolve => setTimeout(resolve, 10));
            }
            assert.ok(callFrames.at(-1).payload.some(item => item.tool === 'read_entities_by_guid' && item.status === 'succeeded' && item.durationMs >= 0 && item.summary?.relativePaths.includes('arena.map')));
            requestCalls({ action: 'clear' });
            assert.deepEqual(callFrames.at(-1).payload, []);
            callPage.dispose();
            assert.equal(requestCalls, undefined);
            const previousCallFrames = callFrames.length;
            await mcp('read_entities_by_guid', { entity_guids: ['a'.repeat(32)] });
            await waitFor(state => toolStats(state, 'read_entities_by_guid')?.calls === 2);
            const beforeFailedRead = toolStats(states.at(-1), 'read_device_script_outline');
            const goodRead = await mcp('read_device_script_outline', { device_relative_path });
            assert.notEqual(goodRead.isError, true);
            const failedRead = await mcp('read_device_script_outline', { device_relative_path: 'missing.map_/1' });
            assert.equal(failedRead.isError, true);
            assert.equal(beforeFailedRead.successRate, 1);
            await waitFor(state => toolStats(state, 'read_device_script_outline')?.calls === beforeFailedRead.calls + 2 && toolStats(state, 'read_device_script_outline')?.successRate === (beforeFailedRead.calls + 1) / (beforeFailedRead.calls + 2));
            assert.equal(callFrames.length, previousCallFrames);
            commands.get('quillkit.showCallLog')();
            assert.equal(openedCallPages, 2);
            callPage.dispose();
            await transport.terminateSession();
            await client.close();
            receive({ action: 'configure', target: 'gemini' });
            const deadline = Date.now() + 5000;
            while (!globalThis.configuredState?.payload.error) { if (Date.now() > deadline) throw new Error('配置失败状态未交付'); await new Promise(resolve => setTimeout(resolve, 10)); }
            assert.match(globalThis.configuredState.payload.error, /不支持的一键配置目标/);
            assert.deepEqual(globalThis.configuredState.payload.targets.map(card => card.id), [
              'workspaceFiles', 'pi', 'claudeCode', 'codex', 'cursor'
            ]);
            assert.equal(globalThis.configuredState.payload.targets.find(card => card.id === 'pi').status, 'pending');
            const removedPreviewFiles = new Set(['preview.canvas', 'preview.canvas.guid', ...${JSON.stringify(['preview.tsx', 'preview.png'].map((name: string): string => join('temp', 'quillkit', 'views', name)))}]);
            await assertViewFiles(filesWithNewCanvas.filter(file => !['views/preview.tsx', 'views/preview.png'].includes(file)));
            assert.deepEqual(await readdir(${JSON.stringify(workspaceFullPath)}, { recursive: true }), originalFiles.filter(file => !removedPreviewFiles.has(file)));
            assert.deepEqual(await readdir(${JSON.stringify(homeFullPath)}, { recursive: true }), []);
             receive({ action: 'configure', target: 'pi' });
             await waitFor(state => state?.targets.find(card => card.id === 'pi')?.status === 'ready');
             assert.deepEqual(JSON.parse(await readFile(join(project, '.pi/settings.json'), 'utf8')), {
               packages: ['npm:quillkit-pi']
             });
            const config = ${JSON.stringify(join(workspaceFullPath, '.cursor/mcp.json'))};
            const installedSkill = ${JSON.stringify(join(homeFullPath, '.cursor/skills/quillkit/SKILL.md'))};
            receive({ action: 'configure', target: 'cursor' });
            await waitFor(state => state?.targets.find(card => card.id === 'cursor')?.status === 'ready');
            assert.equal(globalThis.configuredState.payload.error, '');
            assert.deepEqual(JSON.parse(await readFile(config, 'utf8')), { mcpServers: { quillkit: { url: 'http://127.0.0.1:' + port + '/mcp' } } });
            assert.equal(await readFile(installedSkill, 'utf8'), ${JSON.stringify(skill)});
            const revisions = () => Promise.all([config, installedSkill].map(async file => (await stat(file, { bigint: true })).ctimeNs));
            const configured = await revisions();
            receive({ action: 'configure', target: 'cursor' });
            assert.deepEqual(await revisions(), configured);
            const previousHost = activeHost;
            assetWorkflows = {
              'image-generation': {
                workflowId: 'fixture',
                graph: { input: { class_type: 'Fixture', inputs: { prompt: '', seed: 0 } } },
                prompt: ['input', 'prompt'],
                seed: ['input', 'seed'],
                outputNodes: ['input'],
              },
            };
            changeSidebarVisibility(false);
            const beforeHiddenRestart = states.length;
            commands.get('quillkit.restartHost')();
            const nextHost = (await canvas.session()).host;
            assert.equal(states.length, beforeHiddenRestart);
            changeSidebarVisibility(true);
            const freshSidebar = await waitFor(state => !!state?.endpoint && !state.starting);
            assert.equal(freshSidebar.startupStages[0].label, '正在关闭 Host…');
            assert.equal(freshSidebar.startupStages[1].label, '正在检查工程设置…');
            const assetStage = freshSidebar.startupStages.findIndex(stage => stage.label === '正在启动资产服务…');
            assert.equal(freshSidebar.startupStages[assetStage - 1].label, '正在扫描工程…');
            assert.equal(freshSidebar.startupStages[assetStage + 1].label, '正在生成工程视图…');
            assert.deepEqual(freshSidebar.toolStatistics, []);
            await assert.rejects(previousHost.readWorkspaceStatus(), /Host 已关闭/);
            assert.notEqual(nextHost, previousHost);
            assert.equal((await (await canvas.session()).host.readWorkspaceStatus()).settings.name, '扩展验证');
            const spineId = await nextHost.canvasId('spine.canvas');
            const liveSignal = new AbortController().signal;
            const { Option } = await import('effect');
            const restarted = await nextHost.openPreview({sourceEntityId: spineId, viewport: {width: 1080, height: 2160}, previousFingerprint: Option.none()}, liveSignal);
            try {
              const resumed = (await restarted.take(liveSignal)).value;
              assert.ok(Option.isSome(Option.getOrThrow(resumed.snapshot).playback));
            } finally {
              await restarted.close();
            }
            disposeSidebar();
            await extension.deactivate();
            assert.deepEqual(startupLog[0], { level: 'info', message: '正在检查工程设置…' });
            assert.ok(startupLog.some(entry => entry.level === 'info' && entry.message.includes('Host 已关闭')));
            await assert.rejects(nextHost.readWorkspaceStatus(), /Host 已关闭/);
          } finally {
            await extension.deactivate();
            await assert.rejects(canvas.session(), /Host 未就绪/);
            for (const resource of context.subscriptions.splice(0)) resource.dispose();
          }
          process.send('开发模式启动恢复');
          const development = { ...context, extensionUri: { fsPath: ${JSON.stringify(developmentFullPath)} }, extensionMode: 2 };
          try {
            states.length = 0;
            extension.activate(development);
            mountSidebar();
            await waitFor(state => !!state?.endpoint && !state.starting);
            assert.match((await (await canvas.session()).host.readView('temp/quillkit/bescript_reference/sdk.ts',new AbortController().signal)).text, /创建引用变量，不是创建新画布/);
          } finally {
            await extension.deactivate();
            for (const resource of context.subscriptions) resource.dispose();
          }
        `
        await writeFile(integrationFullPath, script, 'utf8')
        const integrationSignal: AbortSignal = AbortSignal.any([
          signal,
          AbortSignal.timeout(ExtensionBundleTest.integrationTimeoutMs),
        ])
        const integration: ChildProcess = spawn(
          process.execPath,
          ['--experimental-transform-types', '--experimental-vm-modules', integrationFullPath],
          {
            signal: integrationSignal,
            stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
            windowsHide: true,
          },
        )
        let phase: string = '准备集成环境'
        integration.on('message', (message: unknown): void => {
          assert.ok(typeof message === 'string')
          phase = message
        })
        try {
          await once(integration, 'close')
        } catch (error) {
          throw new Error('VSIX 集成进程在“' + phase + '”中断', { cause: error })
        }
        assert.equal(integration.exitCode, 0, 'VSIX 集成进程在“' + phase + '”失败')
        // @fallback VSIX 在插桩前生成。Stryker 从原始源码根生成对照文本，普通 Vitest 使用当前工作树。
        const sourceRootFullPath: string = Option.getOrElse(
          Option.fromUndefinedOr(process.env[EnvironmentVariables.mutationSourceRoot]),
          (): string => process.cwd(),
        )
        const developmentReference: string = await CanvasRendererReference.read(
          pathToFileURL(join(sourceRootFullPath, 'src/toolkit/canvas') + '/'),
        )
        assert.equal(
          await readFile(
            join(workspaceFullPath, 'temp/quillkit/bescript_reference/CanvasRenderer.ts'),
            'utf8',
          ),
          developmentReference,
          '发行宿主与开发生成器交付相同的渲染参考',
        )
        let writtenBytes: number = 0
        let maximumBytes: number = 0
        let writtenFileCount: number = 0
        const fixtureEntries: readonly Dirent[] = await readdir(fixtureFullPath, {
          recursive: true,
          withFileTypes: true,
        })
        const sizes: readonly number[] = await Promise.all(
          fixtureEntries
            .filter((entry: Dirent): boolean => entry.isFile())
            .map(
              async (entry: Dirent): Promise<number> =>
                (await stat(join(entry.parentPath, entry.name))).size,
            ),
        )
        for (const size of sizes) {
          writtenFileCount += 1
          writtenBytes += size
          maximumBytes = Math.max(maximumBytes, size)
        }
        process.stdout.write(
          `扩展产物夹具保留文件：${String(writtenFileCount)} 文件，共 ${String(writtenBytes)} 字节，最大 ${String(maximumBytes)} 字节\n`,
        )
        assert.ok(writtenBytes <= ExtensionBundleTest.fixtureBytes, 'VSIX 集成夹具超出字节预算')
      } finally {
        await rm(fixtureFullPath, { recursive: true })
      }
    }
    test(
      'package:frontend:release VSIX',
      {
        timeout: ExtensionBundleTest.integrationTimeoutMs + ExtensionBundleTest.fixtureTimeoutMs,
      },
      verifyRelease,
    )
  }
}
