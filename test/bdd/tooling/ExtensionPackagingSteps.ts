import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { DOMParser, onErrorStopParsing, type Document, type Element } from '@xmldom/xmldom'
import { z } from 'zod'
import type { CanvasKit, Image } from 'canvaskit-wasm'
import { CanvasPreviewBackend } from '../../../src/toolkit/workspace/compute/CanvasPreviewBackend.ts'
import { execFile, type ExecFileException } from 'node:child_process'
import { Option } from 'effect'
import type { supportCodeLibraryBuilder } from '@cucumber/cucumber'
import { PnpmLaunch, type HostLaunch } from '../../../tools/cli/runtime/HostProcess.ts'

interface ExtensionPackagingRegistration {
  readonly When: typeof supportCodeLibraryBuilder.methods.When
  readonly Then: typeof supportCodeLibraryBuilder.methods.Then
}

interface ExtensionPackagingWorld {
  outcomes: readonly PackageOutcome[]
  logo: Buffer
  sidebar: Document
}

interface PackageOutcome {
  readonly exitCode: ExecFileException['code']
  readonly stderr: string
}

export class ExtensionPackagingSteps {
  private constructor() {}

  public static register(steps: ExtensionPackagingRegistration): void {
    steps.When(
      '按开发扩展清单加载产品和活动栏图标',
      async function (this: ExtensionPackagingWorld): Promise<void> {
        const manifest: unknown = JSON.parse(await readFile('src/frontend/package.json', 'utf8'))
        const resource: z.ZodType<{ icon: string }> = z.object({ icon: z.string() })
        const containers: z.ZodType<{ activitybar: [{ icon: string }] }> = z.object({
          activitybar: z.tuple([resource]),
        })
        const {
          activitybar: [container],
        }: z.output<typeof containers> = z
          .object({
            contributes: z.object({ viewsContainers: containers }),
          })
          .parse(manifest).contributes.viewsContainers
        this.logo = await readFile(resolve('src/frontend', resource.parse(manifest).icon))
        this.sidebar = new DOMParser({ onError: onErrorStopParsing }).parseFromString(
          await readFile(resolve('src/frontend', container.icon), 'utf8'),
          'image/svg+xml',
        )
      },
    )
    steps.Then(
      '产品标识可解码为方形位图且活动栏以单色路径绘制',
      async function (this: ExtensionPackagingWorld): Promise<void> {
        const backend: CanvasKit = await CanvasPreviewBackend.initialize()
        const image: Image = Option.getOrThrow(
          Option.fromNullishOr(backend.MakeImageFromEncoded(this.logo)),
        )
        try {
          assert.equal(image.width(), image.height())
          assert.ok(image.width() >= 128)
        } finally {
          image.delete()
        }
        const paths: Element[] = Array.from(this.sidebar.getElementsByTagName('path'))
        assert.ok(paths.length > 0)
        for (const path of paths) {
          const shape: ReturnType<CanvasKit['Path']['MakeFromSVGString']> =
            backend.Path.MakeFromSVGString(z.string().parse(path.getAttribute('d')))
          assert.ok(shape)
          try {
            assert.ok(!shape.isEmpty())
            assert.equal(path.getAttribute('fill'), 'currentColor')
          } finally {
            shape.delete()
          }
        }
      },
    )
    steps.When(
      '要求开发和正式 VSIX 写到仓库根构建目录之外',
      { timeout: 30_000 },
      async function (this: ExtensionPackagingWorld): Promise<void> {
        this.outcomes = await Promise.all(
          ['package:frontend', 'package:frontend:release'].map(
            (command: string): Promise<PackageOutcome> => {
              const launch: HostLaunch = PnpmLaunch.forPlatform(process.platform, [
                'run',
                command,
                'outside-build.vsix',
              ])
              return new Promise((complete: (outcome: PackageOutcome) => void): void => {
                execFile(
                  launch.file,
                  [...launch.args],
                  { cwd: process.cwd(), encoding: 'utf8', timeout: 25_000, windowsHide: true },
                  (
                    error: ReturnType<typeof Option.getOrNull<ExecFileException>>,
                    _stdout: string,
                    stderr: string,
                  ): void => {
                    complete({ exitCode: error === null ? 0 : error.code, stderr })
                  },
                )
              })
            },
          ),
        )
      },
    )
    steps.Then(
      '两种装配模式均以同一输出路径错误拒绝',
      function (this: ExtensionPackagingWorld): void {
        for (const outcome of this.outcomes) {
          assert.equal(outcome.exitCode, 1, outcome.stderr)
          assert.ok(
            outcome.stderr.includes('VSIX 输出必须位于仓库根 _build 目录内'),
            outcome.stderr,
          )
        }
      },
    )
  }
}
