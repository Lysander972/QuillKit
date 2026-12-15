import * as vscode from 'vscode'

export enum FrontendPage {
  Calls = 'calls',
  Sidebar = 'sidebar',
}

/** @anchor frontend-sidebar-bridge */
export class FrontendWebview {
  private constructor() {}

  /** @anchor frontend-sidebar-bridge */
  public static mount(
    context: vscode.ExtensionContext,
    target: vscode.Webview,
    page: FrontendPage,
  ): void {
    const webview: vscode.Webview = target
    const uiRoot: vscode.Uri = FrontendWebview.uiRoot(context)
    webview.options = { enableScripts: true, localResourceRoots: [uiRoot] }
    const script: vscode.Uri = webview.asWebviewUri(vscode.Uri.joinPath(uiRoot, 'sidebar.js'))
    const style: vscode.Uri = webview.asWebviewUri(vscode.Uri.joinPath(uiRoot, 'sidebar.css'))
    const html: string =
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src ' +
      webview.cspSource +
      '; script-src ' +
      webview.cspSource +
      '; img-src data: ' +
      webview.cspSource +
      ';">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="' +
      style.toString() +
      '"></head><body><div id="root" data-view="' +
      page +
      '">' +
      (page === FrontendPage.Sidebar
        ? '<main class="tk-page tk-sidebar"><p class="tk-status" role="status">正在连接插件…</p></main>'
        : '') +
      '</div><script type="module" src="' +
      script.toString() +
      '"></script></body></html>'
    webview.html = html
  }

  public static uiRoot(context: vscode.ExtensionContext): vscode.Uri {
    return vscode.Uri.joinPath(
      context.extensionUri,
      context.extensionMode === vscode.ExtensionMode.Development
        ? '../../_build/frontend/development/ui'
        : 'ui',
    )
  }
}
