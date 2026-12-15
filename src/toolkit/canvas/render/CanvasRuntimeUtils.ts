import { Failure } from '../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { z } from 'zod'
import type { CanvasTextRun } from './RenderContracts.ts'
import type { CanvasColor } from './CanvasTypesBase.ts'

interface TextStyle {
  readonly size: Option.Option<number>
  readonly color: Option.Option<CanvasColor>
}

/** @anchor canvas-render-rich-text */
export class RichTextParser {
  private constructor() {}

  /** @anchor canvas-render-rich-text */
  public static parse(source: string): readonly CanvasTextRun[] {
    const text: string = source.replaceAll('\\n', '\n')
    const runs: CanvasTextRun[] = []
    const stack: { readonly name: string; readonly style: TextStyle }[] = []
    let style: TextStyle = { size: Option.none(), color: Option.none() }
    let start: number = 0
    // 只有游戏定义的 size 和 color 标记是分隔符。
    for (const token of text.matchAll(/<(?:\/(?:color|size)|(?:color|size)=[^<>]*)>/gu)) {
      const index: number = token.index
      if (index > start) runs.push({ text: text.slice(start, index), ...style })
      const tag: string = token[0].slice(1, -1)
      if (tag.startsWith('/')) {
        const parent: Option.Option<(typeof stack)[number]> = Option.fromUndefinedOr(stack.pop())
        if (Option.isNone(parent) || parent.value.name !== tag.slice(1))
          throw new Failure('canvas-runtime-utils', 'Canvas 富文本标签不匹配：' + tag, { tag })
        style = parent.value.style
      } else {
        const separator: number = tag.indexOf('=')
        const name: string = tag.slice(0, separator)
        const argument: string = tag.slice(separator + 1)
        stack.push({ name, style })
        style =
          name === 'size'
            ? { ...style, size: Option.some(z.number().positive().parse(Number(argument))) }
            : { ...style, color: Option.some(RichTextParser.color(argument)) }
      }
      start = index + token[0].length
    }
    if (start < text.length) runs.push({ text: text.slice(start), ...style })
    return runs
  }

  private static color(source: string): CanvasColor {
    const hex: string = z
      .string()
      .regex(/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/iu)
      .parse(source)
      .slice(1)
    const channel: (index: number) => number = (index: number): number =>
      Number.parseInt(hex.slice(index, index + 2), 16) / 255
    return {
      r: channel(0),
      g: channel(2),
      b: channel(4),
      a: hex.length === 8 ? channel(6) : 1,
      palette: Option.none(),
    }
  }
}
