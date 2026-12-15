import { createReadStream, createWriteStream } from 'node:fs'
import { mkdtemp, rm, unlink, rmdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { CandidateStoreRequest } from './CandidateContracts.ts'

/** @anchor asset-candidates-contract */
export class AssetCandidateStorage {
  private constructor() {}

  public static async open(): Promise<AssetCandidates> {
    return new AssetCandidates(await mkdtemp(join(tmpdir(), 'toolkit-assets-')))
  }
}

/**
 * @anchor asset-candidates-contract
 * @cache-lifecycle workspace
 */
export class AssetCandidates {
  declare private readonly nominal: never

  public constructor(private readonly directoryFullPath: string) {}

  /** @anchor asset-candidates-contract */
  public async store(request: CandidateStoreRequest, signal: AbortSignal): Promise<string> {
    const storageId: string = randomUUID()
    const fileFullPath: string = join(this.directoryFullPath, storageId)
    const file: ReturnType<typeof createWriteStream> = createWriteStream(fileFullPath, {
      flags: 'wx',
    })
    try {
      await pipeline(request.content, file, { signal })
      return storageId
    } catch (cause: unknown) {
      await rm(fileFullPath, { force: true })
      throw cause
    }
  }

  /** @anchor asset-candidates-contract */
  public read(storageId: string, signal: AbortSignal): AsyncIterable<Uint8Array> {
    return createReadStream(join(this.directoryFullPath, storageId), { signal })
  }

  /** @anchor asset-candidates-contract */
  public release(storageId: string): Promise<void> {
    return unlink(join(this.directoryFullPath, storageId))
  }

  public close(): Promise<void> {
    return rmdir(this.directoryFullPath)
  }
}
