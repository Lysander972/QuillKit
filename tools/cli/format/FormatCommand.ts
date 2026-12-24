import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { HostProcessRunner } from '../runtime/HostProcess.ts'
import { CheckTextNormalization } from '../checks/CheckTextNormalization.ts'
import type { ArchitectureDeclarations } from '@lilysandros/requirements-trace/ArchitectureRules'
import type { ReadonlyDeep } from 'type-fest'

interface LikeC4Binary {
  readonly likec4: string
}

interface LikeC4Manifest {
  readonly bin: LikeC4Binary
}

export class FormatCommand {
  public static readonly prettierPatterns: readonly string[] = [
    'tools/**/*.{ts,mjs}',
    'src/**/*.{ts,tsx,mjs,html}',
    'test/{*.mjs,modules/**/*.{ts,tsx}}',
    'test/bdd/**/*.ts',
    'test/support/*.ts',
    'res/**/*.json',
    'res/**/*.css',
    'src/**/*.json',
    'tools/**/*.json',
    '*.json',
    '*.mjs',
    '.github/**/*.yml',
    'pnpm-workspace.yaml',
    'res/QuillKit/agents/*.yaml',
    'README.md',
    '.github/**/*.md',
  ]

  private constructor() {}

  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').Failure<string, object>} 文本规范化失败。
   */
  public static async run(
    model: ReadonlyDeep<ArchitectureDeclarations>,
    repositoryFullPath: string,
    files: readonly string[],
    write: boolean,
  ): Promise<number> {
    if (write && CheckTextNormalization.run(model, repositoryFullPath, files, true) !== 0) return 1
    const prettier: number = await HostProcessRunner.run(
      {
        file: process.execPath,
        args: [
          fileURLToPath(import.meta.resolve('prettier/bin/prettier.cjs')),
          write ? '--write' : '--check',
          ...FormatCommand.prettierPatterns,
        ],
        windowsHide: true,
      },
      repositoryFullPath,
    )
    const manifestFullPath: string = fileURLToPath(import.meta.resolve('likec4/package.json'))
    const manifest: LikeC4Manifest = z
      .object({ bin: z.object({ likec4: z.string().min(1) }) })
      .parse(JSON.parse(readFileSync(manifestFullPath, 'utf8')))
    const likec4: number = await HostProcessRunner.run(
      {
        file: process.execPath,
        args: [
          join(dirname(manifestFullPath), manifest.bin.likec4),
          'format',
          'tools/architecture',
          ...(write ? [] : ['--check']),
        ],
        windowsHide: true,
      },
      repositoryFullPath,
    )
    const text: number = CheckTextNormalization.run(model, repositoryFullPath, files, false)
    return prettier === 0 && likec4 === 0 && text === 0 ? 0 : 1
  }
}
