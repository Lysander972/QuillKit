import type {} from '@quillkit/host/failures'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { CanvasPreviewBackend } from '@quillkit/host/preview-backend'
import type { CanvasKit } from 'canvaskit-wasm'
import { CanvasAssets } from './CanvasAssets.ts'
import { CanvasExample } from './CanvasExample.ts'
import { SiteFiles } from './SiteFiles.ts'
import { Option } from 'effect'

/** @anchor preview-assets */
export class PreviewAssetBuild {
  private constructor() {}

  /**
   * @anchor preview-assets
   * @throws {import('@quillkit/host/failures').Failure<string, object>} Canvas 或其资源无效。
   */
  public static async run(projectFullPath: Option.Option<string>): Promise<void> {
    if (Option.isSome(projectFullPath)) {
      const backend: CanvasKit = await CanvasPreviewBackend.initialize()
      const output: SiteFiles = new SiteFiles(resolve('_build/preview/renderer'))
      try {
        await new CanvasAssets(resolve(projectFullPath.value)).build(output, backend)
      } finally {
        output.report()
      }
      return
    }
    await writeFile('test/data/canvas-render/level-select.png', await CanvasExample.render())
  }

  static {
    PreviewAssetBuild.run(Option.fromUndefinedOr(process.argv[2])).catch((error: unknown): void => {
      console.error(error)
      process.exitCode = 1
    })
  }
}
