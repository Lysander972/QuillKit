export enum CanvasBinaryWord {
  Byte = 1,
  Uint16 = 2,
  Float32 = 4,
  Int64 = 8,
  String = 0,
}

/** @anchor canvas-binary */
export class CanvasBinaryOutput {
  private constructor() {}

  public static stringWidth(length: number): number {
    return CanvasBinaryOutput.prefixWidth(length) + length
  }

  private static prefixWidth(length: number): number {
    return Math.ceil((32 - Math.clz32(length | 1)) / 7)
  }

  public static write(words: Float64Array, strings: Uint8Array, length: number): Uint8Array {
    const bytes: Uint8Array = new Uint8Array(length)
    const view: DataView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const input: DataView = new DataView(words.buffer, words.byteOffset, words.byteLength)
    let byteOffset: number = 0
    let stringOffset: number = 0
    let index: number = 0
    while (index < words.length) {
      const word: number = input.getFloat64(index++ * 8, true)
      const value: number = input.getFloat64(index++ * 8, true)
      switch (word) {
        case CanvasBinaryWord.Byte.valueOf():
          view.setUint8(byteOffset++, value)
          break
        case CanvasBinaryWord.Uint16.valueOf():
          view.setUint16(byteOffset, value, true)
          byteOffset += word
          break
        case CanvasBinaryWord.Float32.valueOf():
          view.setFloat32(byteOffset, value, true)
          byteOffset += word
          break
        case CanvasBinaryWord.Int64.valueOf():
          view.setUint32(byteOffset, value, true)
          view.setUint32(
            byteOffset + CanvasBinaryWord.Float32,
            input.getFloat64(index++ * 8, true),
            true,
          )
          byteOffset += word
          break
        case CanvasBinaryWord.String.valueOf(): {
          const width: number = value
          let rest: number = width
          const lastPrefixByteOffset: number =
            byteOffset + CanvasBinaryOutput.prefixWidth(width) - 1
          while (byteOffset < lastPrefixByteOffset) {
            view.setUint8(byteOffset++, (rest & 127) | 128)
            rest >>>= 7
          }
          view.setUint8(byteOffset++, rest)
          bytes.set(strings.subarray(stringOffset, stringOffset + width), byteOffset)
          stringOffset += width
          byteOffset += width
          break
        }
      }
    }
    return bytes
  }
}
