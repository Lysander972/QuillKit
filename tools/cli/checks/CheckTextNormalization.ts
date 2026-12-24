import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { WorkspaceFiles } from '@lilysandros/requirements-trace/WorkspaceFiles'
import type { ArchitectureDeclarations } from '@lilysandros/requirements-trace/ArchitectureRules'
import type { ReadonlyDeep } from 'type-fest'
import { BomPolicy, FileText } from '../../../src/toolkit/foundation/text/FileText.ts'
import {
  TextNormalization,
  TextPolicy,
  type TextFormatIssue,
} from '../../../src/toolkit/foundation/text/TextNormalization.ts'
import { Option } from 'effect'

/** @anchor text-convergence */
export interface TextViolation {
  relativePath: string
  line: number
  detail: string
}

interface TextInspection {
  readonly violations: readonly TextViolation[]
  readonly repair: Option.Option<string>
}

/** @anchor text-convergence */
export class CheckTextNormalization {
  private static readonly nul: number = 0x00

  private constructor() {}

  /** @anchor text-convergence */
  public static scope(model: ReadonlyDeep<ArchitectureDeclarations>): readonly string[] {
    return WorkspaceFiles.scope(model)
      .filter(
        (element: ReadonlyDeep<ArchitectureDeclarations>['elements'][number]): boolean =>
          element.kind !== 'document' && !element.textExempt,
      )
      .flatMap(
        (element: ReadonlyDeep<ArchitectureDeclarations>['elements'][number]): readonly string[] =>
          element.files,
      )
  }

  /** @anchor text-convergence */
  public static inspect(relativePath: string, content: Buffer): TextInspection {
    if (content.includes(CheckTextNormalization.nul) && !FileText.isTextFile(relativePath))
      return { violations: [], repair: Option.none() }
    let text: string
    try {
      text = FileText.decode(content, BomPolicy.Preserve)
    } catch {
      return CheckTextNormalization.invalidEncoding(relativePath)
    }
    const analysis: ReturnType<typeof TextNormalization.analyze> = TextNormalization.analyze(
      text,
      TextPolicy.Repository,
    )
    return {
      violations: analysis.issues.map((issue: TextFormatIssue): TextViolation => ({
        relativePath,
        line: issue.line,
        detail: issue.detail,
      })),
      repair: analysis.text === text ? Option.none() : Option.some(analysis.text),
    }
  }

  private static invalidEncoding(relativePath: string): TextInspection {
    return {
      violations: [{ relativePath, line: 1, detail: '文件不是有效 UTF-8 文本' }],
      repair: Option.none(),
    }
  }

  /**
   * @anchor text-convergence
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<string, object>} 文本编码失败。
   */
  public static run(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    files: readonly string[],
    write: boolean,
  ): number {
    const declarations: readonly string[] = CheckTextNormalization.scope(model)
    const relativePaths: readonly string[] = WorkspaceFiles.select(declarations, files)
    const violations: TextViolation[] = []
    for (const relativePath of relativePaths) {
      const fullPath: string = join(repositoryFullPath, relativePath)
      const bytes: Buffer = readFileSync(fullPath)
      const result: TextInspection = CheckTextNormalization.inspect(relativePath, bytes)
      if (write && Option.isSome(result.repair))
        writeFileSync(fullPath, FileText.encode(result.repair.value))
      else violations.push(...result.violations)
    }
    for (const violation of violations) {
      process.stderr.write(
        `${violation.relativePath}:${String(violation.line)}: ${violation.detail}\n`,
      )
    }
    return violations.length === 0 ? 0 : 1
  }
}
