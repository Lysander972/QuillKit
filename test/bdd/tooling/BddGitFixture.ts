import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { Git } from '@lilysandros/requirements-trace/Git'

export class BddGitFixture {
  private constructor() {}

  public static create(
    sources: ReadonlyMap<string, string>,
  ): ReturnType<typeof mkdtempDisposableSync> {
    mkdirSync(resolve('_build/tests'), { recursive: true })
    const fixture: ReturnType<typeof mkdtempDisposableSync> = mkdtempDisposableSync(
      resolve('_build/tests/bdd-git-'),
    )
    try {
      Git.run(fixture.path, ['init', '--quiet'], false)
      Git.run(fixture.path, ['config', 'core.autocrlf', 'false'], false)
      for (const [relativePath, source] of sources) {
        const fileFullPath: string = join(fixture.path, relativePath)
        mkdirSync(dirname(fileFullPath), { recursive: true })
        writeFileSync(fileFullPath, source, 'utf8')
      }
      Git.run(fixture.path, ['add', '--', ...sources.keys()], false)
      return fixture
    } catch (cause: unknown) {
      fixture.remove()
      throw cause
    }
  }
}
