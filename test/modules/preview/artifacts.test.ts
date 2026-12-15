import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { test } from 'vitest'
import { Option } from 'effect'

/** @anchor preview-browser */
export class PreviewArtifactsTest {
  private constructor() {}

  static {
    test('公开产物仅包含静态页面与站内资源', async (): Promise<void> => {
      const files: readonly string[] = await readdir('_build/preview/site', { recursive: true })
      const allowed: Readonly<Record<string, readonly string[]>> = {
        assets: ['.js', '.css', '.png', '.svg', '.ttf'],
        architecture: ['.html', '.js', '.css', '.svg', '.ico', '.txt'],
      }
      assert.ok(files.includes('index.html'))
      assert.ok(files.includes('.nojekyll'))
      const canvasRelativePath: string = Option.getOrThrow(
        Option.fromUndefinedOr(
          files.find((entry: string): boolean =>
            // eslint-disable-next-line toolkit-test-regex/usage -- 核对原生产物路径的完整命名格式，支持两种文件分隔符。
            /^assets[/\\]canvas-demo-[\w-]+\.png$/u.test(entry),
          ),
        ),
      )
      const [built, saved]: [Buffer, Buffer] = await Promise.all([
        readFile('_build/preview/site/' + canvasRelativePath),
        readFile('res/preview/canvas-demo.png'),
      ])
      assert.ok(built.equals(saved), '公开站点的 Canvas 示例 PNG 与保存图片不同')
      for (const entry of files) {
        const file: string = entry.replaceAll('\\', '/')
        if (!(await stat('_build/preview/site/' + file)).isFile()) continue
        if (['index.html', '.nojekyll', 'architecture/robots.txt'].includes(file)) continue
        const area: string = Option.getOrThrow(Option.fromNullishOr(file.split('/')[0]))
        const extensions: readonly string[] = Option.getOrThrowWith(
          Option.fromNullishOr(allowed[area]),
          (): Error => new Error('公开产物目录越界：' + file),
        )
        assert.ok(extensions.includes(extname(file)), file)
        assert.notEqual(file, 'preview/project.json')
      }
    })
  }
}
