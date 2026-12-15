import { z } from 'zod'
import { Option } from 'effect'
import { parse as parseJsonc } from 'jsonc-parser'
import { parse as parseToml } from 'smol-toml'

/** @anchor frontend-setup-targets */
export enum ConfigurationFormat {
  Jsonc = 'jsonc',
  Yaml = 'yaml',
  Toml = 'toml',
  Xml = 'xml',
}

/** @anchor frontend-setup-targets */
export interface ConfigurationField {
  readonly segments: readonly string[]
  readonly value: z.output<z.ZodJSONSchema>
}

/** @anchor frontend-setup-targets */
export enum SetupRootKind {
  Workspace = 'workspace',
  Home = 'home',
}

export enum SetupCommand {
  File = 'file',
  Claude = 'claude',
  Codex = 'codex',
}

interface SetupTargetDefinition {
  readonly title: string
  readonly configRelativePath: string
  readonly configRoot: SetupRootKind
  readonly format: ConfigurationFormat
  readonly skillRelativePath: string
  readonly command: SetupCommand
  readonly server: SetupServer
}

interface SetupServer {
  readonly table: SetupServerTable
  readonly transport: Option.Option<'http'>
}

enum SetupServerTable {
  Jsonc = 'mcpServers',
  Toml = 'mcp_servers',
}

/** @anchor frontend-setup-targets */
export enum SetupTargetId {
  Codex = 'codex',
  ClaudeCode = 'claudeCode',
  Cursor = 'cursor',
}

export enum SetupCardId {
  Codex = 'codex',
  ClaudeCode = 'claudeCode',
  Cursor = 'cursor',
  WorkspaceFiles = 'workspaceFiles',
  Pi = 'pi',
}
export enum SetupStatus {
  Pending = 'pending',
  Checking = 'checking',
  Ready = 'ready',
  Blocked = 'blocked',
  Applying = 'applying',
}

/** @anchor frontend-setup-targets */
export interface SetupCard {
  readonly id: SetupCardId
  readonly title: string
  readonly status: SetupStatus
  readonly detail: string
  readonly canApply: boolean
}

/** @anchor frontend-setup-targets */
export interface SetupTarget extends Omit<SetupTargetDefinition, 'server'> {
  readonly id: SetupTargetId
  readonly endpoint: string
  readonly fields: readonly ConfigurationField[]
}

/** @anchor frontend-setup-targets */
export class SetupTargets {
  private static readonly codexSkillRelativePath: string = '.agents/skills/quillkit'
  private static readonly endpointSchema: z.ZodType<string> = z
    .url()
    .pipe(
      z
        .string()
        .refine(
          (value: string): boolean => ['http:', 'https:'].includes(new URL(value).protocol),
          'MCP 地址须使用 HTTP 或 HTTPS',
        ),
    )
  private static readonly servers: z.ZodType = z.record(z.string(), z.looseObject({}))
  private static readonly jsoncDocument: z.ZodType = z.looseObject({
    mcpServers: SetupTargets.servers.optional(),
  })
  private static readonly tomlDocument: z.ZodType = z.looseObject({
    mcp_servers: SetupTargets.servers.optional(),
  })
  private static readonly httpServer: z.ZodType = z.strictObject({
    url: SetupTargets.endpointSchema,
  })
  private static readonly plannedDocuments: ReadonlyMap<SetupTargetId, z.ZodType> = new Map<
    SetupTargetId,
    z.ZodType
  >([
    [
      SetupTargetId.ClaudeCode,
      z.looseObject({
        mcpServers: z.looseObject({
          quillkit: z.strictObject({
            type: z.literal('http'),
            url: SetupTargets.endpointSchema,
          }),
        }),
      }),
    ],
    [
      SetupTargetId.Codex,
      z.looseObject({ mcp_servers: z.looseObject({ quillkit: SetupTargets.httpServer }) }),
    ],
    [
      SetupTargetId.Cursor,
      z.looseObject({ mcpServers: z.looseObject({ quillkit: SetupTargets.httpServer }) }),
    ],
  ])

  private static readonly definitions: ReadonlyMap<SetupTargetId, SetupTargetDefinition> = new Map([
    [
      SetupTargetId.ClaudeCode,
      {
        title: 'Claude Code',
        configRelativePath: '.mcp.json',
        configRoot: SetupRootKind.Workspace,
        format: ConfigurationFormat.Jsonc,
        skillRelativePath: '.claude/skills/quillkit',
        command: SetupCommand.Claude,
        server: { table: SetupServerTable.Jsonc, transport: Option.some('http') },
      },
    ],
    [
      SetupTargetId.Codex,
      {
        title: 'Codex',
        configRelativePath: '.codex/config.toml',
        configRoot: SetupRootKind.Home,
        format: ConfigurationFormat.Toml,
        skillRelativePath: SetupTargets.codexSkillRelativePath,
        command: SetupCommand.Codex,
        server: { table: SetupServerTable.Toml, transport: Option.none() },
      },
    ],
    [
      SetupTargetId.Cursor,
      {
        title: 'Cursor',
        configRelativePath: '.cursor/mcp.json',
        configRoot: SetupRootKind.Workspace,
        format: ConfigurationFormat.Jsonc,
        skillRelativePath: '.cursor/skills/quillkit',
        command: SetupCommand.File,
        server: { table: SetupServerTable.Jsonc, transport: Option.none() },
      },
    ],
  ])

  public static readonly idSchema: z.ZodType<SetupTargetId> = z.enum(SetupTargetId)

  public static readonly cardIdSchema: z.ZodType<SetupCardId> = z.enum(SetupCardId, {
    error: '不支持的一键配置目标',
  })

  private static readonly cardTitles: readonly Pick<SetupCard, 'id' | 'title'>[] = [
    { id: SetupCardId.WorkspaceFiles, title: '工作区配置' },
    { id: SetupCardId.Pi, title: 'Pi 配置' },
    ...Array.from(
      SetupTargets.definitions,
      ([id, definition]: [SetupTargetId, SetupTargetDefinition]): Pick<
        SetupCard,
        'id' | 'title'
      > => ({
        id: SetupTargets.cardIdSchema.parse(id),
        title: definition.title,
      }),
    ),
  ]
  public static readonly cards: readonly SetupCard[] = SetupTargets.cardTitles.map(
    (card: Pick<SetupCard, 'id' | 'title'>): SetupCard => ({
      ...card,
      status: SetupStatus.Checking,
      detail: '等待工程就绪',
      canApply: false,
    }),
  )

  private constructor() {}

  /** @anchor frontend-setup-targets */
  public static validateConfiguration(
    target: SetupTarget,
    previous: Option.Option<string>,
    next: string,
  ): void {
    SetupTargets.endpointSchema.parse(target.endpoint)
    const definition: SetupTargetDefinition = Option.getOrThrow(
      Option.fromUndefinedOr(SetupTargets.definitions.get(target.id)),
    )
    const toml: boolean = definition.format === ConfigurationFormat.Toml
    if (Option.isSome(previous) && previous.value !== '') {
      if (toml) SetupTargets.tomlDocument.parse(parseToml(previous.value))
      else SetupTargets.jsoncDocument.parse(parseJsonc(previous.value))
    }
    const schema: z.ZodType = Option.getOrThrow(
      Option.fromUndefinedOr(SetupTargets.plannedDocuments.get(target.id)),
    )
    schema.parse(toml ? parseToml(next) : parseJsonc(next))
  }

  /** @anchor frontend-setup-targets */
  public static forEndpoint(endpoint: string): readonly SetupTarget[] {
    return Array.from(SetupTargets.definitions.keys(), (id: SetupTargetId): SetupTarget =>
      SetupTargets.forTarget(id, endpoint),
    )
  }

  public static forTarget(id: SetupTargetId, endpoint: string): SetupTarget {
    const { server, ...definition }: SetupTargetDefinition = Option.getOrThrow(
      Option.fromUndefinedOr(SetupTargets.definitions.get(id)),
    )
    const value: ConfigurationField['value'] = Option.isSome(server.transport)
      ? { type: server.transport.value, url: endpoint }
      : { url: endpoint }
    return {
      ...definition,
      id,
      endpoint,
      fields: [{ segments: [server.table, 'quillkit'], value }],
    }
  }
}
