var e=e=>{switch(e){case`index`:return`@startuml
title "QuillKit 如何读写 CreatAI 工程"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam person<<Vscode>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam person<<Mcp_client>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam rectangle<<Pi_pluginLogic>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<FrontendPlugin>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<FrontendUi>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<McpLogic>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam database<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #428a4f
  FontColor #f8fafc
  BorderColor #2d5d39
}
skinparam database<<Creat_ai_project>>{
  BackgroundColor #428a4f
  FontColor #f8fafc
  BorderColor #2d5d39
}
person "==VS Code 编辑者\\n\\n打开 CreatAI 工程，在编辑器查阅视图与诊断，并打开 Canvas 预览。" <<Vscode>> as Vscode
person "==MCP 客户端\\n\\n通过 MCP 工具查阅、预览和修改打开的 CreatAI 工程。" <<Mcp_client>> as Mcp_client
rectangle "Pi 官方扩展适配" <<Pi_plugin>> as Pi_plugin {
  skinparam RectangleBorderColor<<Pi_plugin>> #3b82f6
  skinparam RectangleFontColor<<Pi_plugin>> #3b82f6
  skinparam RectangleBorderStyle<<Pi_plugin>> dashed

  rectangle "==扩展生命周期与接入\\n\\n扩展在 Pi 进程内运行。会话按 ctx.cwd 装配一个 memory Host 与回环 HTTP 服务。各原生工具在同一会话消费 Host，Pi 官方 MCP 客户端交付非视图工具。" <<Pi_pluginLogic>> as Pi_pluginLogic
}
rectangle "单一前端扩展" <<Frontend>> as Frontend {
  skinparam RectangleBorderColor<<Frontend>> #3b82f6
  skinparam RectangleFontColor<<Frontend>> #3b82f6
  skinparam RectangleBorderStyle<<Frontend>> dashed

  rectangle "==VS Code 宿主与工作区接入\\n\\n绑定原生配置、webview 与同一 Host 生命周期；组件经具名入口获取和关闭，调用方以 try/finally 持有资源；组件按具名业务入口接受 AbortSignal，组件与 Host 的取消信号合并到当前请求。Canvas 预览订阅 Host 的具名快照，Webview 使用同一渲染引擎持续播放。" <<FrontendPlugin>> as FrontendPlugin
  rectangle "==侧栏主页与调用记录页面\\n\\n侧栏消费扩展宿主快照，展示配置卡、版本卡、实际启动阶段与用时、可计数进度、会话和分类工具。切换侧栏保留页面上下文。调用记录在独立页面展示，并提供展开、复制和清空。Canvas 页消费快照，在可见时运行共享的持续绘制会话。" <<FrontendUi>> as FrontendUi
}
rectangle "MCP 协议接入" <<Mcp>> as Mcp {
  skinparam RectangleBorderColor<<Mcp>> #3b82f6
  skinparam RectangleFontColor<<Mcp>> #3b82f6
  skinparam RectangleBorderStyle<<Mcp>> dashed

  rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
}
rectangle "QuillKit" <<Toolkit>> as Toolkit {
  skinparam RectangleBorderColor<<Toolkit>> #3b82f6
  skinparam RectangleFontColor<<Toolkit>> #3b82f6
  skinparam RectangleBorderStyle<<Toolkit>> dashed

  rectangle "Host 调度" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost {
    skinparam RectangleBorderColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceHost>> dashed

    rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
  }
  rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
    skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

    database "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
  }
}
database "==CreatAI 工程目录\\n\\n用户打开的本地工程。源文件是实体的权威，temp/quillkit 保存 Toolkit 发布的派生视图。" <<Creat_ai_project>> as Creat_ai_project

Vscode .[#8D8D8D,thickness=2].> FrontendPlugin : <color:#8D8D8D>打开工程、浏览视图与预览
Mcp_client .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>发送查询与编辑请求
FrontendPlugin .[#8D8D8D,thickness=2].> McpLogic
Pi_pluginLogic .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>以 Pi 发布范围启动回环 HTTP，交付与原生文件工具互补的具名业务
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>启动会话并通过同一宿主读取发行资源
McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic
Pi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>专属 memory Host 的建立与释放
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendUi : <color:#8D8D8D>加载 Webview 并发送展示快照
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>启动前仅对根设置执行只读预检
Pi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>发现 Skill 和启动会话前共用根设置预检
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>Host 装配并单一消费文件变化；工程业务 IO 归实体
ToolkitWorkspaceStateFiles .[#8D8D8D,thickness=2].> Creat_ai_project : <color:#8D8D8D>监听、读取与写入工程相对路径
@enduml
`;case`frontend`:return`@startuml
title "03 · VS Code 前端"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<FrontendPackaging>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendTests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendPlugin>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendLanguage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendUi>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendHost>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendHost_client>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==扩展清单与构建入口\\n\\n声明 VS Code ESM 扩展入口、原生配置默认值与 Webview UI。日常与正式 VSIX 共用装配。正式命令在独占目录重新链接并压缩 Host 与 Worker 的共享模块，保留独立入口、包内导出与协议。VSIX 包含共享运行依赖、WASM、固定字体、语言资源及同树版本的 Skill，运行时只按扩展位置读取。" <<FrontendPackaging>> as FrontendPackaging
rectangle "==前端行为与生命周期测试\\n\\n验证前端交互、配置与宿主释放；不建立生产配置副本。" <<FrontendTests>> as FrontendTests
rectangle "==VS Code 宿主与工作区接入\\n\\n绑定原生配置、webview 与同一 Host 生命周期；组件经具名入口获取和关闭，调用方以 try/finally 持有资源；组件按具名业务入口接受 AbortSignal，组件与 Host 的取消信号合并到当前请求。Canvas 预览订阅 Host 的具名快照，Webview 使用同一渲染引擎持续播放。" <<FrontendPlugin>> as FrontendPlugin
rectangle "==标准语言服务接入\\n\\nVS Code 通过进程内标准 LSP 使用同一 Host。Toolkit 在编辑器提供的语法呈现和只读语言查询均由 LSP 交付。Host 提供语义及范围，接入层拥有消息连接和客户端生命周期。" <<FrontendLanguage>> as FrontendLanguage
rectangle "==侧栏主页与调用记录页面\\n\\n侧栏消费扩展宿主快照，展示配置卡、版本卡、实际启动阶段与用时、可计数进度、会话和分类工具。切换侧栏保留页面上下文。调用记录在独立页面展示，并提供展开、复制和清空。Canvas 页消费快照，在可见时运行共享的持续绘制会话。" <<FrontendUi>> as FrontendUi
rectangle "==Node 前端宿主能力\\n\\n执行工作区路径边界、配置解析与原子写入、一键配置和 MCP 工具目录装配。只由 VS Code 宿主与语言接入调用，不进入 Webview 浏览器依赖图。" <<FrontendHost>> as FrontendHost
rectangle "==浏览器与宿主共享合同\\n\\n提供浏览器与宿主共同消费的通信消息、一键配置目标和展示合同，不依赖 Node 运行时。" <<FrontendHost_client>> as FrontendHost_client

FrontendTests .[#8D8D8D,thickness=2].> FrontendHost
FrontendTests .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendTests .[#8D8D8D,thickness=2].> FrontendLanguage : <color:#8D8D8D>通过标准协议验证真实 Host 导航及文档关闭
FrontendTests .[#8D8D8D,thickness=2].> FrontendPlugin
FrontendTests .[#8D8D8D,thickness=2].> FrontendUi
FrontendHost .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendLanguage .[#8D8D8D,thickness=2].> FrontendHost : <color:#8D8D8D>复用工作区相对路径校验
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendHost
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendUi .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendLanguage : <color:#8D8D8D>启动标准客户端，关闭时先释放消息连接
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendUi : <color:#8D8D8D>加载 Webview 并发送展示快照
@enduml
`;case`pure_functions`:return`@startuml
title "基础能力"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitFoundationHjson>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFoundationText>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFoundationFailures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFoundationTypescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==统一 Hjson 语法与写出\\n\\n工程和 Canvas 向纯计算层交付文本或结构树。唯一官方 Hjson 边界负责解析、注释和序列化；调用方解释所属领域字段。" <<ToolkitFoundationHjson>> as ToolkitFoundationHjson
rectangle "==统一文本文件策略\\n\\n纯函数统一严格 UTF-8、BOM、文件内换行和文件末尾。工程实体、视图、仓库格式命令和补丁匹配依场景使用同一规则；二进制格式不进入文本文件策略。" <<ToolkitFoundationText>> as ToolkitFoundationText
rectangle "==结构化异常\\n\\n提供项目受检异常共同父类、具名派生类型、可区分的错误代码、结构化上下文和原始原因，不负责业务分支或展示。" <<ToolkitFoundationFailures>> as ToolkitFoundationFailures
rectangle "==独立 TypeScript 语法诊断\\n\\n用官方 TypeScript 从单个源码树取得语法诊断。Canvas TSX 与 BEScript TS 视图共享隔离编译宿主，各自解释诊断。" <<ToolkitFoundationTypescript>> as ToolkitFoundationTypescript

ToolkitFoundationText .[#8D8D8D,thickness=2].> ToolkitFoundationFailures
@enduml
`;case`canvas`:return`@startuml
title "05 · Canvas 渲染产品"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<CanvasRenderer_tests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<CanvasRenderer_support>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderNodes>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderRaster>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderFeatures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderImages>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderLayout>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderDom_schema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderFields>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderValues>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderSchema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Canvas 渲染测试\\n\\n在 Node 中验证 PNG、Spine 姿态、资源诊断和旧版几何；逐项比较现行 Node PNG 与历史绘制基准的完整像素。" <<CanvasRenderer_tests>> as CanvasRenderer_tests
rectangle "==CPU 后端测试支持\\n\\n供两类渲染测试复用唯一官方 CanvasKit 初始化边界；每次返回独立后端，不保存跨测试状态或实现业务渲染。" <<CanvasRenderer_support>> as CanvasRenderer_support
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<ToolkitCanvasRenderEntry>> as ToolkitCanvasRenderEntry
rectangle "==渲染会话与资源结算\\n\\n会话拥有解码纹理、字体、着色器和 Spine 姿态实例。文字度量和段落由同一经校验的字体提供器驱动。播放复用校验后的布局和这些资源，以页面时钟推进姿态；PNG 使用同一管线。" <<ToolkitCanvasRenderState>> as ToolkitCanvasRenderState
rectangle "==节点能力调度\\n\\n按节点类型固定顺序调用能力；不持有 DOM。" <<ToolkitCanvasRenderNodes>> as ToolkitCanvasRenderNodes
rectangle "==CPU 光栅化与 PNG 编码\\n\\nCanvasKit WASM/Skia 软件 surface 承担字体度量、文字、路径、位图与网格，禁用 GPU。" <<ToolkitCanvasRenderRaster>> as ToolkitCanvasRenderRaster
rectangle "==节点绘制特性\\n\\n按节点类型与固定能力顺序编排矩形、文本、滚动内容和 Spine 网格绘制；图片、九宫格与渐变合成委托 images，共用同次布局和 CPU 会话。" <<ToolkitCanvasRenderFeatures>> as ToolkitCanvasRenderFeatures
rectangle "==图片合成\\n\\n资源字节解码、九宫格、渐变与颜色乘法；使用 CPU 图形后端。" <<ToolkitCanvasRenderImages>> as ToolkitCanvasRenderImages
rectangle "==确定性布局计算\\n\\n按校验后的节点专属字段与固定字体度量计算矩形、裁剪与文本行；布局树携带对应节点身份及有效值，供节点绘制和子节点布局使用，结果只存在当前渲染会话。" <<ToolkitCanvasRenderLayout>> as ToolkitCanvasRenderLayout
rectangle "==文档输入校验\\n\\n严格校验结构化文档，按唯一映射表提取与节点身份和顺序对应的节点专属 Option Schema，供同次布局及绘制消费；保留原文档，不将投影写回持久化字段。" <<ToolkitCanvasRenderDom_schema>> as ToolkitCanvasRenderDom_schema
rectangle "==特性有效值\\n\\n唯一字段默认值与启用白名单，不修改持久化输入。" <<ToolkitCanvasRenderFields>> as ToolkitCanvasRenderFields
rectangle "==富文本解析\\n\\n只解析原版富文本方言；持久化字段、枚举、颜色与 GUID 使用 Canvas 领域合同，不复制转换层解析器。" <<ToolkitCanvasRenderValues>> as ToolkitCanvasRenderValues
rectangle "==结构化节点 Schema\\n\\n声明结构化 Canvas 节点的确定类型字段；TSX 解析归纯转换，本节点不执行解析或绘制。" <<ToolkitCanvasRenderSchema>> as ToolkitCanvasRenderSchema
rectangle "==CanvasDocument 与渲染合同\\n\\n持久化 Fields、节点类型、布局与文本结果、完整输入及 PNG 输出合同；资源按文档引用标识绑定字节，来源路径由调用方提供。工程资源使用工程相对路径，未入库资源使用候选成员名。PNG 同次携带节点索引链、名称、类型及 viewport 四角供树形视图和选中高亮使用，不承担解析或绘制。" <<ToolkitCanvasRenderContracts>> as ToolkitCanvasRenderContracts

CanvasRenderer_tests .[#8D8D8D,thickness=2].> CanvasRenderer_support : <color:#8D8D8D>复用官方 CPU 后端初始化边界
CanvasRenderer_tests .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>核对渲染前后的完整请求输入
CanvasRenderer_tests .[#8D8D8D,thickness=2].> ToolkitCanvasRenderEntry : <color:#8D8D8D>验证文档经唯一入口交付 PNG
ToolkitCanvasRenderSchema .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>文档节点类型
ToolkitCanvasRenderNodes .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>仅使用同次绘制的能力合同
ToolkitCanvasRenderFields .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>消费节点类型白名单
ToolkitCanvasRenderImages .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>通过同一绘制合同解析资源
ToolkitCanvasRenderValues .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>产生具名文本段
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>交付唯一布局结果
ToolkitCanvasRenderRaster .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>像素与 PNG 结果
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>会话与资源状态
ToolkitCanvasRenderEntry .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>唯一入口输入输出
ToolkitCanvasRenderDom_schema .[#8D8D8D,thickness=2].> ToolkitCanvasRenderSchema : <color:#8D8D8D>提取节点专属字段
ToolkitCanvasRenderFields .[#8D8D8D,thickness=2].> ToolkitCanvasRenderSchema : <color:#8D8D8D>消费唯一节点 Schema
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderDom_schema : <color:#8D8D8D>消费同次校验后的节点字段与身份
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderDom_schema : <color:#8D8D8D>文档校验
ToolkitCanvasRenderNodes .[#8D8D8D,thickness=2].> ToolkitCanvasRenderLayout : <color:#8D8D8D>消费确定布局节点
ToolkitCanvasRenderNodes .[#8D8D8D,thickness=2].> ToolkitCanvasRenderFeatures : <color:#8D8D8D>递归顺序由调度拥有，节点投影由特性拥有
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderNodes : <color:#8D8D8D>能力调度
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderFields : <color:#8D8D8D>持有节点有效值的唯一布局结果
ToolkitCanvasRenderImages .[#8D8D8D,thickness=2].> ToolkitCanvasRenderLayout : <color:#8D8D8D>消费同一布局结果
ToolkitCanvasRenderFeatures .[#8D8D8D,thickness=2].> ToolkitCanvasRenderImages : <color:#8D8D8D>复用节点投影输入和同次会话合同
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderValues : <color:#8D8D8D>持有解析后的同次文本段
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderLayout : <color:#8D8D8D>布局阶段
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderRaster : <color:#8D8D8D>会话拥有独占软件 surface
ToolkitCanvasRenderEntry .[#8D8D8D,thickness=2].> ToolkitCanvasRenderRaster : <color:#8D8D8D>内存软件 surface
ToolkitCanvasRenderEntry .[#8D8D8D,thickness=2].> ToolkitCanvasRenderState : <color:#8D8D8D>独占会话与资源结算
@enduml
`;case`tooling`:return`@startuml
title "10 · 开发治理"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolsTests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsHooks>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsTooling_bdd>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsTesting>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsScript_bdd>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsFrontend_bdd>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsRuntime_bdd>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsCli>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsCoding>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsArchitecture>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsRequirement_documents>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolsTest_metrics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==自身回归测试\\n\\n验证治理规则与真实 CLI 行为；夹具隔离，不改产品源码。" <<ToolsTests>> as ToolsTests
rectangle "==Git 钩子转发\\n\\n纯转发薄壳：零判定逻辑，全部判定经唯一入口 cli" <<ToolsHooks>> as ToolsHooks
rectangle "==工具行为验证步骤\\n\\n注册需求图中的可执行场景，验证工具、产品及各领域行为。" <<ToolsTooling_bdd>> as ToolsTooling_bdd
rectangle "==测试夹具\\n\\n提供隔离 Git 行为夹具；不承载正式检视状态。" <<ToolsTesting>> as ToolsTesting
rectangle "==脚本与 Canvas 行为验证步骤\\n\\n通过真实领域入口验证脚本来源、分析、语义装配、Lint 和 Canvas CPU 首帧，由根 BDD 执行器统一注册。" <<ToolsScript_bdd>> as ToolsScript_bdd
rectangle "==前端行为验证步骤\\n\\n通过真实前端入口验证配置计划、日志、工具统计和预览场景，由根 BDD 执行器统一注册。" <<ToolsFrontend_bdd>> as ToolsFrontend_bdd
rectangle "==工作区运行时行为验证步骤\\n\\n用真实工作区及 Host 组合根验证生命周期、编辑候选、持久化结果和工作区计算池。" <<ToolsRuntime_bdd>> as ToolsRuntime_bdd
rectangle "==CLI 与进程边界\\n\\n装配项目检查、格式修复、需求图检视、GitNexus 开发分析和 Node 产物打包。内部 CLI 在 Node 进程内装载 TypeScript，通过 esbuild Node API 打包，GitNexus 只从本地开发依赖按白名单转发，后台进程隐藏窗口并交还输出和退出状态。语法排版由 Prettier 与 LikeC4 执行，文件编码及换行由共享文本策略决定。" <<ToolsCli>> as ToolsCli
rectangle "==Java 风格规则\\n\\n装配 ESLint 编码纪律、Failure 受检异常契约、静态 OOP 和业务 Wasm 禁令，执行源码复杂度和重复知识检查。" <<ToolsCoding>> as ToolsCoding
rectangle "==架构模型解析\\n\\n解析聚合 C4 和 TypeScript 源码，提供文件归属、模块依赖、工具链边界与检视投影。" <<ToolsArchitecture>> as ToolsArchitecture
rectangle "==新版需求图与文档环境\\n\\n原文、解读、决策及关系共用 Sphinx-Needs TOML；uv 锁定正式文档环境。" <<ToolsRequirement_documents>> as ToolsRequirement_documents
rectangle "==模块测试指标基线\\n\\n显式 record 写入的官方覆盖率与变异实测基线，check 只读比较。" <<ToolsTest_metrics>> as ToolsTest_metrics

ToolsCli .[#8D8D8D,thickness=2].> ToolsArchitecture
ToolsCli .[#8D8D8D,thickness=2].> ToolsCoding
ToolsTooling_bdd .[#8D8D8D,thickness=2].> ToolsCli : <color:#8D8D8D>执行工具命令
ToolsScript_bdd .[#8D8D8D,thickness=2].> ToolsCli : <color:#8D8D8D>使用可执行场景步骤合同
ToolsRuntime_bdd .[#8D8D8D,thickness=2].> ToolsCli : <color:#8D8D8D>使用可执行场景步骤合同
ToolsTests .[#8D8D8D,thickness=2].> ToolsCli
ToolsTesting .[#8D8D8D,thickness=2].> ToolsCli
ToolsHooks .[#8D8D8D,thickness=2].> ToolsCli
ToolsTooling_bdd .[#8D8D8D,thickness=2].> ToolsScript_bdd : <color:#8D8D8D>注册领域场景
ToolsTooling_bdd .[#8D8D8D,thickness=2].> ToolsFrontend_bdd : <color:#8D8D8D>注册前端场景
ToolsTooling_bdd .[#8D8D8D,thickness=2].> ToolsRuntime_bdd : <color:#8D8D8D>注册运行时场景
ToolsTooling_bdd .[#8D8D8D,thickness=2].> ToolsArchitecture : <color:#8D8D8D>验证架构规则
ToolsTooling_bdd .[#8D8D8D,thickness=2].> ToolsCoding : <color:#8D8D8D>验证代码规则
ToolsTests .[#8D8D8D,thickness=2].> ToolsTooling_bdd : <color:#8D8D8D>验证工具场景和配置夹具
ToolsScript_bdd .[#8D8D8D,thickness=2].> ToolsRuntime_bdd : <color:#8D8D8D>复用场景独占工程目录
ToolsTests .[#8D8D8D,thickness=2].> ToolsScript_bdd : <color:#8D8D8D>验证领域步骤的失败诊断
ToolsTests .[#8D8D8D,thickness=2].> ToolsRuntime_bdd : <color:#8D8D8D>执行 SDK 模拟的真实 MCP 行为场景
ToolsCoding .[#8D8D8D,thickness=2].> ToolsArchitecture
ToolsTests .[#8D8D8D,thickness=2].> ToolsArchitecture
ToolsTests .[#8D8D8D,thickness=2].> ToolsCoding
ToolsTests .[#8D8D8D,thickness=2].> ToolsTesting
@enduml
`;case`repository`:return`@startuml
title "11 · 仓库基础"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<RepositoryBuild>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RepositoryInstructions>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RepositoryGit>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RepositoryEditor>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RepositoryQuality>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==mise 工具链与依赖锁定\\n\\n声明根依赖、锁定、统一的 TypeScript 配置、构建入口和 CI。GitHub Release 工作流响应主分支版本标签，在检查和回归通过后交付 VSIX 与 Pi npm 包。GitNexus 作为精确锁定的开发依赖生成仓库原生索引，不接入 MCP 或产品运行时。业务计算只有 TypeScript 实现，静态 OOP 约束由 AST 与 ESLint 门禁执行。StrykerJS core、Vitest runner 与 TypeScript checker 执行变异测试，fast-check 负责属性测试，按需启用 Vitest coverage-v8 进行覆盖率评估；根 scripts 执行模块指标棘轮，精确版本由根包清单和锁文件持有。" <<RepositoryBuild>> as RepositoryBuild
rectangle "==开发指引\\n\\n提供开发纪律和入口导航；架构事实只引用 C4，不复制模块定义。" <<RepositoryInstructions>> as RepositoryInstructions
rectangle "==版本控制\\n\\n声明忽略、属性与子模块定位；生命周期由原生 Git 管理。" <<RepositoryGit>> as RepositoryGit
rectangle "==编辑器配置\\n\\n声明编辑器格式设置。正式 ESLint 检查由根 pnpm scripts 启动。" <<RepositoryEditor>> as RepositoryEditor
rectangle "==SonarGraph 项目质量配置\\n\\n声明 SonarGraph 的分析器、质量规则、脚本和工程级配置。" <<RepositoryQuality>> as RepositoryQuality
@enduml
`;case`specifications`:return`@startuml
title "12 · 工具链规范"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<SpecificationsTooling>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsLayout>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsDevelopment>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsRuntime>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsWorkspace_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsHjson>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsHost_configuration>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsBescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsCanvas_render>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsVscode_frontend>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsAnalysis>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==治理契约\\n\\n约束治理检查与检视行为；模型定义架构，规范定义实现验收。" <<SpecificationsTooling>> as SpecificationsTooling
rectangle "==文件布局契约\\n\\n约束文件登记与配置继承的检查行为；具体归属只读 C4。" <<SpecificationsLayout>> as SpecificationsLayout
rectangle "==开发与协作契约\\n\\n约束开发操作、授权与 CI 调度；hooks、审计存储与登记算法引用治理契约。" <<SpecificationsDevelopment>> as SpecificationsDevelopment
rectangle "==Toolkit 运行时合同\\n\\n约束 Host、协议和服务的运行行为；服务边界以 C4 为准。" <<SpecificationsRuntime>> as SpecificationsRuntime
rectangle "==工程文件合同\\n\\n约束工程文件 IO、监听与路径行为；不拥有运行时工程数据。" <<SpecificationsWorkspace_files>> as SpecificationsWorkspace_files
rectangle "==Hjson 统一格式合同\\n\\n约束 Hjson 解析和写出保真；格式合同不定义 IO 归属。" <<SpecificationsHjson>> as SpecificationsHjson
rectangle "==第二层实体基础设施合同\\n\\n约束实体更新、身份和提交行为；实体状态由现役实体模块拥有。" <<SpecificationsEntities>> as SpecificationsEntities
rectangle "==保留 Host 配置合同\\n\\n约束配置输入的读取行为；不引入第二配置来源。" <<SpecificationsHost_configuration>> as SpecificationsHost_configuration
rectangle "==BEScript 内部格式\\n\\n约束文本、AST 和 TS 转换的保真行为；不承担 Host 生命周期。" <<SpecificationsBescript>> as SpecificationsBescript
rectangle "==Canvas 渲染规范\\n\\n约束 Canvas 显示与字段映射行为；渲染模块关系由 C4 定义。" <<SpecificationsCanvas_render>> as SpecificationsCanvas_render
rectangle "==VS Code 前端职责\\n\\n约束前端交互与配置行为；模块职责与依赖只引用架构图。" <<SpecificationsVscode_frontend>> as SpecificationsVscode_frontend
rectangle "==Canvas 转换合同\\n\\n约束四种 Canvas 表示的纯格式转换，以及工作区六向转换服务的结果隔离、缓存、资源核对与生命周期。" <<SpecificationsCanvas>> as SpecificationsCanvas
rectangle "==静态预览与发布合同\\n\\n约束静态预览产物与发布验证；不成为运行时产品入口。" <<SpecificationsPreview>> as SpecificationsPreview
rectangle "==工程分析合同\\n\\n约束纯函数符号表、零件方法局部变量和调用图。" <<SpecificationsAnalysis>> as SpecificationsAnalysis
@enduml
`;case`documentation`:return`@startuml
title "13 · 产品文档"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<DocumentationManual>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==QuillKit 发布与开发指南\\n\\n技能与对外指南作为普通文件随本仓库提交维护；不作为 tools 自举输入。可选本地 reference 资料独立于仓库结构。" <<DocumentationManual>> as DocumentationManual
@enduml
`;case`pi_session_start`:return`@startuml
title "06c · Pi 会话启动与读取交付"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<Pi_agent>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteConfigLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogicNative_views>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Pi 官方运行时\\n\\n外部 Pi v1.7.0，官方提交 fb0fe823539f6d04850f6e34748c01f01f212e1f。扩展和 MCP 接口以 https://github.com/earendil-works/pi/tree/v1.7.0 和官方发布包类型为依据。Pi 拥有会话、扩展事件、MCP 客户端以及工具取消与结果交付。" <<Pi_agent>> as Pi_agent
rectangle "扩展生命周期与接入" <<Pi_pluginLogic>> as Pi_pluginLogic {
  skinparam RectangleBorderColor<<Pi_pluginLogic>> #3b82f6
  skinparam RectangleFontColor<<Pi_pluginLogic>> #3b82f6
  skinparam RectangleBorderStyle<<Pi_pluginLogic>> dashed

  rectangle "==原生视图工具\\n\\nread、edit、write 复用 Pi 原生路径、分页和批量匹配。当前工程的虚拟视图由 Host 交付，受管脚本、派生视图和测试源码经 Host 校验和实体事务写回。普通文件和工程外路径透传原生工具。" <<Pi_pluginLogicNative_views>> as Pi_pluginLogicNative_views
}
rectangle "==只读配置来源\\n\\n提供统一只读 ConfigSource、QuillKitConfig 和资产凭据端口。VS Code 的 WorkspaceConfiguration 适配由 frontend.plugin 承载，默认值由宿主原生声明，凭据按远端执行边界读取。" <<ToolkitAssetsRemoteConfigLogic>> as ToolkitAssetsRemoteConfigLogic
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService

Pi_agent .[#8D8D8D,thickness=2].> Pi_pluginLogic : <color:#8D8D8D>session_start：ctx.cwd 与 flags
Pi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteConfigLogic : <color:#8D8D8D>读取显式配置
Pi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>建立 memory Host
Pi_pluginLogic .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>启动回环 HTTP，取得 endpoint
Pi_pluginLogic .[#8D8D8D,thickness=2].> Pi_agent : <color:#8D8D8D>登记本会话 HTTP endpoint
Pi_agent .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>查询、重构及其它 MCP 请求
Pi_pluginLogicNative_views .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>虚拟 read、edit、write 请求与取消信号
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>计算具名视图
@enduml
`;case`pi_session_shutdown`:return`@startuml
title "06d · Pi 关闭、替换与 reload"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<Pi_agent>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Pi 官方运行时\\n\\n外部 Pi v1.7.0，官方提交 fb0fe823539f6d04850f6e34748c01f01f212e1f。扩展和 MCP 接口以 https://github.com/earendil-works/pi/tree/v1.7.0 和官方发布包类型为依据。Pi 拥有会话、扩展事件、MCP 客户端以及工具取消与结果交付。" <<Pi_agent>> as Pi_agent
rectangle "==扩展生命周期与接入\\n\\n扩展在 Pi 进程内运行。会话按 ctx.cwd 装配一个 memory Host 与回环 HTTP 服务。各原生工具在同一会话消费 Host，Pi 官方 MCP 客户端交付非视图工具。" <<Pi_pluginLogic>> as Pi_pluginLogic
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic

Pi_agent .[#8D8D8D,thickness=2].> Pi_pluginLogic : <color:#8D8D8D>session_shutdown
Pi_pluginLogic .[#8D8D8D,thickness=2].> Pi_agent : <color:#8D8D8D>unregisterMcpServer：结束连接与调用
Pi_pluginLogic .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>关闭回环 HTTP
Pi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>关闭 Scope，取消调用并释放候选
@enduml
`;case`pi_context`:return`@startuml
title "06 · Pi 系统上下文"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<Pi_agent>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Toolkit>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<DocumentationManual>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Pi 官方运行时\\n\\n外部 Pi v1.7.0，官方提交 fb0fe823539f6d04850f6e34748c01f01f212e1f。扩展和 MCP 接口以 https://github.com/earendil-works/pi/tree/v1.7.0 和官方发布包类型为依据。Pi 拥有会话、扩展事件、MCP 客户端以及工具取消与结果交付。" <<Pi_agent>> as Pi_agent
rectangle "==QuillKit\\n\\n拥有工程 Host、实体与业务服务及接入合同；前端与渲染器按声明边界消费。" <<Toolkit>> as Toolkit
rectangle "==QuillKit 发布与开发指南\\n\\n技能与对外指南作为普通文件随本仓库提交维护；不作为 tools 自举输入。可选本地 reference 资料独立于仓库结构。" <<DocumentationManual>> as DocumentationManual
@enduml
`;case`pi_integration`:return`@startuml
title "06a · Pi 容器与生命周期"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<Pi_pluginLogicRegistration>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteConfigLogicPi>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogicLifecycle>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogicContext>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogicNative_views>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "扩展生命周期与接入" <<Pi_pluginLogic>> as Pi_pluginLogic {
  skinparam RectangleBorderColor<<Pi_pluginLogic>> #3b82f6
  skinparam RectangleFontColor<<Pi_pluginLogic>> #3b82f6
  skinparam RectangleBorderStyle<<Pi_pluginLogic>> dashed

  rectangle "==扩展工厂与 flags\\n\\n默认导出扩展工厂登记标志、事件和对 read/edit/write 的具名覆盖。端口取自 quillkit-mcp-port，0 由系统分配。工厂只登记，不打开工程。" <<Pi_pluginLogicRegistration>> as Pi_pluginLogicRegistration
  rectangle "==会话拥有的工作区资源\\n\\n根设置通过预检后按 Host、HTTP、MCP 注册顺序启动。工作区关闭按注销 MCP、取消调用、关闭 HTTP 和 Host 的顺序释放。new/resume/fork/reload 经同一开始结束事件衔接。Pi Pino 日志写 stderr。" <<Pi_pluginLogicLifecycle>> as Pi_pluginLogicLifecycle
  rectangle "==Skill 与系统提示词\\n\\nresources_discover 提供同版本的 QuillKit Skill。before_agent_start 写入具名系统提示词区段，说明虚拟文件和 MCP 业务工具。" <<Pi_pluginLogicContext>> as Pi_pluginLogicContext
  rectangle "==原生视图工具\\n\\nread、edit、write 复用 Pi 原生路径、分页和批量匹配。当前工程的虚拟视图由 Host 交付，受管脚本、派生视图和测试源码经 Host 校验和实体事务写回。普通文件和工程外路径透传原生工具。" <<Pi_pluginLogicNative_views>> as Pi_pluginLogicNative_views
}
rectangle "==Pi 只读参数归一化\\n\\nPiConfigSource 将 Pi 的显式端口标志归一为 QuillKitConfig，0 表示系统分配。" <<ToolkitAssetsRemoteConfigLogicPi>> as ToolkitAssetsRemoteConfigLogicPi
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 的 AbortSignal，关闭释放记录。" <<ToolkitWorkspaceHostCompositionInvocations>> as ToolkitWorkspaceHostCompositionInvocations

Pi_pluginLogicRegistration .[#8D8D8D,thickness=2].> Pi_pluginLogicLifecycle : <color:#8D8D8D>声明会话唯一工作区资源
Pi_pluginLogicRegistration .[#8D8D8D,thickness=2].> Pi_pluginLogicContext : <color:#8D8D8D>绑定官方上下文输入
Pi_pluginLogicRegistration .[#8D8D8D,thickness=2].> Pi_pluginLogicNative_views : <color:#8D8D8D>注册接管原生文件工具
Pi_pluginLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>绑定唯一 Host 生命周期合同
Pi_pluginLogicNative_views .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>读取并提交内存视图
McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionInvocations : <color:#8D8D8D>外部请求登记结果与取消；状态刷新只读取
Pi_pluginLogic .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>以 Pi 发布范围启动回环 HTTP，交付与原生文件工具互补的具名业务
@enduml
`;case`pi_components`:return`@startuml
title "06b · Pi 扩展组件与代码端口"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<Pi_pluginLogicRegistration>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogicLifecycle>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogicContext>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pi_pluginLogicNative_views>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==扩展工厂与 flags\\n\\n默认导出扩展工厂登记标志、事件和对 read/edit/write 的具名覆盖。端口取自 quillkit-mcp-port，0 由系统分配。工厂只登记，不打开工程。" <<Pi_pluginLogicRegistration>> as Pi_pluginLogicRegistration
rectangle "==会话拥有的工作区资源\\n\\n根设置通过预检后按 Host、HTTP、MCP 注册顺序启动。工作区关闭按注销 MCP、取消调用、关闭 HTTP 和 Host 的顺序释放。new/resume/fork/reload 经同一开始结束事件衔接。Pi Pino 日志写 stderr。" <<Pi_pluginLogicLifecycle>> as Pi_pluginLogicLifecycle
rectangle "==Skill 与系统提示词\\n\\nresources_discover 提供同版本的 QuillKit Skill。before_agent_start 写入具名系统提示词区段，说明虚拟文件和 MCP 业务工具。" <<Pi_pluginLogicContext>> as Pi_pluginLogicContext
rectangle "==原生视图工具\\n\\nread、edit、write 复用 Pi 原生路径、分页和批量匹配。当前工程的虚拟视图由 Host 交付，受管脚本、派生视图和测试源码经 Host 校验和实体事务写回。普通文件和工程外路径透传原生工具。" <<Pi_pluginLogicNative_views>> as Pi_pluginLogicNative_views

Pi_pluginLogicRegistration .[#8D8D8D,thickness=2].> Pi_pluginLogicLifecycle : <color:#8D8D8D>声明会话唯一工作区资源
Pi_pluginLogicRegistration .[#8D8D8D,thickness=2].> Pi_pluginLogicContext : <color:#8D8D8D>绑定官方上下文输入
Pi_pluginLogicRegistration .[#8D8D8D,thickness=2].> Pi_pluginLogicNative_views : <color:#8D8D8D>注册接管原生文件工具
@enduml
`;case`preview_modules`:return`@startuml
title "公开 Preview · 站点、场景和构建"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<PreviewStorybook>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PreviewSite>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PreviewAssets>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PreviewScenes>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ResourcesPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendUi>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRender>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Storybook 原生装配\\n\\n装配固定场景与样式供 Storybook 构建；不拥有业务逻辑。" <<PreviewStorybook>> as PreviewStorybook
rectangle "==展示主页\\n\\nCanvas 区域读取预先生成并保存的单张 PNG；站点不装配插件或调用渲染器。" <<PreviewSite>> as PreviewSite
rectangle "==Canvas 展示资源准备\\n\\n显式命令将 Canvas 示例渲染为供站点读取的静态 PNG，也可将指定项目渲染为独立 PNG 和 TSX 产物。" <<PreviewAssets>> as PreviewAssets
rectangle "==正式侧栏固定场景\\n\\n为正式侧栏提供确定模拟宿主；不替换正式 UI 实现。" <<PreviewScenes>> as PreviewScenes
rectangle "==展示页面样式\\n\\n提供展示页样式和图形；不参与用户工程持久化。" <<ResourcesPreview>> as ResourcesPreview
rectangle "==侧栏主页与调用记录页面\\n\\n侧栏消费扩展宿主快照，展示配置卡、版本卡、实际启动阶段与用时、可计数进度、会话和分类工具。切换侧栏保留页面上下文。调用记录在独立页面展示，并提供展开、复制和清空。Canvas 页消费快照，在可见时运行共享的持续绘制会话。" <<FrontendUi>> as FrontendUi
rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<ToolkitCanvasRender>> as ToolkitCanvasRender

PreviewStorybook .[#8D8D8D,thickness=2].> PreviewScenes
PreviewSite .[#8D8D8D,thickness=2].> ResourcesPreview
PreviewStorybook .[#8D8D8D,thickness=2].> ResourcesPreview
PreviewScenes .[#8D8D8D,thickness=2].> FrontendUi
PreviewAssets .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>显式构建命令生成静态 PNG
FrontendUi .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>播放会话直接绘制到 Canvas，复用同一校验、布局和节点绘制
@enduml
`;case`assets_context`:return`@startuml
title "07 · 资产管线上下文"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<Frontend>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Asset_settings>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Toolkit>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Runninghub>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Comfy_cloud>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Asset_storage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==单一前端扩展\\n\\n提供 VS Code 配置、侧栏与 Host 接入；领域状态保留在 Toolkit。" <<Frontend>> as Frontend
rectangle "==VS Code 原生工作区配置\\n\\n提供显式 Comfy 提供者、公开端点、工作流选择和可选凭据。凭据从同一来源独立交付，并在选定提供者的调用边界读取。" <<Asset_settings>> as Asset_settings
rectangle "==QuillKit\\n\\n拥有工程 Host、实体与业务服务及接入合同；前端与渲染器按声明边界消费。" <<Toolkit>> as Toolkit
rectangle "==RunningHub 原生 ComfyUI\\n\\n执行已验证的原生 API graph。使用 /proxy 或 /proxy-plus 的 upload/image、prompt、history 和 view。公共模型清单仅供核对，账户收藏是独立事实。远端取消以已核实的任务级接口为准。" <<Runninghub>> as Runninghub
rectangle "==官方 Comfy Cloud\\n\\n通过官方 Comfy API v2 执行工作流。使用 Bearer 凭据、assets 上传及下载、jobs 提交及查询。任务级取消以 job 的实际状态为准。" <<Comfy_cloud>> as Comfy_cloud
rectangle "==工程外资产暂存\\n\\n玩家机器上由 Host Scope 独占的临时字节存储。相对工程定位和 GUID 由工程实体定义。" <<Asset_storage>> as Asset_storage

Frontend .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>[...]
Toolkit .[#8D8D8D,thickness=2].> Frontend : <color:#8D8D8D>通过原生配置适配验证当前值、边界与读取失败
Toolkit .[#8D8D8D,thickness=2].> Runninghub : <color:#8D8D8D>原生代理上传、prompt、history、view 与公开模型事实
Toolkit .[#8D8D8D,thickness=2].> Comfy_cloud : <color:#8D8D8D>Comfy API v2 的 assets、jobs 与任务级取消
Asset_settings .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>同一宿主来源提供公开参数和凭据端口
Toolkit .[#8D8D8D,thickness=2].> Asset_storage : <color:#8D8D8D>暂存校验后的产物并在 Host 关闭时释放
@enduml
`;case`assets_pipeline`:return`@startuml
title "07a · 职责与静态依赖"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasks>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleCandidates>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGeneration>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingGeometry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteConfigLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRender>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "Host 调度" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost {
    skinparam RectangleBorderColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceHost>> dashed

    rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
  }
  rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

    rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing
  }
  rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
    skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

    rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
  }
}
rectangle "资产" <<ToolkitAssets>> as ToolkitAssets {
  skinparam RectangleBorderColor<<ToolkitAssets>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAssets>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAssets>> dashed

  rectangle "候选交付" <<ToolkitAssetsDelivery>> as ToolkitAssetsDelivery {
    skinparam RectangleBorderColor<<ToolkitAssetsDelivery>> #3b82f6
    skinparam RectangleFontColor<<ToolkitAssetsDelivery>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitAssetsDelivery>> dashed

    rectangle "候选生命周期" <<ToolkitAssetsDeliveryCandidate_lifecycle>> as ToolkitAssetsDeliveryCandidate_lifecycle {
      skinparam RectangleBorderColor<<ToolkitAssetsDeliveryCandidate_lifecycle>> #3b82f6
      skinparam RectangleFontColor<<ToolkitAssetsDeliveryCandidate_lifecycle>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitAssetsDeliveryCandidate_lifecycle>> dashed

      rectangle "==生成任务与候选选择\\n\\n持有 Host 生命周期内的生成任务、候选及其暂存，装配处理依赖。明确确认固定候选文件与导入意图，通过宿主提供的唯一编辑提交能力取得实体重读结果，资产服务据此核对 GUID 和结清候选。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasks>> as ToolkitAssetsDeliveryCandidate_lifecycleTasks
      rectangle "==工程外字节暂存\\n\\n工作区内唯一暂存职责。保存已校验的生成输出字节，交付可重读标识并随候选寿命释放。候选的业务身份、成员关系和有效性由资产任务记录管理。" <<ToolkitAssetsDeliveryCandidate_lifecycleCandidates>> as ToolkitAssetsDeliveryCandidate_lifecycleCandidates
    }
    rectangle "图像处理" <<ToolkitAssetsDeliveryImage_processing>> as ToolkitAssetsDeliveryImage_processing {
      skinparam RectangleBorderColor<<ToolkitAssetsDeliveryImage_processing>> #3b82f6
      skinparam RectangleFontColor<<ToolkitAssetsDeliveryImage_processing>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitAssetsDeliveryImage_processing>> dashed

      rectangle "==贴图合成、产物校验与切片预览\\n\\n按明确业务约束合成贴图或校验具名候选，交付实际解码和测量结果。九宫格预览按候选内固定参数装配现有 CanvasDocument 并复用 CPU toolkit.canvas.render。" <<ToolkitAssetsDeliveryImage_processingProcessing>> as ToolkitAssetsDeliveryImage_processingProcessing
      rectangle "==九宫格放置几何\\n\\n按纹理裁切、源主体、固定边距及目标主体计算底图矩形。工程变更计划和候选图预览共用，不依赖工程实体或渲染。" <<ToolkitAssetsDeliveryImage_processingGeometry>> as ToolkitAssetsDeliveryImage_processingGeometry
    }
  }
  rectangle "远端生成" <<ToolkitAssetsRemote>> as ToolkitAssetsRemote {
    skinparam RectangleBorderColor<<ToolkitAssetsRemote>> #3b82f6
    skinparam RectangleFontColor<<ToolkitAssetsRemote>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitAssetsRemote>> dashed

    rectangle "==生成能力与远端执行\\n\\n能力定义输入角色、输出分组和验收语义。工作流绑定选择对应提供者的原生 graph。Toolkit 侧复用 Node.js、Promise 和 CanvasKit。生成、处理和打包避免新增 Python 运行时、包、子进程或本地 ComfyUI。" <<ToolkitAssetsRemoteGeneration>> as ToolkitAssetsRemoteGeneration
    rectangle "配置来源抽象与实现" <<ToolkitAssetsRemoteConfig>> as ToolkitAssetsRemoteConfig {
      skinparam RectangleBorderColor<<ToolkitAssetsRemoteConfig>> #3b82f6
      skinparam RectangleFontColor<<ToolkitAssetsRemoteConfig>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitAssetsRemoteConfig>> dashed

      rectangle "==只读配置来源\\n\\n提供统一只读 ConfigSource、QuillKitConfig 和资产凭据端口。VS Code 的 WorkspaceConfiguration 适配由 frontend.plugin 承载，默认值由宿主原生声明，凭据按远端执行边界读取。" <<ToolkitAssetsRemoteConfigLogic>> as ToolkitAssetsRemoteConfigLogic
    }
  }
}
rectangle "Canvas" <<ToolkitCanvas>> as ToolkitCanvas {
  skinparam RectangleBorderColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleFontColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitCanvas>> dashed

  rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<ToolkitCanvasRender>> as ToolkitCanvasRender
}

McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasks : <color:#8D8D8D>持有资产任务并接入工程提交
McpLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasks : <color:#8D8D8D>复用资产任务的状态值，协议仅负责输出编码
ToolkitAssetsDeliveryCandidate_lifecycleTasks .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteConfigLogic : <color:#8D8D8D>复用资产能力定义
ToolkitAssetsDeliveryCandidate_lifecycleTasks .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGeneration : <color:#8D8D8D>复用生成和评阅的输入与结果合同
ToolkitAssetsRemoteGeneration .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteConfigLogic : <color:#8D8D8D>注入的公开配置与独立凭据端口
ToolkitAssetsDeliveryCandidate_lifecycleTasks .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessing : <color:#8D8D8D>复用候选测量、工程放置与预览合同
ToolkitAssetsDeliveryCandidate_lifecycleTasks .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleCandidates : <color:#8D8D8D>暂存并释放工作区候选
ToolkitAssetsDeliveryImage_processingProcessing .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingGeometry : <color:#8D8D8D>复用与工程应用一致的纯放置计算
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditing : <color:#8D8D8D>WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasks : <color:#8D8D8D>使用已确认素材请求的判别值
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessing : <color:#8D8D8D>用资产定义和放置计算准备工程写入
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>Host 主动重读实体；WorkspaceServices 读取状态
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>编辑候选经唯一实体入口提交
ToolkitAssetsDeliveryImage_processingProcessing .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>复用 Canvas CPU 预览
@enduml
`;case`assets_components`:return`@startuml
title "07b · 能力、任务、候选与提交的职责"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationWorkflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationCapabilities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Runninghub>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Comfy_cloud>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ResourcesAsset_workflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "资产" <<ToolkitAssets>> as ToolkitAssets {
  skinparam RectangleBorderColor<<ToolkitAssets>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAssets>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAssets>> dashed

  rectangle "生成能力与远端执行" <<ToolkitAssetsRemoteGeneration>> as ToolkitAssetsRemoteGeneration {
    skinparam RectangleBorderColor<<ToolkitAssetsRemoteGeneration>> #3b82f6
    skinparam RectangleFontColor<<ToolkitAssetsRemoteGeneration>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitAssetsRemoteGeneration>> dashed

    rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry
    rectangle "==生产工作流绑定\\n\\n按显式提供者和 workflowId 选择已验证条目，绑定输入角色、模型节点及输出角色。RunningHub 用实际模型清单、账户收藏及六个月窗口校核。Comfy Cloud 核对其托管节点、模型和实际产物。向执行边界交付 graph、上传描述和输出映射。" <<ToolkitAssetsRemoteGenerationWorkflows>> as ToolkitAssetsRemoteGenerationWorkflows
    rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAssetsRemoteGenerationTransport>> as ToolkitAssetsRemoteGenerationTransport
    rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。已入库 UI 素材按风格与角色应用，生成前复用接入后仅为缺项生成候选。" <<ToolkitAssetsRemoteGenerationCapabilities>> as ToolkitAssetsRemoteGenerationCapabilities
  }
  rectangle "图像处理" <<ToolkitAssetsDeliveryImage_processing>> as ToolkitAssetsDeliveryImage_processing {
    skinparam RectangleBorderColor<<ToolkitAssetsDeliveryImage_processing>> #3b82f6
    skinparam RectangleFontColor<<ToolkitAssetsDeliveryImage_processing>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitAssetsDeliveryImage_processing>> dashed

    rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。模板像素几何转换为候选 PNG 的比例切片元数据，与 CanvasDocument 一起交给唯一 CPU toolkit.canvas.render 输出多尺寸 PNG。" <<ToolkitAssetsDeliveryImage_processingProcessingSlice>> as ToolkitAssetsDeliveryImage_processingProcessingSlice
    rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAssetsDeliveryImage_processingProcessingInspection>> as ToolkitAssetsDeliveryImage_processingProcessingInspection
  }
  rectangle "候选生命周期" <<ToolkitAssetsDeliveryCandidate_lifecycle>> as ToolkitAssetsDeliveryCandidate_lifecycle {
    skinparam RectangleBorderColor<<ToolkitAssetsDeliveryCandidate_lifecycle>> #3b82f6
    skinparam RectangleFontColor<<ToolkitAssetsDeliveryCandidate_lifecycle>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitAssetsDeliveryCandidate_lifecycle>> dashed

    rectangle "生成任务与候选选择" <<ToolkitAssetsDeliveryCandidate_lifecycleTasks>> as ToolkitAssetsDeliveryCandidate_lifecycleTasks {
      skinparam RectangleBorderColor<<ToolkitAssetsDeliveryCandidate_lifecycleTasks>> #3b82f6
      skinparam RectangleFontColor<<ToolkitAssetsDeliveryCandidate_lifecycleTasks>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitAssetsDeliveryCandidate_lifecycleTasks>> dashed

      rectangle "==生成调度\\n\\n接收具名能力和生成参数。AssetTasks 运行生成作业，Host 关闭时等待其停止和收尾。按可用 CPU 和内存预算限制并发生成任务。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
      rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片，切片预览交付 PNG。阶段 3 的远端视觉评阅独立交付观察意见。预览和评阅结果独立于生成任务终态及工程提交。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksReview
      rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
      rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts
      rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
    }
    rectangle "工程外字节暂存" <<ToolkitAssetsDeliveryCandidate_lifecycleCandidates>> as ToolkitAssetsDeliveryCandidate_lifecycleCandidates {
      skinparam RectangleBorderColor<<ToolkitAssetsDeliveryCandidate_lifecycleCandidates>> #3b82f6
      skinparam RectangleFontColor<<ToolkitAssetsDeliveryCandidate_lifecycleCandidates>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitAssetsDeliveryCandidate_lifecycleCandidates>> dashed

      rectangle "==暂存标识与独立字节流\\n\\n单次消费产物字节流，按暂存标识打开独立读取流。释放指定内容，Host 关闭并结清资产任务后回收所属暂存。绝对路径限文件 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage>> as ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage
    }
  }
}
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "Host 调度" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost {
    skinparam RectangleBorderColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceHost>> dashed

    rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、确认终态和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitWorkspaceHostCompositionLogicAsset_commands>> as ToolkitWorkspaceHostCompositionLogicAsset_commands
  }
  rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

    rectangle "编辑业务" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing {
      skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryAuthoringEditing>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryAuthoringEditing>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryAuthoringEditing>> dashed

      rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID，模板像素几何转换为该图片的 slice2 比例元数据，以实体重读交付实际结果。" <<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>> as ToolkitWorkspaceDeliveryAuthoringEditingAsset_import
    }
    rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitWorkspaceDeliveryAuthoringChange_plan>> as ToolkitWorkspaceDeliveryAuthoringChange_plan
  }
  rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
    skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

    rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction
  }
}
rectangle "==RunningHub 原生 ComfyUI\\n\\n执行已验证的原生 API graph。使用 /proxy 或 /proxy-plus 的 upload/image、prompt、history 和 view。公共模型清单仅供核对，账户收藏是独立事实。远端取消以已核实的任务级接口为准。" <<Runninghub>> as Runninghub
rectangle "==官方 Comfy Cloud\\n\\n通过官方 Comfy API v2 执行工作流。使用 Bearer 凭据、assets 上传及下载、jobs 提交及查询。任务级取消以 job 的实际状态为准。" <<Comfy_cloud>> as Comfy_cloud
rectangle "==资产工作流与模板资源\\n\\n随 Toolkit 交付版本化九宫格底图和遮罩，声明含透明留白的源矩形、其中的主体矩形及四侧切片边距。生产工作流按提供者登记 API graph、实际节点、模型、角色映射与验证证据。" <<ResourcesAsset_workflows>> as ResourcesAsset_workflows

ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts : <color:#8D8D8D>登记独立的任务和候选事实
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts : <color:#8D8D8D>按候选标识协调消费及关联工程提交
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts : <color:#8D8D8D>选择已校验候选
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>登记已校验的完整文件组
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>读入实际字节并统一退出保管
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>读取已登记候选成员
ToolkitAssetsRemoteGenerationWorkflows .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationCapabilities : <color:#8D8D8D>核对能力角色与候选合同
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationCapabilities : <color:#8D8D8D>组装并验证候选成员
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationWorkflows : <color:#8D8D8D>选择并绑定已验证的具体工作流
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>交付原生执行输入并接收远端输出
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingInspection : <color:#8D8D8D>交付选定模板与纹理，核对单张成品 PNG
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage : <color:#8D8D8D>以暂存标识访问字节
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation : <color:#8D8D8D>委托确认并提供唯一工程提交能力
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import : <color:#8D8D8D>把资产服务交付的导入意图接入共享提交
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceTransaction : <color:#8D8D8D>复用实体提交、重读及工程恢复
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringChange_plan : <color:#8D8D8D>由工程主体基准和候选几何计算独立底图
ToolkitAssetsRemoteGenerationCapabilities .[#8D8D8D,thickness=2].> ResourcesAsset_workflows : <color:#8D8D8D>读取选定模板的底图、遮罩与几何
ToolkitAssetsRemoteGenerationTransport .[#8D8D8D,thickness=2].> Runninghub : <color:#8D8D8D>原生代理上传、prompt、history、view 与公开模型事实
ToolkitAssetsRemoteGenerationTransport .[#8D8D8D,thickness=2].> Comfy_cloud : <color:#8D8D8D>Comfy API v2 的 assets、jobs 与任务级取消
@enduml
`;case`asset_generation_flow`:return`@startuml
title "07c · 生成、校验与候选交付"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationWorkflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationCapabilities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==生成调度\\n\\n接收具名能力和生成参数。AssetTasks 运行生成作业，Host 关闭时等待其停止和收尾。按可用 CPU 和内存预算限制并发生成任务。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
rectangle "==暂存标识与独立字节流\\n\\n单次消费产物字节流，按暂存标识打开独立读取流。释放指定内容，Host 关闭并结清资产任务后回收所属暂存。绝对路径限文件 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage>> as ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry
rectangle "==生产工作流绑定\\n\\n按显式提供者和 workflowId 选择已验证条目，绑定输入角色、模型节点及输出角色。RunningHub 用实际模型清单、账户收藏及六个月窗口校核。Comfy Cloud 核对其托管节点、模型和实际产物。向执行边界交付 graph、上传描述和输出映射。" <<ToolkitAssetsRemoteGenerationWorkflows>> as ToolkitAssetsRemoteGenerationWorkflows
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAssetsRemoteGenerationTransport>> as ToolkitAssetsRemoteGenerationTransport
rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。已入库 UI 素材按风格与角色应用，生成前复用接入后仅为缺项生成候选。" <<ToolkitAssetsRemoteGenerationCapabilities>> as ToolkitAssetsRemoteGenerationCapabilities
rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAssetsDeliveryImage_processingProcessingInspection>> as ToolkitAssetsDeliveryImage_processingProcessingInspection
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts

McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>具名请求、输入角色与本次质量要求
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>提交给工作区任务
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage : <color:#8D8D8D>接管请求输入流
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>接受后立即返回 taskId
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationEntry : <color:#8D8D8D>取得执行许可后交付工作区持有的输入
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationWorkflows : <color:#8D8D8D>匹配能力、输入角色及模型节点
ToolkitAssetsRemoteGenerationWorkflows .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationEntry : <color:#8D8D8D>原生 graph、上传描述、输出映射
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>执行具体 graph
ToolkitAssetsRemoteGenerationTransport .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationEntry : <color:#8D8D8D>由选定提供者返回远端任务标识、执行事实与具名输出字节流
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationCapabilities : <color:#8D8D8D>按能力核对输出角色完整性
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>具名待处理产物、能力参数和远端执行事实
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingInspection : <color:#8D8D8D>提供具名产物读取流、角色与要求
ToolkitAssetsDeliveryImage_processingProcessingInspection .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>实测校验结果
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>暂存已校验的完整文件组
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage : <color:#8D8D8D>登记逐成员的实际字节
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts : <color:#8D8D8D>全批通过后登记候选标识及成员
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>按 taskId 查询实际状态或已登记候选
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>候选清单及已校验图片内容
@enduml
`;case`asset_confirmation_flow`:return`@startuml
title "07d · 明确确认与统一工程写入"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、确认终态和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitWorkspaceHostCompositionLogicAsset_commands>> as ToolkitWorkspaceHostCompositionLogicAsset_commands
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID，模板像素几何转换为该图片的 slice2 比例元数据，以实体重读交付实际结果。" <<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>> as ToolkitWorkspaceDeliveryAuthoringEditingAsset_import
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService

McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicAsset_commands : <color:#8D8D8D>候选标识、目标工程相对路径及写入意图
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation : <color:#8D8D8D>受理确认并提供工作区提交入口
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import : <color:#8D8D8D>固定候选文件与导入意图，经注入的提交入口准备统一 EntityChange
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceTransaction : <color:#8D8D8D>复核基准、写入和实际重读
ToolkitWorkspaceStateEntitiesServiceTransaction .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation : <color:#8D8D8D>通过提交入口交付提交标识、写入事实及实际重读结果
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>用同次成功重读的变化刷新视图
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicAsset_commands : <color:#8D8D8D>成功后结清候选并交付入库 GUID 与编辑结果
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>交付实际 GUID、资源相对路径与阶段结果
@enduml
`;case`asset_cancel_flow`:return`@startuml
title "07e · 取消与候选释放"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==生成调度\\n\\n接收具名能力和生成参数。AssetTasks 运行生成作业，Host 关闭时等待其停止和收尾。按可用 CPU 和内存预算限制并发生成任务。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAssetsRemoteGenerationTransport>> as ToolkitAssetsRemoteGenerationTransport
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
rectangle "==暂存标识与独立字节流\\n\\n单次消费产物字节流，按暂存标识打开独立读取流。释放指定内容，Host 关闭并结清资产任务后回收所属暂存。绝对路径限文件 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage>> as ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>显式取消生成，或关闭 Host Scope
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>停止本地执行，返回已核实的远端停止事实
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>释放未交付产物
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation : <color:#8D8D8D>明确丢弃候选
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>等待已受理的收尾后移交释放权
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage : <color:#8D8D8D>释放批次成员
@enduml
`;case`asset_review_flow`:return`@startuml
title "07f · 读取同一候选进行切片或评阅"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片，切片预览交付 PNG。阶段 3 的远端视觉评阅独立交付观察意见。预览和评阅结果独立于生成任务终态及工程提交。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksReview
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。模板像素几何转换为候选 PNG 的比例切片元数据，与 CanvasDocument 一起交给唯一 CPU toolkit.canvas.render 输出多尺寸 PNG。" <<ToolkitAssetsDeliveryImage_processingProcessingSlice>> as ToolkitAssetsDeliveryImage_processingProcessingSlice
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<ToolkitCanvasRenderEntry>> as ToolkitCanvasRenderEntry
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry

McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>候选标识、预览主体尺寸或评阅指令
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksReview : <color:#8D8D8D>读取已校验的选定候选
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>打开本次操作独立字节流
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingSlice : <color:#8D8D8D>用候选内原生向量、源主体及目标主体尺寸得到 PNG
ToolkitAssetsDeliveryImage_processingProcessingSlice .[#8D8D8D,thickness=2].> ToolkitCanvasRenderEntry : <color:#8D8D8D>渲染绑定候选图片的 CanvasDocument
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationEntry : <color:#8D8D8D>按明确工作流请求独立的视觉评阅
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>返回预览 PNG 或评阅意见，供后续明确选择
@enduml
`;case`asset_reconciliation_flow`:return`@startuml
title "07g · 工程写入后的重读恢复"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<McpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、确认终态和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitWorkspaceHostCompositionLogicAsset_commands>> as ToolkitWorkspaceHostCompositionLogicAsset_commands
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
rectangle "==唯一文件变化主动调度\\n\\n在唯一工作区生命周期消费监听批次，调用实体分类与源重读，先交付 Views 派生批次，再将同次实体事实交给展示订阅和 LanguageQueries 的同代发布引用。源与派生分类归 Entities，两种模式的同代发布归 Views，展示失效归订阅，语言服务每代固定从同一 Context 计算着色，绘制归 Preview/Renderer。监听、编辑提交和资产确认的派生交付按批次许可串行。展示登记、首次读取和展示刷新共用展示许可。更新批次先持有批次许可，再取得展示许可。提交由实体实际重读并交付变化，Host 复用该结果。请求中断后的收尾保留实际变化与错误。生命周期节点负责启动与关闭本循环。" <<ToolkitWorkspaceHostCompositionLogicRefresh>> as ToolkitWorkspaceHostCompositionLogicRefresh
rectangle "==显式重读与基准交付\\n\\n接受 Host 传入的路径批次，在与提交共享的串行许可内比对源修订并发布同次快照及差异。失败直接交付。" <<ToolkitWorkspaceStateEntitiesServiceRefresh>> as ToolkitWorkspaceStateEntitiesServiceRefresh
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService

ToolkitWorkspaceStateEntitiesServiceTransaction .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicAsset_commands : <color:#8D8D8D>交付写入事实、重读错误和提交标识
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation : <color:#8D8D8D>保存提交标识及待恢复回执，保留候选
ToolkitWorkspaceHostCompositionLogicRefresh .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceRefresh : <color:#8D8D8D>实际文件事件或共享工作区重新读取
ToolkitWorkspaceStateEntitiesServiceRefresh .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceTransaction : <color:#8D8D8D>以重建后的实际文件核对待恢复提交
ToolkitWorkspaceStateEntitiesServiceTransaction .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicRefresh : <color:#8D8D8D>交付实际变更、资源身份或冲突
ToolkitWorkspaceHostCompositionLogicRefresh .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>刷新实际变化，单独交付刷新错误
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation : <color:#8D8D8D>按提交标识交付核对结论，归还可用性或消费候选
McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicAsset_commands : <color:#8D8D8D>读取已记录的候选和提交结果
@enduml
`;case`asset_implementation_order`:return`@startuml
title "07h · 实施与验收顺序"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationCapabilities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==生成调度\\n\\n接收具名能力和生成参数。AssetTasks 运行生成作业，Host 关闭时等待其停止和收尾。按可用 CPU 和内存预算限制并发生成任务。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAssetsDeliveryImage_processingProcessingInspection>> as ToolkitAssetsDeliveryImage_processingProcessingInspection
rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片，切片预览交付 PNG。阶段 3 的远端视觉评阅独立交付观察意见。预览和评阅结果独立于生成任务终态及工程提交。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksReview
rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。模板像素几何转换为候选 PNG 的比例切片元数据，与 CanvasDocument 一起交给唯一 CPU toolkit.canvas.render 输出多尺寸 PNG。" <<ToolkitAssetsDeliveryImage_processingProcessingSlice>> as ToolkitAssetsDeliveryImage_processingProcessingSlice
rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、确认终态和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitWorkspaceHostCompositionLogicAsset_commands>> as ToolkitWorkspaceHostCompositionLogicAsset_commands
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAssetsRemoteGenerationTransport>> as ToolkitAssetsRemoteGenerationTransport
rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。已入库 UI 素材按风格与角色应用，生成前复用接入后仅为缺项生成候选。" <<ToolkitAssetsRemoteGenerationCapabilities>> as ToolkitAssetsRemoteGenerationCapabilities

ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingInspection : <color:#8D8D8D>1a · 用固定纹理和含不对称角饰及留白的模板验证合成、alpha、外扩及保护区
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingSlice : <color:#8D8D8D>1b · 用同一候选验证多尺寸下的四角、边带、中心、接缝以及越出主体的像素
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceTransaction : <color:#8D8D8D>1c · 在实际 Canvas 验证主体几何、底图偏移、GUID、切片向量、按钮交互和重复写入拒绝
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>2a · 任一提供者可先交付真实中心纹理。按工作流版本验收实际节点、模型和多次生成样例
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>2b · 用远端纹理复跑生成到 Canvas 引用，验收四并发、取消事实和释放。按已验证能力注册 MCP，复用现有 Node.js 交付
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationCapabilities : <color:#8D8D8D>3 · 用背景、图标及 Spine 文件组验收各自产物、校验和工程引用，接入已验证的视觉评阅
@enduml
`;case`asset_runninghub_execution`:return`@startuml
title "07i · RunningHub 原生代理执行"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Runninghub>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAssetsRemoteGenerationTransport>> as ToolkitAssetsRemoteGenerationTransport
rectangle "==RunningHub 原生 ComfyUI\\n\\n执行已验证的原生 API graph。使用 /proxy 或 /proxy-plus 的 upload/image、prompt、history 和 view。公共模型清单仅供核对，账户收藏是独立事实。远端取消以已核实的任务级接口为准。" <<Runninghub>> as Runninghub

ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>显式选择 RunningHub 和对应已验证的 API graph
ToolkitAssetsRemoteGenerationTransport .[#8D8D8D,thickness=2].> Runninghub : <color:#8D8D8D>upload/image → prompt → history → view
Runninghub .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>promptId、执行事实与具名节点输出
@enduml
`;case`asset_comfy_cloud_execution`:return`@startuml
title "07j · 官方 Comfy Cloud 执行"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Comfy_cloud>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAssetsRemoteGenerationTransport>> as ToolkitAssetsRemoteGenerationTransport
rectangle "==官方 Comfy Cloud\\n\\n通过官方 Comfy API v2 执行工作流。使用 Bearer 凭据、assets 上传及下载、jobs 提交及查询。任务级取消以 job 的实际状态为准。" <<Comfy_cloud>> as Comfy_cloud

ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>显式选择 Comfy Cloud 和对应已验证的 API graph
ToolkitAssetsRemoteGenerationTransport .[#8D8D8D,thickness=2].> Comfy_cloud : <color:#8D8D8D>上传 assets、提交 jobs、按 job ID 查询并下载输出
Comfy_cloud .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>job ID、实际状态、具名输出与内容链接
@enduml
`;case`asset_nine_slice_flow`:return`@startuml
title "07k · 九宫格生成到 Canvas 引用"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationCapabilities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ResourcesAsset_workflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingProcessingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryImage_processingGeometry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "Host 组合根与受控入口" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic {
  skinparam RectangleBorderColor<<ToolkitWorkspaceHostCompositionLogic>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceHostCompositionLogic>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceHostCompositionLogic>> dashed

  rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、确认终态和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitWorkspaceHostCompositionLogicAsset_commands>> as ToolkitWorkspaceHostCompositionLogicAsset_commands
}
rectangle "==生成调度\\n\\n接收具名能力和生成参数。AssetTasks 运行生成作业，Host 关闭时等待其停止和收尾。按可用 CPU 和内存预算限制并发生成任务。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry
rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。已入库 UI 素材按风格与角色应用，生成前复用接入后仅为缺项生成候选。" <<ToolkitAssetsRemoteGenerationCapabilities>> as ToolkitAssetsRemoteGenerationCapabilities
rectangle "==资产工作流与模板资源\\n\\n随 Toolkit 交付版本化九宫格底图和遮罩，声明含透明留白的源矩形、其中的主体矩形及四侧切片边距。生产工作流按提供者登记 API graph、实际节点、模型、角色映射与验证证据。" <<ResourcesAsset_workflows>> as ResourcesAsset_workflows
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAssetsRemoteGenerationTransport>> as ToolkitAssetsRemoteGenerationTransport
rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAssetsDeliveryImage_processingProcessingInspection>> as ToolkitAssetsDeliveryImage_processingProcessingInspection
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts
rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片，切片预览交付 PNG。阶段 3 的远端视觉评阅独立交付观察意见。预览和评阅结果独立于生成任务终态及工程提交。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksReview>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksReview
rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。模板像素几何转换为候选 PNG 的比例切片元数据，与 CanvasDocument 一起交给唯一 CPU toolkit.canvas.render 输出多尺寸 PNG。" <<ToolkitAssetsDeliveryImage_processingProcessingSlice>> as ToolkitAssetsDeliveryImage_processingProcessingSlice
rectangle "==九宫格放置几何\\n\\n按纹理裁切、源主体、固定边距及目标主体计算底图矩形。工程变更计划和候选图预览共用，不依赖工程实体或渲染。" <<ToolkitAssetsDeliveryImage_processingGeometry>> as ToolkitAssetsDeliveryImage_processingGeometry
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<ToolkitCanvasRenderEntry>> as ToolkitCanvasRenderEntry
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID，模板像素几何转换为该图片的 slice2 比例元数据，以实体重读交付实际结果。" <<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>> as ToolkitWorkspaceDeliveryAuthoringEditingAsset_import
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitWorkspaceDeliveryAuthoringChange_plan>> as ToolkitWorkspaceDeliveryAuthoringChange_plan
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>UI 贴图请求：模板版本和纹理描述
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationEntry : <color:#8D8D8D>按显式提供者生成
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationCapabilities : <color:#8D8D8D>取得模板、纹理规格与切片定义
ToolkitAssetsRemoteGenerationCapabilities .[#8D8D8D,thickness=2].> ResourcesAsset_workflows : <color:#8D8D8D>读取底图、遮罩、源主体和源矩形
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationTransport : <color:#8D8D8D>执行选定提供者上验证过的纹理工作流
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>模板、切片定义和具名纹理
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingInspection : <color:#8D8D8D>用 CanvasKit 将纹理合成进中心区域
ToolkitAssetsDeliveryImage_processingProcessingInspection .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>单张成品 PNG
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files : <color:#8D8D8D>暂存成品 PNG
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingInspection : <color:#8D8D8D>验证成品像素、alpha 与切片几何
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts : <color:#8D8D8D>按候选身份固定成品、切片定义及源主体
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksReview : <color:#8D8D8D>预览同一候选在给定主体尺寸的效果
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingProcessingSlice : <color:#8D8D8D>交付候选 PNG、切片定义及目标主体
ToolkitAssetsDeliveryImage_processingProcessingSlice .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryImage_processingGeometry : <color:#8D8D8D>按主体与四侧外扩量得到独立底图矩形
ToolkitAssetsDeliveryImage_processingProcessingSlice .[#8D8D8D,thickness=2].> ToolkitCanvasRenderEntry : <color:#8D8D8D>按主体与扩展底图装配 CanvasDocument，输出 PNG
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation : <color:#8D8D8D>明确确认并取得成品、切片定义及源主体
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import : <color:#8D8D8D>交付资产和明确 Canvas 写入意图
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringChange_plan : <color:#8D8D8D>以实际草图主体为基准求同一底图矩形
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceTransaction : <color:#8D8D8D>持久化扩展底图与资源引用，保留原主体几何
ToolkitWorkspaceStateEntitiesServiceTransaction .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicAsset_commands : <color:#8D8D8D>重读并交付实际 GUID 与提交回执
@enduml
`;case`ui_asset_reuse_flow`:return`@startuml
title "07l · 同风格素材复用与缺项生成"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsRemoteGenerationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "Host 组合根与受控入口" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic {
  skinparam RectangleBorderColor<<ToolkitWorkspaceHostCompositionLogic>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceHostCompositionLogic>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceHostCompositionLogic>> dashed

  rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、确认终态和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitWorkspaceHostCompositionLogicAsset_commands>> as ToolkitWorkspaceHostCompositionLogicAsset_commands
}
rectangle "==生成调度\\n\\n接收具名能力和生成参数。AssetTasks 运行生成作业，Host 关闭时等待其停止和收尾。按可用 CPU 和内存预算限制并发生成任务。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts>> as ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAssetsRemoteGenerationEntry>> as ToolkitAssetsRemoteGenerationEntry
rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID，模板像素几何转换为该图片的 slice2 比例元数据，以实体重读交付实际结果。" <<ToolkitWorkspaceDeliveryAuthoringEditingAsset_import>> as ToolkitWorkspaceDeliveryAuthoringEditingAsset_import
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>传入 Canvas 组件需求及风格版本
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts : <color:#8D8D8D>按风格、类型、语义角色及尺寸匹配实际工程资源
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsRemoteGenerationEntry : <color:#8D8D8D>同批次归并相容角色，只生成缺项
ToolkitAssetsRemoteGenerationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler : <color:#8D8D8D>返回同一风格约束下的九宫格或静态图标
ToolkitWorkspaceHostCompositionLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import : <color:#8D8D8D>按目标布局复用现有 GUID 或确认新候选
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceTransaction : <color:#8D8D8D>将同一资源引用应用到各组件，保留主体布局
@enduml
`;case`canvas_modules`:return`@startuml
title "Canvas · 文档、转换与绘制"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PreviewAssets>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRender>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasFormatsLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "QuillKit" <<Toolkit>> as Toolkit {
  skinparam RectangleBorderColor<<Toolkit>> #3b82f6
  skinparam RectangleFontColor<<Toolkit>> #3b82f6
  skinparam RectangleBorderStyle<<Toolkit>> dashed

  rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
    skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

    rectangle "视图与语言呈现" <<ToolkitWorkspaceDeliveryPresentation>> as ToolkitWorkspaceDeliveryPresentation {
      skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryPresentation>> dashed

      rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n构造器注入工作区共享的 CanvasConversion，由同一 Canvas 节点树构建 TSX 并导入字段声明，关联视图相对路径。反向保留原实体身份、来源和包含图片元数据的完整基准，切片修改交给变更计划。Views 调度交付与持久化，PNG 由共享渲染交付。" <<ToolkitWorkspaceDeliveryPresentationTsx>> as ToolkitWorkspaceDeliveryPresentationTsx
      rectangle "==Canvas 与 TSX 片段双向转换\\n\\nCanvas 实体、Base64 与 Hjson 和 TSX 六向互转。在零件 Context 就绪后生成内联与独立 Canvas 的 TSX 片段，结果交给视图流水线按文件代持有。实体携带同代图片切片元数据，在格式转换后投影到视图。" <<ToolkitWorkspaceDeliveryPresentationCanvas>> as ToolkitWorkspaceDeliveryPresentationCanvas
    }
    rectangle "诊断与预览" <<ToolkitWorkspaceDeliveryInspection>> as ToolkitWorkspaceDeliveryInspection {
      skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryInspection>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryInspection>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryInspection>> dashed

      rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview
    }
  }
  rectangle "Canvas" <<ToolkitCanvas>> as ToolkitCanvas {
    skinparam RectangleBorderColor<<ToolkitCanvas>> #3b82f6
    skinparam RectangleFontColor<<ToolkitCanvas>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitCanvas>> dashed

    rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<ToolkitCanvasRender>> as ToolkitCanvasRender
    rectangle "Canvas 四向转换" <<ToolkitCanvasFormats>> as ToolkitCanvasFormats {
      skinparam RectangleBorderColor<<ToolkitCanvasFormats>> #3b82f6
      skinparam RectangleFontColor<<ToolkitCanvasFormats>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitCanvasFormats>> dashed

      rectangle "==四向格式转换\\n\\n以 Canvas 节点为中心的纯计算。Base64 是原版旧数据兼容格式。" <<ToolkitCanvasFormatsLogic>> as ToolkitCanvasFormatsLogic
    }
  }
}
rectangle "公开产品预览" <<Preview>> as Preview {
  skinparam RectangleBorderColor<<Preview>> #3b82f6
  skinparam RectangleFontColor<<Preview>> #3b82f6
  skinparam RectangleBorderStyle<<Preview>> dashed

  rectangle "==Canvas 展示资源准备\\n\\n显式命令将 Canvas 示例渲染为供站点读取的静态 PNG，也可将指定项目渲染为独立 PNG 和 TSX 产物。" <<PreviewAssets>> as PreviewAssets
}

ToolkitWorkspaceDeliveryPresentationCanvas .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>复用纯格式转换
ToolkitWorkspaceDeliveryPresentationTsx .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationCanvas : <color:#8D8D8D>共享同代节点转换和 TSX 片段
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>复用文档与引用提取
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>复用唯一渲染引擎
ToolkitCanvasRender .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>复用唯一 Canvas 文档与节点合同
PreviewAssets .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic
PreviewAssets .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>复用固定字体与 CPU 初始化
PreviewAssets .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>显式构建命令生成静态 PNG
@enduml
`;case`canvas_render`:return`@startuml
title "Canvas CPU 渲染引擎"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitCanvasRenderEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderNodes>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderRaster>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderFeatures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderImages>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderLayout>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderDom_schema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderFields>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderValues>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderSchema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRenderContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<ToolkitCanvasRenderEntry>> as ToolkitCanvasRenderEntry
rectangle "==渲染会话与资源结算\\n\\n会话拥有解码纹理、字体、着色器和 Spine 姿态实例。文字度量和段落由同一经校验的字体提供器驱动。播放复用校验后的布局和这些资源，以页面时钟推进姿态；PNG 使用同一管线。" <<ToolkitCanvasRenderState>> as ToolkitCanvasRenderState
rectangle "==节点能力调度\\n\\n按节点类型固定顺序调用能力；不持有 DOM。" <<ToolkitCanvasRenderNodes>> as ToolkitCanvasRenderNodes
rectangle "==CPU 光栅化与 PNG 编码\\n\\nCanvasKit WASM/Skia 软件 surface 承担字体度量、文字、路径、位图与网格，禁用 GPU。" <<ToolkitCanvasRenderRaster>> as ToolkitCanvasRenderRaster
rectangle "==节点绘制特性\\n\\n按节点类型与固定能力顺序编排矩形、文本、滚动内容和 Spine 网格绘制；图片、九宫格与渐变合成委托 images，共用同次布局和 CPU 会话。" <<ToolkitCanvasRenderFeatures>> as ToolkitCanvasRenderFeatures
rectangle "==图片合成\\n\\n资源字节解码、九宫格、渐变与颜色乘法；使用 CPU 图形后端。" <<ToolkitCanvasRenderImages>> as ToolkitCanvasRenderImages
rectangle "==确定性布局计算\\n\\n按校验后的节点专属字段与固定字体度量计算矩形、裁剪与文本行；布局树携带对应节点身份及有效值，供节点绘制和子节点布局使用，结果只存在当前渲染会话。" <<ToolkitCanvasRenderLayout>> as ToolkitCanvasRenderLayout
rectangle "==文档输入校验\\n\\n严格校验结构化文档，按唯一映射表提取与节点身份和顺序对应的节点专属 Option Schema，供同次布局及绘制消费；保留原文档，不将投影写回持久化字段。" <<ToolkitCanvasRenderDom_schema>> as ToolkitCanvasRenderDom_schema
rectangle "==特性有效值\\n\\n唯一字段默认值与启用白名单，不修改持久化输入。" <<ToolkitCanvasRenderFields>> as ToolkitCanvasRenderFields
rectangle "==富文本解析\\n\\n只解析原版富文本方言；持久化字段、枚举、颜色与 GUID 使用 Canvas 领域合同，不复制转换层解析器。" <<ToolkitCanvasRenderValues>> as ToolkitCanvasRenderValues
rectangle "==结构化节点 Schema\\n\\n声明结构化 Canvas 节点的确定类型字段；TSX 解析归纯转换，本节点不执行解析或绘制。" <<ToolkitCanvasRenderSchema>> as ToolkitCanvasRenderSchema
rectangle "==CanvasDocument 与渲染合同\\n\\n持久化 Fields、节点类型、布局与文本结果、完整输入及 PNG 输出合同；资源按文档引用标识绑定字节，来源路径由调用方提供。工程资源使用工程相对路径，未入库资源使用候选成员名。PNG 同次携带节点索引链、名称、类型及 viewport 四角供树形视图和选中高亮使用，不承担解析或绘制。" <<ToolkitCanvasRenderContracts>> as ToolkitCanvasRenderContracts

ToolkitCanvasRenderSchema .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>文档节点类型
ToolkitCanvasRenderNodes .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>仅使用同次绘制的能力合同
ToolkitCanvasRenderFields .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>消费节点类型白名单
ToolkitCanvasRenderImages .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>通过同一绘制合同解析资源
ToolkitCanvasRenderValues .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>产生具名文本段
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>交付唯一布局结果
ToolkitCanvasRenderRaster .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>像素与 PNG 结果
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>会话与资源状态
ToolkitCanvasRenderEntry .[#8D8D8D,thickness=2].> ToolkitCanvasRenderContracts : <color:#8D8D8D>唯一入口输入输出
ToolkitCanvasRenderDom_schema .[#8D8D8D,thickness=2].> ToolkitCanvasRenderSchema : <color:#8D8D8D>提取节点专属字段
ToolkitCanvasRenderFields .[#8D8D8D,thickness=2].> ToolkitCanvasRenderSchema : <color:#8D8D8D>消费唯一节点 Schema
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderDom_schema : <color:#8D8D8D>消费同次校验后的节点字段与身份
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderDom_schema : <color:#8D8D8D>文档校验
ToolkitCanvasRenderNodes .[#8D8D8D,thickness=2].> ToolkitCanvasRenderLayout : <color:#8D8D8D>消费确定布局节点
ToolkitCanvasRenderNodes .[#8D8D8D,thickness=2].> ToolkitCanvasRenderFeatures : <color:#8D8D8D>递归顺序由调度拥有，节点投影由特性拥有
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderNodes : <color:#8D8D8D>能力调度
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderFields : <color:#8D8D8D>持有节点有效值的唯一布局结果
ToolkitCanvasRenderImages .[#8D8D8D,thickness=2].> ToolkitCanvasRenderLayout : <color:#8D8D8D>消费同一布局结果
ToolkitCanvasRenderFeatures .[#8D8D8D,thickness=2].> ToolkitCanvasRenderImages : <color:#8D8D8D>复用节点投影输入和同次会话合同
ToolkitCanvasRenderLayout .[#8D8D8D,thickness=2].> ToolkitCanvasRenderValues : <color:#8D8D8D>持有解析后的同次文本段
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderLayout : <color:#8D8D8D>布局阶段
ToolkitCanvasRenderState .[#8D8D8D,thickness=2].> ToolkitCanvasRenderRaster : <color:#8D8D8D>会话拥有独占软件 surface
ToolkitCanvasRenderEntry .[#8D8D8D,thickness=2].> ToolkitCanvasRenderRaster : <color:#8D8D8D>内存软件 surface
ToolkitCanvasRenderEntry .[#8D8D8D,thickness=2].> ToolkitCanvasRenderState : <color:#8D8D8D>独占会话与资源结算
@enduml
`;case`foundation_modules`:return`@startuml
title "基础能力 · 文本、语法和错误"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitProjectLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatThird>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasFormatsLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFoundationText>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFoundationHjson>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFoundationTypescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFoundationFailures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工程格式纯计算模块" <<ToolkitProject>> as ToolkitProject {
  skinparam RectangleBorderColor<<ToolkitProject>> #3b82f6
  skinparam RectangleFontColor<<ToolkitProject>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitProject>> dashed

  rectangle "==工程设置、路径、GUID 与权威逻辑实体\\n\\n解析工程设置、路径、GUID 与逻辑实体合同；定义 Toolkit 派生区的相对路径及归属。CarrierIndex 唯一解析载体索引树，CarrierStructure 唯一编解码有序逻辑结构，CreateCarrier 与 UpdateCarrierStructure 生成原生结构输出。输入由调用方提供，不读取工程。" <<ToolkitProjectLogic>> as ToolkitProjectLogic
}
rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==第四、五阶段：标准 TS AST 与官方打印\\n\\nTsSyntax 局部调整扩展 TS AST 得到官方 AST，不缓存中间树，独占注释解释。官方 parser、factory、printer 直接处理完整 AST；生成时以同一次 DTO 和打印文本交付来源与位置。写回只解析编辑文本，并按原视图已交付的范围移动来源引用。" <<ToolkitScriptLanguageFormatThird>> as ToolkitScriptLanguageFormatThird
}
rectangle "Canvas" <<ToolkitCanvas>> as ToolkitCanvas {
  skinparam RectangleBorderColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleFontColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitCanvas>> dashed

  rectangle "==四向格式转换\\n\\n以 Canvas 节点为中心的纯计算。Base64 是原版旧数据兼容格式。" <<ToolkitCanvasFormatsLogic>> as ToolkitCanvasFormatsLogic
}
rectangle "基础能力" <<ToolkitFoundation>> as ToolkitFoundation {
  skinparam RectangleBorderColor<<ToolkitFoundation>> #3b82f6
  skinparam RectangleFontColor<<ToolkitFoundation>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitFoundation>> dashed

  rectangle "==统一文本文件策略\\n\\n纯函数统一严格 UTF-8、BOM、文件内换行和文件末尾。工程实体、视图、仓库格式命令和补丁匹配依场景使用同一规则；二进制格式不进入文本文件策略。" <<ToolkitFoundationText>> as ToolkitFoundationText
  rectangle "==统一 Hjson 语法与写出\\n\\n工程和 Canvas 向纯计算层交付文本或结构树。唯一官方 Hjson 边界负责解析、注释和序列化；调用方解释所属领域字段。" <<ToolkitFoundationHjson>> as ToolkitFoundationHjson
  rectangle "==独立 TypeScript 语法诊断\\n\\n用官方 TypeScript 从单个源码树取得语法诊断。Canvas TSX 与 BEScript TS 视图共享隔离编译宿主，各自解释诊断。" <<ToolkitFoundationTypescript>> as ToolkitFoundationTypescript
  rectangle "==结构化异常\\n\\n提供项目受检异常共同父类、具名派生类型、可区分的错误代码、结构化上下文和原始原因，不负责业务分支或展示。" <<ToolkitFoundationFailures>> as ToolkitFoundationFailures
}

ToolkitFoundationText .[#8D8D8D,thickness=2].> ToolkitFoundationFailures
ToolkitProjectLogic .[#8D8D8D,thickness=2].> ToolkitFoundationFailures
ToolkitProjectLogic .[#8D8D8D,thickness=2].> ToolkitFoundationText : <color:#8D8D8D>文件引用提供指定 BOM 策略的只读正文
ToolkitProjectLogic .[#8D8D8D,thickness=2].> ToolkitFoundationHjson : <color:#8D8D8D>读取工程 Hjson
ToolkitScriptLanguageFormatThird .[#8D8D8D,thickness=2].> ToolkitFoundationFailures
ToolkitScriptLanguageFormatThird .[#8D8D8D,thickness=2].> ToolkitFoundationText : <color:#8D8D8D>定稿官方打印结果和定位文件尾
ToolkitScriptLanguageFormatThird .[#8D8D8D,thickness=2].> ToolkitFoundationTypescript
ToolkitProjectLogic .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>图片切片数值合同
ToolkitCanvasFormatsLogic .[#8D8D8D,thickness=2].> ToolkitFoundationFailures
ToolkitCanvasFormatsLogic .[#8D8D8D,thickness=2].> ToolkitFoundationHjson : <color:#8D8D8D>读写内联 Canvas 树
ToolkitCanvasFormatsLogic .[#8D8D8D,thickness=2].> ToolkitFoundationTypescript
@enduml
`;case`project_modules`:return`@startuml
title "工程格式 · 路径、标识和载体"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitProjectLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
}
rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitScriptSemantic>> as ToolkitScriptSemantic
  rectangle "纯符号表与调用图" <<ToolkitScriptAnalysis>> as ToolkitScriptAnalysis {
    skinparam RectangleBorderColor<<ToolkitScriptAnalysis>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScriptAnalysis>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScriptAnalysis>> dashed

    rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitScriptAnalysisLogic>> as ToolkitScriptAnalysisLogic
  }
}
rectangle "工程格式纯计算模块" <<ToolkitProject>> as ToolkitProject {
  skinparam RectangleBorderColor<<ToolkitProject>> #3b82f6
  skinparam RectangleFontColor<<ToolkitProject>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitProject>> dashed

  rectangle "==工程设置、路径、GUID 与权威逻辑实体\\n\\n解析工程设置、路径、GUID 与逻辑实体合同；定义 Toolkit 派生区的相对路径及归属。CarrierIndex 唯一解析载体索引树，CarrierStructure 唯一编解码有序逻辑结构，CreateCarrier 与 UpdateCarrierStructure 生成原生结构输出。输入由调用方提供，不读取工程。" <<ToolkitProjectLogic>> as ToolkitProjectLogic
}

ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitScriptSemantic : <color:#8D8D8D>使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档
ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitProjectLogic : <color:#8D8D8D>工程逻辑快照合同
ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>符号表与调用图
ToolkitScriptAnalysisLogic .[#8D8D8D,thickness=2].> ToolkitProjectLogic
@enduml
`;case`bescript_first_layer`:return`@startuml
title "第一层：BEScript 文本与局部 AST"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitScriptLanguageFormatFirst>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatLocal_ast>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatCode_file>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatVocabulary>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsBescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "脚本格式与三层转换" <<ToolkitScriptLanguageFormat>> as ToolkitScriptLanguageFormat {
  skinparam RectangleBorderColor<<ToolkitScriptLanguageFormat>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptLanguageFormat>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptLanguageFormat>> dashed

  rectangle "==BEScript 文本与局部 AST 转换\\n\\nIssue 45 的实现归属：唯一正文词法、控制结构、调用与反向序列化入口；依赖文本合同和局部 AST，不依赖 Host" <<ToolkitScriptLanguageFormatFirst>> as ToolkitScriptLanguageFormatFirst
  rectangle "==局部 AST\\n\\n承载局部脚本语句与源码布局；不保存跨工程身份或进程缓存。" <<ToolkitScriptLanguageFormatLocal_ast>> as ToolkitScriptLanguageFormatLocal_ast
  rectangle "==.code 文件\\n\\n解析文件版本、头部与原始正文；正文语义交由第一层转换。" <<ToolkitScriptLanguageFormatCode_file>> as ToolkitScriptLanguageFormatCode_file
  rectangle "==类型与转义\\n\\n定义 BEScript 词汇类型与有限转义；不解析控制结构或读取工程。" <<ToolkitScriptLanguageFormatVocabulary>> as ToolkitScriptLanguageFormatVocabulary
}
rectangle "==BEScript 内部格式\\n\\n约束文本、AST 和 TS 转换的保真行为；不承担 Host 生命周期。" <<SpecificationsBescript>> as SpecificationsBescript

ToolkitScriptLanguageFormatFirst .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatCode_file
ToolkitScriptLanguageFormatFirst .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatCode_file .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatFirst .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatCode_file
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatFirst .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptLanguageFormatCode_file .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptLanguageFormatVocabulary .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> SpecificationsBescript
@enduml
`;case`bescript_second_layer`:return`@startuml
title "第二层：零件 Context 与官方 TS AST 的转换边界"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitProjectTests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatSecond>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatDevice_context>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatLocal_ast>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitProjectLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsBescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasFormatsLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "脚本格式与三层转换" <<ToolkitScriptLanguageFormat>> as ToolkitScriptLanguageFormat {
  skinparam RectangleBorderColor<<ToolkitScriptLanguageFormat>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptLanguageFormat>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptLanguageFormat>> dashed

  rectangle "==第三阶段：Context 与扩展 TS AST\\n\\nDeviceTsConverter 只在零件 Context 和扩展 TS AST（TsViewAst）之间转换。写回显式接收原 Context 和 basis。树内节点表达禁用语法。调用由唯一压缩表或目标签名确定，常量映射消费已生成的内联 Canvas TSX 片段。扩展树不缓存。" <<ToolkitScriptLanguageFormatSecond>> as ToolkitScriptLanguageFormatSecond
  rectangle "==全局变量、零件元数据与零件上下文\\n\\n承载调用方提供的变量、元数据和脚本关联；不现场查询工程。" <<ToolkitScriptLanguageFormatDevice_context>> as ToolkitScriptLanguageFormatDevice_context
  rectangle "==局部 AST\\n\\n承载局部脚本语句与源码布局；不保存跨工程身份或进程缓存。" <<ToolkitScriptLanguageFormatLocal_ast>> as ToolkitScriptLanguageFormatLocal_ast
}
rectangle "==工程格式测试\\n\\n验证工程格式纯计算的合法、非法与保真行为；不修改源夹具。" <<ToolkitProjectTests>> as ToolkitProjectTests
rectangle "==工程设置、路径、GUID 与权威逻辑实体\\n\\n解析工程设置、路径、GUID 与逻辑实体合同；定义 Toolkit 派生区的相对路径及归属。CarrierIndex 唯一解析载体索引树，CarrierStructure 唯一编解码有序逻辑结构，CreateCarrier 与 UpdateCarrierStructure 生成原生结构输出。输入由调用方提供，不读取工程。" <<ToolkitProjectLogic>> as ToolkitProjectLogic
rectangle "==BEScript 内部格式\\n\\n约束文本、AST 和 TS 转换的保真行为；不承担 Host 生命周期。" <<SpecificationsBescript>> as SpecificationsBescript
rectangle "==四向格式转换\\n\\n以 Canvas 节点为中心的纯计算。Base64 是原版旧数据兼容格式。" <<ToolkitCanvasFormatsLogic>> as ToolkitCanvasFormatsLogic

ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatDevice_context
ToolkitScriptLanguageFormatDevice_context .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>共享内联文本标记
ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitScriptLanguageFormatDevice_context .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitProjectLogic .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>图片切片数值合同
ToolkitProjectTests .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptLanguageFormatDevice_context .[#8D8D8D,thickness=2].> SpecificationsBescript
@enduml
`;case`bescript_third_layer`:return`@startuml
title "第三层：官方 TS 解析打印与 TS 转换服务"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatThird>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsBescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "Host 调度" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost {
    skinparam RectangleBorderColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceHost>> dashed

    rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
  }
  rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

    rectangle "视图与语言呈现" <<ToolkitWorkspaceDeliveryPresentation>> as ToolkitWorkspaceDeliveryPresentation {
      skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryPresentation>> dashed

      rectangle "==Canvas 与 TSX 片段双向转换\\n\\nCanvas 实体、Base64 与 Hjson 和 TSX 六向互转。在零件 Context 就绪后生成内联与独立 Canvas 的 TSX 片段，结果交给视图流水线按文件代持有。实体携带同代图片切片元数据，在格式转换后投影到视图。" <<ToolkitWorkspaceDeliveryPresentationCanvas>> as ToolkitWorkspaceDeliveryPresentationCanvas
      rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
      rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitWorkspaceDeliveryPresentationTs>> as ToolkitWorkspaceDeliveryPresentationTs
    }
  }
}
rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==第四、五阶段：标准 TS AST 与官方打印\\n\\nTsSyntax 局部调整扩展 TS AST 得到官方 AST，不缓存中间树，独占注释解释。官方 parser、factory、printer 直接处理完整 AST；生成时以同一次 DTO 和打印文本交付来源与位置。写回只解析编辑文本，并按原视图已交付的范围移动来源引用。" <<ToolkitScriptLanguageFormatThird>> as ToolkitScriptLanguageFormatThird
}
rectangle "==BEScript 内部格式\\n\\n约束文本、AST 和 TS 转换的保真行为；不承担 Host 生命周期。" <<SpecificationsBescript>> as SpecificationsBescript

ToolkitWorkspaceDeliveryPresentationTs .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatThird : <color:#8D8D8D>官方 TS 解析打印合同
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>交付同次源快照与派生纠偏路径，汇总实际发布错误
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTs : <color:#8D8D8D>装配并共享零件视图生成和反向转换
ToolkitScriptLanguageFormatThird .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitWorkspaceDeliveryPresentationTs .[#8D8D8D,thickness=2].> SpecificationsBescript
@enduml
`;case`script_modules`:return`@startuml
title "脚本 · 格式、语义和执行"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLint>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageExecution>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitSdk_registry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormat>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitProjectLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitWorkspaceDeliveryPresentationTs>> as ToolkitWorkspaceDeliveryPresentationTs
  rectangle "==诊断业务\\n\\n从 Host 启动到关闭持续消费工程刷新，独立于打开文档和调用请求。诊断层持有最近一批完整诊断及增量 TypeScript 编译程序，并复用工作区静态资源服务持有的固定 Canvas 文字测量会话。read_lint 读取同一批结果；同一工作区文件代每项诊断计算一次，已有更新时等待该批收敛。" <<ToolkitWorkspaceDeliveryInspectionDiagnostics>> as ToolkitWorkspaceDeliveryInspectionDiagnostics
}
rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitScriptSemantic>> as ToolkitScriptSemantic
  rectangle "==脚本静态检查纯计算\\n\\n消费同次结构化输入；ScriptLint 按方法绑定检查 LocalAst 与完整 Context，CallGraphLint 每次对完整分析执行一次跨方法检查，共用具名诊断合同。规则不读取工程、不重新解析或构建调用图、不持有诊断状态。" <<ToolkitScriptLint>> as ToolkitScriptLint
  rectangle "纯符号表与调用图" <<ToolkitScriptAnalysis>> as ToolkitScriptAnalysis {
    skinparam RectangleBorderColor<<ToolkitScriptAnalysis>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScriptAnalysis>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScriptAnalysis>> dashed

    rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitScriptAnalysisLogic>> as ToolkitScriptAnalysisLogic
  }
  rectangle "脚本语言" <<ToolkitScriptLanguage>> as ToolkitScriptLanguage {
    skinparam RectangleBorderColor<<ToolkitScriptLanguage>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScriptLanguage>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScriptLanguage>> dashed

    rectangle "==离线脚本求值与变量状态\\n\\n消费零件 TS 视图，按声明构建本次执行的全局状态并断言结果。SDK 模拟按 VarFunc 与 GlobalFunc 命名空间及属主组织，覆盖 SDK 注册的数值、字符串、Vector3、曲线、日期、容器和 UI 调用。Number 保留 Float 或 Long 的实际类型，Struct 引用式读取绑定与 delay 明确不受离线模拟支持。" <<ToolkitScriptLanguageExecution>> as ToolkitScriptLanguageExecution
    rectangle "==脚本格式与三层转换\\n\\n第一层解析文本为局部 AST，第二层消费显式零件上下文，第三层由官方 TypeScript 解析和打印。转换只使用调用方交付的数据。" <<ToolkitScriptLanguageFormat>> as ToolkitScriptLanguageFormat
  }
}
rectangle "==Registry SDK 模块\\n\\nRegistry 导出带字面量类型的 SDK 源码，开发与正式包导入同一静态对象。" <<ToolkitSdk_registry>> as ToolkitSdk_registry
rectangle "工程格式纯计算模块" <<ToolkitProject>> as ToolkitProject {
  skinparam RectangleBorderColor<<ToolkitProject>> #3b82f6
  skinparam RectangleFontColor<<ToolkitProject>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitProject>> dashed

  rectangle "==工程设置、路径、GUID 与权威逻辑实体\\n\\n解析工程设置、路径、GUID 与逻辑实体合同；定义 Toolkit 派生区的相对路径及归属。CarrierIndex 唯一解析载体索引树，CarrierStructure 唯一编解码有序逻辑结构，CreateCarrier 与 UpdateCarrierStructure 生成原生结构输出。输入由调用方提供，不读取工程。" <<ToolkitProjectLogic>> as ToolkitProjectLogic
}

ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitSdk_registry : <color:#8D8D8D>从 Registry 静态签名装配平台语义
ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitProjectLogic : <color:#8D8D8D>工程逻辑快照合同
ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>符号表与调用图
ToolkitScriptAnalysisLogic .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitScriptLint .[#8D8D8D,thickness=2].> ToolkitProjectLogic : <color:#8D8D8D>确认地图动态调用的载体和零件身份
ToolkitScriptLint .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>分析结果
ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormat : <color:#8D8D8D>[...]
ToolkitScriptAnalysisLogic .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormat
ToolkitScriptLint .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormat : <color:#8D8D8D>[...]
ToolkitScriptLanguageFormat .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitScriptLanguageExecution .[#8D8D8D,thickness=2].> ToolkitSdk_registry : <color:#8D8D8D>mock 登记对应 Registry 的原始签名
ToolkitScriptLanguageExecution .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormat : <color:#8D8D8D>[...]
ToolkitWorkspaceDeliveryPresentationTs .[#8D8D8D,thickness=2].> ToolkitProjectLogic : <color:#8D8D8D>校验视图工程相对路径
ToolkitWorkspaceDeliveryPresentationTs .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormat : <color:#8D8D8D>[...]
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitProjectLogic : <color:#8D8D8D>关联诊断所属零件
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptSemantic : <color:#8D8D8D>读取已装配的零件上下文
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptLint : <color:#8D8D8D>调用纯检查，诊断状态归 Diagnostics
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormat : <color:#8D8D8D>[...]
@enduml
`;case`bescript_pipeline`:return`@startuml
title "脚本 · 三层转换"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitScriptLanguageFormatFirst>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTs>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitScriptLanguageFormatThird>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatSecond>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatDevice_context>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam rectangle<<ToolkitScriptLanguageFormatLocal_ast>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam rectangle<<ToolkitScriptLanguageFormatCode_file>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam rectangle<<ToolkitScriptLanguageFormatVocabulary>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
rectangle "==BEScript 文本与局部 AST 转换\\n\\nIssue 45 的实现归属：唯一正文词法、控制结构、调用与反向序列化入口；依赖文本合同和局部 AST，不依赖 Host" <<ToolkitScriptLanguageFormatFirst>> as ToolkitScriptLanguageFormatFirst
rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitWorkspaceDeliveryPresentationTs>> as ToolkitWorkspaceDeliveryPresentationTs
rectangle "==第四、五阶段：标准 TS AST 与官方打印\\n\\nTsSyntax 局部调整扩展 TS AST 得到官方 AST，不缓存中间树，独占注释解释。官方 parser、factory、printer 直接处理完整 AST；生成时以同一次 DTO 和打印文本交付来源与位置。写回只解析编辑文本，并按原视图已交付的范围移动来源引用。" <<ToolkitScriptLanguageFormatThird>> as ToolkitScriptLanguageFormatThird
rectangle "==第三阶段：Context 与扩展 TS AST\\n\\nDeviceTsConverter 只在零件 Context 和扩展 TS AST（TsViewAst）之间转换。写回显式接收原 Context 和 basis。树内节点表达禁用语法。调用由唯一压缩表或目标签名确定，常量映射消费已生成的内联 Canvas TSX 片段。扩展树不缓存。" <<ToolkitScriptLanguageFormatSecond>> as ToolkitScriptLanguageFormatSecond
rectangle "==全局变量、零件元数据与零件上下文\\n\\n承载调用方提供的变量、元数据和脚本关联；不现场查询工程。" <<ToolkitScriptLanguageFormatDevice_context>> as ToolkitScriptLanguageFormatDevice_context
rectangle "==局部 AST\\n\\n承载局部脚本语句与源码布局；不保存跨工程身份或进程缓存。" <<ToolkitScriptLanguageFormatLocal_ast>> as ToolkitScriptLanguageFormatLocal_ast
rectangle "==.code 文件\\n\\n解析文件版本、头部与原始正文；正文语义交由第一层转换。" <<ToolkitScriptLanguageFormatCode_file>> as ToolkitScriptLanguageFormatCode_file
rectangle "==类型与转义\\n\\n定义 BEScript 词汇类型与有限转义；不解析控制结构或读取工程。" <<ToolkitScriptLanguageFormatVocabulary>> as ToolkitScriptLanguageFormatVocabulary

ToolkitScriptLanguageFormatCode_file .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatCode_file
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatDevice_context .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatDevice_context .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatFirst .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatCode_file
ToolkitScriptLanguageFormatFirst .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatFirst .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatSecond .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatDevice_context
ToolkitScriptLanguageFormatThird .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatSecond : <color:#8D8D8D>读取方法绑定与语句来源投影
ToolkitWorkspaceDeliveryPresentationTs .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatDevice_context
ToolkitWorkspaceDeliveryPresentationTs .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatSecond : <color:#8D8D8D>复用纯 TS 语义映射
ToolkitWorkspaceDeliveryPresentationTs .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatThird : <color:#8D8D8D>官方 TS 解析打印合同
@enduml
`;case`script_execution_modules`:return`@startuml
title "脚本 · 工作区离线测试"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicGame_tests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageExecution>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==游戏脚本测试执行\\n\\n由 Host 执行保留区用例并交付断言和位置。" <<ToolkitWorkspaceHostCompositionLogicGame_tests>> as ToolkitWorkspaceHostCompositionLogicGame_tests
rectangle "==离线脚本求值与变量状态\\n\\n消费零件 TS 视图，按声明构建本次执行的全局状态并断言结果。SDK 模拟按 VarFunc 与 GlobalFunc 命名空间及属主组织，覆盖 SDK 注册的数值、字符串、Vector3、曲线、日期、容器和 UI 调用。Number 保留 Float 或 Long 的实际类型，Struct 引用式读取绑定与 delay 明确不受离线模拟支持。" <<ToolkitScriptLanguageExecution>> as ToolkitScriptLanguageExecution
rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
  skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

  rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
}
rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
  skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

  rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
}

ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
@enduml
`;case`sdk_registry_modules`:return`@startuml
title "平台签名 · Registry 到运行时"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolsCli>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitSdk_registry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "自举检查工具" <<Tools>> as Tools {
  skinparam RectangleBorderColor<<Tools>> #3b82f6
  skinparam RectangleFontColor<<Tools>> #3b82f6
  skinparam RectangleBorderStyle<<Tools>> dashed

  rectangle "==CLI 与进程边界\\n\\n装配项目检查、格式修复、需求图检视、GitNexus 开发分析和 Node 产物打包。内部 CLI 在 Node 进程内装载 TypeScript，通过 esbuild Node API 打包，GitNexus 只从本地开发依赖按白名单转发，后台进程隐藏窗口并交还输出和退出状态。语法排版由 Prettier 与 LikeC4 执行，文件编码及换行由共享文本策略决定。" <<ToolsCli>> as ToolsCli
}
rectangle "QuillKit" <<Toolkit>> as Toolkit {
  skinparam RectangleBorderColor<<Toolkit>> #3b82f6
  skinparam RectangleFontColor<<Toolkit>> #3b82f6
  skinparam RectangleBorderStyle<<Toolkit>> dashed

  rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
    skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScript>> dashed

    rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitScriptSemantic>> as ToolkitScriptSemantic
  }
  rectangle "==Registry SDK 模块\\n\\nRegistry 导出带字面量类型的 SDK 源码，开发与正式包导入同一静态对象。" <<ToolkitSdk_registry>> as ToolkitSdk_registry
}

ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitSdk_registry : <color:#8D8D8D>从 Registry 静态签名装配平台语义
ToolsCli .[#8D8D8D,thickness=2].> ToolkitSdk_registry : <color:#8D8D8D>读取原始签名以检查 mock 布局
ToolsCli .[#8D8D8D,thickness=2].> ToolkitScriptSemantic : <color:#8D8D8D>校验仓库内的静态 SDK
@enduml
`;case`toolkit_modules`:return`@startuml
title "Toolkit 模块与依赖方向"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspace>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScript>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitAssets>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitSdk_registry>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam rectangle<<ToolkitProject>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitCanvas>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitFoundation>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
rectangle "==工作区运行\\n\\n管理工作区的启动、状态、交付和受限计算，关闭时释放作用域内服务。" <<ToolkitWorkspace>> as ToolkitWorkspace
rectangle "==脚本\\n\\n负责 BEScript 格式、TypeScript 视图转换、分析、诊断和离线执行。" <<ToolkitScript>> as ToolkitScript
rectangle "==资产\\n\\n负责生成、候选处理和交付，工程提交由工作区控制。" <<ToolkitAssets>> as ToolkitAssets
rectangle "==Registry SDK 模块\\n\\nRegistry 导出带字面量类型的 SDK 源码，开发与正式包导入同一静态对象。" <<ToolkitSdk_registry>> as ToolkitSdk_registry
rectangle "==工程格式纯计算模块\\n\\n提供工程格式数据合同和纯计算；不持有 IO、Host 或实体运行状态。" <<ToolkitProject>> as ToolkitProject
rectangle "==Canvas\\n\\n负责 Canvas 文件与视图格式转换、布局和绘制。" <<ToolkitCanvas>> as ToolkitCanvas
rectangle "==基础能力\\n\\n提供结构化异常和通用文本、Hjson 与 TypeScript 语法规则。" <<ToolkitFoundation>> as ToolkitFoundation

ToolkitWorkspace .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitWorkspace .[#8D8D8D,thickness=2].> ToolkitCanvas : <color:#8D8D8D>[...]
ToolkitScript .[#8D8D8D,thickness=2].> ToolkitCanvas : <color:#8D8D8D>[...]
ToolkitWorkspace .[#8D8D8D,thickness=2].> ToolkitAssets : <color:#8D8D8D>[...]
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitCanvas : <color:#8D8D8D>[...]
ToolkitWorkspace .[#8D8D8D,thickness=2].> ToolkitProject : <color:#8D8D8D>[...]
ToolkitScript .[#8D8D8D,thickness=2].> ToolkitProject : <color:#8D8D8D>[...]
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitProject : <color:#8D8D8D>[...]
ToolkitProject .[#8D8D8D,thickness=2].> ToolkitCanvas : <color:#8D8D8D>图片切片数值合同
ToolkitWorkspace .[#8D8D8D,thickness=2].> ToolkitFoundation : <color:#8D8D8D>[...]
ToolkitScript .[#8D8D8D,thickness=2].> ToolkitFoundation : <color:#8D8D8D>[...]
ToolkitCanvas .[#8D8D8D,thickness=2].> ToolkitFoundation : <color:#8D8D8D>[...]
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitFoundation : <color:#8D8D8D>编码和读取资产定义文件
ToolkitProject .[#8D8D8D,thickness=2].> ToolkitFoundation : <color:#8D8D8D>[...]
ToolkitWorkspace .[#8D8D8D,thickness=2].> ToolkitSdk_registry : <color:#8D8D8D>使用静态 SDK 类型定义构造独立样本
ToolkitScript .[#8D8D8D,thickness=2].> ToolkitSdk_registry : <color:#8D8D8D>[...]
@enduml
`;case`runtime_support_layer`:return`@startuml
title "共享运行能力 · 计算与观测"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceComputeCompute>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceComputePerformance>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n构造器注入工作区共享的 CanvasConversion，由同一 Canvas 节点树构建 TSX 并导入字段声明，关联视图相对路径。反向保留原实体身份、来源和包含图片元数据的完整基准，切片修改交给变更计划。Views 调度交付与持久化，PNG 由共享渲染交付。" <<ToolkitWorkspaceDeliveryPresentationTsx>> as ToolkitWorkspaceDeliveryPresentationTsx
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==Canvas 与 TSX 片段双向转换\\n\\nCanvas 实体、Base64 与 Hjson 和 TSX 六向互转。在零件 Context 就绪后生成内联与独立 Canvas 的 TSX 片段，结果交给视图流水线按文件代持有。实体携带同代图片切片元数据，在格式转换后投影到视图。" <<ToolkitWorkspaceDeliveryPresentationCanvas>> as ToolkitWorkspaceDeliveryPresentationCanvas
rectangle "==工作区 CPU 计算池\\n\\n工作区按前驱就绪关系调度流水线，等待依赖时释放执行资源。p-queue 统一管理 CPU 和分类并发、排队取消。通用 Piscina 线程复用转换算法，绘制线程复用 CanvasKit 实例。" <<ToolkitWorkspaceComputeCompute>> as ToolkitWorkspaceComputeCompute
rectangle "==运行时性能观测\\n\\n调用与启动各自拥有计时上下文；采集单调耗时和有界阶段计数，交付给现有日志与调用终态。" <<ToolkitWorkspaceComputePerformance>> as ToolkitWorkspaceComputePerformance

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceComputeCompute : <color:#8D8D8D>在同一工作区 Scope 建立和销毁有界 CPU 池
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceComputePerformance
ToolkitWorkspaceComputeCompute .[#8D8D8D,thickness=2].> ToolkitWorkspaceComputePerformance
ToolkitWorkspaceDeliveryPresentationCanvas .[#8D8D8D,thickness=2].> ToolkitWorkspaceComputeCompute : <color:#8D8D8D>提交 Canvas 格式转换与显式切片投影
ToolkitWorkspaceDeliveryPresentationTsx .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationCanvas : <color:#8D8D8D>共享同代节点转换和 TSX 片段
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>交付同次源快照与派生纠偏路径，汇总实际发布错误
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceComputeCompute : <color:#8D8D8D>按资源预算并发转换和绘制，单项完成后交给派生文件发布
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceComputePerformance
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTsx : <color:#8D8D8D>装配并共享独立 Canvas TSX 生成和反向转换
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>Host 主动重读实体；WorkspaceServices 读取状态
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceComputePerformance
@enduml
`;case`change_plan`:return`@startuml
title "04a · 变更计划纯计算（设计）"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAnalysis>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatDevice_context>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLanguageFormatLocal_ast>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitProjectLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasFormatsLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitWorkspaceDeliveryAuthoringChange_plan>> as ToolkitWorkspaceDeliveryAuthoringChange_plan
}
rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==纯符号表与调用图\\n\\n基于实体快照、第一层 LocalAst 和显式平台语义生成零件方法符号表和调用图；平台输入由同一 SDK 文档提供，不消费第二层 Context 或转换依据" <<ToolkitScriptAnalysis>> as ToolkitScriptAnalysis
  rectangle "脚本语言" <<ToolkitScriptLanguage>> as ToolkitScriptLanguage {
    skinparam RectangleBorderColor<<ToolkitScriptLanguage>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScriptLanguage>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScriptLanguage>> dashed

    rectangle "脚本格式与三层转换" <<ToolkitScriptLanguageFormat>> as ToolkitScriptLanguageFormat {
      skinparam RectangleBorderColor<<ToolkitScriptLanguageFormat>> #3b82f6
      skinparam RectangleFontColor<<ToolkitScriptLanguageFormat>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitScriptLanguageFormat>> dashed

      rectangle "==全局变量、零件元数据与零件上下文\\n\\n承载调用方提供的变量、元数据和脚本关联；不现场查询工程。" <<ToolkitScriptLanguageFormatDevice_context>> as ToolkitScriptLanguageFormatDevice_context
      rectangle "==局部 AST\\n\\n承载局部脚本语句与源码布局；不保存跨工程身份或进程缓存。" <<ToolkitScriptLanguageFormatLocal_ast>> as ToolkitScriptLanguageFormatLocal_ast
    }
  }
}
rectangle "工程格式纯计算模块" <<ToolkitProject>> as ToolkitProject {
  skinparam RectangleBorderColor<<ToolkitProject>> #3b82f6
  skinparam RectangleFontColor<<ToolkitProject>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitProject>> dashed

  rectangle "==工程设置、路径、GUID 与权威逻辑实体\\n\\n解析工程设置、路径、GUID 与逻辑实体合同；定义 Toolkit 派生区的相对路径及归属。CarrierIndex 唯一解析载体索引树，CarrierStructure 唯一编解码有序逻辑结构，CreateCarrier 与 UpdateCarrierStructure 生成原生结构输出。输入由调用方提供，不读取工程。" <<ToolkitProjectLogic>> as ToolkitProjectLogic
}
rectangle "Canvas" <<ToolkitCanvas>> as ToolkitCanvas {
  skinparam RectangleBorderColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleFontColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitCanvas>> dashed

  rectangle "==四向格式转换\\n\\n以 Canvas 节点为中心的纯计算。Base64 是原版旧数据兼容格式。" <<ToolkitCanvasFormatsLogic>> as ToolkitCanvasFormatsLogic
}

ToolkitWorkspaceDeliveryAuthoringChange_plan .[#8D8D8D,thickness=2].> ToolkitProjectLogic : <color:#8D8D8D>复用实体快照与统一操作合同
ToolkitWorkspaceDeliveryAuthoringChange_plan .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast : <color:#8D8D8D>按语义修改变量、脚本及 Canvas 调用
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitWorkspaceDeliveryAuthoringChange_plan .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatDevice_context : <color:#8D8D8D>复用有序脚本清单的格式读取
ToolkitScriptLanguageFormatDevice_context .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitScriptLanguageFormatDevice_context .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitWorkspaceDeliveryAuthoringChange_plan .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>复用 Canvas 二进制与内联转换
ToolkitProjectLogic .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>图片切片数值合同
ToolkitScriptLanguageFormatLocal_ast .[#8D8D8D,thickness=2].> ToolkitCanvasFormatsLogic : <color:#8D8D8D>共享内联文本标记
ToolkitWorkspaceDeliveryAuthoringChange_plan .[#8D8D8D,thickness=2].> ToolkitScriptAnalysis : <color:#8D8D8D>只读符号表与调用图
ToolkitScriptAnalysis .[#8D8D8D,thickness=2].> ToolkitProjectLogic
ToolkitScriptAnalysis .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptAnalysis .[#8D8D8D,thickness=2].> ToolkitScriptLanguageFormatDevice_context
@enduml
`;case`delivery_layer`:return`@startuml
title "工作区交付 · 读、改、预览"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationLanguage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationArtifacts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationReferences>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam database<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #428a4f
  FontColor #f8fafc
  BorderColor #2d5d39
}
skinparam rectangle<<ToolkitWorkspaceDeliveryStaticResources>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
rectangle "视图与语言呈现" <<ToolkitWorkspaceDeliveryPresentation>> as ToolkitWorkspaceDeliveryPresentation {
  skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryPresentation>> #0284c7
  skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryPresentation>> #0284c7
  skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryPresentation>> dashed

  rectangle "==语言查询业务\\n\\n输入工程相对文档标识、文本版本、完整基准与取消信号，按查询种类接收位置或文档范围；读取同次实体、分析和诊断，交付定义、引用、悬停、诊断、文档链接、符号及语义 token。文档来源与方法绑定分别确定；共享源码查询保留全部实际引用作用域，零件视图使用对应绑定。结果携带文档版本和实际依赖，源定位与生成视图坐标按真实映射交付；LSP 接入层只转换标准消息。实体层拥有工程状态，查询结果不产生第二状态树。" <<ToolkitWorkspaceDeliveryPresentationLanguage>> as ToolkitWorkspaceDeliveryPresentationLanguage
  rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
  rectangle "==Canvas 视图产物\\n\\n声明 Canvas TSX 和首帧，读取调用方注入的来源与渲染能力，声明由视图服务按代持有，首帧交给工作区渲染服务。" <<ToolkitWorkspaceDeliveryPresentationArtifacts>> as ToolkitWorkspaceDeliveryPresentationArtifacts
  rectangle "==脚本和工具参考\\n\\n生成固定 SDK 声明、Canvas 节点类型与 CanvasRenderer 参考，并生成随工程文件代更新的脚本仓库、工程公开逻辑及工程实体视图。固定支持正文由工作区静态资源服务持有，实体相关内容沿用工程文件代动态生成。" <<ToolkitWorkspaceDeliveryPresentationReferences>> as ToolkitWorkspaceDeliveryPresentationReferences
}
rectangle "编辑与变更准备" <<ToolkitWorkspaceDeliveryAuthoring>> as ToolkitWorkspaceDeliveryAuthoring {
  skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryAuthoring>> #0284c7
  skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryAuthoring>> #0284c7
  skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryAuthoring>> dashed

  rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing
  rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitWorkspaceDeliveryAuthoringChange_plan>> as ToolkitWorkspaceDeliveryAuthoringChange_plan
}
rectangle "诊断与预览" <<ToolkitWorkspaceDeliveryInspection>> as ToolkitWorkspaceDeliveryInspection {
  skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryInspection>> #0284c7
  skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryInspection>> #0284c7
  skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryInspection>> dashed

  rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview
  rectangle "==诊断业务\\n\\n从 Host 启动到关闭持续消费工程刷新，独立于打开文档和调用请求。诊断层持有最近一批完整诊断及增量 TypeScript 编译程序，并复用工作区静态资源服务持有的固定 Canvas 文字测量会话。read_lint 读取同一批结果；同一工作区文件代每项诊断计算一次，已有更新时等待该批收敛。" <<ToolkitWorkspaceDeliveryInspectionDiagnostics>> as ToolkitWorkspaceDeliveryInspectionDiagnostics
}
database "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==工作区静态资源服务\\n\\n工作区 Scope 持有发行字体、CPU 后端、固定 SDK 声明、Canvas 节点类型、CanvasRenderer 参考、编译配置及复用的 Canvas 文字测量会话。固定支持正文在工作区生命周期内装配一次；工程文件相关正文由视图和诊断按已发布文件代生成。" <<ToolkitWorkspaceDeliveryStaticResources>> as ToolkitWorkspaceDeliveryStaticResources

ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationArtifacts
ToolkitWorkspaceDeliveryPresentationArtifacts .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationReferences
ToolkitWorkspaceDeliveryPresentationArtifacts .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationReferences
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>编辑候选经唯一实体入口提交
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringChange_plan : <color:#8D8D8D>交付同次快照、分析及读取基准，取得统一实体操作
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG
ToolkitWorkspaceDeliveryPresentationArtifacts .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>预览只读实体资源
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryStaticResources : <color:#8D8D8D>复用工作区固定参考正文
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>诊断主动读取实体快照
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryStaticResources : <color:#8D8D8D>复用工作区静态字体与 Canvas 文字测量会话
ToolkitWorkspaceDeliveryPresentationLanguage .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>按发布路径读取交付的 TS 视图身份、基准和坐标
ToolkitWorkspaceDeliveryPresentationLanguage .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionDiagnostics : <color:#8D8D8D>用本次查询已校验的快照计算诊断
@enduml
`;case`frontend_canvas_display`:return`@startuml
title "Canvas 预览从打开到关闭"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<FrontendPlugin>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreviewDisplays>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRender>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendUi>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==VS Code 宿主与工作区接入\\n\\n绑定原生配置、webview 与同一 Host 生命周期；组件经具名入口获取和关闭，调用方以 try/finally 持有资源；组件按具名业务入口接受 AbortSignal，组件与 Host 的取消信号合并到当前请求。Canvas 预览订阅 Host 的具名快照，Webview 使用同一渲染引擎持续播放。" <<FrontendPlugin>> as FrontendPlugin
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==进程内展示订阅\\n\\n唯一登记面板，持有展示请求、有效内容指纹和容量为一的待消费结果。按同代发布结果刷新，源删除或面板关闭时释放订阅。首次渲染、登记和刷新由工作区展示队列协调。" <<ToolkitWorkspaceDeliveryInspectionPreviewDisplays>> as ToolkitWorkspaceDeliveryInspectionPreviewDisplays
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<ToolkitCanvasRender>> as ToolkitCanvasRender
rectangle "==侧栏主页与调用记录页面\\n\\n侧栏消费扩展宿主快照，展示配置卡、版本卡、实际启动阶段与用时、可计数进度、会话和分类工具。切换侧栏保留页面上下文。调用记录在独立页面展示，并提供展开、复制和清空。Canvas 页消费快照，在可见时运行共享的持续绘制会话。" <<FrontendUi>> as FrontendUi

FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>openPreview：源实体 ID、视口、可选旧指纹
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreviewDisplays : <color:#8D8D8D>创建工作区订阅，返回 take / close
ToolkitWorkspaceDeliveryInspectionPreviewDisplays .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>读取具名 TSX 与来源基准
ToolkitWorkspaceDeliveryInspectionPreviewDisplays .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>取得本次渲染所用的逻辑快照
ToolkitWorkspaceDeliveryInspectionPreviewDisplays .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>指纹变化时用文档、资源与字体绘制首帧
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreviewDisplays : <color:#8D8D8D>take：取得首帧、节点几何与可选播放数据
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendUi : <color:#8D8D8D>交付同次快照，展示 PNG 与节点树
FrontendUi .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>有播放数据时创建会话，按页面时钟绘制
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreviewDisplays : <color:#8D8D8D>源或素材变化时刷新受影响的订阅
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreviewDisplays : <color:#8D8D8D>面板关闭时 close，释放订阅
FrontendUi .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>替换或关闭页面时释放本地会话
@enduml
`;case`initial_read`:return`@startuml
title "打开工作区并发布第一批视图"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitScriptSemantic>> as ToolkitScriptSemantic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitWorkspaceDeliveryPresentationTs>> as ToolkitWorkspaceDeliveryPresentationTs
rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n构造器注入工作区共享的 CanvasConversion，由同一 Canvas 节点树构建 TSX 并导入字段声明，关联视图相对路径。反向保留原实体身份、来源和包含图片元数据的完整基准，切片修改交给变更计划。Views 调度交付与持久化，PNG 由共享渲染交付。" <<ToolkitWorkspaceDeliveryPresentationTsx>> as ToolkitWorkspaceDeliveryPresentationTsx
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>建立监听并等待 ready；期间实际变化保持登记
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>首次完整装配与确定读取基准；后续批次复用同一实体服务按变化目录重读
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitScriptSemantic : <color:#8D8D8D>按快照装配完整 Context 与转换依据
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>以同次快照建立整个 temp/quillkit 区域的期望声明
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>两种模式从同一文件代取得视图声明和来源
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTs : <color:#8D8D8D>按声明生成零件视图
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTsx : <color:#8D8D8D>按声明生成 Canvas 视图
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>按声明生成 Canvas 首帧 PNG
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>files 经同一个交付批次执行写入与删除
@enduml
`;case`diagnostics_read`:return`@startuml
title "02j · 主动诊断"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLint>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==诊断业务\\n\\n从 Host 启动到关闭持续消费工程刷新，独立于打开文档和调用请求。诊断层持有最近一批完整诊断及增量 TypeScript 编译程序，并复用工作区静态资源服务持有的固定 Canvas 文字测量会话。read_lint 读取同一批结果；同一工作区文件代每项诊断计算一次，已有更新时等待该批收敛。" <<ToolkitWorkspaceDeliveryInspectionDiagnostics>> as ToolkitWorkspaceDeliveryInspectionDiagnostics
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitScriptAnalysisLogic>> as ToolkitScriptAnalysisLogic
rectangle "==脚本静态检查纯计算\\n\\n消费同次结构化输入；ScriptLint 按方法绑定检查 LocalAst 与完整 Context，CallGraphLint 每次对完整分析执行一次跨方法检查，共用具名诊断合同。规则不读取工程、不重新解析或构建调用图、不持有诊断状态。" <<ToolkitScriptLint>> as ToolkitScriptLint

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionDiagnostics : <color:#8D8D8D>inspect：明确基准与请求
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>主动读取确定快照
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>复用同次实体读取已计算的符号与调用关系
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptLint : <color:#8D8D8D>按绑定执行 ScriptLint，再对同一完整图执行一次 CallGraphLint；交付具名诊断
@enduml
`;case`preview_read`:return`@startuml
title "02k · 具名视图到进程内 PNG"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRender>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<ToolkitCanvasRender>> as ToolkitCanvasRender

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>读取具名 TSX 视图
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>交付结构化 Canvas 与明确渲染输入
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>按实际基准读取资源
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>进程内 CPU 渲染并返回 PNG 与诊断
@enduml
`;case`source_refresh`:return`@startuml
title "工程文件变化后刷新视图"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitWorkspaceDeliveryPresentationTs>> as ToolkitWorkspaceDeliveryPresentationTs
rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n构造器注入工作区共享的 CanvasConversion，由同一 Canvas 节点树构建 TSX 并导入字段声明，关联视图相对路径。反向保留原实体身份、来源和包含图片元数据的完整基准，切片修改交给变更计划。Views 调度交付与持久化，PNG 由共享渲染交付。" <<ToolkitWorkspaceDeliveryPresentationTsx>> as ToolkitWorkspaceDeliveryPresentationTsx
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>take：取得精确变化路径
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>批次刷新：单次许可内分类、重读并取得同次完整语义基准，交付派生路径及更新删除标识
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>交付同次源快照、实际派生范围
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>读取统一声明包含的来源与实际产物
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTs : <color:#8D8D8D>按声明重算零件视图
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTsx : <color:#8D8D8D>按声明重算 Canvas 视图
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>按声明重算 Canvas 首帧 PNG
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>交付整个 temp/quillkit 区域的写入和删除，完成后切换可读批次
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>按实际影响刷新已打开的展示；memory 仅按展示请求生成视图
@enduml
`;case`commit_refresh`:return`@startuml
title "编辑候选校验、提交与刷新"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditing : <color:#8D8D8D>提交候选身份与原读取基准
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>调用 Host 注入的校验能力，取得 Canvas 素材读取基准
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>commit：校验读取基准并提交内部变更
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>实际 IO；成功或失败均重读磁盘事实
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditing : <color:#8D8D8D>交付同次实际重读结果及写入或重读错误
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>交付实际变化与错误；重读失败时不生成变化集合
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>重读成功时按实际变化刷新，包括写入失败或请求中断后的收尾
@enduml
`;case`refactor_prepare`:return`@startuml
title "02l · 快速重构意图到统一候选（设计）"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitWorkspaceDeliveryAuthoringChange_plan>> as ToolkitWorkspaceDeliveryAuthoringChange_plan
rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitScriptAnalysisLogic>> as ToolkitScriptAnalysisLogic

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditing : <color:#8D8D8D>refactor：目标与原读取基准
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>读取目标、关联实体与完整语义基准
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringChange_plan : <color:#8D8D8D>同次快照、分析与 RefactorChangePlanRequest
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>物化内部变更，按签发身份从候选及实际依赖准备语义输入，零写入
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>分析候选语义并校验受影响绑定，提交复用 commit
@enduml
`;case`workspace_close`:return`@startuml
title "关闭工作区并释放资源"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreviewDisplays>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
rectangle "==进程内展示订阅\\n\\n唯一登记面板，持有展示请求、有效内容指纹和容量为一的待消费结果。按同代发布结果刷新，源删除或面板关闭时释放订阅。首次渲染、登记和刷新由工作区展示队列协调。" <<ToolkitWorkspaceDeliveryInspectionPreviewDisplays>> as ToolkitWorkspaceDeliveryInspectionPreviewDisplays
rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 的 AbortSignal，关闭释放记录。" <<ToolkitWorkspaceHostCompositionInvocations>> as ToolkitWorkspaceHostCompositionInvocations
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreviewDisplays : <color:#8D8D8D>随工作区 Scope 关闭预览订阅
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionInvocations : <color:#8D8D8D>结束调用与取消等待
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>释放派生关联与转换资源
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>释放文件派生快照
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>关闭唯一监听与 IO Scope
@enduml
`;case`workspace_lifecycle`:return`@startuml
title "02b · 工作区生命周期与所有权"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicGame_tests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicGame_state_models>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicLifecycle>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicRequests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicComposition>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceScript_sources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogicRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationServiceWriteback>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationServiceRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "Host 调度" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost {
  skinparam RectangleBorderColor<<ToolkitWorkspaceHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceHost>> dashed

  rectangle "工作区 Host" <<ToolkitWorkspaceHostComposition>> as ToolkitWorkspaceHostComposition {
    skinparam RectangleBorderColor<<ToolkitWorkspaceHostComposition>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceHostComposition>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceHostComposition>> dashed

    rectangle "Host 组合根与受控入口" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic {
      skinparam RectangleBorderColor<<ToolkitWorkspaceHostCompositionLogic>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceHostCompositionLogic>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceHostCompositionLogic>> dashed

      rectangle "==游戏脚本测试执行\\n\\n由 Host 执行保留区用例并交付断言和位置。" <<ToolkitWorkspaceHostCompositionLogicGame_tests>> as ToolkitWorkspaceHostCompositionLogicGame_tests
      rectangle "==游戏状态机建模\\n\\n复用现成状态机工具从玩法模型生成事件路径，交给同一脚本测试入口断言可观察结果。" <<ToolkitWorkspaceHostCompositionLogicGame_state_models>> as ToolkitWorkspaceHostCompositionLogicGame_state_models
      rectangle "==唯一工作区生命周期\\n\\nHost.open 建立工作区 Scope 和唯一配置输入；Host.close 取消调用并释放实体、监听和计算池。" <<ToolkitWorkspaceHostCompositionLogicLifecycle>> as ToolkitWorkspaceHostCompositionLogicLifecycle
      rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、确认终态和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitWorkspaceHostCompositionLogicAsset_commands>> as ToolkitWorkspaceHostCompositionLogicAsset_commands
      rectangle "==受控调用入口\\n\\nHost 将请求绑定工作区 Scope，传递调用方取消信号，并把业务结果投影为调用摘要；InvocationRecords 独占调用起止事件和终态分类。" <<ToolkitWorkspaceHostCompositionLogicRequests>> as ToolkitWorkspaceHostCompositionLogicRequests
      rectangle "==服务组合根\\n\\n装配唯一 files 和 watcher，等待监听 ready 后创建实体，再装配视图与业务。视图层提供共用转换实例的发布和反向转换入口；组合根不直接依赖具体转换。所有业务入口通过同一 Host。" <<ToolkitWorkspaceHostCompositionLogicComposition>> as ToolkitWorkspaceHostCompositionLogicComposition
      rectangle "==唯一文件变化主动调度\\n\\n在唯一工作区生命周期消费监听批次，调用实体分类与源重读，先交付 Views 派生批次，再将同次实体事实交给展示订阅和 LanguageQueries 的同代发布引用。源与派生分类归 Entities，两种模式的同代发布归 Views，展示失效归订阅，语言服务每代固定从同一 Context 计算着色，绘制归 Preview/Renderer。监听、编辑提交和资产确认的派生交付按批次许可串行。展示登记、首次读取和展示刷新共用展示许可。更新批次先持有批次许可，再取得展示许可。提交由实体实际重读并交付变化，Host 复用该结果。请求中断后的收尾保留实际变化与错误。生命周期节点负责启动与关闭本循环。" <<ToolkitWorkspaceHostCompositionLogicRefresh>> as ToolkitWorkspaceHostCompositionLogicRefresh
    }
    rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 的 AbortSignal，关闭释放记录。" <<ToolkitWorkspaceHostCompositionInvocations>> as ToolkitWorkspaceHostCompositionInvocations
  }
}
rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
  skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

  rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
  rectangle "第二层：工程实体" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService {
    skinparam RectangleBorderColor<<ToolkitWorkspaceStateEntitiesService>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceStateEntitiesService>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceStateEntitiesService>> dashed

    rectangle "==脚本来源批量读取\\n\\n消费调用方提供的同一逻辑快照，通过实体取得选定的内联脚本和仓库来源，复用同代解析结果及文件节点引用。" <<ToolkitWorkspaceStateEntitiesServiceScript_sources>> as ToolkitWorkspaceStateEntitiesServiceScript_sources
    rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction
    rectangle "==显式重读与基准交付\\n\\n接受 Host 传入的路径批次，在与提交共享的串行许可内比对源修订并发布同次快照及差异。失败直接交付。" <<ToolkitWorkspaceStateEntitiesServiceRefresh>> as ToolkitWorkspaceStateEntitiesServiceRefresh
    rectangle "==文件派生实体快照\\n\\n工程文件是唯一权威；MST 持有文件派生快照和不可变逻辑快照，提供快照替换、读取及 GUID 身份查询。重读、语义装配、完整基准读取与派生文件发布由实体服务编排，不进入状态容器。" <<ToolkitWorkspaceStateEntitiesServiceState>> as ToolkitWorkspaceStateEntitiesServiceState
  }
}
rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
  skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

  rectangle "==视图反向转换入口\\n\\n从同一组正反向转换实例取得写回能力。编辑持有反向接口；视图生成及交付仍归发布入口，反向转换不取得工程写权限。" <<ToolkitWorkspaceDeliveryPresentationServiceWriteback>> as ToolkitWorkspaceDeliveryPresentationServiceWriteback
  rectangle "==唯一派生刷新\\n\\ntemp/quillkit 全树以同次实体快照及发行输入声明目录及产物，声明键是交付和清理共同使用的产物路径。启动、提交、监听与恢复均重建完整期望树，经实体递归对照并交付。files 将 Canvas 首帧、编辑视图和可编译的节点声明一起交付，再切换可读批次。memory 交付同批已计算的只读视图。展示消费本次依赖影响。" <<ToolkitWorkspaceDeliveryPresentationServiceRefresh>> as ToolkitWorkspaceDeliveryPresentationServiceRefresh
}

ToolkitWorkspaceHostCompositionLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicRequests : <color:#8D8D8D>启动预检经同一工作区调用作用域
ToolkitWorkspaceHostCompositionLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicComposition : <color:#8D8D8D>建立与释放同一工作区服务
ToolkitWorkspaceHostCompositionLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicRefresh : <color:#8D8D8D>启动工作区 Scope 内的单一监听消费
ToolkitWorkspaceHostCompositionLogicComposition .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogicRefresh : <color:#8D8D8D>注入同一工作区共享实例
ToolkitWorkspaceHostCompositionLogicRefresh .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceRefresh : <color:#8D8D8D>交付精确变化路径，接收源重读及派生分类结果
ToolkitWorkspaceStateEntitiesServiceRefresh .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceState : <color:#8D8D8D>比较实际重读前后的逻辑实体事实
ToolkitWorkspaceStateEntitiesServiceTransaction .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceState : <color:#8D8D8D>提交收尾重读实际文件并更新快照或错误结果
ToolkitWorkspaceHostCompositionLogicComposition .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationServiceWriteback : <color:#8D8D8D>把单独的反向能力注入 Editing
ToolkitWorkspaceHostCompositionLogicRefresh .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationServiceRefresh : <color:#8D8D8D>按同次源快照与派生路径发布
ToolkitWorkspaceHostCompositionLogicRequests .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionInvocations : <color:#8D8D8D>委托请求登记、取消分类与终态记录
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>Host 装配并单一消费文件变化；工程业务 IO 归实体
@enduml
`;case`read_flow`:return`@startuml
title "02c · 读取、语义、转换与诊断"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationLanguage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptLint>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

    rectangle "视图与语言呈现" <<ToolkitWorkspaceDeliveryPresentation>> as ToolkitWorkspaceDeliveryPresentation {
      skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryPresentation>> dashed

      rectangle "==语言查询业务\\n\\n输入工程相对文档标识、文本版本、完整基准与取消信号，按查询种类接收位置或文档范围；读取同次实体、分析和诊断，交付定义、引用、悬停、诊断、文档链接、符号及语义 token。文档来源与方法绑定分别确定；共享源码查询保留全部实际引用作用域，零件视图使用对应绑定。结果携带文档版本和实际依赖，源定位与生成视图坐标按真实映射交付；LSP 接入层只转换标准消息。实体层拥有工程状态，查询结果不产生第二状态树。" <<ToolkitWorkspaceDeliveryPresentationLanguage>> as ToolkitWorkspaceDeliveryPresentationLanguage
      rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
      rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitWorkspaceDeliveryPresentationTs>> as ToolkitWorkspaceDeliveryPresentationTs
      rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n构造器注入工作区共享的 CanvasConversion，由同一 Canvas 节点树构建 TSX 并导入字段声明，关联视图相对路径。反向保留原实体身份、来源和包含图片元数据的完整基准，切片修改交给变更计划。Views 调度交付与持久化，PNG 由共享渲染交付。" <<ToolkitWorkspaceDeliveryPresentationTsx>> as ToolkitWorkspaceDeliveryPresentationTsx
      rectangle "==Canvas 与 TSX 片段双向转换\\n\\nCanvas 实体、Base64 与 Hjson 和 TSX 六向互转。在零件 Context 就绪后生成内联与独立 Canvas 的 TSX 片段，结果交给视图流水线按文件代持有。实体携带同代图片切片元数据，在格式转换后投影到视图。" <<ToolkitWorkspaceDeliveryPresentationCanvas>> as ToolkitWorkspaceDeliveryPresentationCanvas
    }
    rectangle "诊断与预览" <<ToolkitWorkspaceDeliveryInspection>> as ToolkitWorkspaceDeliveryInspection {
      skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryInspection>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryInspection>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryInspection>> dashed

      rectangle "==诊断业务\\n\\n从 Host 启动到关闭持续消费工程刷新，独立于打开文档和调用请求。诊断层持有最近一批完整诊断及增量 TypeScript 编译程序，并复用工作区静态资源服务持有的固定 Canvas 文字测量会话。read_lint 读取同一批结果；同一工作区文件代每项诊断计算一次，已有更新时等待该批收敛。" <<ToolkitWorkspaceDeliveryInspectionDiagnostics>> as ToolkitWorkspaceDeliveryInspectionDiagnostics
    }
  }
  rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
    skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

    rectangle "工程实体" <<ToolkitWorkspaceStateEntities>> as ToolkitWorkspaceStateEntities {
      skinparam RectangleBorderColor<<ToolkitWorkspaceStateEntities>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceStateEntities>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceStateEntities>> dashed

      rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
    }
    rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
  }
}
rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitScriptSemantic>> as ToolkitScriptSemantic
  rectangle "==脚本静态检查纯计算\\n\\n消费同次结构化输入；ScriptLint 按方法绑定检查 LocalAst 与完整 Context，CallGraphLint 每次对完整分析执行一次跨方法检查，共用具名诊断合同。规则不读取工程、不重新解析或构建调用图、不持有诊断状态。" <<ToolkitScriptLint>> as ToolkitScriptLint
  rectangle "纯符号表与调用图" <<ToolkitScriptAnalysis>> as ToolkitScriptAnalysis {
    skinparam RectangleBorderColor<<ToolkitScriptAnalysis>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScriptAnalysis>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScriptAnalysis>> dashed

    rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitScriptAnalysisLogic>> as ToolkitScriptAnalysisLogic
  }
}

ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitScriptSemantic : <color:#8D8D8D>使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档
ToolkitScriptSemantic .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>符号表与调用图
ToolkitWorkspaceDeliveryPresentationTsx .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationCanvas : <color:#8D8D8D>共享同代节点转换和 TSX 片段
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTs : <color:#8D8D8D>装配并共享零件视图生成和反向转换
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationTsx : <color:#8D8D8D>装配并共享独立 Canvas TSX 生成和反向转换
ToolkitScriptLint .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>分析结果
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>诊断主动读取实体快照
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptSemantic : <color:#8D8D8D>读取已装配的零件上下文
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic
ToolkitWorkspaceDeliveryInspectionDiagnostics .[#8D8D8D,thickness=2].> ToolkitScriptLint : <color:#8D8D8D>调用纯检查，诊断状态归 Diagnostics
ToolkitWorkspaceDeliveryPresentationLanguage .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>读取同次分析的绑定与调用关系
ToolkitWorkspaceDeliveryPresentationLanguage .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>按发布路径读取交付的 TS 视图身份、基准和坐标
ToolkitWorkspaceDeliveryPresentationLanguage .[#8D8D8D,thickness=2].> ToolkitScriptLint : <color:#8D8D8D>保留纯检查诊断及来源
ToolkitWorkspaceDeliveryPresentationLanguage .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionDiagnostics : <color:#8D8D8D>用本次查询已校验的快照计算诊断
@enduml
`;case`write_flow`:return`@startuml
title "02d · 编辑、候选、提交与刷新"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceScript_sources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesServiceState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationServiceWriteback>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationServiceRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

    rectangle "编辑与变更准备" <<ToolkitWorkspaceDeliveryAuthoring>> as ToolkitWorkspaceDeliveryAuthoring {
      skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryAuthoring>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryAuthoring>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryAuthoring>> dashed

      rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing
      rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitWorkspaceDeliveryAuthoringChange_plan>> as ToolkitWorkspaceDeliveryAuthoringChange_plan
    }
    rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitWorkspaceDeliveryPresentationTs>> as ToolkitWorkspaceDeliveryPresentationTs
    rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n构造器注入工作区共享的 CanvasConversion，由同一 Canvas 节点树构建 TSX 并导入字段声明，关联视图相对路径。反向保留原实体身份、来源和包含图片元数据的完整基准，切片修改交给变更计划。Views 调度交付与持久化，PNG 由共享渲染交付。" <<ToolkitWorkspaceDeliveryPresentationTsx>> as ToolkitWorkspaceDeliveryPresentationTsx
    rectangle "==视图反向转换入口\\n\\n从同一组正反向转换实例取得写回能力。编辑持有反向接口；视图生成及交付仍归发布入口，反向转换不取得工程写权限。" <<ToolkitWorkspaceDeliveryPresentationServiceWriteback>> as ToolkitWorkspaceDeliveryPresentationServiceWriteback
    rectangle "==唯一派生刷新\\n\\ntemp/quillkit 全树以同次实体快照及发行输入声明目录及产物，声明键是交付和清理共同使用的产物路径。启动、提交、监听与恢复均重建完整期望树，经实体递归对照并交付。files 将 Canvas 首帧、编辑视图和可编译的节点声明一起交付，再切换可读批次。memory 交付同批已计算的只读视图。展示消费本次依赖影响。" <<ToolkitWorkspaceDeliveryPresentationServiceRefresh>> as ToolkitWorkspaceDeliveryPresentationServiceRefresh
  }
  rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
    skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

    rectangle "工程实体" <<ToolkitWorkspaceStateEntities>> as ToolkitWorkspaceStateEntities {
      skinparam RectangleBorderColor<<ToolkitWorkspaceStateEntities>> #3b82f6
      skinparam RectangleFontColor<<ToolkitWorkspaceStateEntities>> #3b82f6
      skinparam RectangleBorderStyle<<ToolkitWorkspaceStateEntities>> dashed

      rectangle "第二层：工程实体" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService {
        skinparam RectangleBorderColor<<ToolkitWorkspaceStateEntitiesService>> #3b82f6
        skinparam RectangleFontColor<<ToolkitWorkspaceStateEntitiesService>> #3b82f6
        skinparam RectangleBorderStyle<<ToolkitWorkspaceStateEntitiesService>> dashed

        rectangle "==脚本来源批量读取\\n\\n消费调用方提供的同一逻辑快照，通过实体取得选定的内联脚本和仓库来源，复用同代解析结果及文件节点引用。" <<ToolkitWorkspaceStateEntitiesServiceScript_sources>> as ToolkitWorkspaceStateEntitiesServiceScript_sources
        rectangle "==显式重读与基准交付\\n\\n接受 Host 传入的路径批次，在与提交共享的串行许可内比对源修订并发布同次快照及差异。失败直接交付。" <<ToolkitWorkspaceStateEntitiesServiceRefresh>> as ToolkitWorkspaceStateEntitiesServiceRefresh
        rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交。当前代领取写副本，按声明树差异生成依赖图，原生写边界检查目标修订，已启动的操作结束后统一重读。重读失败直接交付错误。" <<ToolkitWorkspaceStateEntitiesServiceTransaction>> as ToolkitWorkspaceStateEntitiesServiceTransaction
        rectangle "==文件派生实体快照\\n\\n工程文件是唯一权威；MST 持有文件派生快照和不可变逻辑快照，提供快照替换、读取及 GUID 身份查询。重读、语义装配、完整基准读取与派生文件发布由实体服务编排，不进入状态容器。" <<ToolkitWorkspaceStateEntitiesServiceState>> as ToolkitWorkspaceStateEntitiesServiceState
      }
    }
    rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
  }
}
rectangle "脚本" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitScriptAnalysisLogic>> as ToolkitScriptAnalysisLogic
}

ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringChange_plan : <color:#8D8D8D>交付同次快照、分析及读取基准，取得统一实体操作
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>核对原始与候选的符号和调用诊断
ToolkitWorkspaceDeliveryAuthoringChange_plan .[#8D8D8D,thickness=2].> ToolkitScriptAnalysisLogic : <color:#8D8D8D>只读符号表与调用图
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceTransaction : <color:#8D8D8D>复用实体提交、重读及工程恢复
ToolkitWorkspaceStateEntitiesServiceRefresh .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceState : <color:#8D8D8D>比较实际重读前后的逻辑实体事实
ToolkitWorkspaceStateEntitiesServiceTransaction .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesServiceState : <color:#8D8D8D>提交收尾重读实际文件并更新快照或错误结果
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
@enduml
`;case`preview_flow`:return`@startuml
title "Canvas 预览组件与源码入口"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<FrontendPlugin>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<FrontendUi>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCanvasRender>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==VS Code 宿主与工作区接入\\n\\n绑定原生配置、webview 与同一 Host 生命周期；组件经具名入口获取和关闭，调用方以 try/finally 持有资源；组件按具名业务入口接受 AbortSignal，组件与 Host 的取消信号合并到当前请求。Canvas 预览订阅 Host 的具名快照，Webview 使用同一渲染引擎持续播放。" <<FrontendPlugin>> as FrontendPlugin
rectangle "==侧栏主页与调用记录页面\\n\\n侧栏消费扩展宿主快照，展示配置卡、版本卡、实际启动阶段与用时、可计数进度、会话和分类工具。切换侧栏保留页面上下文。调用记录在独立页面展示，并提供展开、复制和清空。Canvas 页消费快照，在可见时运行共享的持续绘制会话。" <<FrontendUi>> as FrontendUi
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "Host 调度" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost {
    skinparam RectangleBorderColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceHost>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceHost>> dashed

    rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
  }
  rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

    rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview
  }
  rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
    skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

    rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
  }
}
rectangle "Canvas" <<ToolkitCanvas>> as ToolkitCanvas {
  skinparam RectangleBorderColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleFontColor<<ToolkitCanvas>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitCanvas>> dashed

  rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<ToolkitCanvasRender>> as ToolkitCanvasRender
}

FrontendPlugin .[#8D8D8D,thickness=2].> FrontendUi : <color:#8D8D8D>加载 Webview 并发送展示快照
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>启动会话并通过同一宿主读取发行资源
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>Host 主动重读实体；WorkspaceServices 读取状态
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>消费同一次展示交付并释放订阅
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>组合根装配工作区共享预览
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>预览只读实体资源
FrontendUi .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>播放会话直接绘制到 Canvas，复用同一校验、布局和节点绘制
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitCanvasRender : <color:#8D8D8D>复用唯一渲染引擎
@enduml
`;case`host_layer`:return`@startuml
title "Host 调度 · Scope、请求和计算"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostRelease_inputs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionProviders>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceHostCompositionInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDelivery>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceCompute>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区 Host" <<ToolkitWorkspaceHostComposition>> as ToolkitWorkspaceHostComposition {
  skinparam RectangleBorderColor<<ToolkitWorkspaceHostComposition>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceHostComposition>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceHostComposition>> dashed

  rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
  rectangle "==交付服务注册\\n\\n在唯一 Nest 工作区上下文内注册交付层服务。所有提供者共享文件代、计算池和资源释放栈。" <<ToolkitWorkspaceHostCompositionProviders>> as ToolkitWorkspaceHostCompositionProviders
  rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 的 AbortSignal，关闭释放记录。" <<ToolkitWorkspaceHostCompositionInvocations>> as ToolkitWorkspaceHostCompositionInvocations
}
rectangle "==发行资源装配\\n\\nVS Code 与 Pi 提供各自发行包路径，共用 SDK 和字体加载入口。首帧 Worker 独立加载 WASM。Host 发行输入携带惰性 CPU 后端，交互预览、编辑校验和资产服务首次使用时加载并验证字体。" <<ToolkitWorkspaceHostRelease_inputs>> as ToolkitWorkspaceHostRelease_inputs
rectangle "==工作区交付\\n\\n将同次工程快照转换为视图、诊断与预览。编辑和重构准备带读取基准的候选，经实体事务写入。派生视图按文件代发布，预览渲染结果由工作区持有。" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery
rectangle "==共享运行能力\\n\\n向 Host、交付和工程状态提供受限计算和耗时观测。Host 管理 Scope 与退出，调用方提交计算输入并消费结果。" <<ToolkitWorkspaceCompute>> as ToolkitWorkspaceCompute
rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute : <color:#8D8D8D>在同一工作区 Scope 建立和销毁有界 CPU 池
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionProviders : <color:#8D8D8D>注册交付服务
ToolkitWorkspaceHostCompositionProviders .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute : <color:#8D8D8D>计量文件交付耗时
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionInvocations : <color:#8D8D8D>外部请求登记结果与取消；状态刷新只读取
ToolkitWorkspaceHostCompositionInvocations .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute
ToolkitWorkspaceHostRelease_inputs .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute : <color:#8D8D8D>按宿主发行资源加载 CanvasKit
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>Host 装配并单一消费文件变化；工程业务 IO 归实体
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDelivery : <color:#8D8D8D>[...]
ToolkitWorkspaceHostCompositionProviders .[#8D8D8D,thickness=2].> ToolkitWorkspaceDelivery : <color:#8D8D8D>[...]
ToolkitWorkspaceHostRelease_inputs .[#8D8D8D,thickness=2].> ToolkitWorkspaceDelivery : <color:#8D8D8D>加载 CPU 后端与固定字体
ToolkitWorkspaceDelivery .[#8D8D8D,thickness=2].> ToolkitWorkspaceHostCompositionLogic : <color:#8D8D8D>真实工作区语言服务
ToolkitWorkspaceDelivery .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute : <color:#8D8D8D>[...]
ToolkitWorkspaceDelivery .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>建立真实文件边界
@enduml
`;case`state_layer`:return`@startuml
title "工程状态 · 源文件、基准与事务"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesTransactions>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesSources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceStateEntitiesFormats>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Creat_ai_project>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing
rectangle "工程实体" <<ToolkitWorkspaceStateEntities>> as ToolkitWorkspaceStateEntities {
  skinparam RectangleBorderColor<<ToolkitWorkspaceStateEntities>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceStateEntities>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceStateEntities>> dashed

  rectangle "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
  rectangle "==候选与文件事务\\n\\n实体候选按 Schematics 声明树生成差量，派生交付按同代视图声明生成差量。两者向工作区调度声明目录、移动、伴生文件和清单的依赖，完成后按变更范围回填唯一文件树。" <<ToolkitWorkspaceStateEntitiesTransactions>> as ToolkitWorkspaceStateEntitiesTransactions
  rectangle "==工程来源与读取基准\\n\\n按稳定文件树装配来源、语义和读取基准。文件代只复用解析结果，素材正文从同代树取得。" <<ToolkitWorkspaceStateEntitiesSources>> as ToolkitWorkspaceStateEntitiesSources
  rectangle "==实体格式与派生编码\\n\\n把同次读取基准和已解析内容封装为格式实体，负责原版与派生内容编码。" <<ToolkitWorkspaceStateEntitiesFormats>> as ToolkitWorkspaceStateEntitiesFormats
}
rectangle "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
rectangle "==CreatAI 工程目录\\n\\n用户打开的本地工程。源文件是实体的权威，temp/quillkit 保存 Toolkit 发布的派生视图。" <<Creat_ai_project>> as Creat_ai_project

ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesSources
ToolkitWorkspaceStateEntitiesSources .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesFormats
ToolkitWorkspaceStateEntitiesSources .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesFormats
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesTransactions : <color:#8D8D8D>从暂存变更和实际文件取得语义读取基准
ToolkitWorkspaceStateEntitiesTransactions .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles
ToolkitWorkspaceStateEntitiesTransactions .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesSources
ToolkitWorkspaceStateEntitiesTransactions .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesFormats : <color:#8D8D8D>按路径消费就绪的派生实体
ToolkitWorkspaceStateFiles .[#8D8D8D,thickness=2].> Creat_ai_project : <color:#8D8D8D>监听、读取与写入工程相对路径
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>编辑候选经唯一实体入口提交
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesSources
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesFormats
@enduml
`;case`runtime`:return`@startuml
title "Toolkit 运行分层"
top to bottom direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<McpLogic>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam rectangle<<ToolkitWorkspaceHost>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDelivery>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam database<<ToolkitWorkspaceState>>{
  BackgroundColor #428a4f
  FontColor #f8fafc
  BorderColor #2d5d39
}
skinparam rectangle<<ToolkitWorkspaceCompute>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam database<<Creat_ai_project>>{
  BackgroundColor #428a4f
  FontColor #f8fafc
  BorderColor #2d5d39
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<McpLogic>> as McpLogic
rectangle "工作区运行" <<ToolkitWorkspace>> as ToolkitWorkspace {
  skinparam RectangleBorderColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspace>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspace>> dashed

  rectangle "==Host 调度\\n\\n工作区打开时建立唯一 Scope 和服务组合根，接管文件事件、请求与取消，限制 CPU 工作量，关闭时释放服务和 Worker。" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost
  rectangle "==工作区交付\\n\\n将同次工程快照转换为视图、诊断与预览。编辑和重构准备带读取基准的候选，经实体事务写入。派生视图按文件代发布，预览渲染结果由工作区持有。" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery
  database "==工程状态\\n\\n从 CreatAI 工程文件建立工作区实体快照与读取基准，持有唯一写入事务和提交后重读。文件与实体各自保持原有源码目录。" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState
  rectangle "==共享运行能力\\n\\n向 Host、交付和工程状态提供受限计算和耗时观测。Host 管理 Scope 与退出，调用方提交计算输入并消费结果。" <<ToolkitWorkspaceCompute>> as ToolkitWorkspaceCompute
}
database "==CreatAI 工程目录\\n\\n用户打开的本地工程。源文件是实体的权威，temp/quillkit 保存 Toolkit 发布的派生视图。" <<Creat_ai_project>> as Creat_ai_project

McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceHost
ToolkitWorkspaceHost .[#8D8D8D,thickness=2].> McpLogic : <color:#8D8D8D>实际调用 patch 匹配空壳验证明确失败与顺序输入保真
McpLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDelivery
ToolkitWorkspaceHost .[#8D8D8D,thickness=2].> ToolkitWorkspaceDelivery : <color:#8D8D8D>[...]
ToolkitWorkspaceDelivery .[#8D8D8D,thickness=2].> ToolkitWorkspaceHost : <color:#8D8D8D>真实工作区语言服务
ToolkitWorkspaceHost .[#8D8D8D,thickness=2].> ToolkitWorkspaceState : <color:#8D8D8D>[...]
ToolkitWorkspaceDelivery .[#8D8D8D,thickness=2].> ToolkitWorkspaceState : <color:#8D8D8D>[...]
ToolkitWorkspaceHost .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute : <color:#8D8D8D>[...]
ToolkitWorkspaceDelivery .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute : <color:#8D8D8D>[...]
ToolkitWorkspaceState .[#8D8D8D,thickness=2].> ToolkitWorkspaceCompute : <color:#8D8D8D>执行实体和派生产物的依赖图
ToolkitWorkspaceState .[#8D8D8D,thickness=2].> Creat_ai_project : <color:#8D8D8D>监听、读取与写入工程相对路径
@enduml
`;case`workspace_services`:return`@startuml
title "工作区组件与生命周期"
left to right direction

hide stereotype
skinparam ranksep 60
skinparam nodesep 30
skinparam {
  arrowFontSize 10
  defaultTextAlignment center
  wrapWidth 200
  maxMessageSize 100
  shadowing false
}

skinparam rectangle<<ToolkitWorkspaceHostCompositionLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspaceDeliveryPresentationService>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitWorkspaceDeliveryAuthoringEditing>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam rectangle<<ToolkitWorkspaceDeliveryStaticResources>>{
  BackgroundColor #64748b
  FontColor #f8fafc
  BorderColor #475569
}
skinparam rectangle<<ToolkitWorkspaceDeliveryInspectionPreview>>{
  BackgroundColor #0284c7
  FontColor #f0f9ff
  BorderColor #0369a1
}
skinparam database<<ToolkitWorkspaceStateEntitiesService>>{
  BackgroundColor #428a4f
  FontColor #f8fafc
  BorderColor #2d5d39
}
skinparam database<<ToolkitWorkspaceStateFiles>>{
  BackgroundColor #428a4f
  FontColor #f8fafc
  BorderColor #2d5d39
}
rectangle "Host 调度" <<ToolkitWorkspaceHost>> as ToolkitWorkspaceHost {
  skinparam RectangleBorderColor<<ToolkitWorkspaceHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceHost>> dashed

  rectangle "==Host 组合根与受控入口\\n\\n每个工作区一个 NestJS 独立应用上下文。组合根以具名服务和构造器注入装配，Host 持有业务端口，请求按 AbortSignal 取消，关闭时释放服务。" <<ToolkitWorkspaceHostCompositionLogic>> as ToolkitWorkspaceHostCompositionLogic
}
rectangle "工作区交付" <<ToolkitWorkspaceDelivery>> as ToolkitWorkspaceDelivery {
  skinparam RectangleBorderColor<<ToolkitWorkspaceDelivery>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceDelivery>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceDelivery>> dashed

  rectangle "视图与语言呈现" <<ToolkitWorkspaceDeliveryPresentation>> as ToolkitWorkspaceDeliveryPresentation {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryPresentation>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryPresentation>> dashed

    rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。按 AST 指纹进行反向短路，按零件缓存 Context。TSX 片段在 Context 之后生成，扩展和标准 TS AST 不设缓存。两种模式共享官方打印结果，只有 files 经实体提交派生产物。" <<ToolkitWorkspaceDeliveryPresentationService>> as ToolkitWorkspaceDeliveryPresentationService
  }
  rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitWorkspaceDeliveryAuthoringEditing>> as ToolkitWorkspaceDeliveryAuthoringEditing
  rectangle "==工作区静态资源服务\\n\\n工作区 Scope 持有发行字体、CPU 后端、固定 SDK 声明、Canvas 节点类型、CanvasRenderer 参考、编译配置及复用的 Canvas 文字测量会话。固定支持正文在工作区生命周期内装配一次；工程文件相关正文由视图和诊断按已发布文件代生成。" <<ToolkitWorkspaceDeliveryStaticResources>> as ToolkitWorkspaceDeliveryStaticResources
  rectangle "诊断与预览" <<ToolkitWorkspaceDeliveryInspection>> as ToolkitWorkspaceDeliveryInspection {
    skinparam RectangleBorderColor<<ToolkitWorkspaceDeliveryInspection>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceDeliveryInspection>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceDeliveryInspection>> dashed

    rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 toolkit.canvas.render。工作区按文件路径持有渲染结果，以有效内容指纹判断命中，同路径替换、删除或改名撤下旧路径、容量淘汰和关闭清空，持有展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitWorkspaceDeliveryInspectionPreview>> as ToolkitWorkspaceDeliveryInspectionPreview
  }
}
rectangle "工程状态" <<ToolkitWorkspaceState>> as ToolkitWorkspaceState {
  skinparam RectangleBorderColor<<ToolkitWorkspaceState>> #3b82f6
  skinparam RectangleFontColor<<ToolkitWorkspaceState>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitWorkspaceState>> dashed

  rectangle "工程实体" <<ToolkitWorkspaceStateEntities>> as ToolkitWorkspaceStateEntities {
    skinparam RectangleBorderColor<<ToolkitWorkspaceStateEntities>> #3b82f6
    skinparam RectangleFontColor<<ToolkitWorkspaceStateEntities>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitWorkspaceStateEntities>> dashed

    database "==第二层：工程实体\\n\\n从唯一文件树装配只读实体及索引。每个文件代签发候选并共享语义结果，实体提交后按受影响目录发布新树。派生文件只消费发布结果。" <<ToolkitWorkspaceStateEntitiesService>> as ToolkitWorkspaceStateEntitiesService
  }
  database "==第一层：文件管理与监听\\n\\n持有工作区唯一稳定文件树。按创建时间、修改时间、身份和大小复用节点，预读受管正文，未维护类型只保存元数据。提供受约束的原生 IO 与单一监听事件源；工程内链接、隐藏项和依赖目录在边界过滤。" <<ToolkitWorkspaceStateFiles>> as ToolkitWorkspaceStateFiles
}

ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>Host 装配并单一消费文件变化；工程业务 IO 归实体
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>Host 主动重读实体；WorkspaceServices 读取状态
ToolkitWorkspaceStateEntitiesService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService : <color:#8D8D8D>交付同次源快照与派生纠偏路径，汇总实际发布错误
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryStaticResources : <color:#8D8D8D>复用工作区固定参考正文
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryAuthoringEditing : <color:#8D8D8D>WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令
ToolkitWorkspaceDeliveryAuthoringEditing .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>编辑候选经唯一实体入口提交
ToolkitWorkspaceHostCompositionLogic .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>组合根装配工作区共享预览
ToolkitWorkspaceDeliveryPresentationService .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryInspectionPreview : <color:#8D8D8D>解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitWorkspaceStateEntitiesService : <color:#8D8D8D>预览只读实体资源
ToolkitWorkspaceDeliveryInspectionPreview .[#8D8D8D,thickness=2].> ToolkitWorkspaceDeliveryPresentationService
@enduml
`;default:throw Error(`Unknown viewId: `+e)}};export{e as pumlSource};