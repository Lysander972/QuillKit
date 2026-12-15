import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { Option } from 'effect'
import type { AssetCandidates } from '../candidates/AssetCandidates.ts'
import type { AssetFile } from '../../image_processing/processing/AssetComposition.ts'

/** @anchor asset-task-lifecycle-ports */
export class StagedAssetFiles {
  private constructor(
    private readonly store: AssetCandidates,
    private readonly members: ReadonlyMap<string, string>,
  ) {}

  public static async stage(
    store: AssetCandidates,
    files: readonly AssetFile[],
    signal: AbortSignal,
  ): Promise<StagedAssetFiles> {
    const members: Map<string, string> = new Map()
    const staged: StagedAssetFiles = new StagedAssetFiles(store, members)
    try {
      for (const file of files) {
        const storageId: string = await store.store(
          { content: Readable.from([file.bytes]) },
          signal,
        )
        members.set(file.name, storageId)
      }
      signal.throwIfAborted()
      return staged
    } catch (cause: unknown) {
      await staged.release()
      throw cause
    }
  }

  public names(): readonly string[] {
    return [...this.members.keys()]
  }

  public first(signal: AbortSignal): readonly [string, AsyncIterable<Uint8Array>] {
    const [name, storageId]: readonly [string, string] = Option.getOrThrow(
      Option.fromUndefinedOr(this.members.entries().next().value),
    )
    return [name, this.store.read(storageId, signal)]
  }

  public async readAll(signal: AbortSignal): Promise<readonly AssetFile[]> {
    const files: AssetFile[] = []
    for (const [name, storageId] of this.members) {
      files.push({ name, bytes: await buffer(this.store.read(storageId, signal)) })
    }
    return files
  }

  public async release(): Promise<void> {
    await Promise.all(
      [...this.members.values()].map((storageId: string): Promise<void> =>
        this.store.release(storageId),
      ),
    )
  }
}
