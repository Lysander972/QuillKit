import { Failure } from '../../foundation/failures/Failure.ts'
import type { Canvas } from 'canvaskit-wasm'
import type { CanvasLayoutNode } from './CpuCanvasLayout.ts'
import type { CanvasDrawContext, CanvasRenderResult } from './RenderContracts.ts'
import { CpuCanvasNodes } from './CpuCanvasNodes.ts'
import { Array as EffectArray, Option } from 'effect'
import type { LayoutRect } from './CanvasTypesBase.ts'
import type { CanvasStencil } from './CanvasStencil.ts'
import { CanvasComponentType } from '../CanvasTags.ts'

/** @anchor canvas-render-node-render-order */
export class CanvasNodeDispatch {
  private constructor() {}

  /** @anchor canvas-render-node-render-order */
  public static draw(
    node: CanvasLayoutNode,
    session: CanvasDrawContext,
    nodes: Option.Option<{ push(node: CanvasRenderResult['nodes'][number]): number }>,
  ): void {
    const canvas: Canvas = session.canvas
    const { left, top, rot, width, height, transformOriginX, transformOriginY }: LayoutRect =
      node.layout
    const parent: Option.Option<number[]> = Option.map(nodes, (): number[] =>
      session.backend.Matrix.mapPoints(canvas.getTotalMatrix(), [
        node.parentOrigin.x,
        node.parentOrigin.y,
      ]),
    )
    canvas.save()
    try {
      canvas.translate(left, top)
      canvas.rotate(-rot, (width * transformOriginX) / 100, (height * transformOriginY) / 100)
      if (Option.isSome(nodes)) {
        const parentPoint: number[] = Option.getOrThrow(parent)
        const corners: number[] = session.backend.Matrix.mapPoints(canvas.getTotalMatrix(), [
          0,
          0,
          width,
          0,
          width,
          height,
          0,
          height,
          (width * transformOriginX) / 100,
          (height * transformOriginY) / 100,
        ])
        const point: (index: number) => { readonly x: number; readonly y: number } = (
          index: number,
        ): { readonly x: number; readonly y: number } => ({
          x: EffectArray.getUnsafe(corners, index * 2),
          y: EffectArray.getUnsafe(corners, index * 2 + 1),
        })
        nodes.value.push({
          nodeIndices: node.nodeIndices,
          name: node.effective.name,
          type: node.type,
          corners: [point(0), point(1), point(2), point(3)],
          parentOrigin: {
            x: EffectArray.getUnsafe(parentPoint, 0),
            y: EffectArray.getUnsafe(parentPoint, 1),
          },
          nodeOrigin: point(4),
        })
      }
      const masksChildren: boolean =
        'mask' in node.effective && Option.isSome(node.effective.mask) && node.children.length > 0
      let stencil: Option.Option<CanvasStencil>
      try {
        stencil = CpuCanvasNodes.draw(node, session, masksChildren)
      } catch (cause: unknown) {
        throw new Failure(
          'canvas-draw-node',
          'Canvas 节点绘制失败：' +
            node.effective.name +
            ' [' +
            node.nodeIndices.join('.') +
            ']：' +
            String(cause),
          { nodeName: node.effective.name, nodeIndices: node.nodeIndices },
          { cause },
        )
      }
      if (node.type === CanvasComponentType.ScrollRect)
        canvas.clipRect(
          session.backend.XYWHRect(0, 0, width, height),
          session.backend.ClipOp.Intersect,
          false,
        )
      if (Option.isSome(stencil)) {
        try {
          stencil.value.clip(session)
        } finally {
          stencil.value.close()
        }
      } else if (masksChildren)
        canvas.clipRect(
          session.backend.XYWHRect(0, 0, 0, 0),
          session.backend.ClipOp.Intersect,
          false,
        )
      for (const child of node.children) CanvasNodeDispatch.draw(child, session, nodes)
    } finally {
      canvas.restore()
    }
  }
}
