import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import { z } from 'zod'
import type { DomainStepRegistration } from './ScriptRequirementsSteps.ts'

interface MeshCopy {
  readonly x: number
  readonly y: number
  readonly opacity: number
}

interface MaskStyle {
  clipPath: string
}

interface MaskContent {
  readonly style: MaskStyle
}

interface MaskLayer {
  readonly content: MaskContent
}

interface RasterSize {
  readonly width: number
  readonly height: number
}

interface RasterPixels {
  readonly data: Uint8Array
}

interface Raster {
  readonly canvas: RasterSize
  getImageData(): RasterPixels
}

interface ArchivedMask {
  readonly meshCopies: WeakMap<MaskContent, readonly MeshCopy[]>
  commitCoverage(
    node: MaskContent,
    layer: MaskLayer,
    context: Raster,
    width: number,
    height: number,
    opacity: number,
  ): void
}

interface ArchivedWork {
  add(task: () => Promise<void>): void
  finish(): Promise<void>
}

interface ArchivedCanvasRuntime {
  readonly CanvasRenderWork: new () => ArchivedWork
  readonly 特性四_遮罩_Renderer: ArchivedMask
}

interface ArchivedWorkWorld {
  beforeImage: readonly string[]
  afterImage: readonly string[]
}

interface ArchivedMaskWorld {
  path: string
  original: Uint8Array
  current: Uint8Array
}

export class ArchivedCanvasSteps {
  private constructor() {}

  public static register(steps: DomainStepRegistration): void {
    steps.When(
      '归档渲染轮次按蒙版、独立节点、主图的顺序完成输入',
      async function (this: ArchivedWorkWorld): Promise<void> {
        const { CanvasRenderWork }: ArchivedCanvasRuntime = await ArchivedCanvasSteps.runtime()
        const work: ArchivedWork = new CanvasRenderWork()
        const mask: PromiseWithResolvers<void> = Promise.withResolvers()
        const image: PromiseWithResolvers<void> = Promise.withResolvers()
        const independent: PromiseWithResolvers<void> = Promise.withResolvers()
        const submitted: string[] = []
        work.add(async (): Promise<void> => {
          await Promise.all([image.promise, mask.promise])
          submitted.push('遮罩节点')
        })
        work.add(async (): Promise<void> => {
          await independent.promise
          submitted.push('独立节点')
        })
        const completion: Promise<void> = work.finish().then((): void => {
          submitted.push('轮次结算')
        })
        mask.resolve(undefined)
        independent.resolve(undefined)
        await setImmediate()
        this.beforeImage = [...submitted]
        image.resolve(undefined)
        await completion
        this.afterImage = submitted
      },
    )
    steps.Then(
      '独立节点可先提交，归档渲染轮次在主图完成后才结算',
      function (this: ArchivedWorkWorld): void {
        assert.deepEqual(this.beforeImage, ['独立节点'])
        assert.deepEqual(this.afterImage, ['独立节点', '遮罩节点', '轮次结算'])
      },
    )
    steps.When(
      '归档模板按 Alpha {string} 和一像素右移的半透明阴影提交覆盖',
      async function (this: ArchivedMaskWorld, alphaHex: string): Promise<void> {
        const { 特性四_遮罩_Renderer: mask }: ArchivedCanvasRuntime =
          await ArchivedCanvasSteps.runtime()
        const alpha: Buffer = Buffer.from(alphaHex, 'hex')
        const pixels: Uint8Array = Uint8Array.from(
          Array.from(alpha).flatMap((opacity: number): readonly number[] => [0, 0, 0, opacity]),
        )
        this.original = Uint8Array.from(pixels)
        const raster: Raster = {
          canvas: { width: alpha.length, height: 1 },
          getImageData: (): ReturnType<Raster['getImageData']> => ({ data: pixels }),
        }
        const content: MaskContent = { style: { clipPath: 'inset(50%)' } }
        mask.meshCopies.set(content, [{ x: 1, y: 0, opacity: 0.5 }])
        mask.commitCoverage(content, { content }, raster, alpha.length, 1, 1)
        this.path = content.style.clipPath
        this.current = pixels
      },
    )
    steps.Then(
      '后代模板只通过从 {int} 开始的 {int} 个相邻像素且源图透明度不变',
      function (this: ArchivedMaskWorld, start: number, width: number): void {
        assert.equal(
          this.path,
          `path("M ${String(start)} 0 h ${String(width)} v 1 h ${String(-width)} Z")`,
        )
        assert.deepEqual(this.current, this.original)
      },
    )
  }

  private static async runtime(): Promise<ArchivedCanvasRuntime> {
    const engine: string = await readFile(
      'test/data/canvas-render/legacy/CanvasLayoutEngine.generated.js',
      'utf8',
    )
    const schema: z.ZodType<ArchivedCanvasRuntime> = z.object({
      CanvasRenderWork: z.custom<ArchivedCanvasRuntime['CanvasRenderWork']>(
        (value: unknown): boolean => typeof value === 'function',
      ),
      特性四_遮罩_Renderer: z.custom<ArchivedMask>(
        (value: unknown): boolean => typeof value === 'function',
      ),
    })
    return schema.parse(
      runInNewContext(engine + '\nCanvasRuntime', {
        window: {},
        document: {
          documentElement: { dataset: {} },
          fonts: { load: (): Promise<never> => new Promise((): void => {}) },
        },
      }),
    )
  }
}
