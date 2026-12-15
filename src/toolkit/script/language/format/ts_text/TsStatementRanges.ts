/** @anchor bescript-ts-positions */
export class TsStatementRanges {
  private constructor() {}

  public static move(ranges: Int32Array, edits: Int32Array): Int32Array {
    const edges: Int32Array = new Int32Array((edits.length / 3) * 2)
    let first: number = 0
    while (first * 3 < edits.length) {
      let last: number = first
      let delta: number = 0
      let boundary: number = 0
      for (; last * 3 < edits.length; last += 1) {
        const start: number = edits[last * 3] as number
        if (start < boundary) break
        const end: number = edits[last * 3 + 1] as number
        const step: number = edits[last * 3 + 2] as number
        edges[last * 2] = end - delta
        delta += step
        edges[last * 2 + 1] = delta
        boundary = end + step
      }
      TsStatementRanges.moveRun(ranges, edits, edges, first, last)
      first = last
    }
    return ranges
  }

  private static firstChange(
    edges: Int32Array,
    first: number,
    last: number,
    start: number,
  ): number {
    let low: number = first
    let high: number = last
    while (low < high) {
      const middle: number = low + ((high - low) >>> 1)
      const edge: number = edges[middle * 2] as number
      if (edge <= start) low = middle + 1
      else high = middle
    }
    return low
  }

  private static moveRange(
    output: DataView,
    offset: number,
    originalStart: number,
    originalEnd: number,
    edits: Int32Array,
    edges: Int32Array,
    first: number,
    last: number,
  ): void {
    let start: number = originalStart
    let end: number = originalEnd
    const low: number = TsStatementRanges.firstChange(edges, first, last, start)
    if (low > first) {
      const delta: number = edges[low * 2 - 1] as number
      start += delta
      end += delta
    }
    for (let change: number = low * 3; change < last * 3; change += 3) {
      const editStart: number = edits[change] as number
      const editEnd: number = edits[change + 1] as number
      const delta: number = edits[change + 2] as number
      if (editEnd <= start) {
        start += delta
        end += delta
        continue
      }
      if (editStart >= end) {
        if (editStart > start) break
        continue
      }
      if (editStart >= start && editEnd <= end && (editStart !== start || editEnd !== end)) {
        end += delta
        continue
      }
      start = -1
      end = -1
      break
    }
    output.setInt32(offset * 4, start, true)
    output.setInt32(offset * 4 + 4, end, true)
  }

  private static moveRun(
    ranges: Int32Array,
    edits: Int32Array,
    edges: Int32Array,
    first: number,
    last: number,
  ): void {
    const output: DataView = new DataView(ranges.buffer, ranges.byteOffset, ranges.byteLength)
    for (let offset: number = 0; offset < ranges.length; offset += 2) {
      const start: number = ranges[offset] as number
      if (start >= 0)
        TsStatementRanges.moveRange(
          output,
          offset,
          start,
          ranges[offset + 1] as number,
          edits,
          edges,
          first,
          last,
        )
    }
  }
}
