import { PassThrough } from 'node:stream'
import { sep } from 'node:path'
import { WorkspacePathBoundary } from '../host/workspacePath.ts'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Option } from 'effect'
import type {
  LanguageClient as StandardLanguageClient,
  LanguageClientOptions,
  MessageTransports,
} from 'vscode-languageclient/node.js'
import {
  StreamMessageReader,
  StreamMessageWriter,
  InitializeRequest,
  ShutdownRequest,
  ExitNotification,
  DidOpenTextDocumentNotification,
  DidChangeTextDocumentNotification,
  DidCloseTextDocumentNotification,
  DefinitionRequest,
  ReferencesRequest,
  HoverRequest,
  DocumentDiagnosticRequest,
  DocumentLinkRequest,
  DocumentSymbolRequest,
  SignatureHelpRequest,
  SemanticTokensRequest,
  LogMessageNotification,
  MessageType,
  SymbolKind,
  TextDocumentSyncKind,
  DiagnosticSeverity,
  LSPErrorCodes,
  ResponseError,
  type CancellationToken,
  createProtocolConnection,
  type ProtocolConnection,
  type HoverParams,
  type DidOpenTextDocumentParams,
  type DidChangeTextDocumentParams,
  type DidCloseTextDocumentParams,
  type TextDocumentContentChangeEvent,
  type DocumentDiagnosticParams,
  type Diagnostic,
  type TextDocumentItem,
  type TextDocumentPositionParams,
  type Location,
  type InitializeResult,
  type Hover,
  type DocumentDiagnosticReport,
  type DocumentLink,
  type DocumentSymbol,
  type ProtocolRequestType,
  type TextDocumentIdentifier,
  type SignatureHelp,
  type SignatureHelpParams,
  type SignatureInformation,
  type SemanticTokens,
} from 'vscode-languageserver/node.js'
import type { Host } from '@quillkit/host'
import {
  LanguageNavigationKind,
  DocumentDiagnosticsRequest,
  DocumentStructureRequest,
  DocumentTokenKind,
  SignatureQueryRequest,
  NavigationQueryRequest,
  type LanguageDocument,
  type LanguageQueryResult,
  LanguageQueryStatus,
} from '@quillkit/host/language'
import { LintSeverity } from '@quillkit/host/lint-contracts'
import { QuillKitException } from '@quillkit/host/failures'

interface MakeQuery {
  (document: LanguageDocument, signal: AbortSignal): Parameters<Host['query']>[0]
}
interface RunDocumentQuery {
  (
    uri: string,
    token: CancellationToken,
    make: MakeQuery,
  ): Promise<Option.Option<LanguageQueryResult>>
}
interface Navigation {
  (
    kind: LanguageNavigationKind,
    params: TextDocumentPositionParams,
    token: CancellationToken,
  ): Promise<Option.Option<LanguageQueryResult>>
}

interface LocationRequestHandler {
  (params: TextDocumentPositionParams, token: CancellationToken): Promise<Location[]>
}

interface ReadDocumentStructure {
  (uri: string, token: CancellationToken): Promise<Option.Option<LanguageQueryResult>>
}

/** @anchor frontend-language-contract */
export class LanguageClient {
  private constructor(
    private readonly client: StandardLanguageClient,
    private readonly server: ProtocolConnection,
    private readonly incoming: PassThrough,
    private readonly outgoing: PassThrough,
  ) {}

  public static async connect(
    host: Host,
    options: LanguageClientOptions,
    workspaceFullPath: string,
  ): Promise<LanguageClient> {
    const clientModule: typeof import('vscode-languageclient/node.js') = (
      await import('vscode-languageclient/node.js')
    ).default
    const incoming: PassThrough = new PassThrough()
    const outgoing: PassThrough = new PassThrough()
    const server: ProtocolConnection = LanguageClient.serve(
      incoming,
      outgoing,
      host,
      workspaceFullPath,
    )
    const client: StandardLanguageClient = new clientModule.LanguageClient(
      'quillkit',
      'QuillKit',
      (): Promise<MessageTransports> =>
        Promise.resolve({
          reader: new StreamMessageReader(outgoing),
          writer: new StreamMessageWriter(incoming),
        }),
      options,
    )
    const connection: LanguageClient = new LanguageClient(client, server, incoming, outgoing)
    try {
      await client.start()
      return connection
    } catch (error: unknown) {
      connection.closeTransport()
      throw error
    }
  }

  public async close(): Promise<void> {
    try {
      await this.client.dispose()
    } finally {
      this.closeTransport()
    }
  }

  private closeTransport(): void {
    this.server.dispose()
    this.incoming.destroy()
    this.outgoing.destroy()
  }

  public static serve(
    incoming: NodeJS.ReadableStream,
    outgoing: NodeJS.WritableStream,
    host: Host,
    workspaceFullPath: string,
  ): ProtocolConnection {
    const server: ProtocolConnection = createProtocolConnection(incoming, outgoing)
    const tokenTypes: readonly DocumentTokenKind[] = Object.values(DocumentTokenKind)
    const documents: ReadonlyMap<string, TextDocumentItem> =
      LanguageClient.registerDocumentLifecycle(server, tokenTypes, host, workspaceFullPath)
    const run: RunDocumentQuery =
      /**
       * @anchor frontend-language-contract
       * @throws {import('@quillkit/host/failures').Failure<string, object>} 语言查询失败。
       */
      (
        uri: string,
        token: CancellationToken,
        make: MakeQuery,
      ): Promise<Option.Option<LanguageQueryResult>> =>
        LanguageClient.queryDocument(host, workspaceFullPath, documents, uri, token, make)
    LanguageClient.registerNavigation(server, workspaceFullPath, run)
    LanguageClient.registerDocumentQueries(server, workspaceFullPath, tokenTypes, run)
    server.listen()
    return server
  }

  private static registerDocumentLifecycle(
    server: ProtocolConnection,
    tokenTypes: readonly DocumentTokenKind[],
    host: Host,
    workspaceFullPath: string,
  ): ReadonlyMap<string, TextDocumentItem> {
    const documents: Map<string, TextDocumentItem> = new Map()
    server.onRequest(InitializeRequest.type, (): InitializeResult => ({
      capabilities: {
        textDocumentSync: { openClose: true, change: TextDocumentSyncKind.Full },
        definitionProvider: true,
        referencesProvider: true,
        hoverProvider: true,
        diagnosticProvider: { interFileDependencies: true, workspaceDiagnostics: false },
        documentLinkProvider: {},
        documentSymbolProvider: true,
        signatureHelpProvider: { triggerCharacters: ['(', ','] },
        semanticTokensProvider: {
          legend: { tokenTypes: [...tokenTypes], tokenModifiers: [] },
          full: true,
        },
      },
    }))
    server.onRequest(ShutdownRequest.type, (): null => null)
    server.onNotification(ExitNotification.type, (): void => {
      documents.clear()
    })
    server.onNotification(
      DidOpenTextDocumentNotification.type,
      ({ textDocument }: DidOpenTextDocumentParams): void => {
        documents.set(textDocument.uri, textDocument)
        if (textDocument.languageId !== 'bescript') return
        void (async (): Promise<void> => {
          try {
            await LanguageClient.prepareDocument(host, workspaceFullPath, textDocument)
          } catch (cause: unknown) {
            if (cause instanceof QuillKitException) {
              await server.sendNotification(LogMessageNotification.type, {
                type: MessageType.Error,
                message: '打开 BeScript 文档时准备语言语义失败: ' + cause.message,
              })
            } else {
              throw cause
            }
          }
        })()
      },
    )
    server.onNotification(
      DidChangeTextDocumentNotification.type,
      ({ textDocument, contentChanges }: DidChangeTextDocumentParams): void => {
        const current: Option.Option<TextDocumentItem> = Option.fromUndefinedOr(
          documents.get(textDocument.uri),
        )
        const change: Option.Option<TextDocumentContentChangeEvent> = Option.fromUndefinedOr(
          contentChanges.at(-1),
        )
        if (Option.isSome(current) && Option.isSome(change))
          documents.set(textDocument.uri, {
            ...current.value,
            version: textDocument.version,
            text: change.value.text,
          })
      },
    )
    server.onNotification(
      DidCloseTextDocumentNotification.type,
      ({ textDocument }: DidCloseTextDocumentParams): void => {
        documents.delete(textDocument.uri)
      },
    )
    return documents
  }

  /**
   * @anchor frontend-language-contract
   * @throws {import('@quillkit/host/failures').Failure<string, object>} 文档路径或语言查询失败。
   */
  private static async prepareDocument(
    host: Host,
    workspaceFullPath: string,
    textDocument: TextDocumentItem,
  ): Promise<void> {
    const documentRelativePath: Option.Option<string> = Option.liftThrowable(
      /**
       * @anchor frontend-language-contract
       * @throws {import('@quillkit/host/failures').Failure<string, object>} 文档 URI 不是工程相对路径。
       */
      (): string =>
        new WorkspacePathBoundary(workspaceFullPath).toRelative(fileURLToPath(textDocument.uri)),
    )()
    if (Option.isNone(documentRelativePath)) return
    await host.languageDocument(
      documentRelativePath.value,
      textDocument.text,
      textDocument.version,
      new AbortController().signal,
    )
  }

  /**
   * @anchor frontend-language-contract
   * @throws {import('@quillkit/host/failures').Failure<string, object>} 语言查询失败。
   */
  private static async queryDocument(
    host: Host,
    workspaceFullPath: string,
    documents: ReadonlyMap<string, TextDocumentItem>,

    uri: string,
    token: CancellationToken,
    make: MakeQuery,
  ): Promise<Option.Option<LanguageQueryResult>> {
    const current: Option.Option<TextDocumentItem> = Option.fromUndefinedOr(documents.get(uri))
    if (Option.isNone(current)) return Option.none()
    const documentRelativePath: Option.Option<string> = Option.liftThrowable(
      /**
       * @anchor frontend-language-contract
       * @throws {import('@quillkit/host/failures').Failure<string, object>} 文档 URI 不是工程相对路径。
       */
      (): string => new WorkspacePathBoundary(workspaceFullPath).toRelative(fileURLToPath(uri)),
    )()
    if (Option.isNone(documentRelativePath)) return Option.none()
    const controller: AbortController = new AbortController()
    if (token.isCancellationRequested) controller.abort()
    const subscription: ReturnType<CancellationToken['onCancellationRequested']> =
      token.onCancellationRequested((): void => {
        controller.abort()
      })
    try {
      const document: Option.Option<LanguageDocument> = await host.languageDocument(
        documentRelativePath.value,
        current.value.text,
        current.value.version,
        controller.signal,
      )
      controller.signal.throwIfAborted()
      if (Option.isNone(document)) return Option.none()
      const result: LanguageQueryResult = await host.query(make(document.value, controller.signal))
      controller.signal.throwIfAborted()
      return documents.get(uri) === current.value && result.status === LanguageQueryStatus.Current
        ? Option.some(result)
        : Option.none()
    } catch (cause: unknown) {
      if (cause instanceof Error) {
        if (controller.signal.aborted)
          throw new ResponseError(LSPErrorCodes.RequestCancelled, '语言查询已取消')
        throw cause
      } else {
        throw cause
      }
    } finally {
      subscription.dispose()
    }
  }

  private static registerNavigation(
    server: ProtocolConnection,
    workspaceFullPath: string,
    run: RunDocumentQuery,
  ): void {
    const navigation: Navigation = (
      kind: LanguageNavigationKind,
      params: TextDocumentPositionParams,
      token: CancellationToken,
    ): Promise<Option.Option<LanguageQueryResult>> =>
      run(
        params.textDocument.uri,
        token,
        (document: LanguageDocument, signal: AbortSignal): NavigationQueryRequest =>
          new NavigationQueryRequest(kind, params.position, document, signal),
      )
    const locations: (kind: LanguageNavigationKind) => LocationRequestHandler =
      (kind: LanguageNavigationKind): LocationRequestHandler =>
      async (params: TextDocumentPositionParams, token: CancellationToken): Promise<Location[]> => {
        const query: Option.Option<LanguageQueryResult> = await navigation(kind, params, token)
        return Option.toArray(query).flatMap((result: LanguageQueryResult): Location[] =>
          result.locations.map((location: LanguageQueryResult['locations'][number]): Location => ({
            uri: pathToFileURL(workspaceFullPath + sep + location.relativePath).href,
            range: { start: location.start, end: location.end },
          })),
        )
      }
    server.onRequest(DefinitionRequest.type, locations(LanguageNavigationKind.Definition))
    server.onRequest(ReferencesRequest.type, locations(LanguageNavigationKind.References))
    server.onRequest(
      HoverRequest.type,
      async (
        params: HoverParams,
        token: CancellationToken,
      ): Promise<ReturnType<typeof Option.getOrNull<Hover>>> => {
        const result: Option.Option<LanguageQueryResult> = await navigation(
          LanguageNavigationKind.Hover,
          params,
          token,
        )
        return Option.isSome(result) && result.value.hover.length > 0
          ? { contents: { kind: 'plaintext', value: result.value.hover.join('\n') } }
          : null
      },
    )
  }

  private static registerDocumentQueries(
    server: ProtocolConnection,
    workspaceFullPath: string,
    tokenTypes: readonly DocumentTokenKind[],
    run: RunDocumentQuery,
  ): void {
    server.onRequest(
      DocumentDiagnosticRequest.type,
      async (
        { textDocument }: DocumentDiagnosticParams,
        token: CancellationToken,
      ): Promise<DocumentDiagnosticReport> => {
        const result: Option.Option<LanguageQueryResult> = await run(
          textDocument.uri,
          token,
          (document: LanguageDocument, signal: AbortSignal): DocumentDiagnosticsRequest =>
            new DocumentDiagnosticsRequest(document, signal),
        )
        return {
          kind: 'full',
          items: Option.toArray(result).flatMap((query: LanguageQueryResult): Diagnostic[] =>
            query.diagnostics.map(
              ({ line, item }: LanguageQueryResult['diagnostics'][number]): Diagnostic => ({
                range: { start: line, end: line },
                code: item.ruleId,
                source: item.methodKey,
                message: item.message,
                severity:
                  item.severity === LintSeverity.Info
                    ? DiagnosticSeverity.Information
                    : item.severity === LintSeverity.Warning
                      ? DiagnosticSeverity.Warning
                      : DiagnosticSeverity.Error,
              }),
            ),
          ),
        }
      },
    )
    const structure: ReadDocumentStructure = (
      uri: string,
      token: CancellationToken,
    ): Promise<Option.Option<LanguageQueryResult>> =>
      run(
        uri,
        token,
        (document: LanguageDocument, signal: AbortSignal): DocumentStructureRequest =>
          new DocumentStructureRequest(document, signal),
      )
    LanguageClient.registerStructureRequest(
      DocumentLinkRequest.type,
      server,
      structure,
      [],
      (query: LanguageQueryResult): DocumentLink[] =>
        query.links.map((link: LanguageQueryResult['links'][number]): DocumentLink => ({
          range: { start: link.range.start, end: link.range.end },
          target: pathToFileURL(workspaceFullPath + sep + link.targetRelativePath).href,
        })),
    )
    LanguageClient.registerStructureRequest(
      DocumentSymbolRequest.type,
      server,
      structure,
      [],
      (query: LanguageQueryResult): DocumentSymbol[] =>
        query.symbols.map((symbol: LanguageQueryResult['symbols'][number]): DocumentSymbol => {
          const range: DocumentSymbol['range'] = {
            start: symbol.range.start,
            end: symbol.range.end,
          }
          return {
            name: symbol.name,
            kind: SymbolKind.Function,
            range,
            selectionRange: range,
          }
        }),
    )
    LanguageClient.registerStructureRequest(
      SemanticTokensRequest.type,
      server,
      structure,
      { data: [] },
      (query: LanguageQueryResult): SemanticTokens => {
        const data: number[] = []
        let previousLine: number = 0
        let previousCharacter: number = 0
        const ordered: readonly LanguageQueryResult['tokens'][number][] = query.tokens.toSorted(
          (
            left: LanguageQueryResult['tokens'][number],
            right: LanguageQueryResult['tokens'][number],
          ): number =>
            left.range.start.line === right.range.start.line
              ? left.range.start.character - right.range.start.character
              : left.range.start.line - right.range.start.line,
        )
        for (const item of ordered) {
          const { start, end }: LanguageQueryResult['tokens'][number]['range'] = item.range
          if (end.line !== start.line || end.character <= start.character) continue
          data.push(
            start.line - previousLine,
            start.line === previousLine ? start.character - previousCharacter : start.character,
            end.character - start.character,
            tokenTypes.indexOf(item.kind),
            0,
          )
          previousLine = start.line
          previousCharacter = start.character
        }
        return { data }
      },
    )
    server.onRequest(
      SignatureHelpRequest.type,
      async (
        params: SignatureHelpParams,
        token: CancellationToken,
      ): Promise<ReturnType<typeof Option.getOrNull<SignatureHelp>>> => {
        const result: Option.Option<LanguageQueryResult> = await run(
          params.textDocument.uri,
          token,
          (document: LanguageDocument, signal: AbortSignal): SignatureQueryRequest =>
            new SignatureQueryRequest(params.position, document, signal),
        )
        return Option.isSome(result) && result.value.signatures.length > 0
          ? {
              signatures: result.value.signatures.map((label: string): SignatureInformation => ({
                label,
              })),
              activeSignature: 0,
              activeParameter: result.value.activeParameter,
            }
          : null
      },
    )
  }

  private static registerStructureRequest<
    Params extends { readonly textDocument: TextDocumentIdentifier },
    Result,
    PartialResult,
    ErrorData,
    Registration,
  >(
    request: ProtocolRequestType<Params, Result, PartialResult, ErrorData, Registration>,
    server: ProtocolConnection,
    read: ReadDocumentStructure,
    empty: Result,
    project: (query: LanguageQueryResult) => Result,
  ): void {
    server.onRequest(request, async (params: Params, token: CancellationToken): Promise<Result> => {
      const result: Option.Option<LanguageQueryResult> = await read(params.textDocument.uri, token)
      return Option.isSome(result) ? project(result.value) : empty
    })
  }
}
