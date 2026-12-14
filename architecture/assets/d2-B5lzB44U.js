var e=e=>{switch(e){case`index`:return`direction: right

Vscode: {
  label: "VS Code 编辑者"
  shape: c4-person
}
Mcp_client: {
  label: "MCP 客户端"
  shape: c4-person
}
Pi_plugin: {
  label: "Pi 官方扩展适配"

  Logic: {
    label: "扩展生命周期与接入"
  }
}
Frontend: {
  label: "单一前端扩展"

  Plugin: {
    label: "VS Code 宿主与工作区接入"
  }
  Ui: {
    label: "侧栏主页与调用记录页面"
  }
}
Mcp: {
  label: "MCP 协议接入"

  Logic: {
    label: "工具合同与 HTTP 接入"
  }
}
Toolkit: {
  label: "Context Quill"

  WorkspaceHost: {
    label: "Host 调度"

    CompositionLogic: {
      label: "Host 组合根与受控入口"
    }
  }
  WorkspaceState: {
    label: "工程状态"

    Files: {
      label: "第一层：文件管理与监听"
      shape: stored_data
    }
  }
}
Creat_ai_project: {
  label: "CreatAI 工程目录"
  shape: stored_data
}

Vscode -> Frontend.Plugin: "打开工程、浏览视图与预览"
Mcp_client -> Mcp.Logic: "发送查询与编辑请求"
Frontend.Plugin -> Mcp.Logic
Pi_plugin.Logic -> Mcp.Logic: "以 Pi 发布范围启动回环 HTTP，交付与原生文件工具互补的具名业务"
Frontend.Plugin -> Toolkit.WorkspaceHost.CompositionLogic: "启动会话并通过同一宿主读取发行资源"
Mcp.Logic -> Toolkit.WorkspaceHost.CompositionLogic
Pi_plugin.Logic -> Toolkit.WorkspaceHost.CompositionLogic: "专属 memory Host 的建立与释放"
Frontend.Plugin -> Frontend.Ui: "加载 Webview 并发送展示快照"
Frontend.Plugin -> Toolkit.WorkspaceState.Files: "启动前仅对根设置执行只读预检"
Pi_plugin.Logic -> Toolkit.WorkspaceState.Files: "发现 Skill 和启动会话前共用根设置预检"
Toolkit.WorkspaceHost.CompositionLogic -> Toolkit.WorkspaceState.Files: "Host 装配并单一消费文件变化；工程业务 IO 归实体"
Toolkit.WorkspaceState.Files -> Creat_ai_project: "监听、读取与写入工程相对路径"
`;case`frontend`:return`direction: down

FrontendPackaging: {
  label: "扩展清单与构建入口"
}
FrontendTests: {
  label: "前端行为与生命周期测试"
}
FrontendPlugin: {
  label: "VS Code 宿主与工作区接入"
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

FrontendTests -> FrontendHost
FrontendTests -> FrontendHost_client
FrontendTests -> FrontendLanguage: "通过标准协议验证真实 Host 导航及文档关闭"
FrontendTests -> FrontendPlugin
FrontendTests -> FrontendUi
FrontendHost -> FrontendHost_client
FrontendLanguage -> FrontendHost: "复用工作区相对路径校验"
FrontendPlugin -> FrontendHost
FrontendPlugin -> FrontendHost_client
FrontendUi -> FrontendHost_client
FrontendPlugin -> FrontendLanguage: "启动标准客户端，关闭时先释放消息连接"
FrontendPlugin -> FrontendUi: "加载 Webview 并发送展示快照"
`;case`pure_functions`:return`direction: down

ToolkitFoundationHjson: {
  label: "统一 Hjson 语法与写出"
}
ToolkitFoundationText: {
  label: "统一文本文件策略"
}
ToolkitFoundationFailures: {
  label: "结构化异常"
}
ToolkitFoundationTypescript: {
  label: "独立 TypeScript 语法诊断"
}

ToolkitFoundationText -> ToolkitFoundationFailures
`;case`canvas`:return`direction: down

CanvasRenderer_tests: {
  label: "Canvas 渲染测试"
}
CanvasRenderer_support: {
  label: "CPU 后端测试支持"
}
ToolkitCanvasRenderEntry: {
  label: "Host 的 PNG 输出"
}
ToolkitCanvasRenderState: {
  label: "渲染会话与资源结算"
}
ToolkitCanvasRenderNodes: {
  label: "节点能力调度"
}
ToolkitCanvasRenderRaster: {
  label: "CPU 光栅化与 PNG 编码"
}
ToolkitCanvasRenderFeatures: {
  label: "节点绘制特性"
}
ToolkitCanvasRenderImages: {
  label: "图片合成"
}
ToolkitCanvasRenderLayout: {
  label: "确定性布局计算"
}
ToolkitCanvasRenderDom_schema: {
  label: "文档输入校验"
}
ToolkitCanvasRenderFields: {
  label: "特性有效值"
}
ToolkitCanvasRenderValues: {
  label: "富文本解析"
}
ToolkitCanvasRenderSchema: {
  label: "结构化节点 Schema"
}
ToolkitCanvasRenderContracts: {
  label: "CanvasDocument 与渲染合同"
}

CanvasRenderer_tests -> CanvasRenderer_support: "复用官方 CPU 后端初始化边界"
CanvasRenderer_tests -> ToolkitCanvasRenderContracts: "核对渲染前后的完整请求输入"
CanvasRenderer_tests -> ToolkitCanvasRenderEntry: "验证文档经唯一入口交付 PNG"
ToolkitCanvasRenderSchema -> ToolkitCanvasRenderContracts: "文档节点类型"
ToolkitCanvasRenderNodes -> ToolkitCanvasRenderContracts: "仅使用同次绘制的能力合同"
ToolkitCanvasRenderFields -> ToolkitCanvasRenderContracts: "消费节点类型白名单"
ToolkitCanvasRenderImages -> ToolkitCanvasRenderContracts: "通过同一绘制合同解析资源"
ToolkitCanvasRenderValues -> ToolkitCanvasRenderContracts: "产生具名文本段"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderContracts: "交付唯一布局结果"
ToolkitCanvasRenderRaster -> ToolkitCanvasRenderContracts: "像素与 PNG 结果"
ToolkitCanvasRenderState -> ToolkitCanvasRenderContracts: "会话与资源状态"
ToolkitCanvasRenderEntry -> ToolkitCanvasRenderContracts: "唯一入口输入输出"
ToolkitCanvasRenderDom_schema -> ToolkitCanvasRenderSchema: "提取节点专属字段"
ToolkitCanvasRenderFields -> ToolkitCanvasRenderSchema: "消费唯一节点 Schema"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderDom_schema: "消费同次校验后的节点字段与身份"
ToolkitCanvasRenderState -> ToolkitCanvasRenderDom_schema: "文档校验"
ToolkitCanvasRenderNodes -> ToolkitCanvasRenderLayout: "消费确定布局节点"
ToolkitCanvasRenderNodes -> ToolkitCanvasRenderFeatures: "递归顺序由调度拥有，节点投影由特性拥有"
ToolkitCanvasRenderState -> ToolkitCanvasRenderNodes: "能力调度"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderFields: "持有节点有效值的唯一布局结果"
ToolkitCanvasRenderImages -> ToolkitCanvasRenderLayout: "消费同一布局结果"
ToolkitCanvasRenderFeatures -> ToolkitCanvasRenderImages: "复用节点投影输入和同次会话合同"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderValues: "持有解析后的同次文本段"
ToolkitCanvasRenderState -> ToolkitCanvasRenderLayout: "布局阶段"
ToolkitCanvasRenderState -> ToolkitCanvasRenderRaster: "会话拥有独占软件 surface"
ToolkitCanvasRenderEntry -> ToolkitCanvasRenderRaster: "内存软件 surface"
ToolkitCanvasRenderEntry -> ToolkitCanvasRenderState: "独占会话与资源结算"
`;case`tooling`:return`direction: down

ToolsTests: {
  label: "自身回归测试"
}
ToolsHooks: {
  label: "Git 钩子转发"
}
ToolsTooling_bdd: {
  label: "工具行为验证步骤"
}
ToolsTesting: {
  label: "测试夹具"
}
ToolsScript_bdd: {
  label: "脚本与 Canvas 行为验证步骤"
}
ToolsFrontend_bdd: {
  label: "前端行为验证步骤"
}
ToolsRuntime_bdd: {
  label: "工作区运行时行为验证步骤"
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
ToolsTooling_bdd -> ToolsCli: "执行工具命令"
ToolsScript_bdd -> ToolsCli: "使用可执行场景步骤合同"
ToolsRuntime_bdd -> ToolsCli: "使用可执行场景步骤合同"
ToolsTests -> ToolsCli
ToolsTesting -> ToolsCli
ToolsHooks -> ToolsCli
ToolsTooling_bdd -> ToolsScript_bdd: "注册领域场景"
ToolsTooling_bdd -> ToolsFrontend_bdd: "注册前端场景"
ToolsTooling_bdd -> ToolsRuntime_bdd: "注册运行时场景"
ToolsTooling_bdd -> ToolsArchitecture: "验证架构规则"
ToolsTooling_bdd -> ToolsCoding: "验证代码规则"
ToolsTests -> ToolsTooling_bdd: "验证工具场景和配置夹具"
ToolsScript_bdd -> ToolsRuntime_bdd: "复用场景独占工程目录"
ToolsTests -> ToolsScript_bdd: "验证领域步骤的失败诊断"
ToolsTests -> ToolsRuntime_bdd: "执行 SDK 模拟的真实 MCP 行为场景"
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
RepositoryQuality: {
  label: "SonarGraph 项目质量配置"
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
  label: "Context Quill 发布与开发指南"
}
`;case`pi_session_start`:return`direction: right

Pi_agent: {
  label: "Pi 官方运行时"
}
Pi_pluginLogic: {
  label: "扩展生命周期与接入"

  Native_views: {
    label: "原生视图工具"
  }
}
ToolkitAssetsRemoteConfigLogic: {
  label: "只读配置来源"
}
ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}

Pi_agent -> Pi_pluginLogic: "session_start：ctx.cwd 与 flags"
Pi_pluginLogic -> ToolkitAssetsRemoteConfigLogic: "读取显式配置"
Pi_pluginLogic -> ToolkitWorkspaceHostCompositionLogic: "建立 memory Host"
Pi_pluginLogic -> McpLogic: "启动回环 HTTP，取得 endpoint"
Pi_pluginLogic -> Pi_agent: "登记本会话 HTTP endpoint"
Pi_agent -> McpLogic: "查询、重构及其它 MCP 请求"
Pi_pluginLogic.Native_views -> ToolkitWorkspaceHostCompositionLogic: "虚拟 read、edit、write 请求与取消信号"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryPresentationService: "计算具名视图"
`;case`pi_session_shutdown`:return`direction: right

Pi_agent: {
  label: "Pi 官方运行时"
}
Pi_pluginLogic: {
  label: "扩展生命周期与接入"
}
McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}

Pi_agent -> Pi_pluginLogic: "session_shutdown"
Pi_pluginLogic -> Pi_agent: "unregisterMcpServer：结束连接与调用"
Pi_pluginLogic -> McpLogic: "关闭回环 HTTP"
Pi_pluginLogic -> ToolkitWorkspaceHostCompositionLogic: "关闭 Scope，取消调用并释放候选"
`;case`pi_context`:return`direction: down

Pi_agent: {
  label: "Pi 官方运行时"
}
Toolkit: {
  label: "Context Quill"
}
DocumentationManual: {
  label: "Context Quill 发布与开发指南"
}
`;case`pi_integration`:return`direction: down

Pi_pluginLogic: {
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
ToolkitAssetsRemoteConfigLogicPi: {
  label: "Pi 只读参数归一化"
}
McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceHostCompositionInvocations: {
  label: "调用记录与取消"
}

Pi_pluginLogic.Registration -> Pi_pluginLogic.Lifecycle: "声明会话唯一工作区资源"
Pi_pluginLogic.Registration -> Pi_pluginLogic.Context: "绑定官方上下文输入"
Pi_pluginLogic.Registration -> Pi_pluginLogic.Native_views: "注册接管原生文件工具"
Pi_pluginLogic.Lifecycle -> ToolkitWorkspaceHostCompositionLogic: "绑定唯一 Host 生命周期合同"
Pi_pluginLogic.Native_views -> ToolkitWorkspaceHostCompositionLogic: "读取并提交内存视图"
McpLogic -> ToolkitWorkspaceHostCompositionLogic
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceHostCompositionInvocations: "外部请求登记结果与取消；状态刷新只读取"
Pi_pluginLogic -> McpLogic: "以 Pi 发布范围启动回环 HTTP，交付与原生文件工具互补的具名业务"
`;case`pi_components`:return`direction: down

Pi_pluginLogicRegistration: {
  label: "扩展工厂与 flags"
}
Pi_pluginLogicLifecycle: {
  label: "会话拥有的工作区资源"
}
Pi_pluginLogicContext: {
  label: "Skill 与系统提示词"
}
Pi_pluginLogicNative_views: {
  label: "原生视图工具"
}

Pi_pluginLogicRegistration -> Pi_pluginLogicLifecycle: "声明会话唯一工作区资源"
Pi_pluginLogicRegistration -> Pi_pluginLogicContext: "绑定官方上下文输入"
Pi_pluginLogicRegistration -> Pi_pluginLogicNative_views: "注册接管原生文件工具"
`;case`preview_modules`:return`direction: down

PreviewStorybook: {
  label: "Storybook 原生装配"
}
PreviewSite: {
  label: "展示主页"
}
PreviewAssets: {
  label: "Canvas 展示资源准备"
}
PreviewScenes: {
  label: "正式侧栏固定场景"
}
ResourcesPreview: {
  label: "展示页面样式"
}
FrontendUi: {
  label: "侧栏主页与调用记录页面"
}
ToolkitCanvasRender: {
  label: "Canvas CPU 渲染引擎"
}

PreviewStorybook -> PreviewScenes
PreviewSite -> ResourcesPreview
PreviewStorybook -> ResourcesPreview
PreviewScenes -> FrontendUi
PreviewAssets -> ToolkitCanvasRender: "显式构建命令生成静态 PNG"
FrontendUi -> ToolkitCanvasRender: "播放会话直接绘制到 Canvas，复用同一校验、布局和节点绘制"
`;case`assets_context`:return`direction: down

Frontend: {
  label: "单一前端扩展"
}
Asset_settings: {
  label: "VS Code 原生工作区配置"
}
Toolkit: {
  label: "Context Quill"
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
Toolkit -> Asset_storage: "暂存校验后的产物并在 Host 关闭时释放"
`;case`assets_pipeline`:return`direction: down

McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspace: {
  label: "工作区运行"

  Host: {
    label: "Host 调度"

    CompositionLogic: {
      label: "Host 组合根与受控入口"
    }
  }
  Delivery: {
    label: "工作区交付"

    AuthoringEditing: {
      label: "编辑业务"
    }
  }
  State: {
    label: "工程状态"

    EntitiesService: {
      label: "第二层：工程实体"
    }
  }
}
ToolkitAssets: {
  label: "资产"

  Delivery: {
    label: "候选交付"

    Candidate_lifecycle: {
      label: "候选生命周期"

      Tasks: {
        label: "生成任务与候选选择"
      }
      Candidates: {
        label: "工程外字节暂存"
      }
    }
    Image_processing: {
      label: "图像处理"

      Processing: {
        label: "贴图合成、产物校验与切片预览"
      }
      Geometry: {
        label: "九宫格放置几何"
      }
    }
  }
  Remote: {
    label: "远端生成"

    Generation: {
      label: "生成能力与远端执行"
    }
    Config: {
      label: "配置来源抽象与实现"

      Logic: {
        label: "只读配置来源"
      }
    }
  }
}
ToolkitCanvas: {
  label: "Canvas"

  Render: {
    label: "Canvas CPU 渲染引擎"
  }
}

McpLogic -> ToolkitWorkspace.Host.CompositionLogic
ToolkitWorkspace.Host.CompositionLogic -> ToolkitAssets.Delivery.Candidate_lifecycle.Tasks: "持有资产任务并接入工程提交"
McpLogic -> ToolkitAssets.Delivery.Candidate_lifecycle.Tasks: "复用资产任务的状态值，协议仅负责输出编码"
ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -> ToolkitAssets.Remote.Config.Logic: "复用资产能力定义"
ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -> ToolkitAssets.Remote.Generation: "复用生成和评阅的输入与结果合同"
ToolkitAssets.Remote.Generation -> ToolkitAssets.Remote.Config.Logic: "注入的公开配置与独立凭据端口"
ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -> ToolkitAssets.Delivery.Image_processing.Processing: "复用候选测量、工程放置与预览合同"
ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -> ToolkitAssets.Delivery.Candidate_lifecycle.Candidates: "暂存并释放工作区候选"
ToolkitAssets.Delivery.Image_processing.Processing -> ToolkitAssets.Delivery.Image_processing.Geometry: "复用与工程应用一致的纯放置计算"
ToolkitWorkspace.Host.CompositionLogic -> ToolkitWorkspace.Delivery.AuthoringEditing: "WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令"
ToolkitWorkspace.Delivery.AuthoringEditing -> ToolkitAssets.Delivery.Candidate_lifecycle.Tasks: "使用已确认素材请求的判别值"
ToolkitWorkspace.Delivery.AuthoringEditing -> ToolkitAssets.Delivery.Image_processing.Processing: "用资产定义和放置计算准备工程写入"
ToolkitWorkspace.Host.CompositionLogic -> ToolkitWorkspace.State.EntitiesService: "Host 主动重读实体；WorkspaceServices 读取状态"
ToolkitWorkspace.Delivery.AuthoringEditing -> ToolkitWorkspace.State.EntitiesService: "编辑候选经唯一实体入口提交"
ToolkitAssets.Delivery.Image_processing.Processing -> ToolkitCanvas.Render: "复用 Canvas CPU 预览"
`;case`assets_components`:return`direction: down

ToolkitAssets: {
  label: "资产"

  RemoteGeneration: {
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
  DeliveryImage_processing: {
    label: "图像处理"

    ProcessingSlice: {
      label: "Canvas 九宫格预览"
    }
    ProcessingInspection: {
      label: "确定性合成与内容校验"
    }
  }
  DeliveryCandidate_lifecycle: {
    label: "候选生命周期"

    Tasks: {
      label: "生成任务与候选选择"

      Scheduler: {
        label: "生成调度"
      }
      Review: {
        label: "选定候选的只读操作"
      }
      Confirmation: {
        label: "候选确认与保留"
      }
      Contracts: {
        label: "任务与候选合同"
      }
      Staged_files: {
        label: "候选文件组保管"
      }
    }
    Candidates: {
      label: "工程外字节暂存"

      Storage: {
        label: "暂存标识与独立字节流"
      }
    }
  }
}
ToolkitWorkspace: {
  label: "工作区运行"

  Host: {
    label: "Host 调度"

    CompositionLogicAsset_commands: {
      label: "Host 资产命令与工程提交协调"
    }
  }
  Delivery: {
    label: "工作区交付"

    AuthoringEditing: {
      label: "编辑业务"

      Asset_import: {
        label: "工程资产导入准备"
      }
    }
    AuthoringChange_plan: {
      label: "变更计划纯计算"
    }
  }
  State: {
    label: "工程状态"

    EntitiesServiceTransaction: {
      label: "提交与实际重读"
    }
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

ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Scheduler -> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Contracts: "登记独立的任务和候选事实"
ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Confirmation -> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Contracts: "按候选标识协调消费及关联工程提交"
ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Review -> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Contracts: "选择已校验候选"
ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Scheduler -> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files: "登记已校验的完整文件组"
ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Confirmation -> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files: "读入实际字节并统一退出保管"
ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Review -> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files: "读取已登记候选成员"
ToolkitAssets.RemoteGeneration.Workflows -> ToolkitAssets.RemoteGeneration.Capabilities: "核对能力角色与候选合同"
ToolkitAssets.RemoteGeneration.Entry -> ToolkitAssets.RemoteGeneration.Capabilities: "组装并验证候选成员"
ToolkitAssets.RemoteGeneration.Entry -> ToolkitAssets.RemoteGeneration.Workflows: "选择并绑定已验证的具体工作流"
ToolkitAssets.RemoteGeneration.Entry -> ToolkitAssets.RemoteGeneration.Transport: "交付原生执行输入并接收远端输出"
ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Scheduler -> ToolkitAssets.DeliveryImage_processing.ProcessingInspection: "交付选定模板与纹理，核对单张成品 PNG"
ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files -> ToolkitAssets.DeliveryCandidate_lifecycle.Candidates.Storage: "以暂存标识访问字节"
ToolkitWorkspace.Host.CompositionLogicAsset_commands -> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Confirmation: "委托确认并提供唯一工程提交能力"
ToolkitWorkspace.Host.CompositionLogicAsset_commands -> ToolkitWorkspace.Delivery.AuthoringEditing.Asset_import: "把资产服务交付的导入意图接入共享提交"
ToolkitWorkspace.Delivery.AuthoringEditing.Asset_import -> ToolkitWorkspace.State.EntitiesServiceTransaction: "复用实体提交、重读及工程恢复"
ToolkitWorkspace.Delivery.AuthoringEditing.Asset_import -> ToolkitWorkspace.Delivery.AuthoringChange_plan: "由工程主体基准和候选几何计算独立底图"
ToolkitAssets.RemoteGeneration.Capabilities -> ResourcesAsset_workflows: "读取选定模板的底图、遮罩与几何"
ToolkitAssets.RemoteGeneration.Transport -> Runninghub: "原生代理上传、prompt、history、view 与公开模型事实"
ToolkitAssets.RemoteGeneration.Transport -> Comfy_cloud: "Comfy API v2 的 assets、jobs 与任务级取消"
`;case`asset_generation_flow`:return`direction: right

McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: {
  label: "生成调度"
}
ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage: {
  label: "暂存标识与独立字节流"
}
ToolkitAssetsRemoteGenerationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAssetsRemoteGenerationWorkflows: {
  label: "生产工作流绑定"
}
ToolkitAssetsRemoteGenerationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAssetsRemoteGenerationCapabilities: {
  label: "能力输入与候选分组"
}
ToolkitAssetsDeliveryImage_processingProcessingInspection: {
  label: "确定性合成与内容校验"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: {
  label: "候选文件组保管"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts: {
  label: "任务与候选合同"
}

McpLogic -> ToolkitWorkspaceHostCompositionLogic: "具名请求、输入角色与本次质量要求"
ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "提交给工作区任务"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage: "接管请求输入流"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitWorkspaceHostCompositionLogic: "接受后立即返回 taskId"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsRemoteGenerationEntry: "取得执行许可后交付工作区持有的输入"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationWorkflows: "匹配能力、输入角色及模型节点"
ToolkitAssetsRemoteGenerationWorkflows -> ToolkitAssetsRemoteGenerationEntry: "原生 graph、上传描述、输出映射"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationTransport: "执行具体 graph"
ToolkitAssetsRemoteGenerationTransport -> ToolkitAssetsRemoteGenerationEntry: "由选定提供者返回远端任务标识、执行事实与具名输出字节流"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationCapabilities: "按能力核对输出角色完整性"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "具名待处理产物、能力参数和远端执行事实"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryImage_processingProcessingInspection: "提供具名产物读取流、角色与要求"
ToolkitAssetsDeliveryImage_processingProcessingInspection -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "实测校验结果"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: "暂存已校验的完整文件组"
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files -> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage: "登记逐成员的实际字节"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts: "全批通过后登记候选标识及成员"
ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "按 taskId 查询实际状态或已登记候选"
ToolkitWorkspaceHostCompositionLogic -> McpLogic: "候选清单及已校验图片内容"
`;case`asset_confirmation_flow`:return`direction: right

McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspaceHostCompositionLogicAsset_commands: {
  label: "Host 资产命令与工程提交协调"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: {
  label: "候选确认与保留"
}
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import: {
  label: "工程资产导入准备"
}
ToolkitWorkspaceStateEntitiesServiceTransaction: {
  label: "提交与实际重读"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}

McpLogic -> ToolkitWorkspaceHostCompositionLogicAsset_commands: "候选标识、目标工程相对路径及写入意图"
ToolkitWorkspaceHostCompositionLogicAsset_commands -> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: "受理确认并提供工作区提交入口"
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation -> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import: "固定候选文件与导入意图，经注入的提交入口准备统一 EntityChange"
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -> ToolkitWorkspaceStateEntitiesServiceTransaction: "复核基准、写入和实际重读"
ToolkitWorkspaceStateEntitiesServiceTransaction -> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: "通过提交入口交付提交标识、写入事实及实际重读结果"
ToolkitWorkspaceHostCompositionLogicAsset_commands -> ToolkitWorkspaceDeliveryPresentationService: "用同次成功重读的变化刷新视图"
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation -> ToolkitWorkspaceHostCompositionLogicAsset_commands: "成功后结清候选并交付入库 GUID 与编辑结果"
ToolkitWorkspaceHostCompositionLogicAsset_commands -> McpLogic: "交付实际 GUID、资源相对路径与阶段结果"
`;case`asset_cancel_flow`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: {
  label: "生成调度"
}
ToolkitAssetsRemoteGenerationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: {
  label: "候选文件组保管"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: {
  label: "候选确认与保留"
}
ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage: {
  label: "暂存标识与独立字节流"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "显式取消生成，或关闭 Host Scope"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsRemoteGenerationTransport: "停止本地执行，返回已核实的远端停止事实"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: "释放未交付产物"
ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: "明确丢弃候选"
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation -> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: "等待已受理的收尾后移交释放权"
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files -> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage: "释放批次成员"
`;case`asset_review_flow`:return`direction: right

McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview: {
  label: "选定候选的只读操作"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: {
  label: "候选文件组保管"
}
ToolkitAssetsDeliveryImage_processingProcessingSlice: {
  label: "Canvas 九宫格预览"
}
ToolkitCanvasRenderEntry: {
  label: "Host 的 PNG 输出"
}
ToolkitAssetsRemoteGenerationEntry: {
  label: "生成与评阅调用入口"
}

McpLogic -> ToolkitWorkspaceHostCompositionLogic: "候选标识、预览主体尺寸或评阅指令"
ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksReview: "读取已校验的选定候选"
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: "打开本次操作独立字节流"
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -> ToolkitAssetsDeliveryImage_processingProcessingSlice: "用候选内原生向量、源主体及目标主体尺寸得到 PNG"
ToolkitAssetsDeliveryImage_processingProcessingSlice -> ToolkitCanvasRenderEntry: "渲染绑定候选图片的 CanvasDocument"
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -> ToolkitAssetsRemoteGenerationEntry: "按明确工作流请求独立的视觉评阅"
ToolkitWorkspaceHostCompositionLogic -> McpLogic: "返回预览 PNG 或评阅意见，供后续明确选择"
`;case`asset_reconciliation_flow`:return`direction: right

ToolkitWorkspaceStateEntitiesServiceTransaction: {
  label: "提交与实际重读"
}
McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspaceHostCompositionLogicAsset_commands: {
  label: "Host 资产命令与工程提交协调"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: {
  label: "候选确认与保留"
}
ToolkitWorkspaceHostCompositionLogicRefresh: {
  label: "唯一文件变化主动调度"
}
ToolkitWorkspaceStateEntitiesServiceRefresh: {
  label: "显式重读与基准交付"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}

ToolkitWorkspaceStateEntitiesServiceTransaction -> ToolkitWorkspaceHostCompositionLogicAsset_commands: "交付写入事实、重读错误和提交标识"
ToolkitWorkspaceHostCompositionLogicAsset_commands -> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: "保存提交标识及待恢复回执，保留候选"
ToolkitWorkspaceHostCompositionLogicRefresh -> ToolkitWorkspaceStateEntitiesServiceRefresh: "实际文件事件或共享工作区重新读取"
ToolkitWorkspaceStateEntitiesServiceRefresh -> ToolkitWorkspaceStateEntitiesServiceTransaction: "以重建后的实际文件核对待恢复提交"
ToolkitWorkspaceStateEntitiesServiceTransaction -> ToolkitWorkspaceHostCompositionLogicRefresh: "交付实际变更、资源身份或冲突"
ToolkitWorkspaceHostCompositionLogicRefresh -> ToolkitWorkspaceDeliveryPresentationService: "刷新实际变化，单独交付刷新错误"
ToolkitWorkspaceHostCompositionLogicAsset_commands -> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: "按提交标识交付核对结论，归还可用性或消费候选"
McpLogic -> ToolkitWorkspaceHostCompositionLogicAsset_commands: "读取已记录的候选和提交结果"
`;case`asset_implementation_order`:return`direction: right

ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: {
  label: "生成调度"
}
ToolkitAssetsDeliveryImage_processingProcessingInspection: {
  label: "确定性合成与内容校验"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview: {
  label: "选定候选的只读操作"
}
ToolkitAssetsDeliveryImage_processingProcessingSlice: {
  label: "Canvas 九宫格预览"
}
ToolkitWorkspaceHostCompositionLogicAsset_commands: {
  label: "Host 资产命令与工程提交协调"
}
ToolkitWorkspaceStateEntitiesServiceTransaction: {
  label: "提交与实际重读"
}
ToolkitAssetsRemoteGenerationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAssetsRemoteGenerationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAssetsRemoteGenerationCapabilities: {
  label: "能力输入与候选分组"
}

ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryImage_processingProcessingInspection: "1a · 用固定纹理和含不对称角饰及留白的模板验证合成、alpha、外扩及保护区"
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -> ToolkitAssetsDeliveryImage_processingProcessingSlice: "1b · 用同一候选验证多尺寸下的四角、边带、中心、接缝以及越出主体的像素"
ToolkitWorkspaceHostCompositionLogicAsset_commands -> ToolkitWorkspaceStateEntitiesServiceTransaction: "1c · 在实际 Canvas 验证主体几何、底图偏移、GUID、切片向量、按钮交互和重复写入拒绝"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationTransport: "2a · 任一提供者可先交付真实中心纹理。按工作流版本验收实际节点、模型和多次生成样例"
ToolkitWorkspaceHostCompositionLogicAsset_commands -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "2b · 用远端纹理复跑生成到 Canvas 引用，验收四并发、取消事实和释放。按已验证能力注册 MCP，复用现有 Node.js 交付"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsRemoteGenerationCapabilities: "3 · 用背景、图标及 Spine 文件组验收各自产物、校验和工程引用，接入已验证的视觉评阅"
`;case`asset_runninghub_execution`:return`direction: right

ToolkitAssetsRemoteGenerationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAssetsRemoteGenerationTransport: {
  label: "Comfy 提供者执行边界"
}
Runninghub: {
  label: "RunningHub 原生 ComfyUI"
}

ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationTransport: "显式选择 RunningHub 和对应已验证的 API graph"
ToolkitAssetsRemoteGenerationTransport -> Runninghub: "upload/image → prompt → history → view"
Runninghub -> ToolkitAssetsRemoteGenerationTransport: "promptId、执行事实与具名节点输出"
`;case`asset_comfy_cloud_execution`:return`direction: right

ToolkitAssetsRemoteGenerationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAssetsRemoteGenerationTransport: {
  label: "Comfy 提供者执行边界"
}
Comfy_cloud: {
  label: "官方 Comfy Cloud"
}

ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationTransport: "显式选择 Comfy Cloud 和对应已验证的 API graph"
ToolkitAssetsRemoteGenerationTransport -> Comfy_cloud: "上传 assets、提交 jobs、按 job ID 查询并下载输出"
Comfy_cloud -> ToolkitAssetsRemoteGenerationTransport: "job ID、实际状态、具名输出与内容链接"
`;case`asset_nine_slice_flow`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"

  Asset_commands: {
    label: "Host 资产命令与工程提交协调"
  }
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: {
  label: "生成调度"
}
ToolkitAssetsRemoteGenerationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitAssetsRemoteGenerationCapabilities: {
  label: "能力输入与候选分组"
}
ResourcesAsset_workflows: {
  label: "资产工作流与模板资源"
}
ToolkitAssetsRemoteGenerationTransport: {
  label: "Comfy 提供者执行边界"
}
ToolkitAssetsDeliveryImage_processingProcessingInspection: {
  label: "确定性合成与内容校验"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: {
  label: "候选文件组保管"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts: {
  label: "任务与候选合同"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview: {
  label: "选定候选的只读操作"
}
ToolkitAssetsDeliveryImage_processingProcessingSlice: {
  label: "Canvas 九宫格预览"
}
ToolkitAssetsDeliveryImage_processingGeometry: {
  label: "九宫格放置几何"
}
ToolkitCanvasRenderEntry: {
  label: "Host 的 PNG 输出"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: {
  label: "候选确认与保留"
}
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import: {
  label: "工程资产导入准备"
}
ToolkitWorkspaceDeliveryAuthoringChange_plan: {
  label: "变更计划纯计算"
}
ToolkitWorkspaceStateEntitiesServiceTransaction: {
  label: "提交与实际重读"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "UI 贴图请求：模板版本和纹理描述"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsRemoteGenerationEntry: "按显式提供者生成"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationCapabilities: "取得模板、纹理规格与切片定义"
ToolkitAssetsRemoteGenerationCapabilities -> ResourcesAsset_workflows: "读取底图、遮罩、源主体和源矩形"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsRemoteGenerationTransport: "执行选定提供者上验证过的纹理工作流"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "模板、切片定义和具名纹理"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryImage_processingProcessingInspection: "用 CanvasKit 将纹理合成进中心区域"
ToolkitAssetsDeliveryImage_processingProcessingInspection -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "单张成品 PNG"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files: "暂存成品 PNG"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryImage_processingProcessingInspection: "验证成品像素、alpha 与切片几何"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts: "按候选身份固定成品、切片定义及源主体"
ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksReview: "预览同一候选在给定主体尺寸的效果"
ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -> ToolkitAssetsDeliveryImage_processingProcessingSlice: "交付候选 PNG、切片定义及目标主体"
ToolkitAssetsDeliveryImage_processingProcessingSlice -> ToolkitAssetsDeliveryImage_processingGeometry: "按主体与四侧外扩量得到独立底图矩形"
ToolkitAssetsDeliveryImage_processingProcessingSlice -> ToolkitCanvasRenderEntry: "按主体与扩展底图装配 CanvasDocument，输出 PNG"
ToolkitWorkspaceHostCompositionLogic.Asset_commands -> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation: "明确确认并取得成品、切片定义及源主体"
ToolkitWorkspaceHostCompositionLogic.Asset_commands -> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import: "交付资产和明确 Canvas 写入意图"
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -> ToolkitWorkspaceDeliveryAuthoringChange_plan: "以实际草图主体为基准求同一底图矩形"
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -> ToolkitWorkspaceStateEntitiesServiceTransaction: "持久化扩展底图与资源引用，保留原主体几何"
ToolkitWorkspaceStateEntitiesServiceTransaction -> ToolkitWorkspaceHostCompositionLogic.Asset_commands: "重读并交付实际 GUID 与提交回执"
`;case`ui_asset_reuse_flow`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"

  Asset_commands: {
    label: "Host 资产命令与工程提交协调"
  }
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: {
  label: "生成调度"
}
ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts: {
  label: "任务与候选合同"
}
ToolkitAssetsRemoteGenerationEntry: {
  label: "生成与评阅调用入口"
}
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import: {
  label: "工程资产导入准备"
}
ToolkitWorkspaceStateEntitiesServiceTransaction: {
  label: "提交与实际重读"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "传入 Canvas 组件需求及风格版本"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts: "按风格、类型、语义角色及尺寸匹配实际工程资源"
ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -> ToolkitAssetsRemoteGenerationEntry: "同批次归并相容角色，只生成缺项"
ToolkitAssetsRemoteGenerationEntry -> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler: "返回同一风格约束下的九宫格或静态图标"
ToolkitWorkspaceHostCompositionLogic.Asset_commands -> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import: "按目标布局复用现有 GUID 或确认新候选"
ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -> ToolkitWorkspaceStateEntitiesServiceTransaction: "将同一资源引用应用到各组件，保留主体布局"
`;case`canvas_modules`:return`direction: down

Toolkit: {
  label: "Context Quill"

  Workspace: {
    label: "工作区运行"

    DeliveryPresentation: {
      label: "视图与语言呈现"

      Tsx: {
        label: "独立 Canvas 与 TSX 视图双向转换"
      }
      Canvas: {
        label: "Canvas 与 TSX 片段双向转换"
      }
    }
    DeliveryInspection: {
      label: "诊断与预览"

      Preview: {
        label: "Canvas 预览业务"
      }
    }
  }
  Canvas: {
    label: "Canvas"

    Render: {
      label: "Canvas CPU 渲染引擎"
    }
    Formats: {
      label: "Canvas 四向转换"

      Logic: {
        label: "四向格式转换"
      }
    }
  }
}
Preview: {
  label: "公开产品预览"

  Assets: {
    label: "Canvas 展示资源准备"
  }
}

Toolkit.Workspace.DeliveryPresentation.Canvas -> Toolkit.Canvas.Formats.Logic: "复用纯格式转换"
Toolkit.Workspace.DeliveryPresentation.Tsx -> Toolkit.Workspace.DeliveryPresentation.Canvas: "共享同代节点转换和 TSX 片段"
Toolkit.Workspace.DeliveryInspection.Preview -> Toolkit.Canvas.Formats.Logic: "复用文档与引用提取"
Toolkit.Workspace.DeliveryInspection.Preview -> Toolkit.Canvas.Render: "复用唯一渲染引擎"
Toolkit.Canvas.Render -> Toolkit.Canvas.Formats.Logic: "复用唯一 Canvas 文档与节点合同"
Preview.Assets -> Toolkit.Canvas.Formats.Logic
Preview.Assets -> Toolkit.Workspace.DeliveryInspection.Preview: "复用固定字体与 CPU 初始化"
Preview.Assets -> Toolkit.Canvas.Render: "显式构建命令生成静态 PNG"
`;case`canvas_render`:return`direction: down

ToolkitCanvasRenderEntry: {
  label: "Host 的 PNG 输出"
}
ToolkitCanvasRenderState: {
  label: "渲染会话与资源结算"
}
ToolkitCanvasRenderNodes: {
  label: "节点能力调度"
}
ToolkitCanvasRenderRaster: {
  label: "CPU 光栅化与 PNG 编码"
}
ToolkitCanvasRenderFeatures: {
  label: "节点绘制特性"
}
ToolkitCanvasRenderImages: {
  label: "图片合成"
}
ToolkitCanvasRenderLayout: {
  label: "确定性布局计算"
}
ToolkitCanvasRenderDom_schema: {
  label: "文档输入校验"
}
ToolkitCanvasRenderFields: {
  label: "特性有效值"
}
ToolkitCanvasRenderValues: {
  label: "富文本解析"
}
ToolkitCanvasRenderSchema: {
  label: "结构化节点 Schema"
}
ToolkitCanvasRenderContracts: {
  label: "CanvasDocument 与渲染合同"
}

ToolkitCanvasRenderSchema -> ToolkitCanvasRenderContracts: "文档节点类型"
ToolkitCanvasRenderNodes -> ToolkitCanvasRenderContracts: "仅使用同次绘制的能力合同"
ToolkitCanvasRenderFields -> ToolkitCanvasRenderContracts: "消费节点类型白名单"
ToolkitCanvasRenderImages -> ToolkitCanvasRenderContracts: "通过同一绘制合同解析资源"
ToolkitCanvasRenderValues -> ToolkitCanvasRenderContracts: "产生具名文本段"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderContracts: "交付唯一布局结果"
ToolkitCanvasRenderRaster -> ToolkitCanvasRenderContracts: "像素与 PNG 结果"
ToolkitCanvasRenderState -> ToolkitCanvasRenderContracts: "会话与资源状态"
ToolkitCanvasRenderEntry -> ToolkitCanvasRenderContracts: "唯一入口输入输出"
ToolkitCanvasRenderDom_schema -> ToolkitCanvasRenderSchema: "提取节点专属字段"
ToolkitCanvasRenderFields -> ToolkitCanvasRenderSchema: "消费唯一节点 Schema"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderDom_schema: "消费同次校验后的节点字段与身份"
ToolkitCanvasRenderState -> ToolkitCanvasRenderDom_schema: "文档校验"
ToolkitCanvasRenderNodes -> ToolkitCanvasRenderLayout: "消费确定布局节点"
ToolkitCanvasRenderNodes -> ToolkitCanvasRenderFeatures: "递归顺序由调度拥有，节点投影由特性拥有"
ToolkitCanvasRenderState -> ToolkitCanvasRenderNodes: "能力调度"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderFields: "持有节点有效值的唯一布局结果"
ToolkitCanvasRenderImages -> ToolkitCanvasRenderLayout: "消费同一布局结果"
ToolkitCanvasRenderFeatures -> ToolkitCanvasRenderImages: "复用节点投影输入和同次会话合同"
ToolkitCanvasRenderLayout -> ToolkitCanvasRenderValues: "持有解析后的同次文本段"
ToolkitCanvasRenderState -> ToolkitCanvasRenderLayout: "布局阶段"
ToolkitCanvasRenderState -> ToolkitCanvasRenderRaster: "会话拥有独占软件 surface"
ToolkitCanvasRenderEntry -> ToolkitCanvasRenderRaster: "内存软件 surface"
ToolkitCanvasRenderEntry -> ToolkitCanvasRenderState: "独占会话与资源结算"
`;case`foundation_modules`:return`direction: down

ToolkitProject: {
  label: "工程格式纯计算模块"

  Logic: {
    label: "工程设置、路径、GUID 与权威逻辑实体"
  }
}
ToolkitScript: {
  label: "脚本"

  LanguageFormatThird: {
    label: "第四、五阶段：标准 TS AST 与官方打印"
  }
}
ToolkitCanvas: {
  label: "Canvas"

  FormatsLogic: {
    label: "四向格式转换"
  }
}
ToolkitFoundation: {
  label: "基础能力"

  Text: {
    label: "统一文本文件策略"
  }
  Hjson: {
    label: "统一 Hjson 语法与写出"
  }
  Typescript: {
    label: "独立 TypeScript 语法诊断"
  }
  Failures: {
    label: "结构化异常"
  }
}

ToolkitFoundation.Text -> ToolkitFoundation.Failures
ToolkitProject.Logic -> ToolkitFoundation.Failures
ToolkitProject.Logic -> ToolkitFoundation.Text: "文件引用提供指定 BOM 策略的只读正文"
ToolkitProject.Logic -> ToolkitFoundation.Hjson: "读取工程 Hjson"
ToolkitScript.LanguageFormatThird -> ToolkitFoundation.Failures
ToolkitScript.LanguageFormatThird -> ToolkitFoundation.Text: "定稿官方打印结果和定位文件尾"
ToolkitScript.LanguageFormatThird -> ToolkitFoundation.Typescript
ToolkitProject.Logic -> ToolkitCanvas.FormatsLogic: "图片切片数值合同"
ToolkitCanvas.FormatsLogic -> ToolkitFoundation.Failures
ToolkitCanvas.FormatsLogic -> ToolkitFoundation.Hjson: "读写内联 Canvas 树"
ToolkitCanvas.FormatsLogic -> ToolkitFoundation.Typescript
`;case`project_modules`:return`direction: down

ToolkitWorkspace: {
  label: "工作区运行"

  StateEntitiesService: {
    label: "第二层：工程实体"
  }
}
ToolkitScript: {
  label: "脚本"

  Semantic: {
    label: "语义装配"
  }
  Analysis: {
    label: "纯符号表与调用图"

    Logic: {
      label: "纯分析计算"
    }
  }
}
ToolkitProject: {
  label: "工程格式纯计算模块"

  Logic: {
    label: "工程设置、路径、GUID 与权威逻辑实体"
  }
}

ToolkitWorkspace.StateEntitiesService -> ToolkitProject.Logic
ToolkitWorkspace.StateEntitiesService -> ToolkitScript.Semantic: "使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档"
ToolkitScript.Semantic -> ToolkitProject.Logic: "工程逻辑快照合同"
ToolkitScript.Semantic -> ToolkitScript.Analysis.Logic: "符号表与调用图"
ToolkitScript.Analysis.Logic -> ToolkitProject.Logic
`;case`bescript_first_layer`:return`direction: down

ToolkitScriptLanguageFormat: {
  label: "脚本格式与三层转换"

  First: {
    label: "BEScript 文本与局部 AST 转换"
  }
  Local_ast: {
    label: "局部 AST"
  }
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

ToolkitScriptLanguageFormat.First -> ToolkitScriptLanguageFormat.Code_file
ToolkitScriptLanguageFormat.First -> ToolkitScriptLanguageFormat.Vocabulary
ToolkitScriptLanguageFormat.Code_file -> ToolkitScriptLanguageFormat.Vocabulary
ToolkitScriptLanguageFormat.First -> ToolkitScriptLanguageFormat.Local_ast
ToolkitScriptLanguageFormat.Local_ast -> ToolkitScriptLanguageFormat.Code_file
ToolkitScriptLanguageFormat.Local_ast -> ToolkitScriptLanguageFormat.Vocabulary
ToolkitScriptLanguageFormat.First -> SpecificationsBescript
ToolkitScriptLanguageFormat.Code_file -> SpecificationsBescript
ToolkitScriptLanguageFormat.Vocabulary -> SpecificationsBescript
ToolkitScriptLanguageFormat.Local_ast -> SpecificationsBescript
`;case`bescript_second_layer`:return`direction: down

ToolkitScriptLanguageFormat: {
  label: "脚本格式与三层转换"

  Second: {
    label: "第三阶段：Context 与扩展 TS AST"
  }
  Device_context: {
    label: "全局变量、零件元数据与零件上下文"
  }
  Local_ast: {
    label: "局部 AST"
  }
}
ToolkitProjectTests: {
  label: "工程格式测试"
}
ToolkitProjectLogic: {
  label: "工程设置、路径、GUID 与权威逻辑实体"
}
SpecificationsBescript: {
  label: "BEScript 内部格式"
}
ToolkitCanvasFormatsLogic: {
  label: "四向格式转换"
}

ToolkitScriptLanguageFormat.Second -> ToolkitScriptLanguageFormat.Local_ast
ToolkitScriptLanguageFormat.Second -> ToolkitScriptLanguageFormat.Device_context
ToolkitScriptLanguageFormat.Device_context -> ToolkitScriptLanguageFormat.Local_ast
ToolkitScriptLanguageFormat.Second -> ToolkitCanvasFormatsLogic
ToolkitScriptLanguageFormat.Local_ast -> ToolkitCanvasFormatsLogic: "共享内联文本标记"
ToolkitScriptLanguageFormat.Second -> ToolkitProjectLogic
ToolkitScriptLanguageFormat.Local_ast -> ToolkitProjectLogic
ToolkitScriptLanguageFormat.Device_context -> ToolkitProjectLogic
ToolkitProjectLogic -> ToolkitCanvasFormatsLogic: "图片切片数值合同"
ToolkitProjectTests -> ToolkitProjectLogic
ToolkitScriptLanguageFormat.Second -> SpecificationsBescript
ToolkitScriptLanguageFormat.Local_ast -> SpecificationsBescript
ToolkitScriptLanguageFormat.Device_context -> SpecificationsBescript
`;case`bescript_third_layer`:return`direction: down

ToolkitWorkspace: {
  label: "工作区运行"

  Host: {
    label: "Host 调度"

    CompositionLogic: {
      label: "Host 组合根与受控入口"
    }
  }
  Delivery: {
    label: "工作区交付"

    Presentation: {
      label: "视图与语言呈现"

      Canvas: {
        label: "Canvas 与 TSX 片段双向转换"
      }
      Service: {
        label: "第三层：视图关联与交付"
      }
      Ts: {
        label: "零件与 TS 视图双向转换"
      }
    }
  }
}
ToolkitScript: {
  label: "脚本"

  LanguageFormatThird: {
    label: "第四、五阶段：标准 TS AST 与官方打印"
  }
}
SpecificationsBescript: {
  label: "BEScript 内部格式"
}

ToolkitWorkspace.Delivery.Presentation.Ts -> ToolkitScript.LanguageFormatThird: "官方 TS 解析打印合同"
ToolkitWorkspace.Host.CompositionLogic -> ToolkitWorkspace.Delivery.Presentation.Service: "交付同次源快照与派生纠偏路径，汇总实际发布错误"
ToolkitWorkspace.Delivery.Presentation.Service -> ToolkitWorkspace.Delivery.Presentation.Ts: "装配并共享零件视图生成和反向转换"
ToolkitScript.LanguageFormatThird -> SpecificationsBescript
ToolkitWorkspace.Delivery.Presentation.Ts -> SpecificationsBescript
`;case`script_modules`:return`direction: down

ToolkitWorkspace: {
  label: "工作区运行"

  DeliveryPresentationTs: {
    label: "零件与 TS 视图双向转换"
  }
  DeliveryInspectionDiagnostics: {
    label: "诊断业务"
  }
}
ToolkitScript: {
  label: "脚本"

  Semantic: {
    label: "语义装配"
  }
  Lint: {
    label: "脚本静态检查纯计算"
  }
  Analysis: {
    label: "纯符号表与调用图"

    Logic: {
      label: "纯分析计算"
    }
  }
  Language: {
    label: "脚本语言"

    Execution: {
      label: "离线脚本求值与变量状态"
    }
    Format: {
      label: "脚本格式与三层转换"
    }
  }
}
ToolkitSdk_registry: {
  label: "Registry SDK 模块"
}
ToolkitProject: {
  label: "工程格式纯计算模块"

  Logic: {
    label: "工程设置、路径、GUID 与权威逻辑实体"
  }
}

ToolkitScript.Semantic -> ToolkitSdk_registry: "从 Registry 静态签名装配平台语义"
ToolkitScript.Semantic -> ToolkitProject.Logic: "工程逻辑快照合同"
ToolkitScript.Semantic -> ToolkitScript.Analysis.Logic: "符号表与调用图"
ToolkitScript.Analysis.Logic -> ToolkitProject.Logic
ToolkitScript.Lint -> ToolkitProject.Logic: "确认地图动态调用的载体和零件身份"
ToolkitScript.Lint -> ToolkitScript.Analysis.Logic: "分析结果"
ToolkitScript.Semantic -> ToolkitScript.Language.Format: "[...]"
ToolkitScript.Analysis.Logic -> ToolkitScript.Language.Format
ToolkitScript.Lint -> ToolkitScript.Language.Format: "[...]"
ToolkitScript.Language.Format -> ToolkitProject.Logic
ToolkitScript.Language.Execution -> ToolkitSdk_registry: "mock 登记对应 Registry 的原始签名"
ToolkitScript.Language.Execution -> ToolkitScript.Language.Format: "[...]"
ToolkitWorkspace.DeliveryPresentationTs -> ToolkitProject.Logic: "校验视图工程相对路径"
ToolkitWorkspace.DeliveryPresentationTs -> ToolkitScript.Language.Format: "[...]"
ToolkitWorkspace.DeliveryInspectionDiagnostics -> ToolkitProject.Logic: "关联诊断所属零件"
ToolkitWorkspace.DeliveryInspectionDiagnostics -> ToolkitScript.Semantic: "读取已装配的零件上下文"
ToolkitWorkspace.DeliveryInspectionDiagnostics -> ToolkitScript.Analysis.Logic
ToolkitWorkspace.DeliveryInspectionDiagnostics -> ToolkitScript.Lint: "调用纯检查，诊断状态归 Diagnostics"
ToolkitWorkspace.DeliveryInspectionDiagnostics -> ToolkitScript.Language.Format: "[...]"
`;case`bescript_pipeline`:return`direction: right

ToolkitScriptLanguageFormatFirst: {
  label: "BEScript 文本与局部 AST 转换"
}
ToolkitWorkspaceDeliveryPresentationTs: {
  label: "零件与 TS 视图双向转换"
}
ToolkitScriptLanguageFormatThird: {
  label: "第四、五阶段：标准 TS AST 与官方打印"
}
ToolkitScriptLanguageFormatSecond: {
  label: "第三阶段：Context 与扩展 TS AST"
}
ToolkitScriptLanguageFormatDevice_context: {
  label: "全局变量、零件元数据与零件上下文"
}
ToolkitScriptLanguageFormatLocal_ast: {
  label: "局部 AST"
}
ToolkitScriptLanguageFormatCode_file: {
  label: ".code 文件"
}
ToolkitScriptLanguageFormatVocabulary: {
  label: "类型与转义"
}

ToolkitScriptLanguageFormatCode_file -> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatLocal_ast -> ToolkitScriptLanguageFormatCode_file
ToolkitScriptLanguageFormatLocal_ast -> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatDevice_context -> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatDevice_context -> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatFirst -> ToolkitScriptLanguageFormatCode_file
ToolkitScriptLanguageFormatFirst -> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatFirst -> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatSecond -> ToolkitScriptLanguageFormatVocabulary
ToolkitScriptLanguageFormatSecond -> ToolkitScriptLanguageFormatLocal_ast
ToolkitScriptLanguageFormatSecond -> ToolkitScriptLanguageFormatDevice_context
ToolkitScriptLanguageFormatThird -> ToolkitScriptLanguageFormatSecond: "读取方法绑定与语句来源投影"
ToolkitWorkspaceDeliveryPresentationTs -> ToolkitScriptLanguageFormatDevice_context
ToolkitWorkspaceDeliveryPresentationTs -> ToolkitScriptLanguageFormatSecond: "复用纯 TS 语义映射"
ToolkitWorkspaceDeliveryPresentationTs -> ToolkitScriptLanguageFormatThird: "官方 TS 解析打印合同"
`;case`script_execution_modules`:return`direction: down

ToolkitWorkspaceHostCompositionLogicGame_tests: {
  label: "游戏脚本测试执行"
}
ToolkitScriptLanguageExecution: {
  label: "离线脚本求值与变量状态"
}
ToolkitWorkspaceDelivery: {
  label: "工作区交付"

  PresentationService: {
    label: "第三层：视图关联与交付"
  }
}
ToolkitWorkspaceState: {
  label: "工程状态"

  EntitiesService: {
    label: "第二层：工程实体"
  }
}

ToolkitWorkspaceDelivery.PresentationService -> ToolkitWorkspaceState.EntitiesService: "消费当批声明的来源，派生结果经实体入口整批交付"
`;case`sdk_registry_modules`:return`direction: down

Tools: {
  label: "自举检查工具"

  Cli: {
    label: "CLI 与进程边界"
  }
}
Toolkit: {
  label: "Context Quill"

  Script: {
    label: "脚本"

    Semantic: {
      label: "语义装配"
    }
  }
  Sdk_registry: {
    label: "Registry SDK 模块"
  }
}

Toolkit.Script.Semantic -> Toolkit.Sdk_registry: "从 Registry 静态签名装配平台语义"
Tools.Cli -> Toolkit.Sdk_registry: "读取原始签名以检查 mock 布局"
Tools.Cli -> Toolkit.Script.Semantic: "校验仓库内的静态 SDK"
`;case`toolkit_modules`:return`direction: down

ToolkitWorkspace: {
  label: "工作区运行"
}
ToolkitScript: {
  label: "脚本"
}
ToolkitAssets: {
  label: "资产"
}
ToolkitSdk_registry: {
  label: "Registry SDK 模块"
}
ToolkitProject: {
  label: "工程格式纯计算模块"
}
ToolkitCanvas: {
  label: "Canvas"
}
ToolkitFoundation: {
  label: "基础能力"
}

ToolkitWorkspace -> ToolkitScript: "[...]"
ToolkitWorkspace -> ToolkitCanvas: "[...]"
ToolkitScript -> ToolkitCanvas: "[...]"
ToolkitWorkspace -> ToolkitAssets: "[...]"
ToolkitAssets -> ToolkitCanvas: "[...]"
ToolkitWorkspace -> ToolkitProject: "[...]"
ToolkitScript -> ToolkitProject: "[...]"
ToolkitAssets -> ToolkitProject: "[...]"
ToolkitProject -> ToolkitCanvas: "图片切片数值合同"
ToolkitWorkspace -> ToolkitFoundation: "[...]"
ToolkitScript -> ToolkitFoundation: "[...]"
ToolkitCanvas -> ToolkitFoundation: "[...]"
ToolkitAssets -> ToolkitFoundation: "编码和读取资产定义文件"
ToolkitProject -> ToolkitFoundation: "[...]"
ToolkitWorkspace -> ToolkitSdk_registry: "使用静态 SDK 类型定义构造独立样本"
ToolkitScript -> ToolkitSdk_registry: "[...]"
`;case`runtime_support_layer`:return`direction: down

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}
ToolkitWorkspaceDeliveryPresentationTsx: {
  label: "独立 Canvas 与 TSX 视图双向转换"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitWorkspaceDeliveryPresentationCanvas: {
  label: "Canvas 与 TSX 片段双向转换"
}
ToolkitWorkspaceComputeCompute: {
  label: "工作区 CPU 计算池"
}
ToolkitWorkspaceComputePerformance: {
  label: "运行时性能观测"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceComputeCompute: "在同一工作区 Scope 建立和销毁有界 CPU 池"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceComputePerformance
ToolkitWorkspaceComputeCompute -> ToolkitWorkspaceComputePerformance
ToolkitWorkspaceDeliveryPresentationCanvas -> ToolkitWorkspaceComputeCompute: "提交 Canvas 格式转换与显式切片投影"
ToolkitWorkspaceDeliveryPresentationTsx -> ToolkitWorkspaceDeliveryPresentationCanvas: "共享同代节点转换和 TSX 片段"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryPresentationService: "交付同次源快照与派生纠偏路径，汇总实际发布错误"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceComputeCompute: "按资源预算并发转换和绘制，单项完成后交给派生文件发布"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceComputePerformance
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceDeliveryPresentationTsx: "装配并共享独立 Canvas TSX 生成和反向转换"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceStateEntitiesService: "Host 主动重读实体；WorkspaceServices 读取状态"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceStateEntitiesService: "消费当批声明的来源，派生结果经实体入口整批交付"
ToolkitWorkspaceStateEntitiesService -> ToolkitWorkspaceComputePerformance
`;case`change_plan`:return`direction: down

ToolkitWorkspace: {
  label: "工作区运行"

  DeliveryAuthoringChange_plan: {
    label: "变更计划纯计算"
  }
}
ToolkitScript: {
  label: "脚本"

  Analysis: {
    label: "纯符号表与调用图"
  }
  Language: {
    label: "脚本语言"

    Format: {
      label: "脚本格式与三层转换"

      Device_context: {
        label: "全局变量、零件元数据与零件上下文"
      }
      Local_ast: {
        label: "局部 AST"
      }
    }
  }
}
ToolkitProject: {
  label: "工程格式纯计算模块"

  Logic: {
    label: "工程设置、路径、GUID 与权威逻辑实体"
  }
}
ToolkitCanvas: {
  label: "Canvas"

  FormatsLogic: {
    label: "四向格式转换"
  }
}

ToolkitWorkspace.DeliveryAuthoringChange_plan -> ToolkitProject.Logic: "复用实体快照与统一操作合同"
ToolkitWorkspace.DeliveryAuthoringChange_plan -> ToolkitScript.Language.Format.Local_ast: "按语义修改变量、脚本及 Canvas 调用"
ToolkitScript.Language.Format.Local_ast -> ToolkitProject.Logic
ToolkitWorkspace.DeliveryAuthoringChange_plan -> ToolkitScript.Language.Format.Device_context: "复用有序脚本清单的格式读取"
ToolkitScript.Language.Format.Device_context -> ToolkitProject.Logic
ToolkitScript.Language.Format.Device_context -> ToolkitScript.Language.Format.Local_ast
ToolkitWorkspace.DeliveryAuthoringChange_plan -> ToolkitCanvas.FormatsLogic: "复用 Canvas 二进制与内联转换"
ToolkitProject.Logic -> ToolkitCanvas.FormatsLogic: "图片切片数值合同"
ToolkitScript.Language.Format.Local_ast -> ToolkitCanvas.FormatsLogic: "共享内联文本标记"
ToolkitWorkspace.DeliveryAuthoringChange_plan -> ToolkitScript.Analysis: "只读符号表与调用图"
ToolkitScript.Analysis -> ToolkitProject.Logic
ToolkitScript.Analysis -> ToolkitScript.Language.Format.Local_ast
ToolkitScript.Analysis -> ToolkitScript.Language.Format.Device_context
`;case`delivery_layer`:return`direction: down

ToolkitWorkspaceDeliveryPresentation: {
  label: "视图与语言呈现"

  Language: {
    label: "语言查询业务"
  }
  Service: {
    label: "第三层：视图关联与交付"
  }
  Artifacts: {
    label: "Canvas 视图产物"
  }
  References: {
    label: "脚本和工具参考"
  }
}
ToolkitWorkspaceDeliveryAuthoring: {
  label: "编辑与变更准备"

  Editing: {
    label: "编辑业务"
  }
  Change_plan: {
    label: "变更计划纯计算"
  }
}
ToolkitWorkspaceDeliveryInspection: {
  label: "诊断与预览"

  Preview: {
    label: "Canvas 预览业务"
  }
  Diagnostics: {
    label: "诊断业务"
  }
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
  shape: stored_data
}
ToolkitWorkspaceDeliveryStaticResources: {
  label: "工作区静态资源服务"
}

ToolkitWorkspaceDeliveryPresentation.Service -> ToolkitWorkspaceStateEntitiesService: "消费当批声明的来源，派生结果经实体入口整批交付"
ToolkitWorkspaceDeliveryPresentation.Service -> ToolkitWorkspaceDeliveryPresentation.Artifacts
ToolkitWorkspaceDeliveryPresentation.Artifacts -> ToolkitWorkspaceStateEntitiesService
ToolkitWorkspaceDeliveryPresentation.Service -> ToolkitWorkspaceDeliveryPresentation.References
ToolkitWorkspaceDeliveryPresentation.Artifacts -> ToolkitWorkspaceDeliveryPresentation.References
ToolkitWorkspaceDeliveryAuthoring.Editing -> ToolkitWorkspaceStateEntitiesService: "编辑候选经唯一实体入口提交"
ToolkitWorkspaceDeliveryAuthoring.Editing -> ToolkitWorkspaceDeliveryAuthoring.Change_plan: "交付同次快照、分析及读取基准，取得统一实体操作"
ToolkitWorkspaceDeliveryPresentation.Service -> ToolkitWorkspaceDeliveryInspection.Preview: "解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG"
ToolkitWorkspaceDeliveryPresentation.Artifacts -> ToolkitWorkspaceDeliveryInspection.Preview
ToolkitWorkspaceDeliveryInspection.Preview -> ToolkitWorkspaceStateEntitiesService: "预览只读实体资源"
ToolkitWorkspaceDeliveryInspection.Preview -> ToolkitWorkspaceDeliveryPresentation.Service
ToolkitWorkspaceDeliveryPresentation.Service -> ToolkitWorkspaceDeliveryStaticResources: "复用工作区固定参考正文"
ToolkitWorkspaceDeliveryInspection.Diagnostics -> ToolkitWorkspaceStateEntitiesService: "诊断主动读取实体快照"
ToolkitWorkspaceDeliveryInspection.Diagnostics -> ToolkitWorkspaceDeliveryStaticResources: "复用工作区静态字体与 Canvas 文字测量会话"
ToolkitWorkspaceDeliveryPresentation.Language -> ToolkitWorkspaceDeliveryPresentation.Service: "按发布路径读取交付的 TS 视图身份、基准和坐标"
ToolkitWorkspaceDeliveryPresentation.Language -> ToolkitWorkspaceDeliveryInspection.Diagnostics: "用本次查询已校验的快照计算诊断"
`;case`frontend_canvas_display`:return`direction: right

FrontendPlugin: {
  label: "VS Code 宿主与工作区接入"
}
ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceDeliveryInspectionPreviewDisplays: {
  label: "进程内展示订阅"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitCanvasRender: {
  label: "Canvas CPU 渲染引擎"
}
FrontendUi: {
  label: "侧栏主页与调用记录页面"
}

FrontendPlugin -> ToolkitWorkspaceHostCompositionLogic: "openPreview：源实体 ID、视口、可选旧指纹"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryInspectionPreviewDisplays: "创建工作区订阅，返回 take / close"
ToolkitWorkspaceDeliveryInspectionPreviewDisplays -> ToolkitWorkspaceDeliveryPresentationService: "读取具名 TSX 与来源基准"
ToolkitWorkspaceDeliveryInspectionPreviewDisplays -> ToolkitWorkspaceStateEntitiesService: "取得本次渲染所用的逻辑快照"
ToolkitWorkspaceDeliveryInspectionPreviewDisplays -> ToolkitCanvasRender: "指纹变化时用文档、资源与字体绘制首帧"
FrontendPlugin -> ToolkitWorkspaceDeliveryInspectionPreviewDisplays: "take：取得首帧、节点几何与可选播放数据"
FrontendPlugin -> FrontendUi: "交付同次快照，展示 PNG 与节点树"
FrontendUi -> ToolkitCanvasRender: "有播放数据时创建会话，按页面时钟绘制"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryInspectionPreviewDisplays: "源或素材变化时刷新受影响的订阅"
FrontendPlugin -> ToolkitWorkspaceDeliveryInspectionPreviewDisplays: "面板关闭时 close，释放订阅"
FrontendUi -> ToolkitCanvasRender: "替换或关闭页面时释放本地会话"
`;case`initial_read`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceStateFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitScriptSemantic: {
  label: "语义装配"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}
ToolkitWorkspaceDeliveryPresentationTs: {
  label: "零件与 TS 视图双向转换"
}
ToolkitWorkspaceDeliveryPresentationTsx: {
  label: "独立 Canvas 与 TSX 视图双向转换"
}
ToolkitWorkspaceDeliveryInspectionPreview: {
  label: "Canvas 预览业务"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceStateFiles: "建立监听并等待 ready；期间实际变化保持登记"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceStateEntitiesService: "首次完整装配与确定读取基准；后续批次复用同一实体服务按变化目录重读"
ToolkitWorkspaceStateEntitiesService -> ToolkitScriptSemantic: "按快照装配完整 Context 与转换依据"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryPresentationService: "以同次快照建立整个 temp/toolkit 区域的期望声明"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceStateEntitiesService: "两种模式从同一文件代取得视图声明和来源"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceDeliveryPresentationTs: "按声明生成零件视图"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceDeliveryPresentationTsx: "按声明生成 Canvas 视图"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceDeliveryInspectionPreview: "按声明生成 Canvas 首帧 PNG"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceStateEntitiesService: "files 经同一个交付批次执行写入与删除"
`;case`diagnostics_read`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceDeliveryInspectionDiagnostics: {
  label: "诊断业务"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitScriptAnalysisLogic: {
  label: "纯分析计算"
}
ToolkitScriptLint: {
  label: "脚本静态检查纯计算"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryInspectionDiagnostics: "inspect：明确基准与请求"
ToolkitWorkspaceDeliveryInspectionDiagnostics -> ToolkitWorkspaceStateEntitiesService: "主动读取确定快照"
ToolkitWorkspaceDeliveryInspectionDiagnostics -> ToolkitScriptAnalysisLogic: "复用同次实体读取已计算的符号与调用关系"
ToolkitWorkspaceDeliveryInspectionDiagnostics -> ToolkitScriptLint: "按绑定执行 ScriptLint，再对同一完整图执行一次 CallGraphLint；交付具名诊断"
`;case`preview_read`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}
ToolkitWorkspaceDeliveryInspectionPreview: {
  label: "Canvas 预览业务"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitCanvasRender: {
  label: "Canvas CPU 渲染引擎"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryPresentationService: "读取具名 TSX 视图"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryInspectionPreview: "交付结构化 Canvas 与明确渲染输入"
ToolkitWorkspaceDeliveryInspectionPreview -> ToolkitWorkspaceStateEntitiesService: "按实际基准读取资源"
ToolkitWorkspaceDeliveryInspectionPreview -> ToolkitCanvasRender: "进程内 CPU 渲染并返回 PNG 与诊断"
`;case`source_refresh`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceStateFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}
ToolkitWorkspaceDeliveryPresentationTs: {
  label: "零件与 TS 视图双向转换"
}
ToolkitWorkspaceDeliveryPresentationTsx: {
  label: "独立 Canvas 与 TSX 视图双向转换"
}
ToolkitWorkspaceDeliveryInspectionPreview: {
  label: "Canvas 预览业务"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceStateFiles: "take：取得精确变化路径"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceStateEntitiesService: "批次刷新：单次许可内分类、重读并取得同次完整语义基准，交付派生路径及更新删除标识"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryPresentationService: "交付同次源快照、实际派生范围"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceStateEntitiesService: "读取统一声明包含的来源与实际产物"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceDeliveryPresentationTs: "按声明重算零件视图"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceDeliveryPresentationTsx: "按声明重算 Canvas 视图"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceDeliveryInspectionPreview: "按声明重算 Canvas 首帧 PNG"
ToolkitWorkspaceDeliveryPresentationService -> ToolkitWorkspaceStateEntitiesService: "交付整个 temp/toolkit 区域的写入和删除，完成后切换可读批次"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryInspectionPreview: "按实际影响刷新已打开的展示；memory 仅按展示请求生成视图"
`;case`commit_refresh`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceDeliveryAuthoringEditing: {
  label: "编辑业务"
}
ToolkitWorkspaceDeliveryInspectionPreview: {
  label: "Canvas 预览业务"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitWorkspaceStateFiles: {
  label: "第一层：文件管理与监听"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryAuthoringEditing: "提交候选身份与原读取基准"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceDeliveryInspectionPreview: "调用 Host 注入的校验能力，取得 Canvas 素材读取基准"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceStateEntitiesService: "commit：校验读取基准并提交内部变更"
ToolkitWorkspaceStateEntitiesService -> ToolkitWorkspaceStateFiles: "实际 IO；成功或失败均重读磁盘事实"
ToolkitWorkspaceStateEntitiesService -> ToolkitWorkspaceDeliveryAuthoringEditing: "交付同次实际重读结果及写入或重读错误"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceHostCompositionLogic: "交付实际变化与错误；重读失败时不生成变化集合"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryPresentationService: "重读成功时按实际变化刷新，包括写入失败或请求中断后的收尾"
`;case`refactor_prepare`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceDeliveryAuthoringEditing: {
  label: "编辑业务"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitWorkspaceDeliveryAuthoringChange_plan: {
  label: "变更计划纯计算"
}
ToolkitScriptAnalysisLogic: {
  label: "纯分析计算"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryAuthoringEditing: "refactor：目标与原读取基准"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceStateEntitiesService: "读取目标、关联实体与完整语义基准"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceDeliveryAuthoringChange_plan: "同次快照、分析与 RefactorChangePlanRequest"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceStateEntitiesService: "物化内部变更，按签发身份从候选及实际依赖准备语义输入，零写入"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitScriptAnalysisLogic: "分析候选语义并校验受影响绑定，提交复用 commit"
`;case`workspace_close`:return`direction: right

ToolkitWorkspaceHostCompositionLogic: {
  label: "Host 组合根与受控入口"
}
ToolkitWorkspaceDeliveryInspectionPreviewDisplays: {
  label: "进程内展示订阅"
}
ToolkitWorkspaceHostCompositionInvocations: {
  label: "调用记录与取消"
}
ToolkitWorkspaceDeliveryPresentationService: {
  label: "第三层：视图关联与交付"
}
ToolkitWorkspaceStateEntitiesService: {
  label: "第二层：工程实体"
}
ToolkitWorkspaceStateFiles: {
  label: "第一层：文件管理与监听"
}

ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryInspectionPreviewDisplays: "随工作区 Scope 关闭预览订阅"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceHostCompositionInvocations: "结束调用与取消等待"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceDeliveryPresentationService: "释放派生关联与转换资源"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceStateEntitiesService: "释放文件派生快照"
ToolkitWorkspaceHostCompositionLogic -> ToolkitWorkspaceStateFiles: "关闭唯一监听与 IO Scope"
`;case`workspace_lifecycle`:return`direction: down

ToolkitWorkspaceHost: {
  label: "Host 调度"

  Composition: {
    label: "工作区 Host"

    Logic: {
      label: "Host 组合根与受控入口"

      Game_tests: {
        label: "游戏脚本测试执行"
      }
      Game_state_models: {
        label: "游戏状态机建模"
      }
      Lifecycle: {
        label: "唯一工作区生命周期"
      }
      Asset_commands: {
        label: "Host 资产命令与工程提交协调"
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
    Invocations: {
      label: "调用记录与取消"
    }
  }
}
ToolkitWorkspaceState: {
  label: "工程状态"

  Files: {
    label: "第一层：文件管理与监听"
  }
  EntitiesService: {
    label: "第二层：工程实体"

    Script_sources: {
      label: "脚本来源批量读取"
    }
    Transaction: {
      label: "提交与实际重读"
    }
    Refresh: {
      label: "显式重读与基准交付"
    }
    State: {
      label: "文件派生实体快照"
    }
  }
}
ToolkitWorkspaceDelivery: {
  label: "工作区交付"

  PresentationServiceWriteback: {
    label: "视图反向转换入口"
  }
  PresentationServiceRefresh: {
    label: "唯一派生刷新"
  }
}

ToolkitWorkspaceHost.Composition.Logic.Lifecycle -> ToolkitWorkspaceHost.Composition.Logic.Requests: "启动预检经同一工作区调用作用域"
ToolkitWorkspaceHost.Composition.Logic.Lifecycle -> ToolkitWorkspaceHost.Composition.Logic.Composition: "建立与释放同一工作区服务"
ToolkitWorkspaceHost.Composition.Logic.Lifecycle -> ToolkitWorkspaceHost.Composition.Logic.Refresh: "启动工作区 Scope 内的单一监听消费"
ToolkitWorkspaceHost.Composition.Logic.Composition -> ToolkitWorkspaceHost.Composition.Logic.Refresh: "注入同一工作区共享实例"
ToolkitWorkspaceHost.Composition.Logic.Refresh -> ToolkitWorkspaceState.EntitiesService.Refresh: "交付精确变化路径，接收源重读及派生分类结果"
ToolkitWorkspaceState.EntitiesService.Refresh -> ToolkitWorkspaceState.EntitiesService.State: "比较实际重读前后的逻辑实体事实"
ToolkitWorkspaceState.EntitiesService.Transaction -> ToolkitWorkspaceState.EntitiesService.State: "提交收尾重读实际文件并更新快照或错误结果"
ToolkitWorkspaceHost.Composition.Logic.Composition -> ToolkitWorkspaceDelivery.PresentationServiceWriteback: "把单独的反向能力注入 Editing"
ToolkitWorkspaceHost.Composition.Logic.Refresh -> ToolkitWorkspaceDelivery.PresentationServiceRefresh: "按同次源快照与派生路径发布"
ToolkitWorkspaceHost.Composition.Logic.Requests -> ToolkitWorkspaceHost.Composition.Invocations: "委托请求登记、取消分类与终态记录"
ToolkitWorkspaceHost.Composition.Logic -> ToolkitWorkspaceState.Files: "Host 装配并单一消费文件变化；工程业务 IO 归实体"
`;case`read_flow`:return`direction: down

ToolkitWorkspace: {
  label: "工作区运行"

  Delivery: {
    label: "工作区交付"

    Presentation: {
      label: "视图与语言呈现"

      Language: {
        label: "语言查询业务"
      }
      Service: {
        label: "第三层：视图关联与交付"
      }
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
    Inspection: {
      label: "诊断与预览"

      Diagnostics: {
        label: "诊断业务"
      }
    }
  }
  State: {
    label: "工程状态"

    Entities: {
      label: "工程实体"

      Service: {
        label: "第二层：工程实体"
      }
    }
    Files: {
      label: "第一层：文件管理与监听"
    }
  }
}
ToolkitScript: {
  label: "脚本"

  Semantic: {
    label: "语义装配"
  }
  Lint: {
    label: "脚本静态检查纯计算"
  }
  Analysis: {
    label: "纯符号表与调用图"

    Logic: {
      label: "纯分析计算"
    }
  }
}

ToolkitWorkspace.State.Entities.Service -> ToolkitWorkspace.State.Files: "实体层唯一业务 IO；读取与提交分别授权到文件"
ToolkitWorkspace.State.Entities.Service -> ToolkitScript.Semantic: "使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档"
ToolkitScript.Semantic -> ToolkitScript.Analysis.Logic: "符号表与调用图"
ToolkitWorkspace.Delivery.Presentation.Tsx -> ToolkitWorkspace.Delivery.Presentation.Canvas: "共享同代节点转换和 TSX 片段"
ToolkitWorkspace.Delivery.Presentation.Service -> ToolkitWorkspace.State.Entities.Service: "消费当批声明的来源，派生结果经实体入口整批交付"
ToolkitWorkspace.Delivery.Presentation.Service -> ToolkitWorkspace.Delivery.Presentation.Ts: "装配并共享零件视图生成和反向转换"
ToolkitWorkspace.Delivery.Presentation.Service -> ToolkitWorkspace.Delivery.Presentation.Tsx: "装配并共享独立 Canvas TSX 生成和反向转换"
ToolkitScript.Lint -> ToolkitScript.Analysis.Logic: "分析结果"
ToolkitWorkspace.Delivery.Inspection.Diagnostics -> ToolkitWorkspace.State.Entities.Service: "诊断主动读取实体快照"
ToolkitWorkspace.Delivery.Inspection.Diagnostics -> ToolkitScript.Semantic: "读取已装配的零件上下文"
ToolkitWorkspace.Delivery.Inspection.Diagnostics -> ToolkitScript.Analysis.Logic
ToolkitWorkspace.Delivery.Inspection.Diagnostics -> ToolkitScript.Lint: "调用纯检查，诊断状态归 Diagnostics"
ToolkitWorkspace.Delivery.Presentation.Language -> ToolkitScript.Analysis.Logic: "读取同次分析的绑定与调用关系"
ToolkitWorkspace.Delivery.Presentation.Language -> ToolkitWorkspace.Delivery.Presentation.Service: "按发布路径读取交付的 TS 视图身份、基准和坐标"
ToolkitWorkspace.Delivery.Presentation.Language -> ToolkitScript.Lint: "保留纯检查诊断及来源"
ToolkitWorkspace.Delivery.Presentation.Language -> ToolkitWorkspace.Delivery.Inspection.Diagnostics: "用本次查询已校验的快照计算诊断"
`;case`write_flow`:return`direction: down

ToolkitWorkspace: {
  label: "工作区运行"

  Delivery: {
    label: "工作区交付"

    Authoring: {
      label: "编辑与变更准备"

      Editing: {
        label: "编辑业务"
      }
      Change_plan: {
        label: "变更计划纯计算"
      }
    }
    PresentationTs: {
      label: "零件与 TS 视图双向转换"
    }
    PresentationTsx: {
      label: "独立 Canvas 与 TSX 视图双向转换"
    }
    PresentationServiceWriteback: {
      label: "视图反向转换入口"
    }
    PresentationServiceRefresh: {
      label: "唯一派生刷新"
    }
  }
  State: {
    label: "工程状态"

    Entities: {
      label: "工程实体"

      Service: {
        label: "第二层：工程实体"

        Script_sources: {
          label: "脚本来源批量读取"
        }
        Refresh: {
          label: "显式重读与基准交付"
        }
        Transaction: {
          label: "提交与实际重读"
        }
        State: {
          label: "文件派生实体快照"
        }
      }
    }
    Files: {
      label: "第一层：文件管理与监听"
    }
  }
}
ToolkitScript: {
  label: "脚本"

  AnalysisLogic: {
    label: "纯分析计算"
  }
}

ToolkitWorkspace.Delivery.Authoring.Editing -> ToolkitWorkspace.Delivery.Authoring.Change_plan: "交付同次快照、分析及读取基准，取得统一实体操作"
ToolkitWorkspace.Delivery.Authoring.Editing -> ToolkitScript.AnalysisLogic: "核对原始与候选的符号和调用诊断"
ToolkitWorkspace.Delivery.Authoring.Change_plan -> ToolkitScript.AnalysisLogic: "只读符号表与调用图"
ToolkitWorkspace.Delivery.Authoring.Editing -> ToolkitWorkspace.State.Entities.Service.Transaction: "复用实体提交、重读及工程恢复"
ToolkitWorkspace.State.Entities.Service.Refresh -> ToolkitWorkspace.State.Entities.Service.State: "比较实际重读前后的逻辑实体事实"
ToolkitWorkspace.State.Entities.Service.Transaction -> ToolkitWorkspace.State.Entities.Service.State: "提交收尾重读实际文件并更新快照或错误结果"
ToolkitWorkspace.State.Entities.Service -> ToolkitWorkspace.State.Files: "实体层唯一业务 IO；读取与提交分别授权到文件"
`;case`preview_flow`:return`direction: down

FrontendPlugin: {
  label: "VS Code 宿主与工作区接入"
}
FrontendUi: {
  label: "侧栏主页与调用记录页面"
}
ToolkitWorkspace: {
  label: "工作区运行"

  Host: {
    label: "Host 调度"

    CompositionLogic: {
      label: "Host 组合根与受控入口"
    }
  }
  Delivery: {
    label: "工作区交付"

    InspectionPreview: {
      label: "Canvas 预览业务"
    }
  }
  State: {
    label: "工程状态"

    EntitiesService: {
      label: "第二层：工程实体"
    }
  }
}
ToolkitCanvas: {
  label: "Canvas"

  Render: {
    label: "Canvas CPU 渲染引擎"
  }
}

FrontendPlugin -> FrontendUi: "加载 Webview 并发送展示快照"
FrontendPlugin -> ToolkitWorkspace.Host.CompositionLogic: "启动会话并通过同一宿主读取发行资源"
ToolkitWorkspace.Host.CompositionLogic -> ToolkitWorkspace.State.EntitiesService: "Host 主动重读实体；WorkspaceServices 读取状态"
FrontendPlugin -> ToolkitWorkspace.Delivery.InspectionPreview: "消费同一次展示交付并释放订阅"
ToolkitWorkspace.Host.CompositionLogic -> ToolkitWorkspace.Delivery.InspectionPreview: "组合根装配工作区共享预览"
ToolkitWorkspace.Delivery.InspectionPreview -> ToolkitWorkspace.State.EntitiesService: "预览只读实体资源"
FrontendUi -> ToolkitCanvas.Render: "播放会话直接绘制到 Canvas，复用同一校验、布局和节点绘制"
ToolkitWorkspace.Delivery.InspectionPreview -> ToolkitCanvas.Render: "复用唯一渲染引擎"
`;case`host_layer`:return`direction: down

ToolkitWorkspaceHostComposition: {
  label: "工作区 Host"

  Logic: {
    label: "Host 组合根与受控入口"
  }
  Providers: {
    label: "交付服务注册"
  }
  Invocations: {
    label: "调用记录与取消"
  }
}
ToolkitWorkspaceHostRelease_inputs: {
  label: "发行资源装配"
}
ToolkitWorkspaceDelivery: {
  label: "工作区交付"
}
ToolkitWorkspaceCompute: {
  label: "共享运行能力"
}
ToolkitWorkspaceStateFiles: {
  label: "第一层：文件管理与监听"
}

ToolkitWorkspaceHostComposition.Logic -> ToolkitWorkspaceCompute: "在同一工作区 Scope 建立和销毁有界 CPU 池"
ToolkitWorkspaceHostComposition.Logic -> ToolkitWorkspaceHostComposition.Providers: "注册交付服务"
ToolkitWorkspaceHostComposition.Providers -> ToolkitWorkspaceCompute: "计量文件交付耗时"
ToolkitWorkspaceHostComposition.Logic -> ToolkitWorkspaceHostComposition.Invocations: "外部请求登记结果与取消；状态刷新只读取"
ToolkitWorkspaceHostComposition.Invocations -> ToolkitWorkspaceCompute
ToolkitWorkspaceHostRelease_inputs -> ToolkitWorkspaceCompute: "按宿主发行资源加载 CanvasKit"
ToolkitWorkspaceHostComposition.Logic -> ToolkitWorkspaceStateFiles: "Host 装配并单一消费文件变化；工程业务 IO 归实体"
ToolkitWorkspaceHostComposition.Logic -> ToolkitWorkspaceDelivery: "[...]"
ToolkitWorkspaceHostComposition.Providers -> ToolkitWorkspaceDelivery: "[...]"
ToolkitWorkspaceHostRelease_inputs -> ToolkitWorkspaceDelivery: "加载 CPU 后端与固定字体"
ToolkitWorkspaceDelivery -> ToolkitWorkspaceHostComposition.Logic: "真实工作区语言服务"
ToolkitWorkspaceDelivery -> ToolkitWorkspaceCompute: "[...]"
ToolkitWorkspaceDelivery -> ToolkitWorkspaceStateFiles: "建立真实文件边界"
`;case`state_layer`:return`direction: down

ToolkitWorkspaceDeliveryAuthoringEditing: {
  label: "编辑业务"
}
ToolkitWorkspaceStateEntities: {
  label: "工程实体"

  Service: {
    label: "第二层：工程实体"
  }
  Transactions: {
    label: "候选与文件事务"
  }
  Sources: {
    label: "工程来源与读取基准"
  }
  Formats: {
    label: "实体格式与派生编码"
  }
}
ToolkitWorkspaceStateFiles: {
  label: "第一层：文件管理与监听"
}
Creat_ai_project: {
  label: "CreatAI 工程目录"
}

ToolkitWorkspaceStateEntities.Service -> ToolkitWorkspaceStateFiles: "实体层唯一业务 IO；读取与提交分别授权到文件"
ToolkitWorkspaceStateEntities.Service -> ToolkitWorkspaceStateEntities.Sources
ToolkitWorkspaceStateEntities.Sources -> ToolkitWorkspaceStateFiles
ToolkitWorkspaceStateEntities.Service -> ToolkitWorkspaceStateEntities.Formats
ToolkitWorkspaceStateEntities.Sources -> ToolkitWorkspaceStateEntities.Formats
ToolkitWorkspaceStateEntities.Service -> ToolkitWorkspaceStateEntities.Transactions: "从暂存变更和实际文件取得语义读取基准"
ToolkitWorkspaceStateEntities.Transactions -> ToolkitWorkspaceStateFiles
ToolkitWorkspaceStateEntities.Transactions -> ToolkitWorkspaceStateEntities.Sources
ToolkitWorkspaceStateEntities.Transactions -> ToolkitWorkspaceStateEntities.Formats: "按路径消费就绪的派生实体"
ToolkitWorkspaceStateFiles -> Creat_ai_project: "监听、读取与写入工程相对路径"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceStateEntities.Service: "编辑候选经唯一实体入口提交"
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceStateEntities.Sources
ToolkitWorkspaceDeliveryAuthoringEditing -> ToolkitWorkspaceStateEntities.Formats
`;case`runtime`:return`direction: down

McpLogic: {
  label: "工具合同与 HTTP 接入"
}
ToolkitWorkspace: {
  label: "工作区运行"

  Host: {
    label: "Host 调度"
  }
  Delivery: {
    label: "工作区交付"
  }
  State: {
    label: "工程状态"
    shape: stored_data
  }
  Compute: {
    label: "共享运行能力"
  }
}
Creat_ai_project: {
  label: "CreatAI 工程目录"
  shape: stored_data
}

McpLogic -> ToolkitWorkspace.Host
ToolkitWorkspace.Host -> McpLogic: "实际调用 patch 匹配空壳验证明确失败与顺序输入保真"
McpLogic -> ToolkitWorkspace.Delivery
ToolkitWorkspace.Host -> ToolkitWorkspace.Delivery: "[...]"
ToolkitWorkspace.Delivery -> ToolkitWorkspace.Host: "真实工作区语言服务"
ToolkitWorkspace.Host -> ToolkitWorkspace.State: "[...]"
ToolkitWorkspace.Delivery -> ToolkitWorkspace.State: "[...]"
ToolkitWorkspace.Host -> ToolkitWorkspace.Compute: "[...]"
ToolkitWorkspace.Delivery -> ToolkitWorkspace.Compute: "[...]"
ToolkitWorkspace.State -> ToolkitWorkspace.Compute: "执行实体和派生产物的依赖图"
ToolkitWorkspace.State -> Creat_ai_project: "监听、读取与写入工程相对路径"
`;case`workspace_services`:return`direction: right

ToolkitWorkspaceHost: {
  label: "Host 调度"

  CompositionLogic: {
    label: "Host 组合根与受控入口"
  }
}
ToolkitWorkspaceDelivery: {
  label: "工作区交付"

  Presentation: {
    label: "视图与语言呈现"

    Service: {
      label: "第三层：视图关联与交付"
    }
  }
  AuthoringEditing: {
    label: "编辑业务"
  }
  StaticResources: {
    label: "工作区静态资源服务"
  }
  Inspection: {
    label: "诊断与预览"

    Preview: {
      label: "Canvas 预览业务"
    }
  }
}
ToolkitWorkspaceState: {
  label: "工程状态"

  Entities: {
    label: "工程实体"

    Service: {
      label: "第二层：工程实体"
      shape: stored_data
    }
  }
  Files: {
    label: "第一层：文件管理与监听"
    shape: stored_data
  }
}

ToolkitWorkspaceHost.CompositionLogic -> ToolkitWorkspaceState.Files: "Host 装配并单一消费文件变化；工程业务 IO 归实体"
ToolkitWorkspaceHost.CompositionLogic -> ToolkitWorkspaceState.Entities.Service: "Host 主动重读实体；WorkspaceServices 读取状态"
ToolkitWorkspaceState.Entities.Service -> ToolkitWorkspaceState.Files: "实体层唯一业务 IO；读取与提交分别授权到文件"
ToolkitWorkspaceHost.CompositionLogic -> ToolkitWorkspaceDelivery.Presentation.Service: "交付同次源快照与派生纠偏路径，汇总实际发布错误"
ToolkitWorkspaceDelivery.Presentation.Service -> ToolkitWorkspaceState.Entities.Service: "消费当批声明的来源，派生结果经实体入口整批交付"
ToolkitWorkspaceDelivery.Presentation.Service -> ToolkitWorkspaceDelivery.StaticResources: "复用工作区固定参考正文"
ToolkitWorkspaceHost.CompositionLogic -> ToolkitWorkspaceDelivery.AuthoringEditing: "WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令"
ToolkitWorkspaceDelivery.AuthoringEditing -> ToolkitWorkspaceState.Entities.Service: "编辑候选经唯一实体入口提交"
ToolkitWorkspaceHost.CompositionLogic -> ToolkitWorkspaceDelivery.Inspection.Preview: "组合根装配工作区共享预览"
ToolkitWorkspaceDelivery.Presentation.Service -> ToolkitWorkspaceDelivery.Inspection.Preview: "解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG"
ToolkitWorkspaceDelivery.Inspection.Preview -> ToolkitWorkspaceState.Entities.Service: "预览只读实体资源"
ToolkitWorkspaceDelivery.Inspection.Preview -> ToolkitWorkspaceDelivery.Presentation.Service
`;default:throw Error(`Unknown viewId: `+e)}};export{e as d2Source};