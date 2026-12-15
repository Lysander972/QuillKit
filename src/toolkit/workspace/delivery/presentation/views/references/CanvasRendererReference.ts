import { readFile } from 'node:fs/promises'
import { posix } from 'node:path'
import ts from 'typescript'
import { Option } from 'effect'
import { Failure } from '../../../../../foundation/failures/Failure.ts'
import { FileText } from '../../../../../foundation/text/FileText.ts'

/** @anchor derived-view-delivery */
export class CanvasRendererReference {
  private constructor() {}

  private static readonly sections: readonly (readonly [string, string, readonly string[]])[] = [
    ['首帧入口和文本诊断', 'render/CanvasRenderer', ['render', 'inspectText']],
    [
      '共享布局、逐帧绘制与 Spine 实例复用',
      'render/CpuRenderSession',
      ['draw', 'layout', 'drawFrame', 'spine'],
    ],
    [
      '布局递归、锚点、伸展与布局组',
      'render/CpuCanvasLayout',
      ['children', 'parentOrigin', 'rect', 'axis', 'arrange'],
    ],
    ['节点变换、几何、遮罩与子树顺序', 'render/CanvasNodeDispatch', ['draw']],
    ['节点类型分派、富文本测量和绘制', 'render/CpuCanvasNodes', ['draw', 'text']],
    [
      '纹理采样、染色、软遮罩和混合',
      'render/CanvasImageComposition',
      ['drawLayer', 'drawTexture', 'composite'],
    ],
    ['图片 GUID 比例九宫格和旧像素九宫格', 'ImageSlice', ['pixels', 'normalize', 'round']],
    [
      'Spine 图集、姿势、锚点、缩放、插槽和网格',
      'render/CpuSpine',
      ['draw', 'loadAtlas', 'pose', 'scale', 'drawSlots', 'drawAttachment', 'attachmentMesh'],
    ],
  ]

  /** 开发宿主直接生成；打包时由同一入口生成文本并编入压缩模块。 */
  /**
   * @throws {Failure<"canvas-renderer-reference", { className: string; method: string; }>} 缺少渲染类或方法。
   */
  public static async read(
    this: void,
    sourceDirectory: URL = new URL('../../../../../canvas/', import.meta.url),
  ): Promise<string> {
    const sections: readonly string[] = await Promise.all(
      CanvasRendererReference.sections.map(
        /**
         * @throws {Failure<"canvas-renderer-reference", { className: string; method: string; }>} 缺少渲染类或方法。
         */
        async ([title, module, methods]: readonly [
          string,
          string,
          readonly string[],
        ]): Promise<string> => {
          const name: string = module + '.ts'
          const text: string = FileText.decode(await readFile(new URL(name, sourceDirectory)))
          const source: ts.SourceFile = ts.createSourceFile(name, text, ts.ScriptTarget.Latest)
          const className: string = posix.basename(module)
          const renderer: ts.ClassDeclaration = Option.getOrThrowWith(
            Option.fromUndefinedOr(
              source.statements
                .filter(ts.isClassDeclaration)
                .find((node: ts.ClassDeclaration): boolean => node.name?.text === className),
            ),
            (): Error =>
              new Failure('canvas-renderer-reference', '缺少渲染类：' + className, { className }),
          )
          const selected: readonly ts.MethodDeclaration[] = renderer.members
            .filter(ts.isMethodDeclaration)
            .filter(
              (member: ts.MethodDeclaration): boolean =>
                ts.isIdentifier(member.name) && methods.includes(member.name.text),
            )
          for (const method of methods)
            if (
              !selected.some(
                (member: ts.MethodDeclaration): boolean => member.name.getText(source) === method,
              )
            )
              throw new Failure(
                'canvas-renderer-reference',
                '缺少渲染方法：' + className + '.' + method,
                { className, method },
              )
          return (
            '// ' +
            title +
            ' · ' +
            name +
            '\n' +
            selected
              .map((member: ts.MethodDeclaration): string => member.getText(source))
              .join('\n\n')
              .split('\n')
              .map((line: string): string => (line.length === 0 ? '//' : '// ' + line))
              .join('\n')
          )
        },
      ),
    )
    return [CanvasRendererReference.declarations, ...sections].join('\n\n')
  }

  private static readonly declarations: string = `/**
 * Canvas 渲染规则（工程只读参考）
 *
 * 编辑独立 Canvas 的 TSX 或所属脚本的内联布局。节点、字段及枚举见同目录的 canvas.ts。
 * 渲染器先校验节点和字段，再从视口向下计算布局，最后在透明画布上按节点树绘制。
 *
 * 布局与变换
 * - parentAnchor 在父矩形上选基准点，anchor 在节点自身矩形上选原点；pos 从父基准点偏移节点原点。
 *   布局的纵向偏移向上为正，画布像素坐标向下为正。rot 绕节点原点旋转，子节点继承父节点变换。
 * - size 的每轴含义由 widthExtend、heightExtend 决定。比例模式下 0.5 表示父尺寸的一半。
 *   宽高比模式用另一轴求尺寸，两轴不能同时使用宽高比。
 * - 横向或纵向布局组按子节点顺序、内边距、间距和对齐重新放置子节点。
 *   网格用 cellSize 覆盖子节点尺寸，根据容器可用宽和列间距确定列数。
 *
 * 绘制、裁剪与文字
 * - 每个节点先画自身再画子树，同级按 TSX 顺序绘制，后画的内容可以盖住先画的内容。
 *   ScrollRect 按自身矩形裁剪后代，mask 按绘制模板裁剪后代，softMaskGuid 改变图像自身透明度。
 * - 图片从工程 GUID 取纹理。九宫格来自图片 GUID 元数据，slice2 为比例，旧 slice 为像素。
 *   TSX 的 slice 写入 slice2，legacySlice 展示旧像素值。八数依次为左、右、下、上边距及同序裁切量。
 *   比例作用于导入尺寸，使用 float32 与中点取偶舍入。具体顺序见下方 ImageSlice 源码摘录。
 * - 颜色可以引用调色板。普通图片 GUID 或调色板名称未命中时，以白色绘制并报告诊断。
 * - 文本先解析富文本，再按布局宽度测量和换行。自动字号依据可用宽高调整。
 *   非空 UILabel 放不下完整行时报告不可见诊断；TextPro 按自身溢出规则绘制。
 *
 * Spine 与交付
 * - 图集页按顺序与 pngGuids 对应。骨架支持 JSON 或二进制，skinIndex、animIndex 从 0 开始。
 *   骨架落在节点原点，按布局高度相对于骨架声明高度缩放。
 * - PNG 取第 0 秒。面板随后用同一布局与绘制规则持续播放，复用 Spine 实例和已解码资源。
 *   皮肤、动画和资源变动触发快照更新；连续播放在面板内推进。
 * - 节点四角、父锚点和节点原点来自同一次布局及变换，供选中高亮使用。
 *
 * 下方按模块展示实际执行的关键方法。源码摘录采用行注释，可与声明一起独立通过类型检查。
 */
export interface CanvasViewport {
  readonly width: number
  readonly height: number
}

export interface CanvasRenderInput {
  readonly document: unknown
  readonly viewport: CanvasViewport
  readonly resources: readonly unknown[]
  readonly palette: unknown
  readonly fonts: readonly unknown[]
  readonly timeSeconds: number
}

export interface CanvasRenderDiagnostic {
  readonly code: string
  readonly message: string
  readonly nodeIndices: readonly number[]
}

export interface CanvasRenderResult extends CanvasViewport {
  readonly png: unknown
  readonly nodes: readonly { readonly name: string; readonly nodeIndices: readonly number[] }[]
  readonly animated: boolean
  readonly resourceFingerprint: string
  readonly diagnostics: readonly CanvasRenderDiagnostic[]
}

export declare class CanvasRenderer {
  private constructor()
  static render(input: CanvasRenderInput, backend: unknown): Promise<CanvasRenderResult>
  static inspectText(input: Pick<CanvasRenderInput, 'document' | 'viewport' | 'fonts'>, backend: unknown): readonly CanvasRenderDiagnostic[]
}`
}
