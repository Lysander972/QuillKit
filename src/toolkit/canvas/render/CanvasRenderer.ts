import type { CanvasKit } from 'canvaskit-wasm'
import type {
  CanvasFont,
  CanvasViewport,
  CanvasRasterResult,
  CanvasRenderDiagnostic,
  CanvasRenderInput,
  CanvasRenderResult,
} from './RenderContracts.ts'
import { CpuRenderSession } from './CpuRenderSession.ts'
import { CpuRasterSurface } from './CpuRasterSurface.ts'
import { CpuCanvasLayout, type CanvasLayoutNode } from './CpuCanvasLayout.ts'
import { CpuCanvasNodes } from './CpuCanvasNodes.ts'
import { CanvasDocumentValidator } from './CanvasDocumentValidator.ts'
import { CanvasComponentType } from '../CanvasTags.ts'

interface CanvasLayoutInput {
  readonly document: CanvasRenderInput['document']
  readonly viewport: CanvasRenderInput['viewport']
}

interface CanvasTextInput {
  readonly viewport: CanvasRenderInput['viewport']
  readonly fonts: CanvasRenderInput['fonts']
}

/**
 * @anchor canvas-render-cpu-boundary
 * @anchor canvas-render-module-flow
 * @anchor canvas-render-source-layout
 */
export class CanvasRenderer {
  private constructor() {}

  public static readonly textInspectionViewport: CanvasViewport = { width: 1080, height: 2160 }

  public static previewWarnings(diagnostics: readonly CanvasRenderDiagnostic[]): readonly string[] {
    return diagnostics
      .filter(
        (diagnostic: CanvasRenderDiagnostic): boolean =>
          diagnostic.code !== 'load-image-fallback-white',
      )
      .map((diagnostic: CanvasRenderDiagnostic): string => diagnostic.message)
  }

  public static validateFonts(fonts: readonly CanvasFont[], backend: CanvasKit): void {
    CpuRenderSession.openFonts(fonts, backend).delete()
  }

  public static inspectText(
    input: Pick<CanvasRenderInput, 'document' | 'viewport' | 'fonts'>,
    backend: CanvasKit,
  ): readonly CanvasRenderDiagnostic[] {
    const roots: readonly CanvasLayoutNode[] = CanvasRenderer.layout(input)
    const session: CpuRenderSession = CanvasRenderer.openTextInspection(input, backend)
    try {
      return CanvasRenderer.inspectLayoutText(roots, session)
    } finally {
      session.close()
    }
  }

  public static layout(input: CanvasLayoutInput): readonly CanvasLayoutNode[] {
    return CpuCanvasLayout.layout(CanvasDocumentValidator.validate(input.document), input.viewport)
  }

  public static openTextInspection(input: CanvasTextInput, backend: CanvasKit): CpuRenderSession {
    return CpuRenderSession.create(
      {
        viewport: input.viewport,
        fonts: input.fonts,
        resources: [],
        palette: new Map(),
        timeSeconds: 0,
      },
      backend,
      (): CpuRasterSurface => CpuRasterSurface.create(backend, { width: 1, height: 1 }),
    )
  }

  public static inspectLayoutText(
    roots: readonly CanvasLayoutNode[],
    session: CpuRenderSession,
  ): readonly CanvasRenderDiagnostic[] {
    const work: CanvasLayoutNode[] = [...roots]
    let diagnostics: readonly CanvasRenderDiagnostic[]
    try {
      for (const node of work) {
        if (node.type === CanvasComponentType.UILabel || node.type === CanvasComponentType.TextPro)
          CpuCanvasNodes.text(node, session, false)
        for (const child of node.children) work.push(child)
      }
    } finally {
      diagnostics = session.takeDiagnostics()
    }
    return diagnostics.filter(
      (diagnostic: CanvasRenderDiagnostic): boolean =>
        diagnostic.code === 'LINT-CANVAS-TEXT-INVISIBLE',
    )
  }

  /**
   * @anchor canvas-render-cpu-boundary
   * @anchor canvas-render-dom-pipeline
   */
  public static async render(
    input: CanvasRenderInput,
    backend: CanvasKit,
  ): Promise<CanvasRenderResult> {
    const { createHash }: typeof import('node:crypto') = await import('node:crypto')
    return CpuRenderSession.draw(
      input,
      backend,
      (): CpuRasterSurface => CpuRasterSurface.create(backend, input.viewport),
      (session: CpuRenderSession, nodes: CanvasRenderResult['nodes']): CanvasRenderResult =>
        session.finish(nodes, createHash('sha256')),
    )
  }

  public static firstFrame(input: CanvasRenderInput, backend: CanvasKit): CanvasRasterResult {
    return CpuRenderSession.draw(
      input,
      backend,
      (): CpuRasterSurface => CpuRasterSurface.create(backend, input.viewport),
      (session: CpuRenderSession): CanvasRasterResult => ({
        png: session.surface.encodePng(),
        diagnostics: session.diagnostics(),
      }),
      false,
    )
  }
}
