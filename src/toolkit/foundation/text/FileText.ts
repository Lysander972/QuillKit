import { Option } from 'effect'
import { Failure } from '../failures/Failure.ts'
import { TextNormalization, TextPolicy, type TextFormatIssue } from './TextNormalization.ts'

export enum BomPolicy {
  Strip,
  Preserve,
}

/** @anchor text-convergence */
export class FileText {
  private static readonly artifacts: ReadonlySet<string> = new Set(['.code', '.ts', '.tsx'])
  private static readonly textExtensions: ReadonlySet<string> = new Set([
    ...FileText.artifacts,
    '.html',
    '.js',
    '.json',
    '.jsonc',
    '.code-workspace',
    '.guid',
    '.xml',
    '.css',
    '.txt',
    '.md',
    '.hjson',
    '.jsx',
    '.mjs',
    '.cjs',
    '.svg',
    '.yaml',
    '.yml',
    '.toml',
    '.rst',
    '.ini',
    '.csv',
    '.atlas',
    '.tsv',
  ])

  private constructor() {}

  public static policy(relativePath: string): TextPolicy {
    return FileText.artifacts.has(FileText.extension(relativePath))
      ? TextPolicy.Artifact
      : TextPolicy.Workspace
  }

  public static isTextFile(relativePath: string): boolean {
    return FileText.textExtensions.has(FileText.extension(relativePath))
  }

  private static extension(relativePath: string): string {
    const dot: number = relativePath.lastIndexOf('.')
    return dot > relativePath.lastIndexOf('/') ? relativePath.slice(dot) : ''
  }

  public static decode(bytes: Uint8Array, bom: BomPolicy = BomPolicy.Strip): string {
    const text: string = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
    return bom === BomPolicy.Strip ? TextNormalization.withoutBom(text) : text
  }

  /** @throws {Failure<string, object>} 文本包含未配对的 UTF-16 代理字符。 */
  public static encode(text: string, bom: BomPolicy = BomPolicy.Strip): Uint8Array {
    if (!text.isWellFormed()) throw new Failure('file-text', '文本含未配对的 UTF-16 代理字符', {})
    return new TextEncoder().encode(
      bom === BomPolicy.Strip ? TextNormalization.withoutBom(text) : text,
    )
  }

  /** @throws {Failure<string, object>} 文件文本不符合对应格式策略。 */
  public static require(text: string, relativePath: string): void {
    const formatIssue: Option.Option<TextFormatIssue> = Option.fromUndefinedOr(
      TextNormalization.analyze(text, FileText.policy(relativePath)).issues[0],
    )
    if (Option.isSome(formatIssue))
      throw new Failure('file-text', formatIssue.value.detail + ': ' + relativePath, {
        relativePath,
        line: formatIssue.value.line,
      })
  }

  /** @throws {Failure<string, object>} 文件文本不符合对应格式策略。 */
  public static requireFile(bytes: Uint8Array, relativePath: string): void {
    if (FileText.isTextFile(relativePath))
      FileText.require(FileText.decode(bytes, BomPolicy.Preserve), relativePath)
  }
}
