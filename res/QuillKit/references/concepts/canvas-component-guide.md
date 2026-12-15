# Canvas 组件与布局

独立 Canvas 布局编辑对应的 Canvas TSX 视图，内联 Canvas 布局编辑所属零件 TS 视图中的 TSX 文本。游戏运行时，同一份静态布局可以创建多个 Canvas 实例，脚本通过实例操作其中的 UI 组件。

## 本篇范围

- UI 引用的获取、保存、更新与销毁
- Canvas/UI 运行时规则
- TSX 视图中常用布局字段与计算规则

## 不包含

- 动画逻辑与插值细节（见“UI 动画实现机制”）
- 图片/动图素材与帧动画实现（见“图片和动图的实现指引”）

## 1. UI 引用的两种来源（TS 视图写法）

两条路的共同点：**先拿引用，再操作引用**（显示/隐藏、改文本、挂回调、增删子节点、销毁）。

### 1.1 从已有 Canvas 实例读取组件（推荐）

核心是两步：

1. 用 `G.findCanvas(...)` 获取 `BeCanvas` 实例引用。需要管理同一布局的多个实例时，可将各实例引用存入字典或自定义数据，后续按实例读取。
2. 用 `canvas.read<"BeUIRect/BeUIButton/...">(...)` 按 Canvas 内的组件路径取得对应的 UI 组件。

示例片段（打开/关闭面板：找 Canvas → 读组件 → `active`）：

```ts
参数调节界面 = G.findCanvas(BeString.fromBeConst("HDT_参数调节界面"))
界面底板 = 参数调节界面.read<"BeUIRect">(BeString.fromBeConst("界面底板"))
按钮_呼出调参面板 = 参数调节界面.read<"BeUIButton">(BeString.fromBeConst("按钮_呼出调参面板"))
按钮_呼出调参面板.active(按钮显示)
界面底板.active(开启界面)
```

组件路径以当前 Canvas 实例为起点：

- 用 `/` 表示层级（例如 `"界面底板/按钮_关闭调参面板"`）。
- 旧脚本/日志里的 `@6` 通常等价于 `/`；在 TS 视图里路径一般直接写 `/`。

### 1.2 动态创建(不推荐)

这里是一种不推荐的做法,仅提供介绍
有些 UI 可以直接创建出引用（不依赖布局树）。示例片段：

```ts
底板 = G.ui.rect(BeVector3.fromBeConst("0.3,0.5,0"), 按钮尺寸, BeFloat.fromBeConst("0"), BeFloat.fromBeConst("0"), 底板颜色_常态)
文本框 = G.ui.text(BeVector3.fromBeConst("0,0,0"), 字号, 线框颜色_常态, 标题, BeEnum.fromBeConst("1"))
```

这类 UI **必须自己保存引用、自己销毁**，否则通常会一直留着。

## 2. 引用怎么存（避免丢、避免漏删）

### 2.1 用“根节点”管整棵 UI

- 固定面板：用布局里读出来的根节点（常见是某个 `BeUIRect`）做“窗口根”。
- 临时窗口：动态创建一个根 `BeUIRect`，再把内部子组件都挂到它下面。

这样销毁时只要处理根节点，少出错。

示例片段（把一个面板挂到容器下，必要时先清子节点）：

```ts
子节点 = $parent.sonNum()
if (G.float.gt(子节点, BeFloat.fromBeConst("1"))) {
  $parent.delSon(BeFloat.fromBeConst("0"))
}
$parent.addSon($panel)
```

### 2.2 窗口级引用放在 `this.*`

当 UI 会跨帧/跨事件使用，建议存到零件类成员上（`this.xxx`），避免只存在局部变量里用完就丢。

示例片段：

```ts
this.参数列表底板 = 参数调节界面.read<"BeUIRect">(BeString.fromBeConst("界面底板/参数列表底板"))
```

## 3. 交互回调：把“必要上下文”传进去

按钮回调一般用 `clickCB(...)`：第一个参数是要调用的脚本名，后面可以带参数（把 UI 引用/状态传进去，避免在回调里再到处找）。
- 常见做法方案1: UI组件本身不带数据,而只在回调上增加参数.状态数据单独管理,比如放在全局.这种更适合多处复用的数据
- 常见做法方案2: UI组件自身绑定自定义数据,在回调时可以减少参数,方法内直接到组件上拿就可以了.但相应的其他读取也变得困难,因为需要持有此UI对象的引用
- 两种做法各有优劣,需结合实际需求进行取舍

示例片段（传 `Bool`）：

```ts
布尔_真 = G.create.bool(BeBool.fromBeConst("1"))
按钮_呼出调参面板.clickCB(BeString.fromBeConst("开关调参面板"), 布尔_真)
```

示例片段（同时传 `Canvas` 与某个 `UIRect`，让回调直接拿到要用的引用）：

```ts
panel = ui.read<"BeUIRect">(BeString.fromBeConst("panel"))
b = ui.read<"BeUIButton">(BeString.fromBeConst("panel/okButton"))
b.clickCB(BeString.fromBeConst("按钮点击'补偿玩家"), ui)
b.clickCB(BeString.fromBeConst("按钮点击'关闭UI"), panel)
```

## 4. 销毁与有效性检查

需得到UI对象的引用才能删除,且可以设置一个延迟(为0则立即删除)
销毁用 `del(...)`，常见写法：

```ts
ui.del(BeFloat.fromBeConst("0"))
```

若删除时引用已失效，说明生命周期管理存在逻辑错误，应在源头修正而非在调用处防御。

## 5. 常见问题

- **别混淆“布局”和“运行时”**：布局负责初始形状；运行时一律用 `BeCanvas`/`BeUI*` 引用去控制。
- **别让引用丢在局部变量里**：跨帧/跨回调要用 `this.*` 或者其他的全局变量或者Dict 存起来。
- **别指望"自动消失"和"自动创建"**：需主动用脚本控制生命周期。动态创建的 UI 不删就会一直在；从布局读出来的节点也可能需要在合适时机 `del` 或 `active(BeBool.fromBeConst("0"))`。
- **注意级联特性**: 删除UI组件会级联删除全部子组件(包括任何的动态添加为子组件的那些对象);隐藏UI组件会级联隐藏全部的子组件;一个组件是否显示取决于自身及其全部父级是否均为显示

## 6. 编辑内联 Canvas

从零件 TS 视图读取内联 Canvas 常量。保留原构造器，修改反引号中的 TSX 布局文本。`BeCanvas.fromBase64Const` 接受一段布局文本。`BeCanvas.fromNodeConst` 同时接受布局名称和布局文本，两个位置的名称保持一致。使用无插值的反引号字面量。参照 [内联 Canvas 示例](../examples/canvas/inline-canvas-example.md)。

## 7. Canvas 与 UI 树：运行时规则（必须按此理解）

在 TS 视图中编写 Canvas 布局时，注意以下运行时规则：

1) **Canvas / UI 没有"自动回收"**
创建出来的 Canvas 和 UI 节点，不会因为"内容删空了"就自动消失；不需要时要显式 `del(...)`。

```ts
panel.del(BeFloat.fromBeConst("0"))
```

2) **按“布局名”搜索的结果只有一个，但布局名本身不保证唯一**  
`G.findCanvas("主UI")` 这种按名搜索，返回的是"某一个"匹配项；当场上存在多个同名 Canvas 时，不保证拿到的是哪一个。

```ts
主UI = G.findCanvas(BeString.fromBeConst("主UI"))
layer2 = 主UI.read<"BeUIRect">(BeString.fromBeConst("root/layer1"))
```

3) **因此：本来就不推荐按名搜索 Canvas**  
更稳妥的做法是：在“初始化/进入界面”阶段拿到 Canvas 引用并缓存起来，后续只对缓存的那棵 UI 树做 `read(...)` 和更新。

4) **路径规则：`/` 表示层级；路径是静态名组成的**  
在 TS 视图里常见的读取方式是 `canvas.read<...>("a/b/c")`，每一段都是布局里写死的节点名。

```ts
b = this.世界榜UI.read<"BeUIButton">(BeString.fromBeConst("panel/base/确认"))
```

5) **布局本身不防重名；但脚本侧必须把“同级重名”当成绝对禁止**  
因为路径解析依赖“父节点下的子节点名”，同一个父节点下出现同名控件，会导致“按路径拿到谁”变得不可控。

6) **跨 Canvas 的 UI 可以通过 `addSon(...)` 组合到同一父节点下**
可以把 A Canvas 里读到的控件，挂到 B Canvas 的某个容器下面，达到"父级统一刷新/统一裁剪/统一显示隐藏"等效果。

```ts
动图 = G.create.canvas(BeCanvas.fromGuidConstLegacy("fa10b4d5ee634d46836d86acca035d77"))
主UI = G.findCanvas(BeString.fromBeConst("主UI"))
layer2 = 主UI.read<"BeUIRect">(BeString.fromBeConst("root/layer1"))
t = 动图.read<"BeUIRawImage">(BeString.fromBeConst("无名0"))
layer2.addSon(t)
```

7) **父子关系 ≠ 路径归属：不要把“运行时挂载”理解成“加入了另一个 Canvas 的可读路径”**  
`addSon(...)` 改的是运行时父子关系，但 `Canvas.read(...)` 只对“这个 Canvas 自己那棵布局树”生效。  
也就是说：把别的 Canvas 的控件挂过来，并不会让当前 Canvas 能"用路径读到它"。

8) **布局名与控件名都是静态的：没有运行时改名机制**  
Canvas 的“布局名”、以及其中所有 UI 节点的 `name`/路径段，都是布局文件里写死的；不要在脚本里假设存在“重命名”能力。

9) **UI 可以被重复设置父级（重新挂载）**  
同一个 UI 节点可以多次被 `addSon(...)` 挂到不同父节点上；当它被挂到新父节点后，应视为**不再属于原父节点的子节点**。  
对同一个父节点重复 `addSon(...)` 不应依赖任何“额外效果”；而把它挂到新的父节点，通常会改变它在新父节点下的相对顺序。

```ts
layerA.addSon(t)
layerB.addSon(t) // t 重新挂到 layerB
```

10) **层级与顺序：父节点限制子节点层次；同父下按添加顺序决定相对顺序**  
新创建出来的 UI 往往会出现在更“上层”的绘制顺序中；但一旦把它挂到某个父节点下，它的层次就受父节点约束。  
同一个父节点范围内，子节点通常按“添加顺序”决定相对前后；父节点之外的整体顺序，则先由父节点之间的顺序决定。

11) **图层控制：用预设的“全屏透明父节点”分层挂载**  
常见做法是预先在布局里准备多个全屏透明容器（不同层），需要某个 UI 显示在某一层时，就把该 UI 挂到对应容器下，从而稳定控制图层关系。

## 8. TSX 布局格式

独立布局从相对的 `bescript_reference/canvas.ts` 导入原生组件和枚举，默认导出一个 `<Canvas name="布局名">` 根节点。子节点的类型、字段和顺序对应游戏静态布局。内联模板只写节点树，使用同样的字段和枚举。渲染规则和关键实现的注释摘录见同目录的 `CanvasRenderer.ts`。

| 字段 | 写法 |
| --- | --- |
| 位置 | `pos={[10, 20, 0]}`；新建或修改位置都用 `pos` |
| 历史位置 | `legacyPos`；已有值可原样保留或删除，不可新增或改值 |
| 尺寸 | `size={[100, 60, 1]}` |
| 枚举 | `parentAnchor={TextAnchor.UPPER_LEFT}`、`widthExtend={ExtentType.PERCENT}` |
| 布尔 | `mask` 或 `mask={false}` |
| 固定颜色 | `color={rgba(255, 128, 0, 255)}`，四个通道均在 0 至 255 范围 |
| 调色板颜色 | `color={palette("主题色1")}`，见 [调色板表格](../tips/palette-table-usage.md) |
| 文本 | `text="文字"` 或 `text={"第一行\\n第二行"}` |
| 图片引用 | `fileGuid="工程内的图片 GUID"` |

布局只接受该节点允许的字段和规定的常量。枚举接受对应类的成员；可唯一识别的枚举数字或名称会在复读时写成枚举成员。未知成员、变量、展开、运算和其他函数调用会阻断写入。

## 9. 创建和转换独立 Canvas

- 已有完整布局时，用 `patch_mech_view` 创建。指定不存在的 `view_path`（以 `.tsx` 结尾），父目录须存在。传入空 `old_string` 和完整布局 `new_string`。成功后用原生文件工具复读 `temp/quillkit/` 下的目标视图。
- 脚本已有内联布局时，用 `refactor_canvas_extract`，传入 `script_relative_path` 和原始 `.code` 的行号 `line`（从 1 开始）。写回后原位置引用独立 Canvas。
- 替换脚本中的 Canvas 引用时，用 `refactor_canvas_import_by_path` 或 `refactor_canvas_import_by_guid`。二者使用相同的脚本与行号定位，分别用 `source_canvas_relative_path` 或 `target_guid` 指定布局。将已有引用转回内联时用 `refactor_canvas_inline`，最后一个引用移除时会删除独立文件。

[UI 动画实现机制](../tips/canvas-animation-mechanism.md) · [图片和动图](../tips/image-animation-guide.md)

## 预览渲染规则

Host 生成第 0 秒的 Canvas 首帧 PNG。VS Code 的 Canvas 预览展示画面和节点树，并使用同一套布局与绘制规则持续播放 Spine。

- **布局与变换**。 `parentAnchor` 在父矩形上选基准点，`anchor` 在节点自身矩形上选原点，`pos` 从父基准点偏移节点原点。布局的纵向偏移向上为正，画布像素坐标向下为正。`rot` 绕节点原点旋转，子节点继承父节点变换。
- **尺寸与布局组**。 `widthExtend`、`heightExtend` 分别决定绝对尺寸、父尺寸比例、边缘伸展或宽高比。宽高比模式从另一轴求尺寸。横向和纵向布局组按子节点顺序、内边距、间距和对齐摆放。网格用 `cellSize` 覆盖子节点尺寸，按可用宽和列间距确定列数。
- **遮挡与图片**。节点先画自身再画子树，同级按 TSX 顺序绘制。`ScrollRect` 按自身矩形裁剪后代，`mask` 按绘制产生的模板裁剪后代，`softMaskGuid` 改变图像自身的透明度。图片从工程 GUID 取纹理，按组件规则采样或切片，再完成填充裁剪、染色和合成。
- **文字**。富文本按布局宽度测量和换行，按钮文字居中，自动字号依据可用宽高调整。固定字号小于或等于零时，非空 UILabel 或 TextPro 会隐藏并报告诊断。
- **Spine**。图集页顺序与 `pngGuids` 对应。`skinIndex`、`animIndex` 从 0 开始，省略时选第一项。骨架放在节点原点，按布局高度相对于骨架声明高度缩放。
