import { Buffer } from 'node:buffer'
import { inflateSync, zstdCompressSync, zstdDecompressSync } from 'node:zlib'
import { GameTestBytes } from '../../GameTestValue.ts'
import type { GameTestMemberCall } from './Call.ts'

export class GameTestCompression {
  private constructor() {}
  private static readonly algorithm: string = 'zstd'
  public static compress(bytes: GameTestBytes): GameTestBytes {
    const compressed: Buffer = zstdCompressSync(Buffer.from(bytes.bytes))
    const header: Buffer = Buffer.alloc(10)
    header.writeUInt8(4)
    header.write(GameTestCompression.algorithm, 1, 'ascii')
    header.writeUInt8(20, 5)
    header.writeUInt32LE(compressed.length, 6)
    return new GameTestBytes(Buffer.concat([header, compressed, Buffer.alloc(2)]))
  }
  public static decompress(bytes: GameTestBytes, call: GameTestMemberCall): GameTestBytes {
    const buffer: Buffer = Buffer.from(bytes.bytes)
    const nameLength: number = buffer.readUInt8(0)
    const name: string = buffer.toString('ascii', 1, 1 + nameLength)
    const length: number = buffer.readUInt32LE(nameLength + 2)
    const content: Buffer = buffer.subarray(nameLength + 6, nameLength + 6 + length)
    if (content.length !== length) return call.fail('压缩数据长度无效')
    if (name === GameTestCompression.algorithm)
      return new GameTestBytes(zstdDecompressSync(content))
    if (name === 'zip') return new GameTestBytes(inflateSync(content))
    return call.fail('未知压缩格式: ' + name)
  }
}
