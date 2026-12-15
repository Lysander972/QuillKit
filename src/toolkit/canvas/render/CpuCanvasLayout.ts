import { Failure } from '../../foundation/failures/Failure.ts'
import { Array as EffectArray, Option } from 'effect'
import { ExtentType, TextAnchor, UIInputContentType } from '../CanvasEnums.ts'
import type { CanvasNode } from '../CanvasValues.ts'
import type { CanvasViewport } from './RenderContracts.ts'
import type { LayoutRect, Vector3 } from './CanvasTypesBase.ts'
import type { ValidatedCanvasNode } from './CanvasDocumentValidator.ts'
import { CanvasComponentType } from '../CanvasTags.ts'
import type { CanvasUISchema, UIRectSchema } from './CanvasViewSchema.ts'
import { RichTextParser } from './CanvasRuntimeUtils.ts'

/** @anchor canvas-render-layout @anchor canvas-render-layer-responsibilities @anchor canvas-render-runtime-fields */
export interface CanvasLayoutNode {
  readonly source: CanvasNode
  readonly type: ValidatedCanvasNode['type']
  readonly effective: CanvasUISchema[CanvasComponentType]
  readonly textRuns: ReturnType<typeof RichTextParser.parse>
  readonly nodeIndices: readonly number[]
  readonly layout: LayoutRect
  readonly parentOrigin: Pick<Vector3, 'x' | 'y'>
  readonly resolvedLayoutSize: Vector3
  readonly children: readonly CanvasLayoutNode[]
}

interface CanvasLayoutFailure {
  readonly nodeIndices: readonly number[]
  readonly computed: LayoutRect
  readonly message: string
}

interface AxisLayout {
  readonly start: number
  readonly extent: number
}

interface ChildRect {
  readonly node: ValidatedCanvasNode
  readonly rect: LayoutRect
}

/** @anchor canvas-render-layout */
export class CpuCanvasLayout {
  private static readonly origin: Vector3 = { x: 0, y: 0, z: 0 }
  private static readonly defaultSize: Vector3 = { x: 100, y: 100, z: 0 }

  private constructor() {}

  /** @anchor canvas-render-layout @anchor canvas-render-child-layout @anchor canvas-render-text-measurement */
  public static layout(
    nodes: readonly ValidatedCanvasNode[],
    viewport: CanvasViewport,
  ): readonly CanvasLayoutNode[] {
    return CpuCanvasLayout.children(nodes, viewport, Option.none(), [])
  }

  /** @anchor canvas-render-layout-diagnostics */
  public static diagnostic(
    node: Pick<CanvasLayoutNode, 'layout' | 'nodeIndices'>,
  ): Option.Option<CanvasLayoutFailure> {
    const { width, height, left, top }: LayoutRect = node.layout
    return [width, height, left, top].every(Number.isFinite) && width >= 0 && height >= 0
      ? Option.none()
      : Option.some({
          nodeIndices: node.nodeIndices,
          computed: node.layout,
          message: 'Canvas 节点布局尺寸无效',
        })
  }

  private static children(
    nodes: readonly ValidatedCanvasNode[],
    parent: CanvasViewport,
    fields: Option.Option<CanvasUISchema[CanvasComponentType]>,
    ancestor: readonly number[],
  ): readonly CanvasLayoutNode[] {
    const positioned: ChildRect[] = nodes.map((node: ValidatedCanvasNode): ChildRect => ({
      node,
      rect: CpuCanvasLayout.rect(node.fields, parent),
    }))
    const arranged: readonly ChildRect[] =
      Option.isSome(fields) &&
      'layoutPadding' in fields.value &&
      Option.isSome(fields.value.layoutPadding)
        ? CpuCanvasLayout.arrange(
            positioned,
            parent,
            fields.value,
            fields.value.layoutPadding.value,
          )
        : positioned
    return arranged.map(({ node, rect }: ChildRect, index: number): CanvasLayoutNode => {
      const initial: LayoutRect = EffectArray.getUnsafe(positioned, index).rect
      const nodeIndices: readonly number[] = [...ancestor, index]
      const diagnostic: Option.Option<CanvasLayoutFailure> = CpuCanvasLayout.diagnostic({
        layout: rect,
        nodeIndices,
      })
      if (Option.isSome(diagnostic))
        throw Object.assign(
          new Failure(
            'cpu-canvas-layout',
            diagnostic.value.message + ': ' + nodeIndices.join('.'),
            { message: diagnostic.value.message, nodeIndices },
          ),
          diagnostic.value,
        )
      const effective: CanvasUISchema[CanvasComponentType] = node.fields
      const content: Option.Option<string> =
        'label' in effective
          ? effective.label
          : 'text' in effective
            ? effective.text
            : Option.none()
      return {
        source: node.source,
        type: node.type,
        effective,
        nodeIndices,
        layout: rect,
        parentOrigin: CpuCanvasLayout.parentOrigin(effective, parent),
        textRuns: Option.match(content, {
          onNone: (): readonly [] => [],
          onSome: (value: string): ReturnType<typeof RichTextParser.parse> =>
            RichTextParser.parse(
              'contentType' in effective &&
                Option.contains(effective.contentType, UIInputContentType.PASSWORD)
                ? value.replace(/[^\n]/gu, '•')
                : 'label' in effective
                  ? value.replaceAll('\\n', '\n')
                  : value,
            ),
        }),
        resolvedLayoutSize: { x: initial.width, y: initial.height, z: 0 },
        children: CpuCanvasLayout.children(
          node.children,
          rect,
          Option.some(effective),
          nodeIndices,
        ),
      }
    })
  }

  private static parentOrigin(
    fields: CanvasUISchema[CanvasComponentType],
    parent: CanvasViewport,
  ): CanvasLayoutNode['parentOrigin'] {
    const anchor: TextAnchor = Option.getOrElse(
      fields.parentAnchor,
      (): TextAnchor => TextAnchor.LOWER_LEFT,
    )
    return { x: (parent.width * (anchor % 3)) / 2, y: (parent.height * Math.floor(anchor / 3)) / 2 }
  }

  private static rect(
    fields: CanvasUISchema[CanvasComponentType],
    parent: CanvasViewport,
  ): LayoutRect {
    const anchor: TextAnchor = Option.getOrElse(
      fields.anchor,
      (): TextAnchor => TextAnchor.LOWER_LEFT,
    )
    const parentOrigin: CanvasLayoutNode['parentOrigin'] = CpuCanvasLayout.parentOrigin(fields, {
      width: 1,
      height: 1,
    })
    const x: number = parentOrigin.x
    const y: number = 1 - parentOrigin.y
    const ax: number = (anchor % 3) / 2
    const ay: number = 1 - Math.floor(anchor / 3) / 2
    const current: Vector3 = Option.getOrElse(fields.pos, (): Vector3 =>
      Option.getOrElse(
        Option.map(fields.legacyPos, (pos: Vector3): Vector3 => ({
          x: x === 1 ? -pos.x : pos.x,
          y: y === 1 ? -pos.y : pos.y,
          z: pos.z,
        })),
        (): Vector3 => CpuCanvasLayout.origin,
      ),
    )
    const size: Vector3 = Option.getOrElse(fields.size, (): Vector3 => CpuCanvasLayout.defaultSize)
    const widthMode: ExtentType = Option.getOrElse(
      fields.widthExtend,
      (): ExtentType => ExtentType.ABSOLUTE,
    )
    const heightMode: ExtentType = Option.getOrElse(
      fields.heightExtend,
      (): ExtentType => ExtentType.ABSOLUTE,
    )
    if (widthMode === ExtentType.ASPECT && heightMode === ExtentType.ASPECT)
      throw new Failure('cpu-canvas-layout', 'Canvas 两轴不能同时按宽高比伸展', {})
    if (
      (widthMode === ExtentType.ASPECT && size.x <= 0) ||
      (heightMode === ExtentType.ASPECT && size.y <= 0)
    )
      throw new Failure('cpu-canvas-layout', 'Canvas 宽高比必须为正数', { name: fields.name })
    const horizontal: AxisLayout = CpuCanvasLayout.axis(
      widthMode,
      size.x,
      parent.width,
      x,
      ax,
      current.x,
    )
    const vertical: AxisLayout = CpuCanvasLayout.axis(
      heightMode,
      size.y,
      parent.height,
      y,
      ay,
      current.y,
    )
    const width: number =
      widthMode === ExtentType.ASPECT ? size.x * vertical.extent : horizontal.extent
    const height: number =
      heightMode === ExtentType.ASPECT ? horizontal.extent / size.y : vertical.extent
    const left: number =
      widthMode === ExtentType.ASPECT ? parent.width * x + current.x - ax * width : horizontal.start
    const bottom: number =
      heightMode === ExtentType.ASPECT
        ? parent.height * y + current.y - ay * height
        : vertical.start
    return {
      left,
      top: parent.height - bottom - height,
      width,
      height,
      rot: Option.getOrElse(fields.rot, (): number => 0),
      transformOriginX: ax * 100,
      transformOriginY: (1 - ay) * 100,
    }
  }

  private static axis(
    mode: ExtentType,
    size: number,
    parent: number,
    parentPivot: number,
    pivot: number,
    position: number,
  ): AxisLayout {
    if (mode === ExtentType.TO_EDGE) {
      const delta: number = pivot === 0.5 ? -2 * size : -size + (2 * pivot - 1) * position
      return {
        start: (parentPivot - pivot) * parent + position - pivot * delta,
        extent: parent + delta,
      }
    }
    const extent: number = mode === ExtentType.PERCENT ? parent * size : size
    return { start: parentPivot * parent + position - pivot * extent, extent }
  }

  private static arrange(
    children: readonly ChildRect[],
    parent: CanvasViewport,
    fields: UIRectSchema,
    padding: Vector3,
  ): readonly ChildRect[] {
    if (children.length === 0) return children
    const align: TextAnchor = Option.getOrElse(
      fields.childAlignment,
      (): TextAnchor => TextAnchor.UPPER_CENTER,
    )
    const alignX: number = (align % 3) / 2
    const alignY: number = Math.floor(align / 3) / 2
    const paddingX: number = Math.trunc(padding.x)
    const paddingY: number = Math.trunc(padding.y)
    const width: number = parent.width - paddingX * 2
    const height: number = parent.height - paddingY * 2
    if (Option.isSome(fields.cellSize)) {
      const size: Vector3 = fields.cellSize.value
      const gap: Vector3 = Option.getOrThrow(fields.layoutSpacing)
      if (size.x <= 0 || size.y <= 0 || size.x + gap.x <= 0 || size.y + gap.y <= 0)
        throw new Failure('cpu-canvas-layout', 'Canvas Grid 单元尺寸无效', {})
      const cols: number = Math.min(
        children.length,
        Math.max(1, Math.floor((width + gap.x + 0.001) / (size.x + gap.x))),
      )
      const rows: number = Math.ceil(children.length / cols)
      const left: number = paddingX + (width - cols * size.x - (cols - 1) * gap.x) * alignX
      const top: number = paddingY + (height - rows * size.y - (rows - 1) * gap.y) * alignY
      return children.map(({ node, rect }: ChildRect, index: number): ChildRect => ({
        node,
        rect: {
          ...rect,
          width: size.x,
          height: size.y,
          left: left + (index % cols) * (size.x + gap.x),
          top:
            top +
            (alignY === 1 ? rows - 1 - Math.floor(index / cols) : Math.floor(index / cols)) *
              (size.y + gap.y),
        },
      }))
    }
    const vertical: boolean = Option.isSome(fields.verticalSpacing)
    const gap: number = vertical
      ? Option.getOrThrow(fields.verticalSpacing)
      : Option.getOrThrow(fields.horizontalSpacing)
    const total: number = children.reduce(
      (sum: number, { rect }: ChildRect): number => sum + (vertical ? rect.height : rect.width),
      (children.length - 1) * gap,
    )
    const available: number = vertical ? height : width
    let offset: number =
      (vertical ? paddingY : paddingX) + (available - total) * (vertical ? alignY : alignX)
    return children.map(({ node, rect }: ChildRect): ChildRect => {
      const left: number = vertical ? paddingX + (width - rect.width) * alignX : offset
      const top: number = vertical ? offset : paddingY + (height - rect.height) * alignY
      offset += (vertical ? rect.height : rect.width) + gap
      return { node, rect: { ...rect, left, top } }
    })
  }
}
