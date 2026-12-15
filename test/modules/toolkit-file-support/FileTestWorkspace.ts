import type {} from '../../../src/toolkit/foundation/failures/Failure.ts'
import pino from 'pino'
import {
  WorkspaceService,
  WorkspaceModule,
  type WorkspaceOptions,
} from '../../../src/toolkit/workspace/host/composition/WorkspaceServices.ts'
import { WorkspaceCompute } from '../../../src/toolkit/workspace/compute/WorkspaceCompute.ts'
import { RuntimePerformance } from '../../../src/toolkit/workspace/compute/performance/RuntimePerformance.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import fs from 'node:fs'
import { availableParallelism } from 'node:os'
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { dirname, resolve, join } from 'node:path'
import { vi } from 'vitest'
import type { MockInstance } from 'vitest'
import { z } from 'zod'
import { Option } from 'effect'

import writeFileAtomic from 'write-file-atomic'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'

/** @anchor workspace-file-test-resources */
interface WriteCallback {
  (
    error: NodeJS.ErrnoException | null,
    written: number,
    buffer: z.output<z.ZodUnion<[z.ZodString, z.ZodCustom<NodeJS.ArrayBufferView>]>>,
  ): void
}

/** @anchor workspace-file-test-resources */
interface CloseCallback {
  (error: NodeJS.ErrnoException | null): void
}

interface NativeWrite {
  (
    ...parameters: readonly z.output<
      z.ZodUnion<[z.ZodNumber, z.ZodString, z.ZodCustom<object>, z.ZodNull, z.ZodUndefined]>
    >[]
  ): void
}

/** @anchor workspace-file-test-resources */
export class FileTestWorkspace {
  // 拦截器原样转交 Node 的重载实参，由 fs.write 自身解析参数。
  private static readonly realWrite: NativeWrite = z
    .custom<NativeWrite>(
      (value: Parameters<NonNullable<Parameters<typeof z.custom>[0]>>[0]): boolean =>
        typeof value === 'function',
    )
    .parse(fs.write)
  private static readonly realClose: typeof fs.close = fs.close

  private static readonly active: Set<FileTestWorkspace> = new Set<FileTestWorkspace>()
  private static readonly writeCallback: z.ZodType<WriteCallback> = z.custom<WriteCallback>(
    (value: Parameters<NonNullable<Parameters<typeof z.custom>[0]>>[0]): boolean =>
      typeof value === 'function',
  )
  private static readonly closeArguments: z.ZodType<[number, CloseCallback]> = z.tuple([
    z.number(),
    z.custom<CloseCallback>(
      (value: Parameters<NonNullable<Parameters<typeof z.custom>[0]>>[0]): boolean =>
        typeof value === 'function',
    ),
  ])
  private static writeSpy: Option.Option<MockInstance<typeof fs.write>> = Option.none()
  private static closeSpy: Option.Option<MockInstance<typeof fs.close>> = Option.none()
  private static cumulativeBytes: number = 0
  private fileCount: number = 0
  private bytes: number = 0
  private maximumBytes: number = 0
  private readonly descriptorBytes: Map<number, number> = new Map<number, number>()

  private readonly applications: AsyncDisposableStack = new AsyncDisposableStack()
  /**
   * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').FailureGroup<"view-refresh">} 派生视图刷新失败。
   */
  public async open(
    mode: ViewMode = ViewMode.Memory,
    canvasPublish: WorkspaceOptions['canvasPublish'] = Option.none(),
    sdk: WorkspaceOptions['sdk'] = Option.none(),
  ): Promise<Awaited<ReturnType<typeof WorkspaceService.open>>> {
    const application: Awaited<ReturnType<typeof WorkspaceService.open>> =
      await WorkspaceService.open({
        initialTree: Option.none(),
        workspaceFullPath: this.fullPath,
        mode,
        logger: pino({ enabled: false }),
        sdk,
        canvasPublish,
        computeWorker: WorkspaceCompute.entry,
        timing: new RuntimePerformance(),
      })
    this.applications.defer((): ReturnType<typeof application.close> => application.close())
    await application.get(WorkspaceModule).updates.start(Option.none())
    return application
  }
  private constructor(
    public readonly fullPath: string,
    public readonly files: ProjectFiles,
    public readonly platform: PlatformFiles,
  ) {}

  /** @anchor workspace-file-test-resources */
  public static async make(): Promise<FileTestWorkspace> {
    await mkdir(resolve('_build/tests'), { recursive: true })
    const fullPath: string = await mkdtemp(resolve('_build/tests/files-'))
    try {
      const platform: PlatformFiles = await PlatformFiles.open(fullPath, availableParallelism())
      const files: ProjectFiles = ProjectFiles.open(platform)
      const workspace: FileTestWorkspace = new FileTestWorkspace(fullPath, files, platform)
      FileTestWorkspace.install()
      FileTestWorkspace.active.add(workspace)
      return workspace
    } catch (cause: unknown) {
      await rm(fullPath, { recursive: true })
      throw cause
    }
  }

  /** @anchor workspace-file-test-resources */
  public async write(relativePath: string, content: string | Uint8Array): Promise<void> {
    const bytes: Buffer = Buffer.from(content)
    const stagingDirectory: string = await mkdtemp(join(dirname(this.fullPath), 'write-'))
    try {
      const stagingFullPath: string = join(stagingDirectory, 'payload')
      await writeFileAtomic(stagingFullPath, bytes, { fsync: false })
      await rename(stagingFullPath, join(this.fullPath, relativePath))
    } finally {
      await rm(stagingDirectory, { recursive: true, force: true })
    }
  }

  /** @anchor workspace-file-test-resources */
  public writtenBytes(): number {
    return this.bytes
  }

  /** @anchor workspace-file-test-resources */
  public async close(): Promise<void> {
    await this.applications.disposeAsync()
    FileTestWorkspace.active.delete(this)
    FileTestWorkspace.release()
    try {
      await rm(this.fullPath, { recursive: true })
    } finally {
      FileTestWorkspace.cumulativeBytes += this.bytes
      process.stdout.write(
        JSON.stringify({
          fileCount: this.fileCount,
          bytes: this.bytes,
          maximumBytes: this.maximumBytes,
          cumulativeBytes: FileTestWorkspace.cumulativeBytes,
        }) + '\n',
      )
    }
  }

  /** @anchor workspace-file-test-resources */
  private static install(): void {
    if (Option.isSome(FileTestWorkspace.writeSpy)) return
    FileTestWorkspace.closeSpy = Option.some(
      vi
        .spyOn(fs, 'close')
        .mockImplementation((...parameters: Parameters<typeof fs.close>): void => {
          const [descriptor, callback]: [number, CloseCallback] =
            FileTestWorkspace.closeArguments.parse(parameters)
          FileTestWorkspace.realClose(descriptor, (error: NodeJS.ErrnoException | null): void => {
            for (const workspace of FileTestWorkspace.active)
              workspace.descriptorBytes.delete(descriptor)
            callback(error)
          })
        }),
    )
    FileTestWorkspace.writeSpy = Option.some(
      vi
        .spyOn(fs, 'write')
        .mockImplementation((...parameters: Parameters<typeof fs.write>): void => {
          const descriptor: number = z.number().parse(parameters[0])
          const callback: WriteCallback = FileTestWorkspace.writeCallback.parse(parameters.at(-1))
          FileTestWorkspace.realWrite(
            ...parameters.slice(0, -1),
            (
              error: NodeJS.ErrnoException | null,
              written: number,
              result: Parameters<WriteCallback>[2],
            ): void => {
              if (written > 0) FileTestWorkspace.recordWrite(descriptor, written)
              callback(error, written, result)
            },
          )
        }),
    )
  }

  /** @anchor workspace-file-test-resources */
  private static recordWrite(descriptor: number, written: number): void {
    for (const workspace of FileTestWorkspace.active) {
      const previous: number = workspace.descriptorBytes.has(descriptor)
        ? z.number().parse(workspace.descriptorBytes.get(descriptor))
        : 0
      workspace.record(written, previous === 0, previous + written)
      workspace.descriptorBytes.set(descriptor, previous + written)
    }
  }

  /** @anchor workspace-file-test-resources */
  private static release(): void {
    if (FileTestWorkspace.active.size > 0) return
    if (Option.isSome(FileTestWorkspace.writeSpy)) FileTestWorkspace.writeSpy.value.mockRestore()
    if (Option.isSome(FileTestWorkspace.closeSpy)) FileTestWorkspace.closeSpy.value.mockRestore()
    FileTestWorkspace.writeSpy = Option.none()
    FileTestWorkspace.closeSpy = Option.none()
  }

  /** @anchor workspace-file-test-resources */
  private record(bytes: number, first: boolean, total: number): void {
    if (first) this.fileCount += 1
    this.bytes += bytes
    this.maximumBytes = Math.max(this.maximumBytes, total)
  }
}
