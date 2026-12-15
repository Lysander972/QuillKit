export enum CanvasInlineFormat {
  Other,
  Base64,
  Hjson,
}

/** @anchor canvas-inline */
export class CanvasText {
  public static readonly base64Prefix: string = 'canvas:'
  public static readonly wrapper: string = '=='
  public static readonly hjsonTag: string = 'hjson'
  public static readonly hjsonPrefix: string = CanvasText.wrapper + CanvasText.hjsonTag + ':'

  private constructor() {}

  public static inlineFormat(text: string): CanvasInlineFormat {
    if (text.startsWith(CanvasText.base64Prefix)) return CanvasInlineFormat.Base64
    if (text.startsWith(CanvasText.hjsonPrefix)) return CanvasInlineFormat.Hjson
    return CanvasInlineFormat.Other
  }
}
