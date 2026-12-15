import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PassThrough } from 'node:stream'
import { Option } from 'effect'
import pino from 'pino'
import {
  Message,
  StreamMessageReader,
  StreamMessageWriter,
  type ResponseMessage,
} from 'vscode-languageserver/node.js'
import { z } from 'zod'
import { LanguageClient } from '../../../src/frontend/language/LanguageClient.ts'
import { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import type { FrontendStepRegistration } from './FrontendConfigurationSteps.ts'

interface LanguagePreparationWorld {
  documentPrepared: boolean
  symbols: readonly string[]
}

export class LanguageBehaviorSteps {
  private constructor() {}

  public static register(steps: FrontendStepRegistration): void {
    steps.When(
      '通过标准 LSP 打开 BeScript 文档',
      { timeout: 20_000 },
      async function (this: LanguagePreparationWorld): Promise<void> {
        const parentFullPath: string = resolve('_build/tests')
        await mkdir(parentFullPath, { recursive: true })
        const workspaceFullPath: string = await mkdtemp(join(parentFullPath, 'bdd-language-'))
        let host: Option.Option<Host> = Option.none()
        let server: Option.Option<ReturnType<typeof LanguageClient.serve>> = Option.none()
        let incoming: Option.Option<PassThrough> = Option.none()
        let outgoing: Option.Option<PassThrough> = Option.none()
        let reader: Option.Option<StreamMessageReader> = Option.none()
        let writer: Option.Option<StreamMessageWriter> = Option.none()
        let listening: Option.Option<ReturnType<StreamMessageReader['listen']>> = Option.none()
        let prepareDeadline: Option.Option<NodeJS.Timeout> = Option.none()
        try {
          const scriptRelativePath: string = 'arena.map_/1/scripts/Run.code'
          const scriptDirectories: readonly string[] = [
            'arena.map_',
            'arena.map_/1',
            'arena.map_/1/scripts',
          ]
          for (const directory of scriptDirectories)
            await mkdir(join(workspaceFullPath, directory), { recursive: true })
          const files: readonly (readonly [string, string])[] = [
            ['setting.json', 'guid: language-bdd\nname: 语言服务\nmainMap: ""'],
            ['arena.map', 'carrier'],
            ['arena.map.guid', 'a'.repeat(32)],
            ['arena.map_/mech.json', 'list:["1-54"]'],
            ['arena.map_/1/device.json', 'type:54'],
            ['arena.map_/1/scripts/list.json', JSON.stringify(['Run'])],
            [scriptRelativePath, 'begincodeV2\nname:Run\nlines:\nendcode\n'],
          ]
          for (const [relativePath, content] of files)
            await writeFile(join(workspaceFullPath, relativePath), content)
          const sdk: Parameters<typeof Host.open>[3] = Option.some({
            revision: 'language-bdd:1',
            declaration: Option.none(),
            platform: {
              types: [],
              events: [],
              enums: [],
              collidable: new Map(),
              methods: [],
            },
            coreDeviceTypes: new Map([[LogicalEntityKind.Map, '0']]),
            actionOwners: new Map(),
            callbackRules: [],
          })
          host = Option.some(
            await Host.open(workspaceFullPath, ViewMode.Memory, pino({ enabled: false }), sdk),
          )
          const input: PassThrough = new PassThrough()
          const output: PassThrough = new PassThrough()
          const openedHost: Host = Option.getOrThrow(host)
          incoming = Option.some(input)
          outgoing = Option.some(output)
          server = Option.some(LanguageClient.serve(input, output, openedHost, workspaceFullPath))
          const protocolReader: StreamMessageReader = new StreamMessageReader(output)
          const protocolWriter: StreamMessageWriter = new StreamMessageWriter(input)
          reader = Option.some(protocolReader)
          writer = Option.some(protocolWriter)
          const replies: Map<number, (response: ResponseMessage) => void> = new Map()
          listening = Option.some(
            protocolReader.listen((message: Message): void => {
              if (!Message.isResponse(message) || typeof message.id !== 'number') return
              const resolveResponse: Option.Option<(response: ResponseMessage) => void> =
                Option.fromUndefinedOr(replies.get(message.id))
              replies.delete(message.id)
              Option.getOrThrow(resolveResponse)(message)
            }),
          )
          const send = async (message: Record<string, unknown>): Promise<void> => {
            await protocolWriter.write({ jsonrpc: '2.0', ...message })
          }
          const request = async (
            id: number,
            method: string,
            params: unknown,
          ): Promise<ResponseMessage> => {
            const response: PromiseWithResolvers<ResponseMessage> =
              Promise.withResolvers<ResponseMessage>()
            replies.set(id, response.resolve)
            await send({ id, method, params })
            return response.promise
          }
          const initialized: ResponseMessage = await request(1, 'initialize', {
            capabilities: {},
            processId: null,
            rootUri: pathToFileURL(workspaceFullPath).href,
          })
          assert.equal(initialized.error, undefined)
          await send({ method: 'initialized', params: {} })
          const prepared: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
          prepareDeadline = Option.some(
            setTimeout((): void => {
              prepared.resolve(false)
            }, 15_000),
          )
          const originalLanguageDocument: Host['languageDocument'] =
            openedHost.languageDocument.bind(openedHost)
          Object.defineProperty(openedHost, 'languageDocument', {
            value: async (
              ...args: Parameters<Host['languageDocument']>
            ): ReturnType<Host['languageDocument']> => {
              try {
                const document: Awaited<ReturnType<Host['languageDocument']>> =
                  await originalLanguageDocument(...args)
                prepared.resolve(true)
                return document
              } catch (error: unknown) {
                prepared.resolve(false)
                throw error
              }
            },
          })
          await send({
            method: 'textDocument/didOpen',
            params: {
              textDocument: {
                uri: pathToFileURL(join(workspaceFullPath, scriptRelativePath)).href,
                version: 1,
                languageId: 'bescript',
                text: 'begincodeV2\nname:Run\nlines:\nendcode\n',
              },
            },
          })
          this.documentPrepared = await prepared.promise
          assert.equal(this.documentPrepared, true)
          const result: ResponseMessage = await request(2, 'textDocument/documentSymbol', {
            textDocument: { uri: pathToFileURL(join(workspaceFullPath, scriptRelativePath)).href },
          })
          const symbols: readonly { readonly name: string }[] = z
            .array(z.object({ name: z.string() }))
            .parse(result.result)
          this.symbols = symbols.map((symbol: { readonly name: string }): string => symbol.name)
        } finally {
          Option.map(prepareDeadline, (deadline: NodeJS.Timeout): void => clearTimeout(deadline))
          Option.map(listening, (resource: ReturnType<StreamMessageReader['listen']>): void =>
            resource.dispose(),
          )
          Option.map(reader, (resource: StreamMessageReader): void => resource.dispose())
          Option.map(writer, (resource: StreamMessageWriter): void => resource.dispose())
          Option.map(server, (resource: ReturnType<typeof LanguageClient.serve>): void =>
            resource.dispose(),
          )
          Option.map(incoming, (resource: PassThrough): PassThrough => resource.destroy())
          Option.map(outgoing, (resource: PassThrough): PassThrough => resource.destroy())
          if (Option.isSome(host)) await Option.getOrThrow(host).close()
          await rm(workspaceFullPath, { recursive: true, force: true })
        }
      },
    )
    steps.Then(
      '首次查询前 Host 文档准备完成，查询返回该源码的方法符号',
      function (this: LanguagePreparationWorld): void {
        assert.equal(this.documentPrepared, true)
        assert.ok(this.symbols.includes('Run'))
      },
    )
  }
}
