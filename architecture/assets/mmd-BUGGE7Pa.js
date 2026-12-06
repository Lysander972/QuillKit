var e=e=>{switch(e){case`assets_context`:return`---
title: "07 · 资产管线上下文"
---
graph TB
  Frontend@{ shape: rectangle, label: "单一前端扩展" }
  Asset_settings@{ shape: rectangle, label: "VS Code 原生工作区配置" }
  Toolkit@{ shape: rectangle, label: "Toolkit TypeScript 产品" }
  Runninghub@{ shape: rectangle, label: "RunningHub 原生 ComfyUI" }
  Comfy_cloud@{ shape: rectangle, label: "官方 Comfy Cloud" }
  Asset_storage@{ shape: rectangle, label: "工程外资产暂存" }
  Frontend -. "\`[...]\`" .-> Toolkit
  Toolkit -. "\`通过原生配置适配验证当前值、边界与读取失败\`" .-> Frontend
  Toolkit -. "\`原生代理上传、prompt、history、view 与公开模型事实\`" .-> Runninghub
  Toolkit -. "\`Comfy API v2 的 assets、jobs 与任务级取消\`" .-> Comfy_cloud
  Asset_settings -. "\`同一宿主来源提供公开参数和凭据端口\`" .-> Toolkit
  Toolkit -. "\`暂存原始内容及按 Scope 释放\`" .-> Asset_storage
`;case`assets_pipeline`:return`---
title: "07a · 职责与静态依赖"
---
graph TB
  subgraph ToolkitMcp["\`MCP 协议接入\`"]
    ToolkitMcp.Logic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  end
  subgraph ToolkitHost["\`工作区 Host\`"]
    ToolkitHost.Logic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  end
  ToolkitAssets@{ shape: rectangle, label: "生成任务与候选选择" }
  ToolkitEditing@{ shape: rectangle, label: "编辑业务" }
  ToolkitAsset_generation@{ shape: rectangle, label: "生成能力与远端执行" }
  ToolkitAsset_processing@{ shape: rectangle, label: "贴图合成、产物校验与切片预览" }
  ToolkitAsset_candidates@{ shape: rectangle, label: "工程外字节暂存" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  subgraph ToolkitConfig["\`配置来源抽象与实现\`"]
    ToolkitConfig.Logic@{ shape: rectangle, label: "只读配置来源" }
  end
  Renderer@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  ToolkitMcp.Logic -.-> ToolkitHost.Logic
  ToolkitHost.Logic -. "\`持有资产任务并接入工程提交\`" .-> ToolkitAssets
  ToolkitMcp.Logic -. "\`复用资产任务的状态值，协议仅负责输出编码\`" .-> ToolkitAssets
  ToolkitAssets -. "\`复用资产能力定义\`" .-> ToolkitConfig.Logic
  ToolkitAssets -. "\`复用生成和评阅的输入与结果合同\`" .-> ToolkitAsset_generation
  ToolkitAsset_generation -. "\`注入的公开配置与独立凭据端口\`" .-> ToolkitConfig.Logic
  ToolkitAssets -. "\`复用候选测量及预览合同\`" .-> ToolkitAsset_processing
  ToolkitAssets -. "\`暂存并释放工作区候选\`" .-> ToolkitAsset_candidates
  ToolkitHost.Logic -. "\`WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令\`" .-> ToolkitEditing
  ToolkitHost.Logic -. "\`Host 主动重读实体；WorkspaceServices 读取状态\`" .-> ToolkitEntities
  ToolkitAssets -. "\`只消费实体提交恢复合同\`" .-> ToolkitEntities
  ToolkitEditing -. "\`编辑候选经唯一实体入口提交\`" .-> ToolkitEntities
  ToolkitAsset_processing -. "\`复用 Canvas CPU 预览\`" .-> Renderer
`;case`assets_components`:return`---
title: "07b · 能力、任务、候选与提交的职责"
---
graph TB
  subgraph ToolkitAsset_generation["\`生成能力与远端执行\`"]
    ToolkitAsset_generation.Entry@{ shape: rectangle, label: "生成与评阅调用入口" }
    ToolkitAsset_generation.Workflows@{ shape: rectangle, label: "生产工作流绑定" }
    ToolkitAsset_generation.Transport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
    ToolkitAsset_generation.Capabilities@{ shape: rectangle, label: "能力输入与候选分组" }
  end
  subgraph ToolkitAsset_processing["\`贴图合成、产物校验与切片预览\`"]
    ToolkitAsset_processing.Slice@{ shape: rectangle, label: "Canvas 九宫格预览" }
    ToolkitAsset_processing.Inspection@{ shape: rectangle, label: "确定性合成与内容校验" }
  end
  subgraph ToolkitHost["\`工作区 Host\`"]
    ToolkitHost.LogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  end
  subgraph ToolkitAssets["\`生成任务与候选选择\`"]
    ToolkitAssets.Scheduler@{ shape: rectangle, label: "生成调度" }
    ToolkitAssets.Confirmation@{ shape: rectangle, label: "候选确认与保留" }
    ToolkitAssets.Review@{ shape: rectangle, label: "选定候选的只读操作" }
    ToolkitAssets.Contracts@{ shape: rectangle, label: "任务与候选合同" }
    ToolkitAssets.Staged_files@{ shape: rectangle, label: "候选文件组保管" }
  end
  subgraph ToolkitEditing["\`编辑业务\`"]
    ToolkitEditing.Asset_import@{ shape: rectangle, label: "工程资产导入准备" }
  end
  Runninghub@{ shape: rectangle, label: "RunningHub 原生 ComfyUI" }
  Comfy_cloud@{ shape: rectangle, label: "官方 Comfy Cloud" }
  ResourcesAsset_workflows@{ shape: rectangle, label: "资产工作流与模板资源" }
  ToolkitChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  subgraph ToolkitAsset_candidates["\`工程外字节暂存\`"]
    ToolkitAsset_candidates.Storage@{ shape: rectangle, label: "暂存标识与独立字节流" }
  end
  subgraph ToolkitEntities["\`第二层：工程实体\`"]
    ToolkitEntities.Transaction@{ shape: rectangle, label: "提交与实际重读" }
  end
  ToolkitAssets.Scheduler -. "\`登记独立的任务和候选事实\`" .-> ToolkitAssets.Contracts
  ToolkitAssets.Confirmation -. "\`按候选标识协调消费及关联工程提交\`" .-> ToolkitAssets.Contracts
  ToolkitAssets.Review -. "\`选择已校验候选\`" .-> ToolkitAssets.Contracts
  ToolkitAssets.Scheduler -. "\`登记已校验的完整文件组\`" .-> ToolkitAssets.Staged_files
  ToolkitAssets.Confirmation -. "\`读入实际字节并统一退出保管\`" .-> ToolkitAssets.Staged_files
  ToolkitAssets.Review -. "\`读取已登记候选成员\`" .-> ToolkitAssets.Staged_files
  ToolkitAsset_generation.Workflows -. "\`核对能力角色与候选合同\`" .-> ToolkitAsset_generation.Capabilities
  ToolkitAsset_generation.Entry -. "\`组装并验证候选成员\`" .-> ToolkitAsset_generation.Capabilities
  ToolkitAsset_generation.Entry -. "\`选择并绑定已验证的具体工作流\`" .-> ToolkitAsset_generation.Workflows
  ToolkitAsset_generation.Entry -. "\`交付原生执行输入并接收远端输出\`" .-> ToolkitAsset_generation.Transport
  ToolkitAssets.Scheduler -. "\`交付选定模板与纹理，核对单张成品 PNG\`" .-> ToolkitAsset_processing.Inspection
  ToolkitAssets.Staged_files -. "\`以暂存标识访问字节\`" .-> ToolkitAsset_candidates.Storage
  ToolkitHost.LogicAsset_commands -. "\`委托确认并提供唯一工程提交能力\`" .-> ToolkitAssets.Confirmation
  ToolkitHost.LogicAsset_commands -. "\`把资产服务交付的导入意图接入共享提交\`" .-> ToolkitEditing.Asset_import
  ToolkitEditing.Asset_import -. "\`复用实体提交、重读及工程恢复\`" .-> ToolkitEntities.Transaction
  ToolkitEditing.Asset_import -. "\`由工程主体基准和候选几何计算独立底图\`" .-> ToolkitChange_plan
  ToolkitAsset_generation.Capabilities -. "\`读取选定模板的底图、遮罩与几何\`" .-> ResourcesAsset_workflows
  ToolkitAsset_generation.Transport -. "\`原生代理上传、prompt、history、view 与公开模型事实\`" .-> Runninghub
  ToolkitAsset_generation.Transport -. "\`Comfy API v2 的 assets、jobs 与任务级取消\`" .-> Comfy_cloud
  ToolkitAssets -. "\`把候选测量转换为工程导入所需的几何和字节\`" .-> ToolkitChange_plan
  ToolkitChange_plan -. "\`只引用格式实体和读取基准；不调用实体服务或建立 Tree\`" .-> ToolkitEntities
`;case`asset_generation_flow`:return'---\ntitle: "07c · 生成、校验与候选交付"\n---\ngraph LR\n  ToolkitMcpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }\n  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }\n  ToolkitAssetsScheduler@{ shape: rectangle, label: "生成调度" }\n  ToolkitAsset_candidatesStorage@{ shape: rectangle, label: "暂存标识与独立字节流" }\n  ToolkitAsset_generationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }\n  ToolkitAsset_generationWorkflows@{ shape: rectangle, label: "生产工作流绑定" }\n  ToolkitAsset_generationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }\n  ToolkitAsset_generationCapabilities@{ shape: rectangle, label: "能力输入与候选分组" }\n  ToolkitAsset_processingInspection@{ shape: rectangle, label: "确定性合成与内容校验" }\n  ToolkitAssetsStaged_files@{ shape: rectangle, label: "候选文件组保管" }\n  ToolkitAssetsContracts@{ shape: rectangle, label: "任务与候选合同" }\n  ToolkitMcpLogic -. "`具名请求、输入角色与本次质量要求`" .-> ToolkitHostLogic\n  ToolkitHostLogic -. "`提交给工作区任务`" .-> ToolkitAssetsScheduler\n  ToolkitAssetsScheduler -. "`接管请求输入流`" .-> ToolkitAsset_candidatesStorage\n  ToolkitAssetsScheduler -. "`接受后立即返回 taskId`" .-> ToolkitHostLogic\n  ToolkitAssetsScheduler -. "`取得执行许可后交付工作区持有的输入`" .-> ToolkitAsset_generationEntry\n  ToolkitAsset_generationEntry -. "`匹配能力、输入角色及模型节点`" .-> ToolkitAsset_generationWorkflows\n  ToolkitAsset_generationWorkflows -. "`原生 graph、上传描述、输出映射`" .-> ToolkitAsset_generationEntry\n  ToolkitAsset_generationEntry -. "`执行具体 graph`" .-> ToolkitAsset_generationTransport\n  ToolkitAsset_generationTransport -. "`由选定提供者返回远端任务标识、执行事实与具名输出字节流`" .-> ToolkitAsset_generationEntry\n  ToolkitAsset_generationEntry -. "`按能力核对输出角色完整性`" .-> ToolkitAsset_generationCapabilities\n  ToolkitAsset_generationEntry -. "`具名待处理产物、能力参数和远端执行事实`" .-> ToolkitAssetsScheduler\n  ToolkitAssetsScheduler -. "`提供具名产物读取流、角色与要求`" .-> ToolkitAsset_processingInspection\n  ToolkitAsset_processingInspection -. "`实测校验结果`" .-> ToolkitAssetsScheduler\n  ToolkitAssetsScheduler -. "`暂存已校验的完整文件组`" .-> ToolkitAssetsStaged_files\n  ToolkitAssetsStaged_files -. "`登记逐成员的实际字节`" .-> ToolkitAsset_candidatesStorage\n  ToolkitAssetsScheduler -. "`全批通过后登记候选标识及成员`" .-> ToolkitAssetsContracts\n  ToolkitHostLogic -. "`按 taskId 查询实际状态或已登记候选`" .-> ToolkitAssetsScheduler\n  ToolkitHostLogic -. "`候选清单及已校验图片内容`" .-> ToolkitMcpLogic\n';case`asset_confirmation_flow`:return`---
title: "07d · 明确确认与统一工程写入"
---
graph LR
  ToolkitMcpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitHostLogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  ToolkitAssetsConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitEditingAsset_import@{ shape: rectangle, label: "工程资产导入准备" }
  ToolkitEntitiesTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitMcpLogic -. "\`候选标识、目标工程相对路径及写入意图\`" .-> ToolkitHostLogicAsset_commands
  ToolkitHostLogicAsset_commands -. "\`受理确认并提供工作区提交入口\`" .-> ToolkitAssetsConfirmation
  ToolkitAssetsConfirmation -. "\`固定候选文件与导入意图，经注入的提交入口准备统一 EntityChange\`" .-> ToolkitEditingAsset_import
  ToolkitEditingAsset_import -. "\`复核基准、写入和实际重读\`" .-> ToolkitEntitiesTransaction
  ToolkitEntitiesTransaction -. "\`通过提交入口交付提交标识、写入事实及实际重读结果\`" .-> ToolkitAssetsConfirmation
  ToolkitHostLogicAsset_commands -. "\`用同次成功重读的变化刷新视图\`" .-> ToolkitView_service
  ToolkitAssetsConfirmation -. "\`成功后结清候选并交付入库 GUID 与编辑结果\`" .-> ToolkitHostLogicAsset_commands
  ToolkitHostLogicAsset_commands -. "\`交付实际 GUID、资源相对路径与阶段结果\`" .-> ToolkitMcpLogic
`;case`asset_cancel_flow`:return`---
title: "07e · 取消与候选释放"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitAssetsScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAsset_generationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  ToolkitAssetsStaged_files@{ shape: rectangle, label: "候选文件组保管" }
  ToolkitAssetsConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitAsset_candidatesStorage@{ shape: rectangle, label: "暂存标识与独立字节流" }
  ToolkitHostLogic -. "\`显式取消生成，或关闭 Host Scope\`" .-> ToolkitAssetsScheduler
  ToolkitAssetsScheduler -. "\`停止本地执行，返回已核实的远端停止事实\`" .-> ToolkitAsset_generationTransport
  ToolkitAssetsScheduler -. "\`释放未交付产物\`" .-> ToolkitAssetsStaged_files
  ToolkitHostLogic -. "\`明确丢弃候选\`" .-> ToolkitAssetsConfirmation
  ToolkitAssetsConfirmation -. "\`等待已受理的收尾后移交释放权\`" .-> ToolkitAssetsStaged_files
  ToolkitAssetsStaged_files -. "\`释放批次成员\`" .-> ToolkitAsset_candidatesStorage
`;case`asset_review_flow`:return`---
title: "07f · 读取同一候选进行切片或评阅"
---
graph LR
  ToolkitMcpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitAssetsReview@{ shape: rectangle, label: "选定候选的只读操作" }
  ToolkitAssetsStaged_files@{ shape: rectangle, label: "候选文件组保管" }
  ToolkitAsset_processingSlice@{ shape: rectangle, label: "Canvas 九宫格预览" }
  RendererEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }
  ToolkitAsset_generationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitMcpLogic -. "\`候选标识、预览主体尺寸或评阅指令\`" .-> ToolkitHostLogic
  ToolkitHostLogic -. "\`读取已校验的选定候选\`" .-> ToolkitAssetsReview
  ToolkitAssetsReview -. "\`打开本次操作独立字节流\`" .-> ToolkitAssetsStaged_files
  ToolkitAssetsReview -. "\`用候选内原生向量、源主体及目标主体尺寸得到 PNG\`" .-> ToolkitAsset_processingSlice
  ToolkitAsset_processingSlice -. "\`渲染绑定候选图片的 CanvasDocument\`" .-> RendererEntry
  ToolkitAssetsReview -. "\`按明确工作流请求独立的视觉评阅\`" .-> ToolkitAsset_generationEntry
  ToolkitHostLogic -. "\`返回预览 PNG 或评阅意见，供后续明确选择\`" .-> ToolkitMcpLogic
`;case`asset_reconciliation_flow`:return`---
title: "07g · 工程写入后的重读恢复"
---
graph LR
  ToolkitEntitiesTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitMcpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitHostLogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  ToolkitAssetsConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitHostLogicRefresh@{ shape: rectangle, label: "唯一文件变化主动调度" }
  ToolkitEntitiesRefresh@{ shape: rectangle, label: "显式重读与基准交付" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitEntitiesTransaction -. "\`交付写入事实、重读错误和提交标识\`" .-> ToolkitHostLogicAsset_commands
  ToolkitHostLogicAsset_commands -. "\`保存提交标识及待恢复回执，保留候选\`" .-> ToolkitAssetsConfirmation
  ToolkitHostLogicRefresh -. "\`实际文件事件或共享工作区重新读取\`" .-> ToolkitEntitiesRefresh
  ToolkitEntitiesRefresh -. "\`以重建后的实际文件核对待恢复提交\`" .-> ToolkitEntitiesTransaction
  ToolkitEntitiesTransaction -. "\`交付实际变更、资源身份或冲突\`" .-> ToolkitHostLogicRefresh
  ToolkitHostLogicRefresh -. "\`刷新实际变化，单独交付刷新错误\`" .-> ToolkitView_service
  ToolkitHostLogicAsset_commands -. "\`按提交标识交付核对结论，归还可用性或消费候选\`" .-> ToolkitAssetsConfirmation
  ToolkitMcpLogic -. "\`读取已记录的候选和提交结果\`" .-> ToolkitHostLogicAsset_commands
`;case`asset_implementation_order`:return`---
title: "07h · 实施与验收顺序"
---
graph LR
  ToolkitAssetsScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAsset_processingInspection@{ shape: rectangle, label: "确定性合成与内容校验" }
  ToolkitAssetsReview@{ shape: rectangle, label: "选定候选的只读操作" }
  ToolkitAsset_processingSlice@{ shape: rectangle, label: "Canvas 九宫格预览" }
  ToolkitHostLogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  ToolkitEntitiesTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitAsset_generationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAsset_generationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  ToolkitAsset_generationCapabilities@{ shape: rectangle, label: "能力输入与候选分组" }
  ToolkitAssetsScheduler -. "\`1a · 用固定纹理和含不对称角饰及留白的模板验证合成、alpha、外扩及保护区\`" .-> ToolkitAsset_processingInspection
  ToolkitAssetsReview -. "\`1b · 用同一候选验证多尺寸下的四角、边带、中心、接缝以及越出主体的像素\`" .-> ToolkitAsset_processingSlice
  ToolkitHostLogicAsset_commands -. "\`1c · 在实际 Canvas 验证主体几何、底图偏移、GUID、切片向量、按钮交互和重复写入拒绝\`" .-> ToolkitEntitiesTransaction
  ToolkitAsset_generationEntry -. "\`2a · 任一提供者可先交付真实中心纹理。按工作流版本验收实际节点、模型和多次生成样例\`" .-> ToolkitAsset_generationTransport
  ToolkitHostLogicAsset_commands -. "\`2b · 用远端纹理复跑生成到 Canvas 引用，验收四并发、取消事实和释放。按已验证能力注册 MCP，复用现有 Node.js 交付\`" .-> ToolkitAssetsScheduler
  ToolkitAssetsScheduler -. "\`3 · 用背景、图标及 Spine 文件组验收各自产物、校验和工程引用，接入已验证的视觉评阅\`" .-> ToolkitAsset_generationCapabilities
`;case`asset_runninghub_execution`:return`---
title: "07i · RunningHub 原生代理执行"
---
graph LR
  ToolkitAsset_generationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAsset_generationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  Runninghub@{ shape: rectangle, label: "RunningHub 原生 ComfyUI" }
  ToolkitAsset_generationEntry -. "\`显式选择 RunningHub 和对应已验证的 API graph\`" .-> ToolkitAsset_generationTransport
  ToolkitAsset_generationTransport -. "\`upload/image → prompt → history → view\`" .-> Runninghub
  Runninghub -. "\`promptId、执行事实与具名节点输出\`" .-> ToolkitAsset_generationTransport
`;case`asset_comfy_cloud_execution`:return`---
title: "07j · 官方 Comfy Cloud 执行"
---
graph LR
  ToolkitAsset_generationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAsset_generationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  Comfy_cloud@{ shape: rectangle, label: "官方 Comfy Cloud" }
  ToolkitAsset_generationEntry -. "\`显式选择 Comfy Cloud 和对应已验证的 API graph\`" .-> ToolkitAsset_generationTransport
  ToolkitAsset_generationTransport -. "\`上传 assets、提交 jobs、按 job ID 查询并下载输出\`" .-> Comfy_cloud
  Comfy_cloud -. "\`job ID、实际状态、具名输出与内容链接\`" .-> ToolkitAsset_generationTransport
`;case`asset_nine_slice_flow`:return`---
title: "07k · 九宫格生成到 Canvas 引用"
---
graph LR
  subgraph ToolkitHostLogic["\`Host 组合根与受控入口\`"]
    ToolkitHostLogic.Asset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  end
  ToolkitAssetsScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAsset_generationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAsset_generationCapabilities@{ shape: rectangle, label: "能力输入与候选分组" }
  ResourcesAsset_workflows@{ shape: rectangle, label: "资产工作流与模板资源" }
  ToolkitAsset_generationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  ToolkitAsset_processingInspection@{ shape: rectangle, label: "确定性合成与内容校验" }
  ToolkitAssetsStaged_files@{ shape: rectangle, label: "候选文件组保管" }
  ToolkitAssetsContracts@{ shape: rectangle, label: "任务与候选合同" }
  ToolkitAssetsReview@{ shape: rectangle, label: "选定候选的只读操作" }
  ToolkitAsset_processingSlice@{ shape: rectangle, label: "Canvas 九宫格预览" }
  PureSlice_geometry@{ shape: rectangle, label: "九宫格放置几何" }
  RendererEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }
  ToolkitAssetsConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitEditingAsset_import@{ shape: rectangle, label: "工程资产导入准备" }
  ToolkitChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  ToolkitEntitiesTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitHostLogic -. "\`UI 贴图请求：模板版本和纹理描述\`" .-> ToolkitAssetsScheduler
  ToolkitAssetsScheduler -. "\`按显式提供者生成\`" .-> ToolkitAsset_generationEntry
  ToolkitAsset_generationEntry -. "\`取得模板、纹理规格与切片定义\`" .-> ToolkitAsset_generationCapabilities
  ToolkitAsset_generationCapabilities -. "\`读取底图、遮罩、源主体和源矩形\`" .-> ResourcesAsset_workflows
  ToolkitAsset_generationEntry -. "\`执行选定提供者上验证过的纹理工作流\`" .-> ToolkitAsset_generationTransport
  ToolkitAsset_generationEntry -. "\`模板、切片定义和具名纹理\`" .-> ToolkitAssetsScheduler
  ToolkitAssetsScheduler -. "\`用 CanvasKit 将纹理合成进中心区域\`" .-> ToolkitAsset_processingInspection
  ToolkitAsset_processingInspection -. "\`单张成品 PNG\`" .-> ToolkitAssetsScheduler
  ToolkitAssetsScheduler -. "\`暂存成品 PNG\`" .-> ToolkitAssetsStaged_files
  ToolkitAssetsScheduler -. "\`验证成品像素、alpha 与切片几何\`" .-> ToolkitAsset_processingInspection
  ToolkitAssetsScheduler -. "\`按候选身份固定成品、切片定义及源主体\`" .-> ToolkitAssetsContracts
  ToolkitHostLogic -. "\`预览同一候选在给定主体尺寸的效果\`" .-> ToolkitAssetsReview
  ToolkitAssetsReview -. "\`交付候选 PNG、切片定义及目标主体\`" .-> ToolkitAsset_processingSlice
  ToolkitAsset_processingSlice -. "\`按主体与四侧外扩量得到独立底图矩形\`" .-> PureSlice_geometry
  ToolkitAsset_processingSlice -. "\`按主体与扩展底图装配 CanvasDocument，输出 PNG\`" .-> RendererEntry
  ToolkitHostLogic.Asset_commands -. "\`明确确认并取得成品、切片定义及源主体\`" .-> ToolkitAssetsConfirmation
  ToolkitHostLogic.Asset_commands -. "\`交付资产和明确 Canvas 写入意图\`" .-> ToolkitEditingAsset_import
  ToolkitEditingAsset_import -. "\`以实际草图主体为基准求同一底图矩形\`" .-> ToolkitChange_plan
  ToolkitEditingAsset_import -. "\`持久化扩展底图与资源引用，保留原主体几何\`" .-> ToolkitEntitiesTransaction
  ToolkitEntitiesTransaction -. "\`重读并交付实际 GUID 与提交回执\`" .-> ToolkitHostLogic.Asset_commands
`;case`ui_asset_reuse_flow`:return`---
title: "07l · 同风格素材复用与缺项生成"
---
graph LR
  subgraph ToolkitHostLogic["\`Host 组合根与受控入口\`"]
    ToolkitHostLogic.Asset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  end
  ToolkitAssetsScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAssetsContracts@{ shape: rectangle, label: "任务与候选合同" }
  ToolkitAsset_generationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitEditingAsset_import@{ shape: rectangle, label: "工程资产导入准备" }
  ToolkitEntitiesTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitHostLogic -. "\`传入 Canvas 组件需求及风格版本\`" .-> ToolkitAssetsScheduler
  ToolkitAssetsScheduler -. "\`按风格、类型、语义角色及尺寸匹配实际工程资源\`" .-> ToolkitAssetsContracts
  ToolkitAssetsScheduler -. "\`同批次归并相容角色，只生成缺项\`" .-> ToolkitAsset_generationEntry
  ToolkitAsset_generationEntry -. "\`返回同一风格约束下的九宫格或静态图标\`" .-> ToolkitAssetsScheduler
  ToolkitHostLogic.Asset_commands -. "\`按目标布局复用现有 GUID 或确认新候选\`" .-> ToolkitEditingAsset_import
  ToolkitEditingAsset_import -. "\`将同一资源引用应用到各组件，保留主体布局\`" .-> ToolkitEntitiesTransaction
`;case`canvas_render`:return'---\ntitle: "Canvas CPU 渲染引擎"\n---\ngraph TB\n  RendererEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }\n  RendererState@{ shape: rectangle, label: "渲染会话与资源结算" }\n  RendererNodes@{ shape: rectangle, label: "节点能力调度" }\n  RendererRaster@{ shape: rectangle, label: "CPU 光栅化与 PNG 编码" }\n  RendererFeatures@{ shape: rectangle, label: "节点绘制特性" }\n  RendererImages@{ shape: rectangle, label: "图片合成" }\n  RendererLayout@{ shape: rectangle, label: "确定性布局计算" }\n  RendererDom_schema@{ shape: rectangle, label: "文档输入校验" }\n  RendererFields@{ shape: rectangle, label: "特性有效值" }\n  RendererValues@{ shape: rectangle, label: "富文本解析" }\n  RendererSchema@{ shape: rectangle, label: "结构化节点 Schema" }\n  RendererContracts@{ shape: rectangle, label: "CanvasDocument 与渲染合同" }\n  RendererSchema -. "`文档节点类型`" .-> RendererContracts\n  RendererNodes -. "`仅使用同次绘制的能力合同`" .-> RendererContracts\n  RendererFields -. "`消费节点类型白名单`" .-> RendererContracts\n  RendererImages -. "`通过同一绘制合同解析资源`" .-> RendererContracts\n  RendererValues -. "`产生具名文本段`" .-> RendererContracts\n  RendererLayout -. "`交付唯一布局结果`" .-> RendererContracts\n  RendererRaster -. "`像素与 PNG 结果`" .-> RendererContracts\n  RendererState -. "`会话与资源状态`" .-> RendererContracts\n  RendererEntry -. "`唯一入口输入输出`" .-> RendererContracts\n  RendererDom_schema -. "`提取节点专属字段`" .-> RendererSchema\n  RendererFields -. "`消费唯一节点 Schema`" .-> RendererSchema\n  RendererLayout -. "`消费同次校验后的节点字段与身份`" .-> RendererDom_schema\n  RendererState -. "`文档校验`" .-> RendererDom_schema\n  RendererNodes -. "`消费确定布局节点`" .-> RendererLayout\n  RendererNodes -. "`递归顺序由调度拥有，节点投影由特性拥有`" .-> RendererFeatures\n  RendererState -. "`能力调度`" .-> RendererNodes\n  RendererLayout -. "`持有节点有效值的唯一布局结果`" .-> RendererFields\n  RendererImages -. "`消费同一布局结果`" .-> RendererLayout\n  RendererFeatures -. "`复用节点投影输入和同次会话合同`" .-> RendererImages\n  RendererLayout -. "`持有解析后的同次文本段`" .-> RendererValues\n  RendererState -. "`布局阶段`" .-> RendererLayout\n  RendererState -. "`会话拥有独占软件 surface`" .-> RendererRaster\n  RendererEntry -. "`内存软件 surface`" .-> RendererRaster\n  RendererEntry -. "`独占会话与资源结算`" .-> RendererState\n';case`pi_session_start`:return`---
title: "06c · Pi 会话启动与读取交付"
---
graph LR
  Pi_agent@{ shape: rectangle, label: "Pi 官方运行时" }
  subgraph ToolkitPi_pluginLogic["\`扩展生命周期与接入\`"]
    ToolkitPi_pluginLogic.Native_views@{ shape: rectangle, label: "原生视图工具" }
  end
  ToolkitConfigLogic@{ shape: rectangle, label: "只读配置来源" }
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitMcpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  Pi_agent -. "\`session_start：ctx.cwd 与 flags\`" .-> ToolkitPi_pluginLogic
  ToolkitPi_pluginLogic -. "\`读取显式配置\`" .-> ToolkitConfigLogic
  ToolkitPi_pluginLogic -. "\`建立 memory Host\`" .-> ToolkitHostLogic
  ToolkitPi_pluginLogic -. "\`启动回环 HTTP，取得 endpoint\`" .-> ToolkitMcpLogic
  ToolkitPi_pluginLogic -. "\`登记本会话 HTTP endpoint\`" .-> Pi_agent
  Pi_agent -. "\`查询、重构及其它 MCP 请求\`" .-> ToolkitMcpLogic
  ToolkitPi_pluginLogic.Native_views -. "\`虚拟 read、edit、write 请求与取消信号\`" .-> ToolkitHostLogic
  ToolkitHostLogic -. "\`计算具名视图\`" .-> ToolkitView_service
`;case`pi_session_shutdown`:return`---
title: "06d · Pi 关闭、替换与 reload"
---
graph LR
  Pi_agent@{ shape: rectangle, label: "Pi 官方运行时" }
  ToolkitPi_pluginLogic@{ shape: rectangle, label: "扩展生命周期与接入" }
  ToolkitMcpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  Pi_agent -. "\`session_shutdown\`" .-> ToolkitPi_pluginLogic
  ToolkitPi_pluginLogic -. "\`unregisterMcpServer：结束连接与调用\`" .-> Pi_agent
  ToolkitPi_pluginLogic -. "\`关闭回环 HTTP\`" .-> ToolkitMcpLogic
  ToolkitPi_pluginLogic -. "\`关闭 Scope，取消调用并释放候选\`" .-> ToolkitHostLogic
`;case`pi_context`:return`---
title: "06 · Pi 系统上下文"
---
graph TB
  Pi_agent@{ shape: rectangle, label: "Pi 官方运行时" }
  Toolkit@{ shape: rectangle, label: "Toolkit TypeScript 产品" }
  subgraph Documentation["\`产品规范与参考\`"]
    Documentation.Manual@{ shape: rectangle, label: "MechToolkit 发布与开发指南" }
  end
  Pi_agent -. "\`官方扩展加载、会话事件、MCP 连接与结果交付\`" .-> Toolkit
  Toolkit -. "\`同树版本的 MechToolkit Skill\`" .-> Documentation.Manual
`;case`pi_integration`:return`---
title: "06a · Pi 容器与生命周期"
---
graph TB
  subgraph ToolkitPi_plugin["\`Pi 官方扩展适配\`"]
    subgraph ToolkitPi_plugin.Logic["\`扩展生命周期与接入\`"]
      ToolkitPi_plugin.Logic.Registration@{ shape: rectangle, label: "扩展工厂与 flags" }
      ToolkitPi_plugin.Logic.Lifecycle@{ shape: rectangle, label: "会话拥有的工作区资源" }
      ToolkitPi_plugin.Logic.Context@{ shape: rectangle, label: "Skill 与系统提示词" }
      ToolkitPi_plugin.Logic.Native_views@{ shape: rectangle, label: "原生视图工具" }
    end
  end
  ToolkitConfigLogicPi@{ shape: rectangle, label: "Pi 只读参数归一化" }
  subgraph ToolkitMcp["\`MCP 协议接入\`"]
    ToolkitMcp.Logic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  end
  subgraph ToolkitHost["\`工作区 Host\`"]
    ToolkitHost.Logic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  end
  ToolkitInvocations@{ shape: rectangle, label: "调用记录与取消" }
  ToolkitPi_plugin.Logic.Registration -. "\`声明会话唯一工作区资源\`" .-> ToolkitPi_plugin.Logic.Lifecycle
  ToolkitPi_plugin.Logic.Registration -. "\`绑定官方上下文输入\`" .-> ToolkitPi_plugin.Logic.Context
  ToolkitPi_plugin.Logic.Registration -. "\`注册接管原生文件工具\`" .-> ToolkitPi_plugin.Logic.Native_views
  ToolkitPi_plugin.Logic.Lifecycle -. "\`绑定唯一 Host 生命周期合同\`" .-> ToolkitHost.Logic
  ToolkitPi_plugin.Logic.Native_views -. "\`读取并提交内存视图\`" .-> ToolkitHost.Logic
  ToolkitMcp.Logic -.-> ToolkitHost.Logic
  ToolkitHost.Logic -. "\`外部请求登记结果与取消；状态刷新只读取\`" .-> ToolkitInvocations
  ToolkitPi_plugin.Logic -. "\`启动回环 HTTP，按原生读写模式只注册其它 MCP 工具\`" .-> ToolkitMcp.Logic
`;case`pi_components`:return`---
title: "06b · Pi 扩展组件与代码端口"
---
graph TB
  ToolkitPi_pluginLogicRegistration@{ shape: rectangle, label: "扩展工厂与 flags" }
  ToolkitPi_pluginLogicLifecycle@{ shape: rectangle, label: "会话拥有的工作区资源" }
  ToolkitPi_pluginLogicContext@{ shape: rectangle, label: "Skill 与系统提示词" }
  ToolkitPi_pluginLogicNative_views@{ shape: rectangle, label: "原生视图工具" }
  ToolkitPi_pluginLogicRegistration -. "\`声明会话唯一工作区资源\`" .-> ToolkitPi_pluginLogicLifecycle
  ToolkitPi_pluginLogicRegistration -. "\`绑定官方上下文输入\`" .-> ToolkitPi_pluginLogicContext
  ToolkitPi_pluginLogicRegistration -. "\`注册接管原生文件工具\`" .-> ToolkitPi_pluginLogicNative_views
`;case`change_plan`:return`---
title: "04a · 变更计划纯计算（设计）"
---
graph TB
  ToolkitChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  ToolkitAnalysis@{ shape: rectangle, label: "纯符号表与调用图" }
  subgraph ToolkitScript["\`BEScript 纯计算包\`"]
    subgraph ToolkitScript.Context["\`零件上下文层\`"]
      ToolkitScript.Context.Device_context@{ shape: rectangle, label: "全局变量、零件元数据与零件上下文" }
    end
    subgraph ToolkitScript.Ast["\`局部 AST 层\`"]
      ToolkitScript.Ast.Local_ast@{ shape: rectangle, label: "局部 AST" }
    end
  end
  subgraph ToolkitProject_model["\`工程格式纯计算包\`"]
    ToolkitProject_model.Logic@{ shape: rectangle, label: "工程设置、路径、GUID 与权威逻辑实体" }
  end
  PureCanvasLogic@{ shape: rectangle, label: "四向格式转换" }
  ToolkitChange_plan -. "\`复用实体快照与统一操作合同\`" .-> ToolkitProject_model.Logic
  ToolkitChange_plan -. "\`按语义修改变量、脚本及 Canvas 调用\`" .-> ToolkitScript.Ast.Local_ast
  ToolkitScript.Ast.Local_ast -.-> ToolkitProject_model.Logic
  ToolkitChange_plan -. "\`复用有序脚本清单的格式读取\`" .-> ToolkitScript.Context.Device_context
  ToolkitScript.Context.Device_context -.-> ToolkitProject_model.Logic
  ToolkitScript.Context.Device_context -.-> ToolkitScript.Ast.Local_ast
  ToolkitChange_plan -. "\`复用 Canvas 二进制与内联转换\`" .-> PureCanvasLogic
  ToolkitScript.Ast.Local_ast -. "\`共享内联文本标记\`" .-> PureCanvasLogic
  ToolkitChange_plan -. "\`只读符号表与调用图\`" .-> ToolkitAnalysis
  ToolkitAnalysis -.-> ToolkitProject_model.Logic
  ToolkitAnalysis -.-> ToolkitScript.Ast.Local_ast
  ToolkitAnalysis -.-> ToolkitScript.Context.Device_context
`;case`frontend_canvas_display`:return`---
title: "02m · 前端 Canvas 与主干共享预览（设计）"
---
graph LR
  FrontendPlugin@{ shape: rectangle, label: "VSCode 宿主与 Effect 组合根" }
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  Renderer@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  FrontendPlugin -. "\`文档定位源身份；同一 Host.openPreview，面板持有 take/close 资源\`" .-> ToolkitHostLogic
  ToolkitHostLogic -. "\`读取具名 TSX 与完整来源基准\`" .-> ToolkitView_service
  ToolkitHostLogic -. "\`按 viewport、字体及上次快照指纹请求准备\`" .-> ToolkitPreview
  ToolkitPreview -. "\`读取本次实际引用资源及 revision\`" .-> ToolkitEntities
  ToolkitPreview -. "\`指纹变化才渲染首帧，交付同次几何和可选播放资料\`" .-> Renderer
  ToolkitHostLogic -. "\`工程变化驱动已有订阅；动画在 Webview 的共享绘制会话中运行\`" .-> ToolkitView_service
`;case`initial_read`:return`---
title: "02i · 首次读取与格式交付"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitSemantic@{ shape: rectangle, label: "语义装配" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitConversionTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
  ToolkitConversionTsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
  ToolkitPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitHostLogic -. "\`建立监听并等待 ready；期间实际变化保持登记\`" .-> ToolkitFiles
  ToolkitHostLogic -. "\`首次完整装配与确定读取基准；后续批次复用同一实体服务按变化目录重读\`" .-> ToolkitEntities
  ToolkitEntities -. "\`按快照装配完整 Context 与转换依据\`" .-> ToolkitSemantic
  ToolkitHostLogic -. "\`以同次快照建立整个 temp/toolkit 区域的期望声明\`" .-> ToolkitView_service
  ToolkitView_service -. "\`files 枚举实际产物，memory 按需读取声明的来源\`" .-> ToolkitEntities
  ToolkitView_service -. "\`按声明生成零件视图\`" .-> ToolkitConversionTs
  ToolkitView_service -. "\`按声明生成 Canvas 视图\`" .-> ToolkitConversionTsx
  ToolkitView_service -. "\`按声明生成 Canvas 首帧 PNG\`" .-> ToolkitPreview
  ToolkitView_service -. "\`files 经同一个交付批次执行写入与删除\`" .-> ToolkitEntities
`;case`diagnostics_read`:return`---
title: "02j · 主动诊断"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitDiagnostics@{ shape: rectangle, label: "诊断业务" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitAnalysisLogic@{ shape: rectangle, label: "纯分析计算" }
  ToolkitLint@{ shape: rectangle, label: "脚本静态检查纯计算" }
  ToolkitHostLogic -. "\`inspect：明确基准与请求\`" .-> ToolkitDiagnostics
  ToolkitDiagnostics -. "\`主动读取确定快照\`" .-> ToolkitEntities
  ToolkitDiagnostics -. "\`复用同次实体读取已计算的符号与调用关系\`" .-> ToolkitAnalysisLogic
  ToolkitDiagnostics -. "\`按绑定执行 ScriptLint，再对同一完整图执行一次 CallGraphLint；交付具名诊断\`" .-> ToolkitLint
`;case`preview_read`:return`---
title: "02k · 具名视图到进程内 PNG"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  Renderer@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  ToolkitHostLogic -. "\`读取具名 TSX 视图\`" .-> ToolkitView_service
  ToolkitHostLogic -. "\`交付结构化 Canvas 与明确渲染输入\`" .-> ToolkitPreview
  ToolkitPreview -. "\`按实际基准读取资源\`" .-> ToolkitEntities
  ToolkitPreview -. "\`进程内 CPU 渲染并返回 PNG 与诊断\`" .-> Renderer
`;case`source_refresh`:return`---
title: "02f · 文件变化的单侧主动驱动"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitConversionTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
  ToolkitConversionTsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
  ToolkitPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitHostLogic -. "\`take：取得精确变化路径\`" .-> ToolkitFiles
  ToolkitHostLogic -. "\`批次刷新：单次许可内分类、重读并取得同次完整语义基准，交付派生路径及更新删除标识\`" .-> ToolkitEntities
  ToolkitHostLogic -. "\`交付同次源快照、实际派生范围\`" .-> ToolkitView_service
  ToolkitView_service -. "\`读取统一声明包含的来源与实际产物\`" .-> ToolkitEntities
  ToolkitView_service -. "\`按声明重算零件视图\`" .-> ToolkitConversionTs
  ToolkitView_service -. "\`按声明重算 Canvas 视图\`" .-> ToolkitConversionTsx
  ToolkitView_service -. "\`按声明重算 Canvas 首帧 PNG\`" .-> ToolkitPreview
  ToolkitView_service -. "\`交付整个 temp/toolkit 区域的写入和删除，完成后切换可读批次\`" .-> ToolkitEntities
  ToolkitHostLogic -. "\`按实际影响刷新已打开的展示；memory 仅按展示请求生成视图\`" .-> ToolkitPreview
`;case`commit_refresh`:return`---
title: "02g · 候选提交与实际重读"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitEditing@{ shape: rectangle, label: "编辑业务" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitHostLogic -. "\`提交明确候选与原读取基准\`" .-> ToolkitEditing
  ToolkitEditing -. "\`commit：核对基准并提交\`" .-> ToolkitEntities
  ToolkitEntities -. "\`实际 IO；成功或失败均重读磁盘事实\`" .-> ToolkitFiles
  ToolkitEntities -. "\`交付同次实际重读结果及写入或重读错误\`" .-> ToolkitEditing
  ToolkitEditing -. "\`交付实际变化与错误；重读失败时不生成变化集合\`" .-> ToolkitHostLogic
  ToolkitHostLogic -. "\`重读成功时按实际变化刷新，包括写入失败或请求中断后的收尾\`" .-> ToolkitView_service
`;case`refactor_prepare`:return`---
title: "02l · 快速重构意图到统一候选（设计）"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitEditing@{ shape: rectangle, label: "编辑业务" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  ToolkitAnalysisLogic@{ shape: rectangle, label: "纯分析计算" }
  ToolkitHostLogic -. "\`refactor：目标与原读取基准\`" .-> ToolkitEditing
  ToolkitEditing -. "\`读取目标、关联实体与完整语义基准\`" .-> ToolkitEntities
  ToolkitEditing -. "\`同次快照、分析与 RefactorChangePlanRequest\`" .-> ToolkitChange_plan
  ToolkitEditing -. "\`物化内部变更，按签发身份从候选及实际依赖准备语义输入，零写入\`" .-> ToolkitEntities
  ToolkitEditing -. "\`分析候选语义并校验受影响绑定，提交复用 commit\`" .-> ToolkitAnalysisLogic
`;case`workspace_close`:return`---
title: "02h · 工作区关闭与取消"
---
graph LR
  ToolkitHostLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitInvocations@{ shape: rectangle, label: "调用记录与取消" }
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitHostLogic -. "\`结束调用与取消等待\`" .-> ToolkitInvocations
  ToolkitHostLogic -. "\`释放派生关联与转换资源\`" .-> ToolkitView_service
  ToolkitHostLogic -. "\`释放文件派生快照\`" .-> ToolkitEntities
  ToolkitHostLogic -. "\`关闭唯一监听与 IO Scope\`" .-> ToolkitFiles
`;case`workspace_lifecycle`:return`---
title: "02b · 工作区生命周期与所有权"
---
graph TB
  subgraph ToolkitHost["\`工作区 Host\`"]
    subgraph ToolkitHost.Logic["\`Host 组合根与受控入口\`"]
      ToolkitHost.Logic.Asset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
      ToolkitHost.Logic.Lifecycle@{ shape: rectangle, label: "唯一工作区生命周期" }
      ToolkitHost.Logic.Requests@{ shape: rectangle, label: "受控调用入口" }
      ToolkitHost.Logic.Composition@{ shape: rectangle, label: "服务组合根" }
      ToolkitHost.Logic.Refresh@{ shape: rectangle, label: "唯一文件变化主动调度" }
    end
  end
  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  subgraph ToolkitEntities["\`第二层：工程实体\`"]
    ToolkitEntities.Canvas_resources@{ shape: rectangle, label: "Canvas 资源事实读取" }
    ToolkitEntities.Script_sources@{ shape: rectangle, label: "脚本来源批量读取" }
    ToolkitEntities.Assembly@{ shape: rectangle, label: "逻辑来源与单次归属装配" }
    ToolkitEntities.Refresh@{ shape: rectangle, label: "显式重读与基准交付" }
    ToolkitEntities.View_delivery@{ shape: rectangle, label: "派生区批次发布" }
    ToolkitEntities.Transaction@{ shape: rectangle, label: "提交与实际重读" }
    ToolkitEntities.State@{ shape: rectangle, label: "文件派生实体快照" }
    ToolkitEntities.Candidate_sources@{ shape: rectangle, label: "内存候选读取" }
  end
  subgraph ToolkitView_service["\`第三层：视图关联与交付\`"]
    ToolkitView_service.Canvas_artifacts@{ shape: rectangle, label: "Canvas 派生产物声明" }
    ToolkitView_service.Writeback@{ shape: rectangle, label: "视图反向转换入口" }
    ToolkitView_service.Refresh@{ shape: rectangle, label: "唯一派生刷新" }
  end
  ToolkitInvocations@{ shape: rectangle, label: "调用记录与取消" }
  ToolkitHost.Logic.Lifecycle -. "\`启动预检经同一工作区调用作用域\`" .-> ToolkitHost.Logic.Requests
  ToolkitHost.Logic.Lifecycle -. "\`建立与释放同一工作区服务\`" .-> ToolkitHost.Logic.Composition
  ToolkitHost.Logic.Lifecycle -. "\`启动工作区 Scope 内的单一监听消费\`" .-> ToolkitHost.Logic.Refresh
  ToolkitHost.Logic.Composition -. "\`注入同一工作区共享实例\`" .-> ToolkitHost.Logic.Refresh
  ToolkitHost.Logic.Refresh -. "\`交付精确变化路径，接收源重读及派生分类结果\`" .-> ToolkitEntities.Refresh
  ToolkitEntities.Refresh -. "\`比较实际重读前后的逻辑实体事实\`" .-> ToolkitEntities.State
  ToolkitEntities.Refresh -. "\`重建后核对待恢复提交的预期效果\`" .-> ToolkitEntities.Transaction
  ToolkitEntities.Transaction -. "\`提交收尾重读实际文件并更新快照或错误结果\`" .-> ToolkitEntities.State
  ToolkitEntities.Transaction -. "\`从暂存变更和实际文件取得语义读取基准\`" .-> ToolkitEntities.Candidate_sources
  ToolkitHost.Logic.Composition -. "\`把单独的反向能力注入 Editing\`" .-> ToolkitView_service.Writeback
  ToolkitHost.Logic.Refresh -. "\`按同次源快照与派生路径发布\`" .-> ToolkitView_service.Refresh
  ToolkitView_service.Refresh -. "\`交付整棵派生声明；源文件仍由编辑事务提交\`" .-> ToolkitEntities.View_delivery
  ToolkitHost.Logic.Requests -. "\`委托请求登记、取消分类与终态记录\`" .-> ToolkitInvocations
  ToolkitHost.Logic -. "\`Host 装配并单一消费文件变化；工程业务 IO 归实体\`" .-> ToolkitFiles
`;case`read_flow`:return'---\ntitle: "02c · 读取、语义、转换与诊断"\n---\ngraph TB\n  ToolkitLanguage@{ shape: rectangle, label: "语言查询业务" }\n  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }\n  ToolkitDiagnostics@{ shape: rectangle, label: "诊断业务" }\n  subgraph ToolkitConversion["`仅缓存状态的转换服务`"]\n    ToolkitConversion.Ts@{ shape: rectangle, label: "零件与 TS 视图双向转换" }\n    ToolkitConversion.Tsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }\n    ToolkitConversion.Canvas@{ shape: rectangle, label: "Canvas 与 TSX 片段双向转换" }\n  end\n  ToolkitLint@{ shape: rectangle, label: "脚本静态检查纯计算" }\n  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }\n  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }\n  ToolkitSemantic@{ shape: rectangle, label: "语义装配" }\n  subgraph ToolkitAnalysis["`纯符号表与调用图`"]\n    ToolkitAnalysis.Logic@{ shape: rectangle, label: "纯分析计算" }\n  end\n  ToolkitEntities -. "`实体层唯一业务 IO；读取与提交分别授权到文件`" .-> ToolkitFiles\n  ToolkitEntities -. "`使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档`" .-> ToolkitSemantic\n  ToolkitEntities -. "`从同次快照与脚本 AST 构造符号表及调用图`" .-> ToolkitAnalysis.Logic\n  ToolkitSemantic -. "`符号表与调用图`" .-> ToolkitAnalysis.Logic\n  ToolkitConversion.Canvas -. "`实体输入与资源依赖`" .-> ToolkitEntities\n  ToolkitConversion.Ts -. "`转换读取原版零件及基准，具名视图保留源身份，反向结果由原版实体交付`" .-> ToolkitEntities\n  ToolkitConversion.Tsx -. "`独立 Canvas 与视图实体`" .-> ToolkitEntities\n  ToolkitConversion.Tsx -. "`共享节点转换与工作区缓存`" .-> ToolkitConversion.Canvas\n  ToolkitView_service -. "`消费当批声明的来源，派生结果经实体入口整批交付`" .-> ToolkitEntities\n  ToolkitView_service -. "`消费已解析的公开调用接口`" .-> ToolkitSemantic\n  ToolkitView_service -. "`装配并共享零件视图生成和反向转换`" .-> ToolkitConversion.Ts\n  ToolkitView_service -. "`装配并共享独立 Canvas TSX 生成和反向转换`" .-> ToolkitConversion.Tsx\n  ToolkitLint -. "`分析结果`" .-> ToolkitAnalysis.Logic\n  ToolkitDiagnostics -. "`诊断主动读取实体快照`" .-> ToolkitEntities\n  ToolkitDiagnostics -. "`读取已装配的零件上下文`" .-> ToolkitSemantic\n  ToolkitDiagnostics -.-> ToolkitAnalysis.Logic\n  ToolkitDiagnostics -. "`调用纯检查，诊断状态归 Diagnostics`" .-> ToolkitLint\n  ToolkitLanguage -. "`共享实体服务与完整读取基准`" .-> ToolkitEntities\n  ToolkitLanguage -. "`读取同次分析的绑定与调用关系`" .-> ToolkitAnalysis.Logic\n  ToolkitLanguage -. "`按发布路径读取交付的 TS 视图身份、基准和坐标`" .-> ToolkitView_service\n  ToolkitLanguage -. "`保留纯检查诊断及来源`" .-> ToolkitLint\n  ToolkitLanguage -. "`用本次查询已校验的快照计算诊断`" .-> ToolkitDiagnostics\n';case`write_flow`:return`---
title: "02d · 编辑、候选、提交与刷新"
---
graph TB
  ToolkitEditing@{ shape: rectangle, label: "编辑业务" }
  ToolkitConversionTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
  ToolkitConversionTsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
  subgraph ToolkitEntities["\`第二层：工程实体\`"]
    ToolkitEntities.Canvas_resources@{ shape: rectangle, label: "Canvas 资源事实读取" }
    ToolkitEntities.Script_sources@{ shape: rectangle, label: "脚本来源批量读取" }
    ToolkitEntities.Assembly@{ shape: rectangle, label: "逻辑来源与单次归属装配" }
    ToolkitEntities.Refresh@{ shape: rectangle, label: "显式重读与基准交付" }
    ToolkitEntities.View_delivery@{ shape: rectangle, label: "派生区批次发布" }
    ToolkitEntities.Transaction@{ shape: rectangle, label: "提交与实际重读" }
    ToolkitEntities.State@{ shape: rectangle, label: "文件派生实体快照" }
    ToolkitEntities.Candidate_sources@{ shape: rectangle, label: "内存候选读取" }
  end
  subgraph ToolkitView_service["\`第三层：视图关联与交付\`"]
    ToolkitView_service.Writeback@{ shape: rectangle, label: "视图反向转换入口" }
    ToolkitView_service.Canvas_artifacts@{ shape: rectangle, label: "Canvas 派生产物声明" }
    ToolkitView_service.Refresh@{ shape: rectangle, label: "唯一派生刷新" }
  end
  ToolkitChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  subgraph ToolkitAnalysis["\`纯符号表与调用图\`"]
    ToolkitAnalysis.Logic@{ shape: rectangle, label: "纯分析计算" }
  end
  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitEditing -. "\`交付同次快照、分析及读取基准，取得统一实体操作\`" .-> ToolkitChange_plan
  ToolkitEditing -. "\`核对原始与候选的符号和调用诊断\`" .-> ToolkitAnalysis.Logic
  ToolkitChange_plan -. "\`只读符号表与调用图\`" .-> ToolkitAnalysis.Logic
  ToolkitEditing -. "\`复用实体提交、重读及工程恢复\`" .-> ToolkitEntities.Transaction
  ToolkitEntities.Refresh -. "\`比较实际重读前后的逻辑实体事实\`" .-> ToolkitEntities.State
  ToolkitEntities.Refresh -. "\`重建后核对待恢复提交的预期效果\`" .-> ToolkitEntities.Transaction
  ToolkitEntities.Transaction -. "\`提交收尾重读实际文件并更新快照或错误结果\`" .-> ToolkitEntities.State
  ToolkitEntities.Transaction -. "\`从暂存变更和实际文件取得语义读取基准\`" .-> ToolkitEntities.Candidate_sources
  ToolkitView_service.Refresh -. "\`交付整棵派生声明；源文件仍由编辑事务提交\`" .-> ToolkitEntities.View_delivery
  ToolkitEntities -. "\`实体层唯一业务 IO；读取与提交分别授权到文件\`" .-> ToolkitFiles
`;case`preview_flow`:return`---
title: "02e · 具名视图与资源到 PNG"
---
graph TB
  FrontendPlugin@{ shape: rectangle, label: "VSCode 宿主与 Effect 组合根" }
  subgraph ToolkitHost["\`工作区 Host\`"]
    ToolkitHost.Logic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  end
  ToolkitPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }
  Renderer@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  ToolkitHost.Logic -. "\`组合根装配工作区共享预览\`" .-> ToolkitPreview
  ToolkitHost.Logic -. "\`Host 主动重读实体；WorkspaceServices 读取状态\`" .-> ToolkitEntities
  ToolkitPreview -. "\`预览只读实体资源\`" .-> ToolkitEntities
  ToolkitPreview -. "\`复用唯一渲染引擎\`" .-> Renderer
  FrontendPlugin -. "\`启动会话并通过同一宿主读取发行资源\`" .-> ToolkitHost.Logic
  FrontendPlugin -. "\`消费同一次展示交付并释放订阅\`" .-> ToolkitPreview
`;case`bescript_first_layer`:return`---
title: "第一层：BEScript 文本与局部 AST"
---
graph TB
  subgraph ToolkitScriptConversion["\`三层纯转换设计\`"]
    ToolkitScriptConversion.First@{ shape: rectangle, label: "BEScript 文本与局部 AST 转换" }
  end
  subgraph ToolkitScriptAst["\`局部 AST 层\`"]
    ToolkitScriptAst.Local_ast@{ shape: rectangle, label: "局部 AST" }
  end
  subgraph ToolkitScriptText["\`原版文本层\`"]
    ToolkitScriptText.Code_file@{ shape: rectangle, label: ".code 文件" }
    ToolkitScriptText.Vocabulary@{ shape: rectangle, label: "类型与转义" }
  end
  SpecificationsBescript@{ shape: rectangle, label: "BEScript 内部格式" }
  ToolkitScriptConversion.First -.-> ToolkitScriptText.Vocabulary
  ToolkitScriptConversion.First -.-> ToolkitScriptText.Code_file
  ToolkitScriptText.Code_file -.-> ToolkitScriptText.Vocabulary
  ToolkitScriptConversion.First -.-> ToolkitScriptAst.Local_ast
  ToolkitScriptAst.Local_ast -.-> ToolkitScriptText.Vocabulary
  ToolkitScriptAst.Local_ast -.-> ToolkitScriptText.Code_file
  ToolkitScriptConversion.First -.-> SpecificationsBescript
  ToolkitScriptText.Vocabulary -.-> SpecificationsBescript
  ToolkitScriptText.Code_file -.-> SpecificationsBescript
  ToolkitScriptAst.Local_ast -.-> SpecificationsBescript
`;case`bescript_second_layer`:return`---
title: "第二层：零件 Context 与官方 TS AST 的转换边界"
---
graph TB
  subgraph ToolkitScriptConversion["\`三层纯转换设计\`"]
    ToolkitScriptConversion.Second@{ shape: rectangle, label: "Context 与 TS DTO 业务转换" }
  end
  ToolkitProject_modelTests@{ shape: rectangle, label: "工程格式测试" }
  subgraph ToolkitScriptContext["\`零件上下文层\`"]
    ToolkitScriptContext.Device_context@{ shape: rectangle, label: "全局变量、零件元数据与零件上下文" }
  end
  subgraph ToolkitScriptAst["\`局部 AST 层\`"]
    ToolkitScriptAst.Local_ast@{ shape: rectangle, label: "局部 AST" }
  end
  PureCanvasLogic@{ shape: rectangle, label: "四向格式转换" }
  ToolkitProject_modelLogic@{ shape: rectangle, label: "工程设置、路径、GUID 与权威逻辑实体" }
  SpecificationsBescript@{ shape: rectangle, label: "BEScript 内部格式" }
  ToolkitScriptConversion.Second -.-> ToolkitScriptAst.Local_ast
  ToolkitScriptConversion.Second -.-> ToolkitScriptContext.Device_context
  ToolkitScriptContext.Device_context -.-> ToolkitScriptAst.Local_ast
  ToolkitScriptConversion.Second -.-> PureCanvasLogic
  ToolkitScriptAst.Local_ast -. "\`共享内联文本标记\`" .-> PureCanvasLogic
  ToolkitScriptConversion.Second -.-> ToolkitProject_modelLogic
  ToolkitScriptAst.Local_ast -.-> ToolkitProject_modelLogic
  ToolkitScriptContext.Device_context -.-> ToolkitProject_modelLogic
  ToolkitProject_modelTests -.-> ToolkitProject_modelLogic
  ToolkitScriptConversion.Second -.-> SpecificationsBescript
  ToolkitScriptAst.Local_ast -.-> SpecificationsBescript
  ToolkitScriptContext.Device_context -.-> SpecificationsBescript
`;case`bescript_third_layer`:return`---
title: "第三层：官方 TS 解析打印与 TS 转换服务"
---
graph TB
  subgraph ToolkitHost["\`工作区 Host\`"]
    ToolkitHost.Logic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  end
  subgraph ToolkitConversion["\`仅缓存状态的转换服务\`"]
    ToolkitConversion.Canvas@{ shape: rectangle, label: "Canvas 与 TSX 片段双向转换" }
    ToolkitConversion.Ts@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
  end
  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }
  subgraph ToolkitScript["\`BEScript 纯计算包\`"]
    ToolkitScript.ConversionThird@{ shape: rectangle, label: "官方 TS 适配、整树打印与定位" }
  end
  SpecificationsBescript@{ shape: rectangle, label: "BEScript 内部格式" }
  ToolkitConversion.Ts -. "\`官方 TS 解析打印合同\`" .-> ToolkitScript.ConversionThird
  ToolkitHost.Logic -. "\`交付同次源快照与派生纠偏路径，汇总实际发布错误\`" .-> ToolkitView_service
  ToolkitView_service -. "\`装配并共享零件视图生成和反向转换\`" .-> ToolkitConversion.Ts
  ToolkitScript.ConversionThird -.-> SpecificationsBescript
  ToolkitConversion.Ts -.-> SpecificationsBescript
`;case`index`:return`---
title: "01 · 产品总览"
---
graph TB
  Frontend@{ shape: rectangle, label: "单一前端扩展" }
  Toolkit@{ shape: rectangle, label: "Toolkit TypeScript 产品" }
  Canvas@{ shape: rectangle, label: "Canvas 渲染产品" }
  Pure@{ shape: rectangle, label: "业务纯计算" }
  Frontend -. "\`[...]\`" .-> Toolkit
  Toolkit -. "\`通过原生配置适配验证当前值、边界与读取失败\`" .-> Frontend
  Frontend -. "\`生成扩展测试使用的原生 Canvas 文件\`" .-> Pure
  Toolkit -. "\`[...]\`" .-> Pure
  Pure -. "\`读取只读 Canvas 测试语料\`" .-> Toolkit
  Toolkit -. "\`[...]\`" .-> Canvas
  Canvas -. "\`[...]\`" .-> Toolkit
  Canvas -. "\`[...]\`" .-> Pure
`;case`runtime`:return'---\ntitle: "02 · Toolkit Runtime"\n---\ngraph TB\n  ToolkitPi_plugin@{ shape: rectangle, label: "Pi 官方扩展适配" }\n  ToolkitLint_tests@{ shape: rectangle, label: "脚本静态检查合同测试" }\n  ToolkitLanguage_tests@{ shape: rectangle, label: "语言查询合同测试" }\n  ToolkitHost@{ shape: rectangle, label: "工作区 Host" }\n  ToolkitRelease_inputs@{ shape: rectangle, label: "发行资源装配" }\n  ToolkitLint_test_support@{ shape: rectangle, label: "纯检查结构化测试输入" }\n  ToolkitEditing@{ shape: rectangle, label: "编辑业务" }\n  ToolkitInvocations@{ shape: rectangle, label: "调用记录与取消" }\n  ToolkitWorkspace_fixtures@{ shape: rectangle, label: "共享工程测试夹具" }\n  ToolkitCompute_fixtures@{ shape: rectangle, label: "线程池行为测试输入" }\n  ToolkitMcp@{ shape: rectangle, label: "MCP 协议接入" }\n  ToolkitAssets@{ shape: rectangle, label: "生成任务与候选选择" }\n  ToolkitLanguage@{ shape: rectangle, label: "语言查询业务" }\n  ToolkitAsset_generation@{ shape: rectangle, label: "生成能力与远端执行" }\n  ToolkitAsset_processing@{ shape: rectangle, label: "贴图合成、产物校验与切片预览" }\n  ToolkitAsset_candidates@{ shape: rectangle, label: "工程外字节暂存" }\n  ToolkitChange_plan@{ shape: rectangle, label: "变更计划纯计算" }\n  ToolkitDiagnostics@{ shape: rectangle, label: "诊断业务" }\n  ToolkitConfig@{ shape: rectangle, label: "配置来源抽象与实现" }\n  ToolkitLint@{ shape: rectangle, label: "脚本静态检查纯计算" }\n  ToolkitPreview@{ shape: rectangle, label: "Canvas 预览业务" }\n  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }\n  ToolkitConversion@{ shape: rectangle, label: "仅缓存状态的转换服务" }\n  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }\n  ToolkitCompute@{ shape: rectangle, label: "工作区 CPU 计算池" }\n  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }\n  ToolkitSemantic@{ shape: rectangle, label: "语义装配" }\n  ToolkitPerformance@{ shape: rectangle, label: "运行时性能观测" }\n  ToolkitAnalysis@{ shape: rectangle, label: "纯符号表与调用图" }\n  ToolkitScript@{ shape: rectangle, label: "BEScript 纯计算包" }\n  ToolkitProject_model@{ shape: rectangle, label: "工程格式纯计算包" }\n  ToolkitAssets -. "`复用生成和评阅的输入与结果合同`" .-> ToolkitAsset_generation\n  ToolkitAssets -. "`复用候选测量及预览合同`" .-> ToolkitAsset_processing\n  ToolkitAssets -. "`暂存并释放工作区候选`" .-> ToolkitAsset_candidates\n  ToolkitAssets -. "`复用资产能力定义`" .-> ToolkitConfig\n  ToolkitAssets -. "`把候选测量转换为工程导入所需的几何和字节`" .-> ToolkitChange_plan\n  ToolkitAssets -. "`只消费实体提交恢复合同`" .-> ToolkitEntities\n  ToolkitAssets -. "`按重读事实交付已入库 GUID`" .-> ToolkitProject_model\n  ToolkitHost -. "`[...]`" .-> ToolkitAssets\n  ToolkitMcp -. "`复用资产任务的状态值，协议仅负责输出编码`" .-> ToolkitAssets\n  ToolkitAsset_generation -. "`[...]`" .-> ToolkitConfig\n  ToolkitHost -. "`验证请求和实际工作流产物`" .-> ToolkitAsset_generation\n  ToolkitHost -. "`验证真实内容与切片结果`" .-> ToolkitAsset_processing\n  ToolkitHost -. "`验证流式暂存和释放`" .-> ToolkitAsset_candidates\n  ToolkitHost -. "`验证公开参数和独立凭据`" .-> ToolkitConfig\n  ToolkitPi_plugin -. "`官方显式参数进入统一只读配置`" .-> ToolkitConfig\n  ToolkitEditing -. "`交付同次快照、分析及读取基准，取得统一实体操作`" .-> ToolkitChange_plan\n  ToolkitEditing -. "`编辑候选经唯一实体入口提交`" .-> ToolkitEntities\n  ToolkitEditing -. "`纯变更计划使用当前逻辑实体快照`" .-> ToolkitProject_model\n  ToolkitEditing -. "`[...]`" .-> ToolkitScript\n  ToolkitEditing -.-> ToolkitPerformance\n  ToolkitEditing -. "`验证候选零件的转换上下文`" .-> ToolkitSemantic\n  ToolkitEditing -. "`核对原始与候选的符号和调用诊断`" .-> ToolkitAnalysis\n  ToolkitHost -. "`[...]`" .-> ToolkitEditing\n  ToolkitHost -. "`验证格式编辑、显式操作及重构计划交付的操作与读取基准`" .-> ToolkitChange_plan\n  ToolkitHost -.-> ToolkitLint\n  ToolkitHost -. "`[...]`" .-> ToolkitLanguage\n  ToolkitHost -. "`[...]`" .-> ToolkitInvocations\n  ToolkitHost -. "`[...]`" .-> ToolkitPreview\n  ToolkitHost -. "`[...]`" .-> ToolkitEntities\n  ToolkitHost -. "`[...]`" .-> ToolkitView_service\n  ToolkitHost -.-> ToolkitProject_model\n  ToolkitHost -. "`独立序列化验证实体反向语义`" .-> ToolkitScript\n  ToolkitHost -. "`复用独占文件测试工程及写入统计`" .-> ToolkitWorkspace_fixtures\n  ToolkitHost -.-> ToolkitPerformance\n  ToolkitHost -. "`在同一工作区 Scope 建立和销毁有界 CPU 池`" .-> ToolkitCompute\n  ToolkitHost -. "`[...]`" .-> ToolkitFiles\n  ToolkitHost -. "`真实分析和三层往返验证共享源码、跨零件依赖与机械核心`" .-> ToolkitSemantic\n  ToolkitHost -. "`验证完整 TSX 正向装配、反向转换与真实文件写回`" .-> ToolkitConversion\n  ToolkitHost -. "`运行实际符号与调用分析验证零件语义装配`" .-> ToolkitAnalysis\n  ToolkitHost -. "`[...]`" .-> ToolkitDiagnostics\n  ToolkitHost -. "`实际调用 patch 匹配空壳验证明确失败与顺序输入保真`" .-> ToolkitMcp\n  ToolkitPi_plugin -. "`[...]`" .-> ToolkitHost\n  ToolkitMcp -.-> ToolkitHost\n  ToolkitPi_plugin -. "`加载 Pi 包内的运行时资源`" .-> ToolkitRelease_inputs\n  ToolkitPi_plugin -. "`读取和提交具名派生视图`" .-> ToolkitView_service\n  ToolkitPi_plugin -. "`对照视图依赖基准及派生区定义`" .-> ToolkitProject_model\n  ToolkitPi_plugin -. "`[...]`" .-> ToolkitScript\n  ToolkitPi_plugin -. "`发现 Skill 和启动会话前共用根设置预检`" .-> ToolkitFiles\n  ToolkitPi_plugin -. "`启动回环 HTTP，按原生读写模式只注册其它 MCP 工具`" .-> ToolkitMcp\n  ToolkitChange_plan -. "`只引用格式实体和读取基准；不调用实体服务或建立 Tree`" .-> ToolkitEntities\n  ToolkitChange_plan -. "`复用实体快照与统一操作合同`" .-> ToolkitProject_model\n  ToolkitChange_plan -. "`[...]`" .-> ToolkitScript\n  ToolkitChange_plan -. "`只读符号表与调用图`" .-> ToolkitAnalysis\n  ToolkitMcp -.-> ToolkitChange_plan\n  ToolkitLint -. "`[...]`" .-> ToolkitScript\n  ToolkitLint -. "`分析结果`" .-> ToolkitAnalysis\n  ToolkitLint_tests -. "`验证方法规则和完整图规则`" .-> ToolkitLint\n  ToolkitLint_test_support -. "`构造纯检查输入`" .-> ToolkitLint\n  ToolkitLanguage -. "`保留纯检查诊断及来源`" .-> ToolkitLint\n  ToolkitDiagnostics -. "`调用纯检查，诊断状态归 Diagnostics`" .-> ToolkitLint\n  ToolkitMcp -.-> ToolkitLint\n  ToolkitLint_tests -. "`真实结构化测试输入`" .-> ToolkitLint_test_support\n  ToolkitLint_tests -. "`消费共享 AST 类型`" .-> ToolkitScript\n  ToolkitLint_tests -.-> ToolkitAnalysis\n  ToolkitLint_test_support -. "`真实逻辑实体`" .-> ToolkitProject_model\n  ToolkitLint_test_support -. "`[...]`" .-> ToolkitScript\n  ToolkitLint_test_support -. "`同次符号和调用分析`" .-> ToolkitAnalysis\n  ToolkitLanguage -. "`共享实体服务与完整读取基准`" .-> ToolkitEntities\n  ToolkitLanguage -. "`按发布路径读取交付的 TS 视图身份、基准和坐标`" .-> ToolkitView_service\n  ToolkitLanguage -. "`定位工程文档的来源实体`" .-> ToolkitProject_model\n  ToolkitLanguage -. "`共享调用位置的源码字段键`" .-> ToolkitScript\n  ToolkitLanguage -. "`读取同次分析的绑定与调用关系`" .-> ToolkitAnalysis\n  ToolkitLanguage -. "`用本次查询已校验的快照计算诊断`" .-> ToolkitDiagnostics\n  ToolkitLanguage_tests -. "`真实装配与四类请求执行`" .-> ToolkitLanguage\n  ToolkitMcp -.-> ToolkitLanguage\n  ToolkitLanguage_tests -. "`建立真实实体 Layer`" .-> ToolkitEntities\n  ToolkitLanguage_tests -. "`装配真实视图 Layer`" .-> ToolkitView_service\n  ToolkitLanguage_tests -. "`读取实际文件修订`" .-> ToolkitProject_model\n  ToolkitLanguage_tests -. "`独占测试工程生命周期`" .-> ToolkitWorkspace_fixtures\n  ToolkitLanguage_tests -. "`建立真实文件边界`" .-> ToolkitFiles\n  ToolkitLanguage_tests -. "`注入真实诊断 Layer`" .-> ToolkitDiagnostics\n  ToolkitInvocations -.-> ToolkitPerformance\n  ToolkitRelease_inputs -. "`加载 CPU 后端与固定字体`" .-> ToolkitPreview\n  ToolkitRelease_inputs -. "`解释并投影发行 SDK`" .-> ToolkitSemantic\n  ToolkitPreview -. "`预览只读实体资源`" .-> ToolkitEntities\n  ToolkitPreview -.-> ToolkitView_service\n  ToolkitPreview -. "`使用文件、目录和固定输入组成的完整读取基准`" .-> ToolkitProject_model\n  ToolkitView_service -. "`解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG`" .-> ToolkitPreview\n  ToolkitDiagnostics -. "`复用预览字体、视口和 CPU 后端`" .-> ToolkitPreview\n  ToolkitEntities -.-> ToolkitProject_model\n  ToolkitEntities -. "`[...]`" .-> ToolkitScript\n  ToolkitEntities -.-> ToolkitPerformance\n  ToolkitEntities -. "`实体层唯一业务 IO；读取与提交分别授权到文件`" .-> ToolkitFiles\n  ToolkitEntities -. "`使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档`" .-> ToolkitSemantic\n  ToolkitEntities -. "`从同次快照与脚本 AST 构造符号表及调用图`" .-> ToolkitAnalysis\n  ToolkitView_service -. "`消费当批声明的来源，派生结果经实体入口整批交付`" .-> ToolkitEntities\n  ToolkitWorkspace_fixtures -.-> ToolkitEntities\n  ToolkitConversion -. "`[...]`" .-> ToolkitEntities\n  ToolkitDiagnostics -. "`诊断主动读取实体快照`" .-> ToolkitEntities\n  ToolkitView_service -. "`从本次逻辑快照识别独立 Canvas 及其来源`" .-> ToolkitProject_model\n  ToolkitView_service -. "`[...]`" .-> ToolkitScript\n  ToolkitView_service -.-> ToolkitPerformance\n  ToolkitView_service -. "`按池容量限制同批派生计算的投递`" .-> ToolkitCompute\n  ToolkitView_service -. "`消费已解析的公开调用接口`" .-> ToolkitSemantic\n  ToolkitView_service -. "`[...]`" .-> ToolkitConversion\n  ToolkitMcp -.-> ToolkitView_service\n  ToolkitScript -.-> ToolkitProject_model\n  ToolkitFiles -. "`文件边界使用统一相对路径校验与文件事实合同`" .-> ToolkitProject_model\n  ToolkitSemantic -. "`工程逻辑快照合同`" .-> ToolkitProject_model\n  ToolkitConversion -. "`[...]`" .-> ToolkitProject_model\n  ToolkitAnalysis -.-> ToolkitProject_model\n  ToolkitDiagnostics -. "`关联诊断所属零件`" .-> ToolkitProject_model\n  ToolkitMcp -. "`复用实体种类和请求路径使用的派生区定义`" .-> ToolkitProject_model\n  ToolkitScript -. "`读取只读脚本语料`" .-> ToolkitWorkspace_fixtures\n  ToolkitWorkspace_fixtures -. "`Canvas 语料复用 BES 解码`" .-> ToolkitScript\n  ToolkitCompute -. "`在线程内计算 TS 视图文本差异`" .-> ToolkitScript\n  ToolkitSemantic -. "`[...]`" .-> ToolkitScript\n  ToolkitConversion -. "`[...]`" .-> ToolkitScript\n  ToolkitAnalysis -.-> ToolkitScript\n  ToolkitDiagnostics -. "`读取脚本中的内联 Canvas 参数`" .-> ToolkitScript\n  ToolkitWorkspace_fixtures -.-> ToolkitCompute\n  ToolkitWorkspace_fixtures -. "`独占工程只装配既有真实文件服务`" .-> ToolkitFiles\n  ToolkitWorkspace_fixtures -. "`在调用方 Scope 装配真实转换 Layer`" .-> ToolkitConversion\n  ToolkitCompute -.-> ToolkitPerformance\n  ToolkitConversion -.-> ToolkitPerformance\n  ToolkitConversion -. "`[...]`" .-> ToolkitCompute\n  ToolkitSemantic -. "`符号表与调用图`" .-> ToolkitAnalysis\n  ToolkitDiagnostics -. "`读取已装配的零件上下文`" .-> ToolkitSemantic\n  ToolkitDiagnostics -.-> ToolkitAnalysis\n  ToolkitMcp -.-> ToolkitDiagnostics\n';case`workspace_services`:return'---\ntitle: "02a · 工作区三层与业务服务"\n---\ngraph TB\n  subgraph ToolkitHost["`工作区 Host`"]\n    ToolkitHost.Logic@{ shape: rectangle, label: "Host 组合根与受控入口" }\n  end\n  ToolkitView_service@{ shape: rectangle, label: "第三层：视图关联与交付" }\n  ToolkitDiagnostics@{ shape: rectangle, label: "诊断业务" }\n  ToolkitEditing@{ shape: rectangle, label: "编辑业务" }\n  ToolkitAssets@{ shape: rectangle, label: "生成任务与候选选择" }\n  subgraph ToolkitConversion["`仅缓存状态的转换服务`"]\n    ToolkitConversion.Ts@{ shape: rectangle, label: "零件与 TS 视图双向转换" }\n    ToolkitConversion.Tsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }\n    ToolkitConversion.Canvas@{ shape: rectangle, label: "Canvas 与 TSX 片段双向转换" }\n  end\n  ToolkitPreview@{ shape: rectangle, label: "Canvas 预览业务" }\n  ToolkitChange_plan@{ shape: rectangle, label: "变更计划纯计算" }\n  ToolkitEntities@{ shape: rectangle, label: "第二层：工程实体" }\n  ToolkitFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }\n  ToolkitSemantic@{ shape: rectangle, label: "语义装配" }\n  ToolkitAnalysis@{ shape: rectangle, label: "纯符号表与调用图" }\n  ToolkitHost.Logic -. "`Host 装配并单一消费文件变化；工程业务 IO 归实体`" .-> ToolkitFiles\n  ToolkitHost.Logic -. "`Host 主动重读实体；WorkspaceServices 读取状态`" .-> ToolkitEntities\n  ToolkitEntities -. "`实体层唯一业务 IO；读取与提交分别授权到文件`" .-> ToolkitFiles\n  ToolkitEntities -. "`使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档`" .-> ToolkitSemantic\n  ToolkitHost.Logic -. "`交付同次源快照与派生纠偏路径，汇总实际发布错误`" .-> ToolkitView_service\n  ToolkitView_service -. "`消费当批声明的来源，派生结果经实体入口整批交付`" .-> ToolkitEntities\n  ToolkitView_service -. "`消费已解析的公开调用接口`" .-> ToolkitSemantic\n  ToolkitView_service -. "`装配并共享零件视图生成和反向转换`" .-> ToolkitConversion.Ts\n  ToolkitView_service -. "`装配并共享独立 Canvas TSX 生成和反向转换`" .-> ToolkitConversion.Tsx\n  ToolkitConversion.Canvas -. "`实体输入与资源依赖`" .-> ToolkitEntities\n  ToolkitConversion.Ts -. "`转换读取原版零件及基准，具名视图保留源身份，反向结果由原版实体交付`" .-> ToolkitEntities\n  ToolkitConversion.Tsx -. "`独立 Canvas 与视图实体`" .-> ToolkitEntities\n  ToolkitConversion.Tsx -. "`共享节点转换与工作区缓存`" .-> ToolkitConversion.Canvas\n  ToolkitEntities -. "`从同次快照与脚本 AST 构造符号表及调用图`" .-> ToolkitAnalysis\n  ToolkitSemantic -. "`符号表与调用图`" .-> ToolkitAnalysis\n  ToolkitHost.Logic -. "`WorkspaceServices.ts 装配诊断与受控业务入口`" .-> ToolkitDiagnostics\n  ToolkitDiagnostics -. "`诊断主动读取实体快照`" .-> ToolkitEntities\n  ToolkitDiagnostics -. "`读取已装配的零件上下文`" .-> ToolkitSemantic\n  ToolkitDiagnostics -.-> ToolkitAnalysis\n  ToolkitHost.Logic -. "`WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令`" .-> ToolkitEditing\n  ToolkitEditing -. "`编辑候选经唯一实体入口提交`" .-> ToolkitEntities\n  ToolkitEditing -. "`验证候选零件的转换上下文`" .-> ToolkitSemantic\n  ToolkitEditing -. "`核对原始与候选的符号和调用诊断`" .-> ToolkitAnalysis\n  ToolkitEditing -. "`交付同次快照、分析及读取基准，取得统一实体操作`" .-> ToolkitChange_plan\n  ToolkitChange_plan -. "`只引用格式实体和读取基准；不调用实体服务或建立 Tree`" .-> ToolkitEntities\n  ToolkitChange_plan -. "`只读符号表与调用图`" .-> ToolkitAnalysis\n  ToolkitHost.Logic -. "`组合根装配工作区共享预览`" .-> ToolkitPreview\n  ToolkitView_service -. "`解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG`" .-> ToolkitPreview\n  ToolkitDiagnostics -. "`复用预览字体、视口和 CPU 后端`" .-> ToolkitPreview\n  ToolkitPreview -. "`预览只读实体资源`" .-> ToolkitEntities\n  ToolkitPreview -.-> ToolkitView_service\n  ToolkitHost.Logic -. "`持有资产任务并接入工程提交`" .-> ToolkitAssets\n  ToolkitAssets -. "`只消费实体提交恢复合同`" .-> ToolkitEntities\n  ToolkitAssets -. "`把候选测量转换为工程导入所需的几何和字节`" .-> ToolkitChange_plan\n';case`frontend`:return`---
title: "03 · VS Code 前端"
---
graph TB
  FrontendPackaging@{ shape: rectangle, label: "扩展清单与构建入口" }
  FrontendTests@{ shape: rectangle, label: "前端行为与生命周期测试" }
  FrontendPlugin@{ shape: rectangle, label: "VSCode 宿主与 Effect 组合根" }
  FrontendLanguage@{ shape: rectangle, label: "标准语言服务接入" }
  FrontendUi@{ shape: rectangle, label: "侧栏主页与调用记录页面" }
  FrontendHost@{ shape: rectangle, label: "Node 前端宿主能力" }
  FrontendHost_client@{ shape: rectangle, label: "浏览器与宿主共享合同" }
  FrontendHost -.-> FrontendHost_client
  FrontendUi -.-> FrontendHost_client
  FrontendPlugin -.-> FrontendHost_client
  FrontendTests -.-> FrontendHost_client
  FrontendLanguage -. "\`复用工作区相对路径校验\`" .-> FrontendHost
  FrontendPlugin -.-> FrontendHost
  FrontendTests -.-> FrontendHost
  FrontendPlugin -. "\`启动标准客户端，关闭时先释放消息连接\`" .-> FrontendLanguage
  FrontendTests -. "\`通过标准协议验证真实 Host 导航及文档关闭\`" .-> FrontendLanguage
  FrontendPlugin -.-> FrontendUi
  FrontendTests -.-> FrontendUi
  FrontendTests -.-> FrontendPlugin
`;case`pure_functions`:return`---
title: "04 · 业务纯计算"
---
graph TB
  PureCanvas@{ shape: rectangle, label: "Canvas 四向转换" }
  PureSlice_geometry@{ shape: rectangle, label: "九宫格放置几何" }
  PureFile_text@{ shape: rectangle, label: "统一文本文件策略" }
  PureHjson@{ shape: rectangle, label: "统一 Hjson 语法与写出" }
  PureCanvas -. "\`读写内联 Canvas 树\`" .-> PureHjson
`;case`canvas`:return'---\ntitle: "05 · Canvas 渲染产品"\n---\ngraph TB\n  CanvasRenderer_tests@{ shape: rectangle, label: "Canvas 渲染测试" }\n  CanvasRenderer_support@{ shape: rectangle, label: "CPU 后端测试支持" }\n  RendererEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }\n  RendererState@{ shape: rectangle, label: "渲染会话与资源结算" }\n  RendererNodes@{ shape: rectangle, label: "节点能力调度" }\n  RendererRaster@{ shape: rectangle, label: "CPU 光栅化与 PNG 编码" }\n  RendererFeatures@{ shape: rectangle, label: "节点绘制特性" }\n  RendererImages@{ shape: rectangle, label: "图片合成" }\n  RendererLayout@{ shape: rectangle, label: "确定性布局计算" }\n  RendererDom_schema@{ shape: rectangle, label: "文档输入校验" }\n  RendererFields@{ shape: rectangle, label: "特性有效值" }\n  RendererValues@{ shape: rectangle, label: "富文本解析" }\n  RendererSchema@{ shape: rectangle, label: "结构化节点 Schema" }\n  RendererContracts@{ shape: rectangle, label: "CanvasDocument 与渲染合同" }\n  CanvasRenderer_tests -. "`复用官方 CPU 后端初始化边界`" .-> CanvasRenderer_support\n  CanvasRenderer_tests -. "`核对渲染前后的完整请求输入`" .-> RendererContracts\n  CanvasRenderer_tests -. "`验证文档经唯一入口交付 PNG`" .-> RendererEntry\n  RendererSchema -. "`文档节点类型`" .-> RendererContracts\n  RendererNodes -. "`仅使用同次绘制的能力合同`" .-> RendererContracts\n  RendererFields -. "`消费节点类型白名单`" .-> RendererContracts\n  RendererImages -. "`通过同一绘制合同解析资源`" .-> RendererContracts\n  RendererValues -. "`产生具名文本段`" .-> RendererContracts\n  RendererLayout -. "`交付唯一布局结果`" .-> RendererContracts\n  RendererRaster -. "`像素与 PNG 结果`" .-> RendererContracts\n  RendererState -. "`会话与资源状态`" .-> RendererContracts\n  RendererEntry -. "`唯一入口输入输出`" .-> RendererContracts\n  RendererDom_schema -. "`提取节点专属字段`" .-> RendererSchema\n  RendererFields -. "`消费唯一节点 Schema`" .-> RendererSchema\n  RendererLayout -. "`消费同次校验后的节点字段与身份`" .-> RendererDom_schema\n  RendererState -. "`文档校验`" .-> RendererDom_schema\n  RendererNodes -. "`消费确定布局节点`" .-> RendererLayout\n  RendererNodes -. "`递归顺序由调度拥有，节点投影由特性拥有`" .-> RendererFeatures\n  RendererState -. "`能力调度`" .-> RendererNodes\n  RendererLayout -. "`持有节点有效值的唯一布局结果`" .-> RendererFields\n  RendererImages -. "`消费同一布局结果`" .-> RendererLayout\n  RendererFeatures -. "`复用节点投影输入和同次会话合同`" .-> RendererImages\n  RendererLayout -. "`持有解析后的同次文本段`" .-> RendererValues\n  RendererState -. "`布局阶段`" .-> RendererLayout\n  RendererState -. "`会话拥有独占软件 surface`" .-> RendererRaster\n  RendererEntry -. "`内存软件 surface`" .-> RendererRaster\n  RendererEntry -. "`独占会话与资源结算`" .-> RendererState\n';case`tooling`:return`---
title: "10 · 开发治理"
---
graph TB
  ToolsTests@{ shape: rectangle, label: "自身回归测试" }
  ToolsHooks@{ shape: rectangle, label: "Git 钩子转发" }
  ToolsTesting@{ shape: rectangle, label: "测试夹具" }
  ToolsCli@{ shape: rectangle, label: "CLI 与进程边界" }
  ToolsCoding@{ shape: rectangle, label: "Java 风格规则" }
  ToolsArchitecture@{ shape: rectangle, label: "架构模型解析" }
  ToolsRequirement_documents@{ shape: rectangle, label: "新版需求图与文档环境" }
  ToolsTest_metrics@{ shape: rectangle, label: "模块测试指标基线" }
  ToolsCli -.-> ToolsArchitecture
  ToolsCli -.-> ToolsCoding
  ToolsTests -.-> ToolsCli
  ToolsTesting -.-> ToolsCli
  ToolsHooks -.-> ToolsCli
  ToolsCoding -.-> ToolsArchitecture
  ToolsTests -.-> ToolsArchitecture
  ToolsTests -.-> ToolsCoding
  ToolsTests -.-> ToolsTesting
`;case`repository`:return`---
title: "11 · 仓库基础"
---
graph TB
  RepositoryBuild@{ shape: rectangle, label: "mise 工具链与依赖锁定" }
  RepositoryInstructions@{ shape: rectangle, label: "开发指引" }
  RepositoryGit@{ shape: rectangle, label: "版本控制" }
  RepositoryEditor@{ shape: rectangle, label: "编辑器配置" }
`;case`specifications`:return`---
title: "12 · 工具链规范"
---
graph TB
  SpecificationsTooling@{ shape: rectangle, label: "治理契约" }
  SpecificationsLayout@{ shape: rectangle, label: "文件布局契约" }
  SpecificationsDevelopment@{ shape: rectangle, label: "开发与协作契约" }
  SpecificationsRuntime@{ shape: rectangle, label: "Toolkit 运行时合同" }
  SpecificationsWorkspace_files@{ shape: rectangle, label: "工程文件合同" }
  SpecificationsHjson@{ shape: rectangle, label: "Hjson 统一格式合同" }
  SpecificationsEntities@{ shape: rectangle, label: "第二层实体基础设施合同" }
  SpecificationsHost_configuration@{ shape: rectangle, label: "保留 Host 配置合同" }
  SpecificationsBescript@{ shape: rectangle, label: "BEScript 内部格式" }
  SpecificationsCanvas_render@{ shape: rectangle, label: "Canvas 渲染规范" }
  SpecificationsVscode_frontend@{ shape: rectangle, label: "VS Code 前端职责" }
  SpecificationsCanvas@{ shape: rectangle, label: "Canvas 转换合同" }
  SpecificationsPreview@{ shape: rectangle, label: "静态预览与发布合同" }
  SpecificationsAnalysis@{ shape: rectangle, label: "工程分析合同" }
`;case`documentation`:return`---
title: "13 · 产品文档"
---
graph TB
  DocumentationManual@{ shape: rectangle, label: "MechToolkit 发布与开发指南" }
`;default:throw Error(`Unknown viewId: `+e)}};export{e as mmdSource};