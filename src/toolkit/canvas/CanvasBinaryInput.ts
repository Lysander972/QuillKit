export enum CanvasValueCode {
  Float = 1,
  Vector3 = 4,
  Bool = 5,
  String = 6,
  Color = 12,
  List = 16,
  Dict = 17,
  Long = 24,
  Struct = 26,
  RootList = 27,
}

export enum CanvasScanStatus {
  Complete,
  Empty,
  Magic,
  End,
  StringLength,
  Depth,
  Root,
  RootCount,
  RootItem,
  MarkedDict,
  Value,
  Trailing,
}

/** @anchor canvas-binary */
export class CanvasBinaryInput {
  public static readonly fileMagic: readonly number[] = [2, 0x76, 0x31]
  public static readonly maximumDepth: number = 256

  private readonly view: DataView
  private words: Int32Array
  private wordCount: number = 3
  private offset: number = 0

  private constructor(bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    this.words = new Int32Array((bytes.length >>> 1) + 8)
  }

  public static scan(bytes: Uint8Array, file: boolean): Int32Array {
    const input: CanvasBinaryInput = new CanvasBinaryInput(bytes)
    input.document(file)
    return input.words.subarray(0, input.wordCount)
  }

  private append(word: number): void {
    if (this.wordCount === this.words.length) {
      const grown: Int32Array = new Int32Array(this.words.length * 2)
      grown.set(this.words)
      this.words = grown
    }
    this.words[this.wordCount++] = word
  }

  private document(file: boolean): void {
    if (file && !this.fileHeader()) return
    if (!this.available(1)) return
    const code: number = this.view.getUint8(this.offset++)
    if (!this.root(code)) return
    const remaining: number = this.view.byteLength - this.offset
    if (remaining !== 0) this.fail(CanvasScanStatus.Trailing, remaining)
  }

  private fileHeader(): boolean {
    if (this.view.byteLength === 0) return this.fail(CanvasScanStatus.Empty)
    for (const byte of CanvasBinaryInput.fileMagic) {
      if (!this.available(1)) return false
      if (this.view.getUint8(this.offset++) !== byte) return this.fail(CanvasScanStatus.Magic)
    }
    return this.string()
  }

  private root(code: number): boolean {
    if (code !== CanvasValueCode.List && code !== CanvasValueCode.RootList) {
      if (code !== CanvasValueCode.Dict && !CanvasBinaryInput.isUiMarker(code))
        return this.fail(CanvasScanStatus.Root, code)
      this.append(CanvasValueCode.Dict)
      return this.node(code, 0)
    }
    if (!this.available(2)) return false
    const count: number = this.count()
    this.append(CanvasValueCode.List)
    this.append(count)
    for (let index: number = 0; index < count; index += 1) {
      if (this.offset === this.view.byteLength)
        return this.fail(CanvasScanStatus.RootCount, count, index)
      if (!this.node(this.view.getUint8(this.offset++), index)) return false
    }
    return true
  }

  private node(code: number, index: number): boolean {
    if (CanvasBinaryInput.isUiMarker(code)) {
      if (
        this.offset === this.view.byteLength ||
        this.view.getUint8(this.offset) !== CanvasValueCode.Dict
      )
        return this.fail(CanvasScanStatus.MarkedDict)
      this.offset += 1
    } else if (code !== CanvasValueCode.Dict)
      return this.fail(CanvasScanStatus.RootItem, index, code)
    return this.collection(1, true)
  }

  private static isUiMarker(code: number): boolean {
    return (
      code === 3 ||
      code === 8 ||
      code === 9 ||
      code === 10 ||
      code === 11 ||
      code === 14 ||
      code === 20
    )
  }

  private value(depth: number): boolean {
    if (depth > CanvasBinaryInput.maximumDepth) return this.fail(CanvasScanStatus.Depth)
    if (!this.available(1)) return false
    const code: number = this.view.getUint8(this.offset++)
    this.append(code)
    if (code === CanvasValueCode.Bool) {
      if (!this.available(1)) return false
      this.append(this.view.getUint8(this.offset++))
      return true
    }
    if (code === CanvasValueCode.String) return this.string()
    if (code === CanvasValueCode.Float) return this.scalar(4)
    if (code === CanvasValueCode.Long) return this.scalar(8)
    if (code === CanvasValueCode.Vector3) return this.scalar(12)
    if (code === CanvasValueCode.Color) return this.color()
    if (code === CanvasValueCode.Dict || code === CanvasValueCode.Struct)
      return this.collection(depth, true)
    if (code === CanvasValueCode.List) return this.collection(depth, false)
    this.wordCount -= 1
    return this.fail(CanvasScanStatus.Value, code)
  }

  private color(): boolean {
    if (!this.available(4)) return false
    const named: boolean = this.view.getFloat32(this.offset, true) < 0
    this.append(named ? 1 : 0)
    if (named) {
      this.offset += 4
      return this.string()
    }
    return this.scalar(16)
  }

  private collection(depth: number, keys: boolean): boolean {
    if (!this.available(2)) return false
    const count: number = this.count()
    this.append(count)
    for (let index: number = 0; index < count; index += 1) {
      if (keys && !this.string()) return false
      if (!this.value(depth + 1)) return false
    }
    return true
  }

  private count(): number {
    const count: number = this.view.getUint16(this.offset, true)
    this.offset += 2
    return count
  }

  private scalar(width: number): boolean {
    if (!this.available(width)) return false
    this.append(this.offset)
    this.offset += width
    return true
  }

  private string(): boolean {
    let length: number = 0
    for (let shift: number = 0; shift <= 28; shift += 7) {
      if (!this.available(1)) return false
      const part: number = this.view.getUint8(this.offset++)
      if (shift === 28 && part > 7) return this.fail(CanvasScanStatus.StringLength)
      length += (part & 127) << shift
      if (part < 128) break
    }
    if (!this.available(length)) return false
    this.append(this.offset)
    this.append(length)
    this.offset += length
    return true
  }

  private available(length: number): boolean {
    return length <= this.view.byteLength - this.offset || this.fail(CanvasScanStatus.End)
  }

  private fail(status: CanvasScanStatus, first: number = 0, second: number = 0): boolean {
    this.words[0] = status
    this.words[1] = first
    this.words[2] = second
    return false
  }
}
