Canvas CPU 渲染
===============

.. interpretation:: canvas-render 迁移解读
   :id: d7afb3d9-9344-49d2-bd66-aa956e86f8ef
   :status: active
   :implements: 2ff296f8-9e27-4925-b257-5523305f4249

   出发点是原始 Node 字段与类型保真、TSX 可读字段名通过唯一映射双射，以及共用一套布局和绘制。解读角度是区分持久化格式、渲染有效值、同次布局几何和图形资源所有权；历史字段仍可读取和往返，游戏停止新写入不授权删除历史数据。

   唯一字段表分别规定公共布局、文本控件、资源特效的节点归属、Node 名称、渲染名称、TSX 名称、类型与方向；按钮 label 和其他节点 text 独立，当前位置和历史位置保留。Long 保持完整范围，float32、向量与颜色按位恢复，文本使用最短无损表示；TSX 节点、字段和枚举域受白名单约束，缺失与空值不同。依赖组必须完整，排版模式互斥，不能以默认值遮盖不完整输入。原版字段冲突和待核对的平台证据保留原文 TODO。

   CanvasDocument 是唯一布局输入，调用方提供 viewport、资源字节、调色板、固定字体和显式时间。CanvasKit 软件 surface 承担绘制，Spine 3.8 只解析姿态与网格。Host 在 Node 取 PNG、尺寸、指纹、诊断与同次布局四角。渲染逻辑从调用方接收数据和后端。每次会话隔离资源，失败保留原因，绘制和释放同时失败保留两者。

   共享会话按严格 Schema 校验文档，经节点专属白名单与 DEFAULT 计算有效值，按父子布局和固定能力顺序完成绘制。Host 的 PNG 与节点几何同次交付，插件树直接消费该几何。IDE 在面板中持续播放 Spine。验收覆盖 Host PNG、节点几何和资源指纹，以及 IDE 实际像素、Spine 循环和布局编辑。布局、节点类型、文本、资源、并发及释放由相应测试验证。

   C4 规定模块与依赖，转换层负责 TSX 和序列化，Preview 负责工程资源准备及展示交付，AssetProcessing 负责候选切片输入装配。两者共用 CPU 渲染入口。字段映射与平台效果继续各按相应场景验收。

   全部 Canvas 语料用同一文档、视口、资源、字体和第 0 秒时间，对照现行 Node PNG 与固定归档引擎的完整 RGBA 和几何。归档页面仅为测试提供基准；现行侧直接渲染 CanvasDocument。失败报告布局相对路径和差异。

.. decision:: 单一文档与独占 CPU 会话
   :id: 04358cd2-3d4d-4fd5-b5b0-6f41c0f9e2da
   :status: active
   :implements: d7afb3d9-9344-49d2-bd66-aa956e86f8ef

   必要性是同时保全游戏字段、输出确定像素并向插件交付同次节点几何。已有 CanvasDocument 和转换器承担持久化语义，Zod 承担结构校验，CanvasKit/Skia 负责 CPU 图形和文字，Spine 3.8 负责姿态数据。选择显式输入与独占会话，布局先于绘制，资源在同次请求结算。调用方须显式传递资源、字体和时间，并消费本次绘制交付的几何。

.. design:: CPU 渲染阶段与输入输出
   :id: 0ed567d3-6e1b-450d-8f13-d682aa1583f3
   :status: active
   :implements: 04358cd2-3d4d-4fd5-b5b0-6f41c0f9e2da

   渲染会话接收完整 CanvasRenderInput 和组合根提供的 CanvasKit，按文档校验、父子布局、深度优先绘制及资源释放单向运行。资源和字体以字节及身份进入。调用方绑定文档内引用与字节，工程资源使用工程相对路径标记来源，未入库的资源使用候选成员名。Host 在 sRGB 预乘 RGBA 软件 surface 绘制，在 Node 编码 PNG 并交付资源指纹及同次节点几何。各阶段不修改持久化字段；悬空图片依下述白图规则绘制，已绑定资源读取失败或内容损坏仍报错。

   CanvasViewSchema 表达八种节点持久化字段，文档校验交付节点专属字段及原节点身份、层级和顺序。Canvas 容器接受格式层声明的根字段，CPU 布局以请求所给 viewport 作为根区域。布局消费同次投影并保留节点和索引链，展示层使用同次四角。会话持有临时 surface 和资源。验证包括透明空画布、确定性 PNG、图片 alpha 与九宫格、缺失资源及文档往返。TextPro 专有材质效果和完整节点能力的像素对照单独验收。

   VSIX 和独立 Pi 打包交付实际字体文件，并拒绝 Git LFS 指针。Host 启动和绘制会话共用 CanvasKit 字体注册校验。每个字体字节必须能注册并按声明名称匹配字型，失败时报告字体名称。会话以该字体提供器排版并取得普通文字的行高，以保证度量与绘制使用同一字体。

   自动排版默认采用 UPPER_CENTER，边距向零取整。纵向和横向排版按子节点初始矩形排位置；扩展字段保留读写，渲染不改变子节点尺寸。Grid 根据可用宽度、单元宽度和间距确定容量，对齐宽度取容量与实际子节点数的较小值；单元尺寸设定直接子节点外框，后代按该外框排版。

   .. code-block:: gherkin

      # language: zh-CN
      功能: CPU 渲染交付
        场景: 空画布采用请求的视口
          当 在 2 × 3 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="空布局" />
            """
          那么 Canvas PNG 交付 2 × 3 的画布与 0 个节点
          而且 Canvas PNG 的像素符合下表
            | X | Y | R | G | B | A |
            | 1 | 2 | 0 | 0 | 0 | 0 |

        场景: 拒绝未取回的发行字体
          假如 Canvas 字体文件只含 Git LFS 指针
          那么 字体校验和渲染以下 Canvas TSX 的首帧均报告 "Canvas 字体无法加载：ToolkitAlibabaPuHuiTiMedium"
            """
            <Canvas name="字体资源">
              <UILabel name="标题" size={[64,64,0]} text="标题" />
            </Canvas>
            """

.. implementation:: 共享布局保留初始尺寸与排版外框
   :id: abea1488-6a28-43a9-a766-45499748e3c6
   :status: active
   :implements: 0ed567d3-6e1b-450d-8f13-d682aa1583f3

   CpuCanvasLayout 保留排版前尺寸供几何对照；排版后的外框供后代布局、绘制、遮罩及节点四角使用。横向与纵向排版修改位置；Grid 用父级可用宽度确定列容量，按单元重设直接子节点外框。旧版在进入后代前完成同层重排。

   文字测量和绘制共用会话字体。

.. verification:: 对照旧引擎的默认与嵌套排版
   :id: 5f16c514-65d9-43d8-8b68-ff2506b1c887
   :status: active
   :implements: abea1488-6a28-43a9-a766-45499748e3c6

   legacy_geometry.test.ts 执行旧引擎的布局和排版方法，与同样布局字段进入共享渲染器后的子节点和后代矩形比较。用例包括纵排贴边尺寸、横纵默认对齐并启用扩展字段、未填满一行的 Grid 和其百分比宽度后代。legacy_parity.test.ts 另对全部语料执行旧 HTML 节点读取、布局和排版，按顺序比较节点名称、排版前尺寸和排版后几何。

.. implementation:: 原生枚举校验与绘制使用同一声明
   :id: 464b914f-6690-4b76-86ff-82913e76606e
   :status: active
   :implements: 0ed567d3-6e1b-450d-8f13-d682aa1583f3

   CanvasDocumentValidator 从 TSX 转换共用的枚举声明校验原生整数。布局、图形填充和文字对齐使用这些枚举成员表示默认值及渲染分支；原生整数越界在进入布局前报错。

.. verification:: 原生 Canvas 枚举越界阻断出图
   :id: 346b7c75-0dc2-4194-9ea4-985c72811672
   :status: active
   :implements: 464b914f-6690-4b76-86ff-82913e76606e

   cpu_boundary.test.ts 直接构造原生文档，分别输入锚点、伸展、填充及输入框内容类型的域外整数。共享出图入口拒绝每个文档，报告对应字段路径。

Canvas 固定字体交付
-------------------

.. interpretation:: Canvas 使用随工作区交付的固定字体
   :id: 09e3a43c-faf2-4bb7-813b-cb6e8e23276d
   :status: active
   :implements: 54d2967a-1669-43ec-b80e-ca9afec13085

   从重复出现的 Canvas 测试错误定位到固定字体的来源。原工作树可只得到 LFS 指针，CI 的 checkout 另行取得对象，测试、预览和发行构建却直接读取同一路径。可迁移要求同一源码检出携带可用的字体，测试与发行消费相同字节。用户要求消除反复手工修复和准备路径分裂，具体存储方式由设计决定。

.. decision:: 固定字体由普通 Git 二进制对象交付
   :id: e648215c-c062-4ecc-9328-a81d580b7bab
   :status: active
   :implements: 09e3a43c-faf2-4bb7-813b-cb6e8e23276d

   Canvas 排版和像素回归需要当前 Medium 字体的完整字节。已有唯一源文件和各入口的资源路径。继续使用 LFS 需要第二套对象交付，使用系统字体会引入外部来源。固定字体为 9,560,068 字节，使用普通 Git 二进制对象随源码交付，复用 Git 的对象校验。

.. design:: 源码检出携带可渲染的字体
   :id: 53746e51-95a9-4cd5-87e3-2bfefb11a801
   :status: active
   :implements: e648215c-c062-4ecc-9328-a81d580b7bab

   ``res/fonts`` 是固定字体的唯一源点。该目录的 TTF 以普通 Git 二进制对象保存。测试、源码预览和发行构建直接读取检出的资源。VSIX 与独立 Pi 在写入包前通过 CanvasKit 解码字体，两种发行包均使用通过解码的源文件字节。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 固定字体交付
        场景: 检出的发行字体能绘制中文标签
          假如 使用随应用分发的 Medium 字体
          当 在 64 × 64 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="固定字体">
              <UILabel name="标题" size={[64,64,0]} text="国" fontSize={24} boolBestFit={false} />
            </Canvas>
            """
          那么 Canvas PNG 交付 64 × 64 的画布与 1 个节点
          而且 Canvas PNG 含可见文字像素

.. implementation:: 同一字体进入渲染测试与发行包
   :id: 23525edf-0f5d-47f7-a98f-d488ac7c0699
   :status: active
   :implements: 53746e51-95a9-4cd5-87e3-2bfefb11a801

   Git 属性将固定字体目录的 TTF 声明为普通二进制资源，CI 与独立审计使用标准 checkout。NodeBundles 读取 Medium 字体，使用 CanvasKit 的 Typeface 解码入口校验，随后将同一份字节写入打包目录。开发期直接从仓库资源目录加载。

.. verification:: 字体对象、中文绘制与发行装配
   :id: a8fc301a-9f21-40b8-85ba-891e50b9b863
   :status: active
   :implements: 23525edf-0f5d-47f7-a98f-d488ac7c0699

   从 Git 暂存对象取出字体并对比迁移前 LFS 对象声明的长度与 SHA-256。固定字体交付场景通过首帧入口渲染中文标签并解码 PNG 检查实际可见像素。根 ``build:integration`` 装配 VSIX 和独立 Pi，两个产物中的字体分别与 Git 对象逐字节比较。

Rect 图形填充与滚动视口
--------------------------------

.. interpretation:: 游戏本体决定 Rect 图形行为
   :id: a5189bbb-da30-44ae-8b06-8d7c02580772
   :status: active
   :implements: eccb3cac-e660-451e-a012-79dbbd299145

   MechClient 7e350773 的 CanvasVar 使用 UIRectVar 和 BEUIRect 实现普通矩形及 ScrollRect；滚动时另挂 Unity ScrollRect。BEUIButton 继承 BEUIText，但与 BEUIRect 共用 SliceImageInfo。

   CanvasVar.LoadUI 在 UIRect 分支读取 fillMethod、fillAmount，ScrollRect 共用该分支。BEUI.cs 的 SliceImageInfo.SetSlicedTex 保留 Image.Type.Filled；Filled 使用裁后整张 Sprite 的 UV，Sliced 才将边距用于分区。填充是当前 Image 的网格行为；后代由单独的 Mask 或 ScrollRect 内的 RectMask2D 约束。滚动禁用由字段出现表示，编辑器在禁用时写布尔 false。

   游戏按 mask 字段是否出现添加 Mask；阴影使用 Unity Shadow 的二维偏移，距离的 z 分量不参与绘制。

   ScrollRect 禁用轴影响游戏交互，静态预览仅绘制节点、内容和视口裁剪。根据 CanvasVar.ReadColor、BEUIButton.SimpleLabel 和 ScriptButton 预制体，按钮的缺省颜色为白色，背景圆角最小为 1；标签居中，左右各内缩 14，按 3 至 55 的范围自动适配。普通状态的 Unity Button 乘色为白色，按下和禁用属于交互状态。

.. decision:: 在图形层处理 Filled 和 Sliced
   :id: edc0e476-5f5d-4735-bbb9-b5783ddd85b7
   :status: active
   :implements: a5189bbb-da30-44ae-8b06-8d7c02580772

   复用两版现有的 Sprite 裁切、图形绘制和遮罩链。裁切父节点合成层会裁掉普通子节点；先切成九宫格再裁图会改变纹理坐标。填充在当前图形内完成，开启 Mask 时才将图形覆盖率交给后代。

.. design:: Rect 图形与后代的裁剪边界
   :id: 18b06be0-6e8e-4bc4-aa71-69e4969281ec
   :status: active
   :implements: edc0e476-5f5d-4735-bbb9-b5783ddd85b7

   Rect 与 ScrollRect 共享填充字段。Filled 贴图按导入纹理裁出 Sprite，将整个裁切区域映射到矩形并应用填充轮廓。滚动视口单独限制后代。启用图形 Mask 时，后代同时服从实际图形模板和视口边界。

   滚动轴字段保留读写；同一初始布局下，轴的开关不影响静态预览像素。按钮背景、九宫格和默认标签颜色取自同一字段；静态预览使用普通状态。标签在预制体定义的文字区域内排版，按游戏规则解释字面反斜杠加 n 为换行。

   .. code-block:: gherkin

      # language: zh-CN
      功能: Rect 图形填充
        场景: 水平填充保留范围外的普通子节点
          当 在 40 × 20 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="矩形填充">
              <UIRect name="填充" size={[40, 20, 0]} color={rgba(0,0,255,255)} fillMethod="HORIZONTAL" fillAmount={0.5}>
                <UIRawImage name="子节点" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" pos={[30,-10,0]} size={[1,1,0]} color={rgba(255,0,0,255)} />
              </UIRect>
            </Canvas>
            """
          那么 Canvas PNG 的像素符合下表
            | X  | Y  | R   | G | B   | A   |
            | 10 | 10 | 0   | 0 | 255 | 255 |
            | 30 | 10 | 255 | 0 | 0   | 255 |
            | 31 | 10 | 0   | 0 | 0   | 0   |

.. implementation:: 双版 Rect 填充与视口
   :id: d12517d4-949f-479d-8acc-e05fbc1afab8
   :status: active
   :implements: 18b06be0-6e8e-4bc4-aa71-69e4969281ec

   CanvasFill 和 CanvasImageComposition 负责填充轮廓与 Sprite 映射；CanvasStencil 使用同一轮廓生成模板，CanvasNodeDispatch 绘制后代前应用视口。旧版 CanvasRenderNode 在当前图形画布上填充，滚动节点的内容包裹层使用矩形视口。

.. verification:: 贴图填充和后代边界的像素验证
   :id: 9171cf5a-d384-4f61-8baa-0caa6c57af69
   :status: active
   :implements: d12517d4-949f-479d-8acc-e05fbc1afab8

   cpu_boundary.test.ts 检查五种填充方向、填充范围外仍可见的独立子节点、视口外不绘制但节点几何完整，以及 Rect 和 ScrollRect 同时填写边距与填充时使用裁后整张 Sprite 的颜色。滚动轴用例以游戏导出的 false 值禁用两轴，核对静态图与启用时的完整 RGBA 相同且视口继续裁剪内容。legacy_parity.test.ts 对比两版填充、视口及按钮贴图的完整 RGBA。

与当前游戏的 Spine 和字体对齐
-------------------------------

.. source:: Canvas Spine 与字体对齐原文
   :id: 71e48a78-22e7-4b69-ac9c-9dac2e81dbdc
   :status: active

   1. Spine 预览、字体粗细及字段语义按游戏本体核对，新版与旧版参考同步修正。
   2. UISpine.skinIndex 显示对应皮肤，渲染测试覆盖字段和字体效果。

.. source:: 图片和 Spine 工程回归
   :id: d016d6e5-dc96-41c0-8f85-21c5176d83a3
   :status: active
   :source: 当前会话用户消息

   1. 图片节点与 Spine 字段按游戏本体解析和绘制。
   2. 包含 Spine 的真实工程纳入 [测试夹具] 枚举和渲染回归，新增输入发现的行为差异同步修正。

.. interpretation:: 持久化保真与游戏渲染行为
   :id: 07271daa-1862-41d0-8647-dafd26bde83a
   :status: active
   :implements: 71e48a78-22e7-4b69-ac9c-9dac2e81dbdc, d016d6e5-dc96-41c0-8f85-21c5176d83a3

   从游戏实际保存和绘制行为分别判断字段及呈现。包内 Spine 以名称引用，本地 Spine 以 GUID 引用，动画索引和皮肤索引独立保留。预览选择指定皮肤，动画采样在所选皮肤上执行。普通与纤细的常规文字使用同一 Medium 字体，字段仍需往返。按节点自身锚点放置 Spine 原点并保留越过节点矩形的姿态。新版在自己的 CPU 架构中采用同一游戏规则。

   Registry 的 CanvasVar 在加载 Spine 时优先识别包内名称，本地骨架同时出现两种引用时先选 JSON。加载后将 SkeletonGraphic 设为白色，保留骨架槽位和附件的乘色。MeshAttachment 的 UV 使用原始尺寸和裁切偏移，并应用图集旋转。普通图片的描边读取 X，阴影只使用 XY。工程回归通过实际资源验证落点和 RGBA。

.. decision:: 沿用 Canvas 转换和 CPU 预览的职责
   :id: fdbc52b7-b578-406b-a033-d3e970e6d11b
   :status: active
   :implements: 07271daa-1862-41d0-8647-dafd26bde83a

   已有 CanvasDocument、严格 TSX 字段映射、资源投影，以及单个 Medium 字体的预览输入。旧版使用浏览器绘图，新版选择继续由 CanvasKit 渲染，复用持久化字段和资源准备链。这样包内名称可以完整保留，本地资产按文件类型供 CPU 管线使用。包内内容实际由游戏载入，只有名称时保留节点和引用，不推测工程资源。CPU 绘制的业务验收仍需要完整布局、姿态与 PNG 通路。

.. design:: Spine 资源引用、姿态与常规字体
   :id: 18117adb-15a6-4a8d-8120-79d2f0db1ee4
   :status: active
   :implements: fdbc52b7-b578-406b-a033-d3e970e6d11b

   本条纠正迁移原文中 Spine 资源能力与显式时间验收所述的按姿态边界缩放居中。使用节点自身锚点作为骨架局部原点。节点高度除以骨架元数据高度得到比例，骨架元数据高度非正时按 200 计算。祖先遮罩和 viewport 决定裁剪范围，Spine 自身矩形不裁剪。用显式时间采样本地资源的零基动画索引，纹理列表按图集页顺序绑定。普通和纤细常规文字采用相同的 Medium 字体和度量，保留原始 lightFont 字段。

   原字段映射补充 UISpine 的字符串 nameInBundle，TSX 属性为 nameInBundle。资源名即使与 GUID 同形也不参与资源依赖查询。本地 atlas、SKEL、JSON 和贴图以各自类型供渲染输入使用。包内引用及未绑定节点保留布局身份。字段与资源准备可以独立验收，姿态需用同一文档请求的姿态、位置、遮罩和 PNG 像素验收。

   出现包内名称时保留布局，预览跳过同节点的本地骨架；本地 JSON 优先于 SKEL。Spine 初始图形颜色以白色计算，节点存储色仍保留。Registry 的 ScriptSpine 预制体启用 PMA 顶点色：先将槽位和附件相乘的透明度截断为字节，再将乘色乘以这个透明度字节并截断。SkeletonGraphicDefault 按原始颜色和透明度采样图页，采样之后才将 RGB 乘以采样的透明度。网格 UV 从附件原始尺寸映射到裁切并旋转后的图页坐标。图形阴影使用 XY 偏移，描边以 X 作为两轴距离。

   补丁分支 fix/canvas-spine 的 e245486c 为皮肤字段依据。UISpine 的原生 Long 字段 skinIndex 通过 TSX 属性 skinIndex 与二进制、Base64、内联 Hjson 往返。皮肤和动画独立按零基顺序选择，省略时取首项，越界时取最近一端。选中皮肤后恢复插槽的初始姿势；动画列表为空时保持设定姿态。附件纹理按图集页选择最近邻或线性采样。

   本地图集以 SkeletonGraphicDefault 为材质，运行时创建的 SkeletonDataAsset 不加载替换混合材质。MeshGenerator 对加法槽保留预乘 RGB 并清零源 alpha；在目标像素上增加 RGB，并保留当前 alpha。其余槽位使用材质的预乘源覆盖。阴影和描边用独立的覆盖帧，槽位图形按绘制顺序直接混合到目标。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 包内 Spine 资源的预览边界
        场景: 包内名称存在时保留几何并跳过本地资源
          当 在 8 × 8 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="包内骨架">
              <UISpine name="站立" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" size={[8,8,0]} nameInBundle="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" atlasGuid="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" jsonGuid="cccccccccccccccccccccccccccccccc" pngGuids={["dddddddddddddddddddddddddddddddd"]} />
            </Canvas>
            """
          那么 Canvas PNG 交付 8 × 8 的画布与 1 个节点
          而且 Canvas 首帧的第 1 个节点为 "站立"
          而且 Canvas 首帧第 1 个节点的左上角为 0, 0
          而且 Canvas PNG 的像素符合下表
            | X | Y | R | G | B | A |
            | 4 | 4 | 0 | 0 | 0 | 0 |
          而且 Canvas 首帧未报告诊断且无可播放动画

.. implementation:: Spine 资源输入和皮肤选择
   :id: f6ec3d35-01ab-44a4-b926-e501f1a1f6ab
   :status: active
   :implements: 18117adb-15a6-4a8d-8120-79d2f0db1ee4

   Canvas 节点、TSX 字段映射及 CPU 字段接口收录 nameInBundle 和 skinIndex。预览准备按图集、二进制骨骼、JSON 骨骼和图片交付引用字节。CpuSpine 使用 Pixi Spine 解析图集与骨架、选择皮肤与动画、采样插槽状态和世界顶点；贴片取 Pixi 算好的旋转图集角点，网格走 Pixi TextureMatrix。Registry 的 SpineAtlasAsset 在图集声明了图页尺寸时保留它，只在缺少尺寸时使用材质纹理的实际尺寸。CpuSpine 同样以声明尺寸计算归一化 UV，再映射到已导入的纹理。CanvasKit 负责纹理采样、网格光栅和同一 Canvas 合成。会话复用骨架与导入后的图页。静态检查把 Spine 运行时接入限定于 CpuSpine，并拒绝使用轴对齐的附件 UV 重算旋转贴片。

   CpuSpine 初始化区域附件的图集偏移。按 Registry 的 BEUISpine.RefreshScale，在更新骨骼世界变换前写入计算得到的单精度骨架缩放，再在当前节点变换下直接绘制槽位。Registry 的 MeshGenerator 先用裁剪附件切割三角网格，再按样点绘制；CPU 绘制在对应槽位区间内使用不带抗锯齿的裁剪路径，保留附件原有纹理透明度。会话复用保留目标 alpha 的加法 blender。使用阴影或描边时，才将姿态边界经节点变换映射到最终设备坐标，为效果覆盖帧的左上向下取整、右下向上取整。CanvasImageComposition 仅从覆盖帧合成效果，偏移随节点变换，效果完成后释放帧图像和 surface。

   CpuRenderSession 为 Spine 保留图页解码后的直通透明度，由 CanvasKit 在采样之后预乘。CpuSpine 将槽位和附件色换算为游戏的八位 PMA 顶点色。旧版完整引擎以未预乘的 ImageBitmap 上传图页，由 Pixi 在混合时乘以采样透明度。旧版先组合节点和父链的最终布局矩阵，在光栅化前保留原始位置；DOM 取整后的边界仅用于计算成品画布在节点内的放置偏移。

.. verification:: Spine 字段往返与预览输入验证
   :id: 94500467-0f1e-4904-a03e-e004f5f45c46
   :status: active
   :implements: f6ec3d35-01ab-44a4-b926-e501f1a1f6ab

   在二进制、Base64、内联 Hjson 和 TSX 往返中核对包内名称、转义字符、动画索引、皮肤索引、文件依赖与原二进制字节。预览准备测试核对引用到的资源类型、字节和 Medium 字体输入。CPU 测试用双皮肤、双动画骨架及双色最近邻图集渲染 PNG，检查省略、显式切换和两端越界时的第 0 秒附件位置及相邻采样颜色，并检查皮肤和动画独立选择时跨周期的采样位置。文字像素属于完整 CPU 绘制的验收。

   在不透明与半透明蓝色背景上绘制使用加法混合的红绿槽位，核对源颜色与背景颜色相加并保留背景 alpha；同一输入使用乘法与滤色槽位时仍按运行时默认材质源覆盖。另验证描边和半透明阴影能越出节点矩形，且透明区域不会产生矩形阴影。

   CPU 测试核对旋转裁切网格的双色像素、包内名称优先、本地 JSON 优先，以及透明节点色保留附件的原始颜色。

   Spine 材质用两端颜色和透明度都不同的图页检查线性插值，逐像素核对半透明槽位的颜色与透明度。将骨架裁剪附件的边缘放在像素内部，检查裁剪边界外像素透明、边界内像素保留原始 RGBA。同一骨架原点分别由整数和半像素节点边界产生，核对完整 PNG 一致；附件跨像素边缘时，新旧两版核对完整 RGBA，旧版不额外启用 WebGL 多重采样。兔子工程第 0 秒与 0.2 秒的像素使用实际图页、骨架顶点和位置的线性采样计算核对。

   Spine 图页导入用例对声明尺寸 4×1 的图页设置 maxSize 2，附件引用图集右半区。两个内部像素均为第二个导入纹素的蓝色，边界外透明；直接采样原页会在右侧读到黄色，把导入尺寸误当图集尺寸则会错置 UV。

.. verification:: 兔兔回家工程的 Canvas 像素
   :id: 777a19ee-d042-4ac8-bdef-8a73cd02d272
   :status: active
   :implements: f6ec3d35-01ab-44a4-b926-e501f1a1f6ab

   project_render.test.ts 通过 Host 读取兔兔回家_release 的全部独立 Canvas 并出图。单节点复用同一工程输入，校验兔子的非零动作索引在第 0 秒与 0.2 秒的像素、三页图集的河狸房子、JSON 骨架的手指，以及障碍贴图主体、半透明边缘和留白。

.. design:: 文字换行与 TextPro 行距
   :id: 7b748b0b-fe50-4e66-91b1-ce1465dbc0f7
   :status: active
   :implements: fdbc52b7-b578-406b-a033-d3e970e6d11b

   旧版 RichTextParser.parse 识别反斜杠加 n 的换行。共享渲染在构造文本段前将该序列解释为换行符，保留存储文字。TextPro 的行距增量随字号缩放，每个行距单位为基础字号的百分之一。布局采用统一 Medium 字体；行距和换行的规则由绘制入口复用。

   TextPro 的字形内填充与外轮廓分开绘制。字形顶点渐变、底影方向和文字可见性规则见本节下方的艺术字与字号诊断设计。粗斜体、下划线与删除线由字体样式位确定。

   .. code-block:: gherkin

      # language: zh-CN
      功能: TextPro 显式换行和相对行距
        场景: 增大与收紧行距分别影响两行字形
          假如 使用随应用分发的 Medium 字体
          当 在 80 × 80 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="文字行距">
              <TextPro name="加大行距" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" alignment="UPPER_LEFT" size={[40,80,0]} fontSize={20} boolBestFit={false} color={rgba(255,255,255,255)} text={"H\\nH"} lineSpacing={6} />
              <TextPro name="收紧行距" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" alignment="UPPER_LEFT" size={[40,80,0]} fontSize={20} boolBestFit={false} color={rgba(255,255,255,255)} text={"H\\nH"} lineSpacing={-4} pos={[40,0,0]} />
            </Canvas>
            """
          那么 PNG 从横坐标 0 开始的 40 列内，两个文字行的首个可见像素相距 21 行
          而且 PNG 从横坐标 40 开始的 40 列内，两个文字行的首个可见像素相距 19 行

.. implementation:: 富文本换行与 TextPro 段落行高
   :id: 2e6d2781-be5b-4b63-8c3e-1db44dc826d0
   :status: active
   :implements: 7b748b0b-fe50-4e66-91b1-ce1465dbc0f7

   RichTextParser 转换换行序列后构造本次文本段。CpuCanvasNodes 将 TextPro 的相对行距换为 CanvasKit 段落行高系数，并启用上下均分，不改写节点字段。

   CpuCanvasNodes 用同样字号和宽度绘制文字轮廓和文字填充；CanvasKit 段落负责文字装饰和阴影。

.. verification:: 双版 TextPro 换行像素回归
   :id: f9e1dc84-82c7-4c20-935a-896ff079f624
   :status: active
   :implements: 2e6d2781-be5b-4b63-8c3e-1db44dc826d0

   legacy_parity.test.ts 用固定字号 20 绘制带转义换行的相同字符。输入行距增量 6 和 -4 时，从图片透明度识别到恰好两行；现行与归档引擎的两行分别相距 21 和 19 像素。

   cpu_boundary.test.ts 在 Node 生成 TextPro PNG，分别验证描边、发光、底影及字面的实际颜色；在渐变用例中验证相邻字形分别从颜色渐变起点开始。

半透明图片的阴影与描边
----------------------

.. interpretation:: 以图像实际透明度决定特效
   :id: bdb41f09-608d-40c7-9a61-1d2100f85471
   :status: active
   :implements: 397d6594-138a-4858-abe3-97e44c673d2c

   从同一节点矩形可承载不同像素形状出发，按实际像素绘制意味着透明留白无贡献，半透明像素按 alpha 减弱特效。旧版需要检查并修正图片阴影和描边；新版仅在存在相同错误时同步修改。矩形几何、文字效果和子节点绘制不属于本次纠偏。合成技术由各版既有渲染后端决定。

.. decision:: 在图片绘制层合成偏移副本
   :id: 063bf011-e942-4638-95bc-14b96ee1c661
   :status: active
   :implements: bdb41f09-608d-40c7-9a61-1d2100f85471

   旧版图片、九宫格与 Spine 已输出各自的 canvas，原有 box-shadow 只能取得节点矩形，给整个节点加滤镜又会计入文字和子节点。选择在独立 canvas 上用浏览器原生 SVG Filter 合成，所有偏移副本都从同一张源图的 alpha 取样，避免串联阴影使副本继续投影。新版 CanvasRenderer 调用 CPU 图片合成，以同一图片 alpha 规则绘制特效。

.. design:: 当前图形的透明度与特效范围
   :id: 8c35e560-70c8-47c0-8aad-d845767df6c2
   :status: active
   :implements: 063bf011-e942-4638-95bc-14b96ee1c661

   旧版合成从已绘制画布的 SourceAlpha 取样，按阴影偏移和描边的四个对角偏移着色，保留源图在最上方。滤镜尺寸以图片画布为基准，留出偏移和模糊范围。异步绘制完成后应用同一节点的特效；只作用于当前画布，沿用祖先裁剪。非图片节点保留旧版形状阴影与描边。新版沿用 CPU 渲染原有 alpha 合同。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 图片阴影保留来源透明度
        场景: 透明纹素的偏移位置保持透明
          假如 准备 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的 2 × 1 RGBA 纹理 "ff0000ff00000000"，导入上限为 2
          当 在 4 × 1 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="阴影">
              <UIRawImage name="图片" anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" size={[2,1,0]} fileGuid="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" shadowColor={rgba(0,255,0,255)} shadowDistance={[2,0,0]} />
            </Canvas>
            """
          那么 Canvas PNG 的像素符合下表
            | X | Y | R   | G   | B | A   |
            | 0 | 0 | 255 | 0   | 0 | 255 |
            | 1 | 0 | 0   | 0   | 0 | 0   |
            | 2 | 0 | 0   | 255 | 0 | 255 |
            | 3 | 0 | 0   | 0   | 0 | 0   |

.. implementation:: 旧版图片画布挂载原生滤镜
   :id: 4c3e1ef5-0a5c-4bd6-8a3c-6f944dbcce5b
   :status: active
   :implements: 8c35e560-70c8-47c0-8aad-d845767df6c2

   独立旧版工作区的 CanvasRenderNode 中，通用阴影描边渲染器维护每个节点的滤镜定义，普通图、九宫格和 Spine 的成品画布经该渲染器挂载。独立的 SourceAlpha 偏移副本以特效色着色后与 SourceGraphic 合并。当特效关闭时清除定义与画布滤镜；纯形状仍走 box-shadow。

.. verification:: 旧版透明留白和半透明像素验收
   :id: cdb49ded-74b0-4431-a370-d64ac48a4e45
   :status: active
   :implements: 4c3e1ef5-0a5c-4bd6-8a3c-6f944dbcce5b

   用旧版 TypeScript 编译入口生成运行时脚本，执行特性渲染与画布挂载，将生成的 SVG Filter 交给 resvg 光栅化。测试图含透明留白、单个 50% alpha 像素和不透明像素。核对透明区无虚假矩形影子，半透明像素的阴影与描边按比例减弱，不透明像素的阴影可超出原画布，四个描边副本彼此独立且源图在上。同步和异步挂载均得到滤镜，嵌套画布不受影响；关闭特效后移除滤镜，纯形状仍计算矩形阴影。

九宫格的导入纹理坐标
--------------------

.. interpretation:: 裁切框和边距对应游戏导入纹理
   :id: 225a5cb6-a977-4384-a16b-79b967dbb2e8
   :status: active
   :implements: 31fee524-4d37-4d9a-876d-735bbdf0b07b

   出发点是 60 边距九宫格预览只剩下左下角贴图。要求九宫格按导入后的纹理坐标计算裁切和边距，使四角与边在预览中保持可见。源尺寸、maxSize 与取样调查由决策依据游戏导入链给出，不在本解读中写成原文数字。

.. decision:: 传入导入尺寸并在切片前缩放
   :id: 866e3933-0f61-449d-8031-e951888e8808
   :status: active
   :implements: 225a5cb6-a977-4384-a16b-79b967dbb2e8, 0215bfb7-af97-4651-b01b-c0d58b667b09

   游戏 PicResizePanel.ResizeTo 以 maxSize 限制最长边，保持宽高比并向下取整；它用 GetPixelBilinear 逐纹素缩放，再将裁切和边距作用于导入纹理。沿用 GUID 资源投影并从解码源图复现该缩图步骤。普通 Canvas 绘制从目标像素中心采样，且中间位图往往先预乘，不能表达游戏在直通 RGBA 上按左下整数坐标取样。直接改为全图会丢失真实子矩形；读取游戏临时 WebP 会使独立预览依赖额外的游戏缓存。

.. design:: 九宫格的纹理预处理
   :id: 08ad8beb-2283-4f5d-838c-64ea417f51cc
   :status: active
   :implements: 866e3933-0f61-449d-8031-e951888e8808

   按图片 GUID 将正 maxSize 作为纹理上限交给共享 Canvas 渲染。最长边超过上限时，将该轴直接设为 maxSize；短边按游戏 ResizeTo 的单精度运算同比缩小并向下取整，最小为一个像素。ResizeTo 从左下原点用目标整数纹素坐标除以目标尺寸计算 UV，在原图上按 GetPixelBilinear 规则把 UV 乘以原始尺寸，对相邻纹素的直通 RGBA 分别插值并写入 RGBA8。普通图片及软遮罩从所得纹理取样；九宫格在其上使用图片 GUID 的裁切和边距元数据。Spine 按图集页的尺寸建立 UV，再用该 UV 取样导入纹理。无上限或原图小于上限时直接使用源图。

   非空 ``slice2`` 优先，否则读取旧像素 ``slice``。两者顺序均为左、右、下、上边距及左、右、下、上裁切量。比例在实际导入宽高上以 float32 相乘，中点取偶舍入。右上坐标先从纹理宽高减去对应裁切量，再舍入。Canvas 保存的旧四向量继续参与格式往返，绘制从图片资源元数据取得切片。Host 首帧、工作线程和播放输入共同携带这两种元数据，指纹随其变化。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 九宫格在缩图后裁切
        场景: 使用导入后的第二个纹素
          假如 准备 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的 3 × 2 RGBA 纹理 "00ff00ff00ff00ff00ff00ff000000ffff0000ff0000ff01"，导入上限为 2
          而且 图片 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的元数据为
            """
            guid: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
            slice2: "0,0,0,0,0.5,0,0,0"
            """
          当 在 1 × 1 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="缩图">
              <UIRect name="切片" size={[1,1,0]} slicedPicGuid="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" slicedRectLB={[1,0,0]} slicedRectRT={[2,1,0]} slicedBorderLB={[0,0,0]} slicedBorderRT={[0,0,0]} />
            </Canvas>
            """
          那么 Canvas PNG 的像素符合下表
            | X | Y | R   | G | B   | A   |
            | 0 | 0 | 128 | 0 | 128 | 128 |

.. implementation:: GUID 元数据与九宫格采样
   :id: b863f483-b27c-4e45-95b9-664314213b9d
   :status: active
   :implements: 08ad8beb-2283-4f5d-838c-64ea417f51cc

   GuidMetadataParser 读取工程图片的 maxSize、slice2 和历史 slice，EntityCanvasResources 按 GUID 解析资源，CanvasPreview 将元数据和原图字节一起交付共享渲染。CpuRenderSession 从 CanvasKit 取得直通 RGBA，使用单精度 UV 与跨源纹理边缘的 Repeat 规则计算四点插值，将导入纹理交给普通图片、软遮罩、九宫格及 Spine。ImageSlice 将图片元数据转为导入纹理上的整数裁切框和边距。会话按 GUID 复用源图和导入结果，并统一释放。

.. verification:: 九宫格纹理导入尺寸与裁切坐标
   :id: 2602ce95-1435-4b62-9c4a-2557ee317e8f
   :status: active
   :implements: b863f483-b27c-4e45-95b9-664314213b9d

   cpu_boundary.test.ts 将 22×1 纹理、maxSize 15 和导入纹理的第 14 列交给共享渲染入口。原图只有最后一列是绿色；PNG 的唯一像素必须为不透明红色，用来区分按导入后的坐标裁切和缩放后宽度少一列这两种行为。

   另将 3×2 纹理缩到 2×1，检查右侧纹素来自源图底行横坐标 1.5，在不透明红色与透明边缘的蓝色之间取得直通 RGBA (128, 0, 128, 128)。这一区分目标像素中心、上下方向和先预乘再插值。

   cpu_stages.test.ts 以 maxSize 2 导入带不同颜色和透明度的 4×1 纹理。普通图片与使用该纹理作为软遮罩的图片都必须保留一个不透明红像素和一个透明像素；直接缩放未导入的纹理会在这两个位置混入相邻纹素。

两版图片合成一致性
------------------

.. interpretation:: 两版应用同一图片规则
   :id: d75c3bcd-468a-4c7d-a7ef-e883e715c5b7
   :status: active
   :implements: b9e5ad5c-5d9e-45dc-acf5-f927cc33dbe6, 1cd68b5a-0bad-42a5-8247-297a7d1b0831

   两版指旧版 DOM 预览和新版 CanvasKit 绘制。两者按同一游戏行为处理：像素 alpha 决定图片特效，九宫格以游戏导入尺寸读取裁切框和边距。具体绘制后端及实现由下游决定。

   图片 GUID 提供导入纹理中的裁切及边距，目标矩形决定网格顶点。比例和历史像素的读取规则共用一个实现。Unity 根据目标空间按轴等比压缩相对边距，源纹理坐标与目标顶点独立。

.. decision:: 在各自图片合成阶段使用原生后端
   :id: 8c4e6561-5376-4788-a8c5-294d312fcb4c
   :status: active
   :implements: d75c3bcd-468a-4c7d-a7ef-e883e715c5b7

   旧版用 Canvas 2D 和 SVG Filter 合成，九宫格复用 Pixi 网格，以显式取样控制 Canvas 2D 缩小时的额外滤波及 GPU 通道量化。新版布局产物已定义输入，选择在既有图片合成阶段用 CanvasKit 软件 surface、采样和阴影滤镜完成绘制。两版按游戏采用同一坐标、双线性采样及 alpha 规则，新版不引入 DOM 或第二个 PNG 入口。

.. design:: CanvasKit 的导入尺寸与图片特效
   :id: ebf121b4-4cc7-4b9b-8a42-06b02a1a948e
   :status: active
   :implements: 8c4e6561-5376-4788-a8c5-294d312fcb4c

   资源输入以 Option 表达导入尺寸上限、比例切片和历史像素切片；预览从 GUID 元数据投影到资源。九宫格绘制先限制最长边，再按所选图片元数据裁切及分区。图片着色和软遮罩先作用于当前图层；阴影和四个描边偏移均从其快照采样，最后绘制源图。合成只交付当前图形，独立释放解码图、临时 surface 和滤镜。

   共享解码入口为原图、软遮罩、九宫格和 Spine 保留直通 RGBA。图片材质先分别插值各纹理通道，再应用着色及透明度规则；写入图层时才计算预乘颜色。

   Registry 为九宫格选用不带 mipmap 的双线性 Clamp。各格从导入后的纹理直接取样，不逐格缩小纹理；裁切框和边距均在同一级纹理坐标中计算，零宽源区间保持其 UV 不动。导入缩图在原级纹理上按 ResizeTo 取样。Registry 的 CanvasVar 通过 GetShareTexture 读取普通图和软遮罩时使用默认关闭的 mipChain；它们的采样同样直接读取原级纹理。在临时图层产出后，旋转、缩放和特效仍由位图合成阶段处理。

   成品位图以原尺寸平移到整数像素时，按 Skia 的 SkPMSrcOver 位图行规则混合：在预乘 RGBA 上，将目标通道乘以 (256 − 源 alpha) 后除以 256 并截断，再加对应的源通道。此处匹配旧版软件位图绘制；经过缩放或旋转的成品仍走纹理采样。

   普通图片或九宫格的成品在纯平移时，将矩形四边定位到设备像素网格，布局角点仍保持原始坐标。图片模板使用相同绘制边界，避免图形和遮罩放在不同像素上。应用旋转时沿原变换绘制。

   无贴图的方框按游戏过程图形材质的边缘距离求覆盖。矩形及滚动矩形的衰减宽度为 2，按钮为 1；绘制区域在布局矩形的每边扩展半个衰减宽度。圆角半径与描边厚度都以短边为基准，最大为短边的一半。描边宽度恰为零时启用实心填充；负值钳制到零宽度，仅保留边缘衰减范围内的覆盖。边缘覆盖使用扩展区域上的采样位置，邻接像素按连续覆盖改变透明度，节点几何保留原始位置。模板先检查图形或副本的染色 alpha，再按覆盖是否为正写入。透明图形的阴影与描边副本继承源 alpha。

   图片切片先按轴检查裁切区间，起点越界、终点反向或超出纹理时重置该轴裁切。左边距或下边距越界时重置对应轴的两侧边距。整体裁切宽高为零时恢复整图及零边距；右上边距为负或边距之和超过裁切尺寸时清零四边距。源采样将底部原点转换为画布顶部原点。目标中相对边距之和超过可用尺寸时按 Unity uGUI Image.GetAdjustedBorders 等比压缩，两侧相接；其他情况保留边距，中心伸缩。目标边距不单独取整。

   .. code-block:: gherkin

      # language: zh-CN
      功能: CanvasKit 过程方框边界
        场景: 边缘覆盖使用布局的小数坐标
          当 在 16 × 12 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="亚像素">
              <UIRect name="背景" pos={[2.375,-2,0]} parentAnchor="UPPER_LEFT" anchor="UPPER_LEFT" size={[12,8,0]} color={rgba(255,0,0,255)} />
            </Canvas>
            """
          那么 Canvas 首帧第 1 个节点的左上角为 2.375, 2
          而且 Canvas PNG 的像素符合下表
            | X | Y | R   | G | B | A   |
            | 2 | 5 | 255 | 0 | 0 | 143 |

        场景: 图片比例切片优先于历史像素和 Canvas 旧参数
          假如 准备 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的 2 × 1 RGBA 纹理 "ff0000ff0000ffff"，导入上限为 2
          而且 图片 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的元数据为
            """
            guid: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
            slice: "0,0,0,0,0,1,0,0"
            slice2: "0,0,0,0,0.5,0,0,0"
            """
          当 在 1 × 1 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="比例">
              <UIRect name="切片" size={[1,1,0]} slicedPicGuid="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" slicedRectLB={[0,0,0]} slicedRectRT={[1,1,0]} slicedBorderLB={[0,0,0]} slicedBorderRT={[0,0,0]} />
            </Canvas>
            """
          那么 Canvas PNG 的像素符合下表
            | X | Y | R | G | B   | A   |
            | 0 | 0 | 0 | 0 | 255 | 255 |

        场景: 图片只保存历史像素切片时仍能读取
          假如 准备 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的 2 × 1 RGBA 纹理 "ff0000ff0000ffff"，导入上限为 2
          而且 图片 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的元数据为
            """
            guid: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
            slice: "0,0,0,0,1,0,0,0"
            """
          当 在 1 × 1 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="历史"><UIRect name="切片" size={[1,1,0]} slicedPicGuid="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" /></Canvas>
            """
          那么 Canvas PNG 的像素符合下表
            | X | Y | R | G | B   | A   |
            | 0 | 0 | 0 | 0 | 255 | 255 |

.. implementation:: 图片绘制与资源尺寸投影
   :id: 4e9def1f-4536-4da9-b12d-ce2255fab238
   :status: active
   :implements: ebf121b4-4cc7-4b9b-8a42-06b02a1a948e

   旧版在独立画布上按导入尺寸裁切，以比例计算目标边距，并用 Pixi 三角网格映射到画布像素。新版 CanvasRenderer 在文档校验及布局后调度节点绘制。CanvasImageComposition 用 CanvasKit 顶点网格按源与目标边界映射九宫格；零宽或零高的源区间保留常量 UV，反向源区间由 UV 顺序表达。普通图片和九宫格共用 CPU 合成；静态预览资源准备交付 maxSize。

   CpuRenderSession 用 CanvasKit 解码纹理。九宫格、普通图、软遮罩与 Spine 共用直通 RGBA 纹理缓存，在双线性采样后预乘。

   Registry 的 SliceImageInfo 以关闭 mipmap 的方式取得九宫格纹理，UIIconVar.CheckTex 为其设置双线性过滤和 Clamp。完成导入尺寸处理后，两版均直接用该级纹理及连续 UV 采样切片及填充区间。旧版片元从四个相邻 texel 计算双线性结果，采样后预乘并量化到 RGBA8，不再让浏览器纹理指令提前量化结果。新版在 CpuRenderSession 按 ResizeTo 的整数纹素坐标生成导入纹理。CanvasImageComposition 对普通图与软遮罩调用 CanvasKit 的原级线性采样；旧版普通图仍委托画布缩放，缩小可能触发中间层过滤。新版的二分层及四位权重采样仅用于成品位图合成。

   CanvasImageComposition 将与目标像素逐一对应的成品位图交给 CanvasKit blender。CpuRenderSession 在首次使用时创建该 blender，在会话关闭时释放；普通图片、九宫格和 Spine 帧共享位图定位、特效和合成。

   CanvasImageComposition 通过 CanvasPixelGrid 取得图片绘制边界。CpuCanvasNodes 在现有 CanvasKit 会话中提交过程图形的半径、衰减宽度及画笔参数；同一着色器提供方框可见颜色和二值模板覆盖。旧版使用独立像素画布计算方框边缘，纯平移的图形按最终设备像素中心取样，再使用浏览器合成。浏览器截图用于分阶段对照，游戏的方框规则不由 CSS 边线或截图量化决定。

.. verification:: CPU 图片像素验证
   :id: f43f1e3b-0fd5-49dc-aa74-e0146190af1a
   :status: active
   :implements: 4e9def1f-4536-4da9-b12d-ce2255fab238

   真实 CanvasKit 软件 surface 的测试将较大的四角透明贴图按导入尺寸绘制，读取成品的四角与四边。像素断言验证半透明来源的阴影 alpha 以及四向描边的合成。

   分色纹理验证窄框两侧在几何中点相接，双版像素对照确认正中线性混色为 (128, 0, 128, 255)。CPU 用例另验证无效裁切恢复整图。九像素缩到四像素的纹理用例验证直接从原级取样；冰雪边框检查大幅缩小后的双版完整 RGBA。

   CPU 用例把两像素透明边缘放大到六像素，分别检查透明底上的完整 RGBA 与叠到白底后的完整 RGBA。

   CPU 位图叠层用例分别读取普通图片、盖上半透明九宫格、再盖上教程遮罩的完整预乘 RGBA。在低透明度的测试列中，普通图的 alpha 1 经 GammaAlpha 后量化为 0，九宫格保留 alpha 1，最后叠上输入 alpha 128、经 GammaAlpha 后为 56 的黑色遮罩。另一列核对三个阶段的全部通道。

   CPU 原图缩放用例把不透明红色与 alpha 51 的蓝色交替列从 8×8 绘制到 3×3。每行的三个目标像素中心，从原级纹理分别取 1/6、1/2、5/6 的红色权重；RGB 和 alpha 分别插值，经 GammaAlpha 后再预乘。二分层会先把三列平均成同一颜色；先预乘再插值则改变红蓝比例。回归逐像素检查预乘格式的完整 RGBA。

   legacy_parity.test.ts 分别比较普通图和九宫格缩至单像素、放大到六像素的完整 RGBA。源纹理由全透明黑色和不透明白色两列组成，用直通中点颜色独立计算新版的预乘输出：普通图保留 GammaAlpha，九宫格使用线性覆盖率。WebP 两级缩小另作全帧 RGBA 对照。

   同一测试以语料中的 7075×7079 冰雪贴图绘制 1080×2160 的无边距九宫格，在两版分别比较左上角 584×28 区域的完整 RGBA。该用例覆盖奇数纹理尺寸、不同轴缩放比例及半透明覆盖与通道截断。

   使用语料中的排行榜按钮纹理比较两版的完整 RGBA。原尺寸 180×111 的普通图验证 WebP 解码；300×90 的无染色九宫格验证采样，透明底上的按钮核对默认色染色，白底上的按钮核对最终合成。这三个独立用例覆盖单轴压缩、中心伸缩与半透明像素。

   两版绘制 4×8 的矩形和 4 像素边线，检验根据短边限制厚度，扩展框之外的像素全透明，扩展框内的直边首个像素为四分之一覆盖。

   CPU 用例分别检查 64×64 圆形内描边的半透明内沿，以及它与圆形模板内的白色头像合成后的 RGBA。双版门禁在同一视口中对照独立描边和头像合成的完整 RGBA；其中浏览器的画布输入量化和最终截图是独立的观察阶段。

   CPU 用例在整数位置和偏移 0.375 的位置绘制同一方框，分别检查布局角点及直边像素的 Alpha 191 和 143，区分原生覆盖与取整后的布局。双版绘制全宽背景，分别检查实心和零宽边缘的视口边缘及内部；再用偏移 0.375 的按钮核对左右边缘的 Alpha 都为 24。

.. implementation:: 原始图片按当前贴图启用软遮罩
   :id: c0bde44d-647c-413e-a653-2846d2548cc8
   :status: active
   :implements: ebf121b4-4cc7-4b9b-8a42-06b02a1a948e

   旧引擎在 UIRawImage 未绑定图片时绘制着色后的白色占位并直接结束；视频布局在游戏内才给节点绑定动态内容。CanvasImageComposition 在没有图片引用或引用为空时保留整块占位。存在图片引用时，软遮罩作用于该图片的图层。布局原有的软遮罩字段保持不变。

.. verification:: 两版未绑定图片的占位像素
   :id: 81a00e63-3175-49fd-aeae-325979e42bbb
   :status: active
   :implements: c0bde44d-647c-413e-a653-2846d2548cc8

   legacy_parity.test.ts 给两个 UIRawImage 节点同一张半透明且含透明区的软遮罩，主图片引用分别省略及设为空字符串。归档引擎截图和现行 Node PNG 的两块占位均应为不透明白色，并比较两版完整 RGBA 和重绘结果。

旧版浏览器渲染的确定性
----------------------

.. interpretation:: 以图像依赖约束旧版出图
   :id: e2bdd567-92c5-4da2-9753-a6e5cf673c64
   :status: active
   :implements: 08e5f46b-b4a0-4455-9cf8-b4f51dd02d00

   同一输入多次出图的像素稳定性由实际依赖和后端身份决定。字体先于依赖字体的布局，素材先于依赖它的绘制，像素完成后才截图。无依赖的读取与节点绘制可并行，叠放由源布局顺序决定。相同浏览器构建及后端配置下比较全部像素，容差为零。

.. decision:: 每轮收敛资源任务并固定栅格后端
   :id: fc02c63e-c9b4-45a7-95f9-e6de1a171e46
   :status: active
   :implements: e2bdd567-92c5-4da2-9753-a6e5cf673c64

   完成计数遗漏蒙版，Spine 共用可变采样状态，固定帧数和浏览器自动探测都无法表达实际依赖。沿用旧版 DOM 布局与 Canvas 绘制，用 Promise 表达依赖，CSS 合成与 Canvas 2D 固定软件路径，Spine 选定 WebGL2，受控进程指定 ANGLE SwiftShader 并核验实际后端。

.. design:: 旧版布局、素材与像素交付
   :id: 224e2b4f-18f2-498b-ad6d-0151957656ad
   :status: active
   :implements: fc02c63e-c9b4-45a7-95f9-e6de1a171e46

   一轮渲染先加载字体、确定 DOM 层叠及布局，再并发运行各节点任务。主图和蒙版并发解码，提交依赖二者。Spine 的骨架、图集和图页并行读取，各图集独占可变纹理，渲染固定姿态后复制像素并释放 WebGL 资源。渐变以布局尺寸生成并等待解码。出图等待本轮任务结算，再通过 Chromium 的新表面重绘路径取得合成结果。进程启动及接管时核对实际后端和启动参数，同一服务的所有 worker 和同一 worker 的重启须采用同一浏览器构建和后端。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 归档渲染任务结算
        场景: 一轮交付等到最后一个素材完成
          当 归档渲染轮次按蒙版、独立节点、主图的顺序完成输入
          那么 独立节点可先提交，归档渲染轮次在主图完成后才结算

.. implementation:: 旧版渲染轮次与后端身份
   :id: fd9de991-6c41-4899-ab56-25fcc5b2c369
   :status: active
   :implements: 224e2b4f-18f2-498b-ad6d-0151957656ad

   独立旧版工作区的 CanvasRenderWork 持有本轮资源和任务，CanvasRenderPipeline 确定布局后交付任务。BrowserProcessManager 核验 CDP 后端报告，BrowserRenderService 比较 worker 身份并等待渲染 Promise，再截取页面。

.. verification:: 旧版乱序与后端验收
   :id: a1a72826-149e-4197-bc41-31b0d86bb432
   :status: active
   :implements: fd9de991-6c41-4899-ab56-25fcc5b2c369

   用可控延迟反转主图和蒙版的解码完成顺序，确认独立节点先提交、蒙版节点继续等待；比较两个冷 worker 与重复使用的 worker 的 PNG 字节，并验证翻转蒙版改变结果。Spine 从实际交付画布验证固定姿态像素。后端校验覆盖接受指定软件配置和拒绝硬件或不同合成配置。

悬空图片 GUID
---------------

.. interpretation:: 悬空图片属于可渲染输入
   :id: 7ef1afaf-398a-4690-b45f-b78b05170434
   :status: active
   :implements: 29f85456-b78a-4bc2-b93e-32a563b789b4

   资源查不到图片 GUID 时，以不透明白图作为像素来源并报告警告。已有图片的解码错误仍是错误；骨架和图集是结构数据。白图和显式白色纹理走同一绘制过程，悬空引用保留在布局内，也参与完整像素对照。

.. decision:: 由共享渲染会话结算白图
   :id: 0207bc2a-90d5-4f99-8e32-a480a000c686
   :status: active
   :implements: 7ef1afaf-398a-4690-b45f-b78b05170434

   Host 和页面只提交已取得的资源。选择在现有共享会话中处理图片未命中，因为会话能保留节点索引链，并沿用图片的取色与合成；无需调用方各自构造占位文件或更改 GUID 映射。

.. design:: 统一解析图片与定位告警
   :id: 2bb6d6d7-c8a6-4e94-a7b3-bc28df38bafc
   :status: active
   :implements: 0207bc2a-90d5-4f99-8e32-a480a000c686

   渲染会话持有并统一释放解码图像，图片解析按资源声明处理导入尺寸上限。未命中时返回单像素不透明白图，并按 GUID 与节点索引记录警告。工程资源指纹仍来自实际输入。警告随 PNG 结果交付，编辑成功时随预览反馈；错误仍阻断编辑提交。

   调色板名称未命中时按旧引擎使用不透明白色，同一节点对同一名称报告一次警告。调用方交付实际读到的颜色，颜色解析由共享渲染会话完成。颜色表内容损坏仍报告读取错误。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 悬空图片的首帧
        场景: 白图和节点告警同次交付
          当 在 8 × 8 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="悬空图片">
              <UIRawImage name="图标" size={[8,8,0]} fileGuid="11111111111111111111111111111111" />
            </Canvas>
            """
          那么 Canvas PNG 的像素符合下表
            | X | Y | R   | G   | B   | A   |
            | 4 | 4 | 255 | 255 | 255 | 255 |
          而且 Canvas 首帧报告图片 "11111111111111111111111111111111" 在节点 0 缺失

.. implementation:: 共享白图与确定性对照夹具
   :id: 73d72305-e7f5-4e1f-87cf-bd59a2eafaa9
   :status: active
   :implements: 2bb6d6d7-c8a6-4e94-a7b3-bc28df38bafc

   CpuRenderSession 解析实际图片或生成白色像素。图片、九宫格和软遮罩消费普通图片入口，九宫格与 Spine 图页保留采样前的原始透明度。对照加载独立旧版 `fix/canvas-spine` 的 `ec58b9ea102c8913d644b0ae746bc9c0d328c67e` 源码编译产物，以及该版本的原样式、Pixi 和 Spine 资源。位置合并保留已提供的历史位置，浮点和向量按 binary32 读取，整数独立读取。对照等待旧版渲染 Promise，使用固定栅格设置并保留警告的非阻断语义。

.. verification:: 白图像素与编辑原子性
   :id: 26874b89-dc45-48b0-8cfa-ba28ae99746f
   :status: active
   :implements: 73d72305-e7f5-4e1f-87cf-bd59a2eafaa9

   CPU 测试比较悬空引用和显式白图的成品 PNG、诊断及资源指纹。MCP 测试验证悬空引用附警告和预览成功写入，绑定到损坏图片时写入前失败。全量浏览器像素对照允许警告并继续检查原语料。

旧版 Canvas 图形遮罩
----------------------

.. interpretation:: 遮罩图形写入后代通过范围
   :id: b60da322-3909-4ddc-822b-17d9551f9250
   :status: active
   :implements: beb96a45-6a88-40f3-97fd-fa61284f2e39

   游戏 CanvasVar.LoadUI 为矩形添加 Unity uGUI Mask，BEUIRect 使用 ProceduralImage。Mask 的模板材质按图形覆盖写入，ProceduralImage.shader 在最终形状覆盖判定前剪掉 alpha 低于 0.001 的采样。后代通过的像素保留自己的透明度，遮罩图形自身继续绘制。圆角之外、空心边框和透明贴图区域不通过；同一图形上的 Unity Shadow 和 Outline 网格副本也参与写入。嵌套只通过各级都覆盖的区域。软遮罩仍是独立的图片效果。

.. decision:: 在旧版 DOM 中隔离后代合成
   :id: 5f225707-276e-4270-a139-d4ad199eb23a
   :status: active
   :implements: b60da322-3909-4ddc-822b-17d9551f9250

   矩形 overflow 无法表达图形的透明洞，半透明图片也不能直接作为二值模板。旧版保留 DOM 树的位置、层叠和嵌套，把二值覆盖同步提交给 CSS 路径裁剪；不经图像 URL，避免截图时 CSS 尚未应用异步图片蒙版。滚动视口仍通过矩形裁剪限制后代。

.. design:: 分离自身绘制与二值模板
   :id: 2757785e-097e-4e91-8e68-3be8510a9fa2
   :status: active
   :implements: 5f225707-276e-4270-a139-d4ad199eb23a

   UIRect 和 ScrollRect 布局及子节点排版结束后，仅将布局后代移入当前节点坐标系中的合成层。模板来自实心或空心圆角形状，或来自已完成九宫格绘制及着色的像素。原图和阴影、描边网格的偏移副本分别判断 alpha 后取并集；浏览器特效的模糊和交互指示不参与模板。沿每行将相邻可通过像素合并为矩形子路径，提交后才完成节点任务。下一轮恢复原有子树并移除覆盖路径。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 归档图形模板交付给后代
        场景: 合并半透明源像素和阴影偏移的覆盖
          当 归档模板按 Alpha "0040ff00" 和一像素右移的半透明阴影提交覆盖
          那么 后代模板只通过从 1 开始的 3 个相邻像素且源图透明度不变

.. implementation:: 旧版二值遮罩接入渲染任务
   :id: 938edb23-8923-4466-9b60-e0e22fafb9c4
   :status: active
   :implements: 2757785e-097e-4e91-8e68-3be8510a9fa2

   旧版 CanvasRenderNode 的方框绘制显式计算每个采样位置的覆盖，将可见颜色与二值覆盖分别交付；九宫格继续从纹理采样取得 alpha。commitCoverage 同步设置后代容器的 clip-path，滚动视口另用 overflow: clip。CanvasRenderPipeline 管理合成层包裹及重复渲染时的复原。编译后的旧引擎及样式用于新版的旧版对照测试。

.. verification:: 旧版 Mask 像素回归
   :id: 6fd00f21-dee5-49de-a928-f354186472f2
   :status: active
   :implements: 938edb23-8923-4466-9b60-e0e22fafb9c4

   legacy_parity.test.ts 通过旧版独立页面入口等待初次渲染结束，读取截取的 RGBA 像素。半透明九宫格的覆盖区域应保留不透明子节点，未被子节点覆盖的位置保留贴图的半透明白色，透明区域全空。圆角空心边框及嵌套遮罩分别检查外角、空心、内外交集、仅内层通过和仅外层通过的位置。阴影副本用例检查超出原节点图形的后代可以通过模板。

.. interpretation:: 两版独立渲染的相似度与稳定性
   :id: ed73fad3-51d9-48a1-ac3c-c34a95205f44
   :status: active
   :implements: 49f018db-3d90-4318-8742-cbe3a2a4fef9

   旧版指独立工作区可运行的版本，模板规则以其 Unity Mask 纠正结果为依据。对照以模块的直接输出为首个验收层：给对应模块相同输入，先分别比较几何、纹理采样、文字、控件、遮罩和 Spine 等模块交付给下游的结果，再以相同输入和时间比较最终画布。模块画面和整页画面的两版对照均按单张图计算，相似度至少为 98%。几何规则和同版重绘的精确检查不变。遮罩按自己图形和网格副本限制后代，遮罩本体与后代原有透明度各自保留。

.. decision:: 共用规则并保持独立对照
   :id: 29076d10-27a3-41e3-87e6-63aeec3de84d
   :status: active
   :implements: ed73fad3-51d9-48a1-ac3c-c34a95205f44

   旧版 DOM 已有后代合成层和图形模板。游戏模板在片元混合前检查覆盖。新版沿用 CanvasKit 软件 surface，在现有绘制链把二值模板应用为原生裁剪，子节点直接与画布已有颜色混合。保持旧版夹具独立，在各模块的真实入口给入相同输入并分别比较输出，定位首次出现的差异；最终由全量画布和各版重跑验证模块之间的组合与时序。仅使用整图对照会把采样、染色、绘制和合成的差异混在同一个结果里。

   相似度用完整画布的预乘 RGBA 计算：一减去四个通道绝对差之和除以像素数、四个通道和 255 的乘积。预乘按透明度折算颜色差，alpha 同样参与计算。这样微小的通道舍入不会计为整个像素不匹配，实际透明度差异仍影响分数。

.. design:: 新版二值模板裁剪与直接混合
   :id: 8b1a415f-ffb3-4abe-8b6d-309bd9685a05
   :status: active
   :implements: 29076d10-27a3-41e3-87e6-63aeec3de84d

   遮罩从完成采样及着色的图形源图或圆角边框轮廓取得 alpha，阈值化原图与网格副本的联合覆盖。贴图模板对写入八位画布前的浮点 alpha 应用 Registry 片元阈值 0.001。节点先绘制自身，再以无抗锯齿裁剪限制后代，保留逐个图形与当前画布的混合顺序，避免透明中间层改变八位结果。过程方框在最终设备像素网格写入模板，其坐标随后映射回节点空间。嵌套模板逐层取交集，几何采集与可见像素相互独立。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 圆角二值模板保留后代几何
        场景大纲: 子节点像素服从模板覆盖
          当 在 12 × 12 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="圆角遮罩">
              <UIRect name="遮罩" size={[12,12,0]} radius={6} mask={true} color={rgba(0,0,255,<透明度>)}>
                <UIRect name="子节点" size={[12,12,0]} color={rgba(255,0,0,255)} />
              </UIRect>
            </Canvas>
            """
          那么 Canvas 首帧的第 2 个节点为 "子节点"
          而且 Canvas PNG 的像素符合下表
            | X | Y | R        | G | B | A        |
            | 0 | 0 | 0        | 0 | 0 | 0        |
            | 6 | 6 | <透明度> | 0 | 0 | <透明度> |
          例子:
            | 透明度 |
            | 255    |
            | 0      |

.. implementation:: CanvasKit 中的遮罩与图片合成
   :id: 884cac12-f92b-4283-82af-b88597b1928c
   :status: active
   :implements: 8b1a415f-ffb3-4abe-8b6d-309bd9685a05

   CanvasStencil 把节点图形和网格副本的二值覆盖按行合并为 CanvasKit 裁剪路径。CanvasImageComposition 为需要限制后代的图形保留浮点图层，CanvasStencil 直接读取此图层的 alpha，避免模板受成品的八位舍入影响。CanvasNodeDispatch 在后代绘制前应用并释放裁剪路径；后代仍向原画布写入。无覆盖的节点保留后代几何收集。

.. verification:: Node 首帧与旧版图形的全量 RGBA
   :id: ec247457-5e9d-4930-aa33-6fad2b346d78
   :status: active
   :implements: 884cac12-f92b-4283-82af-b88597b1928c

   legacy_parity.test.ts 用同一贴图、布局和视口比较现行 Node PNG 与旧版真实页面，分别重复出图并比较完整 RGBA；定位透明洞、遮罩图形和后代各自的透明度，以及嵌套与越过原矩形的阴影覆盖。同一工程调色板按各版入口提交：现行侧传原始通道，旧版页面使用旧版导出规则生成的八位通道。整页语料按工程分组，每份独立布局和每处内联布局是单独的用例，可按路径及内联序号运行。同项目共享浏览器进程和资源索引，各用例用独立页面比较两版首轮和各自重绘，一项差异不跳过其他比较。PNG 字节相同时像素必相同；字节不同时解码并逐像素比较。各张两版画面分别达到 98% 才通过，同版重绘仍逐通道精确。失败报告包含画布身份、相似度和首个不同像素。门槛用例只改变 alpha，验证恰好 98% 通过、低于门槛失败，且同版精确检查拒绝相同差异。

   专项按布局、纹理解码与采样、图形及控件合成、遮罩、文本和整页分别运行。遮罩覆盖用例独立检查透明洞、嵌套圆角和阴影模板的像素；圆角内描边与其叠到白色头像后的结果分别渲染并比较完整 RGBA，以区分单层光栅与后代合成。

   旧版对照使用固定的 Chromium WebGL 上下文容量 64。语料中单页最多有 54 个九宫格与 Spine 节点；默认上限会在该页渲染完成前回收上下文，使 Pixi 读到零纹理单元。两份达到峰值的布局应完成首次绘制和重绘并进入 RGBA 比较。渲染失败保留浏览器原始警告。

   旧版页面加载、初次绘制和截图分别设定超时。整页用例先截图并释放浏览器上下文，再在同一 worker 执行同步 CPU 绘制。失败报告阶段耗时，整页用例另报告从创建页面到完整 RGBA 对照的时间线。超时回归让真实归档页面的字体加载保持未完成，核对初次绘制超时、上下文释放，以及同一浏览器下一页完整 RGBA 对照成功。

   CPU 用例在不透明白底上依次绘制两个 alpha 为 1 的红色子图，验证模板内的绿色和蓝色通道仍逐次减为 253，不退化为中间合成后的 254。旋转圆角方框的模板逐像素检查可见边框，空心内部仍透明。

   九宫格模板用例将 alpha 为 1、2、3 的三个纹素分别乘以 40/255。它们输出到八位画布时均不可见，但后两个浮点 alpha 超过 0.001，必须保留后代的两个红色像素；首列仍透明。

   游戏的图形覆盖在源色与下层颜色混合时仍是连续量。CPU 用例用白色头像上的一个内沿像素验证先混合再量化得到 RGBA (16, 157, 208, 255)。旧版浏览器先将血条绘制到八位画布，再与头像叠放；同一点先得到预乘 RGBA (0, 142, 192, 239)，叠到白底后绿色为 158。完整 RGBA 对照保留这一差异。

图片逐分量乘色
--------------

.. interpretation:: 纹理与染色的四分量乘法
   :id: 0ec47736-9bf2-4f5a-a88d-78701bae4ae3
   :status: active
   :implements: 92ecdfb8-ef03-43ca-9abe-7b11442a98f4

   Registry 的 ScriptRawImage 预制体通过 GammaAlpha 材质引用 GammaAlpha.shader：采样颜色与顶点染色逐通道相乘，之后将 alpha 提升至 2.2 次幂。CanvasVar 为关联软遮罩的原始图片安装 SoftMaskScript；它以 SoftMaskShader 替换原材质，输出 alpha 是乘色后的 alpha 与遮罩采样 alpha 的乘积。九宫格使用 ProceduralImage，不应用 GammaAlpha。三种材质都保持 RGB 的逐通道乘色，透明片元不引入背景颜色。

.. decision:: 在采样图层上使用后端原生四通道乘色
   :id: 0cfdd701-405d-4bc1-baaa-ab8e6aabc582
   :status: active
   :implements: 0ec47736-9bf2-4f5a-a88d-78701bae4ae3

   旧版的 Canvas 2D 正片叠底先与不透明填充合成，改变半透明采样的 RGB；随后恢复 alpha 无法恢复原 RGB。旧版线性乘色使用 SVG 颜色矩阵。Registry 先对双线性采样结果逐通道乘色，再写入颜色缓冲，因此新版用 CanvasKit 画笔的颜色矩阵在取样时完成线性乘色，避免先将采样结果量化到八位再乘色。GammaAlpha 需要对乘色后的 alpha 做幂运算；SVG 的 gamma 通道会提前截断八位值，旧版从采样画布计算后量化，新版用 CanvasKit 在写入图层时计算。CanvasKit 的快速幂在部分输入上跨过八位量化边界，使用一次五次根迭代纠正 2.2 次幂的误差。

.. design:: 图片采样与着色
   :id: b26a2928-2bd8-44d9-b5e1-14d0fdbf6e0c
   :status: active
   :implements: 0cfdd701-405d-4bc1-baaa-ab8e6aabc582

   图片采样使用 sRGB，着色按实际材质选择 alpha 运算。GammaAlpha 对采样 alpha 和染色 alpha 的乘积做幂运算，RGB 按新的 alpha 预乘；软遮罩材质通过遮罩采样 alpha 调节当前图片，九宫格保留线性乘色。颜色默认白色。线性乘色在采样之后且在颜色写入图层之前。两版各自生成完整图层并交付后续合成。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 九宫格线性乘色顺序
        场景: 在写入八位图层前对采样结果乘色
          假如 准备 GUID "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" 的 2 × 1 RGBA 纹理 "ff800004ff800005"，导入上限为 2
          当 在 1 × 1 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="线性乘色">
              <UIRect name="切片" size={[1,1,0]} color={rgba(255,255,255,128)} slicedPicGuid="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" slicedRectLB={[0,0,0]} slicedRectRT={[2,1,0]} slicedBorderLB={[0,0,0]} slicedBorderRT={[0,0,0]} />
            </Canvas>
            """
          那么 Canvas PNG 的像素符合下表
            | X | Y | R   | G   | B | A |
            | 0 | 0 | 255 | 128 | 0 | 2 |

.. implementation:: 双版普通图片与九宫格乘色
   :id: 590e3641-c33a-437a-b48a-8698e4db2d63
   :status: active
   :implements: b26a2928-2bd8-44d9-b5e1-14d0fdbf6e0c

   旧版 CanvasRenderImage 的 applyBlend 用 feColorMatrix 处理线性乘色，用 JavaScript 数值运算处理 GammaAlpha 再写入八位画布。新版 CanvasImageComposition 为普通图片的采样画笔绑定 CpuRenderSession.rawImageTint，在预乘表示上直接生成片元；九宫格及带软遮罩的原图用采样画笔的四色通道矩阵完成乘色。软遮罩在浮点图层上通过 DstIn 应用自己的采样透明度，不继承原图的乘色矩阵。原图、染色和遮罩三项透明度相乘后，再量化到八位输出。

.. verification:: 半透明 RGBA 乘色像素回归
   :id: 9b4422f1-fa16-43b5-89f8-ea50e389ff2a
   :status: active
   :implements: 590e3641-c33a-437a-b48a-8698e4db2d63

   legacy_parity.test.ts 在现行 Node 和旧版页面中用同一张半透明 PNG 绘制普通图、九宫格、采用默认颜色的九宫格按钮以及应用软遮罩的普通图。同一染色输入在线性路径得到 alpha 51，在 GammaAlpha 路径得到 alpha 7；半透明软遮罩得到 alpha 92。比较双版完整 RGBA 和重复渲染结果。纹理缩放用例另覆盖重采样的 alpha 经过幂运算后的量化。

   CPU 用例在 alpha 为 4 和 5 的相邻纹素中点取样，乘以 128/255 后写入图层。实际 PNG 的 alpha 必须为 2；若先把中间结果量化为 5 再乘色，则会得到 3。软遮罩用例将透明度分别为 128、128、129 的原图、染色和遮罩相乘，要求白色 PNG 像素的 alpha 为 33；在应用遮罩前量化会得到 32。

Label 与 TextPro 的文字样式
---------------------------

.. interpretation:: 按文字组件区分表现
   :id: ffff8506-3469-422f-bb5d-ff82af14c66a
   :status: active
   :implements: a93cc383-9c4a-499c-8c0d-da774684d995

   从文字节点的效果和实际排版分别对照游戏行为。Label 的描边沿两个轴独立偏移，普通字距不受 TextPro 字距字段控制；粗体和斜体参与排版。TextPro 字距随实际字形字号缩放。任何有差异的旧版和新版入口都对齐这些行为，同时保留存储值。

.. decision:: 在各版现有文字渲染中应用相同规则
   :id: 44c184ca-c9b5-49a1-b5b5-da4d8c126480
   :status: active
   :implements: ffff8506-3469-422f-bb5d-ff82af14c66a

   旧版已有 DOM 文字排版、新版已有 CanvasKit 段落，两者均原生支持字距、字形样式和文字阴影。让各自的测量与绘制消费相同字段即可纠正行为，无需更换文字排版后端或改变 Canvas 格式。

.. design:: Label 描边与 TextPro 字距
   :id: 47e7da68-5f23-40e4-95a6-dec6b3d67a36
   :status: active
   :implements: 44c184ca-c9b5-49a1-b5b5-da4d8c126480

   Label 描边在字形的四个对角绘制，其横向和纵向偏移分别读取向量的 x 和 y，允许某一轴为零。Label 字体样式的粗体和斜体影响实际绘制和自动字号。游戏 TextS.OnPopulateMesh 从最终 RectTransform 取得文本生成范围；父容器分配的单元格替代节点初始尺寸，同时用于自动字号测试和实际排版。普通 Label 的行距以当前字体的原生行高为基准，默认倍率为 1；自动字号和绘制使用同一度量。游戏 BEUIText.FontSize 对普通 UILabel 的固定字号向零取整，对 TextPro 保留小数；渲染阶段应用这一区别，存储值不变。TextPro 将 characterSpacing 乘以当前字形字号的百分之一，自动字号测量使用同样规则。TextPro 的默认附加行距为零。

   UIInput 的 Text 子节点沿父矩形拉伸，左右各留 5 个单位，默认字号 32、中左对齐。Registry 以白色创建输入框并将文字设为其反色黑色；加载文档中的底色只更新背景图形，文字颜色独立读取 labelColor。保存字号由 CanvasVar 转为整数再设置到 Text 上；显式字号、对齐和文字颜色覆盖默认值。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 字距按 TextPro 字号换算
        场景大纲: 额外字距 25 在不同控件和字号的实际跨度
          假如 使用随应用分发的 Medium 字体
          当 在 128 × 128 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="字距">
              <<组件> name="默认" size={[128,64,0]} anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" alignment="UPPER_LEFT" fontSize={<字号>} boolBestFit={false} text="HH" />
              <<组件> name="调节" size={[128,64,0]} anchor="UPPER_LEFT" parentAnchor="UPPER_LEFT" alignment="UPPER_LEFT" fontSize={<字号>} boolBestFit={false} text="HH" pos={[0,-64,0]} characterSpacing={25} />
            </Canvas>
            """
          那么 PNG 下半区两个字的跨度比上半区增加 <跨度> 像素，允许 1 像素栅格误差
          例子:
            | 组件    | 字号 | 跨度 |
            | UILabel | 20   | 0    |
            | TextPro | 20   | 5    |
            | TextPro | 40   | 10   |

.. implementation:: 双版文字排版与描边
   :id: a907418e-ba0c-4ac8-80fc-da9d5e4563fd
   :status: active
   :implements: 47e7da68-5f23-40e4-95a6-dec6b3d67a36

   旧版文字节点用四个独立轴偏移构造 CSS 描边，通过 RichTextParser 给 TextPro 文本段设置 em 字距，并在测量与绘制中传递两种文字节点的字体样式。父级完成网格排版后，旧版读取最终文字区域，再计算字号。新版 CpuCanvasNodes 以四个偏移组合绘制 Label 描边，按 TextPro 文本段字号设置 CanvasKit 字距，以同一实际文本区域测量字号和排版。普通文字将字体的上升和下降度量分别取整到像素，再应用行距倍率；段落默认样式使用相同的字体度量，空行也参与字号适配。两版先将普通 UILabel 的固定字号转成整数再绘制，现行字号诊断使用同一字号。预览与出图共用段落样式。

   CPU 输入框沿用同一字体和段落入口，布局按 ScriptInputField 的 Text 子矩形减去左右边距；字号、对齐和字色从各自字段取值，和背景颜色独立。

.. verification:: 文字描边和字距像素回归
   :id: 07145cd8-2d36-43a9-ae1c-8ff77a567eef
   :status: active
   :implements: a907418e-ba0c-4ac8-80fc-da9d5e4563fd

   cpu_boundary.test.ts 从 PNG 读取描边与字面边界，对照横纵不同和纯纵向两组偏移；用同样文字在 20 与 40 号中测量字距引起的实际跨度变化，并验证 Label 忽略字距字段。自动字号回归在各版比较父级网格覆盖标称小尺寸与直接指定最终尺寸的 UILabel、TextPro 画面，并验证 CPU 无字号诊断。legacy_parity.test.ts 在各自引擎比较固定字号 37 与 37.875 的普通 UILabel 完整 RGBA，并检查 38 号实际改变画面；旧版另比较整数宽度与等效亚像素宽度的左对齐自动字号画面，验证测量使用字形区间的浮点边界。

   用 99×48 的普通 Label 和真实 Medium 字体自动排版 GM。默认行距和 1.5 倍行距应分别与同一引擎固定 35 和 23 号的完整 PNG 像素相同；相邻字号应改变实际字形。

   CPU 输入框测试将文字独立于透明底色绘制，比对固定文字控制组的完整 PNG；分别检查默认黑色、32 号、中左对齐、左右边距，以及显式颜色、右对齐和小数字号向零取整。

艺术字与字号诊断
----------------

.. interpretation:: 区分文字裁剪与艺术字效果
   :id: d3c07979-7961-4e50-b0bf-eb7771963053
   :status: active
   :implements: b007018f-e185-4f1a-86ed-0a43e94307cc

   游戏允许两种文字节点采用不同的溢出模式。字号造成的不可见依照该节点的真实排版判断；有内容而字号为零，或 Label 放不下任何包含正文的完整行，均告警。正常的 TextPro 溢出、空白内容和透明颜色不作为字号错误。艺术字的可见效果按游戏逐项核对。

.. decision:: 让 Lint 消费文字度量
   :id: befc2005-9b81-4462-a944-cccaa11f9fdb
   :status: active
   :implements: d3c07979-7961-4e50-b0bf-eb7771963053

   新版已有布局、自动字号、字体资产和 CanvasKit 行度量，Lint 复用这些结果，不采样屏幕、不加载图像或 Spine。旧版既有 DOM 排版仍负责预览，通过现有字体度量依赖对已知尺寸的静态节点判断字号问题。两版沿用各自绘图后端的字形渐变和底影合成。

.. design:: 逐字顶点渐变与文字不可见警告
   :id: ec8837be-a436-44b3-b506-8499316f88f5
   :status: active
   :implements: befc2005-9b81-4462-a944-cccaa11f9fdb

   TextPro 四角颜色按各个字形的两个三角形插值。底影 Y 分量由游戏坐标转换到画布坐标；TextPro 自身矩形不遮挡溢出的字形，祖先遮罩继续生效。Label 仅绘制可容纳的完整文字行。字号导致正文不可见时输出 LINT-CANVAS-TEXT-INVISIBLE，严重性为 warning，定位到 Canvas 文件或内联画布所在脚本。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 文字不可见诊断
        场景: 仅为放不下完整行的 Label 正文报告字号问题
          假如 使用随应用分发的 Medium 字体
          当 在 60 × 30 视口渲染以下 Canvas TSX 的首帧
            """
            <Canvas name="文字诊断">
              <UILabel name="溢出正文" size={[60,2,0]} text="H" fontSize={20} boolBestFit={false} />
              <UILabel name="空白正文" size={[60,2,0]} text=" " fontSize={20} boolBestFit={false} />
              <TextPro name="允许溢出" size={[60,2,0]} text="H" fontSize={20} boolBestFit={false} />
            </Canvas>
            """
          那么 Canvas 首帧只在节点 0 报告文字不可见

.. implementation:: 同次文字测量与 Canvas Lint
   :id: 1bba36f9-bade-468b-b0b6-aa1c0a50b663
   :status: active
   :implements: ec8837be-a436-44b3-b506-8499316f88f5

   新版 CanvasRenderer.inspectText 使用与出图相同的节点布局和段落测量，不绘制像素；Diagnostics 把结果投影到独立及内联来源的 Lint 位置。旧版 Canvas Lint 用已有字体库读取 Medium 字体行高，检查可由静态尺寸判断的 Label 和非正固定字号。旧版按文字簇设置 CSS 渐变，新版按 CanvasKit 字形边界绘制渐变网格。

.. verification:: 像素和字号诊断一致性
   :id: e2ce8c30-f932-45ee-a4a6-a67bef7b6fef
   :status: active
   :implements: 1bba36f9-bade-468b-b0b6-aa1c0a50b663

   cpu_boundary.test.ts 验证固定字号 Label 的隐藏像素与告警、普通 Label 的可见像素、TextPro 的溢出像素和非正字号告警，以及空白不产生警告，并逐项比较仅测量和实际绘制返回的诊断。两字形的像素验证渐变在第二个字重新开始。
