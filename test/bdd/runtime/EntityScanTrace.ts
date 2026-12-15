import { availableParallelism } from 'node:os'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Option } from 'effect'
import type { ImageSliceReference } from '../../../src/toolkit/canvas/ImageSlice.ts'
import { ProjectEntities } from '../../../src/toolkit/workspace/state/entities/ProjectEntities.ts'
import { PlatformFiles } from '../../../src/toolkit/workspace/state/files/PlatformFiles.ts'
import { ProjectFiles } from '../../../src/toolkit/workspace/state/files/ProjectFiles.ts'

export interface EntityScanTraceResult {
  readonly directoryPaths: readonly string[]
  readonly readPaths: readonly string[]
  readonly indexReads: number
  readonly peakIndexReads: number
  readonly deviceMetadataReads: number
  readonly peakDeviceMetadataReads: number
  readonly mapCount: number
  readonly assetPaths: readonly string[]
  readonly imageSlices: readonly ImageSliceReference[]
}

export class EntityScanTrace {
  private constructor() {}

  public static async run(): Promise<EntityScanTraceResult> {
    const testsFullPath: string = resolve('_build/tests')
    await mkdir(testsFullPath, { recursive: true })
    const workspaceFullPath: string = await mkdtemp(join(testsFullPath, 'entity-scan-'))
    try {
      for (const [carrier, guid, index] of [
        ['first.map', 'a'.repeat(32), 'list: ["123-1", "456-1"]'],
        ['second.map', 'b'.repeat(32), 'list: []'],
      ] as const) {
        await mkdir(join(workspaceFullPath, carrier + '_'), { recursive: true })
        await writeFile(join(workspaceFullPath, carrier), 'map')
        await writeFile(join(workspaceFullPath, carrier + '.guid'), guid)
        await writeFile(join(workspaceFullPath, carrier + '_/mech.json'), index)
      }
      for (const deviceId of ['123', '456']) {
        await mkdir(join(workspaceFullPath, 'first.map_', deviceId))
        await writeFile(
          join(workspaceFullPath, 'first.map_', deviceId, 'device.json'),
          'device_type: 1',
        )
      }
      for (const [relativePath, guid] of [
        ['script.code', 'c'.repeat(32)],
        ['ui.canvas', 'd'.repeat(32)],
        ['image.png', 'e'.repeat(32)],
      ] as const) {
        await writeFile(join(workspaceFullPath, relativePath), 'asset')
        await writeFile(
          join(workspaceFullPath, relativePath + '.guid'),
          relativePath === 'image.png'
            ? `guid: ${guid}\nslice2: "0.1,0.2,0.3,0.4,0,0,0,0"\n`
            : guid,
        )
      }

      const platform: PlatformFiles = await PlatformFiles.open(
        workspaceFullPath,
        availableParallelism(),
      )
      const files: ProjectFiles = ProjectFiles.open(platform)
      const trace = {
        directoryPaths: [] as string[],
        readPaths: [] as string[],
        indexReads: 0,
        activeIndexReads: 0,
        peakIndexReads: 0,
        deviceMetadataReads: 0,
        activeDeviceMetadataReads: 0,
        peakDeviceMetadataReads: 0,
        mapCount: 0,
        assetPaths: [] as string[],
        imageSlices: [] as readonly ImageSliceReference[],
      }
      const directory: PlatformFiles['directory'] = platform.directory.bind(platform)
      platform.directory = (
        ...args: Parameters<PlatformFiles['directory']>
      ): ReturnType<PlatformFiles['directory']> => {
        trace.directoryPaths.push(args[0])
        return directory(...args)
      }
      const read: PlatformFiles['read'] = platform.read.bind(platform)
      // 子目录完成枚举的顺序由磁盘决定。保留首个真实读取的交付，直接检验独立项能否在它完成前启动。
      const indexStarted: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const deviceStarted: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>()
      const overlap: number = Math.min(2, availableParallelism())
      platform.read = async (relativePath: string): Promise<Uint8Array> => {
        trace.readPaths.push(relativePath)
        const device: boolean = relativePath.endsWith('/device.json')
        if (!device && !relativePath.endsWith('.map_/mech.json')) return read(relativePath)
        const started: PromiseWithResolvers<boolean> = device ? deviceStarted : indexStarted
        if (device) {
          trace.deviceMetadataReads += 1
          trace.activeDeviceMetadataReads += 1
          trace.peakDeviceMetadataReads = Math.max(
            trace.peakDeviceMetadataReads,
            trace.activeDeviceMetadataReads,
          )
          if (trace.activeDeviceMetadataReads === overlap) started.resolve(true)
        } else {
          trace.indexReads += 1
          trace.activeIndexReads += 1
          trace.peakIndexReads = Math.max(trace.peakIndexReads, trace.activeIndexReads)
          if (trace.activeIndexReads === overlap) started.resolve(true)
        }
        try {
          const [bytes]: [Uint8Array, boolean] = await Promise.all([
            read(relativePath),
            started.promise,
          ])
          return bytes
        } finally {
          if (device) trace.activeDeviceMetadataReads -= 1
          else trace.activeIndexReads -= 1
        }
      }
      trace.mapCount = await (async (): Promise<number> => {
        await using entities: ProjectEntities = await ProjectEntities.make(files, Option.none())
        const snapshot: ReturnType<ProjectEntities['logicalSnapshot']> = entities.logicalSnapshot()
        trace.assetPaths = ['c', 'd', 'e'].map(
          (prefix: string): string =>
            Option.getOrThrow(snapshot.guidIndex.find(prefix.repeat(32))).primaryRelativePath,
        )
        trace.imageSlices = snapshot.imageSliceReferences()
        return snapshot.entities.filter((entity) => entity.primaryRelativePath.endsWith('.map'))
          .length
      })()
      return {
        directoryPaths: trace.directoryPaths.sort(),
        readPaths: trace.readPaths.sort(),
        indexReads: trace.indexReads,
        peakIndexReads: trace.peakIndexReads,
        deviceMetadataReads: trace.deviceMetadataReads,
        peakDeviceMetadataReads: trace.peakDeviceMetadataReads,
        mapCount: trace.mapCount,
        assetPaths: trace.assetPaths,
        imageSlices: trace.imageSlices,
      }
    } finally {
      await rm(workspaceFullPath, { recursive: true })
    }
  }
}
