import { Failure } from '../../foundation/failures/Failure.ts'
import { TextAnchor } from '../CanvasEnums.ts'
import { Array as EffectArray, Option } from 'effect'
import type {
  Canvas,
  CanvasKit,
  Color,
  FontMetrics,
  FontStyle,
  Paint,
  Paragraph,
  ParagraphBuilder,
  Shader,
  Vertices,
  GlyphInfo,
  TextAlign,
  TextShadow,
  TypefaceFontProvider,
} from 'canvaskit-wasm'
import { CanvasImageComposition } from './CanvasImageComposition.ts'
import { CanvasFill } from './CanvasFill.ts'
import type { CanvasPixelGrid } from './CanvasPixelGrid.ts'
import { CanvasStencil } from './CanvasStencil.ts'
import { CpuSpine } from './CpuSpine.ts'
import type { CanvasLayoutNode } from './CpuCanvasLayout.ts'
import type { CanvasDrawContext } from './RenderContracts.ts'
import type { CanvasColor, LayoutRect, Vector3 } from './CanvasTypesBase.ts'
import { CanvasComponentType } from '../CanvasTags.ts'

interface TextPaint {
  readonly paint: Paint
  readonly stroke: boolean
}

interface ParagraphLayout {
  (size: number, width: number, brush: Option.Option<TextPaint>): Paragraph
}

interface TextParagraphs {
  readonly align: TextAnchor
  readonly textColor: CanvasColor
  readonly paragraphAt: ParagraphLayout
}

interface TextSizing {
  readonly input: boolean
  readonly button: boolean
  readonly textPro: boolean
  readonly bestFit: boolean
  readonly fontsize: number
  readonly alignment: Option.Option<TextAnchor>
}

interface TextViewport {
  readonly inset: number
  readonly width: number
  readonly align: TextAnchor
  readonly textPro: boolean
}

interface FittedText {
  readonly paragraph: Paragraph
  readonly size: number
}

interface BoxFragment {
  readonly x: number
  readonly y: number
  readonly tint: CanvasColor
}

/** @anchor canvas-render-feature-projection */
export class CpuCanvasNodes {
  private constructor() {}

  /** @anchor canvas-render-feature-projection */
  public static draw(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    masksChildren: boolean,
  ): Option.Option<CanvasStencil> {
    const { effective, layout }: CanvasLayoutNode = node
    if (layout.width <= 0 || layout.height <= 0) {
      if (node.type === CanvasComponentType.UILabel) CpuCanvasNodes.text(node, session, false)
      else if (node.type === CanvasComponentType.TextPro) CpuCanvasNodes.text(node, session)
      return Option.none()
    }
    const { backend }: CanvasDrawContext = session
    const paint: Paint = new backend.Paint()
    paint.setAntiAlias(true)
    let stencil: Option.Option<CanvasStencil> = Option.none()
    try {
      if (
        'fileGuid' in effective ||
        ('slicedPicGuid' in effective && Option.isSome(effective.slicedPicGuid))
      ) {
        stencil = CanvasImageComposition.draw(node, session, masksChildren)
      } else if ('atlasGuid' in effective) {
        CpuSpine.draw(effective, node, session)
      } else if ('borderWidth' in effective || 'contentType' in effective) {
        stencil = CpuCanvasNodes.box(node, session, paint, masksChildren)
      }
      if (node.textRuns.length > 0) CpuCanvasNodes.text(node, session)
      return stencil
    } catch (cause: unknown) {
      if (Option.isSome(stencil)) stencil.value.close()
      throw cause
    } finally {
      paint.delete()
    }
  }

  private static box(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    paint: Paint,
    masksChildren: boolean,
  ): Option.Option<CanvasStencil> {
    const { effective, layout }: CanvasLayoutNode = node
    if (!('color' in effective)) return Option.none()
    const { backend, canvas }: CanvasDrawContext = session
    const color: CanvasColor = Option.match(effective.color, {
      onNone: (): CanvasColor => ({ r: 1, g: 1, b: 1, a: 1, palette: Option.none() }),
      onSome: (value: CanvasColor): CanvasColor => session.color(value, node.nodeIndices),
    })
    const { width, height }: LayoutRect = layout
    if (!('borderWidth' in effective)) {
      paint.setColor(backend.Color4f(color.r, color.g, color.b, color.a))
      canvas.drawRect(backend.XYWHRect(0, 0, width, height), paint)
      return Option.none()
    }

    const button: boolean = node.type === CanvasComponentType.UIButton
    const radius: number = Math.max(
      button ? 1 : 0,
      Option.getOrElse(effective.radius, (): number => 0),
    )
    const border: number = Option.getOrElse(effective.borderWidth, (): number => 0)
    const falloff: number = button ? 1 : 2
    const shortSide: number = Math.min(width, height)
    const bounds: ReturnType<typeof CanvasPixelGrid.paintBounds> = {
      left: -falloff / 2,
      top: -falloff / 2,
      width: width + falloff,
      height: height + falloff,
    }
    const radiusFraction: number = Math.floor(Math.min(radius / shortSide, 0.5) * 65534) / 65535
    const thickness: number =
      (border === 0 ? 0.5 : Math.max(0, Math.min(border / shortSide, 0.5))) * (shortSide + falloff)
    const rect: Float32Array = backend.XYWHRect(
      bounds.left,
      bounds.top,
      bounds.width,
      bounds.height,
    )
    const draw: (target: Canvas, tint: CanvasColor, stencil: boolean) => void = (
      target: Canvas,
      tint: CanvasColor,
      stencil: boolean,
    ): void => {
      const shader: Shader = session
        .proceduralImage()
        .makeShader([
          width / 2,
          height / 2,
          bounds.width / 2,
          bounds.height / 2,
          radiusFraction * (shortSide + falloff),
          thickness,
          falloff,
          tint.r,
          tint.g,
          tint.b,
          tint.a,
          Number(stencil),
        ])
      try {
        paint.setShader(shader)
        target.drawRect(rect, paint)
      } finally {
        paint.setShader(null)
        shader.delete()
      }
    }
    paint.setAntiAlias(false)
    const shadow: Option.Option<CanvasColor> = Option.map(
      effective.shadowColor,
      (value: CanvasColor): CanvasColor => session.color(value, node.nodeIndices),
    )
    const outline: Option.Option<CanvasColor> = Option.map(
      effective.outlineColor,
      (value: CanvasColor): CanvasColor => session.color(value, node.nodeIndices),
    )
    const copies: BoxFragment[] = []
    if (Option.isSome(shadow)) {
      const distance: Vector3 = Option.getOrThrow(effective.shadewDistance)
      copies.push({
        x: Math.max(-600, Math.min(600, distance.x)),
        y: -Math.max(-600, Math.min(600, distance.y)),
        tint: { ...shadow.value, a: shadow.value.a * color.a },
      })
    }
    copies.push({ x: 0, y: 0, tint: color })
    if (Option.isSome(outline)) {
      const distance: number = Math.max(
        -600,
        Math.min(600, Option.getOrThrow(effective.outlineDistance).x),
      )
      const original: readonly BoxFragment[] = [...copies]
      const tint: CanvasColor = outline.value
      for (const offsetX of [distance, -distance])
        for (const offsetY of [distance, -distance])
          for (const part of original)
            copies.unshift({
              x: part.x + offsetX,
              y: part.y + offsetY,
              tint: { ...tint, a: tint.a * part.tint.a },
            })
    }
    const drawFragment: (target: Canvas, fragment: BoxFragment, stencil: boolean) => void = (
      target: Canvas,
      { x, y, tint }: BoxFragment,
      stencil: boolean,
    ): void => {
      target.save()
      try {
        target.translate(x, y)
        CanvasFill.clip(node, backend, target)
        draw(target, tint, stencil)
      } finally {
        target.restore()
      }
    }
    for (const fragment of copies) if (fragment.tint.a > 0) drawFragment(canvas, fragment, false)
    if (!masksChildren) return Option.none()
    const stencil: readonly BoxFragment[] = copies.filter(
      ({ tint }: BoxFragment): boolean => tint.a >= 0.001,
    )
    if (stencil.length === 0) return Option.none()
    const xs: readonly number[] = stencil.map(({ x }: BoxFragment): number => x)
    const ys: readonly number[] = stencil.map(({ y }: BoxFragment): number => y)
    const left: number = Math.min(...xs)
    const top: number = Math.min(...ys)
    return Option.some(
      CanvasStencil.box(
        session,
        {
          left: bounds.left + left,
          top: bounds.top + top,
          width: bounds.width + Math.max(...xs) - left,
          height: bounds.height + Math.max(...ys) - top,
        },
        (target: Canvas): void => {
          for (const fragment of stencil) drawFragment(target, fragment, true)
        },
      ),
    )
  }

  public static text(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    draw: boolean = true,
  ): void {
    const { effective, layout }: CanvasLayoutNode = node
    const sizing: TextSizing = CpuCanvasNodes.textSizing(node)
    const { input, button, textPro, bestFit, fontsize }: TextSizing = sizing
    if (
      !node.textRuns.some(
        ({ text }: CanvasLayoutNode['textRuns'][number]): boolean => text.trim().length > 0,
      )
    )
      return
    if (fontsize <= 0) {
      if (node.type === CanvasComponentType.UILabel || textPro)
        session.invisibleText({ name: effective.name, nodeIndices: node.nodeIndices }, fontsize)
      return
    }
    const { align, textColor, paragraphAt }: TextParagraphs = CpuCanvasNodes.textParagraphs(
      node,
      session,
      sizing,
    )
    const textInset: number = input ? 5 : button ? 14 : 0
    const textWidth: number = layout.width - 2 * textInset
    if (textWidth <= 0 && (button || input)) return
    const fits: (candidate: Paragraph) => boolean = (candidate: Paragraph): boolean =>
      candidate.getHeight() <= layout.height && candidate.getLongestLine() <= textWidth
    const { paragraph, size: selectedSize }: FittedText = CpuCanvasNodes.fitText(
      paragraphAt,
      fits,
      textWidth,
      fontsize,
      button ? 3 : 12,
      bestFit,
      textPro,
    )
    try {
      const visibleHeight: Option.Option<number> =
        node.type === CanvasComponentType.UILabel
          ? CpuCanvasNodes.labelHeight(paragraph, layout.height)
          : Option.some(paragraph.getHeight())
      if (
        Option.isNone(visibleHeight) ||
        (node.type === CanvasComponentType.UILabel && layout.width === 0)
      ) {
        session.invisibleText({ name: effective.name, nodeIndices: node.nodeIndices }, selectedSize)
        return
      }
      if (draw)
        CpuCanvasNodes.drawText(
          node,
          session,
          { align, textPro, width: textWidth, inset: textInset },
          visibleHeight.value,
          paragraph,
          selectedSize,
          paragraphAt,
          textColor,
        )
    } finally {
      paragraph.delete()
    }
  }

  private static textSizing(node: CanvasLayoutNode): TextSizing {
    const { effective }: CanvasLayoutNode = node
    if (!('fontSize' in effective))
      throw new Failure('cpu-canvas-nodes', 'Canvas 文字节点缺少字号字段', {})
    const button: boolean = node.type === CanvasComponentType.UIButton
    const input: boolean = node.type === CanvasComponentType.UIInput
    const textPro: boolean = node.type === CanvasComponentType.TextPro
    const bestFit: boolean =
      button || ('boolBestFit' in effective && !Option.contains(effective.boolBestFit, false))
    const fixedSize: number = Option.getOrElse(effective.fontSize, (): number =>
      textPro ? 36 : input ? 32 : 45,
    )
    const fontsize: number = bestFit
      ? button
        ? 55
        : 300
      : node.type === CanvasComponentType.UILabel || input
        ? Math.trunc(fixedSize)
        : fixedSize
    return { input, button, textPro, bestFit, fontsize, alignment: effective.textAlignment }
  }

  private static textParagraphs(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    { input, button, textPro, alignment }: TextSizing,
  ): TextParagraphs {
    const { effective }: CanvasLayoutNode = node
    const align: TextAnchor = button
      ? TextAnchor.MIDDLE_CENTER
      : Option.getOrElse(alignment, (): TextAnchor =>
          input ? TextAnchor.MIDDLE_LEFT : TextAnchor.MIDDLE_CENTER,
        )
    const { backend }: CanvasDrawContext = session
    const foreground: Option.Option<CanvasColor> =
      'labelColor' in effective ? effective.labelColor : effective.color
    const defaultChannel: number = input ? 0 : 1
    const textColor: CanvasColor = Option.getOrElse(foreground, (): CanvasColor => ({
      r: defaultChannel,
      g: defaultChannel,
      b: defaultChannel,
      a: 1,
      palette: Option.none(),
    }))
    const horizontal: number = align % 3
    const textAlign: TextAlign =
      horizontal === 0
        ? backend.TextAlign.Left
        : horizontal === 1
          ? backend.TextAlign.Center
          : backend.TextAlign.Right
    const provider: TypefaceFontProvider = session.fonts()
    const style: number =
      'fontStyle' in effective ? Option.getOrElse(effective.fontStyle, (): number => 0) : 0
    const fontStyle: FontStyle = {
      weight: (style & 1) !== 0 ? backend.FontWeight.Bold : backend.FontWeight.Normal,
      slant: (style & 2) !== 0 ? backend.FontSlant.Italic : backend.FontSlant.Upright,
    }
    const lineSpacing: number =
      'lineSpacing' in effective
        ? Option.getOrElse(effective.lineSpacing, (): number => (textPro ? 0 : 1))
        : 1
    const labelFontMetrics: Option.Option<FontMetrics> = textPro
      ? Option.none()
      : Option.some(session.textMetrics(fontStyle))
    const labelLineHeight: (fontSize: number) => number = (fontSize: number): number => {
      const { ascent, descent, leading }: FontMetrics = Option.getOrThrow(labelFontMetrics)
      return (
        Math.max(
          1,
          (Math.round(-ascent * fontSize) + Math.round(descent * fontSize) + leading * fontSize) *
            lineSpacing,
        ) / fontSize
      )
    }
    const paragraphAt: ParagraphLayout = (
      size: number,
      width: number,
      brush: Option.Option<TextPaint>,
    ): Paragraph => {
      const textProLineHeight: number = Math.max(1, size * (1 + lineSpacing / 100))
      const shadows: TextShadow[] = CpuCanvasNodes.textShadows(node, session, size, textColor)
      const builder: ParagraphBuilder = backend.ParagraphBuilder.MakeFromFontProvider(
        new backend.ParagraphStyle({
          textAlign,
          textStyle: new backend.TextStyle({
            fontSize: size,
            fontFamilies: [...session.fontNames],
            fontStyle,
            heightMultiplier: textPro ? textProLineHeight / size : labelLineHeight(size),
            halfLeading: textPro,
          }),
          ...('multiLine' in effective && !Option.contains(effective.multiLine, true)
            ? { maxLines: 1 }
            : {}),
        }),
        provider,
      )
      try {
        const stroke: boolean = Option.exists(brush, (value: TextPaint): boolean => value.stroke)
        const decoration: number = CpuCanvasNodes.textDecoration(backend, style, textPro && !stroke)
        const letterSpacing: number =
          textPro && 'characterSpacing' in effective
            ? Option.getOrElse(effective.characterSpacing, (): number => 0)
            : 0
        for (const run of node.textRuns) {
          const color: CanvasColor = session.color(
            Option.getOrElse(run.color, (): CanvasColor => textColor),
            node.nodeIndices,
          )
          const fontSize: number = Option.getOrElse(run.size, (): number => size)
          const runStyle: InstanceType<CanvasKit['TextStyle']> = new backend.TextStyle({
            color: backend.Color4f(color.r, color.g, color.b, color.a),
            fontFamilies: [...session.fontNames],
            fontSize,
            shadows: stroke ? [] : shadows,
            decoration,
            fontStyle,
            letterSpacing: (letterSpacing * fontSize) / 100,
            heightMultiplier: textPro ? textProLineHeight / fontSize : labelLineHeight(fontSize),
            halfLeading: textPro,
          })
          CpuCanvasNodes.pushTextStyle(builder, backend, runStyle, brush)
          builder.addText(run.text)
          builder.pop()
        }
        const paragraph: Paragraph = builder.build()
        paragraph.layout(width)
        return paragraph
      } finally {
        builder.delete()
      }
    }
    return { align, textColor, paragraphAt }
  }

  private static textDecoration(backend: CanvasKit, style: number, enabled: boolean): number {
    if (!enabled) return 0
    return (
      ((style & 4) !== 0 ? backend.UnderlineDecoration : 0) |
      ((style & 64) !== 0 ? backend.LineThroughDecoration : 0)
    )
  }

  private static pushTextStyle(
    builder: ParagraphBuilder,
    backend: CanvasKit,
    runStyle: InstanceType<CanvasKit['TextStyle']>,
    brush: Option.Option<TextPaint>,
  ): void {
    if (Option.isNone(brush)) {
      builder.pushStyle(runStyle)
      return
    }
    const background: Paint = new backend.Paint()
    try {
      background.setColor(backend.TRANSPARENT)
      builder.pushPaintStyle(runStyle, brush.value.paint, background)
    } finally {
      background.delete()
    }
  }

  private static labelHeight(paragraph: Paragraph, availableHeight: number): Option.Option<number> {
    let visibleText: boolean = false
    let visibleHeight: number = 0
    for (const line of paragraph.getLineMetrics()) {
      if (visibleHeight + line.height > availableHeight) break
      visibleHeight += line.height
      if (line.endExcludingWhitespaces > line.startIndex && line.width > 0) visibleText = true
    }
    return visibleText ? Option.some(visibleHeight) : Option.none()
  }

  private static drawText(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    viewport: TextViewport,
    visibleHeight: number,
    paragraph: Paragraph,
    selectedSize: number,
    paragraphAt: ParagraphLayout,
    textColor: CanvasColor,
  ): void {
    const { layout }: CanvasLayoutNode = node
    const { backend, canvas }: CanvasDrawContext = session
    const { width: textWidth, inset: textInset, align, textPro }: TextViewport = viewport
    const textTop: number = ((layout.height - visibleHeight) * Math.floor(align / 3)) / 2
    canvas.save()
    try {
      if (!textPro)
        canvas.clipRect(
          backend.XYWHRect(textInset, 0, textWidth, layout.height),
          backend.ClipOp.Intersect,
          true,
        )
      if (visibleHeight < paragraph.getHeight())
        canvas.clipRect(
          backend.XYWHRect(0, textTop, layout.width, visibleHeight),
          backend.ClipOp.Intersect,
          false,
        )
      if (
        CpuCanvasNodes.drawTextEffects(
          node,
          session,
          paragraph,
          selectedSize,
          textTop,
          paragraphAt,
          textColor,
        )
      )
        return
      canvas.drawParagraph(paragraph, textInset, textTop)
    } finally {
      canvas.restore()
    }
  }

  private static drawTextEffects(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    paragraph: Paragraph,
    selectedSize: number,
    textTop: number,
    paragraphAt: ParagraphLayout,
    textColor: CanvasColor,
  ): boolean {
    const { effective, layout }: CanvasLayoutNode = node
    if (!('faceDilate' in effective)) return false
    const { backend, canvas }: CanvasDrawContext = session
    const distance: number = Option.match(effective.outlineDistance, {
      onNone: (): number => 0,
      onSome: ({ x }: Vector3): number => Math.abs(x),
    })
    const outline: number =
      distance === 0 ? Option.getOrElse(effective.outlineWidth, (): number => 0) : distance
    const dilate: number = Math.max(
      0,
      Option.getOrElse(effective.faceDilate, (): number => 0),
    )
    if (outline > 0 || dilate > 0) {
      const color: CanvasColor = session.color(
        outline > 0
          ? Option.getOrElse(effective.outlineColor, (): CanvasColor => ({
              r: 0,
              g: 0,
              b: 0,
              a: 0,
              palette: Option.none(),
            }))
          : textColor,
        node.nodeIndices,
      )
      const paint: Paint = new backend.Paint()
      try {
        paint.setAntiAlias(true)
        paint.setStyle(backend.PaintStyle.Stroke)
        paint.setStrokeWidth((Math.max(0, outline) + dilate) * selectedSize * 0.1)
        paint.setColor(backend.Color4f(color.r, color.g, color.b, color.a))
        const stroke: Paragraph = paragraphAt(
          selectedSize,
          layout.width,
          Option.some({ paint, stroke: true }),
        )
        try {
          canvas.drawParagraph(stroke, 0, textTop)
        } finally {
          stroke.delete()
        }
      } finally {
        paint.delete()
      }
    }
    if (Option.contains(effective.vertexGradientEnabled, true)) {
      CpuCanvasNodes.textGradient(node, session, paragraph, textTop, [
        effective.gradientBottomLeft,
        effective.gradientTopLeft,
        effective.gradientTopRight,
        effective.gradientBottomRight,
      ])
      return true
    }
    return false
  }

  private static textShadows(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    size: number,
    textColor: CanvasColor,
  ): TextShadow[] {
    const shadows: TextShadow[] = CpuCanvasNodes.labelShadows(node, session, size, textColor)
    const { effective }: CanvasLayoutNode = node
    if ('glowEnabled' in effective) {
      const { backend }: CanvasDrawContext = session
      const unit: number = size * 0.1
      if (Option.contains(effective.underlayEnabled, true)) {
        const underlay: Color = CpuCanvasNodes.textShadowColor(
          effective.underlayColor,
          backend.TRANSPARENT,
          node,
          session,
        )
        const underlayOffset: Vector3 = Option.getOrElse(effective.underlayOffset, (): Vector3 => ({
          x: 0,
          y: 0,
          z: 0,
        }))
        shadows.push({
          color: underlay,
          offset: [underlayOffset.x * unit, -underlayOffset.y * unit],
          blurRadius: (Option.getOrElse(effective.underlaySoftness, (): number => 0) * unit) / 2,
        })
      }
      if (Option.contains(effective.glowEnabled, true)) {
        const glow: Color = CpuCanvasNodes.textShadowColor(
          effective.glowColor,
          backend.WHITE,
          node,
          session,
        )
        const offset: number = Option.getOrElse(effective.glowOffset, (): number => 0) * unit
        shadows.push({
          color: glow,
          offset: [offset, offset],
          blurRadius: (Option.getOrElse(effective.glowOuter, (): number => 0) * unit) / 2,
        })
      }
    }
    return shadows
  }

  private static textShadowColor(
    field: Option.Option<CanvasColor>,
    defaultColor: Color,
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
  ): Color {
    if (Option.isNone(field)) return defaultColor
    const { r, g, b, a }: CanvasColor = session.color(field.value, node.nodeIndices)
    return session.backend.Color4f(r, g, b, a)
  }

  private static labelShadows(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    size: number,
    textColor: CanvasColor,
  ): TextShadow[] {
    const { effective }: CanvasLayoutNode = node
    if (node.type !== CanvasComponentType.UILabel || !('outlineWidth' in effective)) return []
    const { backend }: CanvasDrawContext = session
    const shadows: TextShadow[] = []
    const outline: Option.Option<CanvasColor> = Option.map(
      effective.outlineColor,
      (color: CanvasColor): CanvasColor => session.color(color, node.nodeIndices),
    )
    const offset: Option.Option<Vector3> = effective.outlineDistance
    const useExplicitOutline: boolean =
      Option.exists(outline, (value: CanvasColor): boolean => value.a > 0) &&
      Option.exists(offset, ({ x, y }: Vector3): boolean => x !== 0 || y !== 0)
    const width: number = Option.getOrElse(effective.outlineWidth, (): number => 0) * size * 0.1
    const { x: horizontalOffset, y: verticalOffset }: Vector3 = useExplicitOutline
      ? Option.getOrThrow(offset)
      : { x: width, y: width, z: 0 }
    if (horizontalOffset !== 0 || verticalOffset !== 0) {
      const { r, g, b, a }: CanvasColor = useExplicitOutline
        ? Option.getOrThrow(outline)
        : session.color(textColor, node.nodeIndices)
      const color: ReturnType<CanvasKit['Color4f']> = backend.Color4f(r, g, b, a)
      for (const horizontal of [horizontalOffset, -horizontalOffset])
        for (const vertical of [verticalOffset, -verticalOffset])
          shadows.push({ color, offset: [horizontal, vertical], blurRadius: 0 })
    }
    return shadows
  }

  private static fitText(
    paragraphAt: ParagraphLayout,
    fits: (paragraph: Paragraph) => boolean,
    width: number,
    maximum: number,
    minimum: number,
    bestFit: boolean,
    textPro: boolean,
  ): FittedText {
    let paragraph: Paragraph = paragraphAt(maximum, width, Option.none())
    let size: number = maximum
    try {
      if (!bestFit || fits(paragraph) || maximum <= minimum) return { paragraph, size }
      const smallest: Paragraph = paragraphAt(minimum, width, Option.none())
      paragraph.delete()
      paragraph = smallest
      size = minimum
      let low: number = minimum
      let high: number = maximum
      while (high - low > 1) {
        const middle: number = (low + high) / 2
        const candidate: number = textPro ? middle : Math.floor(middle)
        const trial: Paragraph = paragraphAt(candidate, width, Option.none())
        if (fits(trial)) {
          paragraph.delete()
          paragraph = trial
          size = candidate
          low = candidate
        } else {
          trial.delete()
          high = candidate
        }
      }
      return { paragraph, size }
    } catch (cause: unknown) {
      paragraph.delete()
      throw cause
    }
  }

  private static textGradient(
    { nodeIndices, textRuns }: CanvasLayoutNode,
    session: CanvasDrawContext,
    paragraph: Paragraph,
    top: number,
    corners: readonly Option.Option<CanvasColor>[],
  ): void {
    const { backend, canvas }: CanvasDrawContext = session
    const vertexColor: readonly number[][] = corners.map(
      (corner: Option.Option<CanvasColor>): number[] => {
        const color: CanvasColor = session.color(
          Option.getOrElse(corner, (): CanvasColor => ({
            r: 1,
            g: 1,
            b: 1,
            a: 1,
            palette: Option.none(),
          })),
          nodeIndices,
        )
        return [color.r, color.g, color.b, color.a]
      },
    )
    const positions: number[] = []
    const colors: number[] = []
    const length: number = textRuns.reduce(
      (total: number, run: CanvasLayoutNode['textRuns'][number]): number => total + run.text.length,
      0,
    )
    for (let index: number = 0; index < length;) {
      const glyph: ReturnType<Paragraph['getGlyphInfoAt']> = paragraph.getGlyphInfoAt(index)
      if (glyph === null) {
        index += 1
        continue
      }
      const { graphemeLayoutBounds: bounds, graphemeClusterTextRange: range }: GlyphInfo = glyph
      const coordinates: readonly number[] = Array.from(bounds)
      const left: number = EffectArray.getUnsafe(coordinates, 0)
      const upper: number = EffectArray.getUnsafe(coordinates, 1)
      const right: number = EffectArray.getUnsafe(coordinates, 2)
      const lower: number = EffectArray.getUnsafe(coordinates, 3)
      if (right > left && lower > upper) {
        positions.push(
          left,
          lower + top,
          left,
          upper + top,
          right,
          upper + top,
          right,
          upper + top,
          right,
          lower + top,
          left,
          lower + top,
        )
        for (const corner of [0, 1, 2, 2, 3, 0])
          colors.push(...EffectArray.getUnsafe(vertexColor, corner))
      }
      index = range.end
    }
    if (positions.length === 0) {
      canvas.drawParagraph(paragraph, 0, top)
      return
    }
    const mesh: Vertices = backend.MakeVertices(
      backend.VertexMode.Triangles,
      positions,
      null,
      Float32Array.from(colors),
    )
    const paint: Paint = new backend.Paint()
    canvas.saveLayer()
    try {
      canvas.drawParagraph(paragraph, 0, top)
      paint.setBlendMode(backend.BlendMode.Modulate)
      canvas.drawVertices(mesh, backend.BlendMode.Dst, paint)
    } finally {
      canvas.restore()
      paint.delete()
      mesh.delete()
    }
  }
}
