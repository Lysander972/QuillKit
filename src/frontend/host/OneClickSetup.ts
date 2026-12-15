import { mkdir, readdir, readFile, rm } from 'node:fs/promises'
import type { Dirent } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { Option } from 'effect'
import writeFileAtomic from 'write-file-atomic'
import { execa } from 'execa'
import { z } from 'zod'
import { Failure, WorkspaceFailure } from '@quillkit/host/failures'
import { TextNormalization } from '@quillkit/host/text-normalization'
import { ConfigurationEditor, ConfigurationFile } from './ConfigurationEditor.ts'
import type { ConfigurationPlan } from './ConfigurationEditor.ts'
import { SetupTargets, SetupCommand } from '../host_client/SetupTargets.ts'
import {
  type SetupCard,
  SetupCardId,
  type SetupTarget,
  SetupRootKind,
} from '../host_client/SetupTargets.ts'
import {
  type ConfigurationField,
  ConfigurationFormat,
  SetupStatus,
} from '../host_client/SetupTargets.ts'

/** @anchor frontend-setup */
export interface SetupRoots {
  readonly workspaceFullPath: string
  readonly homeFullPath: string
  readonly skillSourceFullPath: string
  readonly guideSourceFullPath: string
}

/** @anchor frontend-setup */
export interface SkillFile {
  readonly relativePath: string
  readonly contents: Buffer
}

/** @anchor frontend-setup */
export interface SetupPlan {
  readonly target: SetupTarget
  readonly configuration: ConfigurationPlan
  readonly skill: SkillInstallPlan
}

interface SkillInstallPlan {
  readonly destinationFullPath: string
  readonly files: readonly SkillFile[]
  readonly obsolete: readonly string[]
}

interface PiPackageSource {
  readonly source: string
}

interface PiPackageEntry {
  readonly source: string
  readonly value: ConfigurationField['value']
}

interface PiSettings {
  readonly packages: readonly PiPackageEntry[]
}

/**
 * @anchor frontend-setup
 */
export class OneClickSetup {
  private static readonly ignoreEntries: readonly string[] = [
    'temp/*',
    '!temp/quillkit/',
    '!temp/quillkit/**',
    'temp/quillkit/views/**/*.draft',
    '.claude/',
    '.cursor/',
    '.gemini/',
    '.codex/',
    '.factory/',
    '.clinerules/',
    '.kilo/',
    '.crush/',
    '.vscode/',
    'trae/',
    'opencode.json',
  ]
  private static readonly textAttribute: string = '* text=auto'
  private static readonly lfAttribute: string = '* eol=lf'
  private static readonly piPackageSource: z.ZodType<PiPackageSource> = z.looseObject({
    source: z.string(),
  })
  private static readonly piSettings: z.ZodType<PiSettings> = z.object({
    packages: z
      .array(
        z.union([
          z.string().transform((source: string): PiPackageEntry => ({ source, value: source })),
          OneClickSetup.piPackageSource.transform((value: PiPackageSource): PiPackageEntry => ({
            source: value.source,
            value: z.json().parse(value),
          })),
        ]),
      )
      .default([]),
  })
  private readonly roots: SetupRoots

  /** @anchor frontend-setup */
  public constructor(roots: SetupRoots) {
    this.roots = roots
  }

  /**
   * @anchor frontend-setup
   * @throws {Failure<string, object>} 配置格式或托管字段无效。
   */
  public async plan(target: SetupTarget): Promise<SetupPlan> {
    const rootFullPath: string = this.root(target.configRoot)
    const fileFullPath: string = join(rootFullPath, target.configRelativePath)
    const previous: Option.Option<string> = await OneClickSetup.readText(fileFullPath)
    const configuration: ConfigurationPlan = ConfigurationEditor.plan(
      fileFullPath,
      target.format,
      previous,
      target.fields,
    )
    SetupTargets.validateConfiguration(target, previous, configuration.next)
    const skill: SkillInstallPlan = await this.planSkill(
      join(this.roots.homeFullPath, target.skillRelativePath),
    )
    return { target, configuration, skill }
  }

  public async inspect(endpoint: string): Promise<readonly SetupCard[]> {
    return Promise.all(
      SetupTargets.cards.map(async (card: SetupCard): Promise<SetupCard> => {
        try {
          const files: readonly string[] = await this.pendingFiles(card.id, endpoint)
          const pending: boolean = files.length > 0
          return {
            ...card,
            status: pending ? SetupStatus.Pending : SetupStatus.Ready,
            detail: pending ? '需要写入：' + files.join('、') : '配置已就绪',
            canApply: pending,
          }
        } catch (cause: unknown) {
          if (cause instanceof Error) {
            return {
              ...card,
              status: SetupStatus.Blocked,
              detail: cause.message,
            }
          } else {
            throw cause
          }
        }
      }),
    )
  }

  /**
   * @anchor frontend-setup
   * @throws {Failure<"frontend-setup", {}>} 未检测到目标 CLI 命令。
   * @throws {Failure<string, object>} 配置规划或校验失败。
   */
  private async pendingFiles(id: SetupCardId, endpoint: string): Promise<readonly string[]> {
    if (id === SetupCardId.WorkspaceFiles) {
      return (await this.workspaceFiles())
        .filter((plan: ConfigurationPlan): boolean => plan.changed)
        .map((plan: ConfigurationPlan): string =>
          relative(this.roots.workspaceFullPath, plan.fileFullPath),
        )
    }
    if (id === SetupCardId.Pi) return (await this.piPlan()).changed ? ['.pi/settings.json'] : []
    const plan: SetupPlan = await this.plan(
      SetupTargets.forTarget(SetupTargets.idSchema.parse(id), endpoint),
    )
    if (plan.target.command !== SetupCommand.File) {
      const command: string = plan.target.command
      const failed: boolean = (
        await execa(process.platform === 'win32' ? 'where.exe' : 'which', [command], {
          cwd: this.roots.workspaceFullPath,
          timeout: 3000,
          windowsHide: true,
          reject: false,
        })
      ).failed
      if (failed) throw new Failure('frontend-setup', '未检测到 ' + command + ' 命令', {})
    }
    return [
      ...(plan.configuration.changed ? [plan.target.configRelativePath] : []),
      ...(plan.skill.files.length > 0 || plan.skill.obsolete.length > 0 ? ['Skill'] : []),
    ]
  }

  /**
   * @anchor frontend-setup
   * @throws {Failure<string, object>} 配置规划或写入失败。
   */
  public async applyCard(id: SetupCardId, endpoint: string): Promise<void> {
    if (id === SetupCardId.WorkspaceFiles) {
      for (const plan of await this.workspaceFiles()) await ConfigurationFile.apply(plan)
      return
    }
    if (id === SetupCardId.Pi) {
      await ConfigurationFile.apply(await this.piPlan())
      return
    }
    await this.apply(
      await this.plan(SetupTargets.forTarget(SetupTargets.idSchema.parse(id), endpoint)),
    )
  }

  /**
   * @anchor frontend-setup
   * @fallback 已规划但未变化的配置无需重复调用外部 CLI。
   * @throws {Failure<string, object>} 配置写入失败。
   */
  public async apply(plan: SetupPlan): Promise<void> {
    await OneClickSetup.installSkill(plan.skill)
    if (!plan.configuration.changed) return
    switch (plan.target.command) {
      case SetupCommand.Claude:
        await execa(
          'claude',
          [
            'mcp',
            'add',
            '--transport',
            'http',
            '--scope',
            'project',
            'quillkit',
            plan.target.endpoint,
          ],
          { cwd: this.roots.workspaceFullPath, timeout: 10000, windowsHide: true },
        )
        break
      case SetupCommand.Codex:
        await execa('codex', ['mcp', 'add', 'quillkit', '--url', plan.target.endpoint], {
          cwd: this.roots.workspaceFullPath,
          timeout: 10000,
          windowsHide: true,
        })
        break
      case SetupCommand.File:
        await ConfigurationFile.apply(plan.configuration)
    }
  }

  /** @anchor frontend-setup */
  private root(kind: SetupRootKind): string {
    switch (kind) {
      case SetupRootKind.Workspace:
        return this.roots.workspaceFullPath
      case SetupRootKind.Home:
        return this.roots.homeFullPath
    }
  }

  private async workspaceFiles(): Promise<readonly ConfigurationPlan[]> {
    const source: string = TextNormalization.lf(
      await readFile(this.roots.guideSourceFullPath, 'utf8'),
    )
    const guide: string = source.endsWith('\n') ? source.slice(0, -1) : source
    return Promise.all([
      this.workspaceFile('AGENTS.md', (text: string): string => OneClickSetup.guide(text, guide)),
      this.workspaceFile('.gitignore', OneClickSetup.gitignore),
      this.workspaceFile('.gitattributes', (text: string): string => {
        const lines: string[] = text
          .split('\n')
          .filter(
            (line: string): boolean =>
              line !== OneClickSetup.textAttribute && line !== OneClickSetup.lfAttribute,
          )
        return OneClickSetup.withRules(
          [OneClickSetup.textAttribute, ...lines],
          [OneClickSetup.lfAttribute],
        )
      }),
    ])
  }

  private async workspaceFile(
    relativePath: string,
    update: (text: string) => string,
  ): Promise<ConfigurationPlan> {
    const fileFullPath: string = join(this.roots.workspaceFullPath, relativePath)
    const previous: Option.Option<string> = await OneClickSetup.readText(fileFullPath)
    const text: string = Option.getOrElse(previous, (): string => '')
    const next: string = update(TextNormalization.lf(TextNormalization.withoutBom(text)))
    return { fileFullPath, previous, next, changed: next !== text }
  }

  private static gitignore(this: void, text: string): string {
    const replaced: ReadonlySet<string> = new Set([
      ...OneClickSetup.ignoreEntries,
      'temp',
      'temp/',
      'temp/quillkit/mcp.log',
    ])
    const retained: string[] = text
      .split('\n')
      .filter((line: string): boolean => !replaced.has(line))
    return OneClickSetup.withRules(retained, OneClickSetup.ignoreEntries)
  }

  private static withRules(lines: readonly string[], rules: readonly string[]): string {
    const last: number = lines.findLastIndex((line: string): boolean => line !== '')
    return [...lines.slice(0, last + 1), ...rules, ''].join('\n')
  }

  private static async readText(fileFullPath: string): Promise<Option.Option<string>> {
    return Option.map(await ConfigurationFile.read(fileFullPath), (bytes: Buffer): string =>
      bytes.toString('utf8'),
    )
  }

  private static guide(text: string, guide: string): string {
    const top: string = '<!-- quillkit: 以下是QuillKit 文档 -->'
    const bottom: string = '<!-- quillkit: 以上是QuillKit 文档 -->'
    const lines: string[] = text.split('\n')
    const start: number = lines.indexOf(top)
    const end: number = lines.indexOf(bottom, start + 1)
    if (start < 0 && end < 0) {
      return text === ''
        ? guide + '\n'
        : text + (text.endsWith('\n') ? '\n' : '\n\n') + guide + '\n'
    }
    const prefix: string[] = start < 0 ? [] : lines.slice(0, start)
    const suffix: string[] = end < 0 ? [''] : lines.slice(end + 1)
    return [...prefix, guide, ...suffix].join('\n')
  }

  private async planSkill(destinationFullPath: string): Promise<SkillInstallPlan> {
    const declaration: readonly SkillFile[] = await this.skillFiles('')
    const expectedFiles: ReadonlySet<string> = new Set(
      declaration.map((file: SkillFile): string => file.relativePath),
    )
    const expectedDirectories: Set<string> = new Set()
    for (const file of declaration)
      for (
        let directory: string = dirname(file.relativePath);
        directory !== '.';
        directory = dirname(directory)
      )
        expectedDirectories.add(directory.replaceAll('\\', '/'))
    const existingFiles: Set<string> = new Set()
    const obsolete: string[] = []
    await OneClickSetup.skillInventory(
      destinationFullPath,
      '',
      expectedFiles,
      expectedDirectories,
      (relativePath: string): void => {
        existingFiles.add(relativePath)
      },
      (relativePath: string): void => {
        obsolete.push(relativePath)
      },
    )
    const files: (readonly SkillFile[])[] = await Promise.all(
      declaration.map(async (file: SkillFile): Promise<readonly SkillFile[]> =>
        existingFiles.has(file.relativePath) &&
        (await readFile(join(destinationFullPath, file.relativePath))).equals(file.contents)
          ? []
          : [file],
      ),
    )
    return { destinationFullPath, files: files.flat(), obsolete }
  }

  private static async installSkill(plan: SkillInstallPlan): Promise<void> {
    await Promise.all(
      plan.obsolete.map((relativePath: string): Promise<void> =>
        rm(join(plan.destinationFullPath, relativePath), { recursive: true }),
      ),
    )
    await Promise.all(
      plan.files.map(async (file: SkillFile): Promise<void> => {
        const fileFullPath: string = join(plan.destinationFullPath, file.relativePath)
        await mkdir(dirname(fileFullPath), { recursive: true })
        await writeFileAtomic(fileFullPath, file.contents)
      }),
    )
  }

  /** @fallback 专用目标目录首次安装时尚不存在。 */
  private static async skillInventory(
    destinationFullPath: string,
    directoryRelativePath: string,
    expectedFiles: ReadonlySet<string>,
    expectedDirectories: ReadonlySet<string>,
    registerExisting: (relativePath: string) => void,
    registerObsolete: (relativePath: string) => void,
  ): Promise<void> {
    let entries: Dirent[]
    try {
      entries = await readdir(join(destinationFullPath, directoryRelativePath), {
        withFileTypes: true,
      })
    } catch (error: unknown) {
      if (directoryRelativePath === '' && WorkspaceFailure.isMissingFile(error)) return
      throw error
    }
    await Promise.all(
      entries.map(async (entry: Dirent): Promise<void> => {
        const relativePath: string =
          directoryRelativePath === '' ? entry.name : directoryRelativePath + '/' + entry.name
        if (entry.isDirectory() && expectedDirectories.has(relativePath))
          await OneClickSetup.skillInventory(
            destinationFullPath,
            relativePath,
            expectedFiles,
            expectedDirectories,
            registerExisting,
            registerObsolete,
          )
        else if (entry.isFile() && expectedFiles.has(relativePath)) registerExisting(relativePath)
        else registerObsolete(relativePath)
      }),
    )
  }

  /**
   * @anchor frontend-setup
   * @not-escape “@” 是 Pi npm 包来源的版本分隔符。
   * @throws {Failure<string, object>} 配置格式或托管字段无效。
   */
  private async piPlan(): Promise<ConfigurationPlan> {
    const source: string = 'npm:quillkit-pi'
    const fileFullPath: string = join(this.roots.workspaceFullPath, '.pi/settings.json')
    const previous: Option.Option<string> = await OneClickSetup.readText(fileFullPath)
    const { packages }: PiSettings = Option.isSome(previous)
      ? OneClickSetup.piSettings.parse(JSON.parse(previous.value))
      : { packages: [] }
    const registered: boolean = packages.some(
      (entry: PiPackageEntry): boolean =>
        entry.source === source || entry.source.startsWith(source + '@'),
    )
    if (registered)
      return { fileFullPath, previous, next: Option.getOrThrow(previous), changed: false }
    return ConfigurationEditor.plan(fileFullPath, ConfigurationFormat.Jsonc, previous, [
      {
        segments: ['packages'],
        value: [
          ...packages.map((entry: PiPackageEntry): ConfigurationField['value'] => entry.value),
          source,
        ],
      },
    ])
  }

  /**
   * @anchor frontend-setup
   * @fallback 根目录白名单之外的文档不属于 QuillKit 技能内容。
   */
  private async skillFiles(directoryRelativePath: string): Promise<readonly SkillFile[]> {
    const entries: Dirent[] = await readdir(
      join(this.roots.skillSourceFullPath, directoryRelativePath),
      { withFileTypes: true },
    )
    const files: (readonly SkillFile[])[] = await Promise.all(
      entries
        .filter(
          (entry: Dirent): boolean =>
            directoryRelativePath !== '' ||
            ['SKILL.md', 'LICENSE', 'references', 'assets', 'agents'].includes(entry.name),
        )
        .map(async (entry: Dirent): Promise<readonly SkillFile[]> => {
          const relativePath: string =
            directoryRelativePath === '' ? entry.name : directoryRelativePath + '/' + entry.name
          const sourceFullPath: string = join(this.roots.skillSourceFullPath, relativePath)
          if (entry.isDirectory()) return this.skillFiles(relativePath)
          if (entry.isFile()) return [{ relativePath, contents: await readFile(sourceFullPath) }]
          return []
        }),
    )
    return files.flat()
  }
}
