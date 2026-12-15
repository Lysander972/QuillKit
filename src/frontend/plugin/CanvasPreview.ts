import * as vscode from 'vscode'
import { randomUUID } from 'node:crypto'
import { Option } from 'effect'
import type { Host } from '@quillkit/host'
import type { CanvasPreviewDisplay, CanvasPreviewSnapshot } from '@quillkit/host/displays'
import type { VsCodeHost } from './VsCodeHost.ts'
import { FrontendWebview } from './FrontendWebview.ts'

interface CanvasEditorRegistration extends vscode.CustomReadonlyEditorProvider {
  readonly session: () => Promise<VsCodeHost>
}

interface PublishPreview {
  (snapshot: Option.Option<CanvasPreviewSnapshot>): Promise<void>
}

interface ReportPreviewFailure {
  (detail: string): Promise<void>
}

/** @anchor frontend-readonly-adapter */
export class CanvasPreviewProvider {
  declare private readonly nominal: never
  /** @anchor frontend-readonly-adapter */
  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly session: () => Promise<VsCodeHost>,
  ) {}

  /** @anchor frontend-readonly-adapter */
  public static register(
    context: vscode.ExtensionContext,
    session: () => Promise<VsCodeHost>,
  ): vscode.Disposable {
    const preview: CanvasPreviewProvider = new CanvasPreviewProvider(context, session)
    const editor: CanvasEditorRegistration = {
      session,
      openCustomDocument: (uri: vscode.Uri): vscode.CustomDocument => ({
        uri,
        dispose: (): void => {},
      }),
      resolveCustomEditor: preview.resolveCustomEditor.bind(preview),
    }
    return vscode.window.registerCustomEditorProvider('quillkit.canvasPreview', editor)
  }

  /** @anchor vscode-canvas-display-boundary */
  /** @external-input-exempt VS Code Webview 发送的消息只接受 ready 信号。 */
  private openPanel(
    panel: vscode.WebviewPanel,
    signal: AbortSignal,
    connect: (
      signal: AbortSignal,
      publish: PublishPreview,
      fail: ReportPreviewFailure,
    ) => Promise<void>,
  ): void {
    const lifetime: AbortController = new AbortController()
    const webview: vscode.Webview = panel.webview
    const panelSignal: AbortSignal = AbortSignal.any([signal, lifetime.signal])
    if (panelSignal.aborted) return
    const nonce: string = randomUUID()
    let current: Option.Option<CanvasPreviewSnapshot> = Option.none()
    let ready: boolean = false
    const send: (snapshot: CanvasPreviewSnapshot) => Promise<void> = async ({
      firstFrame,
      playback,
    }: CanvasPreviewSnapshot): Promise<void> => {
      await webview.postMessage({
        kind: 'layout',
        ...firstFrame,
        png: CanvasPreviewProvider.png(firstFrame.png),
        playback: Option.toArray(playback),
      })
    }
    const messages: vscode.Disposable = webview.onDidReceiveMessage(
      async (message: unknown): Promise<void> => {
        if (message === 'ready') {
          ready = true
          if (Option.isSome(current)) await send(current.value)
        }
      },
    )
    const disposal: vscode.Disposable = panel.onDidDispose((): void => {
      lifetime.abort()
    })
    panelSignal.addEventListener(
      'abort',
      (): void => {
        current = Option.none()
        messages.dispose()
        disposal.dispose()
      },
      { once: true },
    )
    const uiRoot: vscode.Uri = FrontendWebview.uiRoot(this.context)
    const wasmRoot: vscode.Uri = vscode.Uri.joinPath(uiRoot, '../node_modules/canvaskit-wasm/bin')
    webview.options = { enableScripts: true, localResourceRoots: [uiRoot, wasmRoot] }
    webview.html = CanvasPreviewProvider.document(
      nonce,
      webview.cspSource,
      webview.asWebviewUri(vscode.Uri.joinPath(uiRoot, 'canvasPreview.js')).toString(),
      webview.asWebviewUri(vscode.Uri.joinPath(wasmRoot, 'canvaskit.wasm')).toString(),
    )
    void connect(
      panelSignal,
      async (next: Option.Option<CanvasPreviewSnapshot>): Promise<void> => {
        current = next
        if (Option.isSome(next)) {
          if (ready) await send(next.value)
        } else
          await webview.postMessage({
            kind: 'clear',
            playback: [],
            detail: 'Canvas 源已删除或工程已关闭',
          })
      },
      async (detail: string): Promise<void> => {
        await webview.postMessage({ kind: 'error', playback: [], detail })
      },
    )
  }

  /** @anchor vscode-canvas-display-boundary */
  private async resolveCustomEditor(
    document: vscode.CustomDocument,
    panel: vscode.WebviewPanel,
    token: vscode.CancellationToken,
  ): Promise<void> {
    const controller: AbortController = new AbortController()
    const cancellation: vscode.Disposable = token.onCancellationRequested((): void => {
      controller.abort()
    })
    if (token.isCancellationRequested) controller.abort()
    try {
      const session: VsCodeHost = await this.session()
      const { CanvasPreviewInputs }: typeof import('@quillkit/host/preview-inputs') =
        await import('@quillkit/host/preview-inputs')
      controller.signal.throwIfAborted()
      if (document.uri.scheme === 'git') {
        const bytes: Uint8Array = await vscode.workspace.fs.readFile(document.uri)
        const snapshot: CanvasPreviewSnapshot = await session.host.renderCanvasRevision(
          bytes,
          CanvasPreviewInputs.viewport,
          controller.signal,
        )
        this.openPanel(
          panel,
          controller.signal,
          (_signal: AbortSignal, publish: PublishPreview): Promise<void> =>
            publish(Option.some(snapshot)),
        )
        return
      }
      const sourceEntityId: string = await session.host.canvasId(
        session.paths.toRelative(document.uri.fsPath),
      )
      this.openPanel(
        panel,
        controller.signal,
        (signal: AbortSignal, publish: PublishPreview, fail: ReportPreviewFailure): Promise<void> =>
          this.show(
            session,
            {
              sourceEntityId,
              viewport: CanvasPreviewInputs.viewport,
              previousFingerprint: Option.none(),
            },
            signal,
            publish,
            fail,
          ),
      )
    } catch (cause: unknown) {
      if (cause instanceof Error) {
        if (!controller.signal.aborted) {
          const webview: vscode.Webview = panel.webview
          webview.html = CanvasPreviewProvider.failure(cause.message)
        }
      } else {
        throw cause
      }
    } finally {
      cancellation.dispose()
    }
  }

  private async show(
    session: VsCodeHost,
    request: Parameters<Host['openPreview']>[0],
    signal: AbortSignal,
    publish: PublishPreview,
    fail: ReportPreviewFailure,
  ): Promise<void> {
    try {
      const display: CanvasPreviewDisplay = await session.host.openPreview(request, signal)
      try {
        await this.consumePreview(display, signal, publish, fail)
        if (!signal.aborted) await publish(Option.none())
      } finally {
        await display.close()
      }
    } catch (cause: unknown) {
      if (cause instanceof Error) {
        if (!signal.aborted) await fail(cause.message)
      } else {
        throw cause
      }
    }
  }

  private async consumePreview(
    display: CanvasPreviewDisplay,
    signal: AbortSignal,
    publish: PublishPreview,
    fail: ReportPreviewFailure,
  ): Promise<void> {
    for (;;) {
      try {
        const content: Awaited<ReturnType<CanvasPreviewDisplay['take']>> =
          await display.take(signal)
        signal.throwIfAborted()
        if (Option.isNone(content)) break
        if (Option.isSome(content.value.snapshot)) await publish(content.value.snapshot)
      } catch (cause: unknown) {
        if (cause instanceof Error) {
          if (signal.aborted) break
          await fail(cause.message)
        } else {
          throw cause
        }
      }
    }
  }

  private static png(png: Uint8Array): string {
    return 'data:image/png;base64,' + Buffer.from(png).toString('base64')
  }

  private static document(nonce: string, cspSource: string, player: string, wasm: string): string {
    return `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}' ${cspSource} 'wasm-unsafe-eval'; connect-src ${cspSource}">
<style>
  *{box-sizing:border-box} html,body{height:100%;margin:0;overflow:hidden}
  body{display:grid;grid-template-rows:auto minmax(0,1fr);color:var(--vscode-foreground);font-family:var(--vscode-font-family)}
  header{display:flex;align-items:center;gap:12px;padding:6px 12px;border-bottom:1px solid var(--vscode-panel-border)}
  button{font:inherit;color:inherit;background:transparent;border:0;border-radius:4px;cursor:pointer;padding:3px 7px}
  button:hover{background:var(--vscode-list-hoverBackground)}
  button[aria-pressed=true]{background:var(--vscode-list-activeSelectionBackground);color:var(--vscode-list-activeSelectionForeground)}
  button:focus-visible,summary:focus-visible{outline:1px solid var(--vscode-focusBorder)}
  #status{color:var(--vscode-descriptionForeground)} main{display:flex;min-height:0}
  aside{width:clamp(164px,25vw,280px);border-right:1px solid var(--vscode-panel-border);overflow:auto;padding:10px 6px;background:var(--vscode-sideBar-background)}
  ol{list-style:none;margin:0;padding-inline-start:14px} aside>ol{padding-inline-start:4px}
  li{white-space:nowrap;line-height:24px}
  #stage{display:grid;place-items:center;flex:1;min-width:0;min-height:0;padding:12px;overflow:hidden;container-type:size;background:var(--vscode-editor-background)}
  figure{position:relative;margin:0;width:min(100cqw,calc(100cqh * var(--ratio, .5)));aspect-ratio:var(--ratio, .5)}
  img,canvas,svg{position:absolute;inset:0;display:block;width:100%;height:100%}
  [hidden]{display:none!important}
  svg{pointer-events:none;overflow:visible} polygon{fill:none;stroke:#36d8ed;stroke-width:1.5;vector-effect:non-scaling-stroke}
  .cross,.dot{position:absolute;transform:translate(-50%,-50%);pointer-events:none}
  .cross{width:15px;height:15px;filter:drop-shadow(0 0 1px #000)}
  .cross::before,.cross::after{content:'';position:absolute;background:#00ff78}
  .cross::before{left:0;right:0;top:calc(50% - 1px);height:2px}
  .cross::after{top:0;bottom:0;left:calc(50% - 1px);width:2px}
  .dot{width:7px;height:7px;border-radius:50%;background:#ffe600;box-shadow:0 0 0 1px #0009}
</style>
<header><button type="button" id="toggle" aria-controls="tree" aria-expanded="false">元素树</button><span id="status" role="status">正在加载预览…</span></header>
<main><aside id="tree" aria-label="Canvas 节点树" hidden></aside>
<section id="stage" aria-label="Canvas 预览"><figure hidden><img alt="Canvas"><canvas data-wasm="${wasm}" hidden></canvas><svg aria-hidden="true"><polygon/></svg><span class="cross" title="父级锚点" hidden></span><span class="dot" title="节点原点" hidden></span></figure></section></main>
<script nonce="${nonce}">
  const host = acquireVsCodeApi();
  const tree = document.querySelector('aside'), toggle = document.querySelector('#toggle'), status = document.querySelector('#status');
  const figure = document.querySelector('figure'), image = document.querySelector('img'), svg = document.querySelector('svg');
  const polygon = document.querySelector('polygon'), cross = document.querySelector('.cross'), dot = document.querySelector('.dot');
  const wide = matchMedia('(min-width: 620px)');
  let override = host.getState()?.tree, selected = '', hovered = '', nodes = new Map();
  let width = 1, height = 1;
  function treeVisibility() {
    // @fallback 用户未保存树面板的展开状态时，按当前视口宽度决定。
    tree.hidden = !(override ?? wide.matches);
    toggle.setAttribute('aria-expanded', String(!tree.hidden));
  }
  toggle.addEventListener('click', () => {
    override = tree.hidden;
    host.setState({ tree: override });
    treeVisibility();
  });
  wide.addEventListener('change', treeVisibility);
  treeVisibility();
  function marker(element, point) {
    element.style.left = String(point.x / width * 100) + '%';
    element.style.top = String(point.y / height * 100) + '%';
    element.hidden = false;
  }
  function mark() {
    const node = nodes.get(hovered || selected);
    polygon.setAttribute('points', node ? node.corners.map(point => point.x + ',' + point.y).join(' ') : '');
    cross.hidden = dot.hidden = !node;
    if (node) {
      marker(cross, node.parentOrigin);
      marker(dot, node.nodeOrigin);
    }
  }
  function updateTree(rows) {
    const closed = new Set([...tree.querySelectorAll('details:not([open])')].map(item => item.dataset.key));
    const parents = Map.groupBy(rows, node => node.nodeIndices.slice(0, -1).join('.'));
    function branch(parent) {
      const list = document.createElement('ol');
      const children = parents.get(parent);
      if (children === undefined) return list;
      for (const node of children) {
        const key = node.nodeIndices.join('.');
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(selected === key));
        button.textContent = node.name;
        button.title = node.type;
        button.addEventListener('click', () => {
          tree.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
          selected = key;
          button.setAttribute('aria-pressed', 'true');
          mark();
        });
        button.addEventListener('pointerenter', () => { hovered = key; mark(); });
        button.addEventListener('pointerleave', () => { hovered = ''; mark(); });
        if (parents.has(key)) {
          const detail = document.createElement('details');
          detail.dataset.key = key;
          detail.open = !closed.has(key);
          const summary = document.createElement('summary');
          summary.append(button);
          detail.append(summary, branch(key));
          item.append(detail);
        } else item.append(button);
        list.append(item);
      }
      return list;
    }
    tree.replaceChildren(branch(''));
  }
  addEventListener('message', ({ data }) => {
    if (data.kind === 'error' || data.kind === 'clear') status.textContent = data.detail;
    if (data.kind === 'clear') { figure.hidden = true; nodes.clear(); tree.replaceChildren(); }
    if (data.kind !== 'layout') return;
    width = data.width;
    height = data.height;
    nodes = new Map(data.nodes.map(node => [node.nodeIndices.join('.'), node]));
    hovered = '';
    if (!nodes.has(selected)) selected = '';
    figure.style.setProperty('--ratio', String(width / height));
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    image.src = data.png;
    figure.hidden = false;
    status.textContent = width + ' × ' + height;
    updateTree(data.nodes);
    mark();
  });
  addEventListener('canvas-player-ready', () => host.postMessage('ready'), { once: true });
  addEventListener('canvas-player-error', ({ detail }) => { status.textContent = detail; });
</script><script type="module" src="${player}"></script></html>`
  }

  private static failure(detail: string): string {
    return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><p role="alert">${CanvasPreviewProvider.escape(detail)}</p></html>`
  }

  private static escape(text: string): string {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  }
}
