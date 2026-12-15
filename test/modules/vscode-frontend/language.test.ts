import { DerivedViewPaths } from '../../../src/toolkit/project/DerivedViewPaths.ts'
import { TypeStorage } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import assert from 'node:assert/strict'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import {
  AwaitMode,
  ConstantKind,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PassThrough } from 'node:stream'
import pino from 'pino'
import { Option } from 'effect'
import { test, vi, type MockInstance } from 'vitest'
import {
  Message,
  StreamMessageReader,
  StreamMessageWriter,
  type ResponseMessage,
  type SemanticTokens,
} from 'vscode-languageserver/node.js'
import { z } from 'zod'
import { LanguageClient } from '../../../src/frontend/language/LanguageClient.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { LogicalEntitySources } from '../../../src/toolkit/workspace/state/entities/sources/LogicalEntitySources.ts'
import type { SemanticPlatformInput } from '../../../src/toolkit/script/semantic/SdkDocument.ts'
import { FileTestWorkspace } from '../toolkit-file-support/FileTestWorkspace.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'

/** @anchor frontend-language-contract */
export class LanguageClientTest {
  private constructor() {}

  static {
    test('标准消息交付导航、共享绑定、语义 token 与请求取消', async (): Promise<void> => {
      const workspace: FileTestWorkspace = await FileTestWorkspace.make()
      try {
        for (const directory of [
          'arena.map_',
          'arena.map_/1',
          'arena.map_/1/scripts',
          'arena.map_/2',
          'arena.map_/2/scripts',
        ])
          await workspace.files.makeDirectory(directory)
        const caller: string = 'arena.map_/1/scripts/Invoke.code'
        const target: string = 'arena.map_/2/scripts/Run.code'
        const firstTarget: string = 'arena.map_/1/scripts/Run.code'
        const shared: string =
          'begincodeV2\nname:共享😀\nlines:\nact 54.this.Run()\nact 54.this.OnlyFirst()\nendcode\n'
        const guid: string = 'b'.repeat(32)
        const text: string =
          'begincodeV2\nname:Invoke\nlines:\nact 54.2.Run()\nfun Inspect(Text 角色😀:Long 7)\nendcode\n'
        const files: readonly (readonly [string, string])[] = [
          ['setting.json', 'guid: project\nname: Arena\nmainMap: ""\n'],
          ['arena.map', 'carrier'],
          ['arena.map.guid', 'a'.repeat(32)],
          ['arena.map_/mech.json', 'list:["1-54","2-54"]'],
          ['arena.map_/1/device.json', 'type:54'],
          ['arena.map_/2/device.json', 'type:54'],
          [
            'arena.map_/1/scripts/list.json',
            JSON.stringify(['Invoke', 'Run', 'OnlyFirst', { name: 'Shared', guid }, 'Measure']),
          ],
          ['arena.map_/2/scripts/list.json', JSON.stringify(['Run', { name: 'Shared', guid }])],
          [caller, text],
          [firstTarget, 'begincodeV2\nname:Run\nlines:\nendcode\n'],
          [target, 'begincodeV2\nname:Run\nlines:\nendcode\n'],
          [
            'arena.map_/1/scripts/OnlyFirst.code',
            'begincodeV2\nname:OnlyFirst\nlines:\nact 54.this.Shared()\nendcode\n',
          ],
          [
            'arena.map_/1/scripts/Measure.code',
            'begincodeV2\nname:Measure\nparams:Long amount\nlines:\nendcode\n',
          ],
          ['shared.code', shared],
          ['shared.code.guid', guid],
        ]
        for (const [relativePath, content] of files) await workspace.write(relativePath, content)
        const sdk: SemanticPlatformInput = {
          revision: 'language-test:1',
          declaration: Option.none(),
          platform: {
            types: [
              { name: VarTypeName.Long, tsName: 'Long', bases: [], storage: TypeStorage.Value },
              {
                name: VarTypeName.String,
                tsName: 'BeString',
                bases: [],
                storage: TypeStorage.Value,
              },
            ],
            events: [],
            enums: [],
            collidable: new Map(),
            methods: [
              {
                kind: CallKind.Function,
                besName: 'Inspect',
                ownerType: Option.none(),
                tsName: 'inspect',
                receiver: 'G',
                typeArguments: [],
                parameters: [
                  {
                    typeName: 'Text',
                    valueType: VarTypeName.String,
                    implicitString: false,
                    constant: ConstantKind.Value,
                    enumName: Option.none(),
                  },
                  {
                    typeName: 'Long',
                    valueType: VarTypeName.Long,
                    implicitString: false,
                    constant: ConstantKind.Value,
                    enumName: Option.none(),
                  },
                ],
                argumentOrder: [1, 0],
                returnType: Option.none(),
                awaitMode: AwaitMode.Sync,
                advisory: Option.none(),
                requiresCollision: false,
              },
            ],
          },
          coreDeviceTypes: new Map([[LogicalEntityKind.Map, '0']]),
          actionOwners: new Map(),
          callbackRules: [],
        }
        const assemble: MockInstance<LogicalEntitySources['semanticInput']> = vi.spyOn(
          LogicalEntitySources.prototype,
          'semanticInput',
        )
        const host: Host = await Host.open(
          workspace.fullPath,
          ViewMode.Memory,
          pino({ enabled: false }),
          Option.some(sdk),
        )
        const incoming: PassThrough = new PassThrough()
        const outgoing: PassThrough = new PassThrough()
        const server: ReturnType<typeof LanguageClient.serve> = LanguageClient.serve(
          incoming,
          outgoing,
          host,
          workspace.fullPath,
        )
        const reader: StreamMessageReader = new StreamMessageReader(outgoing)
        const writer: StreamMessageWriter = new StreamMessageWriter(incoming)
        const replies: Map<number, (result: ResponseMessage) => void> = new Map()
        const listening: ReturnType<StreamMessageReader['listen']> = reader.listen(
          (message: Message): void => {
            assert.ok(Message.isResponse(message) && typeof message.id === 'number')
            const receive: Option.Option<(result: ResponseMessage) => void> =
              Option.fromUndefinedOr(replies.get(message.id))
            replies.delete(message.id)
            Option.getOrThrow(receive)(message)
          },
        )
        try {
          const send: (message: Record<string, unknown>) => Promise<void> = (
            message: Record<string, unknown>,
          ): Promise<void> => writer.write({ jsonrpc: '2.0', ...message })
          const request: (
            id: number,
            method: string,
            params: unknown,
          ) => Promise<ResponseMessage> = async (
            id: number,
            method: string,
            params: unknown,
          ): Promise<ResponseMessage> => {
            const reply: PromiseWithResolvers<ResponseMessage> =
              Promise.withResolvers<ResponseMessage>()
            replies.set(id, reply.resolve)
            await send({ id, method, params })
            return reply.promise
          }
          const initialize: ResponseMessage = await request(1, 'initialize', {
            capabilities: {},
            processId: null,
            rootUri: null,
          })
          const capabilities: {
            definitionProvider: true
            semanticTokensProvider: { legend: { tokenTypes: string[] } }
          } = z
            .object({
              capabilities: z.object({
                definitionProvider: z.literal(true),
                semanticTokensProvider: z.object({
                  legend: z.object({ tokenTypes: z.array(z.string()) }),
                }),
              }),
            })
            .parse(initialize.result).capabilities
          await send({ method: 'initialized', params: {} })
          const uri: string = pathToFileURL(join(workspace.fullPath, caller)).href
          const sharedUri: string = pathToFileURL(join(workspace.fullPath, 'shared.code')).href

          const didPrepare: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
          const originalPrepare: Host['languageDocument'] = host.languageDocument.bind(host)
          const prepareLanguage: MockInstance<Host['languageDocument']> = vi.spyOn(
            host,
            'languageDocument',
          )
          prepareLanguage.mockImplementation(
            async (
              ...args: Parameters<Host['languageDocument']>
            ): ReturnType<Host['languageDocument']> => {
              const document: Awaited<ReturnType<Host['languageDocument']>> = await originalPrepare(
                ...args,
              )
              didPrepare.resolve(true)
              return document
            },
          )
          await send({
            method: 'textDocument/didOpen',
            params: { textDocument: { uri, version: 1, languageId: 'bescript', text } },
          })
          await didPrepare.promise
          assert.equal(assemble.mock.calls.length, 1)
          const params: {
            textDocument: { uri: string }
            position: { line: number; character: number }
          } = { textDocument: { uri }, position: { line: 3, character: 10 } }
          assert.deepEqual(await request(2, 'textDocument/definition', params), {
            jsonrpc: '2.0',
            id: 2,
            result: [
              {
                uri: pathToFileURL(join(workspace.fullPath, target)).href,
                range: { start: { line: 1, character: 5 }, end: { line: 1, character: 8 } },
              },
            ],
          })
          const range: object = {
            start: { line: 3, character: 9 },
            end: { line: 3, character: 12 },
          }
          assert.deepEqual(
            await request(4, 'textDocument/references', {
              ...params,
              context: { includeDeclaration: false },
            }),
            {
              jsonrpc: '2.0',
              id: 4,
              result: [
                { uri, range },
                {
                  uri: sharedUri,
                  range: { start: { line: 3, character: 12 }, end: { line: 3, character: 15 } },
                },
              ],
            },
          )
          assert.deepEqual(
            await request(5, 'textDocument/documentLink', { textDocument: { uri } }),
            {
              jsonrpc: '2.0',
              id: 5,
              result: [{ range, target: pathToFileURL(join(workspace.fullPath, target)).href }],
            },
          )
          assert.deepEqual(
            await request(6, 'textDocument/documentSymbol', { textDocument: { uri } }),
            {
              jsonrpc: '2.0',
              id: 6,
              result: [
                {
                  name: 'Invoke',
                  kind: 12,
                  range: { start: { line: 1, character: 5 }, end: { line: 1, character: 11 } },
                  selectionRange: {
                    start: { line: 1, character: 5 },
                    end: { line: 1, character: 11 },
                  },
                },
                { name: 'Run', kind: 12, range, selectionRange: range },
                {
                  name: 'Inspect',
                  kind: 12,
                  range: { start: { line: 4, character: 4 }, end: { line: 4, character: 11 } },
                  selectionRange: {
                    start: { line: 4, character: 4 },
                    end: { line: 4, character: 11 },
                  },
                },
              ],
            },
          )
          const legend: readonly string[] = capabilities.semanticTokensProvider.legend.tokenTypes
          const tokenResponse: z.ZodType<SemanticTokens> = z.object({ data: z.array(z.number()) })
          const decodeTokens: (tokens: SemanticTokens) => readonly LanguageToken[] = (
            tokens: SemanticTokens,
          ): readonly LanguageToken[] => {
            let line: number = 0
            let start: number = 0
            const decoded: LanguageToken[] = []
            for (let index: number = 0; index < tokens.data.length; index += 5) {
              const [lineDelta, startDelta, length, kind]: number[] = tokens.data.slice(
                index,
                index + 5,
              )
              assert.ok(
                lineDelta !== undefined &&
                  startDelta !== undefined &&
                  length !== undefined &&
                  kind !== undefined,
              )
              line += lineDelta
              start = lineDelta === 0 ? start + startDelta : startDelta
              decoded.push([
                line,
                start,
                length,
                Option.getOrThrow(Option.fromUndefinedOr(legend[kind])),
              ])
            }
            return decoded
          }
          const tokens: SemanticTokens = tokenResponse.parse(
            (await request(7, 'textDocument/semanticTokens/full', { textDocument: { uri } }))
              .result,
          )
          assert.deepEqual(
            decodeTokens(tokens).filter(([line]: LanguageToken): boolean => line === 4),
            [
              [4, 0, 3, 'keyword'],
              [4, 4, 7, 'function'],
              [4, 12, 4, 'type'],
              [4, 22, 4, 'type'],
            ],
          )
          const sharedDocument: { textDocument: { uri: string } } = {
            textDocument: { uri: sharedUri },
          }
          await send({
            method: 'textDocument/didOpen',
            params: {
              textDocument: { uri: sharedUri, version: 1, languageId: 'bescript', text: shared },
            },
          })
          const sharedCall: typeof params = {
            ...sharedDocument,
            position: { line: 3, character: 13 },
          }
          const definitions: unknown = (await request(12, 'textDocument/definition', sharedCall))
            .result
          const destinationRange: typeof range = {
            start: { line: 1, character: 5 },
            end: { line: 1, character: 8 },
          }
          assert.deepEqual(
            definitions,
            [firstTarget, target].map((relativePath: string): object => ({
              uri: pathToFileURL(join(workspace.fullPath, relativePath)).href,
              range: destinationRange,
            })),
          )
          assert.deepEqual((await request(13, 'textDocument/hover', sharedCall)).result, {
            contents: {
              kind: 'plaintext',
              value: 'device:arena.map_/1 · Run\ndevice:arena.map_/2 · Run',
            },
          })
          const diagnosticsSchema: z.ZodType<LanguageDiagnostics> = z.object({
            items: z.array(
              z.object({
                range: z.object({ start: z.object({ line: z.number() }) }),
                code: z.string(),
                message: z.string(),
              }),
            ),
          })
          assert.deepEqual(
            diagnosticsSchema.parse(
              (await request(14, 'textDocument/diagnostic', sharedDocument)).result,
            ).items,
            [
              {
                range: { start: { line: 4 } },
                code: 'LINT-CALL-RECURSION',
                message:
                  '检测到递归调用: device:arena.map_/1.Shared -> device:arena.map_/1.OnlyFirst -> device:arena.map_/1.Shared',
              },
            ],
          )
          const sharedTokens: SemanticTokens = tokenResponse.parse(
            (await request(15, 'textDocument/semanticTokens/full', sharedDocument)).result,
          )
          assert.deepEqual(
            decodeTokens(sharedTokens).filter(
              ([line]: LanguageToken): boolean => line === 1 || line === 3,
            ),
            [
              [1, 0, 4, 'keyword'],
              [1, 5, 4, 'function'],
              [3, 0, 3, 'keyword'],
              [3, 12, 3, 'function'],
            ],
          )
          try {
            assert.equal(assemble.mock.calls.length, 1)
            const destination: string = pathToFileURL(join(workspace.fullPath, target)).href
            await send({ method: 'textDocument/didClose', params: { textDocument: { uri } } })
            await send({
              method: 'textDocument/didOpen',
              params: { textDocument: { uri, version: 1, languageId: 'bescript', text } },
            })
            assert.deepEqual((await request(30, 'textDocument/definition', params)).result, [
              { uri: destination, range: destinationRange },
            ])
            assert.equal(assemble.mock.calls.length, 1)
            await workspace.write(
              target,
              'begincodeV2\ncomment:已变化\nname:Run\nlines:\nendcode\n',
            )
            await vi.waitFor(
              async (): Promise<void> => {
                const response: ResponseMessage = await request(
                  31,
                  'textDocument/definition',
                  params,
                )
                assert.equal(response.error, undefined)
                assert.deepEqual(response.result, [
                  {
                    uri: destination,
                    range: { start: { line: 2, character: 5 }, end: { line: 2, character: 8 } },
                  },
                ])
              },
              { timeout: 10_000 },
            )
            assert.equal(assemble.mock.calls.length, 2)
            await workspace.write(target, 'begincodeV2\nname:Run\nlines:\nendcode\n')
            await vi.waitFor(
              async (): Promise<void> => {
                const response: ResponseMessage = await request(
                  32,
                  'textDocument/definition',
                  params,
                )
                assert.equal(response.error, undefined)
                assert.deepEqual(response.result, [{ uri: destination, range: destinationRange }])
              },
              { timeout: 10_000 },
            )
          } finally {
            assemble.mockRestore()
          }

          const original: Host['query'] = host.query.bind(host)
          const started: PromiseWithResolvers<AbortSignal> = Promise.withResolvers<AbortSignal>()
          const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
          vi.spyOn(host, 'query').mockImplementationOnce(
            async (query: Parameters<Host['query']>[0]): ReturnType<Host['query']> => {
              const result: Awaited<ReturnType<Host['query']>> = await original(query)
              started.resolve(query.signal)
              await release.promise
              return result
            },
          )
          const pending: Promise<ResponseMessage> = request(
            16,
            'textDocument/definition',
            sharedCall,
          )
          const signal: AbortSignal = await started.promise
          const interrupted: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
          signal.addEventListener(
            'abort',
            (): void => {
              interrupted.resolve(true)
            },
            { once: true },
          )
          await send({ method: '$/cancelRequest', params: { id: 16 } })
          await interrupted.promise
          release.resolve(true)
          assert.deepEqual(await pending, {
            jsonrpc: '2.0',
            id: 16,
            error: { code: -32800, message: '语言查询已取消' },
          })
          assert.deepEqual(
            (await request(17, 'textDocument/definition', sharedCall)).result,
            definitions,
          )
          assert.deepEqual(
            await request(9, 'textDocument/signatureHelp', {
              ...params,
              position: { line: 4, character: 26 },
            }),
            {
              jsonrpc: '2.0',
              id: 9,
              result: {
                signatures: [{ label: 'Inspect(String, Long)' }],
                activeSignature: 0,
                activeParameter: 1,
              },
            },
          )
          const view: Awaited<ReturnType<Host['readView']>> = await host.readView(
            DerivedViewPaths.ts('arena.map_/1'),
            new AbortController().signal,
            Option.none(),
          )
          const viewUri: string = pathToFileURL(
            join(workspace.fullPath, view.viewRelativePath),
          ).href
          const viewLines: readonly string[] = view.text.split('\n')
          const callLine: number = viewLines.findIndex((line: string): boolean =>
            line.includes('new BeString.Const('),
          )
          const callText: string = Option.getOrThrow(Option.fromUndefinedOr(viewLines[callLine]))
          const character: number = callText.indexOf('new BeString')
          await send({
            method: 'textDocument/didOpen',
            params: {
              textDocument: { uri: viewUri, version: 1, languageId: 'typescript', text: view.text },
            },
          })
          const viewDocument: { uri: string } = { uri: viewUri }
          const outline: { name: string }[] = z
            .array(z.object({ name: z.string() }))
            .parse(
              (await request(33, 'textDocument/documentSymbol', { textDocument: viewDocument }))
                .result,
            )
          assert.deepEqual(
            outline.map(({ name }: { name: string }): string => name),
            ['Invoke', 'Run', 'OnlyFirst', 'Shared', 'Measure'],
          )
          const viewTokens: readonly LanguageToken[] = decodeTokens(
            tokenResponse.parse(
              (
                await request(34, 'textDocument/semanticTokens/full', {
                  textDocument: viewDocument,
                })
              ).result,
            ),
          )
          assert.ok(
            viewTokens.some(
              ([line, start, length, kind]: LanguageToken): boolean =>
                kind === 'variable' && viewLines[line]?.slice(start, start + length) === 'amount',
            ),
          )
          assert.deepEqual(
            await request(11, 'textDocument/signatureHelp', {
              textDocument: { uri: viewUri },
              position: { line: callLine, character },
            }),
            {
              jsonrpc: '2.0',
              id: 11,
              result: {
                signatures: [{ label: 'G.inspect(Long, String)' }],
                activeSignature: 0,
                activeParameter: 1,
              },
            },
          )
          const changedText: string = '\n' + text
          await send({
            method: 'textDocument/didChange',
            params: { textDocument: { uri, version: 2 }, contentChanges: [{ text: changedText }] },
          })
          assert.deepEqual(await request(10, 'textDocument/definition', params), {
            jsonrpc: '2.0',
            id: 10,
            result: [],
          })
          await send({ method: 'textDocument/didClose', params: { textDocument: { uri } } })
          assert.deepEqual(await request(3, 'textDocument/definition', params), {
            jsonrpc: '2.0',
            id: 3,
            result: [],
          })
        } finally {
          server.dispose()
          listening.dispose()
          reader.dispose()
          writer.dispose()
          incoming.destroy()
          outgoing.destroy()
          await host.close()
        }
      } finally {
        await workspace.close()
      }
    })
  }
}

interface LanguageToken extends ReadonlyArray<number | string> {
  readonly 0: number
  readonly 1: number
  readonly 2: number
  readonly 3: string
  readonly length: 4
}

interface LanguageDiagnostics {
  readonly items: readonly {
    readonly range: { readonly start: { readonly line: number } }
    readonly code: string
    readonly message: string
  }[]
}
