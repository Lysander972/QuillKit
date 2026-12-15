import { Failure, FailureGroup, WorkspaceFailure } from '../../foundation/failures/Failure.ts'
import type { Hash } from 'node:crypto'
import { Array as EffectArray, Option } from 'effect'
import type {
  Blender,
  Canvas,
  CanvasKit,
  Font,
  FontMetrics,
  FontStyle,
  Image,
  ImageInfo,
  MallocObj,
  RuntimeEffect,
  Typeface,
  TypefaceFontProvider,
} from 'canvaskit-wasm'
import type { CanvasColor } from './CanvasTypesBase.ts'
import type {
  CanvasDrawContext,
  CanvasFont,
  CanvasResource,
  CanvasRenderInput,
  CanvasRenderResult,
  SpineDrawing,
} from './RenderContracts.ts'
import { CpuRasterSurface } from './CpuRasterSurface.ts'
import { CanvasDocumentValidator } from './CanvasDocumentValidator.ts'
import { CpuCanvasLayout } from './CpuCanvasLayout.ts'
import { CanvasNodeDispatch } from './CanvasNodeDispatch.ts'
import type { CanvasLayoutNode } from './CpuCanvasLayout.ts'
import { CanvasResourceKind } from './RenderContracts.ts'

enum EffectKind {
  Shader = 'shader',
  Blender = 'blender',
}

/** @anchor canvas-render-single-entry */
export class CpuRenderSession implements CanvasDrawContext {
  public readonly canvas: Canvas
  private elapsed: number
  public readonly fontNames: readonly string[]
  private readonly resources: ReadonlyMap<string, CanvasResource>
  private readonly warnings: CanvasRenderResult['diagnostics'][number][] = []
  private fontProvider: Option.Option<TypefaceFontProvider> = Option.none()
  private bitmapRowBlender: Option.Option<Blender> = Option.none()
  private additiveSlotBlender: Option.Option<Blender> = Option.none()
  private readonly shaders: Map<string, RuntimeEffect> = new Map()
  private readonly images: Map<string, Image> = new Map()
  private readonly spines: Map<readonly number[], SpineDrawing> = new Map()
  private closed: boolean = false

  private constructor(
    private readonly input: Omit<CanvasRenderInput, 'document'>,
    public readonly surface: CpuRasterSurface,
    public readonly backend: CanvasKit,
  ) {
    this.canvas = surface.canvas
    this.elapsed = input.timeSeconds
    this.fontNames = input.fonts.map(
      (font: CanvasRenderInput['fonts'][number]): string => font.name,
    )
    this.resources = new Map(
      input.resources.map((resource: CanvasResource): [string, CanvasResource] => [
        resource.guid,
        resource,
      ]),
    )
  }

  public get timeSeconds(): number {
    return this.elapsed
  }

  /** @anchor canvas-render-single-entry */
  public static create(
    input: Omit<CanvasRenderInput, 'document'>,
    backend: CanvasKit,
    surface: () => CpuRasterSurface = (): CpuRasterSurface =>
      CpuRasterSurface.create(backend, input.viewport),
  ): CpuRenderSession {
    if (!Number.isFinite(input.timeSeconds))
      throw new Failure('cpu-render-session', 'Canvas 时间必须是有限值', {})
    if (
      new Set(input.resources.map((resource: CanvasResource): string => resource.guid)).size !==
      input.resources.length
    )
      throw new Failure('cpu-render-session', 'Canvas 资源标识重复', {})
    if (
      new Set(input.fonts.map((font: CanvasRenderInput['fonts'][number]): string => font.name))
        .size !== input.fonts.length
    )
      throw new Failure('cpu-render-session', 'Canvas 字体名称重复', {})
    return new CpuRenderSession(input, surface(), backend)
  }

  public static draw<A>(
    input: CanvasRenderInput,
    backend: CanvasKit,
    surface: () => CpuRasterSurface,
    finish: (session: CpuRenderSession, nodes: CanvasRenderResult['nodes']) => A,
    projectNodes: boolean = true,
  ): A {
    const layout: readonly CanvasLayoutNode[] = CpuRenderSession.layout(input)
    const session: CpuRenderSession = CpuRenderSession.create(input, backend, surface)
    let result: A
    try {
      result = finish(session, session.drawFrame(layout, input.timeSeconds, projectNodes))
    } catch (cause: unknown) {
      try {
        session.close()
      } catch (release: unknown) {
        throw new FailureGroup(
          'canvas-draw-release',
          'Canvas 绘制和资源释放均失败',
          [WorkspaceFailure.from(release)],
          {
            cause,
          },
        )
      }
      throw cause
    }
    session.close()
    return result
  }

  public static layout(input: CanvasRenderInput): readonly CanvasLayoutNode[] {
    return CpuCanvasLayout.layout(CanvasDocumentValidator.validate(input.document), input.viewport)
  }

  public drawFrame(
    layout: readonly CanvasLayoutNode[],
    seconds: number,
    projectNodes: boolean = true,
  ): CanvasRenderResult['nodes'] {
    this.elapsed = seconds
    this.warnings.length = 0
    this.canvas.clear(this.backend.TRANSPARENT)
    const nodes: CanvasRenderResult['nodes'][number][] = []
    const geometry: Option.Option<typeof nodes> = projectNodes ? Option.some(nodes) : Option.none()
    for (const node of layout) CanvasNodeDispatch.draw(node, this, geometry)
    return nodes
  }

  public spine(nodeIndices: readonly number[], load: () => SpineDrawing): SpineDrawing {
    const existing: Option.Option<SpineDrawing> = Option.fromUndefinedOr(
      this.spines.get(nodeIndices),
    )
    if (Option.isSome(existing)) return existing.value
    const spine: SpineDrawing = load()
    this.spines.set(nodeIndices, spine)
    return spine
  }

  public get animated(): boolean {
    return [...this.spines.values()].some((spine: SpineDrawing): boolean => spine.animated)
  }

  public resource(guid: string, kind: CanvasResource['kind']): CanvasResource {
    const resource: CanvasResource = Option.getOrThrowWith(
      Option.fromNullishOr(this.resources.get(guid)),
      (): Error => new Failure('cpu-render-session', `Canvas 资源未命中：${guid}`, { guid }),
    )
    if (resource.kind !== kind)
      throw new Failure(
        'cpu-render-session',
        `Canvas 资源类型错误：${guid} ${resource.sourceRelativePath}`,
        { guid, sourceRelativePath: resource.sourceRelativePath },
      )
    return resource
  }

  public image(guid: string, nodeIndices: readonly number[]): Image {
    if (!this.resources.has(guid))
      this.warnings.push({
        code: 'load-image-fallback-white',
        message: 'Canvas 图片 GUID 未命中，使用白图：' + guid,
        nodeIndices,
        resourceGuid: Option.some(guid),
        sourceRelativePath: Option.none(),
      })
    return this.texture(guid)
  }

  public imageSlices(guid: string): import('../ImageSlice.ts').ImageSlices {
    return Option.match(Option.fromUndefinedOr(this.resources.get(guid)), {
      onNone: (): import('../ImageSlice.ts').ImageSlices => ({
        slice: Option.none(),
        legacySlice: Option.none(),
      }),
      onSome: (resource: CanvasResource): import('../ImageSlice.ts').ImageSlices =>
        resource.imageSlices,
    })
  }

  public spineTexture(guid: string): Image {
    this.resource(guid, CanvasResourceKind.Image)
    return this.texture(guid)
  }

  private texture(guid: string): Image {
    const cached: Option.Option<Image> = Option.fromUndefinedOr(this.images.get(guid))
    if (Option.isSome(cached)) return cached.value
    const source: Image = this.decodeImage(guid)
    const limit: Option.Option<number> = Option.flatMap(
      Option.fromUndefinedOr(this.resources.get(guid)),
      (resource: CanvasResource): Option.Option<number> => resource.textureMaxSize,
    )
    let image: Image = source
    const longest: number = Math.max(source.width(), source.height())
    if (Option.isSome(limit) && limit.value < longest) {
      const shortest: number = Math.min(source.width(), source.height())
      const scaled: number = Math.max(
        1,
        Math.floor(Math.fround(Math.fround(limit.value * shortest) / longest)),
      )
      const wide: boolean = source.width() >= source.height()
      try {
        image = this.importTexture(source, wide ? limit.value : scaled, wide ? scaled : limit.value)
      } finally {
        source.delete()
      }
    }
    this.images.set(guid, image)
    return image
  }

  private decodeImage(guid: string): Image {
    const { backend }: CpuRenderSession = this
    if (this.resources.has(guid)) {
      const resource: CanvasResource = this.resource(guid, CanvasResourceKind.Image)
      return Option.getOrThrowWith(
        Option.fromNullishOr(backend.MakeImageFromEncoded(resource.bytes)),
        (): Error =>
          new Failure(
            'canvas-image-decode',
            'Canvas 图片解码失败：' + resource.sourceRelativePath,
            { guid, sourceRelativePath: resource.sourceRelativePath },
          ),
      )
    }
    const image: Image = Option.getOrThrow(
      Option.fromNullishOr(
        backend.MakeImage(
          {
            width: 1,
            height: 1,
            colorType: backend.ColorType.RGBA_8888,
            alphaType: backend.AlphaType.Unpremul,
            colorSpace: backend.ColorSpace.SRGB,
          },
          Uint8Array.of(255, 255, 255, 255),
          4,
        ),
      ),
    )
    return image
  }

  private importTexture(image: Image, width: number, height: number): Image {
    const { backend }: CpuRenderSession = this
    const sourceWidth: number = image.width()
    const sourceHeight: number = image.height()
    const info: ImageInfo = {
      width: sourceWidth,
      height: 1,
      alphaType: backend.AlphaType.Unpremul,
      colorType: backend.ColorType.RGBA_8888,
      colorSpace: backend.ColorSpace.SRGB,
    }
    const stride: number = sourceWidth * 4
    const lowerStorage: MallocObj = backend.Malloc(Uint8Array, stride)
    const upperStorage: MallocObj = backend.Malloc(Uint8Array, stride)
    const result: Uint8ClampedArray = new Uint8ClampedArray(width * height * 4)
    try {
      for (let row: number = 0; row < height; row += 1) {
        const sourceY: number = Math.fround(Math.fround((height - 1 - row) / height) * sourceHeight)
        const bottom: number = Math.floor(sourceY)
        const weightY: number = sourceY - bottom
        const lowerRow: number = sourceHeight - 1 - bottom
        const upperRow: number = sourceHeight - 1 - ((bottom + 1) % sourceHeight)
        Option.getOrThrow(
          Option.fromNullishOr(image.readPixels(0, lowerRow, info, lowerStorage, stride)),
        )
        Option.getOrThrow(
          Option.fromNullishOr(image.readPixels(0, upperRow, info, upperStorage, stride)),
        )
        const lowerPixels: ArrayBufferView = lowerStorage.toTypedArray()
        const upperPixels: ArrayBufferView = upperStorage.toTypedArray()
        const lowerSource: DataView = new DataView(
          lowerPixels.buffer,
          lowerPixels.byteOffset,
          lowerPixels.byteLength,
        )
        const upperSource: DataView = new DataView(
          upperPixels.buffer,
          upperPixels.byteOffset,
          upperPixels.byteLength,
        )
        for (let column: number = 0; column < width; column += 1) {
          const sourceX: number = Math.fround(Math.fround(column / width) * sourceWidth)
          const left: number = Math.floor(sourceX)
          const weightX: number = sourceX - left
          const leftOffset: number = left * 4
          const rightOffset: number = ((left + 1) % sourceWidth) * 4
          const target: number = (row * width + column) * 4
          for (let channel: number = 0; channel < 4; channel += 1) {
            const lowerLeft: number = lowerSource.getUint8(leftOffset + channel)
            const lowerRight: number = lowerSource.getUint8(rightOffset + channel)
            const upperLeft: number = upperSource.getUint8(leftOffset + channel)
            const upperRight: number = upperSource.getUint8(rightOffset + channel)
            const lower: number = lowerLeft + (lowerRight - lowerLeft) * weightX
            const upper: number = upperLeft + (upperRight - upperLeft) * weightX
            result[target + channel] = lower + (upper - lower) * weightY
          }
        }
      }
    } finally {
      backend.Free(upperStorage)
      backend.Free(lowerStorage)
    }
    return Option.getOrThrow(
      Option.fromNullishOr(backend.MakeImage({ ...info, width, height }, result, width * 4)),
    )
  }

  public diagnostics(): CanvasRenderResult['diagnostics'] {
    return [...this.warnings]
  }

  public takeDiagnostics(): CanvasRenderResult['diagnostics'] {
    return this.warnings.splice(0)
  }

  public invisibleText(
    { name, nodeIndices }: Pick<CanvasRenderResult['nodes'][number], 'name' | 'nodeIndices'>,
    fontSize: number,
  ): void {
    this.warnings.push({
      code: 'LINT-CANVAS-TEXT-INVISIBLE',
      message: 'Canvas 节点「' + name + '」的字号 ' + String(fontSize) + ' 使文本不可见。',
      nodeIndices,
      resourceGuid: Option.none(),
      sourceRelativePath: Option.none(),
    })
  }

  public color(value: CanvasColor, nodeIndices: readonly number[]): CanvasColor {
    if (Option.isNone(value.palette)) return value
    const name: string = value.palette.value
    const color: Option.Option<CanvasColor> = Option.fromUndefinedOr(this.input.palette.get(name))
    if (Option.isSome(color)) return color.value
    const message: string = 'Canvas 调色板未命中，使用白色：' + name
    if (
      !this.warnings.some(
        (warning: CanvasRenderResult['diagnostics'][number]): boolean =>
          warning.nodeIndices === nodeIndices && warning.message === message,
      )
    )
      this.warnings.push({
        code: 'palette-not-found',
        message,
        nodeIndices,
        resourceGuid: Option.none(),
        sourceRelativePath: Option.none(),
      })
    return { r: 1, g: 1, b: 1, a: 1, palette: Option.none() }
  }

  public fonts(): TypefaceFontProvider {
    if (Option.isNone(this.fontProvider))
      this.fontProvider = Option.some(CpuRenderSession.openFonts(this.input.fonts, this.backend))
    return Option.getOrThrow(this.fontProvider)
  }

  public static openFonts(fonts: readonly CanvasFont[], backend: CanvasKit): TypefaceFontProvider {
    if (fonts.length === 0) throw new Failure('cpu-render-session', 'Canvas 文字需要固定字体', {})
    const provider: TypefaceFontProvider = backend.TypefaceFontProvider.Make()
    try {
      for (const font of fonts) {
        provider.registerFont(font.bytes, font.name)
        CpuRenderSession.requireTypeface(provider, font.name, {}).delete()
      }
      return provider
    } catch (cause: unknown) {
      provider.delete()
      throw cause
    }
  }

  public textMetrics(style: FontStyle): FontMetrics {
    const provider: TypefaceFontProvider = this.fonts()
    const face: Typeface = CpuRenderSession.requireTypeface(
      provider,
      EffectArray.getUnsafe(this.fontNames, 0),
      style,
    )
    try {
      const font: Font = new this.backend.Font(face, 1)
      try {
        return font.getMetrics()
      } finally {
        font.delete()
      }
    } finally {
      face.delete()
    }
  }

  private static requireTypeface(
    provider: TypefaceFontProvider,
    name: string,
    style: FontStyle,
  ): Typeface {
    const face: Option.Option<Typeface> = Option.fromNullishOr(
      provider.matchFamilyStyle(name, style),
    )
    return Option.getOrThrowWith(
      face,
      (): Failure<'canvas-font', { name: string }> =>
        new Failure('canvas-font', 'Canvas 字体无法加载：' + name, { name }),
    )
  }

  public imageBlender(): Blender {
    if (Option.isSome(this.bitmapRowBlender)) return this.bitmapRowBlender.value
    const effect: RuntimeEffect = Option.getOrThrow(
      Option.fromNullishOr(
        this.backend.RuntimeEffect.MakeForBlender(`
          half4 main(half4 source, half4 destination) {
            float4 src = floor(float4(source) * 255.0 + 0.5);
            float4 dst = floor(float4(destination) * 255.0 + 0.5);
            return half4((src + floor(dst * (256.0 - src.a) / 256.0)) / 255.0);
          }
        `),
      ),
    )
    try {
      const blender: Blender = effect.makeBlender([])
      this.bitmapRowBlender = Option.some(blender)
      return blender
    } finally {
      effect.delete()
    }
  }

  // jscpd:ignore-start — SkSL 对成品纹理做四位坐标取样，过程式方框仅共享编译入口。
  public imageSampling(): RuntimeEffect {
    return this.shader(`
          uniform shader texture;
          half4 main(float2 position) {
            float4 weighted = float4(texture.eval(floor(position * 16.0 - 8.0) / 16.0 + 0.5));
            return half4(floor(floor(weighted * 65280.0 + 0.5) / 256.0) / 255.0);
          }
        `)
  }
  // jscpd:ignore-end

  public spineAdditiveBlender(): Blender {
    if (Option.isNone(this.additiveSlotBlender)) {
      const effect: RuntimeEffect = this.shader(
        `
          half4 main(half4 source, half4 destination) {
            return half4(min(source.rgb + destination.rgb, half3(1)), destination.a);
          }
        `,
        EffectKind.Blender,
      )
      this.additiveSlotBlender = Option.some(effect.makeBlender([]))
    }
    return Option.getOrThrow(this.additiveSlotBlender)
  }

  public rawImageTint({ r, g, b, a }: CanvasColor): Blender {
    const effect: RuntimeEffect = this.shader(
      `
        uniform float4 tint;
        float4 main(float4 source, float4 destination) {
          float alpha = source.a * tint.a;
          if (alpha == 0.0) return float4(0.0);
          float root = pow(alpha, 0.2);
          float square = root * root;
          float refinedRoot = 0.8 * root + 0.2 * alpha / (square * square);
          float alphaScale = alpha * tint.a * refinedRoot;
          return float4(source.rgb * tint.rgb * alphaScale, alpha * alpha * refinedRoot);
        }
      `,
      EffectKind.Blender,
    )
    return effect.makeBlender([r, g, b, a])
  }

  public proceduralImage(): RuntimeEffect {
    return this.shader(`
          uniform float2 center;
          uniform float2 halfSize;
          uniform float radius;
          uniform float thickness;
          uniform float falloff;
          uniform float4 tint;
          uniform float stencil;
          half4 main(float2 position) {
            float2 nearest = halfSize - abs(position - center);
            float edge = min(nearest.x, nearest.y);
            if (nearest.x < radius && nearest.y < radius) {
              edge = min(edge, max(radius - length(nearest - radius), 0.0));
            }
            float coverage = saturate(min(edge, thickness + falloff - edge) / falloff);
            float alpha = stencil > 0.0 ? (coverage > 0.0 ? 1.0 : 0.0) : tint.a * coverage;
            return half4(tint.rgb * alpha, alpha);
          }
        `)
  }

  private shader(source: string, kind: EffectKind = EffectKind.Shader): RuntimeEffect {
    const compiled: Option.Option<RuntimeEffect> = Option.fromUndefinedOr(this.shaders.get(source))
    if (Option.isSome(compiled)) return compiled.value
    const effect: RuntimeEffect = Option.getOrThrow(
      Option.fromNullishOr(
        kind === EffectKind.Blender
          ? this.backend.RuntimeEffect.MakeForBlender(source)
          : this.backend.RuntimeEffect.Make(source),
      ),
    )
    this.shaders.set(source, effect)
    return effect
  }

  /** @anchor canvas-render-async-state */
  public finish(nodes: CanvasRenderResult['nodes'], fingerprint: Hash): CanvasRenderResult {
    const compare: (a: string, b: string) => number = (a: string, b: string): number =>
      a < b ? -1 : a > b ? 1 : 0
    for (const resource of [...this.input.resources].sort(
      (a: CanvasResource, b: CanvasResource): number => compare(a.guid, b.guid),
    )) {
      fingerprint
        .update(
          JSON.stringify([
            resource.guid,
            resource.kind,
            resource.sourceRelativePath,
            resource.revision,
            resource.textureMaxSize,
            resource.imageSlices,
            resource.bytes.byteLength,
          ]),
        )
        .update(resource.bytes)
    }
    for (const font of this.input.fonts) {
      fingerprint
        .update(JSON.stringify([font.name, font.revision, font.bytes.byteLength]))
        .update(font.bytes)
    }
    fingerprint.update(
      JSON.stringify(
        [...this.input.palette].sort(
          ([a]: [string, CanvasColor], [b]: [string, CanvasColor]): number => compare(a, b),
        ),
      ),
    )
    return {
      ...this.input.viewport,
      nodes,
      animated: this.animated,
      png: this.surface.encodePng(),
      resourceFingerprint: fingerprint.digest('hex'),
      diagnostics: this.diagnostics(),
    }
  }

  /** @anchor canvas-render-resource-settlement */
  public close(): void {
    if (this.closed) return
    this.closed = true
    try {
      if (Option.isSome(this.fontProvider)) this.fontProvider.value.delete()
      if (Option.isSome(this.bitmapRowBlender)) this.bitmapRowBlender.value.delete()
      if (Option.isSome(this.additiveSlotBlender)) this.additiveSlotBlender.value.delete()
      for (const shader of this.shaders.values()) shader.delete()
      for (const spine of this.spines.values()) spine.close()
      for (const image of this.images.values()) image.delete()
    } finally {
      this.surface.close()
    }
  }
}
