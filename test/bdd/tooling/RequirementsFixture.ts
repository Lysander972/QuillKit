import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse, stringify, type TomlTable } from 'smol-toml'
import { z } from 'zod'
import type { AuditMode } from '@lilysandros/requirements-trace'

export class RequirementsFixture {
  private constructor() {}

  public static files(
    audit: AuditMode = 'required',
    bdd: boolean = true,
    requireAllStaged: boolean = false,
  ): ReadonlyMap<string, string> {
    // @non-manual-path 隔离工程显式选择待测模式，保留仓库工作流和评分标准。
    const project: TomlTable = parse(readFileSync('requirements/ubproject.toml', 'utf8'))
    const workflow: object = z.looseObject({}).parse(project.workflow)
    return new Map([
      [
        'requirements/ubproject.toml',
        stringify({
          ...project,
          workflow: { ...workflow, audit, bdd, require_all_staged: requireAllStaged },
        }),
      ],
      ['requirements/quality.toml', readFileSync('requirements/quality.toml', 'utf8')],
    ])
  }

  public static install(
    rootFullPath: string,
    audit: AuditMode = 'required',
    bdd: boolean = true,
    requireAllStaged: boolean = false,
  ): void {
    for (const [relativePath, content] of RequirementsFixture.files(audit, bdd, requireAllStaged))
      writeFileSync(join(rootFullPath, relativePath), content)
  }
}
