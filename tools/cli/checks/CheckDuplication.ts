import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import {
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, sep, toNamespacedPath } from 'node:path'
import { z } from 'zod'
import { Option } from 'effect'
import { runJscpd } from 'jscpd'
import ts from 'typescript'
import type { SpawnSyncReturns } from 'node:child_process'
import { DuplicateKnowledge } from '../../governance/coding/source/DuplicateKnowledge.ts'
import { TypeScriptSource } from '@lilysandros/requirements-trace/typescript-source'
import { Git } from '@lilysandros/requirements-trace/Git'
import { WorkspaceFiles } from '@lilysandros/requirements-trace/WorkspaceFiles'
import {
  WorkspaceTree,
  type WorkspaceTreeEntry,
} from '@lilysandros/requirements-trace/WorkspaceTree'
import type { ArchitectureDeclarations } from '@lilysandros/requirements-trace/ArchitectureRules'
import type { ReadonlyDeep } from 'type-fest'

interface CloneLocation {
  readonly name: string
  readonly start: number
}

interface CloneFinding {
  readonly firstFile: CloneLocation
  readonly secondFile: CloneLocation
  readonly isNew: boolean
  readonly kind: string
}

interface CloneReport {
  readonly duplicates: readonly CloneFinding[]
}

/** @anchor duplicate-source-gate */
export class CheckDuplication {
  private static readonly sourceRoots: readonly string[] = ['src', 'tools']

  private static readonly cloneReport: z.ZodType<CloneReport> = ((): z.ZodType<CloneReport> => {
    const location: z.ZodType<CloneLocation> = z.object({ name: z.string(), start: z.number() })
    return z.object({
      duplicates: z.array(
        z.object({
          firstFile: location,
          secondFile: location,
          isNew: z.boolean(),
          kind: z.string(),
        }),
      ),
    })
  })()

  private constructor() {}

  /**
   * @anchor duplicate-source-gate
   * @fallback 未指定比较提交时使用本地 HEAD，空 Git 历史按零基线检查。
   */
  private static reportVocabulary(
    current: ReadonlyMap<string, string>,
    previous: ReadonlyMap<string, string>,
  ): readonly string[] {
    const newFindings: string[] = []
    for (const [key, message] of current) {
      if (key.startsWith('strict:')) newFindings.push(message)
      else if (previous.has(key)) process.stdout.write(message + '\n')
      else newFindings.push(message)
    }
    for (const finding of newFindings) process.stderr.write(finding + '\n')
    if (current.size > 0)
      process.stdout.write(
        `词表重复 ${String(current.size)} 对，新增 ${String(newFindings.length)} 对\n`,
      )
    return newFindings
  }

  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", { object: string; }>} git cat-file 输出不符合 batch 协议。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", {}>} git cat-file 输出包含未消费内容。
   */
  public static run(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    files: readonly string[],
    configured: Option.Option<string> = Option.fromUndefinedOr(
      process.env.TOOLKIT_DUPLICATION_BASE,
    ),
  ): number {
    const base: Option.Option<string> = Option.isSome(configured)
      ? Option.some(
          Git.run(repositoryFullPath, [
            'rev-parse',
            '--verify',
            '--end-of-options',
            configured.value + '^{commit}',
          ]),
        )
      : Git.succeeds(repositoryFullPath, ['rev-parse', '--verify', '--quiet', 'HEAD'])
        ? Option.some('HEAD')
        : Option.none()
    const renames: ReadonlyMap<string, string> = Option.match(base, {
      onSome: (ref: string): ReadonlyMap<string, string> => Git.renames(repositoryFullPath, ref),
      onNone: (): ReadonlyMap<string, string> => new Map(),
    })
    const clones: number = CheckDuplication.scan(repositoryFullPath, files, base, renames)
    const current: ReadonlyMap<string, string> = DuplicateKnowledge.scan(
      CheckDuplication.worktreeSources(
        repositoryFullPath,
        WorkspaceFiles.implementationTypeScript(model, files).filter(CheckDuplication.isTypeScript),
      ),
    )
    const previous: ReadonlyMap<string, string> =
      current.size > 0 && Option.isSome(base)
        ? CheckDuplication.previous(model, repositoryFullPath, base.value, renames)
        : new Map()
    const newFindings: readonly string[] = CheckDuplication.reportVocabulary(current, previous)
    return clones === 0 && newFindings.length === 0 ? 0 : 1
  }

  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", {}>} git cat-file 输出包含未消费内容。
   */
  private static scan(
    repositoryFullPath: string,
    files: readonly string[],
    base: Option.Option<string>,
    renames: ReadonlyMap<string, string>,
  ): number {
    if (!files.some(CheckDuplication.isCloneSource)) return 0
    const buildFullPath: string = join(repositoryFullPath, '_build')
    mkdirSync(buildFullPath, { recursive: true })
    using reportDirectory: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
      join(buildFullPath, 'jscpd-'),
    )
    const sourceFullPath: string = join(reportDirectory.path, 'source')
    const baselineFullPath: string = join(reportDirectory.path, 'baseline.json')
    const args: readonly string[] = Option.isSome(base) ? ['--baseline', baselineFullPath] : []
    if (Option.isSome(base)) {
      const entries: readonly WorkspaceTreeEntry[] = WorkspaceTree.list(
        repositoryFullPath,
        base.value,
        CheckDuplication.sourceRoots,
      )
      const paths: ReadonlySet<string> = new Set(
        entries.flatMap((entry: WorkspaceTreeEntry): readonly string[] =>
          entry.mode.startsWith('100') && CheckDuplication.isCloneSource(entry.relativePath)
            ? [entry.relativePath]
            : [],
        ),
      )
      CheckDuplication.project(
        sourceFullPath,
        CheckDuplication.relocatedSources(
          WorkspaceTree.blobSources(repositoryFullPath, entries, Option.some(paths)),
          renames,
        ),
      )
      if (
        !CheckDuplication.runJscpd(sourceFullPath, [
          ...args,
          '--update-baseline',
          '--reporters=silent',
        ])
      )
        return 1
      rmSync(sourceFullPath, { recursive: true })
    }
    CheckDuplication.project(
      sourceFullPath,
      CheckDuplication.worktreeSources(
        repositoryFullPath,
        files.filter(CheckDuplication.isCloneSource),
      ),
    )
    if (
      !CheckDuplication.runJscpd(sourceFullPath, [
        ...args,
        '--reporters=json',
        '--output',
        reportDirectory.path,
      ])
    )
      return 1
    const report: CloneReport = CheckDuplication.cloneReport.parse(
      JSON.parse(readFileSync(join(reportDirectory.path, 'jscpd-report.json'), 'utf8')),
    )
    return CheckDuplication.reportClones(
      repositoryFullPath,
      sourceFullPath,
      base,
      report.duplicates,
    )
  }

  private static runJscpd(sourceFullPath: string, args: readonly string[]): boolean {
    const clones: SpawnSyncReturns<Buffer> = runJscpd(
      [
        '.',
        // jscpd:ignore-start — 这里的字面量是 jscpd 选项，跟业务词表只有排列相似。
        '--format=typescript',
        '--skip-comments',
        '--ignore-identifiers=consistent',
        '--ignore-literals',
        '--ignore-annotations',
        '--max-gap-lines=3',
        '--similarity=0.8',
        '--min-nodes=20',
        '--absolute',
        '--no-colors',
        '--no-tips',
        '--no-gitignore',
        // jscpd:ignore-end
        ...args,
      ],
      { cwd: sourceFullPath, env: Git.cleanEnv(), stdio: 'inherit', windowsHide: true },
    )
    const error: Option.Option<Error> = Option.fromUndefinedOr(clones.error)
    if (Option.isSome(error)) throw error.value
    if (clones.signal !== null) process.stderr.write('jscpd terminated by ' + clones.signal + '\n')
    return clones.status === 0
  }

  private static isTypeScript(this: void, relativePath: string): boolean {
    return relativePath.endsWith('.ts')
  }

  private static isCloneSource(this: void, relativePath: string): boolean {
    return (
      CheckDuplication.sourceRoots.some((root: string): boolean =>
        relativePath.startsWith(root + '/'),
      ) && CheckDuplication.isTypeScript(relativePath)
    )
  }

  /**
   * @fallback Git 未识别为改名的文件沿用所选修订的路径。
   */
  private static project(
    sourceFullPath: string,
    sources: Iterable<readonly [string, string]>,
    renames: ReadonlyMap<string, string> = new Map(),
  ): void {
    mkdirSync(sourceFullPath, { recursive: true })
    for (const [relativePath, text] of sources) {
      const source: ts.SourceFile = TypeScriptSource.parse(text, relativePath)
      const parts: string[] = []
      let offset: number = 0
      source.forEachChild(function visit(node: ts.Node): void {
        if (ts.isModuleDeclaration(node) || ts.isModuleBlock(node)) node.forEachChild(visit)
        if (ts.isImportDeclaration(node) || ts.isImportEqualsDeclaration(node)) {
          const start: number = node.getStart(source)
          parts.push(text.slice(offset, start))
          parts.push(
            Array.from(text.slice(start, node.end), (character: string): string =>
              '\r\n\u2028\u2029'.includes(character) ? character : ' '.repeat(character.length),
            ).join(''),
          )
          offset = node.end
        }
      })
      parts.push(text.slice(offset))
      // @fallback 未被 Git 识别为改名的文件保留所选修订中的路径。
      const destinationFullPath: string = join(
        sourceFullPath,
        renames.get(relativePath) ?? relativePath,
      )
      mkdirSync(dirname(destinationFullPath), { recursive: true })
      writeFileSync(destinationFullPath, parts.join(''))
    }
  }

  private static reportClones(
    repositoryFullPath: string,
    sourceFullPath: string,
    base: Option.Option<string>,
    duplicates: readonly CloneFinding[],
  ): number {
    const changed: ReadonlySet<string> = new Set(
      Option.match(base, {
        onSome: (ref: string): string[] => [
          ...Git.run(repositoryFullPath, ['diff', '--name-only', '-z', ref, '--']).split('\0'),
          ...Git.run(repositoryFullPath, [
            'ls-files',
            '--others',
            '--exclude-standard',
            '-z',
          ]).split('\0'),
        ],
        onNone: (): string[] => [],
      }),
    )
    const rootFullPath: string = toNamespacedPath(realpathSync.native(sourceFullPath))
    let added: number = 0
    for (const clone of duplicates) {
      const firstRelativePath: string = relative(rootFullPath, clone.firstFile.name)
        .split(sep)
        .join('/')
      const secondRelativePath: string = relative(rootFullPath, clone.secondFile.name)
        .split(sep)
        .join('/')
      const isNew: boolean =
        Option.isNone(base) ||
        (clone.isNew && (changed.has(firstRelativePath) || changed.has(secondRelativePath)))
      const stream: NodeJS.WriteStream = isNew ? process.stderr : process.stdout
      stream.write(
        `${isNew ? '[新增] ' : ''}${clone.kind} ${firstRelativePath}:${String(clone.firstFile.start)} ↔ ${secondRelativePath}:${String(clone.secondFile.start)}\n`,
      )
      if (isNew) added += 1
    }
    process.stdout.write(`jscpd 重复 ${String(duplicates.length)} 对，新增 ${String(added)} 对\n`)
    return added === 0 ? 0 : 1
  }

  private static *worktreeSources(
    repositoryFullPath: string,
    relativePaths: readonly string[],
  ): IterableIterator<readonly [string, string]> {
    for (const relativePath of relativePaths)
      yield [relativePath, readFileSync(join(repositoryFullPath, relativePath), 'utf8')]
  }

  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"workspace-tree", { relativePath: string; }>} index 存在未解决的冲突。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", { object: string; }>} git cat-file 输出不符合 batch 协议。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<"git", {}>} git cat-file 输出包含未消费内容。
   */
  private static previous(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    ref: string,
    renames: ReadonlyMap<string, string>,
  ): ReadonlyMap<string, string> {
    const entries: readonly WorkspaceTreeEntry[] = WorkspaceTree.list(repositoryFullPath, ref, [])
    const destinations: readonly string[] = entries.map((entry: WorkspaceTreeEntry): string =>
      CheckDuplication.relocatedPath(entry.relativePath, renames),
    )
    const implementation: ReadonlySet<string> = new Set(
      WorkspaceFiles.implementationTypeScript(model, destinations).filter(
        CheckDuplication.isTypeScript,
      ),
    )
    const paths: ReadonlySet<string> = new Set(
      entries
        .map((entry: WorkspaceTreeEntry): string => entry.relativePath)
        .filter(
          (path: string): boolean =>
            CheckDuplication.isTypeScript(path) &&
            implementation.has(CheckDuplication.relocatedPath(path, renames)),
        ),
    )
    return DuplicateKnowledge.scan(
      CheckDuplication.relocatedSources(
        WorkspaceTree.blobSources(repositoryFullPath, entries, Option.some(paths)),
        renames,
      ),
    )
  }

  /** @fallback 未重命名的 Git 路径维持原身份。 */
  private static relocatedPath(path: string, renames: ReadonlyMap<string, string>): string {
    return Option.getOrElse(Option.fromUndefinedOr(renames.get(path)), (): string => path)
  }

  private static *relocatedSources(
    sources: Iterable<readonly [string, string]>,
    renames: ReadonlyMap<string, string>,
  ): IterableIterator<readonly [string, string]> {
    for (const [path, text] of sources) yield [CheckDuplication.relocatedPath(path, renames), text]
  }
}
