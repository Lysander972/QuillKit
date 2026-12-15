import { SdkMockRegistry } from '../../../src/toolkit/script/language/execution/sdk/SdkMockRegistry.ts'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { createVSIX } from '@vscode/vsce'
import { z } from 'zod'
import { SdkDocument } from '../../../src/toolkit/script/semantic/SdkDocument.ts'

interface ExtensionView {
  readonly icon: string
}
interface ExtensionLanguage {
  readonly configuration: string
}
interface ExtensionGrammar {
  readonly path: string
}
interface ExtensionViewContainers {
  readonly activitybar: readonly ExtensionView[]
}
interface ExtensionViews {
  readonly 'quillkit-sidebar': readonly ExtensionView[]
}
interface ExtensionContributions {
  readonly viewsContainers: ExtensionViewContainers
  readonly views: ExtensionViews
  readonly languages: readonly ExtensionLanguage[]
  readonly grammars: readonly ExtensionGrammar[]
}
interface ExtensionEngines {
  readonly vscode: string
}
interface ExtensionDependencies {
  readonly typescript: string
  readonly 'canvaskit-wasm': string
}
interface ExtensionManifest {
  readonly icon: string
  readonly name: string
  readonly displayName: string
  readonly description: string
  readonly publisher: string
  readonly type: string
  readonly engines: ExtensionEngines
  readonly categories: readonly string[]
  readonly activationEvents: readonly string[]
  readonly version: string
  readonly dependencies: ExtensionDependencies
  readonly contributes: ExtensionContributions
}

/** @anchor frontend-extension-package */
export class ExtensionPackage {
  private static readonly views: z.ZodType<readonly ExtensionView[]> = z.array(
    z.looseObject({ icon: z.string() }),
  )
  private static readonly manifest: z.ZodType<ExtensionManifest> = z.object({
    icon: z.string(),
    name: z.string(),
    displayName: z.string(),
    description: z.string(),
    publisher: z.string(),
    type: z.string(),
    engines: z.object({ vscode: z.string() }),
    categories: z.array(z.string()),
    activationEvents: z.array(z.string()),
    version: z.string(),
    dependencies: z.object({ typescript: z.string(), 'canvaskit-wasm': z.string() }),
    contributes: z.looseObject({
      viewsContainers: z.object({ activitybar: ExtensionPackage.views }),
      views: z.object({
        'quillkit-sidebar': ExtensionPackage.views,
      }),
      languages: z.array(z.looseObject({ configuration: z.string() })),
      grammars: z.array(z.looseObject({ path: z.string() })),
    }),
  })

  private constructor() {}

  /**
   * @anchor frontend-extension-package
   * @non-manual-path 扩展清单和发布资源的固定装配路径。
   * @throws {Failure<"extension-package", {}>} VSIX 输出必须位于仓库根 _build 目录内。
   * @throws {Failure<"sdk-document", object>} SDK 文档缺少类型、枚举或继承关系不一致。
   * @throws {Failure<"canvas-renderer-reference", { className: string; method: string; }>} 缺少渲染类或方法。
   * @throws {Failure<"conversion-basis", {}>} 平台名称映射重复。
   * @throws {Failure<"compression-table", {}>} 压缩表无效。
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} 扩展装配失败。
   */
  public static async build(
    repositoryFullPath: string,
    outputFullPath: string,
    release: boolean,
  ): Promise<void> {
    // @non-manual-path 扩展开发清单是发布清单的唯一输入。
    const manifest: z.output<typeof ExtensionPackage.manifest> = ExtensionPackage.manifest.parse(
      JSON.parse(await readFile(join(repositoryFullPath, 'src/frontend/package.json'), 'utf8')),
    )
    const buildFullPath: string = join(repositoryFullPath, '_build')
    const destinationFullPath: string = resolve(outputFullPath)
    const destinationRelativePath: string = relative(buildFullPath, destinationFullPath)
    if (
      destinationRelativePath === '..' ||
      destinationRelativePath.startsWith('..' + sep) ||
      isAbsolute(destinationRelativePath) ||
      !destinationFullPath.endsWith('.vsix')
    )
      throw new Failure('extension-package', 'VSIX 输出必须位于仓库根 _build 目录内', {})
    const stagingRootFullPath: string = join(buildFullPath, 'frontend/package')
    await mkdir(stagingRootFullPath, { recursive: true })
    const stageFullPath: string = await mkdtemp(join(stagingRootFullPath, 'stage-'))
    try {
      const { NodeBundles }: typeof import('./NodeBundles.ts') = await import('./NodeBundles.ts')
      await NodeBundles.stageCanvasFont(repositoryFullPath, stageFullPath)
      await NodeBundles.buildFrontend(repositoryFullPath, stageFullPath, release)
      const piscinaVersion: string = z
        .object({ version: z.string() })
        .parse(
          JSON.parse(
            await readFile(join(stageFullPath, 'node_modules/piscina/package.json'), 'utf8'),
          ),
        ).version
      const require: NodeJS.Require = createRequire(import.meta.url)
      const typescriptFullPath: string = dirname(require.resolve('typescript/package.json'))
      // @non-manual-path 清单中的路径原本以开发扩展目录为基准。
      const installPath: (source: string) => string = (source: string): string =>
        posix.normalize(posix.join('src/frontend', source))
      const installView: (view: ExtensionView) => ExtensionView = (
        view: ExtensionView,
      ): ExtensionView => ({
        ...view,
        icon: installPath(view.icon),
      })
      const { 'quillkit-sidebar': sidebarViews }: ExtensionViews = manifest.contributes.views
      const contributes: typeof manifest.contributes = {
        ...manifest.contributes,
        viewsContainers: {
          activitybar: manifest.contributes.viewsContainers.activitybar.map(installView),
        },
        views: {
          'quillkit-sidebar': sidebarViews.map(installView),
        },
        languages: manifest.contributes.languages.map(
          (language: (typeof manifest.contributes.languages)[number]): typeof language => ({
            ...language,
            configuration: installPath(language.configuration),
          }),
        ),
        grammars: manifest.contributes.grammars.map(
          (grammar: (typeof manifest.contributes.grammars)[number]): typeof grammar => ({
            ...grammar,
            path: installPath(grammar.path),
          }),
        ),
      }
      // @non-manual-path 创建包内固定资源目录。
      await Promise.all([
        mkdir(join(stageFullPath, 'node_modules'), { recursive: true }),
        mkdir(dirname(destinationFullPath), { recursive: true }),
      ])
      // @non-manual-path 从固定源码资源及构建入口装配独立的扩展目录。
      await Promise.all([
        writeFile(
          join(stageFullPath, 'package.json'),
          JSON.stringify(
            {
              name: manifest.name,
              displayName: manifest.displayName,
              icon: installPath(manifest.icon),
              description: manifest.description,
              publisher: manifest.publisher,
              type: manifest.type,
              engines: manifest.engines,
              categories: manifest.categories,
              activationEvents: manifest.activationEvents,
              version: manifest.version,
              main: './extension.mjs',
              files: [
                '*.mjs',
                'LICENSE',
                'node_modules/typescript/**',
                'node_modules/piscina/**',
                'node_modules/canvaskit-wasm/package.json',
                'node_modules/canvaskit-wasm/bin/canvaskit.wasm',
                'res/**',
                'skill/**',
                'ui/**',
              ],
              dependencies: { ...manifest.dependencies, piscina: piscinaVersion },
              contributes,
            },
            undefined,
            2,
          ),
        ),
        cp(join(repositoryFullPath, 'res/QuillKit'), join(stageFullPath, 'skill/QuillKit'), {
          recursive: true,
        }),
        copyFile(
          join(repositoryFullPath, 'res/QuillKit/README.md'),
          join(stageFullPath, 'README.md'),
        ),
        copyFile(join(repositoryFullPath, 'LICENSE'), join(stageFullPath, 'LICENSE')),
        cp(join(repositoryFullPath, 'res/frontend'), join(stageFullPath, 'res/frontend'), {
          recursive: true,
        }),
        copyFile(
          join(dirname(require.resolve('canvaskit-wasm/package.json')), 'LICENSE'),
          join(stageFullPath, 'res/LICENSE-CanvasKit'),
        ),
        cp(typescriptFullPath, join(stageFullPath, 'node_modules/typescript'), {
          recursive: true,
          filter: (fileFullPath: string): boolean => {
            const relativePath: string = relative(typescriptFullPath, fileFullPath)
              .split(sep)
              .join('/')
            return (
              [
                '',
                'package.json',
                'LICENSE.txt',
                'ThirdPartyNoticeText.txt',
                'lib',
                'lib/typescript.js',
                'lib/typescript.d.ts',
              ].includes(relativePath) ||
              (relativePath.startsWith('lib/lib.') && relativePath.endsWith('.d.ts'))
            )
          },
        }),
      ])
      SdkDocument.prepare(SdkMockRegistry.support)
      await createVSIX({
        cwd: stageFullPath,
        packagePath: destinationFullPath,
        allowMissingRepository: true,
        rewriteRelativeLinks: false,
        useYarn: false,
      })
    } finally {
      await rm(stageFullPath, { recursive: true })
    }
  }
}
