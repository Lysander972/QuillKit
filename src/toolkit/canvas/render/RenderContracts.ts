import type { CanvasDocument } from '../CanvasValues.ts'
import type {
  Blender,
  Canvas,
  CanvasKit,
  FontMetrics,
  FontStyle,
  Image,
  RuntimeEffect,
  TypefaceFontProvider,
  CanvasKitInitOptions,
} from 'canvaskit-wasm'
import { Option } from 'effect'
import { z } from 'zod'
import type { CanvasUISchema } from './CanvasViewSchema.ts'
import type { CanvasColor } from './CanvasTypesBase.ts'

/** @anchor canvas-render-cpu-boundary */
export class CanvasKitInitialization {
  private constructor() {}

  /**
   * @anchor canvas-render-cpu-boundary
   * @external-input-exempt CanvasKit 的 CommonJS 默认导入由上游声明为 any。
   */
  public static parse(value: unknown): (options: CanvasKitInitOptions) => Promise<CanvasKit> {
    return z
      .custom<(options: CanvasKitInitOptions) => Promise<CanvasKit>>(
        (input: unknown): boolean => typeof input === 'function',
      )
      .parse(value)
  }
}

/** @anchor canvas-render-cpu-boundary */
export interface CanvasViewport {
  readonly width: number
  readonly height: number
}

/** @anchor canvas-render-cpu-boundary */
export enum CanvasResourceKind {
  Image = 'image',
  SpineAtlas = 'spine-atlas',
  SpineBinary = 'spine-binary',
  SpineJson = 'spine-json',
}

export class CanvasResourceFormats {
  private static readonly kinds: ReadonlyMap<string, CanvasResourceKind> = new Map([
    ['.png', CanvasResourceKind.Image],
    ['.jpg', CanvasResourceKind.Image],
    ['.jpeg', CanvasResourceKind.Image],
    ['.webp', CanvasResourceKind.Image],
    ['.atlas', CanvasResourceKind.SpineAtlas],
    ['.skel', CanvasResourceKind.SpineBinary],
    ['.json', CanvasResourceKind.SpineJson],
  ])

  private constructor() {}

  public static kind(extension: string): Option.Option<CanvasResourceKind> {
    return Option.fromUndefinedOr(CanvasResourceFormats.kinds.get(extension))
  }
}

/** @anchor canvas-render-cpu-boundary */
export interface CanvasResource {
  readonly guid: string
  readonly sourceRelativePath: string
  readonly revision: string
  readonly kind: CanvasResourceKind
  readonly bytes: Uint8Array
  readonly textureMaxSize: Option.Option<number>
  readonly imageSlices: import('../ImageSlice.ts').ImageSlices
}

/**
 * @anchor canvas-render-cpu-boundary
 * @anchor canvas-render-resource-build
 */
export interface CanvasFont {
  readonly name: string
  readonly revision: string
  readonly bytes: Uint8Array
}

/**
 * @anchor canvas-render-cpu-boundary
 * @anchor canvas-render-guid-resolution
 * @anchor canvas-render-guid-preview-modes
 */
export interface CanvasRenderInput {
  readonly document: CanvasDocument
  readonly viewport: CanvasViewport
  readonly resources: readonly CanvasResource[]
  readonly palette: ReadonlyMap<string, CanvasColor>
  readonly fonts: readonly CanvasFont[]
  readonly timeSeconds: number
}

/** @anchor canvas-render-cpu-boundary */
export interface CanvasDrawContext {
  readonly backend: CanvasKit
  readonly canvas: Canvas
  readonly timeSeconds: number
  readonly fontNames: readonly string[]
  color(value: CanvasColor, nodeIndices: readonly number[]): CanvasColor
  fonts(): TypefaceFontProvider
  textMetrics(style: FontStyle): FontMetrics
  invisibleText(node: Pick<CanvasRenderNode, 'name' | 'nodeIndices'>, fontSize: number): void
  imageBlender(): Blender
  spineAdditiveBlender(): Blender
  imageSampling(): RuntimeEffect
  rawImageTint(color: CanvasColor): Blender
  proceduralImage(): RuntimeEffect
  spine(nodeIndices: readonly number[], load: () => SpineDrawing): SpineDrawing
  spineTexture(guid: string): Image
  resource(guid: string, kind: CanvasResourceKind): CanvasResource
  image(guid: string, nodeIndices: readonly number[]): Image
  imageSlices(guid: string): import('../ImageSlice.ts').ImageSlices
}

export interface SpineDrawing {
  readonly animated: boolean
  draw(session: CanvasDrawContext): void
  close(): void
}

/**
 * @anchor canvas-render-cpu-boundary
 * @anchor canvas-render-error-report
 */
export interface CanvasRenderDiagnostic {
  readonly code: string
  readonly message: string
  readonly nodeIndices: readonly number[]
  readonly resourceGuid: Option.Option<string>
  readonly sourceRelativePath: Option.Option<string>
}

/** @anchor canvas-render-cpu-boundary */
interface CanvasRenderPoint {
  readonly x: number
  readonly y: number
}

/** @anchor canvas-render-cpu-boundary */
interface CanvasRenderNode {
  readonly nodeIndices: readonly number[]
  readonly name: string
  readonly type: keyof CanvasUISchema
  readonly parentOrigin: CanvasRenderPoint
  readonly nodeOrigin: CanvasRenderPoint
  readonly corners: readonly [
    CanvasRenderPoint,
    CanvasRenderPoint,
    CanvasRenderPoint,
    CanvasRenderPoint,
  ]
}

/** @anchor canvas-render-cpu-boundary */
export interface CanvasRasterResult {
  readonly png: Uint8Array
  readonly diagnostics: readonly CanvasRenderDiagnostic[]
}

/** @anchor canvas-render-cpu-boundary */
export interface CanvasRenderResult extends CanvasRasterResult {
  readonly width: number
  readonly height: number
  readonly nodes: readonly CanvasRenderNode[]
  readonly animated: boolean
  readonly resourceFingerprint: string
}

/** @anchor canvas-render-rich-text */
export interface CanvasTextRun {
  readonly text: string
  readonly size: Option.Option<number>
  readonly color: Option.Option<CanvasColor>
}
