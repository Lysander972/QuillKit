import { mkdir, mkdtempDisposable } from 'node:fs/promises'
import { join, resolve } from 'node:path'

export class RuntimeWorkspace {
  private constructor() {}

  public static async create(
    scenario: string,
  ): Promise<Awaited<ReturnType<typeof mkdtempDisposable>>> {
    const testsFullPath: string = resolve('_build/tests')
    await mkdir(testsFullPath, { recursive: true })
    return mkdtempDisposable(join(testsFullPath, 'bdd-runtime-' + scenario + '-'))
  }
}
