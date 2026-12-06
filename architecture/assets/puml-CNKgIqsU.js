var e=e=>{switch(e){case`assets_context`:return`@startuml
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
rectangle "==Toolkit TypeScript 产品\\n\\n拥有工程 Host、实体与业务服务及接入合同；前端与渲染器按声明边界消费。" <<Toolkit>> as Toolkit
rectangle "==RunningHub 原生 ComfyUI\\n\\n执行已验证的原生 API graph。使用 /proxy 或 /proxy-plus 的 upload/image、prompt、history 和 view。公共模型清单仅供核对，账户收藏是独立事实。远端取消以已核实的任务级接口为准。" <<Runninghub>> as Runninghub
rectangle "==官方 Comfy Cloud\\n\\n通过官方 Comfy API v2 执行工作流。使用 Bearer 凭据、assets 上传及下载、jobs 提交及查询。任务级取消以 job 的实际状态为准。" <<Comfy_cloud>> as Comfy_cloud
rectangle "==工程外资产暂存\\n\\n玩家机器上由 Host Scope 独占的临时字节存储。相对工程定位和 GUID 由工程实体定义。" <<Asset_storage>> as Asset_storage

Frontend .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>[...]
Toolkit .[#8D8D8D,thickness=2].> Frontend : <color:#8D8D8D>通过原生配置适配验证当前值、边界与读取失败
Toolkit .[#8D8D8D,thickness=2].> Runninghub : <color:#8D8D8D>原生代理上传、prompt、history、view 与公开模型事实
Toolkit .[#8D8D8D,thickness=2].> Comfy_cloud : <color:#8D8D8D>Comfy API v2 的 assets、jobs 与任务级取消
Asset_settings .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>同一宿主来源提供公开参数和凭据端口
Toolkit .[#8D8D8D,thickness=2].> Asset_storage : <color:#8D8D8D>暂存原始内容及按 Scope 释放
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

skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssets>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_candidates>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Renderer>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConfigLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "MCP 协议接入" <<ToolkitMcp>> as ToolkitMcp {
  skinparam RectangleBorderColor<<ToolkitMcp>> #3b82f6
  skinparam RectangleFontColor<<ToolkitMcp>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitMcp>> dashed

  rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
}
rectangle "工作区 Host" <<ToolkitHost>> as ToolkitHost {
  skinparam RectangleBorderColor<<ToolkitHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHost>> dashed

  rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
}
rectangle "==生成任务与候选选择\\n\\n持有 Host 生命周期内的生成任务、候选及其暂存，装配处理依赖。明确确认固定候选文件与导入意图，通过宿主提供的唯一编辑提交能力取得实体重读结果，资产服务据此核对 GUID 和结清候选。" <<ToolkitAssets>> as ToolkitAssets
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitEditing>> as ToolkitEditing
rectangle "==生成能力与远端执行\\n\\n能力定义输入角色、输出分组和验收语义。工作流绑定选择对应提供者的原生 graph。Toolkit 侧复用 Node.js、Effect 和 CanvasKit。生成、处理和打包避免新增 Python 运行时、包、子进程或本地 ComfyUI。" <<ToolkitAsset_generation>> as ToolkitAsset_generation
rectangle "==贴图合成、产物校验与切片预览\\n\\n按明确业务约束合成贴图或校验具名候选，交付实际解码和测量结果。九宫格预览按候选内固定参数装配现有 CanvasDocument 并复用 CPU renderer。" <<ToolkitAsset_processing>> as ToolkitAsset_processing
rectangle "==工程外字节暂存\\n\\n工作区内唯一暂存职责。保存请求输入及生成输出字节，交付可重读标识。输入与输出分别按各自寿命释放。候选的业务身份、成员关系和有效性由资产任务记录管理。" <<ToolkitAsset_candidates>> as ToolkitAsset_candidates
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "配置来源抽象与实现" <<ToolkitConfig>> as ToolkitConfig {
  skinparam RectangleBorderColor<<ToolkitConfig>> #3b82f6
  skinparam RectangleFontColor<<ToolkitConfig>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitConfig>> dashed

  rectangle "==只读配置来源\\n\\n提供统一只读 ConfigSource、ToolkitConfig 和资产凭据端口。VS Code 的 WorkspaceConfiguration 适配由 frontend.plugin 承载，默认值由宿主原生声明，凭据按远端执行边界读取。" <<ToolkitConfigLogic>> as ToolkitConfigLogic
}
rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<Renderer>> as Renderer

ToolkitMcpLogic .[#8D8D8D,thickness=2].> ToolkitHostLogic
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssets : <color:#8D8D8D>持有资产任务并接入工程提交
ToolkitMcpLogic .[#8D8D8D,thickness=2].> ToolkitAssets : <color:#8D8D8D>复用资产任务的状态值，协议仅负责输出编码
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitConfigLogic : <color:#8D8D8D>复用资产能力定义
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitAsset_generation : <color:#8D8D8D>复用生成和评阅的输入与结果合同
ToolkitAsset_generation .[#8D8D8D,thickness=2].> ToolkitConfigLogic : <color:#8D8D8D>注入的公开配置与独立凭据端口
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitAsset_processing : <color:#8D8D8D>复用候选测量及预览合同
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitAsset_candidates : <color:#8D8D8D>暂存并释放工作区候选
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEditing : <color:#8D8D8D>WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>Host 主动重读实体；WorkspaceServices 读取状态
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>只消费实体提交恢复合同
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>编辑候选经唯一实体入口提交
ToolkitAsset_processing .[#8D8D8D,thickness=2].> Renderer : <color:#8D8D8D>复用 Canvas CPU 预览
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

skinparam rectangle<<ToolkitAsset_processingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationWorkflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationCapabilities>>{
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
skinparam rectangle<<ToolkitAssetsScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ResourcesAsset_workflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_candidatesStorage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "生成能力与远端执行" <<ToolkitAsset_generation>> as ToolkitAsset_generation {
  skinparam RectangleBorderColor<<ToolkitAsset_generation>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAsset_generation>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAsset_generation>> dashed

  rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry
  rectangle "==生产工作流绑定\\n\\n按显式提供者和 workflowId 选择已验证条目，绑定输入角色、模型节点及输出角色。RunningHub 用实际模型清单、账户收藏及六个月窗口校核。Comfy Cloud 核对其托管节点、模型和实际产物。向执行边界交付 graph、上传描述和输出映射。" <<ToolkitAsset_generationWorkflows>> as ToolkitAsset_generationWorkflows
  rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal、Effect 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAsset_generationTransport>> as ToolkitAsset_generationTransport
  rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。UI 组件按风格及角色复用，缺项才生成。" <<ToolkitAsset_generationCapabilities>> as ToolkitAsset_generationCapabilities
}
rectangle "贴图合成、产物校验与切片预览" <<ToolkitAsset_processing>> as ToolkitAsset_processing {
  skinparam RectangleBorderColor<<ToolkitAsset_processing>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAsset_processing>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAsset_processing>> dashed

  rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。用候选 PNG 及同一原生切片向量装配 CanvasDocument，唯一 CPU renderer 交付多尺寸 PNG。" <<ToolkitAsset_processingSlice>> as ToolkitAsset_processingSlice
  rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAsset_processingInspection>> as ToolkitAsset_processingInspection
}
rectangle "工作区 Host" <<ToolkitHost>> as ToolkitHost {
  skinparam RectangleBorderColor<<ToolkitHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHost>> dashed

  rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、提交恢复映射和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitHostLogicAsset_commands>> as ToolkitHostLogicAsset_commands
}
rectangle "生成任务与候选选择" <<ToolkitAssets>> as ToolkitAssets {
  skinparam RectangleBorderColor<<ToolkitAssets>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAssets>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAssets>> dashed

  rectangle "==生成调度\\n\\n接受前接管请求输入字节，接受后由 Host Scope 持有 Fiber。以 Effect Semaphore 限制同时运行的生成任务为四个。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsScheduler>> as ToolkitAssetsScheduler
  rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsConfirmation>> as ToolkitAssetsConfirmation
  rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片。切片预览交付 PNG，远端视觉评阅交付观察意见。可重做预览或评阅，结果独立于生成任务终态及工程提交。" <<ToolkitAssetsReview>> as ToolkitAssetsReview
  rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsContracts>> as ToolkitAssetsContracts
  rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsStaged_files>> as ToolkitAssetsStaged_files
}
rectangle "编辑业务" <<ToolkitEditing>> as ToolkitEditing {
  skinparam RectangleBorderColor<<ToolkitEditing>> #3b82f6
  skinparam RectangleFontColor<<ToolkitEditing>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitEditing>> dashed

  rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID 与同一原生切片向量，以实体重读交付实际结果。" <<ToolkitEditingAsset_import>> as ToolkitEditingAsset_import
}
rectangle "==RunningHub 原生 ComfyUI\\n\\n执行已验证的原生 API graph。使用 /proxy 或 /proxy-plus 的 upload/image、prompt、history 和 view。公共模型清单仅供核对，账户收藏是独立事实。远端取消以已核实的任务级接口为准。" <<Runninghub>> as Runninghub
rectangle "==官方 Comfy Cloud\\n\\n通过官方 Comfy API v2 执行工作流。使用 Bearer 凭据、assets 上传及下载、jobs 提交及查询。任务级取消以 job 的实际状态为准。" <<Comfy_cloud>> as Comfy_cloud
rectangle "==资产工作流与模板资源\\n\\n随 Toolkit 交付版本化九宫格底图和遮罩，声明含透明留白的源矩形、其中的主体矩形及四侧切片边距。生产工作流按提供者登记 API graph、实际节点、模型、角色映射与验证证据。" <<ResourcesAsset_workflows>> as ResourcesAsset_workflows
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitChange_plan>> as ToolkitChange_plan
rectangle "工程外字节暂存" <<ToolkitAsset_candidates>> as ToolkitAsset_candidates {
  skinparam RectangleBorderColor<<ToolkitAsset_candidates>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAsset_candidates>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAsset_candidates>> dashed

  rectangle "==暂存标识与独立字节流\\n\\n单次消费原始字节流，按暂存标识打开独立读取流。释放指定内容，Host Scope 结束时回收所属暂存。绝对路径限文件 IO。" <<ToolkitAsset_candidatesStorage>> as ToolkitAsset_candidatesStorage
}
rectangle "第二层：工程实体" <<ToolkitEntities>> as ToolkitEntities {
  skinparam RectangleBorderColor<<ToolkitEntities>> #3b82f6
  skinparam RectangleFontColor<<ToolkitEntities>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitEntities>> dashed

  rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction
}

ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsContracts : <color:#8D8D8D>登记独立的任务和候选事实
ToolkitAssetsConfirmation .[#8D8D8D,thickness=2].> ToolkitAssetsContracts : <color:#8D8D8D>按候选标识协调消费及关联工程提交
ToolkitAssetsReview .[#8D8D8D,thickness=2].> ToolkitAssetsContracts : <color:#8D8D8D>选择已校验候选
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>登记已校验的完整文件组
ToolkitAssetsConfirmation .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>读入实际字节并统一退出保管
ToolkitAssetsReview .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>读取已登记候选成员
ToolkitAsset_generationWorkflows .[#8D8D8D,thickness=2].> ToolkitAsset_generationCapabilities : <color:#8D8D8D>核对能力角色与候选合同
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationCapabilities : <color:#8D8D8D>组装并验证候选成员
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationWorkflows : <color:#8D8D8D>选择并绑定已验证的具体工作流
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>交付原生执行输入并接收远端输出
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_processingInspection : <color:#8D8D8D>交付选定模板与纹理，核对单张成品 PNG
ToolkitAssetsStaged_files .[#8D8D8D,thickness=2].> ToolkitAsset_candidatesStorage : <color:#8D8D8D>以暂存标识访问字节
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsConfirmation : <color:#8D8D8D>委托确认并提供唯一工程提交能力
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitEditingAsset_import : <color:#8D8D8D>把资产服务交付的导入意图接入共享提交
ToolkitEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>复用实体提交、重读及工程恢复
ToolkitEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>由工程主体基准和候选几何计算独立底图
ToolkitAsset_generationCapabilities .[#8D8D8D,thickness=2].> ResourcesAsset_workflows : <color:#8D8D8D>读取选定模板的底图、遮罩与几何
ToolkitAsset_generationTransport .[#8D8D8D,thickness=2].> Runninghub : <color:#8D8D8D>原生代理上传、prompt、history、view 与公开模型事实
ToolkitAsset_generationTransport .[#8D8D8D,thickness=2].> Comfy_cloud : <color:#8D8D8D>Comfy API v2 的 assets、jobs 与任务级取消
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>把候选测量转换为工程导入所需的几何和字节
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>只引用格式实体和读取基准；不调用实体服务或建立 Tree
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

skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_candidatesStorage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationWorkflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationCapabilities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==生成调度\\n\\n接受前接管请求输入字节，接受后由 Host Scope 持有 Fiber。以 Effect Semaphore 限制同时运行的生成任务为四个。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsScheduler>> as ToolkitAssetsScheduler
rectangle "==暂存标识与独立字节流\\n\\n单次消费原始字节流，按暂存标识打开独立读取流。释放指定内容，Host Scope 结束时回收所属暂存。绝对路径限文件 IO。" <<ToolkitAsset_candidatesStorage>> as ToolkitAsset_candidatesStorage
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry
rectangle "==生产工作流绑定\\n\\n按显式提供者和 workflowId 选择已验证条目，绑定输入角色、模型节点及输出角色。RunningHub 用实际模型清单、账户收藏及六个月窗口校核。Comfy Cloud 核对其托管节点、模型和实际产物。向执行边界交付 graph、上传描述和输出映射。" <<ToolkitAsset_generationWorkflows>> as ToolkitAsset_generationWorkflows
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal、Effect 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAsset_generationTransport>> as ToolkitAsset_generationTransport
rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。UI 组件按风格及角色复用，缺项才生成。" <<ToolkitAsset_generationCapabilities>> as ToolkitAsset_generationCapabilities
rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAsset_processingInspection>> as ToolkitAsset_processingInspection
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsStaged_files>> as ToolkitAssetsStaged_files
rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsContracts>> as ToolkitAssetsContracts

ToolkitMcpLogic .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>具名请求、输入角色与本次质量要求
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>提交给工作区任务
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_candidatesStorage : <color:#8D8D8D>接管请求输入流
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>接受后立即返回 taskId
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_generationEntry : <color:#8D8D8D>取得执行许可后交付工作区持有的输入
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationWorkflows : <color:#8D8D8D>匹配能力、输入角色及模型节点
ToolkitAsset_generationWorkflows .[#8D8D8D,thickness=2].> ToolkitAsset_generationEntry : <color:#8D8D8D>原生 graph、上传描述、输出映射
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>执行具体 graph
ToolkitAsset_generationTransport .[#8D8D8D,thickness=2].> ToolkitAsset_generationEntry : <color:#8D8D8D>由选定提供者返回远端任务标识、执行事实与具名输出字节流
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationCapabilities : <color:#8D8D8D>按能力核对输出角色完整性
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>具名待处理产物、能力参数和远端执行事实
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_processingInspection : <color:#8D8D8D>提供具名产物读取流、角色与要求
ToolkitAsset_processingInspection .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>实测校验结果
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>暂存已校验的完整文件组
ToolkitAssetsStaged_files .[#8D8D8D,thickness=2].> ToolkitAsset_candidatesStorage : <color:#8D8D8D>登记逐成员的实际字节
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsContracts : <color:#8D8D8D>全批通过后登记候选标识及成员
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>按 taskId 查询实际状态或已登记候选
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitMcpLogic : <color:#8D8D8D>候选清单及已校验图片内容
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

skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、提交恢复映射和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitHostLogicAsset_commands>> as ToolkitHostLogicAsset_commands
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsConfirmation>> as ToolkitAssetsConfirmation
rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID 与同一原生切片向量，以实体重读交付实际结果。" <<ToolkitEditingAsset_import>> as ToolkitEditingAsset_import
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service

ToolkitMcpLogic .[#8D8D8D,thickness=2].> ToolkitHostLogicAsset_commands : <color:#8D8D8D>候选标识、目标工程相对路径及写入意图
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsConfirmation : <color:#8D8D8D>受理确认并提供工作区提交入口
ToolkitAssetsConfirmation .[#8D8D8D,thickness=2].> ToolkitEditingAsset_import : <color:#8D8D8D>固定候选文件与导入意图，经注入的提交入口准备统一 EntityChange
ToolkitEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>复核基准、写入和实际重读
ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitAssetsConfirmation : <color:#8D8D8D>通过提交入口交付提交标识、写入事实及实际重读结果
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>用同次成功重读的变化刷新视图
ToolkitAssetsConfirmation .[#8D8D8D,thickness=2].> ToolkitHostLogicAsset_commands : <color:#8D8D8D>成功后结清候选并交付入库 GUID 与编辑结果
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitMcpLogic : <color:#8D8D8D>交付实际 GUID、资源相对路径与阶段结果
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_candidatesStorage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==生成调度\\n\\n接受前接管请求输入字节，接受后由 Host Scope 持有 Fiber。以 Effect Semaphore 限制同时运行的生成任务为四个。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsScheduler>> as ToolkitAssetsScheduler
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal、Effect 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAsset_generationTransport>> as ToolkitAsset_generationTransport
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsStaged_files>> as ToolkitAssetsStaged_files
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsConfirmation>> as ToolkitAssetsConfirmation
rectangle "==暂存标识与独立字节流\\n\\n单次消费原始字节流，按暂存标识打开独立读取流。释放指定内容，Host Scope 结束时回收所属暂存。绝对路径限文件 IO。" <<ToolkitAsset_candidatesStorage>> as ToolkitAsset_candidatesStorage

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>显式取消生成，或关闭 Host Scope
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>停止本地执行，返回已核实的远端停止事实
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>释放未交付产物
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsConfirmation : <color:#8D8D8D>明确丢弃候选
ToolkitAssetsConfirmation .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>等待已受理的收尾后移交释放权
ToolkitAssetsStaged_files .[#8D8D8D,thickness=2].> ToolkitAsset_candidatesStorage : <color:#8D8D8D>释放批次成员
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

skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片。切片预览交付 PNG，远端视觉评阅交付观察意见。可重做预览或评阅，结果独立于生成任务终态及工程提交。" <<ToolkitAssetsReview>> as ToolkitAssetsReview
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsStaged_files>> as ToolkitAssetsStaged_files
rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。用候选 PNG 及同一原生切片向量装配 CanvasDocument，唯一 CPU renderer 交付多尺寸 PNG。" <<ToolkitAsset_processingSlice>> as ToolkitAsset_processingSlice
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<RendererEntry>> as RendererEntry
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry

ToolkitMcpLogic .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>候选标识、预览主体尺寸或评阅指令
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsReview : <color:#8D8D8D>读取已校验的选定候选
ToolkitAssetsReview .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>打开本次操作独立字节流
ToolkitAssetsReview .[#8D8D8D,thickness=2].> ToolkitAsset_processingSlice : <color:#8D8D8D>用候选内原生向量、源主体及目标主体尺寸得到 PNG
ToolkitAsset_processingSlice .[#8D8D8D,thickness=2].> RendererEntry : <color:#8D8D8D>渲染绑定候选图片的 CanvasDocument
ToolkitAssetsReview .[#8D8D8D,thickness=2].> ToolkitAsset_generationEntry : <color:#8D8D8D>按明确工作流请求独立的视觉评阅
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitMcpLogic : <color:#8D8D8D>返回预览 PNG 或评阅意见，供后续明确选择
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

skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、提交恢复映射和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitHostLogicAsset_commands>> as ToolkitHostLogicAsset_commands
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsConfirmation>> as ToolkitAssetsConfirmation
rectangle "==唯一文件变化主动调度\\n\\n在唯一工作区 Scope 消费监听批次，调用实体分类与源重读，先交付 Views 派生批次，再将同次实体事实交给展示订阅。源与派生分类归 Entities，files 发布及 memory 按需交付归 Views，展示失效归订阅，绘制归 Preview/Renderer。Host 在同一工作区串行编排监听、编辑提交和资产确认的派生交付，展示登记与首次内容读取也使用此许可，防止较旧结果覆盖较新结果。提交由实体实际重读并交付变化，Host 复用该结果。请求中断后的收尾保留实际变化与错误。生命周期节点负责启动与关闭本循环。" <<ToolkitHostLogicRefresh>> as ToolkitHostLogicRefresh
rectangle "==显式重读与基准交付\\n\\n接受 Host 传入的精确路径批次，在与提交共享的串行许可内分类源与派生事件并重读，交付同次源快照及实际差异。重读失败后由后续文件事件执行完整重读。" <<ToolkitEntitiesRefresh>> as ToolkitEntitiesRefresh
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service

ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitHostLogicAsset_commands : <color:#8D8D8D>交付写入事实、重读错误和提交标识
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsConfirmation : <color:#8D8D8D>保存提交标识及待恢复回执，保留候选
ToolkitHostLogicRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesRefresh : <color:#8D8D8D>实际文件事件或共享工作区重新读取
ToolkitEntitiesRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>以重建后的实际文件核对待恢复提交
ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitHostLogicRefresh : <color:#8D8D8D>交付实际变更、资源身份或冲突
ToolkitHostLogicRefresh .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>刷新实际变化，单独交付刷新错误
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsConfirmation : <color:#8D8D8D>按提交标识交付核对结论，归还可用性或消费候选
ToolkitMcpLogic .[#8D8D8D,thickness=2].> ToolkitHostLogicAsset_commands : <color:#8D8D8D>读取已记录的候选和提交结果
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

skinparam rectangle<<ToolkitAssetsScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationCapabilities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==生成调度\\n\\n接受前接管请求输入字节，接受后由 Host Scope 持有 Fiber。以 Effect Semaphore 限制同时运行的生成任务为四个。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsScheduler>> as ToolkitAssetsScheduler
rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAsset_processingInspection>> as ToolkitAsset_processingInspection
rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片。切片预览交付 PNG，远端视觉评阅交付观察意见。可重做预览或评阅，结果独立于生成任务终态及工程提交。" <<ToolkitAssetsReview>> as ToolkitAssetsReview
rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。用候选 PNG 及同一原生切片向量装配 CanvasDocument，唯一 CPU renderer 交付多尺寸 PNG。" <<ToolkitAsset_processingSlice>> as ToolkitAsset_processingSlice
rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、提交恢复映射和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitHostLogicAsset_commands>> as ToolkitHostLogicAsset_commands
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal、Effect 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAsset_generationTransport>> as ToolkitAsset_generationTransport
rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。UI 组件按风格及角色复用，缺项才生成。" <<ToolkitAsset_generationCapabilities>> as ToolkitAsset_generationCapabilities

ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_processingInspection : <color:#8D8D8D>1a · 用固定纹理和含不对称角饰及留白的模板验证合成、alpha、外扩及保护区
ToolkitAssetsReview .[#8D8D8D,thickness=2].> ToolkitAsset_processingSlice : <color:#8D8D8D>1b · 用同一候选验证多尺寸下的四角、边带、中心、接缝以及越出主体的像素
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>1c · 在实际 Canvas 验证主体几何、底图偏移、GUID、切片向量、按钮交互和重复写入拒绝
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>2a · 任一提供者可先交付真实中心纹理。按工作流版本验收实际节点、模型和多次生成样例
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>2b · 用远端纹理复跑生成到 Canvas 引用，验收四并发、取消事实和释放。按已验证能力注册 MCP，复用现有 Node.js 交付
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_generationCapabilities : <color:#8D8D8D>3 · 用背景、图标及 Spine 文件组验收各自产物、校验和工程引用，接入已验证的视觉评阅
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

skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Runninghub>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal、Effect 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAsset_generationTransport>> as ToolkitAsset_generationTransport
rectangle "==RunningHub 原生 ComfyUI\\n\\n执行已验证的原生 API graph。使用 /proxy 或 /proxy-plus 的 upload/image、prompt、history 和 view。公共模型清单仅供核对，账户收藏是独立事实。远端取消以已核实的任务级接口为准。" <<Runninghub>> as Runninghub

ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>显式选择 RunningHub 和对应已验证的 API graph
ToolkitAsset_generationTransport .[#8D8D8D,thickness=2].> Runninghub : <color:#8D8D8D>upload/image → prompt → history → view
Runninghub .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>promptId、执行事实与具名节点输出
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

skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Comfy_cloud>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal、Effect 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAsset_generationTransport>> as ToolkitAsset_generationTransport
rectangle "==官方 Comfy Cloud\\n\\n通过官方 Comfy API v2 执行工作流。使用 Bearer 凭据、assets 上传及下载、jobs 提交及查询。任务级取消以 job 的实际状态为准。" <<Comfy_cloud>> as Comfy_cloud

ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>显式选择 Comfy Cloud 和对应已验证的 API graph
ToolkitAsset_generationTransport .[#8D8D8D,thickness=2].> Comfy_cloud : <color:#8D8D8D>上传 assets、提交 jobs、按 job ID 查询并下载输出
Comfy_cloud .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>job ID、实际状态、具名输出与内容链接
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

skinparam rectangle<<ToolkitAssetsScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationCapabilities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ResourcesAsset_workflows>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationTransport>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processingInspection>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsStaged_files>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsReview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processingSlice>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PureSlice_geometry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsConfirmation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "Host 组合根与受控入口" <<ToolkitHostLogic>> as ToolkitHostLogic {
  skinparam RectangleBorderColor<<ToolkitHostLogic>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHostLogic>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHostLogic>> dashed

  rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、提交恢复映射和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitHostLogicAsset_commands>> as ToolkitHostLogicAsset_commands
}
rectangle "==生成调度\\n\\n接受前接管请求输入字节，接受后由 Host Scope 持有 Fiber。以 Effect Semaphore 限制同时运行的生成任务为四个。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsScheduler>> as ToolkitAssetsScheduler
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry
rectangle "==能力输入与候选分组\\n\\n生成能力限普通图片、九宫格和 Spine。普通图片覆盖背景、插图和静态图标。九宫格模板确定切片与主体，远端纹理由本地合成。Spine 候选包含骨架、图集及纹理。UI 组件按风格及角色复用，缺项才生成。" <<ToolkitAsset_generationCapabilities>> as ToolkitAsset_generationCapabilities
rectangle "==资产工作流与模板资源\\n\\n随 Toolkit 交付版本化九宫格底图和遮罩，声明含透明留白的源矩形、其中的主体矩形及四侧切片边距。生产工作流按提供者登记 API graph、实际节点、模型、角色映射与验证证据。" <<ResourcesAsset_workflows>> as ResourcesAsset_workflows
rectangle "==Comfy 提供者执行边界\\n\\n按显式配置调用一个提供者，以 Node fetch、AbortSignal、Effect 和 Zod 执行该提供者的 HTTP 协议。交付带提供者身份的远端任务标识、执行及取消事实、具名输出字节流。提供者错误原样进入本次执行结果，选择不会自动切换。" <<ToolkitAsset_generationTransport>> as ToolkitAsset_generationTransport
rectangle "==确定性合成与内容校验\\n\\n九宫格按模板和实解码纹理，用 CanvasKit 遮罩合成为单张 PNG。验证主体位置、扩展区域位于固定边距、正面积中心、alpha 与保护区，实测超出主体的可见像素及纹理生效范围。普通图片校验实际格式、尺寸和 alpha，Spine 按整组资源校验关联和动作。" <<ToolkitAsset_processingInspection>> as ToolkitAsset_processingInspection
rectangle "==候选文件组保管\\n\\n按成员名称登记暂存标识，提供读取流和确认所需的完整字节，失败时释放未交付批次。文件组随任务候选一起登记和移交，暂存服务只执行字节 IO。" <<ToolkitAssetsStaged_files>> as ToolkitAssetsStaged_files
rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsContracts>> as ToolkitAssetsContracts
rectangle "==选定候选的只读操作\\n\\n按候选身份读取已校验图片。切片预览交付 PNG，远端视觉评阅交付观察意见。可重做预览或评阅，结果独立于生成任务终态及工程提交。" <<ToolkitAssetsReview>> as ToolkitAssetsReview
rectangle "==Canvas 九宫格预览\\n\\n输入目标主体尺寸，按共享放置计算得到扩展后的底图矩形。用候选 PNG 及同一原生切片向量装配 CanvasDocument，唯一 CPU renderer 交付多尺寸 PNG。" <<ToolkitAsset_processingSlice>> as ToolkitAsset_processingSlice
rectangle "==九宫格放置几何\\n\\n按纹理裁切、源主体、固定边距及目标主体计算底图矩形。工程变更计划和候选图预览共用，不依赖工程实体或渲染。" <<PureSlice_geometry>> as PureSlice_geometry
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<RendererEntry>> as RendererEntry
rectangle "==候选确认与保留\\n\\n按候选身份固定已校验的整组字节和工程提交标识。工程回执决定候选可重试或进入释放。丢弃从查询中撤下任务后接续已受理的收尾，关闭先停止受理并等待确认、读取和丢弃，再关闭暂存目录。" <<ToolkitAssetsConfirmation>> as ToolkitAssetsConfirmation
rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID 与同一原生切片向量，以实体重读交付实际结果。" <<ToolkitEditingAsset_import>> as ToolkitEditingAsset_import
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitChange_plan>> as ToolkitChange_plan
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>UI 贴图请求：模板版本和纹理描述
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_generationEntry : <color:#8D8D8D>按显式提供者生成
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationCapabilities : <color:#8D8D8D>取得模板、纹理规格与切片定义
ToolkitAsset_generationCapabilities .[#8D8D8D,thickness=2].> ResourcesAsset_workflows : <color:#8D8D8D>读取底图、遮罩、源主体和源矩形
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAsset_generationTransport : <color:#8D8D8D>执行选定提供者上验证过的纹理工作流
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>模板、切片定义和具名纹理
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_processingInspection : <color:#8D8D8D>用 CanvasKit 将纹理合成进中心区域
ToolkitAsset_processingInspection .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>单张成品 PNG
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsStaged_files : <color:#8D8D8D>暂存成品 PNG
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_processingInspection : <color:#8D8D8D>验证成品像素、alpha 与切片几何
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsContracts : <color:#8D8D8D>按候选身份固定成品、切片定义及源主体
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsReview : <color:#8D8D8D>预览同一候选在给定主体尺寸的效果
ToolkitAssetsReview .[#8D8D8D,thickness=2].> ToolkitAsset_processingSlice : <color:#8D8D8D>交付候选 PNG、切片定义及目标主体
ToolkitAsset_processingSlice .[#8D8D8D,thickness=2].> PureSlice_geometry : <color:#8D8D8D>按主体与四侧外扩量得到独立底图矩形
ToolkitAsset_processingSlice .[#8D8D8D,thickness=2].> RendererEntry : <color:#8D8D8D>按主体与扩展底图装配 CanvasDocument，输出 PNG
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitAssetsConfirmation : <color:#8D8D8D>明确确认并取得成品、切片定义及源主体
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitEditingAsset_import : <color:#8D8D8D>交付资产和明确 Canvas 写入意图
ToolkitEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>以实际草图主体为基准求同一底图矩形
ToolkitEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>持久化扩展底图与资源引用，保留原主体几何
ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitHostLogicAsset_commands : <color:#8D8D8D>重读并交付实际 GUID 与提交回执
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

skinparam rectangle<<ToolkitAssetsScheduler>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssetsContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generationEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditingAsset_import>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "Host 组合根与受控入口" <<ToolkitHostLogic>> as ToolkitHostLogic {
  skinparam RectangleBorderColor<<ToolkitHostLogic>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHostLogic>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHostLogic>> dashed

  rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、提交恢复映射和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitHostLogicAsset_commands>> as ToolkitHostLogicAsset_commands
}
rectangle "==生成调度\\n\\n接受前接管请求输入字节，接受后由 Host Scope 持有 Fiber。以 Effect Semaphore 限制同时运行的生成任务为四个。调用方中断只结束等待，显式取消停止本地任务并交付已知的远端停止事实。执行结果通过能力合同组装并校验，整批成功后登记候选；失败释放本次未交付产物。状态查询读取任务事实。" <<ToolkitAssetsScheduler>> as ToolkitAssetsScheduler
rectangle "==任务与候选合同\\n\\ntaskId 查询一次生成执行。candidateId 选择一件已经通过校验的候选。候选记录成员角色与暂存标识。九宫格候选一起固定成品 PNG、模板版本、源主体、原生切片向量和实测结果。资产合同定义唯一任务状态集合，MCP 从该集合声明协议输出。生成诊断、候选可用性与工程提交回执各自交付。" <<ToolkitAssetsContracts>> as ToolkitAssetsContracts
rectangle "==生成与评阅调用入口\\n\\n以明确能力和工作流准备原生执行。生成按输出角色交付待处理结果。评阅在明确的评阅工作流中取得观察意见，保持所选候选内容不变。" <<ToolkitAsset_generationEntry>> as ToolkitAsset_generationEntry
rectangle "==工程资产导入准备\\n\\n消费已校验产物和明确写入意图，按 CreatAI 格式准备统一 EntityChange。以既有主体几何和四侧外扩量放置独立九宫格底图，保留主体位置和尺寸。底图引用导入图片 GUID 与同一原生切片向量，以实体重读交付实际结果。" <<ToolkitEditingAsset_import>> as ToolkitEditingAsset_import
rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>传入 Canvas 组件需求及风格版本
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAssetsContracts : <color:#8D8D8D>按风格、类型、语义角色及尺寸匹配实际工程资源
ToolkitAssetsScheduler .[#8D8D8D,thickness=2].> ToolkitAsset_generationEntry : <color:#8D8D8D>同批次归并相容角色，只生成缺项
ToolkitAsset_generationEntry .[#8D8D8D,thickness=2].> ToolkitAssetsScheduler : <color:#8D8D8D>返回同一风格约束下的九宫格或静态图标
ToolkitHostLogicAsset_commands .[#8D8D8D,thickness=2].> ToolkitEditingAsset_import : <color:#8D8D8D>按目标布局复用现有 GUID 或确认新候选
ToolkitEditingAsset_import .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>将同一资源引用应用到各组件，保留主体布局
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

skinparam rectangle<<RendererEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererNodes>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererRaster>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererFeatures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererImages>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererLayout>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererDom_schema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererFields>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererValues>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererSchema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<RendererEntry>> as RendererEntry
rectangle "==渲染会话与资源结算\\n\\n会话拥有解码纹理、字体、着色器和 Spine 姿态实例。播放复用校验后的布局和这些资源，以页面时钟推进姿态；PNG 使用同一管线。" <<RendererState>> as RendererState
rectangle "==节点能力调度\\n\\n按节点类型固定顺序调用能力；不持有 DOM。" <<RendererNodes>> as RendererNodes
rectangle "==CPU 光栅化与 PNG 编码\\n\\nCanvasKit WASM/Skia 软件 surface 承担字体度量、文字、路径、位图与网格，禁用 GPU。" <<RendererRaster>> as RendererRaster
rectangle "==节点绘制特性\\n\\n按节点类型与固定能力顺序编排矩形、文本、滚动内容和 Spine 网格绘制；图片、九宫格与渐变合成委托 images，共用同次布局和 CPU 会话。" <<RendererFeatures>> as RendererFeatures
rectangle "==图片合成\\n\\n资源字节解码、九宫格、渐变与颜色乘法；使用 CPU 图形后端。" <<RendererImages>> as RendererImages
rectangle "==确定性布局计算\\n\\n按校验后的节点专属字段与固定字体度量计算矩形、裁剪与文本行；布局树携带对应节点身份及有效值，供节点绘制和子节点布局使用，结果只存在当前渲染会话。" <<RendererLayout>> as RendererLayout
rectangle "==文档输入校验\\n\\n严格校验结构化文档，按唯一映射表提取与节点身份和顺序对应的节点专属 Option Schema，供同次布局及绘制消费；保留原文档，不将投影写回持久化字段。" <<RendererDom_schema>> as RendererDom_schema
rectangle "==特性有效值\\n\\n唯一字段默认值与启用白名单，不修改持久化输入。" <<RendererFields>> as RendererFields
rectangle "==富文本解析\\n\\n只解析原版富文本方言；持久化字段、枚举、颜色与 GUID 使用 Canvas 领域合同，不复制转换层解析器。" <<RendererValues>> as RendererValues
rectangle "==结构化节点 Schema\\n\\n声明结构化 Canvas 节点的确定类型字段；TSX 解析归纯转换，本节点不执行解析或绘制。" <<RendererSchema>> as RendererSchema
rectangle "==CanvasDocument 与渲染合同\\n\\n持久化 Fields、节点类型、布局与文本结果、完整输入及 PNG 输出合同；资源按文档引用标识绑定字节，来源路径由调用方提供。工程资源使用工程相对路径，未入库资源使用候选成员名。PNG 同次携带节点索引链、名称、类型及 viewport 四角供树形视图和选中高亮使用，不承担解析或绘制。" <<RendererContracts>> as RendererContracts

RendererSchema .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>文档节点类型
RendererNodes .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>仅使用同次绘制的能力合同
RendererFields .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>消费节点类型白名单
RendererImages .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>通过同一绘制合同解析资源
RendererValues .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>产生具名文本段
RendererLayout .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>交付唯一布局结果
RendererRaster .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>像素与 PNG 结果
RendererState .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>会话与资源状态
RendererEntry .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>唯一入口输入输出
RendererDom_schema .[#8D8D8D,thickness=2].> RendererSchema : <color:#8D8D8D>提取节点专属字段
RendererFields .[#8D8D8D,thickness=2].> RendererSchema : <color:#8D8D8D>消费唯一节点 Schema
RendererLayout .[#8D8D8D,thickness=2].> RendererDom_schema : <color:#8D8D8D>消费同次校验后的节点字段与身份
RendererState .[#8D8D8D,thickness=2].> RendererDom_schema : <color:#8D8D8D>文档校验
RendererNodes .[#8D8D8D,thickness=2].> RendererLayout : <color:#8D8D8D>消费确定布局节点
RendererNodes .[#8D8D8D,thickness=2].> RendererFeatures : <color:#8D8D8D>递归顺序由调度拥有，节点投影由特性拥有
RendererState .[#8D8D8D,thickness=2].> RendererNodes : <color:#8D8D8D>能力调度
RendererLayout .[#8D8D8D,thickness=2].> RendererFields : <color:#8D8D8D>持有节点有效值的唯一布局结果
RendererImages .[#8D8D8D,thickness=2].> RendererLayout : <color:#8D8D8D>消费同一布局结果
RendererFeatures .[#8D8D8D,thickness=2].> RendererImages : <color:#8D8D8D>复用节点投影输入和同次会话合同
RendererLayout .[#8D8D8D,thickness=2].> RendererValues : <color:#8D8D8D>持有解析后的同次文本段
RendererState .[#8D8D8D,thickness=2].> RendererLayout : <color:#8D8D8D>布局阶段
RendererState .[#8D8D8D,thickness=2].> RendererRaster : <color:#8D8D8D>会话拥有独占软件 surface
RendererEntry .[#8D8D8D,thickness=2].> RendererRaster : <color:#8D8D8D>内存软件 surface
RendererEntry .[#8D8D8D,thickness=2].> RendererState : <color:#8D8D8D>独占会话与资源结算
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
skinparam rectangle<<ToolkitConfigLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicNative_views>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Pi 官方运行时\\n\\n外部 Pi v1.7.0，官方提交 fb0fe823539f6d04850f6e34748c01f01f212e1f。扩展和 MCP 接口以 https://github.com/earendil-works/pi/tree/v1.7.0 和官方发布包类型为依据。Pi 拥有会话、扩展事件、MCP 客户端以及工具取消与结果交付。" <<Pi_agent>> as Pi_agent
rectangle "扩展生命周期与接入" <<ToolkitPi_pluginLogic>> as ToolkitPi_pluginLogic {
  skinparam RectangleBorderColor<<ToolkitPi_pluginLogic>> #3b82f6
  skinparam RectangleFontColor<<ToolkitPi_pluginLogic>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitPi_pluginLogic>> dashed

  rectangle "==原生视图工具\\n\\nread 按路径读取工程原文或派生视图。工程原文使用 Pi 官方文件读取，虚拟视图由 Host 按需生成，分页沿用 Pi。edit 复用 Pi 批量匹配并校验 Host 基准，write 经 Host 覆盖视图或创建 Canvas。" <<ToolkitPi_pluginLogicNative_views>> as ToolkitPi_pluginLogicNative_views
}
rectangle "==只读配置来源\\n\\n提供统一只读 ConfigSource、ToolkitConfig 和资产凭据端口。VS Code 的 WorkspaceConfiguration 适配由 frontend.plugin 承载，默认值由宿主原生声明，凭据按远端执行边界读取。" <<ToolkitConfigLogic>> as ToolkitConfigLogic
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service

Pi_agent .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogic : <color:#8D8D8D>session_start：ctx.cwd 与 flags
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitConfigLogic : <color:#8D8D8D>读取显式配置
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>建立 memory Host
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitMcpLogic : <color:#8D8D8D>启动回环 HTTP，取得 endpoint
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> Pi_agent : <color:#8D8D8D>登记本会话 HTTP endpoint
Pi_agent .[#8D8D8D,thickness=2].> ToolkitMcpLogic : <color:#8D8D8D>查询、重构及其它 MCP 请求
ToolkitPi_pluginLogicNative_views .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>虚拟 read、edit、write 请求与取消信号
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>计算具名视图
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
skinparam rectangle<<ToolkitPi_pluginLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Pi 官方运行时\\n\\n外部 Pi v1.7.0，官方提交 fb0fe823539f6d04850f6e34748c01f01f212e1f。扩展和 MCP 接口以 https://github.com/earendil-works/pi/tree/v1.7.0 和官方发布包类型为依据。Pi 拥有会话、扩展事件、MCP 客户端以及工具取消与结果交付。" <<Pi_agent>> as Pi_agent
rectangle "==扩展生命周期与接入\\n\\n扩展在 Pi 进程内运行。会话按 ctx.cwd 装配一个 memory Host 与回环 HTTP 服务。各原生工具在同一会话消费 Host，Pi 官方 MCP 客户端交付非视图工具。" <<ToolkitPi_pluginLogic>> as ToolkitPi_pluginLogic
rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic

Pi_agent .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogic : <color:#8D8D8D>session_shutdown
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> Pi_agent : <color:#8D8D8D>unregisterMcpServer：结束连接与调用
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitMcpLogic : <color:#8D8D8D>关闭回环 HTTP
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>关闭 Scope，取消调用并释放候选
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
rectangle "==Toolkit TypeScript 产品\\n\\n拥有工程 Host、实体与业务服务及接入合同；前端与渲染器按声明边界消费。" <<Toolkit>> as Toolkit
rectangle "产品规范与参考" <<Documentation>> as Documentation {
  skinparam RectangleBorderColor<<Documentation>> #3b82f6
  skinparam RectangleFontColor<<Documentation>> #3b82f6
  skinparam RectangleBorderStyle<<Documentation>> dashed

  rectangle "==MechToolkit 发布与开发指南\\n\\n技能与对外指南作为普通文件随本仓库提交维护；不作为 tools 自举输入。可选本地 reference 资料独立于仓库结构。" <<DocumentationManual>> as DocumentationManual
}

Pi_agent .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>官方扩展加载、会话事件、MCP 连接与结果交付
Toolkit .[#8D8D8D,thickness=2].> DocumentationManual : <color:#8D8D8D>同树版本的 MechToolkit Skill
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

skinparam rectangle<<ToolkitConfigLogicPi>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicRegistration>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitMcpLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicLifecycle>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicContext>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicNative_views>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "Pi 官方扩展适配" <<ToolkitPi_plugin>> as ToolkitPi_plugin {
  skinparam RectangleBorderColor<<ToolkitPi_plugin>> #3b82f6
  skinparam RectangleFontColor<<ToolkitPi_plugin>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitPi_plugin>> dashed

  rectangle "扩展生命周期与接入" <<ToolkitPi_pluginLogic>> as ToolkitPi_pluginLogic {
    skinparam RectangleBorderColor<<ToolkitPi_pluginLogic>> #3b82f6
    skinparam RectangleFontColor<<ToolkitPi_pluginLogic>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitPi_pluginLogic>> dashed

    rectangle "==扩展工厂与 flags\\n\\n默认导出扩展工厂登记标志、事件和对 read/edit/write 的具名覆盖。端口取自 toolkit-mcp-port，0 由系统分配。工厂只登记，不打开工程。" <<ToolkitPi_pluginLogicRegistration>> as ToolkitPi_pluginLogicRegistration
    rectangle "==会话拥有的工作区资源\\n\\n根设置通过预检后按 Host、HTTP、MCP 注册顺序启动。工作区关闭按注销 MCP、取消调用、关闭 HTTP 和 Host 的顺序释放。new/resume/fork/reload 经同一开始结束事件衔接。Pi Pino 日志写 stderr。" <<ToolkitPi_pluginLogicLifecycle>> as ToolkitPi_pluginLogicLifecycle
    rectangle "==Skill 与系统提示词\\n\\nresources_discover 提供同版本的 MechToolkit Skill。before_agent_start 写入具名系统提示词区段，说明虚拟文件和 MCP 业务工具。" <<ToolkitPi_pluginLogicContext>> as ToolkitPi_pluginLogicContext
    rectangle "==原生视图工具\\n\\nread 按路径读取工程原文或派生视图。工程原文使用 Pi 官方文件读取，虚拟视图由 Host 按需生成，分页沿用 Pi。edit 复用 Pi 批量匹配并校验 Host 基准，write 经 Host 覆盖视图或创建 Canvas。" <<ToolkitPi_pluginLogicNative_views>> as ToolkitPi_pluginLogicNative_views
  }
}
rectangle "==Pi 只读参数归一化\\n\\nPiConfigSource 将 Pi 的显式端口标志归一为 ToolkitConfig，0 表示系统分配。" <<ToolkitConfigLogicPi>> as ToolkitConfigLogicPi
rectangle "MCP 协议接入" <<ToolkitMcp>> as ToolkitMcp {
  skinparam RectangleBorderColor<<ToolkitMcp>> #3b82f6
  skinparam RectangleFontColor<<ToolkitMcp>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitMcp>> dashed

  rectangle "==工具合同与 HTTP 接入\\n\\n回环 Streamable HTTP 使用官方 SDK 会话关联请求与取消。完成、取消和关闭释放对应协议资源，业务执行仍归 Host。patch 匹配在单次请求内消费视图文本与顺序编辑，业务结果交付实际变更路径、诊断及预校验的 Canvas 图片。" <<ToolkitMcpLogic>> as ToolkitMcpLogic
}
rectangle "工作区 Host" <<ToolkitHost>> as ToolkitHost {
  skinparam RectangleBorderColor<<ToolkitHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHost>> dashed

  rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
}
rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 原生 Scope，关闭释放记录。" <<ToolkitInvocations>> as ToolkitInvocations

ToolkitPi_pluginLogicRegistration .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogicLifecycle : <color:#8D8D8D>声明会话唯一工作区资源
ToolkitPi_pluginLogicRegistration .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogicContext : <color:#8D8D8D>绑定官方上下文输入
ToolkitPi_pluginLogicRegistration .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogicNative_views : <color:#8D8D8D>注册接管原生文件工具
ToolkitPi_pluginLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>绑定唯一 Host 生命周期合同
ToolkitPi_pluginLogicNative_views .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>读取并提交内存视图
ToolkitMcpLogic .[#8D8D8D,thickness=2].> ToolkitHostLogic
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitInvocations : <color:#8D8D8D>外部请求登记结果与取消；状态刷新只读取
ToolkitPi_pluginLogic .[#8D8D8D,thickness=2].> ToolkitMcpLogic : <color:#8D8D8D>启动回环 HTTP，按原生读写模式只注册其它 MCP 工具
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

skinparam rectangle<<ToolkitPi_pluginLogicRegistration>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicLifecycle>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicContext>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPi_pluginLogicNative_views>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==扩展工厂与 flags\\n\\n默认导出扩展工厂登记标志、事件和对 read/edit/write 的具名覆盖。端口取自 toolkit-mcp-port，0 由系统分配。工厂只登记，不打开工程。" <<ToolkitPi_pluginLogicRegistration>> as ToolkitPi_pluginLogicRegistration
rectangle "==会话拥有的工作区资源\\n\\n根设置通过预检后按 Host、HTTP、MCP 注册顺序启动。工作区关闭按注销 MCP、取消调用、关闭 HTTP 和 Host 的顺序释放。new/resume/fork/reload 经同一开始结束事件衔接。Pi Pino 日志写 stderr。" <<ToolkitPi_pluginLogicLifecycle>> as ToolkitPi_pluginLogicLifecycle
rectangle "==Skill 与系统提示词\\n\\nresources_discover 提供同版本的 MechToolkit Skill。before_agent_start 写入具名系统提示词区段，说明虚拟文件和 MCP 业务工具。" <<ToolkitPi_pluginLogicContext>> as ToolkitPi_pluginLogicContext
rectangle "==原生视图工具\\n\\nread 按路径读取工程原文或派生视图。工程原文使用 Pi 官方文件读取，虚拟视图由 Host 按需生成，分页沿用 Pi。edit 复用 Pi 批量匹配并校验 Host 基准，write 经 Host 覆盖视图或创建 Canvas。" <<ToolkitPi_pluginLogicNative_views>> as ToolkitPi_pluginLogicNative_views

ToolkitPi_pluginLogicRegistration .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogicLifecycle : <color:#8D8D8D>声明会话唯一工作区资源
ToolkitPi_pluginLogicRegistration .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogicContext : <color:#8D8D8D>绑定官方上下文输入
ToolkitPi_pluginLogicRegistration .[#8D8D8D,thickness=2].> ToolkitPi_pluginLogicNative_views : <color:#8D8D8D>注册接管原生文件工具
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

skinparam rectangle<<ToolkitChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAnalysis>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptContextDevice_context>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAstLocal_ast>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PureCanvasLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitProject_modelLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitChange_plan>> as ToolkitChange_plan
rectangle "==纯符号表与调用图\\n\\n基于实体快照、第一层 LocalAst 和显式平台语义生成零件方法符号表和调用图；平台输入由同一 SDK 文档提供，不消费第二层 Context 或转换依据" <<ToolkitAnalysis>> as ToolkitAnalysis
rectangle "BEScript 纯计算包" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "零件上下文层" <<ToolkitScriptContext>> as ToolkitScriptContext {
    skinparam RectangleBorderColor<<ToolkitScriptContext>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScriptContext>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScriptContext>> dashed

    rectangle "==全局变量、零件元数据与零件上下文\\n\\n承载调用方提供的变量、元数据和脚本关联；不现场查询工程。" <<ToolkitScriptContextDevice_context>> as ToolkitScriptContextDevice_context
  }
  rectangle "局部 AST 层" <<ToolkitScriptAst>> as ToolkitScriptAst {
    skinparam RectangleBorderColor<<ToolkitScriptAst>> #3b82f6
    skinparam RectangleFontColor<<ToolkitScriptAst>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitScriptAst>> dashed

    rectangle "==局部 AST\\n\\n承载局部脚本语句与源码布局；不保存跨工程身份或进程缓存。" <<ToolkitScriptAstLocal_ast>> as ToolkitScriptAstLocal_ast
  }
}
rectangle "工程格式纯计算包" <<ToolkitProject_model>> as ToolkitProject_model {
  skinparam RectangleBorderColor<<ToolkitProject_model>> #3b82f6
  skinparam RectangleFontColor<<ToolkitProject_model>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitProject_model>> dashed

  rectangle "==工程设置、路径、GUID 与权威逻辑实体\\n\\n解析工程设置、路径、GUID 与逻辑实体合同；定义 Toolkit 派生区的相对路径及归属。输入由调用方提供，不读取工程。" <<ToolkitProject_modelLogic>> as ToolkitProject_modelLogic
}
rectangle "==四向格式转换\\n\\n以 Canvas 节点为中心的纯计算。Base64 是原版旧数据兼容格式。" <<PureCanvasLogic>> as PureCanvasLogic

ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic : <color:#8D8D8D>复用实体快照与统一操作合同
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitScriptAstLocal_ast : <color:#8D8D8D>按语义修改变量、脚本及 Canvas 调用
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitScriptContextDevice_context : <color:#8D8D8D>复用有序脚本清单的格式读取
ToolkitScriptContextDevice_context .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic
ToolkitScriptContextDevice_context .[#8D8D8D,thickness=2].> ToolkitScriptAstLocal_ast
ToolkitChange_plan .[#8D8D8D,thickness=2].> PureCanvasLogic : <color:#8D8D8D>复用 Canvas 二进制与内联转换
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> PureCanvasLogic : <color:#8D8D8D>共享内联文本标记
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>只读符号表与调用图
ToolkitAnalysis .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic
ToolkitAnalysis .[#8D8D8D,thickness=2].> ToolkitScriptAstLocal_ast
ToolkitAnalysis .[#8D8D8D,thickness=2].> ToolkitScriptContextDevice_context
@enduml
`;case`frontend_canvas_display`:return`@startuml
title "02m · 前端 Canvas 与主干共享预览（设计）"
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
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Renderer>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==VSCode 宿主与 Effect 组合根\\n\\n绑定原生配置、webview 与同一 Host 生命周期；组件经具名入口获取和关闭，调用方以 try/finally 持有资源；组件按具名业务入口接受 AbortSignal，取消由所属请求 Fiber 承接。Canvas 预览订阅 Host 的具名快照，Webview 使用同一渲染引擎持续播放。" <<FrontendPlugin>> as FrontendPlugin
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 renderer。工作区持有渲染缓存与展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitPreview>> as ToolkitPreview
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<Renderer>> as Renderer

FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>文档定位源身份；同一 Host.openPreview，面板持有 take/close 资源
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>读取具名 TSX 与完整来源基准
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>按 viewport、字体及上次快照指纹请求准备
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>读取本次实际引用资源及 revision
ToolkitPreview .[#8D8D8D,thickness=2].> Renderer : <color:#8D8D8D>指纹变化才渲染首帧，交付同次几何和可选播放资料
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>工程变化驱动已有订阅；动画在 Webview 的共享绘制会话中运行
@enduml
`;case`initial_read`:return`@startuml
title "02i · 首次读取与格式交付"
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitSemantic>> as ToolkitSemantic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitConversionTs>> as ToolkitConversionTs
rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n工作区 Layer 取得共享 CanvasConversion，由同一 Canvas 节点树直接构建 TSX 视图并导入字段声明，再关联调用方的视图相对路径；反向读取当前文本并保持原实体身份、来源及完整基准。Views 唯一调度交付与持久化；缓存、资源读取和 Scope 由共享服务拥有，PNG 由 Preview/Renderer 独立交付。" <<ToolkitConversionTsx>> as ToolkitConversionTsx
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 renderer。工作区持有渲染缓存与展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitPreview>> as ToolkitPreview

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>建立监听并等待 ready；期间实际变化保持登记
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>首次完整装配与确定读取基准；后续批次复用同一实体服务按变化目录重读
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>按快照装配完整 Context 与转换依据
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>以同次快照建立整个 temp/toolkit 区域的期望声明
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>files 枚举实际产物，memory 按需读取声明的来源
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTs : <color:#8D8D8D>按声明生成零件视图
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTsx : <color:#8D8D8D>按声明生成 Canvas 视图
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>按声明生成 Canvas 首帧 PNG
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>files 经同一个交付批次执行写入与删除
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitLint>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==诊断业务\\n\\n按受控入口读取实体与同次分析，执行脚本和调用图 Lint。诊断层在工作区作用域内持有增量 TypeScript 编译程序，由 read_lint 一并交付其诊断结果。" <<ToolkitDiagnostics>> as ToolkitDiagnostics
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitAnalysisLogic>> as ToolkitAnalysisLogic
rectangle "==脚本静态检查纯计算\\n\\n消费同次结构化输入；ScriptLint 按方法绑定检查 LocalAst 与完整 Context，CallGraphLint 每次对完整分析执行一次跨方法检查，共用具名诊断合同。规则不读取工程、不重新解析或构建调用图、不持有诊断状态。" <<ToolkitLint>> as ToolkitLint

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitDiagnostics : <color:#8D8D8D>inspect：明确基准与请求
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>主动读取确定快照
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>复用同次实体读取已计算的符号与调用关系
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitLint : <color:#8D8D8D>按绑定执行 ScriptLint，再对同一完整图执行一次 CallGraphLint；交付具名诊断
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Renderer>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 renderer。工作区持有渲染缓存与展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitPreview>> as ToolkitPreview
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<Renderer>> as Renderer

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>读取具名 TSX 视图
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>交付结构化 Canvas 与明确渲染输入
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>按实际基准读取资源
ToolkitPreview .[#8D8D8D,thickness=2].> Renderer : <color:#8D8D8D>进程内 CPU 渲染并返回 PNG 与诊断
@enduml
`;case`source_refresh`:return`@startuml
title "02f · 文件变化的单侧主动驱动"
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitConversionTs>> as ToolkitConversionTs
rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n工作区 Layer 取得共享 CanvasConversion，由同一 Canvas 节点树直接构建 TSX 视图并导入字段声明，再关联调用方的视图相对路径；反向读取当前文本并保持原实体身份、来源及完整基准。Views 唯一调度交付与持久化；缓存、资源读取和 Scope 由共享服务拥有，PNG 由 Preview/Renderer 独立交付。" <<ToolkitConversionTsx>> as ToolkitConversionTsx
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 renderer。工作区持有渲染缓存与展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitPreview>> as ToolkitPreview

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>take：取得精确变化路径
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>批次刷新：单次许可内分类、重读并取得同次完整语义基准，交付派生路径及更新删除标识
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>交付同次源快照、实际派生范围
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>读取统一声明包含的来源与实际产物
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTs : <color:#8D8D8D>按声明重算零件视图
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTsx : <color:#8D8D8D>按声明重算 Canvas 视图
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>按声明重算 Canvas 首帧 PNG
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>交付整个 temp/toolkit 区域的写入和删除，完成后切换可读批次
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>按实际影响刷新已打开的展示；memory 仅按展示请求生成视图
@enduml
`;case`commit_refresh`:return`@startuml
title "02g · 候选提交与实际重读"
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitEditing>> as ToolkitEditing
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEditing : <color:#8D8D8D>提交明确候选与原读取基准
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>commit：核对基准并提交
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>实际 IO；成功或失败均重读磁盘事实
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitEditing : <color:#8D8D8D>交付同次实际重读结果及写入或重读错误
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>交付实际变化与错误；重读失败时不生成变化集合
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>重读成功时按实际变化刷新，包括写入失败或请求中断后的收尾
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitEditing>> as ToolkitEditing
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitChange_plan>> as ToolkitChange_plan
rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitAnalysisLogic>> as ToolkitAnalysisLogic

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEditing : <color:#8D8D8D>refactor：目标与原读取基准
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>读取目标、关联实体与完整语义基准
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>同次快照、分析与 RefactorChangePlanRequest
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>物化内部变更，按签发身份从候选及实际依赖准备语义输入，零写入
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>分析候选语义并校验受影响绑定，提交复用 commit
@enduml
`;case`workspace_close`:return`@startuml
title "02h · 工作区关闭与取消"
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 原生 Scope，关闭释放记录。" <<ToolkitInvocations>> as ToolkitInvocations
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitInvocations : <color:#8D8D8D>结束调用与取消等待
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>释放派生关联与转换资源
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>释放文件派生快照
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>关闭唯一监听与 IO Scope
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

skinparam rectangle<<ToolkitHostLogicAsset_commands>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicLifecycle>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicRequests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicComposition>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesCanvas_resources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesScript_sources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesAssembly>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_serviceCanvas_artifacts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHostLogicRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_serviceWriteback>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_serviceRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesView_delivery>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesCandidate_sources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区 Host" <<ToolkitHost>> as ToolkitHost {
  skinparam RectangleBorderColor<<ToolkitHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHost>> dashed

  rectangle "Host 组合根与受控入口" <<ToolkitHostLogic>> as ToolkitHostLogic {
    skinparam RectangleBorderColor<<ToolkitHostLogic>> #3b82f6
    skinparam RectangleFontColor<<ToolkitHostLogic>> #3b82f6
    skinparam RectangleBorderStyle<<ToolkitHostLogic>> dashed

    rectangle "==Host 资产命令与工程提交协调\\n\\n受理确认后保持工作区调用生命周期，向资产服务提供串行的编辑提交能力。候选固定、提交恢复映射和入库 GUID 归资产服务，编辑提交与视图刷新沿用工作区同一入口。" <<ToolkitHostLogicAsset_commands>> as ToolkitHostLogicAsset_commands
    rectangle "==唯一工作区生命周期\\n\\nHost.open 建立工作区 Scope 和唯一配置输入；Host.close 取消调用并释放实体、监听和转换缓存。" <<ToolkitHostLogicLifecycle>> as ToolkitHostLogicLifecycle
    rectangle "==受控调用入口\\n\\nHost 将请求绑定工作区 Scope，传递调用方取消信号，并把业务结果投影为调用摘要；InvocationRecords 独占调用起止事件和终态分类。" <<ToolkitHostLogicRequests>> as ToolkitHostLogicRequests
    rectangle "==服务组合根\\n\\n装配唯一 files 和 watcher，等待监听 ready 后创建实体，再装配视图与业务。视图层提供共用转换实例的发布和反向转换入口；组合根不直接依赖具体转换。所有业务入口通过同一 Host。" <<ToolkitHostLogicComposition>> as ToolkitHostLogicComposition
    rectangle "==唯一文件变化主动调度\\n\\n在唯一工作区 Scope 消费监听批次，调用实体分类与源重读，先交付 Views 派生批次，再将同次实体事实交给展示订阅。源与派生分类归 Entities，files 发布及 memory 按需交付归 Views，展示失效归订阅，绘制归 Preview/Renderer。Host 在同一工作区串行编排监听、编辑提交和资产确认的派生交付，展示登记与首次内容读取也使用此许可，防止较旧结果覆盖较新结果。提交由实体实际重读并交付变化，Host 复用该结果。请求中断后的收尾保留实际变化与错误。生命周期节点负责启动与关闭本循环。" <<ToolkitHostLogicRefresh>> as ToolkitHostLogicRefresh
  }
}
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles
rectangle "第二层：工程实体" <<ToolkitEntities>> as ToolkitEntities {
  skinparam RectangleBorderColor<<ToolkitEntities>> #3b82f6
  skinparam RectangleFontColor<<ToolkitEntities>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitEntities>> dashed

  rectangle "==Canvas 资源事实读取\\n\\n从显式快照读取资源、伴生元数据、工程设置及文件修订；只持有实体读取接口，视图和渲染共享纹理元数据解析。" <<ToolkitEntitiesCanvas_resources>> as ToolkitEntitiesCanvas_resources
  rectangle "==脚本来源批量读取\\n\\n在同一实体许可和逻辑快照下读取选定的内联与仓库来源；复用 BeScript 解析器交付 AST 及原字节。交付前统一复核正文、清单和伴生身份修订。" <<ToolkitEntitiesScript_sources>> as ToolkitEntitiesScript_sources
  rectangle "==逻辑来源与单次归属装配\\n\\nLogicalEntitySources 按格式声明读取来源。EntityDeclarations 按输入文件与目录生成实体声明并记录同次归属；EntityAssembly 收集实体和诊断，通过实体目录登记父级并生成最终快照。归属查询交付只读集合，状态仅在本次装配内存续。" <<ToolkitEntitiesAssembly>> as ToolkitEntitiesAssembly
  rectangle "==显式重读与基准交付\\n\\n接受 Host 传入的精确路径批次，在与提交共享的串行许可内分类源与派生事件并重读，交付同次源快照及实际差异。重读失败后由后续文件事件执行完整重读。" <<ToolkitEntitiesRefresh>> as ToolkitEntitiesRefresh
  rectangle "==派生区批次发布\\n\\nProjectEntities 持有发布许可；EntityViewFiles 只对照 Toolkit 派生树，拒绝范围外声明及链接改写，复核实际来源基准后交付。只有发布实际创建源层父目录时，实体层在同一许可内同步该目录事实。" <<ToolkitEntitiesView_delivery>> as ToolkitEntitiesView_delivery
  rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction
  rectangle "==文件派生实体快照\\n\\n工程文件是唯一权威；MST 持有文件派生快照和不可变逻辑快照，提供快照替换、读取及 GUID 身份查询。重读、语义装配、完整基准读取与派生文件发布由实体服务编排，不进入状态容器。" <<ToolkitEntitiesState>> as ToolkitEntitiesState
  rectangle "==内存候选读取\\n\\n以 Tree 的候选字节与路径变更覆盖实际工程读取。仅持有读取能力，记录本次语义分析发现的实际文件及目录修订，交回事务核对。" <<ToolkitEntitiesCandidate_sources>> as ToolkitEntitiesCandidate_sources
}
rectangle "第三层：视图关联与交付" <<ToolkitView_service>> as ToolkitView_service {
  skinparam RectangleBorderColor<<ToolkitView_service>> #3b82f6
  skinparam RectangleFontColor<<ToolkitView_service>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitView_service>> dashed

  rectangle "==Canvas 派生产物声明\\n\\n消费同次工作区快照与只读 Canvas、脚本来源，声明 TSX、原生字段类型，以及独立与内联 Canvas 的首帧。不切换可读批次或写入工程。" <<ToolkitView_serviceCanvas_artifacts>> as ToolkitView_serviceCanvas_artifacts
  rectangle "==视图反向转换入口\\n\\n从同一组正反向转换实例取得写回能力。编辑持有反向接口；视图生成及交付仍归发布入口，反向转换不取得工程写权限。" <<ToolkitView_serviceWriteback>> as ToolkitView_serviceWriteback
  rectangle "==唯一派生刷新\\n\\ntemp/toolkit 全树以同次实体快照及发行输入声明目录及产物，声明键是交付和清理共同使用的产物路径。启动、提交、监听与恢复均重建完整期望树，经实体递归对照并交付。files 将 Canvas 首帧、编辑视图、带真实方法注释的渲染参考和可编译的节点声明一起交付，再切换可读批次。memory 复用声明按需计算指定视图。展示消费本次依赖影响。" <<ToolkitView_serviceRefresh>> as ToolkitView_serviceRefresh
}
rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 原生 Scope，关闭释放记录。" <<ToolkitInvocations>> as ToolkitInvocations

ToolkitHostLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitHostLogicRequests : <color:#8D8D8D>启动预检经同一工作区调用作用域
ToolkitHostLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitHostLogicComposition : <color:#8D8D8D>建立与释放同一工作区服务
ToolkitHostLogicLifecycle .[#8D8D8D,thickness=2].> ToolkitHostLogicRefresh : <color:#8D8D8D>启动工作区 Scope 内的单一监听消费
ToolkitHostLogicComposition .[#8D8D8D,thickness=2].> ToolkitHostLogicRefresh : <color:#8D8D8D>注入同一工作区共享实例
ToolkitHostLogicRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesRefresh : <color:#8D8D8D>交付精确变化路径，接收源重读及派生分类结果
ToolkitEntitiesRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesState : <color:#8D8D8D>比较实际重读前后的逻辑实体事实
ToolkitEntitiesRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>重建后核对待恢复提交的预期效果
ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitEntitiesState : <color:#8D8D8D>提交收尾重读实际文件并更新快照或错误结果
ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitEntitiesCandidate_sources : <color:#8D8D8D>从暂存变更和实际文件取得语义读取基准
ToolkitHostLogicComposition .[#8D8D8D,thickness=2].> ToolkitView_serviceWriteback : <color:#8D8D8D>把单独的反向能力注入 Editing
ToolkitHostLogicRefresh .[#8D8D8D,thickness=2].> ToolkitView_serviceRefresh : <color:#8D8D8D>按同次源快照与派生路径发布
ToolkitView_serviceRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesView_delivery : <color:#8D8D8D>交付整棵派生声明；源文件仍由编辑事务提交
ToolkitHostLogicRequests .[#8D8D8D,thickness=2].> ToolkitInvocations : <color:#8D8D8D>委托请求登记、取消分类与终态记录
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>Host 装配并单一消费文件变化；工程业务 IO 归实体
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

skinparam rectangle<<ToolkitLanguage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitLint>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==语言查询业务\\n\\n输入工程相对文档标识、文本版本、完整基准与取消信号，按查询种类接收位置或文档范围；读取同次实体、分析和诊断，交付定义、引用、悬停、诊断、文档链接、符号及语义 token。文档来源与方法绑定分别确定；共享源码查询保留全部实际引用作用域，零件视图使用对应绑定。结果携带文档版本和实际依赖，源定位与生成视图坐标按真实映射交付；LSP 接入层只转换标准消息。实体层拥有工程状态，查询结果不产生第二状态树。" <<ToolkitLanguage>> as ToolkitLanguage
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==诊断业务\\n\\n按受控入口读取实体与同次分析，执行脚本和调用图 Lint。诊断层在工作区作用域内持有增量 TypeScript 编译程序，由 read_lint 一并交付其诊断结果。" <<ToolkitDiagnostics>> as ToolkitDiagnostics
rectangle "仅缓存状态的转换服务" <<ToolkitConversion>> as ToolkitConversion {
  skinparam RectangleBorderColor<<ToolkitConversion>> #3b82f6
  skinparam RectangleFontColor<<ToolkitConversion>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitConversion>> dashed

  rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitConversionTs>> as ToolkitConversionTs
  rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n工作区 Layer 取得共享 CanvasConversion，由同一 Canvas 节点树直接构建 TSX 视图并导入字段声明，再关联调用方的视图相对路径；反向读取当前文本并保持原实体身份、来源及完整基准。Views 唯一调度交付与持久化；缓存、资源读取和 Scope 由共享服务拥有，PNG 由 Preview/Renderer 独立交付。" <<ToolkitConversionTsx>> as ToolkitConversionTsx
  rectangle "==Canvas 与 TSX 片段双向转换\\n\\nCanvas 实体、Base64 与 Hjson 和 TSX 六向互转，并从同一节点树生成独立视图；资源读取经实体层，唯一原生 Effect Cache 归工作区 Scope，按方向、输入和文件 revision 失效。转换不读取像素、不算内容摘要。" <<ToolkitConversionCanvas>> as ToolkitConversionCanvas
}
rectangle "==脚本静态检查纯计算\\n\\n消费同次结构化输入；ScriptLint 按方法绑定检查 LocalAst 与完整 Context，CallGraphLint 每次对完整分析执行一次跨方法检查，共用具名诊断合同。规则不读取工程、不重新解析或构建调用图、不持有诊断状态。" <<ToolkitLint>> as ToolkitLint
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles
rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitSemantic>> as ToolkitSemantic
rectangle "纯符号表与调用图" <<ToolkitAnalysis>> as ToolkitAnalysis {
  skinparam RectangleBorderColor<<ToolkitAnalysis>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAnalysis>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAnalysis>> dashed

  rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitAnalysisLogic>> as ToolkitAnalysisLogic
}

ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>从同次快照与脚本 AST 构造符号表及调用图
ToolkitSemantic .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>符号表与调用图
ToolkitConversionCanvas .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>实体输入与资源依赖
ToolkitConversionTs .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>转换读取原版零件及基准，具名视图保留源身份，反向结果由原版实体交付
ToolkitConversionTsx .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>独立 Canvas 与视图实体
ToolkitConversionTsx .[#8D8D8D,thickness=2].> ToolkitConversionCanvas : <color:#8D8D8D>共享节点转换与工作区缓存
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>消费已解析的公开调用接口
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTs : <color:#8D8D8D>装配并共享零件视图生成和反向转换
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTsx : <color:#8D8D8D>装配并共享独立 Canvas TSX 生成和反向转换
ToolkitLint .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>分析结果
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>诊断主动读取实体快照
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>读取已装配的零件上下文
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitLint : <color:#8D8D8D>调用纯检查，诊断状态归 Diagnostics
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>共享实体服务与完整读取基准
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>读取同次分析的绑定与调用关系
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>按发布路径读取交付的 TS 视图身份、基准和坐标
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitLint : <color:#8D8D8D>保留纯检查诊断及来源
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitDiagnostics : <color:#8D8D8D>用本次查询已校验的快照计算诊断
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

skinparam rectangle<<ToolkitEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesCanvas_resources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesScript_sources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesAssembly>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_serviceWriteback>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_serviceCanvas_artifacts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_serviceRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAnalysisLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesRefresh>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesView_delivery>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesTransaction>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntitiesCandidate_sources>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitEditing>> as ToolkitEditing
rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitConversionTs>> as ToolkitConversionTs
rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n工作区 Layer 取得共享 CanvasConversion，由同一 Canvas 节点树直接构建 TSX 视图并导入字段声明，再关联调用方的视图相对路径；反向读取当前文本并保持原实体身份、来源及完整基准。Views 唯一调度交付与持久化；缓存、资源读取和 Scope 由共享服务拥有，PNG 由 Preview/Renderer 独立交付。" <<ToolkitConversionTsx>> as ToolkitConversionTsx
rectangle "第二层：工程实体" <<ToolkitEntities>> as ToolkitEntities {
  skinparam RectangleBorderColor<<ToolkitEntities>> #3b82f6
  skinparam RectangleFontColor<<ToolkitEntities>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitEntities>> dashed

  rectangle "==Canvas 资源事实读取\\n\\n从显式快照读取资源、伴生元数据、工程设置及文件修订；只持有实体读取接口，视图和渲染共享纹理元数据解析。" <<ToolkitEntitiesCanvas_resources>> as ToolkitEntitiesCanvas_resources
  rectangle "==脚本来源批量读取\\n\\n在同一实体许可和逻辑快照下读取选定的内联与仓库来源；复用 BeScript 解析器交付 AST 及原字节。交付前统一复核正文、清单和伴生身份修订。" <<ToolkitEntitiesScript_sources>> as ToolkitEntitiesScript_sources
  rectangle "==逻辑来源与单次归属装配\\n\\nLogicalEntitySources 按格式声明读取来源。EntityDeclarations 按输入文件与目录生成实体声明并记录同次归属；EntityAssembly 收集实体和诊断，通过实体目录登记父级并生成最终快照。归属查询交付只读集合，状态仅在本次装配内存续。" <<ToolkitEntitiesAssembly>> as ToolkitEntitiesAssembly
  rectangle "==显式重读与基准交付\\n\\n接受 Host 传入的精确路径批次，在与提交共享的串行许可内分类源与派生事件并重读，交付同次源快照及实际差异。重读失败后由后续文件事件执行完整重读。" <<ToolkitEntitiesRefresh>> as ToolkitEntitiesRefresh
  rectangle "==派生区批次发布\\n\\nProjectEntities 持有发布许可；EntityViewFiles 只对照 Toolkit 派生树，拒绝范围外声明及链接改写，复核实际来源基准后交付。只有发布实际创建源层父目录时，实体层在同一许可内同步该目录事实。" <<ToolkitEntitiesView_delivery>> as ToolkitEntitiesView_delivery
  rectangle "==提交与实际重读\\n\\n内部持有 EntityChange 和磁盘提交，向 Editing 交付只含读取基准、变更 Canvas 和补充实际依赖能力的候选。签发它的实体服务在同一许可内核对身份与完整基准、写入并重读。按提交标识保留写入与重读阶段结果。重读失败时在同一实体服务重建后核对实际文件、目录、资源身份和引用，向 Host 交付实际变化或冲突。" <<ToolkitEntitiesTransaction>> as ToolkitEntitiesTransaction
  rectangle "==文件派生实体快照\\n\\n工程文件是唯一权威；MST 持有文件派生快照和不可变逻辑快照，提供快照替换、读取及 GUID 身份查询。重读、语义装配、完整基准读取与派生文件发布由实体服务编排，不进入状态容器。" <<ToolkitEntitiesState>> as ToolkitEntitiesState
  rectangle "==内存候选读取\\n\\n以 Tree 的候选字节与路径变更覆盖实际工程读取。仅持有读取能力，记录本次语义分析发现的实际文件及目录修订，交回事务核对。" <<ToolkitEntitiesCandidate_sources>> as ToolkitEntitiesCandidate_sources
}
rectangle "第三层：视图关联与交付" <<ToolkitView_service>> as ToolkitView_service {
  skinparam RectangleBorderColor<<ToolkitView_service>> #3b82f6
  skinparam RectangleFontColor<<ToolkitView_service>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitView_service>> dashed

  rectangle "==视图反向转换入口\\n\\n从同一组正反向转换实例取得写回能力。编辑持有反向接口；视图生成及交付仍归发布入口，反向转换不取得工程写权限。" <<ToolkitView_serviceWriteback>> as ToolkitView_serviceWriteback
  rectangle "==Canvas 派生产物声明\\n\\n消费同次工作区快照与只读 Canvas、脚本来源，声明 TSX、原生字段类型，以及独立与内联 Canvas 的首帧。不切换可读批次或写入工程。" <<ToolkitView_serviceCanvas_artifacts>> as ToolkitView_serviceCanvas_artifacts
  rectangle "==唯一派生刷新\\n\\ntemp/toolkit 全树以同次实体快照及发行输入声明目录及产物，声明键是交付和清理共同使用的产物路径。启动、提交、监听与恢复均重建完整期望树，经实体递归对照并交付。files 将 Canvas 首帧、编辑视图、带真实方法注释的渲染参考和可编译的节点声明一起交付，再切换可读批次。memory 复用声明按需计算指定视图。展示消费本次依赖影响。" <<ToolkitView_serviceRefresh>> as ToolkitView_serviceRefresh
}
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitChange_plan>> as ToolkitChange_plan
rectangle "纯符号表与调用图" <<ToolkitAnalysis>> as ToolkitAnalysis {
  skinparam RectangleBorderColor<<ToolkitAnalysis>> #3b82f6
  skinparam RectangleFontColor<<ToolkitAnalysis>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitAnalysis>> dashed

  rectangle "==纯分析计算\\n\\n消费实体快照、第一层 LocalAst 及显式平台核心类型、方法签名和回调规则，生成零件级符号表、调用边与未解析诊断；平台数据由实体读取时从宿主提供的 SDK 文档准备，不读取文件、不持有状态" <<ToolkitAnalysisLogic>> as ToolkitAnalysisLogic
}
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles

ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>交付同次快照、分析及读取基准，取得统一实体操作
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>核对原始与候选的符号和调用诊断
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitAnalysisLogic : <color:#8D8D8D>只读符号表与调用图
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>复用实体提交、重读及工程恢复
ToolkitEntitiesRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesState : <color:#8D8D8D>比较实际重读前后的逻辑实体事实
ToolkitEntitiesRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesTransaction : <color:#8D8D8D>重建后核对待恢复提交的预期效果
ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitEntitiesState : <color:#8D8D8D>提交收尾重读实际文件并更新快照或错误结果
ToolkitEntitiesTransaction .[#8D8D8D,thickness=2].> ToolkitEntitiesCandidate_sources : <color:#8D8D8D>从暂存变更和实际文件取得语义读取基准
ToolkitView_serviceRefresh .[#8D8D8D,thickness=2].> ToolkitEntitiesView_delivery : <color:#8D8D8D>交付整棵派生声明；源文件仍由编辑事务提交
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
@enduml
`;case`preview_flow`:return`@startuml
title "02e · 具名视图与资源到 PNG"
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
skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Renderer>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==VSCode 宿主与 Effect 组合根\\n\\n绑定原生配置、webview 与同一 Host 生命周期；组件经具名入口获取和关闭，调用方以 try/finally 持有资源；组件按具名业务入口接受 AbortSignal，取消由所属请求 Fiber 承接。Canvas 预览订阅 Host 的具名快照，Webview 使用同一渲染引擎持续播放。" <<FrontendPlugin>> as FrontendPlugin
rectangle "工作区 Host" <<ToolkitHost>> as ToolkitHost {
  skinparam RectangleBorderColor<<ToolkitHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHost>> dashed

  rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
}
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 renderer。工作区持有渲染缓存与展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitPreview>> as ToolkitPreview
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==Canvas CPU 渲染引擎\\n\\nCanvasDocument、viewport、资源字节、调色板和字体确定共享布局及绘制。Host 用同一会话输出 PNG 及节点几何；播放在 Webview 复用布局和绘制资源。" <<Renderer>> as Renderer

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>组合根装配工作区共享预览
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>Host 主动重读实体；WorkspaceServices 读取状态
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>预览只读实体资源
ToolkitPreview .[#8D8D8D,thickness=2].> Renderer : <color:#8D8D8D>复用唯一渲染引擎
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitHostLogic : <color:#8D8D8D>启动会话并通过同一宿主读取发行资源
FrontendPlugin .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>消费同一次展示交付并释放订阅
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

skinparam rectangle<<ToolkitScriptConversionFirst>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAstLocal_ast>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptTextCode_file>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptTextVocabulary>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsBescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "三层纯转换设计" <<ToolkitScriptConversion>> as ToolkitScriptConversion {
  skinparam RectangleBorderColor<<ToolkitScriptConversion>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptConversion>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptConversion>> dashed

  rectangle "==BEScript 文本与局部 AST 转换\\n\\nIssue 45 的实现归属：唯一正文词法、控制结构、调用与反向序列化入口；依赖文本合同和局部 AST，不依赖 Host" <<ToolkitScriptConversionFirst>> as ToolkitScriptConversionFirst
}
rectangle "局部 AST 层" <<ToolkitScriptAst>> as ToolkitScriptAst {
  skinparam RectangleBorderColor<<ToolkitScriptAst>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptAst>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptAst>> dashed

  rectangle "==局部 AST\\n\\n承载局部脚本语句与源码布局；不保存跨工程身份或进程缓存。" <<ToolkitScriptAstLocal_ast>> as ToolkitScriptAstLocal_ast
}
rectangle "原版文本层" <<ToolkitScriptText>> as ToolkitScriptText {
  skinparam RectangleBorderColor<<ToolkitScriptText>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptText>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptText>> dashed

  rectangle "==.code 文件\\n\\n解析文件版本、头部与原始正文；正文语义交由第一层转换。" <<ToolkitScriptTextCode_file>> as ToolkitScriptTextCode_file
  rectangle "==类型与转义\\n\\n定义 BEScript 词汇类型与有限转义；不解析控制结构或读取工程。" <<ToolkitScriptTextVocabulary>> as ToolkitScriptTextVocabulary
}
rectangle "==BEScript 内部格式\\n\\n约束文本、AST 和 TS 转换的保真行为；不承担 Host 生命周期。" <<SpecificationsBescript>> as SpecificationsBescript

ToolkitScriptConversionFirst .[#8D8D8D,thickness=2].> ToolkitScriptTextVocabulary
ToolkitScriptConversionFirst .[#8D8D8D,thickness=2].> ToolkitScriptTextCode_file
ToolkitScriptTextCode_file .[#8D8D8D,thickness=2].> ToolkitScriptTextVocabulary
ToolkitScriptConversionFirst .[#8D8D8D,thickness=2].> ToolkitScriptAstLocal_ast
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> ToolkitScriptTextVocabulary
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> ToolkitScriptTextCode_file
ToolkitScriptConversionFirst .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptTextVocabulary .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptTextCode_file .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> SpecificationsBescript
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

skinparam rectangle<<ToolkitProject_modelTests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptConversionSecond>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptContextDevice_context>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptAstLocal_ast>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PureCanvasLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitProject_modelLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsBescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "三层纯转换设计" <<ToolkitScriptConversion>> as ToolkitScriptConversion {
  skinparam RectangleBorderColor<<ToolkitScriptConversion>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptConversion>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptConversion>> dashed

  rectangle "==Context 与 TS DTO 业务转换\\n\\nDeviceTsConverter 只在零件 Context 和独立 TsViewAst DTO 树之间转换。写回显式接收原 Context 和 basis。树内节点表达禁用语法。调用由唯一压缩表或目标签名确定，内联 Canvas 在常量映射中转换。" <<ToolkitScriptConversionSecond>> as ToolkitScriptConversionSecond
}
rectangle "==工程格式测试\\n\\n验证工程格式纯计算的合法、非法与保真行为；不修改源夹具。" <<ToolkitProject_modelTests>> as ToolkitProject_modelTests
rectangle "零件上下文层" <<ToolkitScriptContext>> as ToolkitScriptContext {
  skinparam RectangleBorderColor<<ToolkitScriptContext>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptContext>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptContext>> dashed

  rectangle "==全局变量、零件元数据与零件上下文\\n\\n承载调用方提供的变量、元数据和脚本关联；不现场查询工程。" <<ToolkitScriptContextDevice_context>> as ToolkitScriptContextDevice_context
}
rectangle "局部 AST 层" <<ToolkitScriptAst>> as ToolkitScriptAst {
  skinparam RectangleBorderColor<<ToolkitScriptAst>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScriptAst>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScriptAst>> dashed

  rectangle "==局部 AST\\n\\n承载局部脚本语句与源码布局；不保存跨工程身份或进程缓存。" <<ToolkitScriptAstLocal_ast>> as ToolkitScriptAstLocal_ast
}
rectangle "==四向格式转换\\n\\n以 Canvas 节点为中心的纯计算。Base64 是原版旧数据兼容格式。" <<PureCanvasLogic>> as PureCanvasLogic
rectangle "==工程设置、路径、GUID 与权威逻辑实体\\n\\n解析工程设置、路径、GUID 与逻辑实体合同；定义 Toolkit 派生区的相对路径及归属。输入由调用方提供，不读取工程。" <<ToolkitProject_modelLogic>> as ToolkitProject_modelLogic
rectangle "==BEScript 内部格式\\n\\n约束文本、AST 和 TS 转换的保真行为；不承担 Host 生命周期。" <<SpecificationsBescript>> as SpecificationsBescript

ToolkitScriptConversionSecond .[#8D8D8D,thickness=2].> ToolkitScriptAstLocal_ast
ToolkitScriptConversionSecond .[#8D8D8D,thickness=2].> ToolkitScriptContextDevice_context
ToolkitScriptContextDevice_context .[#8D8D8D,thickness=2].> ToolkitScriptAstLocal_ast
ToolkitScriptConversionSecond .[#8D8D8D,thickness=2].> PureCanvasLogic
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> PureCanvasLogic : <color:#8D8D8D>共享内联文本标记
ToolkitScriptConversionSecond .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic
ToolkitScriptContextDevice_context .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic
ToolkitProject_modelTests .[#8D8D8D,thickness=2].> ToolkitProject_modelLogic
ToolkitScriptConversionSecond .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptAstLocal_ast .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitScriptContextDevice_context .[#8D8D8D,thickness=2].> SpecificationsBescript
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScriptConversionThird>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<SpecificationsBescript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区 Host" <<ToolkitHost>> as ToolkitHost {
  skinparam RectangleBorderColor<<ToolkitHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHost>> dashed

  rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
}
rectangle "仅缓存状态的转换服务" <<ToolkitConversion>> as ToolkitConversion {
  skinparam RectangleBorderColor<<ToolkitConversion>> #3b82f6
  skinparam RectangleFontColor<<ToolkitConversion>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitConversion>> dashed

  rectangle "==Canvas 与 TSX 片段双向转换\\n\\nCanvas 实体、Base64 与 Hjson 和 TSX 六向互转，并从同一节点树生成独立视图；资源读取经实体层，唯一原生 Effect Cache 归工作区 Scope，按方向、输入和文件 revision 失效。转换不读取像素、不算内容摘要。" <<ToolkitConversionCanvas>> as ToolkitConversionCanvas
  rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitConversionTs>> as ToolkitConversionTs
}
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "BEScript 纯计算包" <<ToolkitScript>> as ToolkitScript {
  skinparam RectangleBorderColor<<ToolkitScript>> #3b82f6
  skinparam RectangleFontColor<<ToolkitScript>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitScript>> dashed

  rectangle "==官方 TS 适配、整树打印与定位\\n\\nTsSyntax 在独立 DTO 与官方 AST 间转换，独占注释解释。官方 parser、factory、printer 直接处理完整 AST；生成时以同一次 DTO 和打印文本交付来源与位置。写回只解析编辑文本，并按原视图已交付的范围移动来源引用。" <<ToolkitScriptConversionThird>> as ToolkitScriptConversionThird
}
rectangle "==BEScript 内部格式\\n\\n约束文本、AST 和 TS 转换的保真行为；不承担 Host 生命周期。" <<SpecificationsBescript>> as SpecificationsBescript

ToolkitConversionTs .[#8D8D8D,thickness=2].> ToolkitScriptConversionThird : <color:#8D8D8D>官方 TS 解析打印合同
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>交付同次源快照与派生纠偏路径，汇总实际发布错误
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTs : <color:#8D8D8D>装配并共享零件视图生成和反向转换
ToolkitScriptConversionThird .[#8D8D8D,thickness=2].> SpecificationsBescript
ToolkitConversionTs .[#8D8D8D,thickness=2].> SpecificationsBescript
@enduml
`;case`index`:return`@startuml
title "01 · 产品总览"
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
skinparam rectangle<<Toolkit>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Canvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<Pure>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==单一前端扩展\\n\\n提供 VS Code 配置、侧栏与 Host 接入；领域状态保留在 Toolkit。" <<Frontend>> as Frontend
rectangle "==Toolkit TypeScript 产品\\n\\n拥有工程 Host、实体与业务服务及接入合同；前端与渲染器按声明边界消费。" <<Toolkit>> as Toolkit
rectangle "==Canvas 渲染产品\\n\\n组织 Canvas 渲染行为验证；正式渲染逻辑由 renderer 拥有。" <<Canvas>> as Canvas
rectangle "==业务纯计算\\n\\n无状态纯函数。完整输入由调用者提供，同样输入产生同样结果，不读取文件、网络、配置、环境变量、当前时间或进程全局状态。" <<Pure>> as Pure

Frontend .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>[...]
Toolkit .[#8D8D8D,thickness=2].> Frontend : <color:#8D8D8D>通过原生配置适配验证当前值、边界与读取失败
Frontend .[#8D8D8D,thickness=2].> Pure : <color:#8D8D8D>生成扩展测试使用的原生 Canvas 文件
Toolkit .[#8D8D8D,thickness=2].> Pure : <color:#8D8D8D>[...]
Pure .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>读取只读 Canvas 测试语料
Toolkit .[#8D8D8D,thickness=2].> Canvas : <color:#8D8D8D>[...]
Canvas .[#8D8D8D,thickness=2].> Toolkit : <color:#8D8D8D>[...]
Canvas .[#8D8D8D,thickness=2].> Pure : <color:#8D8D8D>[...]
@enduml
`;case`runtime`:return`@startuml
title "02 · Toolkit Runtime"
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

skinparam rectangle<<ToolkitPi_plugin>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitLint_tests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitLanguage_tests>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitHost>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitRelease_inputs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitLint_test_support>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitInvocations>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitWorkspace_fixtures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCompute_fixtures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitMcp>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssets>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitLanguage>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_generation>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_processing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAsset_candidates>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConfig>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitLint>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversion>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitCompute>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPerformance>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAnalysis>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitScript>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitProject_model>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Pi 官方扩展适配\\n\\nPi 直接装载的扩展包。交付独立 Host 所需的固定 SDK、字体、CanvasKit 和同版本 MechToolkit Skill。" <<ToolkitPi_plugin>> as ToolkitPi_plugin
rectangle "==脚本静态检查合同测试\\n\\n以真实解析、完整零件 Context 和调用分析验证规则结果、来源定位、多绑定作用域、直接及潜在递归，以独立预期与属性输入验证错误发现能力。" <<ToolkitLint_tests>> as ToolkitLint_tests
rectangle "==语言查询合同测试\\n\\n真实实体与诊断 Layer 装配，验证缺少 SDK 时的请求保真及源工程零写入。" <<ToolkitLanguage_tests>> as ToolkitLanguage_tests
rectangle "==工作区 Host\\n\\n拥有单工作区服务生命周期、共享装配与受控入口；领域事实由实体服务提供。" <<ToolkitHost>> as ToolkitHost
rectangle "==发行资源装配\\n\\nVS Code 与 Pi 提供各自发行包路径，共用 SDK、字体、WASM 和播放器的加载入口。向两个宿主交付启动输入，运行中的 Host 不调用加载器。" <<ToolkitRelease_inputs>> as ToolkitRelease_inputs
rectangle "==纯检查结构化测试输入\\n\\n复用正式解析器和分析器构造共享源码及多零件绑定；只持有测试所需的显式工程模型。" <<ToolkitLint_test_support>> as ToolkitLint_test_support
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitEditing>> as ToolkitEditing
rectangle "==调用记录与取消\\n\\nHost 单侧提交具名开始和结束事件。本服务在同一工作区 Scope 保存调用标识、时间、结果状态、诊断和查询、编辑及资产操作的具名摘要，向日志和侧栏交付同一只读记录。业务执行及取消归 Host 原生 Scope，关闭释放记录。" <<ToolkitInvocations>> as ToolkitInvocations
rectangle "==共享工程测试夹具\\n\\n向文件、视图、Canvas、语言和前端的行为测试交付独占的工程文件服务与实际素材语料。由各测试持有和关闭，不参与 Host 运行时装配。" <<ToolkitWorkspace_fixtures>> as ToolkitWorkspace_fixtures
rectangle "==线程池行为测试输入\\n\\n提供可控制完成时机的两种 Worker 任务，仅用于验证并行、取消与关闭。" <<ToolkitCompute_fixtures>> as ToolkitCompute_fixtures
rectangle "==MCP 协议接入\\n\\n提供协议工具与传输接入；领域操作经 Host，不直接访问工程文件。预览消费 Host 的 PNG，资产结果消费任务交付的已校验原图及实际 MIME，协议边界编码原生图像内容。" <<ToolkitMcp>> as ToolkitMcp
rectangle "==生成任务与候选选择\\n\\n持有 Host 生命周期内的生成任务、候选及其暂存，装配处理依赖。明确确认固定候选文件与导入意图，通过宿主提供的唯一编辑提交能力取得实体重读结果，资产服务据此核对 GUID 和结清候选。" <<ToolkitAssets>> as ToolkitAssets
rectangle "==语言查询业务\\n\\n输入工程相对文档标识、文本版本、完整基准与取消信号，按查询种类接收位置或文档范围；读取同次实体、分析和诊断，交付定义、引用、悬停、诊断、文档链接、符号及语义 token。文档来源与方法绑定分别确定；共享源码查询保留全部实际引用作用域，零件视图使用对应绑定。结果携带文档版本和实际依赖，源定位与生成视图坐标按真实映射交付；LSP 接入层只转换标准消息。实体层拥有工程状态，查询结果不产生第二状态树。" <<ToolkitLanguage>> as ToolkitLanguage
rectangle "==生成能力与远端执行\\n\\n能力定义输入角色、输出分组和验收语义。工作流绑定选择对应提供者的原生 graph。Toolkit 侧复用 Node.js、Effect 和 CanvasKit。生成、处理和打包避免新增 Python 运行时、包、子进程或本地 ComfyUI。" <<ToolkitAsset_generation>> as ToolkitAsset_generation
rectangle "==贴图合成、产物校验与切片预览\\n\\n按明确业务约束合成贴图或校验具名候选，交付实际解码和测量结果。九宫格预览按候选内固定参数装配现有 CanvasDocument 并复用 CPU renderer。" <<ToolkitAsset_processing>> as ToolkitAsset_processing
rectangle "==工程外字节暂存\\n\\n工作区内唯一暂存职责。保存请求输入及生成输出字节，交付可重读标识。输入与输出分别按各自寿命释放。候选的业务身份、成员关系和有效性由资产任务记录管理。" <<ToolkitAsset_candidates>> as ToolkitAsset_candidates
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitChange_plan>> as ToolkitChange_plan
rectangle "==诊断业务\\n\\n按受控入口读取实体与同次分析，执行脚本和调用图 Lint。诊断层在工作区作用域内持有增量 TypeScript 编译程序，由 read_lint 一并交付其诊断结果。" <<ToolkitDiagnostics>> as ToolkitDiagnostics
rectangle "==配置来源抽象与实现\\n\\n定义只读配置来源合同；默认值由前端原生配置声明。" <<ToolkitConfig>> as ToolkitConfig
rectangle "==脚本静态检查纯计算\\n\\n消费同次结构化输入；ScriptLint 按方法绑定检查 LocalAst 与完整 Context，CallGraphLint 每次对完整分析执行一次跨方法检查，共用具名诊断合同。规则不读取工程、不重新解析或构建调用图、不持有诊断状态。" <<ToolkitLint>> as ToolkitLint
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 renderer。工作区持有渲染缓存与展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitPreview>> as ToolkitPreview
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==仅缓存状态的转换服务\\n\\n组织共享转换缓存与完整语义输入；工程文件是唯一权威，实体层负责文件派生快照和写入。" <<ToolkitConversion>> as ToolkitConversion
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==工作区 CPU 计算池\\n\\n每个 Host Scope 装配一个 Piscina 实例。按任务名提交可复制值；Worker 运行已有纯算法并交付值。状态变更和发布归工作区服务。" <<ToolkitCompute>> as ToolkitCompute
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles
rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitSemantic>> as ToolkitSemantic
rectangle "==运行时性能观测\\n\\n调用与启动各自拥有计时上下文；采集单调耗时和有界阶段计数，交付给现有日志与调用终态。" <<ToolkitPerformance>> as ToolkitPerformance
rectangle "==纯符号表与调用图\\n\\n基于实体快照、第一层 LocalAst 和显式平台语义生成零件方法符号表和调用图；平台输入由同一 SDK 文档提供，不消费第二层 Context 或转换依据" <<ToolkitAnalysis>> as ToolkitAnalysis
rectangle "==BEScript 纯计算包\\n\\n数据合同与三层纯转换设计分开登记；纯转换函数不读取工程或拥有跨请求缓存，TS 视图转换服务传入完整语义依据" <<ToolkitScript>> as ToolkitScript
rectangle "==工程格式纯计算包\\n\\n提供工程格式数据合同和纯计算；不持有 IO、Host 或实体运行状态。" <<ToolkitProject_model>> as ToolkitProject_model

ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitAsset_generation : <color:#8D8D8D>复用生成和评阅的输入与结果合同
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitAsset_processing : <color:#8D8D8D>复用候选测量及预览合同
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitAsset_candidates : <color:#8D8D8D>暂存并释放工作区候选
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitConfig : <color:#8D8D8D>复用资产能力定义
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>把候选测量转换为工程导入所需的几何和字节
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>只消费实体提交恢复合同
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>按重读事实交付已入库 GUID
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitAssets : <color:#8D8D8D>[...]
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitAssets : <color:#8D8D8D>复用资产任务的状态值，协议仅负责输出编码
ToolkitAsset_generation .[#8D8D8D,thickness=2].> ToolkitConfig : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitAsset_generation : <color:#8D8D8D>验证请求和实际工作流产物
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitAsset_processing : <color:#8D8D8D>验证真实内容与切片结果
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitAsset_candidates : <color:#8D8D8D>验证流式暂存和释放
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitConfig : <color:#8D8D8D>验证公开参数和独立凭据
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitConfig : <color:#8D8D8D>官方显式参数进入统一只读配置
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>交付同次快照、分析及读取基准，取得统一实体操作
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>编辑候选经唯一实体入口提交
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>纯变更计划使用当前逻辑实体快照
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitPerformance
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>验证候选零件的转换上下文
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>核对原始与候选的符号和调用诊断
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitEditing : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>验证格式编辑、显式操作及重构计划交付的操作与读取基准
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitLint
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitLanguage : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitInvocations : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitProject_model
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>独立序列化验证实体反向语义
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitWorkspace_fixtures : <color:#8D8D8D>复用独占文件测试工程及写入统计
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitPerformance
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitCompute : <color:#8D8D8D>在同一工作区 Scope 建立和销毁有界 CPU 池
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>真实分析和三层往返验证共享源码、跨零件依赖与机械核心
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitConversion : <color:#8D8D8D>验证完整 TSX 正向装配、反向转换与真实文件写回
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>运行实际符号与调用分析验证零件语义装配
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitDiagnostics : <color:#8D8D8D>[...]
ToolkitHost .[#8D8D8D,thickness=2].> ToolkitMcp : <color:#8D8D8D>实际调用 patch 匹配空壳验证明确失败与顺序输入保真
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitHost : <color:#8D8D8D>[...]
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitHost
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitRelease_inputs : <color:#8D8D8D>加载 Pi 包内的运行时资源
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>读取和提交具名派生视图
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>对照视图依赖基准及派生区定义
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>发现 Skill 和启动会话前共用根设置预检
ToolkitPi_plugin .[#8D8D8D,thickness=2].> ToolkitMcp : <color:#8D8D8D>启动回环 HTTP，按原生读写模式只注册其它 MCP 工具
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>只引用格式实体和读取基准；不调用实体服务或建立 Tree
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>复用实体快照与统一操作合同
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>只读符号表与调用图
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitChange_plan
ToolkitLint .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitLint .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>分析结果
ToolkitLint_tests .[#8D8D8D,thickness=2].> ToolkitLint : <color:#8D8D8D>验证方法规则和完整图规则
ToolkitLint_test_support .[#8D8D8D,thickness=2].> ToolkitLint : <color:#8D8D8D>构造纯检查输入
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitLint : <color:#8D8D8D>保留纯检查诊断及来源
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitLint : <color:#8D8D8D>调用纯检查，诊断状态归 Diagnostics
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitLint
ToolkitLint_tests .[#8D8D8D,thickness=2].> ToolkitLint_test_support : <color:#8D8D8D>真实结构化测试输入
ToolkitLint_tests .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>消费共享 AST 类型
ToolkitLint_tests .[#8D8D8D,thickness=2].> ToolkitAnalysis
ToolkitLint_test_support .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>真实逻辑实体
ToolkitLint_test_support .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitLint_test_support .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>同次符号和调用分析
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>共享实体服务与完整读取基准
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>按发布路径读取交付的 TS 视图身份、基准和坐标
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>定位工程文档的来源实体
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>共享调用位置的源码字段键
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>读取同次分析的绑定与调用关系
ToolkitLanguage .[#8D8D8D,thickness=2].> ToolkitDiagnostics : <color:#8D8D8D>用本次查询已校验的快照计算诊断
ToolkitLanguage_tests .[#8D8D8D,thickness=2].> ToolkitLanguage : <color:#8D8D8D>真实装配与四类请求执行
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitLanguage
ToolkitLanguage_tests .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>建立真实实体 Layer
ToolkitLanguage_tests .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>装配真实视图 Layer
ToolkitLanguage_tests .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>读取实际文件修订
ToolkitLanguage_tests .[#8D8D8D,thickness=2].> ToolkitWorkspace_fixtures : <color:#8D8D8D>独占测试工程生命周期
ToolkitLanguage_tests .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>建立真实文件边界
ToolkitLanguage_tests .[#8D8D8D,thickness=2].> ToolkitDiagnostics : <color:#8D8D8D>注入真实诊断 Layer
ToolkitInvocations .[#8D8D8D,thickness=2].> ToolkitPerformance
ToolkitRelease_inputs .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>加载 CPU 后端与固定字体
ToolkitRelease_inputs .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>解释并投影发行 SDK
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>预览只读实体资源
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitView_service
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>使用文件、目录和固定输入组成的完整读取基准
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>复用预览字体、视口和 CPU 后端
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitProject_model
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitPerformance
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>从同次快照与脚本 AST 构造符号表及调用图
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
ToolkitWorkspace_fixtures .[#8D8D8D,thickness=2].> ToolkitEntities
ToolkitConversion .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>[...]
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>诊断主动读取实体快照
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>从本次逻辑快照识别独立 Canvas 及其来源
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitPerformance
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitCompute : <color:#8D8D8D>按池容量限制同批派生计算的投递
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>消费已解析的公开调用接口
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversion : <color:#8D8D8D>[...]
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitView_service
ToolkitScript .[#8D8D8D,thickness=2].> ToolkitProject_model
ToolkitFiles .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>文件边界使用统一相对路径校验与文件事实合同
ToolkitSemantic .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>工程逻辑快照合同
ToolkitConversion .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>[...]
ToolkitAnalysis .[#8D8D8D,thickness=2].> ToolkitProject_model
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>关联诊断所属零件
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitProject_model : <color:#8D8D8D>复用实体种类和请求路径使用的派生区定义
ToolkitScript .[#8D8D8D,thickness=2].> ToolkitWorkspace_fixtures : <color:#8D8D8D>读取只读脚本语料
ToolkitWorkspace_fixtures .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>Canvas 语料复用 BES 解码
ToolkitCompute .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>在线程内计算 TS 视图文本差异
ToolkitSemantic .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitConversion .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>[...]
ToolkitAnalysis .[#8D8D8D,thickness=2].> ToolkitScript
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitScript : <color:#8D8D8D>读取脚本中的内联 Canvas 参数
ToolkitWorkspace_fixtures .[#8D8D8D,thickness=2].> ToolkitCompute
ToolkitWorkspace_fixtures .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>独占工程只装配既有真实文件服务
ToolkitWorkspace_fixtures .[#8D8D8D,thickness=2].> ToolkitConversion : <color:#8D8D8D>在调用方 Scope 装配真实转换 Layer
ToolkitCompute .[#8D8D8D,thickness=2].> ToolkitPerformance
ToolkitConversion .[#8D8D8D,thickness=2].> ToolkitPerformance
ToolkitConversion .[#8D8D8D,thickness=2].> ToolkitCompute : <color:#8D8D8D>[...]
ToolkitSemantic .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>符号表与调用图
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>读取已装配的零件上下文
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitAnalysis
ToolkitMcp .[#8D8D8D,thickness=2].> ToolkitDiagnostics
@enduml
`;case`workspace_services`:return`@startuml
title "02a · 工作区三层与业务服务"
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

skinparam rectangle<<ToolkitHostLogic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitView_service>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitDiagnostics>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEditing>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAssets>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitPreview>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitChange_plan>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTs>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionTsx>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitConversionCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitEntities>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitFiles>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitSemantic>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<ToolkitAnalysis>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "工作区 Host" <<ToolkitHost>> as ToolkitHost {
  skinparam RectangleBorderColor<<ToolkitHost>> #3b82f6
  skinparam RectangleFontColor<<ToolkitHost>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitHost>> dashed

  rectangle "==Host 组合根与受控入口\\n\\n唯一 Effect ManagedRuntime；工作区服务通过原生 Layer 装配，受控调用绑定 Host Scope 并沿用原生取消信号；工程状态通过具名读取入口查询。" <<ToolkitHostLogic>> as ToolkitHostLogic
}
rectangle "==第三层：视图关联与交付\\n\\nHost 交付同次源快照，Views 统一关联、清理和交付派生视图区。Canvas 文档、资源脚本和首帧由内部产物模块声明，消费同次快照，不写文件。零件与脚本参考使用已绑定的源声明和基准。files 经实体层按整区对照交付，memory 按需执行同一声明。" <<ToolkitView_service>> as ToolkitView_service
rectangle "==诊断业务\\n\\n按受控入口读取实体与同次分析，执行脚本和调用图 Lint。诊断层在工作区作用域内持有增量 TypeScript 编译程序，由 read_lint 一并交付其诊断结果。" <<ToolkitDiagnostics>> as ToolkitDiagnostics
rectangle "==编辑业务\\n\\n通过注入的只读视图和反向转换准备视图编辑、重构和资产导入候选。Editing 校验 Canvas，扩展实际读取基准，将候选交给唯一实体事务。Host 仅编排工作区执行顺序并消费实际重读结果。" <<ToolkitEditing>> as ToolkitEditing
rectangle "==生成任务与候选选择\\n\\n持有 Host 生命周期内的生成任务、候选及其暂存，装配处理依赖。明确确认固定候选文件与导入意图，通过宿主提供的唯一编辑提交能力取得实体重读结果，资产服务据此核对 GUID 和结清候选。" <<ToolkitAssets>> as ToolkitAssets
rectangle "仅缓存状态的转换服务" <<ToolkitConversion>> as ToolkitConversion {
  skinparam RectangleBorderColor<<ToolkitConversion>> #3b82f6
  skinparam RectangleFontColor<<ToolkitConversion>> #3b82f6
  skinparam RectangleBorderStyle<<ToolkitConversion>> dashed

  rectangle "==零件与 TS 视图双向转换\\n\\n内部零件实体与 TS 视图双向转换，消费完整 Context 和显式语义依据，以同次整树打印交付正文与内存位置。视图层统一驱动派生文件更新与删除" <<ToolkitConversionTs>> as ToolkitConversionTs
  rectangle "==独立 Canvas 与 TSX 视图双向转换\\n\\n工作区 Layer 取得共享 CanvasConversion，由同一 Canvas 节点树直接构建 TSX 视图并导入字段声明，再关联调用方的视图相对路径；反向读取当前文本并保持原实体身份、来源及完整基准。Views 唯一调度交付与持久化；缓存、资源读取和 Scope 由共享服务拥有，PNG 由 Preview/Renderer 独立交付。" <<ToolkitConversionTsx>> as ToolkitConversionTsx
  rectangle "==Canvas 与 TSX 片段双向转换\\n\\nCanvas 实体、Base64 与 Hjson 和 TSX 六向互转，并从同一节点树生成独立视图；资源读取经实体层，唯一原生 Effect Cache 归工作区 Scope，按方向、输入和文件 revision 失效。转换不读取像素、不算内容摘要。" <<ToolkitConversionCanvas>> as ToolkitConversionCanvas
}
rectangle "==Canvas 预览业务\\n\\n接收具名 TSX 视图、视口、字体、时间与 CPU 后端，只读实体资源和调色板，调用唯一 renderer。工作区持有渲染缓存与展示订阅，通过注入的具名 TSX 读取入口刷新订阅，交付源身份、PNG 与完整基准。" <<ToolkitPreview>> as ToolkitPreview
rectangle "==变更计划纯计算\\n\\n视图编辑、重命名、脚本与 Canvas 导入导出的无状态纯计算计划。单次同步调用消费同次逻辑快照、完整读取基准、原分析及具名格式编辑、重构意图或实体操作请求，输出既有强类型操作集合、诊断和实际依赖基准。Editing 调用 Entities 物化内存候选，Entities 从候选及未改变依赖准备语义输入，Editing 调用既有纯分析校验候选的受影响绑定后交付；候选不替换工作区快照或写工程。Entities 拥有实际基准复核与持久化。计划不读取工程或持有 Scope、缓存、候选状态；资产生成后置。" <<ToolkitChange_plan>> as ToolkitChange_plan
rectangle "==第二层：工程实体\\n\\n工程文件是唯一权威；本层从文件重读形成 MST 工作区快照、GUID 和声明关联，调用语义装配形成格式实体和完整读取基准。FormatEntity 是全部格式及派生视图实体的共同抽象根；DeviceEntity、ScriptEntity、CanvasEntity 与 ToolkitEntity 直接继承，TS/TSX 视图经 ToolkitEntity 继承根约束。读取入口提供完整基准，编辑和反向转换沿用同一基准。拥有 Schematics 提交并在提交后重新读取文件，向上层交付只读结果；首次装配和后续事件按同一派生归属将 temp/toolkit 下视图产物与源实体隔离，视图纠偏由 Host 主动调度。" <<ToolkitEntities>> as ToolkitEntities
rectangle "==第一层：文件管理与监听\\n\\n提供工程根设置的只读预检、原始字节、实际元数据、目录枚举及文件变更原语；实体层唯一编排工程业务 IO。工作区 Effect Cache 按文件版本管理有界字节内容，Host 单一消费 Chokidar 提供的变化批次。" <<ToolkitFiles>> as ToolkitFiles
rectangle "==语义装配\\n\\n由实体层单侧调用的无状态纯装配：SdkDocument 从版本化 JSON 装配平台语义，并以同一组签名生成带说明的 TypeScript 声明。SemanticAssembly 消费同次工程逻辑快照、符号及调用分析和平台数据，输出完整零件 Context 和转换依据。部署资源读取归宿主组合根，工程读取和依赖基准归实体层。" <<ToolkitSemantic>> as ToolkitSemantic
rectangle "==纯符号表与调用图\\n\\n基于实体快照、第一层 LocalAst 和显式平台语义生成零件方法符号表和调用图；平台输入由同一 SDK 文档提供，不消费第二层 Context 或转换依据" <<ToolkitAnalysis>> as ToolkitAnalysis

ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>Host 装配并单一消费文件变化；工程业务 IO 归实体
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>Host 主动重读实体；WorkspaceServices 读取状态
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitFiles : <color:#8D8D8D>实体层唯一业务 IO；读取与提交分别授权到文件
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitView_service : <color:#8D8D8D>交付同次源快照与派生纠偏路径，汇总实际发布错误
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>消费当批声明的来源，派生结果经实体入口整批交付
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>消费已解析的公开调用接口
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTs : <color:#8D8D8D>装配并共享零件视图生成和反向转换
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitConversionTsx : <color:#8D8D8D>装配并共享独立 Canvas TSX 生成和反向转换
ToolkitConversionCanvas .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>实体输入与资源依赖
ToolkitConversionTs .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>转换读取原版零件及基准，具名视图保留源身份，反向结果由原版实体交付
ToolkitConversionTsx .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>独立 Canvas 与视图实体
ToolkitConversionTsx .[#8D8D8D,thickness=2].> ToolkitConversionCanvas : <color:#8D8D8D>共享节点转换与工作区缓存
ToolkitEntities .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>从同次快照与脚本 AST 构造符号表及调用图
ToolkitSemantic .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>符号表与调用图
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitDiagnostics : <color:#8D8D8D>WorkspaceServices.ts 装配诊断与受控业务入口
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>诊断主动读取实体快照
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>读取已装配的零件上下文
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitAnalysis
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitEditing : <color:#8D8D8D>WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>编辑候选经唯一实体入口提交
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitSemantic : <color:#8D8D8D>验证候选零件的转换上下文
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>核对原始与候选的符号和调用诊断
ToolkitEditing .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>交付同次快照、分析及读取基准，取得统一实体操作
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>只引用格式实体和读取基准；不调用实体服务或建立 Tree
ToolkitChange_plan .[#8D8D8D,thickness=2].> ToolkitAnalysis : <color:#8D8D8D>只读符号表与调用图
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>组合根装配工作区共享预览
ToolkitView_service .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG
ToolkitDiagnostics .[#8D8D8D,thickness=2].> ToolkitPreview : <color:#8D8D8D>复用预览字体、视口和 CPU 后端
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>预览只读实体资源
ToolkitPreview .[#8D8D8D,thickness=2].> ToolkitView_service
ToolkitHostLogic .[#8D8D8D,thickness=2].> ToolkitAssets : <color:#8D8D8D>持有资产任务并接入工程提交
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitEntities : <color:#8D8D8D>只消费实体提交恢复合同
ToolkitAssets .[#8D8D8D,thickness=2].> ToolkitChange_plan : <color:#8D8D8D>把候选测量转换为工程导入所需的几何和字节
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
rectangle "==扩展清单与构建入口\\n\\n声明 VS Code ESM 扩展入口、原生配置默认值与 Webview UI。日常与正式 VSIX 共用装配；正式命令在独占目录压缩 Host 与 Worker，保留包内导出与协议。VSIX 包含共享运行依赖、WASM、固定字体、语言资源及同树版本的 Skill，运行时只按扩展位置读取。" <<FrontendPackaging>> as FrontendPackaging
rectangle "==前端行为与生命周期测试\\n\\n验证前端交互、配置与宿主释放；不建立生产配置副本。" <<FrontendTests>> as FrontendTests
rectangle "==VSCode 宿主与 Effect 组合根\\n\\n绑定原生配置、webview 与同一 Host 生命周期；组件经具名入口获取和关闭，调用方以 try/finally 持有资源；组件按具名业务入口接受 AbortSignal，取消由所属请求 Fiber 承接。Canvas 预览订阅 Host 的具名快照，Webview 使用同一渲染引擎持续播放。" <<FrontendPlugin>> as FrontendPlugin
rectangle "==标准语言服务接入\\n\\nVS Code 通过进程内标准 LSP 使用同一 Host。Toolkit 在编辑器提供的语法呈现和只读语言查询均由 LSP 交付。Host 提供语义及范围，接入层拥有消息连接和客户端生命周期。" <<FrontendLanguage>> as FrontendLanguage
rectangle "==侧栏主页与调用记录页面\\n\\n侧栏展示配置卡、版本卡、实际启动状态、会话和分类工具。调用记录在独立页面展示，并提供展开、复制和清空。Canvas 页消费快照，在可见时运行共享的持续绘制会话。" <<FrontendUi>> as FrontendUi
rectangle "==Node 前端宿主能力\\n\\n执行工作区路径边界、配置解析与原子写入、一键配置和 MCP 工具目录装配。只由 VS Code 宿主与语言接入调用，不进入 Webview 浏览器依赖图。" <<FrontendHost>> as FrontendHost
rectangle "==浏览器与宿主共享合同\\n\\n提供浏览器与宿主共同消费的通信消息、一键配置目标和展示合同，不依赖 Node 运行时。" <<FrontendHost_client>> as FrontendHost_client

FrontendHost .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendUi .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendTests .[#8D8D8D,thickness=2].> FrontendHost_client
FrontendLanguage .[#8D8D8D,thickness=2].> FrontendHost : <color:#8D8D8D>复用工作区相对路径校验
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendHost
FrontendTests .[#8D8D8D,thickness=2].> FrontendHost
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendLanguage : <color:#8D8D8D>启动标准客户端，关闭时先释放消息连接
FrontendTests .[#8D8D8D,thickness=2].> FrontendLanguage : <color:#8D8D8D>通过标准协议验证真实 Host 导航及文档关闭
FrontendPlugin .[#8D8D8D,thickness=2].> FrontendUi
FrontendTests .[#8D8D8D,thickness=2].> FrontendUi
FrontendTests .[#8D8D8D,thickness=2].> FrontendPlugin
@enduml
`;case`pure_functions`:return`@startuml
title "04 · 业务纯计算"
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

skinparam rectangle<<PureCanvas>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PureSlice_geometry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PureFile_text>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<PureHjson>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Canvas 四向转换\\n\\n内联 Base64、内联 Hjson、Canvas 二进制与 TSX 视图之间的无状态转换" <<PureCanvas>> as PureCanvas
rectangle "==九宫格放置几何\\n\\n按纹理裁切、源主体、固定边距及目标主体计算底图矩形。工程变更计划和候选图预览共用，不依赖工程实体或渲染。" <<PureSlice_geometry>> as PureSlice_geometry
rectangle "==统一文本文件策略\\n\\n纯函数统一严格 UTF-8、BOM、文件内换行和文件末尾。工程实体、视图、仓库格式命令和补丁匹配依场景使用同一规则；二进制格式不进入文本文件策略。" <<PureFile_text>> as PureFile_text
rectangle "==统一 Hjson 语法与写出\\n\\n工程和 Canvas 向纯计算层交付文本或结构树。唯一官方 Hjson 边界负责解析、注释和序列化；调用方解释所属领域字段。" <<PureHjson>> as PureHjson

PureCanvas .[#8D8D8D,thickness=2].> PureHjson : <color:#8D8D8D>读写内联 Canvas 树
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
skinparam rectangle<<RendererEntry>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererState>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererNodes>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererRaster>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererFeatures>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererImages>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererLayout>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererDom_schema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererFields>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererValues>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererSchema>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
skinparam rectangle<<RendererContracts>>{
  BackgroundColor #3b82f6
  FontColor #eff6ff
  BorderColor #2563eb
}
rectangle "==Canvas 渲染测试\\n\\n在 Node 中验证 PNG、Spine 姿态、资源诊断和旧版几何；逐项比较现行 Node PNG 与历史绘制基准的完整像素。" <<CanvasRenderer_tests>> as CanvasRenderer_tests
rectangle "==CPU 后端测试支持\\n\\n供两类渲染测试复用唯一官方 CanvasKit 初始化边界；每次返回独立后端，不保存跨测试状态或实现业务渲染。" <<CanvasRenderer_support>> as CanvasRenderer_support
rectangle "==Host 的 PNG 输出\\n\\nCanvasRenderer 在 Node 调用共享绘制会话，生成 PNG、资源指纹和节点几何。对本次实际参与绘制的资源、字体和调色板字节计算一次 SHA-256 资源指纹，随 PNG 交付。预览缓存只用实体 revision 与视口等结构化身份，禁止再对同一批字节摘要。" <<RendererEntry>> as RendererEntry
rectangle "==渲染会话与资源结算\\n\\n会话拥有解码纹理、字体、着色器和 Spine 姿态实例。播放复用校验后的布局和这些资源，以页面时钟推进姿态；PNG 使用同一管线。" <<RendererState>> as RendererState
rectangle "==节点能力调度\\n\\n按节点类型固定顺序调用能力；不持有 DOM。" <<RendererNodes>> as RendererNodes
rectangle "==CPU 光栅化与 PNG 编码\\n\\nCanvasKit WASM/Skia 软件 surface 承担字体度量、文字、路径、位图与网格，禁用 GPU。" <<RendererRaster>> as RendererRaster
rectangle "==节点绘制特性\\n\\n按节点类型与固定能力顺序编排矩形、文本、滚动内容和 Spine 网格绘制；图片、九宫格与渐变合成委托 images，共用同次布局和 CPU 会话。" <<RendererFeatures>> as RendererFeatures
rectangle "==图片合成\\n\\n资源字节解码、九宫格、渐变与颜色乘法；使用 CPU 图形后端。" <<RendererImages>> as RendererImages
rectangle "==确定性布局计算\\n\\n按校验后的节点专属字段与固定字体度量计算矩形、裁剪与文本行；布局树携带对应节点身份及有效值，供节点绘制和子节点布局使用，结果只存在当前渲染会话。" <<RendererLayout>> as RendererLayout
rectangle "==文档输入校验\\n\\n严格校验结构化文档，按唯一映射表提取与节点身份和顺序对应的节点专属 Option Schema，供同次布局及绘制消费；保留原文档，不将投影写回持久化字段。" <<RendererDom_schema>> as RendererDom_schema
rectangle "==特性有效值\\n\\n唯一字段默认值与启用白名单，不修改持久化输入。" <<RendererFields>> as RendererFields
rectangle "==富文本解析\\n\\n只解析原版富文本方言；持久化字段、枚举、颜色与 GUID 使用 Canvas 领域合同，不复制转换层解析器。" <<RendererValues>> as RendererValues
rectangle "==结构化节点 Schema\\n\\n声明结构化 Canvas 节点的确定类型字段；TSX 解析归纯转换，本节点不执行解析或绘制。" <<RendererSchema>> as RendererSchema
rectangle "==CanvasDocument 与渲染合同\\n\\n持久化 Fields、节点类型、布局与文本结果、完整输入及 PNG 输出合同；资源按文档引用标识绑定字节，来源路径由调用方提供。工程资源使用工程相对路径，未入库资源使用候选成员名。PNG 同次携带节点索引链、名称、类型及 viewport 四角供树形视图和选中高亮使用，不承担解析或绘制。" <<RendererContracts>> as RendererContracts

CanvasRenderer_tests .[#8D8D8D,thickness=2].> CanvasRenderer_support : <color:#8D8D8D>复用官方 CPU 后端初始化边界
CanvasRenderer_tests .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>核对渲染前后的完整请求输入
CanvasRenderer_tests .[#8D8D8D,thickness=2].> RendererEntry : <color:#8D8D8D>验证文档经唯一入口交付 PNG
RendererSchema .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>文档节点类型
RendererNodes .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>仅使用同次绘制的能力合同
RendererFields .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>消费节点类型白名单
RendererImages .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>通过同一绘制合同解析资源
RendererValues .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>产生具名文本段
RendererLayout .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>交付唯一布局结果
RendererRaster .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>像素与 PNG 结果
RendererState .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>会话与资源状态
RendererEntry .[#8D8D8D,thickness=2].> RendererContracts : <color:#8D8D8D>唯一入口输入输出
RendererDom_schema .[#8D8D8D,thickness=2].> RendererSchema : <color:#8D8D8D>提取节点专属字段
RendererFields .[#8D8D8D,thickness=2].> RendererSchema : <color:#8D8D8D>消费唯一节点 Schema
RendererLayout .[#8D8D8D,thickness=2].> RendererDom_schema : <color:#8D8D8D>消费同次校验后的节点字段与身份
RendererState .[#8D8D8D,thickness=2].> RendererDom_schema : <color:#8D8D8D>文档校验
RendererNodes .[#8D8D8D,thickness=2].> RendererLayout : <color:#8D8D8D>消费确定布局节点
RendererNodes .[#8D8D8D,thickness=2].> RendererFeatures : <color:#8D8D8D>递归顺序由调度拥有，节点投影由特性拥有
RendererState .[#8D8D8D,thickness=2].> RendererNodes : <color:#8D8D8D>能力调度
RendererLayout .[#8D8D8D,thickness=2].> RendererFields : <color:#8D8D8D>持有节点有效值的唯一布局结果
RendererImages .[#8D8D8D,thickness=2].> RendererLayout : <color:#8D8D8D>消费同一布局结果
RendererFeatures .[#8D8D8D,thickness=2].> RendererImages : <color:#8D8D8D>复用节点投影输入和同次会话合同
RendererLayout .[#8D8D8D,thickness=2].> RendererValues : <color:#8D8D8D>持有解析后的同次文本段
RendererState .[#8D8D8D,thickness=2].> RendererLayout : <color:#8D8D8D>布局阶段
RendererState .[#8D8D8D,thickness=2].> RendererRaster : <color:#8D8D8D>会话拥有独占软件 surface
RendererEntry .[#8D8D8D,thickness=2].> RendererRaster : <color:#8D8D8D>内存软件 surface
RendererEntry .[#8D8D8D,thickness=2].> RendererState : <color:#8D8D8D>独占会话与资源结算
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
skinparam rectangle<<ToolsTesting>>{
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
rectangle "==测试夹具\\n\\n提供隔离 Git 行为夹具；不承载正式检视状态。" <<ToolsTesting>> as ToolsTesting
rectangle "==CLI 与进程边界\\n\\n装配项目检查、格式修复、需求图检视、GitNexus 开发分析和 Node 产物打包。内部 CLI 在 Node 进程内装载 TypeScript，通过 esbuild Node API 打包，GitNexus 只从本地开发依赖按白名单转发，后台进程隐藏窗口并交还输出和退出状态。语法排版由 Prettier 与 LikeC4 执行，文件编码及换行由共享文本策略决定。" <<ToolsCli>> as ToolsCli
rectangle "==Java 风格规则\\n\\n统一拥有 TypeScript AST 与 ESLint 编码纪律、静态 OOP 和业务 Wasm 禁令；规则自检自身源码，jscpd 检查源码复制，SonarJS 检查认知复杂度回归。" <<ToolsCoding>> as ToolsCoding
rectangle "==架构模型解析\\n\\n解析聚合 C4，分析文件归属、依赖、源码声明、环境变量与重任务启动边界；不另建架构清单。" <<ToolsArchitecture>> as ToolsArchitecture
rectangle "==新版需求图与文档环境\\n\\n原文、解读、决策及关系共用 Sphinx-Needs TOML；uv 锁定正式文档环境。" <<ToolsRequirement_documents>> as ToolsRequirement_documents
rectangle "==模块测试指标基线\\n\\n显式 record 写入的官方覆盖率与变异实测基线，check 只读比较。" <<ToolsTest_metrics>> as ToolsTest_metrics

ToolsCli .[#8D8D8D,thickness=2].> ToolsArchitecture
ToolsCli .[#8D8D8D,thickness=2].> ToolsCoding
ToolsTests .[#8D8D8D,thickness=2].> ToolsCli
ToolsTesting .[#8D8D8D,thickness=2].> ToolsCli
ToolsHooks .[#8D8D8D,thickness=2].> ToolsCli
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
rectangle "==mise 工具链与依赖锁定\\n\\n声明根依赖、锁定、统一的 TypeScript 配置、构建入口和 CI。GitNexus 作为精确锁定的开发依赖生成仓库原生索引，不接入 MCP 或产品运行时。业务计算只有 TypeScript 实现，静态 OOP 约束由 AST 与 ESLint 门禁执行。StrykerJS core、Vitest runner 与 TypeScript checker 执行变异测试，fast-check 负责属性测试，按需启用 Vitest coverage-v8 进行覆盖率评估；根 scripts 执行模块指标棘轮，精确版本由根包清单和锁文件持有。" <<RepositoryBuild>> as RepositoryBuild
rectangle "==开发指引\\n\\n提供开发纪律和入口导航；架构事实只引用 C4，不复制模块定义。" <<RepositoryInstructions>> as RepositoryInstructions
rectangle "==版本控制\\n\\n声明忽略、属性与子模块定位；生命周期由原生 Git 管理。" <<RepositoryGit>> as RepositoryGit
rectangle "==编辑器配置\\n\\n声明开发编辑器格式与工作区选项；推荐 VS Code ESLint 扩展以执行仓库现役 ESLint 配置，不作为产品运行配置。" <<RepositoryEditor>> as RepositoryEditor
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
rectangle "==MechToolkit 发布与开发指南\\n\\n技能与对外指南作为普通文件随本仓库提交维护；不作为 tools 自举输入。可选本地 reference 资料独立于仓库结构。" <<DocumentationManual>> as DocumentationManual
@enduml
`;default:throw Error(`Unknown viewId: `+e)}};export{e as pumlSource};