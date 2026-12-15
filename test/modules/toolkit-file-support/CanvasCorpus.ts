import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { cp, mkdir, mkdtempDisposable } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { Option } from 'effect'
import { BescriptEscapes } from '../../../src/toolkit/script/language/format/vocabulary/BescriptEscapes.ts'
import { BescriptVocabulary } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'

export enum InlineCanvasFormat {
  Base64 = 'base64',
  Hjson = 'hjson',
}

/** @anchor canvas-convert */
export interface InlineCanvasFixture {
  readonly relativePath: string
  readonly occurrence: number
  readonly format: InlineCanvasFormat
  readonly text: string
}

/** @anchor canvas-convert */
export interface BinaryCanvasFixture {
  readonly relativePath: string
  readonly bytes: Uint8Array
}

/** @anchor canvas-convert */
export class CanvasCorpusFixtures {
  private static readonly fileCache: Map<string, readonly string[]> = new Map()
  private static readonly binaryCache: Map<string, readonly BinaryCanvasFixture[]> = new Map()
  private static readonly inlineCache: Map<string, readonly InlineCanvasFixture[]> = new Map()

  private constructor() {}

  public static async copyProject(
    projectFullPath: string,
  ): Promise<Awaited<ReturnType<typeof mkdtempDisposable>>> {
    const testsFullPath: string = resolve('_build/tests')
    await mkdir(testsFullPath, { recursive: true })
    const workspace: Awaited<ReturnType<typeof mkdtempDisposable>> = await mkdtempDisposable(
      join(testsFullPath, 'canvas-corpus-'),
    )
    try {
      await cp(projectFullPath, workspace.path, { recursive: true })
      return workspace
    } catch (cause: unknown) {
      await workspace.remove()
      throw cause
    }
  }
  /** @anchor canvas-convert */
  public static binaryCanvasFixtures(): readonly BinaryCanvasFixture[] {
    // @non-manual-path 测试语料固定根目录
    const projectsRoot: string = join(process.cwd(), 'test', 'data', 'projects')
    const cached: Option.Option<readonly BinaryCanvasFixture[]> = Option.fromUndefinedOr(
      this.binaryCache.get(projectsRoot),
    )
    if (Option.isSome(cached)) return cached.value
    const fixtures: BinaryCanvasFixture[] = []
    for (const fullPath of CanvasCorpusFixtures.files(projectsRoot, '.canvas')) {
      fixtures.push({
        relativePath: relative(process.cwd(), fullPath).replaceAll('\\', '/'),
        bytes: Uint8Array.from(readFileSync(fullPath)),
      })
    }
    assert.ok(fixtures.length > 0, '独立 Canvas 语料不能为空')
    const result: readonly BinaryCanvasFixture[] = Object.freeze(fixtures)
    this.binaryCache.set(projectsRoot, result)
    return result
  }
  /**
   * @anchor canvas-convert
   * @throws {Failure<"canvas-corpus-hjson", { relativePath: string; }>} 内联 Hjson 缺少结束标记。
   */
  private static inlineSourceFixtures(
    source: string,
    relativePath: string,
  ): readonly InlineCanvasFixture[] {
    const fixtures: InlineCanvasFixture[] = []
    let occurrence: number = 0
    let index: number = 0
    while (index < source.length) {
      const legacyStart: number = source.indexOf(BescriptVocabulary.encode('canvas:'), index)
      const hjsonStart: number = source.indexOf('==' + BescriptVocabulary.encode('hjson:'), index)
      if (legacyStart < 0 && hjsonStart < 0) break
      if (legacyStart >= 0 && (hjsonStart < 0 || legacyStart < hjsonStart)) {
        const end: number = CanvasCorpusFixtures.nextTokenEnd(source, legacyStart)
        const text: string = BescriptEscapes.decode(source.slice(legacyStart, end))
        if (text.startsWith('canvas:')) {
          occurrence += 1
          fixtures.push({ relativePath, occurrence, format: InlineCanvasFormat.Base64, text })
        }
        index = end
        continue
      }
      const end: number = source.indexOf('==)', hjsonStart)
      if (end < 0)
        throw new Failure('canvas-corpus-hjson', '内联 Hjson 缺少结束标记', { relativePath })
      const text: string = BescriptEscapes.decode(source.slice(hjsonStart, end + 2))
      occurrence += 1
      fixtures.push({
        relativePath,
        occurrence,
        format: InlineCanvasFormat.Hjson,
        text: text.replaceAll('\r\n', '\n').replaceAll('\r', '\n'),
      })
      index = end + 3
    }
    return fixtures
  }

  /**
   * @throws {Failure<"canvas-corpus-hjson", { relativePath: string; }>} 内联 Hjson 缺少结束标记。
   */
  public static inlineCanvasFixtures(): readonly InlineCanvasFixture[] {
    // @non-manual-path 测试语料固定根目录
    const projectsRoot: string = join(process.cwd(), 'test', 'data', 'projects')
    const cached: Option.Option<readonly InlineCanvasFixture[]> = Option.fromUndefinedOr(
      this.inlineCache.get(projectsRoot),
    )
    if (Option.isSome(cached)) return cached.value
    const fixtures: InlineCanvasFixture[] = []
    for (const fullPath of CanvasCorpusFixtures.files(projectsRoot, '.code')) {
      const source: string = readFileSync(fullPath, 'utf8')
      const relativePath: string = relative(process.cwd(), fullPath).replaceAll('\\', '/')
      fixtures.push(...CanvasCorpusFixtures.inlineSourceFixtures(source, relativePath))
    }
    assert.ok(fixtures.length > 0, '内联 Canvas 语料不能为空')
    const result: readonly InlineCanvasFixture[] = Object.freeze(fixtures)
    this.inlineCache.set(projectsRoot, result)
    return result
  }
  public static codeFiles(): readonly string[] {
    // @non-manual-path 测试语料固定根目录
    const projectsRoot: string = join(process.cwd(), 'test', 'data', 'projects')
    return this.files(projectsRoot, '.code')
  }
  private static nextTokenEnd(source: string, start: number): number {
    let index: number = start
    while (index < source.length) {
      const value: string = source.charAt(index)
      if (value === ')' || value === '\r' || value === '\n' || value === '\t' || value === ' ')
        return index
      index += 1
    }
    return source.length
  }
  private static files(directory: string, extension: string): readonly string[] {
    const key: string = directory + '\0' + extension
    const cached: Option.Option<readonly string[]> = Option.fromUndefinedOr(this.fileCache.get(key))
    if (Option.isSome(cached)) return cached.value
    const found: string[] = []
    for (const name of readdirSync(directory)) {
      const fullPath: string = join(directory, name)
      if (statSync(fullPath).isDirectory())
        found.push(...CanvasCorpusFixtures.files(fullPath, extension))
      else if (name.endsWith(extension)) found.push(fullPath)
    }
    const result: readonly string[] = Object.freeze(found.sort())
    this.fileCache.set(key, result)
    return result
  }
}
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
