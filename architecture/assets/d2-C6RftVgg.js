var e=e=>{switch(e){case`assets_context`:return`direction: down

Frontend: {
  label: "单一前端扩展"
}
Asset_settings: {
  label: "VS Code 原生工作区配置"
}
Toolkit: {
  label: "Toolkit TypeScript 产品"
}
Runninghub: {
  label: "RunningHub 原生 ComfyUI"
}
Comfy_cloud: {
  label: "官方 Comfy Cloud"
}
Asset_storage: {
  label: "工程外资产暂存"
}

Frontend -> Toolkit: "[...]"
Toolkit -> Frontend: "通过原生配置适配验证当前值、边界与读取失败"
Toolkit -> Runninghub: "原生代理上传、prompt、history、view 与公开模型事实"
Toolkit -> Comfy_cloud: "Comfy API v2 的 assets、jobs 与任务级取消"
Asset_settings -> Toolkit: "同一宿主来源提供公开参数和凭据端口"
Toolkit -> Asset_storage: "暂存原始内容及按 Scope 释放"
`;case`assets_pipeline`:return`direction: down

ToolkitMcp: {
  label: "MCP 协议接入"

  Logic: {
    label: "工具合同与 HTTP 接入"
  }
}
ToolkitHost: {
  label: "工作区 Host"

  Logic: {
    label: "Host 组合根与受控入口"
  }
}
ToolkitAssets: {
  label: "生成任务与候选选择"
}
ToolkitEditing: {
  label: "编辑业务"
}
ToolkitAsset_generation: {
  label: "生成能力与远端执行"
}
ToolkitAsset_processing: {
  label: "贴图合成、产物校验与切片预览"
}
ToolkitAsset_candidates: {
  label: "工程外字节暂存"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitConfig: {
  label: "配置来源抽象与实现"

  Logic: {
    label: "只读配置来源"
  }
}
Renderer: {
  label: "Canvas CPU 渲染引擎"
}

ToolkitMcp.Logic -> ToolkitHost.Logic
ToolkitHost.Logic -> ToolkitAssets: "持有资产任务并接入工程提交"
ToolkitMcp.Logic -> ToolkitAssets: "复用资产任务的状态值，协议仅负责输出编码"
ToolkitAssets -> ToolkitConfig.Logic: "复用资产能力定义"
ToolkitAssets -> ToolkitAsset_generation: "复用生成和评阅的输入与结果合同"
ToolkitAsset_generation -> ToolkitConfig.Logic: "注入的公开配置与独立凭据端口"
ToolkitAssets -> ToolkitAsset_processing: "复用候选测量及预览合同"
ToolkitAssets -> ToolkitAsset_candidates: "暂存并释放工作区候选"
ToolkitHost.Logic -> ToolkitEditing: "WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令"
ToolkitHost.Logic -> ToolkitEntities: "Host 主动重读实体；WorkspaceServices 读取状态"
ToolkitAssets -> ToolkitEntities: "只消费实体提交恢复合同"
ToolkitEditing -> ToolkitEntities: "编辑候选经唯一实体入口提交"
ToolkitAsset_processing -> Renderer: "复用 Canvas CPU 预览"
`;case`assets_components`:return`direction: down

ToolkitAsset_generation: {
  label: "生成能力与远端执行"

  Entry: {
    label: "生成与评阅调用入口"
  }
  Workflows: {
    label: "生产工作流绑定"
  }
  Transport: {
    label: "Comfy 提供者执行边界"
  }
  Capabilities: {
    label: "能力输入与候选分组"
  }
}
ToolkitAsset_processing: {
  label: "贴图合成、产物校验与切片预览"

  Slice: {
    label: "Canvas 九宫格预览"
  }
  Inspection: {
    label: "确定性合成与内容校验"
  }
}
ToolkitHost: {
  label: "工作区 Host"

  LogicAsset_commands: {
    label: "Host 资产命令与工程提交协调"
  }
}
ToolkitAssets: {
  label: "生成任务与候选选择"

  Scheduler: {
    label: "生成调度"
  }
  Confirmation: {
    label: "候选确认与保留"
  }
  Review: {
    label: "选定候选的只读操作"
  }
  Contracts: {
    label: "任务与候选合同"
  }
  Staged_files: {
    label: "候选文件组保管"
  }
}
ToolkitEditing: {
  label: "编辑业务"

  Asset_import: {
    label: "工程资产导入准备"
  }
}
Runninghub: {
  label: "RunningHub 原生 ComfyUI"
}
Comfy_cloud: {
  label: "官方 Comfy Cloud"
}
ResourcesAsset_workflows: {
  label: "资产工作流与模板资源"
}
ToolkitChange_plan: {
  label: "变更计划纯计算"
}
ToolkitAsset_candidates: {
  label: "工程外字节暂存"

  Storage: {
    label: "暂存标识与独立字节流"
  }
}
ToolkitEntities: {
  label: "第二层：工程实体"

  Transaction: {
    label: "提交与实际重读"
  }
}

ToolkitAssets.Scheduler -> ToolkitAssets.Contracts: "登记独立的任务和候选事实"
ToolkitAssets.Confirmation -> ToolkitAssets.Contracts: "按候选标识协调消费及关联工程提交"
ToolkitAssets.Review -> ToolkitAssets.Contracts: "选择已校验候选"
ToolkitAssets.Scheduler -> ToolkitAssets.Staged_files: "登记已校验的完整文件组"
ToolkitAssets.Confirmation -> ToolkitAssets.Staged_files: "读入实际字节并统一退出保管"
ToolkitAssets.Review -> ToolkitAssets.Staged_files: "读取已登记候选成员"
ToolkitAsset_generation.Workflows -> ToolkitAsset_generation.Capabilities: "核对能力角色与候选合同"
ToolkitAsset_generation.Entry -> ToolkitAsset_generation.Capabilities: "组装并验证候选成员"
ToolkitAsset_generation.Entry -> ToolkitAsset_generation.Workflows: "选择并绑定已验证的具体工作流"
ToolkitAsset_generation.Entry -> ToolkitAsset_generation.Transport: "交付原生执行输入并接收远端输出"
ToolkitAssets.Scheduler -> ToolkitAsset_processing.Inspection: "交付选定模板与纹理，核对单张成品 PNG"
ToolkitAssets.Staged_files -> ToolkitAsset_candidates.Storage: "以暂存标识访问字节"
ToolkitHost.LogicAsset_commands -> ToolkitAssets.Confirmation: "委托确认并提供唯一工程提交能力"
ToolkitHost.LogicAsset_commands -> ToolkitEditing.Asset_import: "把资产服务交付的导入意图接入共享提交"
ToolkitEditing.Asset_import -> ToolkitEntities.Transaction: "复用实体提交、重读及工程恢复"
ToolkitEditing.Asset_import -> ToolkitChange_plan: "由工程主体基准和候选几何计算独立底图"
ToolkitAsset_generation.Capabilities -> ResourcesAsset_workflows: "读取选定模板的底图、遮罩与几何"
ToolkitAsset_generation.Transport -> Runninghub: "原生代理上传、prompt、history、view 与公开模型事实"
ToolkitAsset_generation.Transport -> Comfy_cloud: "Comfy API v2 的 assets、jobs 与任务级取消"
ToolkitAssets -> ToolkitChange_plan: "把候选测量转换为工程导入所需的几何和字节"
ToolkitChange_plan -> ToolkitEntities: "只引用格式实体和读取基准；不调用实体服务或建立 Tree"
`;case`asset_generation_flow`:return`direction: right

ToolkitMcpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitAssetsScheduler: {
  label: "生成调度"
}
ToolkitAsset_candidatesStorage: {
  label: "暂存标识与独立字节流"
}
ToolkitAsset_generationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAsset_generationWorkflows: {
  label: "生产工作流绑定"
}
ToolkitAsset_generationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAsset_generationCapabilities: {
  label: "能力输入与候选分组"
}
ToolkitAsset_processingInspection: {
  label: "确定性合成与内容校验"
}
ToolkitAssetsStaged_files: {
  label: "候选文件组保管"
}
ToolkitAssetsContracts: {
  label: "任务与候选合同"
}

ToolkitMcpLogic -> ToolkitHostLogic: "具名请求、输入角色与本次质量要求"
ToolkitHostLogic -> ToolkitAssetsScheduler: "提交给工作区任务"
ToolkitAssetsScheduler -> ToolkitAsset_candidatesStorage: "接管请求输入流"
ToolkitAssetsScheduler -> ToolkitHostLogic: "接受后立即返回 taskId"
ToolkitAssetsScheduler -> ToolkitAsset_generationEntry: "取得执行许可后交付工作区持有的输入"
ToolkitAsset_generationEntry -> ToolkitAsset_generationWorkflows: "匹配能力、输入角色及模型节点"
ToolkitAsset_generationWorkflows -> ToolkitAsset_generationEntry: "原生 graph、上传描述、输出映射"
ToolkitAsset_generationEntry -> ToolkitAsset_generationTransport: "执行具体 graph"
ToolkitAsset_generationTransport -> ToolkitAsset_generationEntry: "由选定提供者返回远端任务标识、执行事实与具名输出字节流"
ToolkitAsset_generationEntry -> ToolkitAsset_generationCapabilities: "按能力核对输出角色完整性"
ToolkitAsset_generationEntry -> ToolkitAssetsScheduler: "具名待处理产物、能力参数和远端执行事实"
ToolkitAssetsScheduler -> ToolkitAsset_processingInspection: "提供具名产物读取流、角色与要求"
ToolkitAsset_processingInspection -> ToolkitAssetsScheduler: "实测校验结果"
ToolkitAssetsScheduler -> ToolkitAssetsStaged_files: "暂存已校验的完整文件组"
ToolkitAssetsStaged_files -> ToolkitAsset_candidatesStorage: "登记逐成员的实际字节"
ToolkitAssetsScheduler -> ToolkitAssetsContracts: "全批通过后登记候选标识及成员"
ToolkitHostLogic -> ToolkitAssetsScheduler: "按 taskId 查询实际状态或已登记候选"
ToolkitHostLogic -> ToolkitMcpLogic: "候选清单及已校验图片内容"
`;case`asset_confirmation_flow`:return`direction: right

ToolkitMcpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitHostLogicAsset_commands: {
  label: "Host 资产命令与工程提交协调"
}
ToolkitAssetsConfirmation: {
  label: "候选确认与保留"
}
ToolkitEditingAsset_import: {
  label: "工程资产导入准备"
}
ToolkitEntitiesTransaction: {
  label: "提交与实际重读"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}

ToolkitMcpLogic -> ToolkitHostLogicAsset_commands: "候选标识、目标工程相对路径及写入意图"
ToolkitHostLogicAsset_commands -> ToolkitAssetsConfirmation: "受理确认并提供工作区提交入口"
ToolkitAssetsConfirmation -> ToolkitEditingAsset_import: "固定候选文件与导入意图，经注入的提交入口准备统一 EntityChange"
ToolkitEditingAsset_import -> ToolkitEntitiesTransaction: "复核基准、写入和实际重读"
ToolkitEntitiesTransaction -> ToolkitAssetsConfirmation: "通过提交入口交付提交标识、写入事实及实际重读结果"
ToolkitHostLogicAsset_commands -> ToolkitView_service: "用同次成功重读的变化刷新视图"
ToolkitAssetsConfirmation -> ToolkitHostLogicAsset_commands: "成功后结清候选并交付入库 GUID 与编辑结果"
ToolkitHostLogicAsset_commands -> ToolkitMcpLogic: "交付实际 GUID、资源相对路径与阶段结果"
`;case`asset_cancel_flow`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitAssetsScheduler: {
  label: "生成调度"
}
ToolkitAsset_generationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAssetsStaged_files: {
  label: "候选文件组保管"
}
ToolkitAssetsConfirmation: {
  label: "候选确认与保留"
}
ToolkitAsset_candidatesStorage: {
  label: "暂存标识与独立字节流"
}

ToolkitHostLogic -> ToolkitAssetsScheduler: "显式取消生成，或关闭 Host Scope"
ToolkitAssetsScheduler -> ToolkitAsset_generationTransport: "停止本地执行，返回已核实的远端停止事实"
ToolkitAssetsScheduler -> ToolkitAssetsStaged_files: "释放未交付产物"
ToolkitHostLogic -> ToolkitAssetsConfirmation: "明确丢弃候选"
ToolkitAssetsConfirmation -> ToolkitAssetsStaged_files: "等待已受理的收尾后移交释放权"
ToolkitAssetsStaged_files -> ToolkitAsset_candidatesStorage: "释放批次成员"
`;case`asset_review_flow`:return`direction: right

ToolkitMcpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitAssetsReview: {
  label: "选定候选的只读操作"
}
ToolkitAssetsStaged_files: {
  label: "候选文件组保管"
}
ToolkitAsset_processingSlice: {
  label: "Canvas 九宫格预览"
}
RendererEntry: {
  label: "Host 的 PNG 输出"
}
ToolkitAsset_generationEntry: {
  label: "生成与评阅调用入口"
}

ToolkitMcpLogic -> ToolkitHostLogic: "候选标识、预览主体尺寸或评阅指令"
ToolkitHostLogic -> ToolkitAssetsReview: "读取已校验的选定候选"
ToolkitAssetsReview -> ToolkitAssetsStaged_files: "打开本次操作独立字节流"
ToolkitAssetsReview -> ToolkitAsset_processingSlice: "用候选内原生向量、源主体及目标主体尺寸得到 PNG"
ToolkitAsset_processingSlice -> RendererEntry: "渲染绑定候选图片的 CanvasDocument"
ToolkitAssetsReview -> ToolkitAsset_generationEntry: "按明确工作流请求独立的视觉评阅"
ToolkitHostLogic -> ToolkitMcpLogic: "返回预览 PNG 或评阅意见，供后续明确选择"
`;case`asset_reconciliation_flow`:return`direction: right

ToolkitEntitiesTransaction: {
  label: "提交与实际重读"
}
ToolkitMcpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitHostLogicAsset_commands: {
  label: "Host 资产命令与工程提交协调"
}
ToolkitAssetsConfirmation: {
  label: "候选确认与保留"
}
ToolkitHostLogicRefresh: {
  label: "唯一文件变化主动调度"
}
ToolkitEntitiesRefresh: {
  label: "显式重读与基准交付"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}

ToolkitEntitiesTransaction -> ToolkitHostLogicAsset_commands: "交付写入事实、重读错误和提交标识"
ToolkitHostLogicAsset_commands -> ToolkitAssetsConfirmation: "保存提交标识及待恢复回执，保留候选"
ToolkitHostLogicRefresh -> ToolkitEntitiesRefresh: "实际文件事件或共享工作区重新读取"
ToolkitEntitiesRefresh -> ToolkitEntitiesTransaction: "以重建后的实际文件核对待恢复提交"
ToolkitEntitiesTransaction -> ToolkitHostLogicRefresh: "交付实际变更、资源身份或冲突"
ToolkitHostLogicRefresh -> ToolkitView_service: "刷新实际变化，单独交付刷新错误"
ToolkitHostLogicAsset_commands -> ToolkitAssetsConfirmation: "按提交标识交付核对结论，归还可用性或消费候选"
ToolkitMcpLogic -> ToolkitHostLogicAsset_commands: "读取已记录的候选和提交结果"
`;case`asset_implementation_order`:return`direction: right

ToolkitAssetsScheduler: {
  label: "生成调度"
}
ToolkitAsset_processingInspection: {
  label: "确定性合成与内容校验"
}
ToolkitAssetsReview: {
  label: "选定候选的只读操作"
}
ToolkitAsset_processingSlice: {
  label: "Canvas 九宫格预览"
}
ToolkitHostLogicAsset_commands: {
  label: "Host 资产命令与工程提交协调"
}
ToolkitEntitiesTransaction: {
  label: "提交与实际重读"
}
ToolkitAsset_generationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAsset_generationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAsset_generationCapabilities: {
  label: "能力输入与候选分组"
}

ToolkitAssetsScheduler -> ToolkitAsset_processingInspection: "1a · 用固定纹理和含不对称角饰及留白的模板验证合成、alpha、外扩及保护区"
ToolkitAssetsReview -> ToolkitAsset_processingSlice: "1b · 用同一候选验证多尺寸下的四角、边带、中心、接缝以及越出主体的像素"
ToolkitHostLogicAsset_commands -> ToolkitEntitiesTransaction: "1c · 在实际 Canvas 验证主体几何、底图偏移、GUID、切片向量、按钮交互和重复写入拒绝"
ToolkitAsset_generationEntry -> ToolkitAsset_generationTransport: "2a · 任一提供者可先交付真实中心纹理。按工作流版本验收实际节点、模型和多次生成样例"
ToolkitHostLogicAsset_commands -> ToolkitAssetsScheduler: "2b · 用远端纹理复跑生成到 Canvas 引用，验收四并发、取消事实和释放。按已验证能力注册 MCP，复用现有 Node.js 交付"
ToolkitAssetsScheduler -> ToolkitAsset_generationCapabilities: "3 · 用背景、图标及 Spine 文件组验收各自产物、校验和工程引用，接入已验证的视觉评阅"
`;case`asset_runninghub_execution`:return`direction: right

ToolkitAsset_generationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAsset_generationTransport: {
  label: "Comfy 提供者执行边界"
}
Runninghub: {
  label: "RunningHub 原生 ComfyUI"
}

ToolkitAsset_generationEntry -> ToolkitAsset_generationTransport: "显式选择 RunningHub 和对应已验证的 API graph"
ToolkitAsset_generationTransport -> Runninghub: "upload/image → prompt → history → view"
Runninghub -> ToolkitAsset_generationTransport: "promptId、执行事实与具名节点输出"
`;case`asset_comfy_cloud_execution`:return`direction: right

ToolkitAsset_generationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAsset_generationTransport: {
  label: "Comfy 提供者执行边界"
}
Comfy_cloud: {
  label: "官方 Comfy Cloud"
}

ToolkitAsset_generationEntry -> ToolkitAsset_generationTransport: "显式选择 Comfy Cloud 和对应已验证的 API graph"
ToolkitAsset_generationTransport -> Comfy_cloud: "上传 assets、提交 jobs、按 job ID 查询并下载输出"
Comfy_cloud -> ToolkitAsset_generationTransport: "job ID、实际状态、具名输出与内容链接"
`;case`asset_nine_slice_flow`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"

  Asset_commands: {
    label: "Host 资产命令与工程提交协调"
  }
}
ToolkitAssetsScheduler: {
  label: "生成调度"
}
ToolkitAsset_generationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAsset_generationCapabilities: {
  label: "能力输入与候选分组"
}
ResourcesAsset_workflows: {
  label: "资产工作流与模板资源"
}
ToolkitAsset_generationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAsset_processingInspection: {
  label: "确定性合成与内容校验"
}
ToolkitAssetsStaged_files: {
  label: "候选文件组保管"
}
ToolkitAssetsContracts: {
  label: "任务与候选合同"
}
ToolkitAssetsReview: {
  label: "选定候选的只读操作"
}
ToolkitAsset_processingSlice: {
  label: "Canvas 九宫格预览"
}
PureSlice_geometry: {
  label: "九宫格放置几何"
}
RendererEntry: {
  label: "Host 的 PNG 输出"
}
ToolkitAssetsConfirmation: {
  label: "候选确认与保留"
}
ToolkitEditingAsset_import: {
  label: "工程资产导入准备"
}
ToolkitChange_plan: {
  label: "变更计划纯计算"
}
ToolkitEntitiesTransaction: {
  label: "提交与实际重读"
}

ToolkitHostLogic -> ToolkitAssetsScheduler: "UI 贴图请求：模板版本和纹理描述"
ToolkitAssetsScheduler -> ToolkitAsset_generationEntry: "按显式提供者生成"
ToolkitAsset_generationEntry -> ToolkitAsset_generationCapabilities: "取得模板、纹理规格与切片定义"
ToolkitAsset_generationCapabilities -> ResourcesAsset_workflows: "读取底图、遮罩、源主体和源矩形"
ToolkitAsset_generationEntry -> ToolkitAsset_generationTransport: "执行选定提供者上验证过的纹理工作流"
ToolkitAsset_generationEntry -> ToolkitAssetsScheduler: "模板、切片定义和具名纹理"
ToolkitAssetsScheduler -> ToolkitAsset_processingInspection: "用 CanvasKit 将纹理合成进中心区域"
ToolkitAsset_processingInspection -> ToolkitAssetsScheduler: "单张成品 PNG"
ToolkitAssetsScheduler -> ToolkitAssetsStaged_files: "暂存成品 PNG"
ToolkitAssetsScheduler -> ToolkitAsset_processingInspection: "验证成品像素、alpha 与切片几何"
ToolkitAssetsScheduler -> ToolkitAssetsContracts: "按候选身份固定成品、切片定义及源主体"
ToolkitHostLogic -> ToolkitAssetsReview: "预览同一候选在给定主体尺寸的效果"
ToolkitAssetsReview -> ToolkitAsset_processingSlice: "交付候选 PNG、切片定义及目标主体"
ToolkitAsset_processingSlice -> PureSlice_geometry: "按主体与四侧外扩量得到独立底图矩形"
ToolkitAsset_processingSlice -> RendererEntry: "按主体与扩展底图装配 CanvasDocument，输出 PNG"
ToolkitHostLogic.Asset_commands -> ToolkitAssetsConfirmation: "明确确认并取得成品、切片定义及源主体"
ToolkitHostLogic.Asset_commands -> ToolkitEditingAsset_import: "交付资产和明确 Canvas 写入意图"
ToolkitEditingAsset_import -> ToolkitChange_plan: "以实际草图主体为基准求同一底图矩形"
ToolkitEditingAsset_import -> ToolkitEntitiesTransaction: "持久化扩展底图与资源引用，保留原主体几何"
ToolkitEntitiesTransaction -> ToolkitHostLogic.Asset_commands: "重读并交付实际 GUID 与提交回执"
`;case`ui_asset_reuse_flow`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"

  Asset_commands: {
    label: "Host 资产命令与工程提交协调"
  }
}
ToolkitAssetsScheduler: {
  label: "生成调度"
}
ToolkitAssetsContracts: {
  label: "任务与候选合同"
}
ToolkitAsset_generationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitEditingAsset_import: {
  label: "工程资产导入准备"
}
ToolkitEntitiesTransaction: {
  label: "提交与实际重读"
}

ToolkitHostLogic -> ToolkitAssetsScheduler: "传入 Canvas 组件需求及风格版本"
ToolkitAssetsScheduler -> ToolkitAssetsContracts: "按风格、类型、语义角色及尺寸匹配实际工程资源"
ToolkitAssetsScheduler -> ToolkitAsset_generationEntry: "同批次归并相容角色，只生成缺项"
ToolkitAsset_generationEntry -> ToolkitAssetsScheduler: "返回同一风格约束下的九宫格或静态图标"
ToolkitHostLogic.Asset_commands -> ToolkitEditingAsset_import: "按目标布局复用现有 GUID 或确认新候选"
ToolkitEditingAsset_import -> ToolkitEntitiesTransaction: "将同一资源引用应用到各组件，保留主体布局"
`;case`canvas_render`:return`direction: down

RendererEntry: {
  label: "Host 的 PNG 输出"
}
RendererState: {
  label: "渲染会话与资源结算"
}
RendererNodes: {
  label: "节点能力调度"
}
RendererRaster: {
  label: "CPU 光栅化与 PNG 编码"
}
RendererFeatures: {
  label: "节点绘制特性"
}
RendererImages: {
  label: "图片合成"
}
RendererLayout: {
  label: "确定性布局计算"
}
RendererDom_schema: {
  label: "文档输入校验"
}
RendererFields: {
  label: "特性有效值"
}
RendererValues: {
  label: "富文本解析"
}
RendererSchema: {
  label: "结构化节点 Schema"
}
RendererContracts: {
  label: "CanvasDocument 与渲染合同"
}

RendererSchema -> RendererContracts: "文档节点类型"
RendererNodes -> RendererContracts: "仅使用同次绘制的能力合同"
RendererFields -> RendererContracts: "消费节点类型白名单"
RendererImages -> RendererContracts: "通过同一绘制合同解析资源"
RendererValues -> RendererContracts: "产生具名文本段"
RendererLayout -> RendererContracts: "交付唯一布局结果"
RendererRaster -> RendererContracts: "像素与 PNG 结果"
RendererState -> RendererContracts: "会话与资源状态"
RendererEntry -> RendererContracts: "唯一入口输入输出"
RendererDom_schema -> RendererSchema: "提取节点专属字段"
RendererFields -> RendererSchema: "消费唯一节点 Schema"
RendererLayout -> RendererDom_schema: "消费同次校验后的节点字段与身份"
RendererState -> RendererDom_schema: "文档校验"
RendererNodes -> RendererLayout: "消费确定布局节点"
RendererNodes -> RendererFeatures: "递归顺序由调度拥有，节点投影由特性拥有"
RendererState -> RendererNodes: "能力调度"
RendererLayout -> RendererFields: "持有节点有效值的唯一布局结果"
RendererImages -> RendererLayout: "消费同一布局结果"
RendererFeatures -> RendererImages: "复用节点投影输入和同次会话合同"
RendererLayout -> RendererValues: "持有解析后的同次文本段"
RendererState -> RendererLayout: "布局阶段"
RendererState -> RendererRaster: "会话拥有独占软件 surface"
RendererEntry -> RendererRaster: "内存软件 surface"
RendererEntry -> RendererState: "独占会话与资源结算"
`;case`pi_session_start`:return`direction: right

Pi_agent: {
  label: "Pi 官方运行时"
}
ToolkitPi_pluginLogic: {
  label: "扩展生命周期与接入"

  Native_views: {
    label: "原生视图工具"
  }
}
ToolkitConfigLogic: {
  label: "只读配置来源"
}
ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitMcpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}

Pi_agent -> ToolkitPi_pluginLogic: "session_start：ctx.cwd 与 flags"
ToolkitPi_pluginLogic -> ToolkitConfigLogic: "读取显式配置"
ToolkitPi_pluginLogic -> ToolkitHostLogic: "建立 memory Host"
ToolkitPi_pluginLogic -> ToolkitMcpLogic: "启动回环 HTTP，取得 endpoint"
ToolkitPi_pluginLogic -> Pi_agent: "登记本会话 HTTP endpoint"
Pi_agent -> ToolkitMcpLogic: "查询、重构及其它 MCP 请求"
ToolkitPi_pluginLogic.Native_views -> ToolkitHostLogic: "虚拟 read、edit、write 请求与取消信号"
ToolkitHostLogic -> ToolkitView_service: "计算具名视图"
`;case`pi_session_shutdown`:return`direction: right

Pi_agent: {
  label: "Pi 官方运行时"
}
ToolkitPi_pluginLogic: {
  label: "扩展生命周期与接入"
}
ToolkitMcpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}

Pi_agent -> ToolkitPi_pluginLogic: "session_shutdown"
ToolkitPi_pluginLogic -> Pi_agent: "unregisterMcpServer：结束连接与调用"
ToolkitPi_pluginLogic -> ToolkitMcpLogic: "关闭回环 HTTP"
ToolkitPi_pluginLogic -> ToolkitHostLogic: "关闭 Scope，取消调用并释放候选"
`;case`pi_context`:return`direction: down

Pi_agent: {
  label: "Pi 官方运行时"
}
Toolkit: {
  label: "Toolkit TypeScript 产品"
}
Documentation: {
  label: "产品规范与参考"

  Manual: {
    label: "MechToolkit 发布与开发指南"
  }
}

Pi_agent -> Toolkit: "官方扩展加载、会话事件、MCP 连接与结果交付"
Toolkit -> Documentation.Manual: "同树版本的 MechToolkit Skill"
`;case`pi_integration`:return`direction: down

ToolkitPi_plugin: {
  label: "Pi 官方扩展适配"

  Logic: {
    label: "扩展生命周期与接入"

    Registration: {
      label: "扩展工厂与 flags"
    }
    Lifecycle: {
      label: "会话拥有的工作区资源"
    }
    Context: {
      label: "Skill 与系统提示词"
    }
    Native_views: {
      label: "原生视图工具"
    }
  }
}
ToolkitConfigLogicPi: {
  label: "Pi 只读参数归一化"
}
ToolkitMcp: {
  label: "MCP 协议接入"

  Logic: {
    label: "工具合同与 HTTP 接入"
  }
}
ToolkitHost: {
  label: "工作区 Host"

  Logic: {
    label: "Host 组合根与受控入口"
  }
}
ToolkitInvocations: {
  label: "调用记录与取消"
}

ToolkitPi_plugin.Logic.Registration -> ToolkitPi_plugin.Logic.Lifecycle: "声明会话唯一工作区资源"
ToolkitPi_plugin.Logic.Registration -> ToolkitPi_plugin.Logic.Context: "绑定官方上下文输入"
ToolkitPi_plugin.Logic.Registration -> ToolkitPi_plugin.Logic.Native_views: "注册接管原生文件工具"
ToolkitPi_plugin.Logic.Lifecycle -> ToolkitHost.Logic: "绑定唯一 Host 生命周期合同"
ToolkitPi_plugin.Logic.Native_views -> ToolkitHost.Logic: "读取并提交内存视图"
ToolkitMcp.Logic -> ToolkitHost.Logic
ToolkitHost.Logic -> ToolkitInvocations: "外部请求登记结果与取消；状态刷新只读取"
ToolkitPi_plugin.Logic -> ToolkitMcp.Logic: "启动回环 HTTP，按原生读写模式只注册其它 MCP 工具"
`;case`pi_components`:return`direction: down

ToolkitPi_pluginLogicRegistration: {
  label: "扩展工厂与 flags"
}
ToolkitPi_pluginLogicLifecycle: {
  label: "会话拥有的工作区资源"
}
ToolkitPi_pluginLogicContext: {
  label: "Skill 与系统提示词"
}
ToolkitPi_pluginLogicNative_views: {
  label: "原生视图工具"
}

ToolkitPi_pluginLogicRegistration -> ToolkitPi_pluginLogicLifecycle: "声明会话唯一工作区资源"
ToolkitPi_pluginLogicRegistration -> ToolkitPi_pluginLogicContext: "绑定官方上下文输入"
ToolkitPi_pluginLogicRegistration -> ToolkitPi_pluginLogicNative_views: "注册接管原生文件工具"
`;case`change_plan`:return`direction: down

ToolkitChange_plan: {
  label: "变更计划纯计算"
}
ToolkitAnalysis: {
  label: "纯符号表与调用图"
}
ToolkitScript: {
  label: "BEScript 纯计算包"

  Context: {
    label: "零件上下文层"

    Device_context: {
      label: "全局变量、零件元数据与零件上下文"
    }
  }
  Ast: {
    label: "局部 AST 层"

    Local_ast: {
      label: "局部 AST"
    }
  }
}
ToolkitProject_model: {
  label: "工程格式纯计算包"

  Logic: {
    label: "工程设置、路径、GUID 与权威逻辑实体"
  }
}
PureCanvasLogic: {
  label: "四向格式转换"
}

ToolkitChange_plan -> ToolkitProject_model.Logic: "复用实体快照与统一操作合同"
ToolkitChange_plan -> ToolkitScript.Ast.Local_ast: "按语义修改变量、脚本及 Canvas 调用"
ToolkitScript.Ast.Local_ast -> ToolkitProject_model.Logic
ToolkitChange_plan -> ToolkitScript.Context.Device_context: "复用有序脚本清单的格式读取"
ToolkitScript.Context.Device_context -> ToolkitProject_model.Logic
ToolkitScript.Context.Device_context -> ToolkitScript.Ast.Local_ast
ToolkitChange_plan -> PureCanvasLogic: "复用 Canvas 二进制与内联转换"
ToolkitScript.Ast.Local_ast -> PureCanvasLogic: "共享内联文本标记"
ToolkitChange_plan -> ToolkitAnalysis: "只读符号表与调用图"
ToolkitAnalysis -> ToolkitProject_model.Logic
ToolkitAnalysis -> ToolkitScript.Ast.Local_ast
ToolkitAnalysis -> ToolkitScript.Context.Device_context
`;case`frontend_canvas_display`:return`direction: right

FrontendPlugin: {
  label: "VSCode 宿主与 Effect 组合根"
}
ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitPreview: {
  label: "Canvas 预览业务"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
Renderer: {
  label: "Canvas CPU 渲染引擎"
}

FrontendPlugin -> ToolkitHostLogic: "文档定位源身份；同一 Host.openPreview，面板持有 take/close 资源"
ToolkitHostLogic -> ToolkitView_service: "读取具名 TSX 与完整来源基准"
ToolkitHostLogic -> ToolkitPreview: "按 viewport、字体及上次快照指纹请求准备"
ToolkitPreview -> ToolkitEntities: "读取本次实际引用资源及 revision"
ToolkitPreview -> Renderer: "指纹变化才渲染首帧，交付同次几何和可选播放资料"
ToolkitHostLogic -> ToolkitView_service: "工程变化驱动已有订阅；动画在 Webview 的共享绘制会话中运行"
`;case`initial_read`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitSemantic: {
  label: "语义装配"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitConversionTs: {
  label: "零件与 TS 视图双向转换"
}
ToolkitConversionTsx: {
  label: "独立 Canvas 与 TSX 视图双向转换"
}
ToolkitPreview: {
  label: "Canvas 预览业务"
}

ToolkitHostLogic -> ToolkitFiles: "建立监听并等待 ready；期间实际变化保持登记"
ToolkitHostLogic -> ToolkitEntities: "首次完整装配与确定读取基准；后续批次复用同一实体服务按变化目录重读"
ToolkitEntities -> ToolkitSemantic: "按快照装配完整 Context 与转换依据"
ToolkitHostLogic -> ToolkitView_service: "以同次快照建立整个 temp/toolkit 区域的期望声明"
ToolkitView_service -> ToolkitEntities: "files 枚举实际产物，memory 按需读取声明的来源"
ToolkitView_service -> ToolkitConversionTs: "按声明生成零件视图"
ToolkitView_service -> ToolkitConversionTsx: "按声明生成 Canvas 视图"
ToolkitView_service -> ToolkitPreview: "按声明生成 Canvas 首帧 PNG"
ToolkitView_service -> ToolkitEntities: "files 经同一个交付批次执行写入与删除"
`;case`diagnostics_read`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitDiagnostics: {
  label: "诊断业务"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitAnalysisLogic: {
  label: "纯分析计算"
}
ToolkitLint: {
  label: "脚本静态检查纯计算"
}

ToolkitHostLogic -> ToolkitDiagnostics: "inspect：明确基准与请求"
ToolkitDiagnostics -> ToolkitEntities: "主动读取确定快照"
ToolkitDiagnostics -> ToolkitAnalysisLogic: "复用同次实体读取已计算的符号与调用关系"
ToolkitDiagnostics -> ToolkitLint: "按绑定执行 ScriptLint，再对同一完整图执行一次 CallGraphLint；交付具名诊断"
`;case`preview_read`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitPreview: {
  label: "Canvas 预览业务"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
Renderer: {
  label: "Canvas CPU 渲染引擎"
}

ToolkitHostLogic -> ToolkitView_service: "读取具名 TSX 视图"
ToolkitHostLogic -> ToolkitPreview: "交付结构化 Canvas 与明确渲染输入"
ToolkitPreview -> ToolkitEntities: "按实际基准读取资源"
ToolkitPreview -> Renderer: "进程内 CPU 渲染并返回 PNG 与诊断"
`;case`source_refresh`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitConversionTs: {
  label: "零件与 TS 视图双向转换"
}
ToolkitConversionTsx: {
  label: "独立 Canvas 与 TSX 视图双向转换"
}
ToolkitPreview: {
  label: "Canvas 预览业务"
}

ToolkitHostLogic -> ToolkitFiles: "take：取得精确变化路径"
ToolkitHostLogic -> ToolkitEntities: "批次刷新：单次许可内分类、重读并取得同次完整语义基准，交付派生路径及更新删除标识"
ToolkitHostLogic -> ToolkitView_service: "交付同次源快照、实际派生范围"
ToolkitView_service -> ToolkitEntities: "读取统一声明包含的来源与实际产物"
ToolkitView_service -> ToolkitConversionTs: "按声明重算零件视图"
ToolkitView_service -> ToolkitConversionTsx: "按声明重算 Canvas 视图"
ToolkitView_service -> ToolkitPreview: "按声明重算 Canvas 首帧 PNG"
ToolkitView_service -> ToolkitEntities: "交付整个 temp/toolkit 区域的写入和删除，完成后切换可读批次"
ToolkitHostLogic -> ToolkitPreview: "按实际影响刷新已打开的展示；memory 仅按展示请求生成视图"
`;case`commit_refresh`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitEditing: {
  label: "编辑业务"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}

ToolkitHostLogic -> ToolkitEditing: "提交明确候选与原读取基准"
ToolkitEditing -> ToolkitEntities: "commit：核对基准并提交"
ToolkitEntities -> ToolkitFiles: "实际 IO；成功或失败均重读磁盘事实"
ToolkitEntities -> ToolkitEditing: "交付同次实际重读结果及写入或重读错误"
ToolkitEditing -> ToolkitHostLogic: "交付实际变化与错误；重读失败时不生成变化集合"
ToolkitHostLogic -> ToolkitView_service: "重读成功时按实际变化刷新，包括写入失败或请求中断后的收尾"
`;case`refactor_prepare`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitEditing: {
  label: "编辑业务"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitChange_plan: {
  label: "变更计划纯计算"
}
ToolkitAnalysisLogic: {
  label: "纯分析计算"
}

ToolkitHostLogic -> ToolkitEditing: "refactor：目标与原读取基准"
ToolkitEditing -> ToolkitEntities: "读取目标、关联实体与完整语义基准"
ToolkitEditing -> ToolkitChange_plan: "同次快照、分析与 RefactorChangePlanRequest"
ToolkitEditing -> ToolkitEntities: "物化内部变更，按签发身份从候选及实际依赖准备语义输入，零写入"
ToolkitEditing -> ToolkitAnalysisLogic: "分析候选语义并校验受影响绑定，提交复用 commit"
`;case`workspace_close`:return`direction: right

ToolkitHostLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitInvocations: {
  label: "调用记录与取消"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}

ToolkitHostLogic -> ToolkitInvocations: "结束调用与取消等待"
ToolkitHostLogic -> ToolkitView_service: "释放派生关联与转换资源"
ToolkitHostLogic -> ToolkitEntities: "释放文件派生快照"
ToolkitHostLogic -> ToolkitFiles: "关闭唯一监听与 IO Scope"
`;case`workspace_lifecycle`:return`direction: down

ToolkitHost: {
  label: "工作区 Host"

  Logic: {
    label: "Host 组合根与受控入口"

    Asset_commands: {
      label: "Host 资产命令与工程提交协调"
    }
    Lifecycle: {
      label: "唯一工作区生命周期"
    }
    Requests: {
      label: "受控调用入口"
    }
    Composition: {
      label: "服务组合根"
    }
    Refresh: {
      label: "唯一文件变化主动调度"
    }
  }
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitEntities: {
  label: "第二层：工程实体"

  Canvas_resources: {
    label: "Canvas 资源事实读取"
  }
  Script_sources: {
    label: "脚本来源批量读取"
  }
  Assembly: {
    label: "逻辑来源与单次归属装配"
  }
  Refresh: {
    label: "显式重读与基准交付"
  }
  View_delivery: {
    label: "派生区批次发布"
  }
  Transaction: {
    label: "提交与实际重读"
  }
  State: {
    label: "文件派生实体快照"
  }
  Candidate_sources: {
    label: "内存候选读取"
  }
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"

  Canvas_artifacts: {
    label: "Canvas 派生产物声明"
  }
  Writeback: {
    label: "视图反向转换入口"
  }
  Refresh: {
    label: "唯一派生刷新"
  }
}
ToolkitInvocations: {
  label: "调用记录与取消"
}

ToolkitHost.Logic.Lifecycle -> ToolkitHost.Logic.Requests: "启动预检经同一工作区调用作用域"
ToolkitHost.Logic.Lifecycle -> ToolkitHost.Logic.Composition: "建立与释放同一工作区服务"
ToolkitHost.Logic.Lifecycle -> ToolkitHost.Logic.Refresh: "启动工作区 Scope 内的单一监听消费"
ToolkitHost.Logic.Composition -> ToolkitHost.Logic.Refresh: "注入同一工作区共享实例"
ToolkitHost.Logic.Refresh -> ToolkitEntities.Refresh: "交付精确变化路径，接收源重读及派生分类结果"
ToolkitEntities.Refresh -> ToolkitEntities.State: "比较实际重读前后的逻辑实体事实"
ToolkitEntities.Refresh -> ToolkitEntities.Transaction: "重建后核对待恢复提交的预期效果"
ToolkitEntities.Transaction -> ToolkitEntities.State: "提交收尾重读实际文件并更新快照或错误结果"
ToolkitEntities.Transaction -> ToolkitEntities.Candidate_sources: "从暂存变更和实际文件取得语义读取基准"
ToolkitHost.Logic.Composition -> ToolkitView_service.Writeback: "把单独的反向能力注入 Editing"
ToolkitHost.Logic.Refresh -> ToolkitView_service.Refresh: "按同次源快照与派生路径发布"
ToolkitView_service.Refresh -> ToolkitEntities.View_delivery: "交付整棵派生声明；源文件仍由编辑事务提交"
ToolkitHost.Logic.Requests -> ToolkitInvocations: "委托请求登记、取消分类与终态记录"
ToolkitHost.Logic -> ToolkitFiles: "Host 装配并单一消费文件变化；工程业务 IO 归实体"
`;case`read_flow`:return`direction: down

ToolkitLanguage: {
  label: "语言查询业务"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitDiagnostics: {
  label: "诊断业务"
}
ToolkitConversion: {
  label: "仅缓存状态的转换服务"

  Ts: {
    label: "零件与 TS 视图双向转换"
  }
  Tsx: {
    label: "独立 Canvas 与 TSX 视图双向转换"
  }
  Canvas: {
    label: "Canvas 与 TSX 片段双向转换"
  }
}
ToolkitLint: {
  label: "脚本静态检查纯计算"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitSemantic: {
  label: "语义装配"
}
ToolkitAnalysis: {
  label: "纯符号表与调用图"

  Logic: {
    label: "纯分析计算"
  }
}

ToolkitEntities -> ToolkitFiles: "实体层唯一业务 IO；读取与提交分别授权到文件"
ToolkitEntities -> ToolkitSemantic: "使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档"
ToolkitEntities -> ToolkitAnalysis.Logic: "从同次快照与脚本 AST 构造符号表及调用图"
ToolkitSemantic -> ToolkitAnalysis.Logic: "符号表与调用图"
ToolkitConversion.Canvas -> ToolkitEntities: "实体输入与资源依赖"
ToolkitConversion.Ts -> ToolkitEntities: "转换读取原版零件及基准，具名视图保留源身份，反向结果由原版实体交付"
ToolkitConversion.Tsx -> ToolkitEntities: "独立 Canvas 与视图实体"
ToolkitConversion.Tsx -> ToolkitConversion.Canvas: "共享节点转换与工作区缓存"
ToolkitView_service -> ToolkitEntities: "消费当批声明的来源，派生结果经实体入口整批交付"
ToolkitView_service -> ToolkitSemantic: "消费已解析的公开调用接口"
ToolkitView_service -> ToolkitConversion.Ts: "装配并共享零件视图生成和反向转换"
ToolkitView_service -> ToolkitConversion.Tsx: "装配并共享独立 Canvas TSX 生成和反向转换"
ToolkitLint -> ToolkitAnalysis.Logic: "分析结果"
ToolkitDiagnostics -> ToolkitEntities: "诊断主动读取实体快照"
ToolkitDiagnostics -> ToolkitSemantic: "读取已装配的零件上下文"
ToolkitDiagnostics -> ToolkitAnalysis.Logic
ToolkitDiagnostics -> ToolkitLint: "调用纯检查，诊断状态归 Diagnostics"
ToolkitLanguage -> ToolkitEntities: "共享实体服务与完整读取基准"
ToolkitLanguage -> ToolkitAnalysis.Logic: "读取同次分析的绑定与调用关系"
ToolkitLanguage -> ToolkitView_service: "按发布路径读取交付的 TS 视图身份、基准和坐标"
ToolkitLanguage -> ToolkitLint: "保留纯检查诊断及来源"
ToolkitLanguage -> ToolkitDiagnostics: "用本次查询已校验的快照计算诊断"
`;case`write_flow`:return`direction: down

ToolkitEditing: {
  label: "编辑业务"
}
ToolkitConversionTs: {
  label: "零件与 TS 视图双向转换"
}
ToolkitConversionTsx: {
  label: "独立 Canvas 与 TSX 视图双向转换"
}
ToolkitEntities: {
  label: "第二层：工程实体"

  Canvas_resources: {
    label: "Canvas 资源事实读取"
  }
  Script_sources: {
    label: "脚本来源批量读取"
  }
  Assembly: {
    label: "逻辑来源与单次归属装配"
  }
  Refresh: {
    label: "显式重读与基准交付"
  }
  View_delivery: {
    label: "派生区批次发布"
  }
  Transaction: {
    label: "提交与实际重读"
  }
  State: {
    label: "文件派生实体快照"
  }
  Candidate_sources: {
    label: "内存候选读取"
  }
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"

  Writeback: {
    label: "视图反向转换入口"
  }
  Canvas_artifacts: {
    label: "Canvas 派生产物声明"
  }
  Refresh: {
    label: "唯一派生刷新"
  }
}
ToolkitChange_plan: {
  label: "变更计划纯计算"
}
ToolkitAnalysis: {
  label: "纯符号表与调用图"

  Logic: {
    label: "纯分析计算"
  }
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}

ToolkitEditing -> ToolkitChange_plan: "交付同次快照、分析及读取基准，取得统一实体操作"
ToolkitEditing -> ToolkitAnalysis.Logic: "核对原始与候选的符号和调用诊断"
ToolkitChange_plan -> ToolkitAnalysis.Logic: "只读符号表与调用图"
ToolkitEditing -> ToolkitEntities.Transaction: "复用实体提交、重读及工程恢复"
ToolkitEntities.Refresh -> ToolkitEntities.State: "比较实际重读前后的逻辑实体事实"
ToolkitEntities.Refresh -> ToolkitEntities.Transaction: "重建后核对待恢复提交的预期效果"
ToolkitEntities.Transaction -> ToolkitEntities.State: "提交收尾重读实际文件并更新快照或错误结果"
ToolkitEntities.Transaction -> ToolkitEntities.Candidate_sources: "从暂存变更和实际文件取得语义读取基准"
ToolkitView_service.Refresh -> ToolkitEntities.View_delivery: "交付整棵派生声明；源文件仍由编辑事务提交"
ToolkitEntities -> ToolkitFiles: "实体层唯一业务 IO；读取与提交分别授权到文件"
`;case`preview_flow`:return`direction: down

FrontendPlugin: {
  label: "VSCode 宿主与 Effect 组合根"
}
ToolkitHost: {
  label: "工作区 Host"

  Logic: {
    label: "Host 组合根与受控入口"
  }
}
ToolkitPreview: {
  label: "Canvas 预览业务"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
Renderer: {
  label: "Canvas CPU 渲染引擎"
}

ToolkitHost.Logic -> ToolkitPreview: "组合根装配工作区共享预览"
ToolkitHost.Logic -> ToolkitEntities: "Host 主动重读实体；WorkspaceServices 读取状态"
ToolkitPreview -> ToolkitEntities: "预览只读实体资源"
ToolkitPreview -> Renderer: "复用唯一渲染引擎"
FrontendPlugin -> ToolkitHost.Logic: "启动会话并通过同一宿主读取发行资源"
FrontendPlugin -> ToolkitPreview: "消费同一次展示交付并释放订阅"
`;case`bescript_first_layer`:return`direction: down

ToolkitScriptConversion: {
  label: "三层纯转换设计"

  First: {
    label: "BEScript 文本与局部 AST 转换"
  }
}
ToolkitScriptAst: {
  label: "局部 AST 层"

  Local_ast: {
    label: "局部 AST"
  }
}
ToolkitScriptText: {
  label: "原版文本层"

  Code_file: {
    label: ".code 文件"
  }
  Vocabulary: {
    label: "类型与转义"
  }
}
SpecificationsBescript: {
  label: "BEScript 内部格式"
}

ToolkitScriptConversion.First -> ToolkitScriptText.Vocabulary
ToolkitScriptConversion.First -> ToolkitScriptText.Code_file
ToolkitScriptText.Code_file -> ToolkitScriptText.Vocabulary
ToolkitScriptConversion.First -> ToolkitScriptAst.Local_ast
ToolkitScriptAst.Local_ast -> ToolkitScriptText.Vocabulary
ToolkitScriptAst.Local_ast -> ToolkitScriptText.Code_file
ToolkitScriptConversion.First -> SpecificationsBescript
ToolkitScriptText.Vocabulary -> SpecificationsBescript
ToolkitScriptText.Code_file -> SpecificationsBescript
ToolkitScriptAst.Local_ast -> SpecificationsBescript
`;case`bescript_second_layer`:return`direction: down

ToolkitScriptConversion: {
  label: "三层纯转换设计"

  Second: {
    label: "Context 与 TS DTO 业务转换"
  }
}
ToolkitProject_modelTests: {
  label: "工程格式测试"
}
ToolkitScriptContext: {
  label: "零件上下文层"

  Device_context: {
    label: "全局变量、零件元数据与零件上下文"
  }
}
ToolkitScriptAst: {
  label: "局部 AST 层"

  Local_ast: {
    label: "局部 AST"
  }
}
PureCanvasLogic: {
  label: "四向格式转换"
}
ToolkitProject_modelLogic: {
  label: "工程设置、路径、GUID 与权威逻辑实体"
}
SpecificationsBescript: {
  label: "BEScript 内部格式"
}

ToolkitScriptConversion.Second -> ToolkitScriptAst.Local_ast
ToolkitScriptConversion.Second -> ToolkitScriptContext.Device_context
ToolkitScriptContext.Device_context -> ToolkitScriptAst.Local_ast
ToolkitScriptConversion.Second -> PureCanvasLogic
ToolkitScriptAst.Local_ast -> PureCanvasLogic: "共享内联文本标记"
ToolkitScriptConversion.Second -> ToolkitProject_modelLogic
ToolkitScriptAst.Local_ast -> ToolkitProject_modelLogic
ToolkitScriptContext.Device_context -> ToolkitProject_modelLogic
ToolkitProject_modelTests -> ToolkitProject_modelLogic
ToolkitScriptConversion.Second -> SpecificationsBescript
ToolkitScriptAst.Local_ast -> SpecificationsBescript
ToolkitScriptContext.Device_context -> SpecificationsBescript
`;case`bescript_third_layer`:return`direction: down

ToolkitHost: {
  label: "工作区 Host"

  Logic: {
    label: "Host 组合根与受控入口"
  }
}
ToolkitConversion: {
  label: "仅缓存状态的转换服务"

  Canvas: {
    label: "Canvas 与 TSX 片段双向转换"
  }
  Ts: {
    label: "零件与 TS 视图双向转换"
  }
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitScript: {
  label: "BEScript 纯计算包"

  ConversionThird: {
    label: "官方 TS 适配、整树打印与定位"
  }
}
SpecificationsBescript: {
  label: "BEScript 内部格式"
}

ToolkitConversion.Ts -> ToolkitScript.ConversionThird: "官方 TS 解析打印合同"
ToolkitHost.Logic -> ToolkitView_service: "交付同次源快照与派生纠偏路径，汇总实际发布错误"
ToolkitView_service -> ToolkitConversion.Ts: "装配并共享零件视图生成和反向转换"
ToolkitScript.ConversionThird -> SpecificationsBescript
ToolkitConversion.Ts -> SpecificationsBescript
`;case`index`:return`direction: down

Frontend: {
  label: "单一前端扩展"
}
Toolkit: {
  label: "Toolkit TypeScript 产品"
}
Canvas: {
  label: "Canvas 渲染产品"
}
Pure: {
  label: "业务纯计算"
}

Frontend -> Toolkit: "[...]"
Toolkit -> Frontend: "通过原生配置适配验证当前值、边界与读取失败"
Frontend -> Pure: "生成扩展测试使用的原生 Canvas 文件"
Toolkit -> Pure: "[...]"
Pure -> Toolkit: "读取只读 Canvas 测试语料"
Toolkit -> Canvas: "[...]"
Canvas -> Toolkit: "[...]"
Canvas -> Pure: "[...]"
`;case`runtime`:return`direction: down

ToolkitPi_plugin: {
  label: "Pi 官方扩展适配"
}
ToolkitLint_tests: {
  label: "脚本静态检查合同测试"
}
ToolkitLanguage_tests: {
  label: "语言查询合同测试"
}
ToolkitHost: {
  label: "工作区 Host"
}
ToolkitRelease_inputs: {
  label: "发行资源装配"
}
ToolkitLint_test_support: {
  label: "纯检查结构化测试输入"
}
ToolkitEditing: {
  label: "编辑业务"
}
ToolkitInvocations: {
  label: "调用记录与取消"
}
ToolkitWorkspace_fixtures: {
  label: "共享工程测试夹具"
}
ToolkitCompute_fixtures: {
  label: "线程池行为测试输入"
}
ToolkitMcp: {
  label: "MCP 协议接入"
}
ToolkitAssets: {
  label: "生成任务与候选选择"
}
ToolkitLanguage: {
  label: "语言查询业务"
}
ToolkitAsset_generation: {
  label: "生成能力与远端执行"
}
ToolkitAsset_processing: {
  label: "贴图合成、产物校验与切片预览"
}
ToolkitAsset_candidates: {
  label: "工程外字节暂存"
}
ToolkitChange_plan: {
  label: "变更计划纯计算"
}
ToolkitDiagnostics: {
  label: "诊断业务"
}
ToolkitConfig: {
  label: "配置来源抽象与实现"
}
ToolkitLint: {
  label: "脚本静态检查纯计算"
}
ToolkitPreview: {
  label: "Canvas 预览业务"
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitConversion: {
  label: "仅缓存状态的转换服务"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitCompute: {
  label: "工作区 CPU 计算池"
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitSemantic: {
  label: "语义装配"
}
ToolkitPerformance: {
  label: "运行时性能观测"
}
ToolkitAnalysis: {
  label: "纯符号表与调用图"
}
ToolkitScript: {
  label: "BEScript 纯计算包"
}
ToolkitProject_model: {
  label: "工程格式纯计算包"
}

ToolkitAssets -> ToolkitAsset_generation: "复用生成和评阅的输入与结果合同"
ToolkitAssets -> ToolkitAsset_processing: "复用候选测量及预览合同"
ToolkitAssets -> ToolkitAsset_candidates: "暂存并释放工作区候选"
ToolkitAssets -> ToolkitConfig: "复用资产能力定义"
ToolkitAssets -> ToolkitChange_plan: "把候选测量转换为工程导入所需的几何和字节"
ToolkitAssets -> ToolkitEntities: "只消费实体提交恢复合同"
ToolkitAssets -> ToolkitProject_model: "按重读事实交付已入库 GUID"
ToolkitHost -> ToolkitAssets: "[...]"
ToolkitMcp -> ToolkitAssets: "复用资产任务的状态值，协议仅负责输出编码"
ToolkitAsset_generation -> ToolkitConfig: "[...]"
ToolkitHost -> ToolkitAsset_generation: "验证请求和实际工作流产物"
ToolkitHost -> ToolkitAsset_processing: "验证真实内容与切片结果"
ToolkitHost -> ToolkitAsset_candidates: "验证流式暂存和释放"
ToolkitHost -> ToolkitConfig: "验证公开参数和独立凭据"
ToolkitPi_plugin -> ToolkitConfig: "官方显式参数进入统一只读配置"
ToolkitEditing -> ToolkitChange_plan: "交付同次快照、分析及读取基准，取得统一实体操作"
ToolkitEditing -> ToolkitEntities: "编辑候选经唯一实体入口提交"
ToolkitEditing -> ToolkitProject_model: "纯变更计划使用当前逻辑实体快照"
ToolkitEditing -> ToolkitScript: "[...]"
ToolkitEditing -> ToolkitPerformance
ToolkitEditing -> ToolkitSemantic: "验证候选零件的转换上下文"
ToolkitEditing -> ToolkitAnalysis: "核对原始与候选的符号和调用诊断"
ToolkitHost -> ToolkitEditing: "[...]"
ToolkitHost -> ToolkitChange_plan: "验证格式编辑、显式操作及重构计划交付的操作与读取基准"
ToolkitHost -> ToolkitLint
ToolkitHost -> ToolkitLanguage: "[...]"
ToolkitHost -> ToolkitInvocations: "[...]"
ToolkitHost -> ToolkitPreview: "[...]"
ToolkitHost -> ToolkitEntities: "[...]"
ToolkitHost -> ToolkitView_service: "[...]"
ToolkitHost -> ToolkitProject_model
ToolkitHost -> ToolkitScript: "独立序列化验证实体反向语义"
ToolkitHost -> ToolkitWorkspace_fixtures: "复用独占文件测试工程及写入统计"
ToolkitHost -> ToolkitPerformance
ToolkitHost -> ToolkitCompute: "在同一工作区 Scope 建立和销毁有界 CPU 池"
ToolkitHost -> ToolkitFiles: "[...]"
ToolkitHost -> ToolkitSemantic: "真实分析和三层往返验证共享源码、跨零件依赖与机械核心"
ToolkitHost -> ToolkitConversion: "验证完整 TSX 正向装配、反向转换与真实文件写回"
ToolkitHost -> ToolkitAnalysis: "运行实际符号与调用分析验证零件语义装配"
ToolkitHost -> ToolkitDiagnostics: "[...]"
ToolkitHost -> ToolkitMcp: "实际调用 patch 匹配空壳验证明确失败与顺序输入保真"
ToolkitPi_plugin -> ToolkitHost: "[...]"
ToolkitMcp -> ToolkitHost
ToolkitPi_plugin -> ToolkitRelease_inputs: "加载 Pi 包内的运行时资源"
ToolkitPi_plugin -> ToolkitView_service: "读取和提交具名派生视图"
ToolkitPi_plugin -> ToolkitProject_model: "对照视图依赖基准及派生区定义"
ToolkitPi_plugin -> ToolkitScript: "[...]"
ToolkitPi_plugin -> ToolkitFiles: "发现 Skill 和启动会话前共用根设置预检"
ToolkitPi_plugin -> ToolkitMcp: "启动回环 HTTP，按原生读写模式只注册其它 MCP 工具"
ToolkitChange_plan -> ToolkitEntities: "只引用格式实体和读取基准；不调用实体服务或建立 Tree"
ToolkitChange_plan -> ToolkitProject_model: "复用实体快照与统一操作合同"
ToolkitChange_plan -> ToolkitScript: "[...]"
ToolkitChange_plan -> ToolkitAnalysis: "只读符号表与调用图"
ToolkitMcp -> ToolkitChange_plan
ToolkitLint -> ToolkitScript: "[...]"
ToolkitLint -> ToolkitAnalysis: "分析结果"
ToolkitLint_tests -> ToolkitLint: "验证方法规则和完整图规则"
ToolkitLint_test_support -> ToolkitLint: "构造纯检查输入"
ToolkitLanguage -> ToolkitLint: "保留纯检查诊断及来源"
ToolkitDiagnostics -> ToolkitLint: "调用纯检查，诊断状态归 Diagnostics"
ToolkitMcp -> ToolkitLint
ToolkitLint_tests -> ToolkitLint_test_support: "真实结构化测试输入"
ToolkitLint_tests -> ToolkitScript: "消费共享 AST 类型"
ToolkitLint_tests -> ToolkitAnalysis
ToolkitLint_test_support -> ToolkitProject_model: "真实逻辑实体"
ToolkitLint_test_support -> ToolkitScript: "[...]"
ToolkitLint_test_support -> ToolkitAnalysis: "同次符号和调用分析"
ToolkitLanguage -> ToolkitEntities: "共享实体服务与完整读取基准"
ToolkitLanguage -> ToolkitView_service: "按发布路径读取交付的 TS 视图身份、基准和坐标"
ToolkitLanguage -> ToolkitProject_model: "定位工程文档的来源实体"
ToolkitLanguage -> ToolkitScript: "共享调用位置的源码字段键"
ToolkitLanguage -> ToolkitAnalysis: "读取同次分析的绑定与调用关系"
ToolkitLanguage -> ToolkitDiagnostics: "用本次查询已校验的快照计算诊断"
ToolkitLanguage_tests -> ToolkitLanguage: "真实装配与四类请求执行"
ToolkitMcp -> ToolkitLanguage
ToolkitLanguage_tests -> ToolkitEntities: "建立真实实体 Layer"
ToolkitLanguage_tests -> ToolkitView_service: "装配真实视图 Layer"
ToolkitLanguage_tests -> ToolkitProject_model: "读取实际文件修订"
ToolkitLanguage_tests -> ToolkitWorkspace_fixtures: "独占测试工程生命周期"
ToolkitLanguage_tests -> ToolkitFiles: "建立真实文件边界"
ToolkitLanguage_tests -> ToolkitDiagnostics: "注入真实诊断 Layer"
ToolkitInvocations -> ToolkitPerformance
ToolkitRelease_inputs -> ToolkitPreview: "加载 CPU 后端与固定字体"
ToolkitRelease_inputs -> ToolkitSemantic: "解释并投影发行 SDK"
ToolkitPreview -> ToolkitEntities: "预览只读实体资源"
ToolkitPreview -> ToolkitView_service
ToolkitPreview -> ToolkitProject_model: "使用文件、目录和固定输入组成的完整读取基准"
ToolkitView_service -> ToolkitPreview: "解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG"
ToolkitDiagnostics -> ToolkitPreview: "复用预览字体、视口和 CPU 后端"
ToolkitEntities -> ToolkitProject_model
ToolkitEntities -> ToolkitScript: "[...]"
ToolkitEntities -> ToolkitPerformance
ToolkitEntities -> ToolkitFiles: "实体层唯一业务 IO；读取与提交分别授权到文件"
ToolkitEntities -> ToolkitSemantic: "使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档"
ToolkitEntities -> ToolkitAnalysis: "从同次快照与脚本 AST 构造符号表及调用图"
ToolkitView_service -> ToolkitEntities: "消费当批声明的来源，派生结果经实体入口整批交付"
ToolkitWorkspace_fixtures -> ToolkitEntities
ToolkitConversion -> ToolkitEntities: "[...]"
ToolkitDiagnostics -> ToolkitEntities: "诊断主动读取实体快照"
ToolkitView_service -> ToolkitProject_model: "从本次逻辑快照识别独立 Canvas 及其来源"
ToolkitView_service -> ToolkitScript: "[...]"
ToolkitView_service -> ToolkitPerformance
ToolkitView_service -> ToolkitCompute: "按池容量限制同批派生计算的投递"
ToolkitView_service -> ToolkitSemantic: "消费已解析的公开调用接口"
ToolkitView_service -> ToolkitConversion: "[...]"
ToolkitMcp -> ToolkitView_service
ToolkitScript -> ToolkitProject_model
ToolkitFiles -> ToolkitProject_model: "文件边界使用统一相对路径校验与文件事实合同"
ToolkitSemantic -> ToolkitProject_model: "工程逻辑快照合同"
ToolkitConversion -> ToolkitProject_model: "[...]"
ToolkitAnalysis -> ToolkitProject_model
ToolkitDiagnostics -> ToolkitProject_model: "关联诊断所属零件"
ToolkitMcp -> ToolkitProject_model: "复用实体种类和请求路径使用的派生区定义"
ToolkitScript -> ToolkitWorkspace_fixtures: "读取只读脚本语料"
ToolkitWorkspace_fixtures -> ToolkitScript: "Canvas 语料复用 BES 解码"
ToolkitCompute -> ToolkitScript: "在线程内计算 TS 视图文本差异"
ToolkitSemantic -> ToolkitScript: "[...]"
ToolkitConversion -> ToolkitScript: "[...]"
ToolkitAnalysis -> ToolkitScript
ToolkitDiagnostics -> ToolkitScript: "读取脚本中的内联 Canvas 参数"
ToolkitWorkspace_fixtures -> ToolkitCompute
ToolkitWorkspace_fixtures -> ToolkitFiles: "独占工程只装配既有真实文件服务"
ToolkitWorkspace_fixtures -> ToolkitConversion: "在调用方 Scope 装配真实转换 Layer"
ToolkitCompute -> ToolkitPerformance
ToolkitConversion -> ToolkitPerformance
ToolkitConversion -> ToolkitCompute: "[...]"
ToolkitSemantic -> ToolkitAnalysis: "符号表与调用图"
ToolkitDiagnostics -> ToolkitSemantic: "读取已装配的零件上下文"
ToolkitDiagnostics -> ToolkitAnalysis
ToolkitMcp -> ToolkitDiagnostics
`;case`workspace_services`:return`direction: down

ToolkitHost: {
  label: "工作区 Host"

  Logic: {
    label: "Host 组合根与受控入口"
  }
}
ToolkitView_service: {
  label: "第三层：视图关联与交付"
}
ToolkitDiagnostics: {
  label: "诊断业务"
}
ToolkitEditing: {
  label: "编辑业务"
}
ToolkitAssets: {
  label: "生成任务与候选选择"
}
ToolkitConversion: {
  label: "仅缓存状态的转换服务"

  Ts: {
    label: "零件与 TS 视图双向转换"
  }
  Tsx: {
    label: "独立 Canvas 与 TSX 视图双向转换"
  }
  Canvas: {
    label: "Canvas 与 TSX 片段双向转换"
  }
}
ToolkitPreview: {
  label: "Canvas 预览业务"
}
ToolkitChange_plan: {
  label: "变更计划纯计算"
}
ToolkitEntities: {
  label: "第二层：工程实体"
}
ToolkitFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitSemantic: {
  label: "语义装配"
}
ToolkitAnalysis: {
  label: "纯符号表与调用图"
}

ToolkitHost.Logic -> ToolkitFiles: "Host 装配并单一消费文件变化；工程业务 IO 归实体"
ToolkitHost.Logic -> ToolkitEntities: "Host 主动重读实体；WorkspaceServices 读取状态"
ToolkitEntities -> ToolkitFiles: "实体层唯一业务 IO；读取与提交分别授权到文件"
ToolkitEntities -> ToolkitSemantic: "使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档"
ToolkitHost.Logic -> ToolkitView_service: "交付同次源快照与派生纠偏路径，汇总实际发布错误"
ToolkitView_service -> ToolkitEntities: "消费当批声明的来源，派生结果经实体入口整批交付"
ToolkitView_service -> ToolkitSemantic: "消费已解析的公开调用接口"
ToolkitView_service -> ToolkitConversion.Ts: "装配并共享零件视图生成和反向转换"
ToolkitView_service -> ToolkitConversion.Tsx: "装配并共享独立 Canvas TSX 生成和反向转换"
ToolkitConversion.Canvas -> ToolkitEntities: "实体输入与资源依赖"
ToolkitConversion.Ts -> ToolkitEntities: "转换读取原版零件及基准，具名视图保留源身份，反向结果由原版实体交付"
ToolkitConversion.Tsx -> ToolkitEntities: "独立 Canvas 与视图实体"
ToolkitConversion.Tsx -> ToolkitConversion.Canvas: "共享节点转换与工作区缓存"
ToolkitEntities -> ToolkitAnalysis: "从同次快照与脚本 AST 构造符号表及调用图"
ToolkitSemantic -> ToolkitAnalysis: "符号表与调用图"
ToolkitHost.Logic -> ToolkitDiagnostics: "WorkspaceServices.ts 装配诊断与受控业务入口"
ToolkitDiagnostics -> ToolkitEntities: "诊断主动读取实体快照"
ToolkitDiagnostics -> ToolkitSemantic: "读取已装配的零件上下文"
ToolkitDiagnostics -> ToolkitAnalysis
ToolkitHost.Logic -> ToolkitEditing: "WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令"
ToolkitEditing -> ToolkitEntities: "编辑候选经唯一实体入口提交"
ToolkitEditing -> ToolkitSemantic: "验证候选零件的转换上下文"
ToolkitEditing -> ToolkitAnalysis: "核对原始与候选的符号和调用诊断"
ToolkitEditing -> ToolkitChange_plan: "交付同次快照、分析及读取基准，取得统一实体操作"
ToolkitChange_plan -> ToolkitEntities: "只引用格式实体和读取基准；不调用实体服务或建立 Tree"
ToolkitChange_plan -> ToolkitAnalysis: "只读符号表与调用图"
ToolkitHost.Logic -> ToolkitPreview: "组合根装配工作区共享预览"
ToolkitView_service -> ToolkitPreview: "解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG"
ToolkitDiagnostics -> ToolkitPreview: "复用预览字体、视口和 CPU 后端"
ToolkitPreview -> ToolkitEntities: "预览只读实体资源"
ToolkitPreview -> ToolkitView_service
ToolkitHost.Logic -> ToolkitAssets: "持有资产任务并接入工程提交"
ToolkitAssets -> ToolkitEntities: "只消费实体提交恢复合同"
ToolkitAssets -> ToolkitChange_plan: "把候选测量转换为工程导入所需的几何和字节"
`;case`frontend`:return`direction: down

FrontendPackaging: {
  label: "扩展清单与构建入口"
}
FrontendTests: {
  label: "前端行为与生命周期测试"
}
FrontendPlugin: {
  label: "VSCode 宿主与 Effect 组合根"
}
FrontendLanguage: {
  label: "标准语言服务接入"
}
FrontendUi: {
  label: "侧栏主页与调用记录页面"
}
FrontendHost: {
  label: "Node 前端宿主能力"
}
FrontendHost_client: {
  label: "浏览器与宿主共享合同"
}

FrontendHost -> FrontendHost_client
FrontendUi -> FrontendHost_client
FrontendPlugin -> FrontendHost_client
FrontendTests -> FrontendHost_client
FrontendLanguage -> FrontendHost: "复用工作区相对路径校验"
FrontendPlugin -> FrontendHost
FrontendTests -> FrontendHost
FrontendPlugin -> FrontendLanguage: "启动标准客户端，关闭时先释放消息连接"
FrontendTests -> FrontendLanguage: "通过标准协议验证真实 Host 导航及文档关闭"
FrontendPlugin -> FrontendUi
FrontendTests -> FrontendUi
FrontendTests -> FrontendPlugin
`;case`pure_functions`:return`direction: down

PureCanvas: {
  label: "Canvas 四向转换"
}
PureSlice_geometry: {
  label: "九宫格放置几何"
}
PureFile_text: {
  label: "统一文本文件策略"
}
PureHjson: {
  label: "统一 Hjson 语法与写出"
}

PureCanvas -> PureHjson: "读写内联 Canvas 树"
`;case`canvas`:return`direction: down

CanvasRenderer_tests: {
  label: "Canvas 渲染测试"
}
CanvasRenderer_support: {
  label: "CPU 后端测试支持"
}
RendererEntry: {
  label: "Host 的 PNG 输出"
}
RendererState: {
  label: "渲染会话与资源结算"
}
RendererNodes: {
  label: "节点能力调度"
}
RendererRaster: {
  label: "CPU 光栅化与 PNG 编码"
}
RendererFeatures: {
  label: "节点绘制特性"
}
RendererImages: {
  label: "图片合成"
}
RendererLayout: {
  label: "确定性布局计算"
}
RendererDom_schema: {
  label: "文档输入校验"
}
RendererFields: {
  label: "特性有效值"
}
RendererValues: {
  label: "富文本解析"
}
RendererSchema: {
  label: "结构化节点 Schema"
}
RendererContracts: {
  label: "CanvasDocument 与渲染合同"
}

CanvasRenderer_tests -> CanvasRenderer_support: "复用官方 CPU 后端初始化边界"
CanvasRenderer_tests -> RendererContracts: "核对渲染前后的完整请求输入"
CanvasRenderer_tests -> RendererEntry: "验证文档经唯一入口交付 PNG"
RendererSchema -> RendererContracts: "文档节点类型"
RendererNodes -> RendererContracts: "仅使用同次绘制的能力合同"
RendererFields -> RendererContracts: "消费节点类型白名单"
RendererImages -> RendererContracts: "通过同一绘制合同解析资源"
RendererValues -> RendererContracts: "产生具名文本段"
RendererLayout -> RendererContracts: "交付唯一布局结果"
RendererRaster -> RendererContracts: "像素与 PNG 结果"
RendererState -> RendererContracts: "会话与资源状态"
RendererEntry -> RendererContracts: "唯一入口输入输出"
RendererDom_schema -> RendererSchema: "提取节点专属字段"
RendererFields -> RendererSchema: "消费唯一节点 Schema"
RendererLayout -> RendererDom_schema: "消费同次校验后的节点字段与身份"
RendererState -> RendererDom_schema: "文档校验"
RendererNodes -> RendererLayout: "消费确定布局节点"
RendererNodes -> RendererFeatures: "递归顺序由调度拥有，节点投影由特性拥有"
RendererState -> RendererNodes: "能力调度"
RendererLayout -> RendererFields: "持有节点有效值的唯一布局结果"
RendererImages -> RendererLayout: "消费同一布局结果"
RendererFeatures -> RendererImages: "复用节点投影输入和同次会话合同"
RendererLayout -> RendererValues: "持有解析后的同次文本段"
RendererState -> RendererLayout: "布局阶段"
RendererState -> RendererRaster: "会话拥有独占软件 surface"
RendererEntry -> RendererRaster: "内存软件 surface"
RendererEntry -> RendererState: "独占会话与资源结算"
`;case`tooling`:return`direction: down

ToolsTests: {
  label: "自身回归测试"
}
ToolsHooks: {
  label: "Git 钩子转发"
}
ToolsTesting: {
  label: "测试夹具"
}
ToolsCli: {
  label: "CLI 与进程边界"
}
ToolsCoding: {
  label: "Java 风格规则"
}
ToolsArchitecture: {
  label: "架构模型解析"
}
ToolsRequirement_documents: {
  label: "新版需求图与文档环境"
}
ToolsTest_metrics: {
  label: "模块测试指标基线"
}

ToolsCli -> ToolsArchitecture
ToolsCli -> ToolsCoding
ToolsTests -> ToolsCli
ToolsTesting -> ToolsCli
ToolsHooks -> ToolsCli
ToolsCoding -> ToolsArchitecture
ToolsTests -> ToolsArchitecture
ToolsTests -> ToolsCoding
ToolsTests -> ToolsTesting
`;case`repository`:return`direction: down

RepositoryBuild: {
  label: "mise 工具链与依赖锁定"
}
RepositoryInstructions: {
  label: "开发指引"
}
RepositoryGit: {
  label: "版本控制"
}
RepositoryEditor: {
  label: "编辑器配置"
}
`;case`specifications`:return`direction: down

SpecificationsTooling: {
  label: "治理契约"
}
SpecificationsLayout: {
  label: "文件布局契约"
}
SpecificationsDevelopment: {
  label: "开发与协作契约"
}
SpecificationsRuntime: {
  label: "Toolkit 运行时合同"
}
SpecificationsWorkspace_files: {
  label: "工程文件合同"
}
SpecificationsHjson: {
  label: "Hjson 统一格式合同"
}
SpecificationsEntities: {
  label: "第二层实体基础设施合同"
}
SpecificationsHost_configuration: {
  label: "保留 Host 配置合同"
}
SpecificationsBescript: {
  label: "BEScript 内部格式"
}
SpecificationsCanvas_render: {
  label: "Canvas 渲染规范"
}
SpecificationsVscode_frontend: {
  label: "VS Code 前端职责"
}
SpecificationsCanvas: {
  label: "Canvas 转换合同"
}
SpecificationsPreview: {
  label: "静态预览与发布合同"
}
SpecificationsAnalysis: {
  label: "工程分析合同"
}
`;case`documentation`:return`direction: down

DocumentationManual: {
  label: "MechToolkit 发布与开发指南"
}
`;default:throw Error(`Unknown viewId: `+e)}};export{e as d2Source};