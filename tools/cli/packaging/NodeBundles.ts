import { build } from 'esbuild'
import type { BuildOptions, BuildResult, OutputFile, PluginBuild, OnLoadResult } from 'esbuild'
import CanvasKitInit, {
  type CanvasKit,
  type CanvasKitInitOptions,
  type Typeface,
} from 'canvaskit-wasm'
import { Option, Record as EffectRecord } from 'effect'
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { createRequire, findPackageJSON } from 'node:module'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rollup, type ResolveIdHook, type RollupBuild } from 'rollup'
import { minify as compress } from 'terser'
import { z } from 'zod'
import { Failure } from '../../../src/toolkit/foundation/failures/Failure.ts'
import { HostProcessRunner, PnpmLaunch } from '../runtime/HostProcess.ts'
import { CanvasKitInitialization } from '../../../src/toolkit/canvas/render/RenderContracts.ts'
import { CanvasRendererReference } from '../../../src/toolkit/workspace/delivery/presentation/views/references/CanvasRendererReference.ts'

interface PackageIdentity {
  readonly name: string
  readonly version: string
}

interface PackageRepository {
  readonly type: 'git'
  readonly url: string
}

interface PiPackageManifest extends PackageIdentity {
  readonly repository: PackageRepository
  readonly peerDependencies: Readonly<Record<string, string>>
}

interface PiRuntimeDependencies {
  readonly 'canvaskit-wasm': string
  readonly piscina: string
  readonly typescript: string
}

interface CanvasFontFailureDetails {
  readonly relativePath: string
}

interface NodeBundleOptions extends BuildOptions {
  readonly entryPoints: Readonly<Record<string, string>>
  readonly outdir: string
  readonly minify: boolean
}

interface InMemoryBuildOptions extends BuildOptions {
  readonly write: false
}

/** @anchor process-boundary */
export class NodeBundles {
  private static readonly nodeBanner: string =
    [
      "import { createRequire as createBundleRequire } from 'node:module'",
      "import { fileURLToPath as bundleFileURLToPath } from 'node:url'",
      "import { dirname as bundleDirname } from 'node:path'",
      'const require = createBundleRequire(import.meta.url)',
      'const __filename = bundleFileURLToPath(import.meta.url)',
      'const __dirname = bundleDirname(__filename)',
    ].join('; ') + ';'
  private constructor() {}

  /** @non-manual-path VSIX 和独立 Pi 包共用的固定字体资源。 */
  public static async stageCanvasFont(
    repositoryFullPath: string,
    runtimeFullPath: string,
  ): Promise<void> {
    const fontRelativePath: string = 'res/fonts/Alibaba-Puhui_Medium.ttf'
    const fontFullPath: string = join(repositoryFullPath, fontRelativePath)
    const stagedFullPath: string = join(runtimeFullPath, fontRelativePath)
    const initialize: (options: CanvasKitInitOptions) => Promise<CanvasKit> =
      CanvasKitInitialization.parse(CanvasKitInit)
    const [bytes, backend]: [Buffer, CanvasKit] = await Promise.all([
      readFile(fontFullPath),
      initialize({
        locateFile: (): string =>
          createRequire(import.meta.url).resolve('canvaskit-wasm/bin/canvaskit.wasm'),
      }),
    ])
    const typeface: Option.Option<Typeface> = Option.fromNullishOr(
      backend.Typeface.MakeTypefaceFromData(Uint8Array.from(bytes).buffer),
    )
    Option.getOrThrowWith(
      typeface,
      (): Failure<'canvas-font', CanvasFontFailureDetails> =>
        new Failure('canvas-font', 'Canvas 字体无法解码：' + fontRelativePath, {
          relativePath: fontRelativePath,
        }),
    ).delete()
    await mkdir(dirname(stagedFullPath), { recursive: true })
    await writeFile(stagedFullPath, bytes)
  }

  /**
   * @anchor process-boundary
   * @throws {Failure<"canvas-renderer-reference", { className: string; method: string; }>} 缺少渲染类或方法。
   */
  public static async buildFrontend(
    repositoryFullPath: string,
    frontendFullPath: string,
    minify: boolean,
  ): Promise<void> {
    const uiFullPath: string = join(frontendFullPath, 'ui')
    const piscinaFullPath: string = await NodeBundles.piscinaDirectory(repositoryFullPath)
    const require: NodeJS.Require = createRequire(import.meta.url)
    const canvasKitFullPath: string = join(frontendFullPath, 'node_modules/canvaskit-wasm')
    const canvasKit: PackageIdentity = z
      .object({ name: z.string(), version: z.string() })
      .parse(JSON.parse(await readFile(require.resolve('canvaskit-wasm/package.json'), 'utf8')))
    await Promise.all([
      mkdir(uiFullPath, { recursive: true }),
      mkdir(join(canvasKitFullPath, 'bin'), { recursive: true }),
    ])
    await Promise.all([
      NodeBundles.bundle(repositoryFullPath, {
        entryPoints: {
          extension: 'src/frontend/plugin/extension.ts',
          ComputeWorker: 'src/toolkit/workspace/compute/ComputeWorker.ts',
        },
        outdir: frontendFullPath,
        outExtension: { '.js': '.mjs' },
        splitting: true,
        mainFields: ['module', 'main'],
        external: ['vscode', 'typescript', 'piscina'],
        minify,
      }),
      copyFile(
        require.resolve('canvaskit-wasm/bin/canvaskit.wasm'),
        join(canvasKitFullPath, 'bin/canvaskit.wasm'),
      ),
      writeFile(
        join(canvasKitFullPath, 'package.json'),
        // JS 已编入入口，清单仅供 VSCE 枚举这个 WASM 资产包。
        JSON.stringify(canvasKit),
      ),
      cp(piscinaFullPath, join(frontendFullPath, 'node_modules/piscina'), {
        recursive: true,
        filter: (fileFullPath: string): boolean => {
          const relativePath: string = relative(piscinaFullPath, fileFullPath)
          return (
            relativePath === '' ||
            relativePath === 'package.json' ||
            relativePath === 'LICENSE' ||
            relativePath === 'dist' ||
            (relativePath.startsWith('dist' + sep) &&
              ['', '.js', '.mjs'].includes(extname(relativePath)))
          )
        },
      }),
    ])
    const { build: buildUi }: typeof import('vite') = await import('vite')
    // @non-manual-path Vite 原生构建入口。
    const configFullPath: string = join(repositoryFullPath, 'src/frontend/ui/vite.config.mjs')
    await buildUi({
      configFile: configFullPath,
      configLoader: 'native',
      build: { outDir: uiFullPath },
    })
  }

  /**
   * @format-exempt esbuild 的 onLoad API 要求用正则筛选外部模块文件名，匹配固定参考生成器文件。
   * @throws {Failure<"canvas-renderer-reference", { className: string; method: string; }>} 缺少渲染类或方法。
   */
  private static async bundle(
    repositoryFullPath: string,
    target: NodeBundleOptions,
  ): Promise<void> {
    // esbuild 的 Node API 会隐藏原生服务窗口，Windows 的 CLI 启动脚本不会。
    const options: BuildOptions = {
      ...target,
      // Nest 独立上下文不启动 HTTP、微服务或 WebSocket，也不启用可选验证管道。
      external: [
        ...Option.getOrElse(Option.fromUndefinedOr(target.external), (): string[] => []),
        '@nestjs/platform-express',
        '@nestjs/microservices',
        '@nestjs/websockets',
        'class-transformer',
        'class-validator',
      ],
      absWorkingDir: repositoryFullPath,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'info',
      plugins: [
        {
          name: 'canvas-renderer-reference',
          setup(builder: PluginBuild): void {
            // 参考摘录在构建期生成，发行宿主直接交付文本，共享模块继续参加压缩与名称缩短。
            builder.onLoad(
              { filter: /[/\\]CanvasRendererReference\.ts$/ },
              /**
               * @throws {Failure<"canvas-renderer-reference", { className: string; method: string; }>} 缺少渲染类或方法。
               */
              async (): Promise<OnLoadResult> => ({
                contents:
                  'export class CanvasRendererReference { static async read() { return ' +
                  JSON.stringify(await CanvasRendererReference.read()) +
                  '; } }',
                loader: 'js',
              }),
            )
          },
        },
      ],
    }
    if (!target.minify) {
      await build({ ...options, banner: { js: NodeBundles.nodeBanner } })
      return
    }
    const compiled: BuildResult<InMemoryBuildOptions> = await build({ ...options, write: false })
    await NodeBundles.linkRelease(
      target.outdir,
      EffectRecord.keys(target.entryPoints),
      compiled.outputFiles,
    )
  }

  /** @anchor frontend-extension-package */
  private static async linkRelease(
    outputFullPath: string,
    entryNames: readonly string[],
    files: readonly OutputFile[],
  ): Promise<void> {
    const modules: ReadonlyMap<string, string> = new Map(
      files.map((file: OutputFile): readonly [string, string] => [file.path, file.text]),
    )
    const linked: RollupBuild = await rollup({
      input: entryNames.map((name: string): string => join(outputFullPath, name + '.mjs')),
      preserveEntrySignatures: 'strict',
      external: (id: string): boolean => !id.startsWith('.') && !isAbsolute(id),
      plugins: [
        {
          name: 'esbuild-output',
          resolveId(id: string, importer: Parameters<ResolveIdHook>[1]): string {
            return isAbsolute(id) ? id : resolve(dirname(z.string().parse(importer)), id)
          },
          load(id: string): string {
            return z.string().parse(modules.get(id))
          },
        },
      ],
    })
    try {
      await linked.write({
        dir: outputFullPath,
        format: 'es',
        entryFileNames: '[name].mjs',
        chunkFileNames: '[hash].mjs',
        banner: NodeBundles.nodeBanner,
        experimentalMinChunkSize: 64 * 1024,
        plugins: [
          {
            name: 'release-compression',
            async renderChunk(code: string): Promise<string> {
              const result: Awaited<ReturnType<typeof compress>> = await compress(code, {
                module: true,
                compress: { passes: 2 },
                format: { comments: 'some' },
              })
              return z.string().parse(result.code)
            },
          },
        ],
      })
    } finally {
      await linked.close()
    }
  }

  /**
   * @non-manual-path Pi 归档使用固定的入口、清单及资源。
   * @throws {Failure<"pi-package", { exit: number; }>} Pi npm 包装配失败。
   * @throws {Failure<"canvas-renderer-reference", { className: string; method: string; }>} 缺少渲染类或方法。
   */
  public static async buildPi(repositoryFullPath: string): Promise<void> {
    const manifestSchema: z.ZodType<PiPackageManifest> = z.object({
      name: z.string(),
      version: z.string(),
      repository: z.object({ type: z.literal('git'), url: z.string() }),
      peerDependencies: z.record(z.string(), z.string()),
    })
    // @non-manual-path 扩展清单是 Pi 包名、版本及宿主依赖的唯一来源。
    const manifest: PiPackageManifest = manifestSchema.parse(
      JSON.parse(await readFile(join(repositoryFullPath, 'src/pi_plugin/package.json'), 'utf8')),
    )
    const extensionRelativePath: string = 'src/pi_plugin/PiExtension.mjs'
    const skillRelativePath: string = 'res/QuillKit'
    // @non-manual-path Host 清单声明三项外置运行依赖的精确版本。
    const toolkitManifestFullPath: string = join(repositoryFullPath, 'src/toolkit/package.json')
    const dependencies: PiRuntimeDependencies = z
      .object({
        dependencies: z.object({
          'canvaskit-wasm': z.string(),
          piscina: z.string(),
          typescript: z.string(),
        }),
      })
      .parse(JSON.parse(await readFile(toolkitManifestFullPath, 'utf8'))).dependencies
    const outputFullPath: string = join(repositoryFullPath, '_build/integration')
    await mkdir(outputFullPath, { recursive: true })
    const stagingFullPath: string = await mkdtemp(join(outputFullPath, 'pi-'))
    try {
      await Promise.all([
        NodeBundles.stageCanvasFont(repositoryFullPath, stagingFullPath),
        cp(join(repositoryFullPath, skillRelativePath), join(stagingFullPath, skillRelativePath), {
          recursive: true,
        }),
        copyFile(join(repositoryFullPath, 'LICENSE'), join(stagingFullPath, 'LICENSE')),
        copyFile(
          join(repositoryFullPath, skillRelativePath, 'README.md'),
          join(stagingFullPath, 'README.md'),
        ),
        NodeBundles.bundle(repositoryFullPath, {
          entryPoints: {
            PiExtension: 'src/pi_plugin/PiExtension.ts',
            ComputeWorker: 'src/toolkit/workspace/compute/ComputeWorker.ts',
          },
          outdir: join(stagingFullPath, dirname(extensionRelativePath)),
          outExtension: { '.js': '.mjs' },
          // Worker and resource URLs resolve relative to the importing Pi module.
          splitting: true,
          mainFields: ['module', 'main'],
          external: [
            ...EffectRecord.keys(manifest.peerDependencies),
            ...EffectRecord.keys(dependencies),
          ],
          minify: true,
        }),
        writeFile(
          join(stagingFullPath, 'package.json'),
          JSON.stringify(
            {
              ...manifest,
              description: 'QuillKit for the Pi coding agent',
              license: 'MIT',
              keywords: ['pi-package'],
              type: 'module',
              files: ['src/pi_plugin/*.mjs', skillRelativePath, 'res/fonts/*.ttf'],
              pi: { extensions: ['./' + extensionRelativePath] },
              dependencies,
            },
            undefined,
            2,
          ) + '\n',
        ),
      ])
      const archiveFullPath: string = join(stagingFullPath, 'quillkit-pi.tgz')
      const exit: number = await HostProcessRunner.run(
        PnpmLaunch.forPlatform(process.platform, ['pack', '--out', archiveFullPath]),
        stagingFullPath,
      )
      if (exit !== 0) throw new Failure('pi-package', 'Pi npm 包装配失败', { exit })
      await rename(archiveFullPath, join(outputFullPath, 'quillkit-pi.tgz'))
    } finally {
      await rm(stagingFullPath, { recursive: true })
    }
  }

  private static async piscinaDirectory(repositoryFullPath: string): Promise<string> {
    // @non-manual-path 从实际声明依赖的工作区包解析 Piscina，不枚举源码。
    const toolkitManifestFullPath: string = join(repositoryFullPath, 'src/toolkit/package.json')
    return realpath(
      dirname(z.string().parse(findPackageJSON('piscina', pathToFileURL(toolkitManifestFullPath)))),
    )
  }
}
