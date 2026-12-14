var e=e=>{switch(e){case`index`:return`---
title: "Context Quill 如何读写 CreatAI 工程"
---
graph LR
  Vscode@{ icon: "fa:user", shape: rounded, label: "VS Code 编辑者" }
  Mcp_client@{ icon: "fa:user", shape: rounded, label: "MCP 客户端" }
  subgraph Pi_plugin["\`Pi 官方扩展适配\`"]
    Pi_plugin.Logic@{ shape: rectangle, label: "扩展生命周期与接入" }
  end
  subgraph Frontend["\`单一前端扩展\`"]
    Frontend.Plugin@{ shape: rectangle, label: "VS Code 宿主与工作区接入" }
    Frontend.Ui@{ shape: rectangle, label: "侧栏主页与调用记录页面" }
  end
  subgraph Mcp["\`MCP 协议接入\`"]
    Mcp.Logic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  end
  subgraph Toolkit["\`Context Quill\`"]
    subgraph Toolkit.WorkspaceHost["\`Host 调度\`"]
      Toolkit.WorkspaceHost.CompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
    end
    subgraph Toolkit.WorkspaceState["\`工程状态\`"]
      Toolkit.WorkspaceState.Files@{ shape: disk, label: "第一层：文件管理与监听" }
    end
  end
  Creat_ai_project@{ shape: disk, label: "CreatAI 工程目录" }
  Vscode -. "\`打开工程、浏览视图与预览\`" .-> Frontend.Plugin
  Mcp_client -. "\`发送查询与编辑请求\`" .-> Mcp.Logic
  Frontend.Plugin -.-> Mcp.Logic
  Pi_plugin.Logic -. "\`以 Pi 发布范围启动回环 HTTP，交付与原生文件工具互补的具名业务\`" .-> Mcp.Logic
  Frontend.Plugin -. "\`启动会话并通过同一宿主读取发行资源\`" .-> Toolkit.WorkspaceHost.CompositionLogic
  Mcp.Logic -.-> Toolkit.WorkspaceHost.CompositionLogic
  Pi_plugin.Logic -. "\`专属 memory Host 的建立与释放\`" .-> Toolkit.WorkspaceHost.CompositionLogic
  Frontend.Plugin -. "\`加载 Webview 并发送展示快照\`" .-> Frontend.Ui
  Frontend.Plugin -. "\`启动前仅对根设置执行只读预检\`" .-> Toolkit.WorkspaceState.Files
  Pi_plugin.Logic -. "\`发现 Skill 和启动会话前共用根设置预检\`" .-> Toolkit.WorkspaceState.Files
  Toolkit.WorkspaceHost.CompositionLogic -. "\`Host 装配并单一消费文件变化；工程业务 IO 归实体\`" .-> Toolkit.WorkspaceState.Files
  Toolkit.WorkspaceState.Files -. "\`监听、读取与写入工程相对路径\`" .-> Creat_ai_project
`;case`frontend`:return`---
title: "03 · VS Code 前端"
---
graph TB
  FrontendPackaging@{ shape: rectangle, label: "扩展清单与构建入口" }
  FrontendTests@{ shape: rectangle, label: "前端行为与生命周期测试" }
  FrontendPlugin@{ shape: rectangle, label: "VS Code 宿主与工作区接入" }
  FrontendLanguage@{ shape: rectangle, label: "标准语言服务接入" }
  FrontendUi@{ shape: rectangle, label: "侧栏主页与调用记录页面" }
  FrontendHost@{ shape: rectangle, label: "Node 前端宿主能力" }
  FrontendHost_client@{ shape: rectangle, label: "浏览器与宿主共享合同" }
  FrontendTests -.-> FrontendHost
  FrontendTests -.-> FrontendHost_client
  FrontendTests -. "\`通过标准协议验证真实 Host 导航及文档关闭\`" .-> FrontendLanguage
  FrontendTests -.-> FrontendPlugin
  FrontendTests -.-> FrontendUi
  FrontendHost -.-> FrontendHost_client
  FrontendLanguage -. "\`复用工作区相对路径校验\`" .-> FrontendHost
  FrontendPlugin -.-> FrontendHost
  FrontendPlugin -.-> FrontendHost_client
  FrontendUi -.-> FrontendHost_client
  FrontendPlugin -. "\`启动标准客户端，关闭时先释放消息连接\`" .-> FrontendLanguage
  FrontendPlugin -. "\`加载 Webview 并发送展示快照\`" .-> FrontendUi
`;case`pure_functions`:return`---
title: "基础能力"
---
graph TB
  ToolkitFoundationHjson@{ shape: rectangle, label: "统一 Hjson 语法与写出" }
  ToolkitFoundationText@{ shape: rectangle, label: "统一文本文件策略" }
  ToolkitFoundationFailures@{ shape: rectangle, label: "结构化异常" }
  ToolkitFoundationTypescript@{ shape: rectangle, label: "独立 TypeScript 语法诊断" }
  ToolkitFoundationText -.-> ToolkitFoundationFailures
`;case`canvas`:return'---\ntitle: "05 · Canvas 渲染产品"\n---\ngraph TB\n  CanvasRenderer_tests@{ shape: rectangle, label: "Canvas 渲染测试" }\n  CanvasRenderer_support@{ shape: rectangle, label: "CPU 后端测试支持" }\n  ToolkitCanvasRenderEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }\n  ToolkitCanvasRenderState@{ shape: rectangle, label: "渲染会话与资源结算" }\n  ToolkitCanvasRenderNodes@{ shape: rectangle, label: "节点能力调度" }\n  ToolkitCanvasRenderRaster@{ shape: rectangle, label: "CPU 光栅化与 PNG 编码" }\n  ToolkitCanvasRenderFeatures@{ shape: rectangle, label: "节点绘制特性" }\n  ToolkitCanvasRenderImages@{ shape: rectangle, label: "图片合成" }\n  ToolkitCanvasRenderLayout@{ shape: rectangle, label: "确定性布局计算" }\n  ToolkitCanvasRenderDom_schema@{ shape: rectangle, label: "文档输入校验" }\n  ToolkitCanvasRenderFields@{ shape: rectangle, label: "特性有效值" }\n  ToolkitCanvasRenderValues@{ shape: rectangle, label: "富文本解析" }\n  ToolkitCanvasRenderSchema@{ shape: rectangle, label: "结构化节点 Schema" }\n  ToolkitCanvasRenderContracts@{ shape: rectangle, label: "CanvasDocument 与渲染合同" }\n  CanvasRenderer_tests -. "`复用官方 CPU 后端初始化边界`" .-> CanvasRenderer_support\n  CanvasRenderer_tests -. "`核对渲染前后的完整请求输入`" .-> ToolkitCanvasRenderContracts\n  CanvasRenderer_tests -. "`验证文档经唯一入口交付 PNG`" .-> ToolkitCanvasRenderEntry\n  ToolkitCanvasRenderSchema -. "`文档节点类型`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderNodes -. "`仅使用同次绘制的能力合同`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderFields -. "`消费节点类型白名单`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderImages -. "`通过同一绘制合同解析资源`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderValues -. "`产生具名文本段`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderLayout -. "`交付唯一布局结果`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderRaster -. "`像素与 PNG 结果`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderState -. "`会话与资源状态`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderEntry -. "`唯一入口输入输出`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderDom_schema -. "`提取节点专属字段`" .-> ToolkitCanvasRenderSchema\n  ToolkitCanvasRenderFields -. "`消费唯一节点 Schema`" .-> ToolkitCanvasRenderSchema\n  ToolkitCanvasRenderLayout -. "`消费同次校验后的节点字段与身份`" .-> ToolkitCanvasRenderDom_schema\n  ToolkitCanvasRenderState -. "`文档校验`" .-> ToolkitCanvasRenderDom_schema\n  ToolkitCanvasRenderNodes -. "`消费确定布局节点`" .-> ToolkitCanvasRenderLayout\n  ToolkitCanvasRenderNodes -. "`递归顺序由调度拥有，节点投影由特性拥有`" .-> ToolkitCanvasRenderFeatures\n  ToolkitCanvasRenderState -. "`能力调度`" .-> ToolkitCanvasRenderNodes\n  ToolkitCanvasRenderLayout -. "`持有节点有效值的唯一布局结果`" .-> ToolkitCanvasRenderFields\n  ToolkitCanvasRenderImages -. "`消费同一布局结果`" .-> ToolkitCanvasRenderLayout\n  ToolkitCanvasRenderFeatures -. "`复用节点投影输入和同次会话合同`" .-> ToolkitCanvasRenderImages\n  ToolkitCanvasRenderLayout -. "`持有解析后的同次文本段`" .-> ToolkitCanvasRenderValues\n  ToolkitCanvasRenderState -. "`布局阶段`" .-> ToolkitCanvasRenderLayout\n  ToolkitCanvasRenderState -. "`会话拥有独占软件 surface`" .-> ToolkitCanvasRenderRaster\n  ToolkitCanvasRenderEntry -. "`内存软件 surface`" .-> ToolkitCanvasRenderRaster\n  ToolkitCanvasRenderEntry -. "`独占会话与资源结算`" .-> ToolkitCanvasRenderState\n';case`tooling`:return`---
title: "10 · 开发治理"
---
graph TB
  ToolsTests@{ shape: rectangle, label: "自身回归测试" }
  ToolsHooks@{ shape: rectangle, label: "Git 钩子转发" }
  ToolsTooling_bdd@{ shape: rectangle, label: "工具行为验证步骤" }
  ToolsTesting@{ shape: rectangle, label: "测试夹具" }
  ToolsScript_bdd@{ shape: rectangle, label: "脚本与 Canvas 行为验证步骤" }
  ToolsFrontend_bdd@{ shape: rectangle, label: "前端行为验证步骤" }
  ToolsRuntime_bdd@{ shape: rectangle, label: "工作区运行时行为验证步骤" }
  ToolsCli@{ shape: rectangle, label: "CLI 与进程边界" }
  ToolsCoding@{ shape: rectangle, label: "Java 风格规则" }
  ToolsArchitecture@{ shape: rectangle, label: "架构模型解析" }
  ToolsRequirement_documents@{ shape: rectangle, label: "新版需求图与文档环境" }
  ToolsTest_metrics@{ shape: rectangle, label: "模块测试指标基线" }
  ToolsCli -.-> ToolsArchitecture
  ToolsCli -.-> ToolsCoding
  ToolsTooling_bdd -. "\`执行工具命令\`" .-> ToolsCli
  ToolsScript_bdd -. "\`使用可执行场景步骤合同\`" .-> ToolsCli
  ToolsRuntime_bdd -. "\`使用可执行场景步骤合同\`" .-> ToolsCli
  ToolsTests -.-> ToolsCli
  ToolsTesting -.-> ToolsCli
  ToolsHooks -.-> ToolsCli
  ToolsTooling_bdd -. "\`注册领域场景\`" .-> ToolsScript_bdd
  ToolsTooling_bdd -. "\`注册前端场景\`" .-> ToolsFrontend_bdd
  ToolsTooling_bdd -. "\`注册运行时场景\`" .-> ToolsRuntime_bdd
  ToolsTooling_bdd -. "\`验证架构规则\`" .-> ToolsArchitecture
  ToolsTooling_bdd -. "\`验证代码规则\`" .-> ToolsCoding
  ToolsTests -. "\`验证工具场景和配置夹具\`" .-> ToolsTooling_bdd
  ToolsScript_bdd -. "\`复用场景独占工程目录\`" .-> ToolsRuntime_bdd
  ToolsTests -. "\`验证领域步骤的失败诊断\`" .-> ToolsScript_bdd
  ToolsTests -. "\`执行 SDK 模拟的真实 MCP 行为场景\`" .-> ToolsRuntime_bdd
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
  RepositoryQuality@{ shape: rectangle, label: "SonarGraph 项目质量配置" }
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
  DocumentationManual@{ shape: rectangle, label: "Context Quill 发布与开发指南" }
`;case`pi_session_start`:return`---
title: "06c · Pi 会话启动与读取交付"
---
graph LR
  Pi_agent@{ shape: rectangle, label: "Pi 官方运行时" }
  subgraph Pi_pluginLogic["\`扩展生命周期与接入\`"]
    Pi_pluginLogic.Native_views@{ shape: rectangle, label: "原生视图工具" }
  end
  ToolkitAssetsRemoteConfigLogic@{ shape: rectangle, label: "只读配置来源" }
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  Pi_agent -. "\`session_start：ctx.cwd 与 flags\`" .-> Pi_pluginLogic
  Pi_pluginLogic -. "\`读取显式配置\`" .-> ToolkitAssetsRemoteConfigLogic
  Pi_pluginLogic -. "\`建立 memory Host\`" .-> ToolkitWorkspaceHostCompositionLogic
  Pi_pluginLogic -. "\`启动回环 HTTP，取得 endpoint\`" .-> McpLogic
  Pi_pluginLogic -. "\`登记本会话 HTTP endpoint\`" .-> Pi_agent
  Pi_agent -. "\`查询、重构及其它 MCP 请求\`" .-> McpLogic
  Pi_pluginLogic.Native_views -. "\`虚拟 read、edit、write 请求与取消信号\`" .-> ToolkitWorkspaceHostCompositionLogic
  ToolkitWorkspaceHostCompositionLogic -. "\`计算具名视图\`" .-> ToolkitWorkspaceDeliveryPresentationService
`;case`pi_session_shutdown`:return`---
title: "06d · Pi 关闭、替换与 reload"
---
graph LR
  Pi_agent@{ shape: rectangle, label: "Pi 官方运行时" }
  Pi_pluginLogic@{ shape: rectangle, label: "扩展生命周期与接入" }
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  Pi_agent -. "\`session_shutdown\`" .-> Pi_pluginLogic
  Pi_pluginLogic -. "\`unregisterMcpServer：结束连接与调用\`" .-> Pi_agent
  Pi_pluginLogic -. "\`关闭回环 HTTP\`" .-> McpLogic
  Pi_pluginLogic -. "\`关闭 Scope，取消调用并释放候选\`" .-> ToolkitWorkspaceHostCompositionLogic
`;case`pi_context`:return`---
title: "06 · Pi 系统上下文"
---
graph TB
  Pi_agent@{ shape: rectangle, label: "Pi 官方运行时" }
  Toolkit@{ shape: rectangle, label: "Context Quill" }
  DocumentationManual@{ shape: rectangle, label: "Context Quill 发布与开发指南" }
`;case`pi_integration`:return`---
title: "06a · Pi 容器与生命周期"
---
graph TB
  subgraph Pi_pluginLogic["\`扩展生命周期与接入\`"]
    Pi_pluginLogic.Registration@{ shape: rectangle, label: "扩展工厂与 flags" }
    Pi_pluginLogic.Lifecycle@{ shape: rectangle, label: "会话拥有的工作区资源" }
    Pi_pluginLogic.Context@{ shape: rectangle, label: "Skill 与系统提示词" }
    Pi_pluginLogic.Native_views@{ shape: rectangle, label: "原生视图工具" }
  end
  ToolkitAssetsRemoteConfigLogicPi@{ shape: rectangle, label: "Pi 只读参数归一化" }
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceHostCompositionInvocations@{ shape: rectangle, label: "调用记录与取消" }
  Pi_pluginLogic.Registration -. "\`声明会话唯一工作区资源\`" .-> Pi_pluginLogic.Lifecycle
  Pi_pluginLogic.Registration -. "\`绑定官方上下文输入\`" .-> Pi_pluginLogic.Context
  Pi_pluginLogic.Registration -. "\`注册接管原生文件工具\`" .-> Pi_pluginLogic.Native_views
  Pi_pluginLogic.Lifecycle -. "\`绑定唯一 Host 生命周期合同\`" .-> ToolkitWorkspaceHostCompositionLogic
  Pi_pluginLogic.Native_views -. "\`读取并提交内存视图\`" .-> ToolkitWorkspaceHostCompositionLogic
  McpLogic -.-> ToolkitWorkspaceHostCompositionLogic
  ToolkitWorkspaceHostCompositionLogic -. "\`外部请求登记结果与取消；状态刷新只读取\`" .-> ToolkitWorkspaceHostCompositionInvocations
  Pi_pluginLogic -. "\`以 Pi 发布范围启动回环 HTTP，交付与原生文件工具互补的具名业务\`" .-> McpLogic
`;case`pi_components`:return`---
title: "06b · Pi 扩展组件与代码端口"
---
graph TB
  Pi_pluginLogicRegistration@{ shape: rectangle, label: "扩展工厂与 flags" }
  Pi_pluginLogicLifecycle@{ shape: rectangle, label: "会话拥有的工作区资源" }
  Pi_pluginLogicContext@{ shape: rectangle, label: "Skill 与系统提示词" }
  Pi_pluginLogicNative_views@{ shape: rectangle, label: "原生视图工具" }
  Pi_pluginLogicRegistration -. "\`声明会话唯一工作区资源\`" .-> Pi_pluginLogicLifecycle
  Pi_pluginLogicRegistration -. "\`绑定官方上下文输入\`" .-> Pi_pluginLogicContext
  Pi_pluginLogicRegistration -. "\`注册接管原生文件工具\`" .-> Pi_pluginLogicNative_views
`;case`preview_modules`:return`---
title: "公开 Preview · 站点、场景和构建"
---
graph TB
  PreviewStorybook@{ shape: rectangle, label: "Storybook 原生装配" }
  PreviewSite@{ shape: rectangle, label: "展示主页" }
  PreviewAssets@{ shape: rectangle, label: "Canvas 展示资源准备" }
  PreviewScenes@{ shape: rectangle, label: "正式侧栏固定场景" }
  ResourcesPreview@{ shape: rectangle, label: "展示页面样式" }
  FrontendUi@{ shape: rectangle, label: "侧栏主页与调用记录页面" }
  ToolkitCanvasRender@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  PreviewStorybook -.-> PreviewScenes
  PreviewSite -.-> ResourcesPreview
  PreviewStorybook -.-> ResourcesPreview
  PreviewScenes -.-> FrontendUi
  PreviewAssets -. "\`显式构建命令生成静态 PNG\`" .-> ToolkitCanvasRender
  FrontendUi -. "\`播放会话直接绘制到 Canvas，复用同一校验、布局和节点绘制\`" .-> ToolkitCanvasRender
`;case`assets_context`:return`---
title: "07 · 资产管线上下文"
---
graph TB
  Frontend@{ shape: rectangle, label: "单一前端扩展" }
  Asset_settings@{ shape: rectangle, label: "VS Code 原生工作区配置" }
  Toolkit@{ shape: rectangle, label: "Context Quill" }
  Runninghub@{ shape: rectangle, label: "RunningHub 原生 ComfyUI" }
  Comfy_cloud@{ shape: rectangle, label: "官方 Comfy Cloud" }
  Asset_storage@{ shape: rectangle, label: "工程外资产暂存" }
  Frontend -. "\`[...]\`" .-> Toolkit
  Toolkit -. "\`通过原生配置适配验证当前值、边界与读取失败\`" .-> Frontend
  Toolkit -. "\`原生代理上传、prompt、history、view 与公开模型事实\`" .-> Runninghub
  Toolkit -. "\`Comfy API v2 的 assets、jobs 与任务级取消\`" .-> Comfy_cloud
  Asset_settings -. "\`同一宿主来源提供公开参数和凭据端口\`" .-> Toolkit
  Toolkit -. "\`暂存校验后的产物并在 Host 关闭时释放\`" .-> Asset_storage
`;case`assets_pipeline`:return`---
title: "07a · 职责与静态依赖"
---
graph TB
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    subgraph ToolkitWorkspace.Host["\`Host 调度\`"]
      ToolkitWorkspace.Host.CompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
    end
    subgraph ToolkitWorkspace.Delivery["\`工作区交付\`"]
      ToolkitWorkspace.Delivery.AuthoringEditing@{ shape: rectangle, label: "编辑业务" }
    end
    subgraph ToolkitWorkspace.State["\`工程状态\`"]
      ToolkitWorkspace.State.EntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
    end
  end
  subgraph ToolkitAssets["\`资产\`"]
    subgraph ToolkitAssets.Delivery["\`候选交付\`"]
      subgraph ToolkitAssets.Delivery.Candidate_lifecycle["\`候选生命周期\`"]
        ToolkitAssets.Delivery.Candidate_lifecycle.Tasks@{ shape: rectangle, label: "生成任务与候选选择" }
        ToolkitAssets.Delivery.Candidate_lifecycle.Candidates@{ shape: rectangle, label: "工程外字节暂存" }
      end
      subgraph ToolkitAssets.Delivery.Image_processing["\`图像处理\`"]
        ToolkitAssets.Delivery.Image_processing.Processing@{ shape: rectangle, label: "贴图合成、产物校验与切片预览" }
        ToolkitAssets.Delivery.Image_processing.Geometry@{ shape: rectangle, label: "九宫格放置几何" }
      end
    end
    subgraph ToolkitAssets.Remote["\`远端生成\`"]
      ToolkitAssets.Remote.Generation@{ shape: rectangle, label: "生成能力与远端执行" }
      subgraph ToolkitAssets.Remote.Config["\`配置来源抽象与实现\`"]
        ToolkitAssets.Remote.Config.Logic@{ shape: rectangle, label: "只读配置来源" }
      end
    end
  end
  subgraph ToolkitCanvas["\`Canvas\`"]
    ToolkitCanvas.Render@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  end
  McpLogic -.-> ToolkitWorkspace.Host.CompositionLogic
  ToolkitWorkspace.Host.CompositionLogic -. "\`持有资产任务并接入工程提交\`" .-> ToolkitAssets.Delivery.Candidate_lifecycle.Tasks
  McpLogic -. "\`复用资产任务的状态值，协议仅负责输出编码\`" .-> ToolkitAssets.Delivery.Candidate_lifecycle.Tasks
  ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -. "\`复用资产能力定义\`" .-> ToolkitAssets.Remote.Config.Logic
  ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -. "\`复用生成和评阅的输入与结果合同\`" .-> ToolkitAssets.Remote.Generation
  ToolkitAssets.Remote.Generation -. "\`注入的公开配置与独立凭据端口\`" .-> ToolkitAssets.Remote.Config.Logic
  ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -. "\`复用候选测量、工程放置与预览合同\`" .-> ToolkitAssets.Delivery.Image_processing.Processing
  ToolkitAssets.Delivery.Candidate_lifecycle.Tasks -. "\`暂存并释放工作区候选\`" .-> ToolkitAssets.Delivery.Candidate_lifecycle.Candidates
  ToolkitAssets.Delivery.Image_processing.Processing -. "\`复用与工程应用一致的纯放置计算\`" .-> ToolkitAssets.Delivery.Image_processing.Geometry
  ToolkitWorkspace.Host.CompositionLogic -. "\`WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令\`" .-> ToolkitWorkspace.Delivery.AuthoringEditing
  ToolkitWorkspace.Delivery.AuthoringEditing -. "\`使用已确认素材请求的判别值\`" .-> ToolkitAssets.Delivery.Candidate_lifecycle.Tasks
  ToolkitWorkspace.Delivery.AuthoringEditing -. "\`用资产定义和放置计算准备工程写入\`" .-> ToolkitAssets.Delivery.Image_processing.Processing
  ToolkitWorkspace.Host.CompositionLogic -. "\`Host 主动重读实体；WorkspaceServices 读取状态\`" .-> ToolkitWorkspace.State.EntitiesService
  ToolkitWorkspace.Delivery.AuthoringEditing -. "\`编辑候选经唯一实体入口提交\`" .-> ToolkitWorkspace.State.EntitiesService
  ToolkitAssets.Delivery.Image_processing.Processing -. "\`复用 Canvas CPU 预览\`" .-> ToolkitCanvas.Render
`;case`assets_components`:return`---
title: "07b · 能力、任务、候选与提交的职责"
---
graph TB
  subgraph ToolkitAssets["\`资产\`"]
    subgraph ToolkitAssets.RemoteGeneration["\`生成能力与远端执行\`"]
      ToolkitAssets.RemoteGeneration.Entry@{ shape: rectangle, label: "生成与评阅调用入口" }
      ToolkitAssets.RemoteGeneration.Workflows@{ shape: rectangle, label: "生产工作流绑定" }
      ToolkitAssets.RemoteGeneration.Transport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
      ToolkitAssets.RemoteGeneration.Capabilities@{ shape: rectangle, label: "能力输入与候选分组" }
    end
    subgraph ToolkitAssets.DeliveryImage_processing["\`图像处理\`"]
      ToolkitAssets.DeliveryImage_processing.ProcessingSlice@{ shape: rectangle, label: "Canvas 九宫格预览" }
      ToolkitAssets.DeliveryImage_processing.ProcessingInspection@{ shape: rectangle, label: "确定性合成与内容校验" }
    end
    subgraph ToolkitAssets.DeliveryCandidate_lifecycle["\`候选生命周期\`"]
      subgraph ToolkitAssets.DeliveryCandidate_lifecycle.Tasks["\`生成任务与候选选择\`"]
        ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Scheduler@{ shape: rectangle, label: "生成调度" }
        ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Review@{ shape: rectangle, label: "选定候选的只读操作" }
        ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Confirmation@{ shape: rectangle, label: "候选确认与保留" }
        ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Contracts@{ shape: rectangle, label: "任务与候选合同" }
        ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files@{ shape: rectangle, label: "候选文件组保管" }
      end
      subgraph ToolkitAssets.DeliveryCandidate_lifecycle.Candidates["\`工程外字节暂存\`"]
        ToolkitAssets.DeliveryCandidate_lifecycle.Candidates.Storage@{ shape: rectangle, label: "暂存标识与独立字节流" }
      end
    end
  end
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    subgraph ToolkitWorkspace.Host["\`Host 调度\`"]
      ToolkitWorkspace.Host.CompositionLogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
    end
    subgraph ToolkitWorkspace.Delivery["\`工作区交付\`"]
      subgraph ToolkitWorkspace.Delivery.AuthoringEditing["\`编辑业务\`"]
        ToolkitWorkspace.Delivery.AuthoringEditing.Asset_import@{ shape: rectangle, label: "工程资产导入准备" }
      end
      ToolkitWorkspace.Delivery.AuthoringChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
    end
    subgraph ToolkitWorkspace.State["\`工程状态\`"]
      ToolkitWorkspace.State.EntitiesServiceTransaction@{ shape: rectangle, label: "提交与实际重读" }
    end
  end
  Runninghub@{ shape: rectangle, label: "RunningHub 原生 ComfyUI" }
  Comfy_cloud@{ shape: rectangle, label: "官方 Comfy Cloud" }
  ResourcesAsset_workflows@{ shape: rectangle, label: "资产工作流与模板资源" }
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Scheduler -. "\`登记独立的任务和候选事实\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Contracts
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Confirmation -. "\`按候选标识协调消费及关联工程提交\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Contracts
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Review -. "\`选择已校验候选\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Contracts
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Scheduler -. "\`登记已校验的完整文件组\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Confirmation -. "\`读入实际字节并统一退出保管\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Review -. "\`读取已登记候选成员\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files
  ToolkitAssets.RemoteGeneration.Workflows -. "\`核对能力角色与候选合同\`" .-> ToolkitAssets.RemoteGeneration.Capabilities
  ToolkitAssets.RemoteGeneration.Entry -. "\`组装并验证候选成员\`" .-> ToolkitAssets.RemoteGeneration.Capabilities
  ToolkitAssets.RemoteGeneration.Entry -. "\`选择并绑定已验证的具体工作流\`" .-> ToolkitAssets.RemoteGeneration.Workflows
  ToolkitAssets.RemoteGeneration.Entry -. "\`交付原生执行输入并接收远端输出\`" .-> ToolkitAssets.RemoteGeneration.Transport
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Scheduler -. "\`交付选定模板与纹理，核对单张成品 PNG\`" .-> ToolkitAssets.DeliveryImage_processing.ProcessingInspection
  ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Staged_files -. "\`以暂存标识访问字节\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Candidates.Storage
  ToolkitWorkspace.Host.CompositionLogicAsset_commands -. "\`委托确认并提供唯一工程提交能力\`" .-> ToolkitAssets.DeliveryCandidate_lifecycle.Tasks.Confirmation
  ToolkitWorkspace.Host.CompositionLogicAsset_commands -. "\`把资产服务交付的导入意图接入共享提交\`" .-> ToolkitWorkspace.Delivery.AuthoringEditing.Asset_import
  ToolkitWorkspace.Delivery.AuthoringEditing.Asset_import -. "\`复用实体提交、重读及工程恢复\`" .-> ToolkitWorkspace.State.EntitiesServiceTransaction
  ToolkitWorkspace.Delivery.AuthoringEditing.Asset_import -. "\`由工程主体基准和候选几何计算独立底图\`" .-> ToolkitWorkspace.Delivery.AuthoringChange_plan
  ToolkitAssets.RemoteGeneration.Capabilities -. "\`读取选定模板的底图、遮罩与几何\`" .-> ResourcesAsset_workflows
  ToolkitAssets.RemoteGeneration.Transport -. "\`原生代理上传、prompt、history、view 与公开模型事实\`" .-> Runninghub
  ToolkitAssets.RemoteGeneration.Transport -. "\`Comfy API v2 的 assets、jobs 与任务级取消\`" .-> Comfy_cloud
`;case`asset_generation_flow`:return'---\ntitle: "07c · 生成、校验与候选交付"\n---\ngraph LR\n  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }\n  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler@{ shape: rectangle, label: "生成调度" }\n  ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage@{ shape: rectangle, label: "暂存标识与独立字节流" }\n  ToolkitAssetsRemoteGenerationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }\n  ToolkitAssetsRemoteGenerationWorkflows@{ shape: rectangle, label: "生产工作流绑定" }\n  ToolkitAssetsRemoteGenerationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }\n  ToolkitAssetsRemoteGenerationCapabilities@{ shape: rectangle, label: "能力输入与候选分组" }\n  ToolkitAssetsDeliveryImage_processingProcessingInspection@{ shape: rectangle, label: "确定性合成与内容校验" }\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files@{ shape: rectangle, label: "候选文件组保管" }\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts@{ shape: rectangle, label: "任务与候选合同" }\n  McpLogic -. "`具名请求、输入角色与本次质量要求`" .-> ToolkitWorkspaceHostCompositionLogic\n  ToolkitWorkspaceHostCompositionLogic -. "`提交给工作区任务`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "`接管请求输入流`" .-> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "`接受后立即返回 taskId`" .-> ToolkitWorkspaceHostCompositionLogic\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "`取得执行许可后交付工作区持有的输入`" .-> ToolkitAssetsRemoteGenerationEntry\n  ToolkitAssetsRemoteGenerationEntry -. "`匹配能力、输入角色及模型节点`" .-> ToolkitAssetsRemoteGenerationWorkflows\n  ToolkitAssetsRemoteGenerationWorkflows -. "`原生 graph、上传描述、输出映射`" .-> ToolkitAssetsRemoteGenerationEntry\n  ToolkitAssetsRemoteGenerationEntry -. "`执行具体 graph`" .-> ToolkitAssetsRemoteGenerationTransport\n  ToolkitAssetsRemoteGenerationTransport -. "`由选定提供者返回远端任务标识、执行事实与具名输出字节流`" .-> ToolkitAssetsRemoteGenerationEntry\n  ToolkitAssetsRemoteGenerationEntry -. "`按能力核对输出角色完整性`" .-> ToolkitAssetsRemoteGenerationCapabilities\n  ToolkitAssetsRemoteGenerationEntry -. "`具名待处理产物、能力参数和远端执行事实`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "`提供具名产物读取流、角色与要求`" .-> ToolkitAssetsDeliveryImage_processingProcessingInspection\n  ToolkitAssetsDeliveryImage_processingProcessingInspection -. "`实测校验结果`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "`暂存已校验的完整文件组`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files -. "`登记逐成员的实际字节`" .-> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage\n  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "`全批通过后登记候选标识及成员`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts\n  ToolkitWorkspaceHostCompositionLogic -. "`按 taskId 查询实际状态或已登记候选`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler\n  ToolkitWorkspaceHostCompositionLogic -. "`候选清单及已校验图片内容`" .-> McpLogic\n';case`asset_confirmation_flow`:return`---
title: "07d · 明确确认与统一工程写入"
---
graph LR
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitWorkspaceHostCompositionLogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitWorkspaceDeliveryAuthoringEditingAsset_import@{ shape: rectangle, label: "工程资产导入准备" }
  ToolkitWorkspaceStateEntitiesServiceTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  McpLogic -. "\`候选标识、目标工程相对路径及写入意图\`" .-> ToolkitWorkspaceHostCompositionLogicAsset_commands
  ToolkitWorkspaceHostCompositionLogicAsset_commands -. "\`受理确认并提供工作区提交入口\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
  ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation -. "\`固定候选文件与导入意图，经注入的提交入口准备统一 EntityChange\`" .-> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import
  ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -. "\`复核基准、写入和实际重读\`" .-> ToolkitWorkspaceStateEntitiesServiceTransaction
  ToolkitWorkspaceStateEntitiesServiceTransaction -. "\`通过提交入口交付提交标识、写入事实及实际重读结果\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
  ToolkitWorkspaceHostCompositionLogicAsset_commands -. "\`用同次成功重读的变化刷新视图\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation -. "\`成功后结清候选并交付入库 GUID 与编辑结果\`" .-> ToolkitWorkspaceHostCompositionLogicAsset_commands
  ToolkitWorkspaceHostCompositionLogicAsset_commands -. "\`交付实际 GUID、资源相对路径与阶段结果\`" .-> McpLogic
`;case`asset_cancel_flow`:return`---
title: "07e · 取消与候选释放"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAssetsRemoteGenerationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files@{ shape: rectangle, label: "候选文件组保管" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage@{ shape: rectangle, label: "暂存标识与独立字节流" }
  ToolkitWorkspaceHostCompositionLogic -. "\`显式取消生成，或关闭 Host Scope\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`停止本地执行，返回已核实的远端停止事实\`" .-> ToolkitAssetsRemoteGenerationTransport
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`释放未交付产物\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
  ToolkitWorkspaceHostCompositionLogic -. "\`明确丢弃候选\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
  ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation -. "\`等待已受理的收尾后移交释放权\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
  ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files -. "\`释放批次成员\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleCandidatesStorage
`;case`asset_review_flow`:return`---
title: "07f · 读取同一候选进行切片或评阅"
---
graph LR
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview@{ shape: rectangle, label: "选定候选的只读操作" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files@{ shape: rectangle, label: "候选文件组保管" }
  ToolkitAssetsDeliveryImage_processingProcessingSlice@{ shape: rectangle, label: "Canvas 九宫格预览" }
  ToolkitCanvasRenderEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }
  ToolkitAssetsRemoteGenerationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  McpLogic -. "\`候选标识、预览主体尺寸或评阅指令\`" .-> ToolkitWorkspaceHostCompositionLogic
  ToolkitWorkspaceHostCompositionLogic -. "\`读取已校验的选定候选\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksReview
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -. "\`打开本次操作独立字节流\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -. "\`用候选内原生向量、源主体及目标主体尺寸得到 PNG\`" .-> ToolkitAssetsDeliveryImage_processingProcessingSlice
  ToolkitAssetsDeliveryImage_processingProcessingSlice -. "\`渲染绑定候选图片的 CanvasDocument\`" .-> ToolkitCanvasRenderEntry
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -. "\`按明确工作流请求独立的视觉评阅\`" .-> ToolkitAssetsRemoteGenerationEntry
  ToolkitWorkspaceHostCompositionLogic -. "\`返回预览 PNG 或评阅意见，供后续明确选择\`" .-> McpLogic
`;case`asset_reconciliation_flow`:return`---
title: "07g · 工程写入后的重读恢复"
---
graph LR
  ToolkitWorkspaceStateEntitiesServiceTransaction@{ shape: rectangle, label: "提交与实际重读" }
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  ToolkitWorkspaceHostCompositionLogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitWorkspaceHostCompositionLogicRefresh@{ shape: rectangle, label: "唯一文件变化主动调度" }
  ToolkitWorkspaceStateEntitiesServiceRefresh@{ shape: rectangle, label: "显式重读与基准交付" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceStateEntitiesServiceTransaction -. "\`交付写入事实、重读错误和提交标识\`" .-> ToolkitWorkspaceHostCompositionLogicAsset_commands
  ToolkitWorkspaceHostCompositionLogicAsset_commands -. "\`保存提交标识及待恢复回执，保留候选\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
  ToolkitWorkspaceHostCompositionLogicRefresh -. "\`实际文件事件或共享工作区重新读取\`" .-> ToolkitWorkspaceStateEntitiesServiceRefresh
  ToolkitWorkspaceStateEntitiesServiceRefresh -. "\`以重建后的实际文件核对待恢复提交\`" .-> ToolkitWorkspaceStateEntitiesServiceTransaction
  ToolkitWorkspaceStateEntitiesServiceTransaction -. "\`交付实际变更、资源身份或冲突\`" .-> ToolkitWorkspaceHostCompositionLogicRefresh
  ToolkitWorkspaceHostCompositionLogicRefresh -. "\`刷新实际变化，单独交付刷新错误\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitWorkspaceHostCompositionLogicAsset_commands -. "\`按提交标识交付核对结论，归还可用性或消费候选\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
  McpLogic -. "\`读取已记录的候选和提交结果\`" .-> ToolkitWorkspaceHostCompositionLogicAsset_commands
`;case`asset_implementation_order`:return`---
title: "07h · 实施与验收顺序"
---
graph LR
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAssetsDeliveryImage_processingProcessingInspection@{ shape: rectangle, label: "确定性合成与内容校验" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview@{ shape: rectangle, label: "选定候选的只读操作" }
  ToolkitAssetsDeliveryImage_processingProcessingSlice@{ shape: rectangle, label: "Canvas 九宫格预览" }
  ToolkitWorkspaceHostCompositionLogicAsset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  ToolkitWorkspaceStateEntitiesServiceTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitAssetsRemoteGenerationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAssetsRemoteGenerationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  ToolkitAssetsRemoteGenerationCapabilities@{ shape: rectangle, label: "能力输入与候选分组" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`1a · 用固定纹理和含不对称角饰及留白的模板验证合成、alpha、外扩及保护区\`" .-> ToolkitAssetsDeliveryImage_processingProcessingInspection
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -. "\`1b · 用同一候选验证多尺寸下的四角、边带、中心、接缝以及越出主体的像素\`" .-> ToolkitAssetsDeliveryImage_processingProcessingSlice
  ToolkitWorkspaceHostCompositionLogicAsset_commands -. "\`1c · 在实际 Canvas 验证主体几何、底图偏移、GUID、切片向量、按钮交互和重复写入拒绝\`" .-> ToolkitWorkspaceStateEntitiesServiceTransaction
  ToolkitAssetsRemoteGenerationEntry -. "\`2a · 任一提供者可先交付真实中心纹理。按工作流版本验收实际节点、模型和多次生成样例\`" .-> ToolkitAssetsRemoteGenerationTransport
  ToolkitWorkspaceHostCompositionLogicAsset_commands -. "\`2b · 用远端纹理复跑生成到 Canvas 引用，验收四并发、取消事实和释放。按已验证能力注册 MCP，复用现有 Node.js 交付\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`3 · 用背景、图标及 Spine 文件组验收各自产物、校验和工程引用，接入已验证的视觉评阅\`" .-> ToolkitAssetsRemoteGenerationCapabilities
`;case`asset_runninghub_execution`:return`---
title: "07i · RunningHub 原生代理执行"
---
graph LR
  ToolkitAssetsRemoteGenerationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAssetsRemoteGenerationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  Runninghub@{ shape: rectangle, label: "RunningHub 原生 ComfyUI" }
  ToolkitAssetsRemoteGenerationEntry -. "\`显式选择 RunningHub 和对应已验证的 API graph\`" .-> ToolkitAssetsRemoteGenerationTransport
  ToolkitAssetsRemoteGenerationTransport -. "\`upload/image → prompt → history → view\`" .-> Runninghub
  Runninghub -. "\`promptId、执行事实与具名节点输出\`" .-> ToolkitAssetsRemoteGenerationTransport
`;case`asset_comfy_cloud_execution`:return`---
title: "07j · 官方 Comfy Cloud 执行"
---
graph LR
  ToolkitAssetsRemoteGenerationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAssetsRemoteGenerationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  Comfy_cloud@{ shape: rectangle, label: "官方 Comfy Cloud" }
  ToolkitAssetsRemoteGenerationEntry -. "\`显式选择 Comfy Cloud 和对应已验证的 API graph\`" .-> ToolkitAssetsRemoteGenerationTransport
  ToolkitAssetsRemoteGenerationTransport -. "\`上传 assets、提交 jobs、按 job ID 查询并下载输出\`" .-> Comfy_cloud
  Comfy_cloud -. "\`job ID、实际状态、具名输出与内容链接\`" .-> ToolkitAssetsRemoteGenerationTransport
`;case`asset_nine_slice_flow`:return`---
title: "07k · 九宫格生成到 Canvas 引用"
---
graph LR
  subgraph ToolkitWorkspaceHostCompositionLogic["\`Host 组合根与受控入口\`"]
    ToolkitWorkspaceHostCompositionLogic.Asset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  end
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAssetsRemoteGenerationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitAssetsRemoteGenerationCapabilities@{ shape: rectangle, label: "能力输入与候选分组" }
  ResourcesAsset_workflows@{ shape: rectangle, label: "资产工作流与模板资源" }
  ToolkitAssetsRemoteGenerationTransport@{ shape: rectangle, label: "Comfy 提供者执行边界" }
  ToolkitAssetsDeliveryImage_processingProcessingInspection@{ shape: rectangle, label: "确定性合成与内容校验" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files@{ shape: rectangle, label: "候选文件组保管" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts@{ shape: rectangle, label: "任务与候选合同" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview@{ shape: rectangle, label: "选定候选的只读操作" }
  ToolkitAssetsDeliveryImage_processingProcessingSlice@{ shape: rectangle, label: "Canvas 九宫格预览" }
  ToolkitAssetsDeliveryImage_processingGeometry@{ shape: rectangle, label: "九宫格放置几何" }
  ToolkitCanvasRenderEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation@{ shape: rectangle, label: "候选确认与保留" }
  ToolkitWorkspaceDeliveryAuthoringEditingAsset_import@{ shape: rectangle, label: "工程资产导入准备" }
  ToolkitWorkspaceDeliveryAuthoringChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  ToolkitWorkspaceStateEntitiesServiceTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitWorkspaceHostCompositionLogic -. "\`UI 贴图请求：模板版本和纹理描述\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`按显式提供者生成\`" .-> ToolkitAssetsRemoteGenerationEntry
  ToolkitAssetsRemoteGenerationEntry -. "\`取得模板、纹理规格与切片定义\`" .-> ToolkitAssetsRemoteGenerationCapabilities
  ToolkitAssetsRemoteGenerationCapabilities -. "\`读取底图、遮罩、源主体和源矩形\`" .-> ResourcesAsset_workflows
  ToolkitAssetsRemoteGenerationEntry -. "\`执行选定提供者上验证过的纹理工作流\`" .-> ToolkitAssetsRemoteGenerationTransport
  ToolkitAssetsRemoteGenerationEntry -. "\`模板、切片定义和具名纹理\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`用 CanvasKit 将纹理合成进中心区域\`" .-> ToolkitAssetsDeliveryImage_processingProcessingInspection
  ToolkitAssetsDeliveryImage_processingProcessingInspection -. "\`单张成品 PNG\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`暂存成品 PNG\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksStaged_files
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`验证成品像素、alpha 与切片几何\`" .-> ToolkitAssetsDeliveryImage_processingProcessingInspection
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`按候选身份固定成品、切片定义及源主体\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts
  ToolkitWorkspaceHostCompositionLogic -. "\`预览同一候选在给定主体尺寸的效果\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksReview
  ToolkitAssetsDeliveryCandidate_lifecycleTasksReview -. "\`交付候选 PNG、切片定义及目标主体\`" .-> ToolkitAssetsDeliveryImage_processingProcessingSlice
  ToolkitAssetsDeliveryImage_processingProcessingSlice -. "\`按主体与四侧外扩量得到独立底图矩形\`" .-> ToolkitAssetsDeliveryImage_processingGeometry
  ToolkitAssetsDeliveryImage_processingProcessingSlice -. "\`按主体与扩展底图装配 CanvasDocument，输出 PNG\`" .-> ToolkitCanvasRenderEntry
  ToolkitWorkspaceHostCompositionLogic.Asset_commands -. "\`明确确认并取得成品、切片定义及源主体\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksConfirmation
  ToolkitWorkspaceHostCompositionLogic.Asset_commands -. "\`交付资产和明确 Canvas 写入意图\`" .-> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import
  ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -. "\`以实际草图主体为基准求同一底图矩形\`" .-> ToolkitWorkspaceDeliveryAuthoringChange_plan
  ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -. "\`持久化扩展底图与资源引用，保留原主体几何\`" .-> ToolkitWorkspaceStateEntitiesServiceTransaction
  ToolkitWorkspaceStateEntitiesServiceTransaction -. "\`重读并交付实际 GUID 与提交回执\`" .-> ToolkitWorkspaceHostCompositionLogic.Asset_commands
`;case`ui_asset_reuse_flow`:return`---
title: "07l · 同风格素材复用与缺项生成"
---
graph LR
  subgraph ToolkitWorkspaceHostCompositionLogic["\`Host 组合根与受控入口\`"]
    ToolkitWorkspaceHostCompositionLogic.Asset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
  end
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler@{ shape: rectangle, label: "生成调度" }
  ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts@{ shape: rectangle, label: "任务与候选合同" }
  ToolkitAssetsRemoteGenerationEntry@{ shape: rectangle, label: "生成与评阅调用入口" }
  ToolkitWorkspaceDeliveryAuthoringEditingAsset_import@{ shape: rectangle, label: "工程资产导入准备" }
  ToolkitWorkspaceStateEntitiesServiceTransaction@{ shape: rectangle, label: "提交与实际重读" }
  ToolkitWorkspaceHostCompositionLogic -. "\`传入 Canvas 组件需求及风格版本\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`按风格、类型、语义角色及尺寸匹配实际工程资源\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksContracts
  ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler -. "\`同批次归并相容角色，只生成缺项\`" .-> ToolkitAssetsRemoteGenerationEntry
  ToolkitAssetsRemoteGenerationEntry -. "\`返回同一风格约束下的九宫格或静态图标\`" .-> ToolkitAssetsDeliveryCandidate_lifecycleTasksScheduler
  ToolkitWorkspaceHostCompositionLogic.Asset_commands -. "\`按目标布局复用现有 GUID 或确认新候选\`" .-> ToolkitWorkspaceDeliveryAuthoringEditingAsset_import
  ToolkitWorkspaceDeliveryAuthoringEditingAsset_import -. "\`将同一资源引用应用到各组件，保留主体布局\`" .-> ToolkitWorkspaceStateEntitiesServiceTransaction
`;case`canvas_modules`:return`---
title: "Canvas · 文档、转换与绘制"
---
graph TB
  subgraph Toolkit["\`Context Quill\`"]
    subgraph Toolkit.Workspace["\`工作区运行\`"]
      subgraph Toolkit.Workspace.DeliveryPresentation["\`视图与语言呈现\`"]
        Toolkit.Workspace.DeliveryPresentation.Tsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
        Toolkit.Workspace.DeliveryPresentation.Canvas@{ shape: rectangle, label: "Canvas 与 TSX 片段双向转换" }
      end
      subgraph Toolkit.Workspace.DeliveryInspection["\`诊断与预览\`"]
        Toolkit.Workspace.DeliveryInspection.Preview@{ shape: rectangle, label: "Canvas 预览业务" }
      end
    end
    subgraph Toolkit.Canvas["\`Canvas\`"]
      Toolkit.Canvas.Render@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
      subgraph Toolkit.Canvas.Formats["\`Canvas 四向转换\`"]
        Toolkit.Canvas.Formats.Logic@{ shape: rectangle, label: "四向格式转换" }
      end
    end
  end
  subgraph Preview["\`公开产品预览\`"]
    Preview.Assets@{ shape: rectangle, label: "Canvas 展示资源准备" }
  end
  Toolkit.Workspace.DeliveryPresentation.Canvas -. "\`复用纯格式转换\`" .-> Toolkit.Canvas.Formats.Logic
  Toolkit.Workspace.DeliveryPresentation.Tsx -. "\`共享同代节点转换和 TSX 片段\`" .-> Toolkit.Workspace.DeliveryPresentation.Canvas
  Toolkit.Workspace.DeliveryInspection.Preview -. "\`复用文档与引用提取\`" .-> Toolkit.Canvas.Formats.Logic
  Toolkit.Workspace.DeliveryInspection.Preview -. "\`复用唯一渲染引擎\`" .-> Toolkit.Canvas.Render
  Toolkit.Canvas.Render -. "\`复用唯一 Canvas 文档与节点合同\`" .-> Toolkit.Canvas.Formats.Logic
  Preview.Assets -.-> Toolkit.Canvas.Formats.Logic
  Preview.Assets -. "\`复用固定字体与 CPU 初始化\`" .-> Toolkit.Workspace.DeliveryInspection.Preview
  Preview.Assets -. "\`显式构建命令生成静态 PNG\`" .-> Toolkit.Canvas.Render
`;case`canvas_render`:return'---\ntitle: "Canvas CPU 渲染引擎"\n---\ngraph TB\n  ToolkitCanvasRenderEntry@{ shape: rectangle, label: "Host 的 PNG 输出" }\n  ToolkitCanvasRenderState@{ shape: rectangle, label: "渲染会话与资源结算" }\n  ToolkitCanvasRenderNodes@{ shape: rectangle, label: "节点能力调度" }\n  ToolkitCanvasRenderRaster@{ shape: rectangle, label: "CPU 光栅化与 PNG 编码" }\n  ToolkitCanvasRenderFeatures@{ shape: rectangle, label: "节点绘制特性" }\n  ToolkitCanvasRenderImages@{ shape: rectangle, label: "图片合成" }\n  ToolkitCanvasRenderLayout@{ shape: rectangle, label: "确定性布局计算" }\n  ToolkitCanvasRenderDom_schema@{ shape: rectangle, label: "文档输入校验" }\n  ToolkitCanvasRenderFields@{ shape: rectangle, label: "特性有效值" }\n  ToolkitCanvasRenderValues@{ shape: rectangle, label: "富文本解析" }\n  ToolkitCanvasRenderSchema@{ shape: rectangle, label: "结构化节点 Schema" }\n  ToolkitCanvasRenderContracts@{ shape: rectangle, label: "CanvasDocument 与渲染合同" }\n  ToolkitCanvasRenderSchema -. "`文档节点类型`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderNodes -. "`仅使用同次绘制的能力合同`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderFields -. "`消费节点类型白名单`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderImages -. "`通过同一绘制合同解析资源`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderValues -. "`产生具名文本段`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderLayout -. "`交付唯一布局结果`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderRaster -. "`像素与 PNG 结果`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderState -. "`会话与资源状态`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderEntry -. "`唯一入口输入输出`" .-> ToolkitCanvasRenderContracts\n  ToolkitCanvasRenderDom_schema -. "`提取节点专属字段`" .-> ToolkitCanvasRenderSchema\n  ToolkitCanvasRenderFields -. "`消费唯一节点 Schema`" .-> ToolkitCanvasRenderSchema\n  ToolkitCanvasRenderLayout -. "`消费同次校验后的节点字段与身份`" .-> ToolkitCanvasRenderDom_schema\n  ToolkitCanvasRenderState -. "`文档校验`" .-> ToolkitCanvasRenderDom_schema\n  ToolkitCanvasRenderNodes -. "`消费确定布局节点`" .-> ToolkitCanvasRenderLayout\n  ToolkitCanvasRenderNodes -. "`递归顺序由调度拥有，节点投影由特性拥有`" .-> ToolkitCanvasRenderFeatures\n  ToolkitCanvasRenderState -. "`能力调度`" .-> ToolkitCanvasRenderNodes\n  ToolkitCanvasRenderLayout -. "`持有节点有效值的唯一布局结果`" .-> ToolkitCanvasRenderFields\n  ToolkitCanvasRenderImages -. "`消费同一布局结果`" .-> ToolkitCanvasRenderLayout\n  ToolkitCanvasRenderFeatures -. "`复用节点投影输入和同次会话合同`" .-> ToolkitCanvasRenderImages\n  ToolkitCanvasRenderLayout -. "`持有解析后的同次文本段`" .-> ToolkitCanvasRenderValues\n  ToolkitCanvasRenderState -. "`布局阶段`" .-> ToolkitCanvasRenderLayout\n  ToolkitCanvasRenderState -. "`会话拥有独占软件 surface`" .-> ToolkitCanvasRenderRaster\n  ToolkitCanvasRenderEntry -. "`内存软件 surface`" .-> ToolkitCanvasRenderRaster\n  ToolkitCanvasRenderEntry -. "`独占会话与资源结算`" .-> ToolkitCanvasRenderState\n';case`foundation_modules`:return`---
title: "基础能力 · 文本、语法和错误"
---
graph TB
  subgraph ToolkitProject["\`工程格式纯计算模块\`"]
    ToolkitProject.Logic@{ shape: rectangle, label: "工程设置、路径、GUID 与权威逻辑实体" }
  end
  subgraph ToolkitScript["\`脚本\`"]
    ToolkitScript.LanguageFormatThird@{ shape: rectangle, label: "第四、五阶段：标准 TS AST 与官方打印" }
  end
  subgraph ToolkitCanvas["\`Canvas\`"]
    ToolkitCanvas.FormatsLogic@{ shape: rectangle, label: "四向格式转换" }
  end
  subgraph ToolkitFoundation["\`基础能力\`"]
    ToolkitFoundation.Text@{ shape: rectangle, label: "统一文本文件策略" }
    ToolkitFoundation.Hjson@{ shape: rectangle, label: "统一 Hjson 语法与写出" }
    ToolkitFoundation.Typescript@{ shape: rectangle, label: "独立 TypeScript 语法诊断" }
    ToolkitFoundation.Failures@{ shape: rectangle, label: "结构化异常" }
  end
  ToolkitFoundation.Text -.-> ToolkitFoundation.Failures
  ToolkitProject.Logic -.-> ToolkitFoundation.Failures
  ToolkitProject.Logic -. "\`文件引用提供指定 BOM 策略的只读正文\`" .-> ToolkitFoundation.Text
  ToolkitProject.Logic -. "\`读取工程 Hjson\`" .-> ToolkitFoundation.Hjson
  ToolkitScript.LanguageFormatThird -.-> ToolkitFoundation.Failures
  ToolkitScript.LanguageFormatThird -. "\`定稿官方打印结果和定位文件尾\`" .-> ToolkitFoundation.Text
  ToolkitScript.LanguageFormatThird -.-> ToolkitFoundation.Typescript
  ToolkitProject.Logic -. "\`图片切片数值合同\`" .-> ToolkitCanvas.FormatsLogic
  ToolkitCanvas.FormatsLogic -.-> ToolkitFoundation.Failures
  ToolkitCanvas.FormatsLogic -. "\`读写内联 Canvas 树\`" .-> ToolkitFoundation.Hjson
  ToolkitCanvas.FormatsLogic -.-> ToolkitFoundation.Typescript
`;case`project_modules`:return`---
title: "工程格式 · 路径、标识和载体"
---
graph TB
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    ToolkitWorkspace.StateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  end
  subgraph ToolkitScript["\`脚本\`"]
    ToolkitScript.Semantic@{ shape: rectangle, label: "语义装配" }
    subgraph ToolkitScript.Analysis["\`纯符号表与调用图\`"]
      ToolkitScript.Analysis.Logic@{ shape: rectangle, label: "纯分析计算" }
    end
  end
  subgraph ToolkitProject["\`工程格式纯计算模块\`"]
    ToolkitProject.Logic@{ shape: rectangle, label: "工程设置、路径、GUID 与权威逻辑实体" }
  end
  ToolkitWorkspace.StateEntitiesService -.-> ToolkitProject.Logic
  ToolkitWorkspace.StateEntitiesService -. "\`使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档\`" .-> ToolkitScript.Semantic
  ToolkitScript.Semantic -. "\`工程逻辑快照合同\`" .-> ToolkitProject.Logic
  ToolkitScript.Semantic -. "\`符号表与调用图\`" .-> ToolkitScript.Analysis.Logic
  ToolkitScript.Analysis.Logic -.-> ToolkitProject.Logic
`;case`bescript_first_layer`:return`---
title: "第一层：BEScript 文本与局部 AST"
---
graph TB
  subgraph ToolkitScriptLanguageFormat["\`脚本格式与三层转换\`"]
    ToolkitScriptLanguageFormat.First@{ shape: rectangle, label: "BEScript 文本与局部 AST 转换" }
    ToolkitScriptLanguageFormat.Local_ast@{ shape: rectangle, label: "局部 AST" }
    ToolkitScriptLanguageFormat.Code_file@{ shape: rectangle, label: ".code 文件" }
    ToolkitScriptLanguageFormat.Vocabulary@{ shape: rectangle, label: "类型与转义" }
  end
  SpecificationsBescript@{ shape: rectangle, label: "BEScript 内部格式" }
  ToolkitScriptLanguageFormat.First -.-> ToolkitScriptLanguageFormat.Code_file
  ToolkitScriptLanguageFormat.First -.-> ToolkitScriptLanguageFormat.Vocabulary
  ToolkitScriptLanguageFormat.Code_file -.-> ToolkitScriptLanguageFormat.Vocabulary
  ToolkitScriptLanguageFormat.First -.-> ToolkitScriptLanguageFormat.Local_ast
  ToolkitScriptLanguageFormat.Local_ast -.-> ToolkitScriptLanguageFormat.Code_file
  ToolkitScriptLanguageFormat.Local_ast -.-> ToolkitScriptLanguageFormat.Vocabulary
  ToolkitScriptLanguageFormat.First -.-> SpecificationsBescript
  ToolkitScriptLanguageFormat.Code_file -.-> SpecificationsBescript
  ToolkitScriptLanguageFormat.Vocabulary -.-> SpecificationsBescript
  ToolkitScriptLanguageFormat.Local_ast -.-> SpecificationsBescript
`;case`bescript_second_layer`:return`---
title: "第二层：零件 Context 与官方 TS AST 的转换边界"
---
graph TB
  subgraph ToolkitScriptLanguageFormat["\`脚本格式与三层转换\`"]
    ToolkitScriptLanguageFormat.Second@{ shape: rectangle, label: "第三阶段：Context 与扩展 TS AST" }
    ToolkitScriptLanguageFormat.Device_context@{ shape: rectangle, label: "全局变量、零件元数据与零件上下文" }
    ToolkitScriptLanguageFormat.Local_ast@{ shape: rectangle, label: "局部 AST" }
  end
  ToolkitProjectTests@{ shape: rectangle, label: "工程格式测试" }
  ToolkitProjectLogic@{ shape: rectangle, label: "工程设置、路径、GUID 与权威逻辑实体" }
  SpecificationsBescript@{ shape: rectangle, label: "BEScript 内部格式" }
  ToolkitCanvasFormatsLogic@{ shape: rectangle, label: "四向格式转换" }
  ToolkitScriptLanguageFormat.Second -.-> ToolkitScriptLanguageFormat.Local_ast
  ToolkitScriptLanguageFormat.Second -.-> ToolkitScriptLanguageFormat.Device_context
  ToolkitScriptLanguageFormat.Device_context -.-> ToolkitScriptLanguageFormat.Local_ast
  ToolkitScriptLanguageFormat.Second -.-> ToolkitCanvasFormatsLogic
  ToolkitScriptLanguageFormat.Local_ast -. "\`共享内联文本标记\`" .-> ToolkitCanvasFormatsLogic
  ToolkitScriptLanguageFormat.Second -.-> ToolkitProjectLogic
  ToolkitScriptLanguageFormat.Local_ast -.-> ToolkitProjectLogic
  ToolkitScriptLanguageFormat.Device_context -.-> ToolkitProjectLogic
  ToolkitProjectLogic -. "\`图片切片数值合同\`" .-> ToolkitCanvasFormatsLogic
  ToolkitProjectTests -.-> ToolkitProjectLogic
  ToolkitScriptLanguageFormat.Second -.-> SpecificationsBescript
  ToolkitScriptLanguageFormat.Local_ast -.-> SpecificationsBescript
  ToolkitScriptLanguageFormat.Device_context -.-> SpecificationsBescript
`;case`bescript_third_layer`:return`---
title: "第三层：官方 TS 解析打印与 TS 转换服务"
---
graph TB
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    subgraph ToolkitWorkspace.Host["\`Host 调度\`"]
      ToolkitWorkspace.Host.CompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
    end
    subgraph ToolkitWorkspace.Delivery["\`工作区交付\`"]
      subgraph ToolkitWorkspace.Delivery.Presentation["\`视图与语言呈现\`"]
        ToolkitWorkspace.Delivery.Presentation.Canvas@{ shape: rectangle, label: "Canvas 与 TSX 片段双向转换" }
        ToolkitWorkspace.Delivery.Presentation.Service@{ shape: rectangle, label: "第三层：视图关联与交付" }
        ToolkitWorkspace.Delivery.Presentation.Ts@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
      end
    end
  end
  subgraph ToolkitScript["\`脚本\`"]
    ToolkitScript.LanguageFormatThird@{ shape: rectangle, label: "第四、五阶段：标准 TS AST 与官方打印" }
  end
  SpecificationsBescript@{ shape: rectangle, label: "BEScript 内部格式" }
  ToolkitWorkspace.Delivery.Presentation.Ts -. "\`官方 TS 解析打印合同\`" .-> ToolkitScript.LanguageFormatThird
  ToolkitWorkspace.Host.CompositionLogic -. "\`交付同次源快照与派生纠偏路径，汇总实际发布错误\`" .-> ToolkitWorkspace.Delivery.Presentation.Service
  ToolkitWorkspace.Delivery.Presentation.Service -. "\`装配并共享零件视图生成和反向转换\`" .-> ToolkitWorkspace.Delivery.Presentation.Ts
  ToolkitScript.LanguageFormatThird -.-> SpecificationsBescript
  ToolkitWorkspace.Delivery.Presentation.Ts -.-> SpecificationsBescript
`;case`script_modules`:return`---
title: "脚本 · 格式、语义和执行"
---
graph TB
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    ToolkitWorkspace.DeliveryPresentationTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
    ToolkitWorkspace.DeliveryInspectionDiagnostics@{ shape: rectangle, label: "诊断业务" }
  end
  subgraph ToolkitScript["\`脚本\`"]
    ToolkitScript.Semantic@{ shape: rectangle, label: "语义装配" }
    ToolkitScript.Lint@{ shape: rectangle, label: "脚本静态检查纯计算" }
    subgraph ToolkitScript.Analysis["\`纯符号表与调用图\`"]
      ToolkitScript.Analysis.Logic@{ shape: rectangle, label: "纯分析计算" }
    end
    subgraph ToolkitScript.Language["\`脚本语言\`"]
      ToolkitScript.Language.Execution@{ shape: rectangle, label: "离线脚本求值与变量状态" }
      ToolkitScript.Language.Format@{ shape: rectangle, label: "脚本格式与三层转换" }
    end
  end
  ToolkitSdk_registry@{ shape: rectangle, label: "Registry SDK 模块" }
  subgraph ToolkitProject["\`工程格式纯计算模块\`"]
    ToolkitProject.Logic@{ shape: rectangle, label: "工程设置、路径、GUID 与权威逻辑实体" }
  end
  ToolkitScript.Semantic -. "\`从 Registry 静态签名装配平台语义\`" .-> ToolkitSdk_registry
  ToolkitScript.Semantic -. "\`工程逻辑快照合同\`" .-> ToolkitProject.Logic
  ToolkitScript.Semantic -. "\`符号表与调用图\`" .-> ToolkitScript.Analysis.Logic
  ToolkitScript.Analysis.Logic -.-> ToolkitProject.Logic
  ToolkitScript.Lint -. "\`确认地图动态调用的载体和零件身份\`" .-> ToolkitProject.Logic
  ToolkitScript.Lint -. "\`分析结果\`" .-> ToolkitScript.Analysis.Logic
  ToolkitScript.Semantic -. "\`[...]\`" .-> ToolkitScript.Language.Format
  ToolkitScript.Analysis.Logic -.-> ToolkitScript.Language.Format
  ToolkitScript.Lint -. "\`[...]\`" .-> ToolkitScript.Language.Format
  ToolkitScript.Language.Format -.-> ToolkitProject.Logic
  ToolkitScript.Language.Execution -. "\`mock 登记对应 Registry 的原始签名\`" .-> ToolkitSdk_registry
  ToolkitScript.Language.Execution -. "\`[...]\`" .-> ToolkitScript.Language.Format
  ToolkitWorkspace.DeliveryPresentationTs -. "\`校验视图工程相对路径\`" .-> ToolkitProject.Logic
  ToolkitWorkspace.DeliveryPresentationTs -. "\`[...]\`" .-> ToolkitScript.Language.Format
  ToolkitWorkspace.DeliveryInspectionDiagnostics -. "\`关联诊断所属零件\`" .-> ToolkitProject.Logic
  ToolkitWorkspace.DeliveryInspectionDiagnostics -. "\`读取已装配的零件上下文\`" .-> ToolkitScript.Semantic
  ToolkitWorkspace.DeliveryInspectionDiagnostics -.-> ToolkitScript.Analysis.Logic
  ToolkitWorkspace.DeliveryInspectionDiagnostics -. "\`调用纯检查，诊断状态归 Diagnostics\`" .-> ToolkitScript.Lint
  ToolkitWorkspace.DeliveryInspectionDiagnostics -. "\`[...]\`" .-> ToolkitScript.Language.Format
`;case`bescript_pipeline`:return`---
title: "脚本 · 三层转换"
---
graph LR
  ToolkitScriptLanguageFormatFirst@{ shape: rectangle, label: "BEScript 文本与局部 AST 转换" }
  ToolkitWorkspaceDeliveryPresentationTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
  ToolkitScriptLanguageFormatThird@{ shape: rectangle, label: "第四、五阶段：标准 TS AST 与官方打印" }
  ToolkitScriptLanguageFormatSecond@{ shape: rectangle, label: "第三阶段：Context 与扩展 TS AST" }
  ToolkitScriptLanguageFormatDevice_context@{ shape: rectangle, label: "全局变量、零件元数据与零件上下文" }
  ToolkitScriptLanguageFormatLocal_ast@{ shape: rectangle, label: "局部 AST" }
  ToolkitScriptLanguageFormatCode_file@{ shape: rectangle, label: ".code 文件" }
  ToolkitScriptLanguageFormatVocabulary@{ shape: rectangle, label: "类型与转义" }
  ToolkitScriptLanguageFormatCode_file -.-> ToolkitScriptLanguageFormatVocabulary
  ToolkitScriptLanguageFormatLocal_ast -.-> ToolkitScriptLanguageFormatCode_file
  ToolkitScriptLanguageFormatLocal_ast -.-> ToolkitScriptLanguageFormatVocabulary
  ToolkitScriptLanguageFormatDevice_context -.-> ToolkitScriptLanguageFormatVocabulary
  ToolkitScriptLanguageFormatDevice_context -.-> ToolkitScriptLanguageFormatLocal_ast
  ToolkitScriptLanguageFormatFirst -.-> ToolkitScriptLanguageFormatCode_file
  ToolkitScriptLanguageFormatFirst -.-> ToolkitScriptLanguageFormatVocabulary
  ToolkitScriptLanguageFormatFirst -.-> ToolkitScriptLanguageFormatLocal_ast
  ToolkitScriptLanguageFormatSecond -.-> ToolkitScriptLanguageFormatVocabulary
  ToolkitScriptLanguageFormatSecond -.-> ToolkitScriptLanguageFormatLocal_ast
  ToolkitScriptLanguageFormatSecond -.-> ToolkitScriptLanguageFormatDevice_context
  ToolkitScriptLanguageFormatThird -. "\`读取方法绑定与语句来源投影\`" .-> ToolkitScriptLanguageFormatSecond
  ToolkitWorkspaceDeliveryPresentationTs -.-> ToolkitScriptLanguageFormatDevice_context
  ToolkitWorkspaceDeliveryPresentationTs -. "\`复用纯 TS 语义映射\`" .-> ToolkitScriptLanguageFormatSecond
  ToolkitWorkspaceDeliveryPresentationTs -. "\`官方 TS 解析打印合同\`" .-> ToolkitScriptLanguageFormatThird
`;case`script_execution_modules`:return`---
title: "脚本 · 工作区离线测试"
---
graph TB
  ToolkitWorkspaceHostCompositionLogicGame_tests@{ shape: rectangle, label: "游戏脚本测试执行" }
  ToolkitScriptLanguageExecution@{ shape: rectangle, label: "离线脚本求值与变量状态" }
  subgraph ToolkitWorkspaceDelivery["\`工作区交付\`"]
    ToolkitWorkspaceDelivery.PresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  end
  subgraph ToolkitWorkspaceState["\`工程状态\`"]
    ToolkitWorkspaceState.EntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  end
  ToolkitWorkspaceDelivery.PresentationService -. "\`消费当批声明的来源，派生结果经实体入口整批交付\`" .-> ToolkitWorkspaceState.EntitiesService
`;case`sdk_registry_modules`:return`---
title: "平台签名 · Registry 到运行时"
---
graph TB
  subgraph Tools["\`自举检查工具\`"]
    Tools.Cli@{ shape: rectangle, label: "CLI 与进程边界" }
  end
  subgraph Toolkit["\`Context Quill\`"]
    subgraph Toolkit.Script["\`脚本\`"]
      Toolkit.Script.Semantic@{ shape: rectangle, label: "语义装配" }
    end
    Toolkit.Sdk_registry@{ shape: rectangle, label: "Registry SDK 模块" }
  end
  Toolkit.Script.Semantic -. "\`从 Registry 静态签名装配平台语义\`" .-> Toolkit.Sdk_registry
  Tools.Cli -. "\`读取原始签名以检查 mock 布局\`" .-> Toolkit.Sdk_registry
  Tools.Cli -. "\`校验仓库内的静态 SDK\`" .-> Toolkit.Script.Semantic
`;case`toolkit_modules`:return'---\ntitle: "Toolkit 模块与依赖方向"\n---\ngraph TB\n  ToolkitWorkspace@{ shape: rectangle, label: "工作区运行" }\n  ToolkitScript@{ shape: rectangle, label: "脚本" }\n  ToolkitAssets@{ shape: rectangle, label: "资产" }\n  ToolkitSdk_registry@{ shape: rectangle, label: "Registry SDK 模块" }\n  ToolkitProject@{ shape: rectangle, label: "工程格式纯计算模块" }\n  ToolkitCanvas@{ shape: rectangle, label: "Canvas" }\n  ToolkitFoundation@{ shape: rectangle, label: "基础能力" }\n  ToolkitWorkspace -. "`[...]`" .-> ToolkitScript\n  ToolkitWorkspace -. "`[...]`" .-> ToolkitCanvas\n  ToolkitScript -. "`[...]`" .-> ToolkitCanvas\n  ToolkitWorkspace -. "`[...]`" .-> ToolkitAssets\n  ToolkitAssets -. "`[...]`" .-> ToolkitCanvas\n  ToolkitWorkspace -. "`[...]`" .-> ToolkitProject\n  ToolkitScript -. "`[...]`" .-> ToolkitProject\n  ToolkitAssets -. "`[...]`" .-> ToolkitProject\n  ToolkitProject -. "`图片切片数值合同`" .-> ToolkitCanvas\n  ToolkitWorkspace -. "`[...]`" .-> ToolkitFoundation\n  ToolkitScript -. "`[...]`" .-> ToolkitFoundation\n  ToolkitCanvas -. "`[...]`" .-> ToolkitFoundation\n  ToolkitAssets -. "`编码和读取资产定义文件`" .-> ToolkitFoundation\n  ToolkitProject -. "`[...]`" .-> ToolkitFoundation\n  ToolkitWorkspace -. "`使用静态 SDK 类型定义构造独立样本`" .-> ToolkitSdk_registry\n  ToolkitScript -. "`[...]`" .-> ToolkitSdk_registry\n';case`runtime_support_layer`:return`---
title: "共享运行能力 · 计算与观测"
---
graph TB
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceDeliveryPresentationTsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitWorkspaceDeliveryPresentationCanvas@{ shape: rectangle, label: "Canvas 与 TSX 片段双向转换" }
  ToolkitWorkspaceComputeCompute@{ shape: rectangle, label: "工作区 CPU 计算池" }
  ToolkitWorkspaceComputePerformance@{ shape: rectangle, label: "运行时性能观测" }
  ToolkitWorkspaceHostCompositionLogic -. "\`在同一工作区 Scope 建立和销毁有界 CPU 池\`" .-> ToolkitWorkspaceComputeCompute
  ToolkitWorkspaceHostCompositionLogic -.-> ToolkitWorkspaceComputePerformance
  ToolkitWorkspaceComputeCompute -.-> ToolkitWorkspaceComputePerformance
  ToolkitWorkspaceDeliveryPresentationCanvas -. "\`提交 Canvas 格式转换与显式切片投影\`" .-> ToolkitWorkspaceComputeCompute
  ToolkitWorkspaceDeliveryPresentationTsx -. "\`共享同代节点转换和 TSX 片段\`" .-> ToolkitWorkspaceDeliveryPresentationCanvas
  ToolkitWorkspaceHostCompositionLogic -. "\`交付同次源快照与派生纠偏路径，汇总实际发布错误\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitWorkspaceDeliveryPresentationService -. "\`按资源预算并发转换和绘制，单项完成后交给派生文件发布\`" .-> ToolkitWorkspaceComputeCompute
  ToolkitWorkspaceDeliveryPresentationService -.-> ToolkitWorkspaceComputePerformance
  ToolkitWorkspaceDeliveryPresentationService -. "\`装配并共享独立 Canvas TSX 生成和反向转换\`" .-> ToolkitWorkspaceDeliveryPresentationTsx
  ToolkitWorkspaceHostCompositionLogic -. "\`Host 主动重读实体；WorkspaceServices 读取状态\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryPresentationService -. "\`消费当批声明的来源，派生结果经实体入口整批交付\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceStateEntitiesService -.-> ToolkitWorkspaceComputePerformance
`;case`change_plan`:return`---
title: "04a · 变更计划纯计算（设计）"
---
graph TB
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    ToolkitWorkspace.DeliveryAuthoringChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  end
  subgraph ToolkitScript["\`脚本\`"]
    ToolkitScript.Analysis@{ shape: rectangle, label: "纯符号表与调用图" }
    subgraph ToolkitScript.Language["\`脚本语言\`"]
      subgraph ToolkitScript.Language.Format["\`脚本格式与三层转换\`"]
        ToolkitScript.Language.Format.Device_context@{ shape: rectangle, label: "全局变量、零件元数据与零件上下文" }
        ToolkitScript.Language.Format.Local_ast@{ shape: rectangle, label: "局部 AST" }
      end
    end
  end
  subgraph ToolkitProject["\`工程格式纯计算模块\`"]
    ToolkitProject.Logic@{ shape: rectangle, label: "工程设置、路径、GUID 与权威逻辑实体" }
  end
  subgraph ToolkitCanvas["\`Canvas\`"]
    ToolkitCanvas.FormatsLogic@{ shape: rectangle, label: "四向格式转换" }
  end
  ToolkitWorkspace.DeliveryAuthoringChange_plan -. "\`复用实体快照与统一操作合同\`" .-> ToolkitProject.Logic
  ToolkitWorkspace.DeliveryAuthoringChange_plan -. "\`按语义修改变量、脚本及 Canvas 调用\`" .-> ToolkitScript.Language.Format.Local_ast
  ToolkitScript.Language.Format.Local_ast -.-> ToolkitProject.Logic
  ToolkitWorkspace.DeliveryAuthoringChange_plan -. "\`复用有序脚本清单的格式读取\`" .-> ToolkitScript.Language.Format.Device_context
  ToolkitScript.Language.Format.Device_context -.-> ToolkitProject.Logic
  ToolkitScript.Language.Format.Device_context -.-> ToolkitScript.Language.Format.Local_ast
  ToolkitWorkspace.DeliveryAuthoringChange_plan -. "\`复用 Canvas 二进制与内联转换\`" .-> ToolkitCanvas.FormatsLogic
  ToolkitProject.Logic -. "\`图片切片数值合同\`" .-> ToolkitCanvas.FormatsLogic
  ToolkitScript.Language.Format.Local_ast -. "\`共享内联文本标记\`" .-> ToolkitCanvas.FormatsLogic
  ToolkitWorkspace.DeliveryAuthoringChange_plan -. "\`只读符号表与调用图\`" .-> ToolkitScript.Analysis
  ToolkitScript.Analysis -.-> ToolkitProject.Logic
  ToolkitScript.Analysis -.-> ToolkitScript.Language.Format.Local_ast
  ToolkitScript.Analysis -.-> ToolkitScript.Language.Format.Device_context
`;case`delivery_layer`:return`---
title: "工作区交付 · 读、改、预览"
---
graph TB
  subgraph ToolkitWorkspaceDeliveryPresentation["\`视图与语言呈现\`"]
    ToolkitWorkspaceDeliveryPresentation.Language@{ shape: rectangle, label: "语言查询业务" }
    ToolkitWorkspaceDeliveryPresentation.Service@{ shape: rectangle, label: "第三层：视图关联与交付" }
    ToolkitWorkspaceDeliveryPresentation.Artifacts@{ shape: rectangle, label: "Canvas 视图产物" }
    ToolkitWorkspaceDeliveryPresentation.References@{ shape: rectangle, label: "脚本和工具参考" }
  end
  subgraph ToolkitWorkspaceDeliveryAuthoring["\`编辑与变更准备\`"]
    ToolkitWorkspaceDeliveryAuthoring.Editing@{ shape: rectangle, label: "编辑业务" }
    ToolkitWorkspaceDeliveryAuthoring.Change_plan@{ shape: rectangle, label: "变更计划纯计算" }
  end
  subgraph ToolkitWorkspaceDeliveryInspection["\`诊断与预览\`"]
    ToolkitWorkspaceDeliveryInspection.Preview@{ shape: rectangle, label: "Canvas 预览业务" }
    ToolkitWorkspaceDeliveryInspection.Diagnostics@{ shape: rectangle, label: "诊断业务" }
  end
  ToolkitWorkspaceStateEntitiesService@{ shape: disk, label: "第二层：工程实体" }
  ToolkitWorkspaceDeliveryStaticResources@{ shape: rectangle, label: "工作区静态资源服务" }
  ToolkitWorkspaceDeliveryPresentation.Service -. "\`消费当批声明的来源，派生结果经实体入口整批交付\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryPresentation.Service -.-> ToolkitWorkspaceDeliveryPresentation.Artifacts
  ToolkitWorkspaceDeliveryPresentation.Artifacts -.-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryPresentation.Service -.-> ToolkitWorkspaceDeliveryPresentation.References
  ToolkitWorkspaceDeliveryPresentation.Artifacts -.-> ToolkitWorkspaceDeliveryPresentation.References
  ToolkitWorkspaceDeliveryAuthoring.Editing -. "\`编辑候选经唯一实体入口提交\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryAuthoring.Editing -. "\`交付同次快照、分析及读取基准，取得统一实体操作\`" .-> ToolkitWorkspaceDeliveryAuthoring.Change_plan
  ToolkitWorkspaceDeliveryPresentation.Service -. "\`解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG\`" .-> ToolkitWorkspaceDeliveryInspection.Preview
  ToolkitWorkspaceDeliveryPresentation.Artifacts -.-> ToolkitWorkspaceDeliveryInspection.Preview
  ToolkitWorkspaceDeliveryInspection.Preview -. "\`预览只读实体资源\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryInspection.Preview -.-> ToolkitWorkspaceDeliveryPresentation.Service
  ToolkitWorkspaceDeliveryPresentation.Service -. "\`复用工作区固定参考正文\`" .-> ToolkitWorkspaceDeliveryStaticResources
  ToolkitWorkspaceDeliveryInspection.Diagnostics -. "\`诊断主动读取实体快照\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryInspection.Diagnostics -. "\`复用工作区静态字体与 Canvas 文字测量会话\`" .-> ToolkitWorkspaceDeliveryStaticResources
  ToolkitWorkspaceDeliveryPresentation.Language -. "\`按发布路径读取交付的 TS 视图身份、基准和坐标\`" .-> ToolkitWorkspaceDeliveryPresentation.Service
  ToolkitWorkspaceDeliveryPresentation.Language -. "\`用本次查询已校验的快照计算诊断\`" .-> ToolkitWorkspaceDeliveryInspection.Diagnostics
`;case`frontend_canvas_display`:return`---
title: "Canvas 预览从打开到关闭"
---
graph LR
  FrontendPlugin@{ shape: rectangle, label: "VS Code 宿主与工作区接入" }
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceDeliveryInspectionPreviewDisplays@{ shape: rectangle, label: "进程内展示订阅" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitCanvasRender@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  FrontendUi@{ shape: rectangle, label: "侧栏主页与调用记录页面" }
  FrontendPlugin -. "\`openPreview：源实体 ID、视口、可选旧指纹\`" .-> ToolkitWorkspaceHostCompositionLogic
  ToolkitWorkspaceHostCompositionLogic -. "\`创建工作区订阅，返回 take / close\`" .-> ToolkitWorkspaceDeliveryInspectionPreviewDisplays
  ToolkitWorkspaceDeliveryInspectionPreviewDisplays -. "\`读取具名 TSX 与来源基准\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitWorkspaceDeliveryInspectionPreviewDisplays -. "\`取得本次渲染所用的逻辑快照\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryInspectionPreviewDisplays -. "\`指纹变化时用文档、资源与字体绘制首帧\`" .-> ToolkitCanvasRender
  FrontendPlugin -. "\`take：取得首帧、节点几何与可选播放数据\`" .-> ToolkitWorkspaceDeliveryInspectionPreviewDisplays
  FrontendPlugin -. "\`交付同次快照，展示 PNG 与节点树\`" .-> FrontendUi
  FrontendUi -. "\`有播放数据时创建会话，按页面时钟绘制\`" .-> ToolkitCanvasRender
  ToolkitWorkspaceHostCompositionLogic -. "\`源或素材变化时刷新受影响的订阅\`" .-> ToolkitWorkspaceDeliveryInspectionPreviewDisplays
  FrontendPlugin -. "\`面板关闭时 close，释放订阅\`" .-> ToolkitWorkspaceDeliveryInspectionPreviewDisplays
  FrontendUi -. "\`替换或关闭页面时释放本地会话\`" .-> ToolkitCanvasRender
`;case`initial_read`:return`---
title: "打开工作区并发布第一批视图"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceStateFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitScriptSemantic@{ shape: rectangle, label: "语义装配" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceDeliveryPresentationTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
  ToolkitWorkspaceDeliveryPresentationTsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
  ToolkitWorkspaceDeliveryInspectionPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitWorkspaceHostCompositionLogic -. "\`建立监听并等待 ready；期间实际变化保持登记\`" .-> ToolkitWorkspaceStateFiles
  ToolkitWorkspaceHostCompositionLogic -. "\`首次完整装配与确定读取基准；后续批次复用同一实体服务按变化目录重读\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceStateEntitiesService -. "\`按快照装配完整 Context 与转换依据\`" .-> ToolkitScriptSemantic
  ToolkitWorkspaceHostCompositionLogic -. "\`以同次快照建立整个 temp/toolkit 区域的期望声明\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitWorkspaceDeliveryPresentationService -. "\`两种模式从同一文件代取得视图声明和来源\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryPresentationService -. "\`按声明生成零件视图\`" .-> ToolkitWorkspaceDeliveryPresentationTs
  ToolkitWorkspaceDeliveryPresentationService -. "\`按声明生成 Canvas 视图\`" .-> ToolkitWorkspaceDeliveryPresentationTsx
  ToolkitWorkspaceDeliveryPresentationService -. "\`按声明生成 Canvas 首帧 PNG\`" .-> ToolkitWorkspaceDeliveryInspectionPreview
  ToolkitWorkspaceDeliveryPresentationService -. "\`files 经同一个交付批次执行写入与删除\`" .-> ToolkitWorkspaceStateEntitiesService
`;case`diagnostics_read`:return`---
title: "02j · 主动诊断"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceDeliveryInspectionDiagnostics@{ shape: rectangle, label: "诊断业务" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitScriptAnalysisLogic@{ shape: rectangle, label: "纯分析计算" }
  ToolkitScriptLint@{ shape: rectangle, label: "脚本静态检查纯计算" }
  ToolkitWorkspaceHostCompositionLogic -. "\`inspect：明确基准与请求\`" .-> ToolkitWorkspaceDeliveryInspectionDiagnostics
  ToolkitWorkspaceDeliveryInspectionDiagnostics -. "\`主动读取确定快照\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryInspectionDiagnostics -. "\`复用同次实体读取已计算的符号与调用关系\`" .-> ToolkitScriptAnalysisLogic
  ToolkitWorkspaceDeliveryInspectionDiagnostics -. "\`按绑定执行 ScriptLint，再对同一完整图执行一次 CallGraphLint；交付具名诊断\`" .-> ToolkitScriptLint
`;case`preview_read`:return`---
title: "02k · 具名视图到进程内 PNG"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceDeliveryInspectionPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitCanvasRender@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  ToolkitWorkspaceHostCompositionLogic -. "\`读取具名 TSX 视图\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitWorkspaceHostCompositionLogic -. "\`交付结构化 Canvas 与明确渲染输入\`" .-> ToolkitWorkspaceDeliveryInspectionPreview
  ToolkitWorkspaceDeliveryInspectionPreview -. "\`按实际基准读取资源\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryInspectionPreview -. "\`进程内 CPU 渲染并返回 PNG 与诊断\`" .-> ToolkitCanvasRender
`;case`source_refresh`:return`---
title: "工程文件变化后刷新视图"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceStateFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceDeliveryPresentationTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
  ToolkitWorkspaceDeliveryPresentationTsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
  ToolkitWorkspaceDeliveryInspectionPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitWorkspaceHostCompositionLogic -. "\`take：取得精确变化路径\`" .-> ToolkitWorkspaceStateFiles
  ToolkitWorkspaceHostCompositionLogic -. "\`批次刷新：单次许可内分类、重读并取得同次完整语义基准，交付派生路径及更新删除标识\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceHostCompositionLogic -. "\`交付同次源快照、实际派生范围\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitWorkspaceDeliveryPresentationService -. "\`读取统一声明包含的来源与实际产物\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryPresentationService -. "\`按声明重算零件视图\`" .-> ToolkitWorkspaceDeliveryPresentationTs
  ToolkitWorkspaceDeliveryPresentationService -. "\`按声明重算 Canvas 视图\`" .-> ToolkitWorkspaceDeliveryPresentationTsx
  ToolkitWorkspaceDeliveryPresentationService -. "\`按声明重算 Canvas 首帧 PNG\`" .-> ToolkitWorkspaceDeliveryInspectionPreview
  ToolkitWorkspaceDeliveryPresentationService -. "\`交付整个 temp/toolkit 区域的写入和删除，完成后切换可读批次\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceHostCompositionLogic -. "\`按实际影响刷新已打开的展示；memory 仅按展示请求生成视图\`" .-> ToolkitWorkspaceDeliveryInspectionPreview
`;case`commit_refresh`:return`---
title: "编辑候选校验、提交与刷新"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceDeliveryAuthoringEditing@{ shape: rectangle, label: "编辑业务" }
  ToolkitWorkspaceDeliveryInspectionPreview@{ shape: rectangle, label: "Canvas 预览业务" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitWorkspaceStateFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceHostCompositionLogic -. "\`提交候选身份与原读取基准\`" .-> ToolkitWorkspaceDeliveryAuthoringEditing
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`调用 Host 注入的校验能力，取得 Canvas 素材读取基准\`" .-> ToolkitWorkspaceDeliveryInspectionPreview
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`commit：校验读取基准并提交内部变更\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceStateEntitiesService -. "\`实际 IO；成功或失败均重读磁盘事实\`" .-> ToolkitWorkspaceStateFiles
  ToolkitWorkspaceStateEntitiesService -. "\`交付同次实际重读结果及写入或重读错误\`" .-> ToolkitWorkspaceDeliveryAuthoringEditing
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`交付实际变化与错误；重读失败时不生成变化集合\`" .-> ToolkitWorkspaceHostCompositionLogic
  ToolkitWorkspaceHostCompositionLogic -. "\`重读成功时按实际变化刷新，包括写入失败或请求中断后的收尾\`" .-> ToolkitWorkspaceDeliveryPresentationService
`;case`refactor_prepare`:return`---
title: "02l · 快速重构意图到统一候选（设计）"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceDeliveryAuthoringEditing@{ shape: rectangle, label: "编辑业务" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitWorkspaceDeliveryAuthoringChange_plan@{ shape: rectangle, label: "变更计划纯计算" }
  ToolkitScriptAnalysisLogic@{ shape: rectangle, label: "纯分析计算" }
  ToolkitWorkspaceHostCompositionLogic -. "\`refactor：目标与原读取基准\`" .-> ToolkitWorkspaceDeliveryAuthoringEditing
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`读取目标、关联实体与完整语义基准\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`同次快照、分析与 RefactorChangePlanRequest\`" .-> ToolkitWorkspaceDeliveryAuthoringChange_plan
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`物化内部变更，按签发身份从候选及实际依赖准备语义输入，零写入\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`分析候选语义并校验受影响绑定，提交复用 commit\`" .-> ToolkitScriptAnalysisLogic
`;case`workspace_close`:return`---
title: "关闭工作区并释放资源"
---
graph LR
  ToolkitWorkspaceHostCompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  ToolkitWorkspaceDeliveryInspectionPreviewDisplays@{ shape: rectangle, label: "进程内展示订阅" }
  ToolkitWorkspaceHostCompositionInvocations@{ shape: rectangle, label: "调用记录与取消" }
  ToolkitWorkspaceDeliveryPresentationService@{ shape: rectangle, label: "第三层：视图关联与交付" }
  ToolkitWorkspaceStateEntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
  ToolkitWorkspaceStateFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitWorkspaceHostCompositionLogic -. "\`随工作区 Scope 关闭预览订阅\`" .-> ToolkitWorkspaceDeliveryInspectionPreviewDisplays
  ToolkitWorkspaceHostCompositionLogic -. "\`结束调用与取消等待\`" .-> ToolkitWorkspaceHostCompositionInvocations
  ToolkitWorkspaceHostCompositionLogic -. "\`释放派生关联与转换资源\`" .-> ToolkitWorkspaceDeliveryPresentationService
  ToolkitWorkspaceHostCompositionLogic -. "\`释放文件派生快照\`" .-> ToolkitWorkspaceStateEntitiesService
  ToolkitWorkspaceHostCompositionLogic -. "\`关闭唯一监听与 IO Scope\`" .-> ToolkitWorkspaceStateFiles
`;case`workspace_lifecycle`:return`---
title: "02b · 工作区生命周期与所有权"
---
graph TB
  subgraph ToolkitWorkspaceHost["\`Host 调度\`"]
    subgraph ToolkitWorkspaceHost.Composition["\`工作区 Host\`"]
      subgraph ToolkitWorkspaceHost.Composition.Logic["\`Host 组合根与受控入口\`"]
        ToolkitWorkspaceHost.Composition.Logic.Game_tests@{ shape: rectangle, label: "游戏脚本测试执行" }
        ToolkitWorkspaceHost.Composition.Logic.Game_state_models@{ shape: rectangle, label: "游戏状态机建模" }
        ToolkitWorkspaceHost.Composition.Logic.Lifecycle@{ shape: rectangle, label: "唯一工作区生命周期" }
        ToolkitWorkspaceHost.Composition.Logic.Asset_commands@{ shape: rectangle, label: "Host 资产命令与工程提交协调" }
        ToolkitWorkspaceHost.Composition.Logic.Requests@{ shape: rectangle, label: "受控调用入口" }
        ToolkitWorkspaceHost.Composition.Logic.Composition@{ shape: rectangle, label: "服务组合根" }
        ToolkitWorkspaceHost.Composition.Logic.Refresh@{ shape: rectangle, label: "唯一文件变化主动调度" }
      end
      ToolkitWorkspaceHost.Composition.Invocations@{ shape: rectangle, label: "调用记录与取消" }
    end
  end
  subgraph ToolkitWorkspaceState["\`工程状态\`"]
    ToolkitWorkspaceState.Files@{ shape: rectangle, label: "第一层：文件管理与监听" }
    subgraph ToolkitWorkspaceState.EntitiesService["\`第二层：工程实体\`"]
      ToolkitWorkspaceState.EntitiesService.Script_sources@{ shape: rectangle, label: "脚本来源批量读取" }
      ToolkitWorkspaceState.EntitiesService.Transaction@{ shape: rectangle, label: "提交与实际重读" }
      ToolkitWorkspaceState.EntitiesService.Refresh@{ shape: rectangle, label: "显式重读与基准交付" }
      ToolkitWorkspaceState.EntitiesService.State@{ shape: rectangle, label: "文件派生实体快照" }
    end
  end
  subgraph ToolkitWorkspaceDelivery["\`工作区交付\`"]
    ToolkitWorkspaceDelivery.PresentationServiceWriteback@{ shape: rectangle, label: "视图反向转换入口" }
    ToolkitWorkspaceDelivery.PresentationServiceRefresh@{ shape: rectangle, label: "唯一派生刷新" }
  end
  ToolkitWorkspaceHost.Composition.Logic.Lifecycle -. "\`启动预检经同一工作区调用作用域\`" .-> ToolkitWorkspaceHost.Composition.Logic.Requests
  ToolkitWorkspaceHost.Composition.Logic.Lifecycle -. "\`建立与释放同一工作区服务\`" .-> ToolkitWorkspaceHost.Composition.Logic.Composition
  ToolkitWorkspaceHost.Composition.Logic.Lifecycle -. "\`启动工作区 Scope 内的单一监听消费\`" .-> ToolkitWorkspaceHost.Composition.Logic.Refresh
  ToolkitWorkspaceHost.Composition.Logic.Composition -. "\`注入同一工作区共享实例\`" .-> ToolkitWorkspaceHost.Composition.Logic.Refresh
  ToolkitWorkspaceHost.Composition.Logic.Refresh -. "\`交付精确变化路径，接收源重读及派生分类结果\`" .-> ToolkitWorkspaceState.EntitiesService.Refresh
  ToolkitWorkspaceState.EntitiesService.Refresh -. "\`比较实际重读前后的逻辑实体事实\`" .-> ToolkitWorkspaceState.EntitiesService.State
  ToolkitWorkspaceState.EntitiesService.Transaction -. "\`提交收尾重读实际文件并更新快照或错误结果\`" .-> ToolkitWorkspaceState.EntitiesService.State
  ToolkitWorkspaceHost.Composition.Logic.Composition -. "\`把单独的反向能力注入 Editing\`" .-> ToolkitWorkspaceDelivery.PresentationServiceWriteback
  ToolkitWorkspaceHost.Composition.Logic.Refresh -. "\`按同次源快照与派生路径发布\`" .-> ToolkitWorkspaceDelivery.PresentationServiceRefresh
  ToolkitWorkspaceHost.Composition.Logic.Requests -. "\`委托请求登记、取消分类与终态记录\`" .-> ToolkitWorkspaceHost.Composition.Invocations
  ToolkitWorkspaceHost.Composition.Logic -. "\`Host 装配并单一消费文件变化；工程业务 IO 归实体\`" .-> ToolkitWorkspaceState.Files
`;case`read_flow`:return`---
title: "02c · 读取、语义、转换与诊断"
---
graph TB
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    subgraph ToolkitWorkspace.Delivery["\`工作区交付\`"]
      subgraph ToolkitWorkspace.Delivery.Presentation["\`视图与语言呈现\`"]
        ToolkitWorkspace.Delivery.Presentation.Language@{ shape: rectangle, label: "语言查询业务" }
        ToolkitWorkspace.Delivery.Presentation.Service@{ shape: rectangle, label: "第三层：视图关联与交付" }
        ToolkitWorkspace.Delivery.Presentation.Ts@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
        ToolkitWorkspace.Delivery.Presentation.Tsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
        ToolkitWorkspace.Delivery.Presentation.Canvas@{ shape: rectangle, label: "Canvas 与 TSX 片段双向转换" }
      end
      subgraph ToolkitWorkspace.Delivery.Inspection["\`诊断与预览\`"]
        ToolkitWorkspace.Delivery.Inspection.Diagnostics@{ shape: rectangle, label: "诊断业务" }
      end
    end
    subgraph ToolkitWorkspace.State["\`工程状态\`"]
      subgraph ToolkitWorkspace.State.Entities["\`工程实体\`"]
        ToolkitWorkspace.State.Entities.Service@{ shape: rectangle, label: "第二层：工程实体" }
      end
      ToolkitWorkspace.State.Files@{ shape: rectangle, label: "第一层：文件管理与监听" }
    end
  end
  subgraph ToolkitScript["\`脚本\`"]
    ToolkitScript.Semantic@{ shape: rectangle, label: "语义装配" }
    ToolkitScript.Lint@{ shape: rectangle, label: "脚本静态检查纯计算" }
    subgraph ToolkitScript.Analysis["\`纯符号表与调用图\`"]
      ToolkitScript.Analysis.Logic@{ shape: rectangle, label: "纯分析计算" }
    end
  end
  ToolkitWorkspace.State.Entities.Service -. "\`实体层唯一业务 IO；读取与提交分别授权到文件\`" .-> ToolkitWorkspace.State.Files
  ToolkitWorkspace.State.Entities.Service -. "\`使用包内 SDK 投影装配语义，并提供同一 SDK 参考文档\`" .-> ToolkitScript.Semantic
  ToolkitScript.Semantic -. "\`符号表与调用图\`" .-> ToolkitScript.Analysis.Logic
  ToolkitWorkspace.Delivery.Presentation.Tsx -. "\`共享同代节点转换和 TSX 片段\`" .-> ToolkitWorkspace.Delivery.Presentation.Canvas
  ToolkitWorkspace.Delivery.Presentation.Service -. "\`消费当批声明的来源，派生结果经实体入口整批交付\`" .-> ToolkitWorkspace.State.Entities.Service
  ToolkitWorkspace.Delivery.Presentation.Service -. "\`装配并共享零件视图生成和反向转换\`" .-> ToolkitWorkspace.Delivery.Presentation.Ts
  ToolkitWorkspace.Delivery.Presentation.Service -. "\`装配并共享独立 Canvas TSX 生成和反向转换\`" .-> ToolkitWorkspace.Delivery.Presentation.Tsx
  ToolkitScript.Lint -. "\`分析结果\`" .-> ToolkitScript.Analysis.Logic
  ToolkitWorkspace.Delivery.Inspection.Diagnostics -. "\`诊断主动读取实体快照\`" .-> ToolkitWorkspace.State.Entities.Service
  ToolkitWorkspace.Delivery.Inspection.Diagnostics -. "\`读取已装配的零件上下文\`" .-> ToolkitScript.Semantic
  ToolkitWorkspace.Delivery.Inspection.Diagnostics -.-> ToolkitScript.Analysis.Logic
  ToolkitWorkspace.Delivery.Inspection.Diagnostics -. "\`调用纯检查，诊断状态归 Diagnostics\`" .-> ToolkitScript.Lint
  ToolkitWorkspace.Delivery.Presentation.Language -. "\`读取同次分析的绑定与调用关系\`" .-> ToolkitScript.Analysis.Logic
  ToolkitWorkspace.Delivery.Presentation.Language -. "\`按发布路径读取交付的 TS 视图身份、基准和坐标\`" .-> ToolkitWorkspace.Delivery.Presentation.Service
  ToolkitWorkspace.Delivery.Presentation.Language -. "\`保留纯检查诊断及来源\`" .-> ToolkitScript.Lint
  ToolkitWorkspace.Delivery.Presentation.Language -. "\`用本次查询已校验的快照计算诊断\`" .-> ToolkitWorkspace.Delivery.Inspection.Diagnostics
`;case`write_flow`:return`---
title: "02d · 编辑、候选、提交与刷新"
---
graph TB
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    subgraph ToolkitWorkspace.Delivery["\`工作区交付\`"]
      subgraph ToolkitWorkspace.Delivery.Authoring["\`编辑与变更准备\`"]
        ToolkitWorkspace.Delivery.Authoring.Editing@{ shape: rectangle, label: "编辑业务" }
        ToolkitWorkspace.Delivery.Authoring.Change_plan@{ shape: rectangle, label: "变更计划纯计算" }
      end
      ToolkitWorkspace.Delivery.PresentationTs@{ shape: rectangle, label: "零件与 TS 视图双向转换" }
      ToolkitWorkspace.Delivery.PresentationTsx@{ shape: rectangle, label: "独立 Canvas 与 TSX 视图双向转换" }
      ToolkitWorkspace.Delivery.PresentationServiceWriteback@{ shape: rectangle, label: "视图反向转换入口" }
      ToolkitWorkspace.Delivery.PresentationServiceRefresh@{ shape: rectangle, label: "唯一派生刷新" }
    end
    subgraph ToolkitWorkspace.State["\`工程状态\`"]
      subgraph ToolkitWorkspace.State.Entities["\`工程实体\`"]
        subgraph ToolkitWorkspace.State.Entities.Service["\`第二层：工程实体\`"]
          ToolkitWorkspace.State.Entities.Service.Script_sources@{ shape: rectangle, label: "脚本来源批量读取" }
          ToolkitWorkspace.State.Entities.Service.Refresh@{ shape: rectangle, label: "显式重读与基准交付" }
          ToolkitWorkspace.State.Entities.Service.Transaction@{ shape: rectangle, label: "提交与实际重读" }
          ToolkitWorkspace.State.Entities.Service.State@{ shape: rectangle, label: "文件派生实体快照" }
        end
      end
      ToolkitWorkspace.State.Files@{ shape: rectangle, label: "第一层：文件管理与监听" }
    end
  end
  subgraph ToolkitScript["\`脚本\`"]
    ToolkitScript.AnalysisLogic@{ shape: rectangle, label: "纯分析计算" }
  end
  ToolkitWorkspace.Delivery.Authoring.Editing -. "\`交付同次快照、分析及读取基准，取得统一实体操作\`" .-> ToolkitWorkspace.Delivery.Authoring.Change_plan
  ToolkitWorkspace.Delivery.Authoring.Editing -. "\`核对原始与候选的符号和调用诊断\`" .-> ToolkitScript.AnalysisLogic
  ToolkitWorkspace.Delivery.Authoring.Change_plan -. "\`只读符号表与调用图\`" .-> ToolkitScript.AnalysisLogic
  ToolkitWorkspace.Delivery.Authoring.Editing -. "\`复用实体提交、重读及工程恢复\`" .-> ToolkitWorkspace.State.Entities.Service.Transaction
  ToolkitWorkspace.State.Entities.Service.Refresh -. "\`比较实际重读前后的逻辑实体事实\`" .-> ToolkitWorkspace.State.Entities.Service.State
  ToolkitWorkspace.State.Entities.Service.Transaction -. "\`提交收尾重读实际文件并更新快照或错误结果\`" .-> ToolkitWorkspace.State.Entities.Service.State
  ToolkitWorkspace.State.Entities.Service -. "\`实体层唯一业务 IO；读取与提交分别授权到文件\`" .-> ToolkitWorkspace.State.Files
`;case`preview_flow`:return`---
title: "Canvas 预览组件与源码入口"
---
graph TB
  FrontendPlugin@{ shape: rectangle, label: "VS Code 宿主与工作区接入" }
  FrontendUi@{ shape: rectangle, label: "侧栏主页与调用记录页面" }
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    subgraph ToolkitWorkspace.Host["\`Host 调度\`"]
      ToolkitWorkspace.Host.CompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
    end
    subgraph ToolkitWorkspace.Delivery["\`工作区交付\`"]
      ToolkitWorkspace.Delivery.InspectionPreview@{ shape: rectangle, label: "Canvas 预览业务" }
    end
    subgraph ToolkitWorkspace.State["\`工程状态\`"]
      ToolkitWorkspace.State.EntitiesService@{ shape: rectangle, label: "第二层：工程实体" }
    end
  end
  subgraph ToolkitCanvas["\`Canvas\`"]
    ToolkitCanvas.Render@{ shape: rectangle, label: "Canvas CPU 渲染引擎" }
  end
  FrontendPlugin -. "\`加载 Webview 并发送展示快照\`" .-> FrontendUi
  FrontendPlugin -. "\`启动会话并通过同一宿主读取发行资源\`" .-> ToolkitWorkspace.Host.CompositionLogic
  ToolkitWorkspace.Host.CompositionLogic -. "\`Host 主动重读实体；WorkspaceServices 读取状态\`" .-> ToolkitWorkspace.State.EntitiesService
  FrontendPlugin -. "\`消费同一次展示交付并释放订阅\`" .-> ToolkitWorkspace.Delivery.InspectionPreview
  ToolkitWorkspace.Host.CompositionLogic -. "\`组合根装配工作区共享预览\`" .-> ToolkitWorkspace.Delivery.InspectionPreview
  ToolkitWorkspace.Delivery.InspectionPreview -. "\`预览只读实体资源\`" .-> ToolkitWorkspace.State.EntitiesService
  FrontendUi -. "\`播放会话直接绘制到 Canvas，复用同一校验、布局和节点绘制\`" .-> ToolkitCanvas.Render
  ToolkitWorkspace.Delivery.InspectionPreview -. "\`复用唯一渲染引擎\`" .-> ToolkitCanvas.Render
`;case`host_layer`:return`---
title: "Host 调度 · Scope、请求和计算"
---
graph TB
  subgraph ToolkitWorkspaceHostComposition["\`工作区 Host\`"]
    ToolkitWorkspaceHostComposition.Logic@{ shape: rectangle, label: "Host 组合根与受控入口" }
    ToolkitWorkspaceHostComposition.Providers@{ shape: rectangle, label: "交付服务注册" }
    ToolkitWorkspaceHostComposition.Invocations@{ shape: rectangle, label: "调用记录与取消" }
  end
  ToolkitWorkspaceHostRelease_inputs@{ shape: rectangle, label: "发行资源装配" }
  ToolkitWorkspaceDelivery@{ shape: rectangle, label: "工作区交付" }
  ToolkitWorkspaceCompute@{ shape: rectangle, label: "共享运行能力" }
  ToolkitWorkspaceStateFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  ToolkitWorkspaceHostComposition.Logic -. "\`在同一工作区 Scope 建立和销毁有界 CPU 池\`" .-> ToolkitWorkspaceCompute
  ToolkitWorkspaceHostComposition.Logic -. "\`注册交付服务\`" .-> ToolkitWorkspaceHostComposition.Providers
  ToolkitWorkspaceHostComposition.Providers -. "\`计量文件交付耗时\`" .-> ToolkitWorkspaceCompute
  ToolkitWorkspaceHostComposition.Logic -. "\`外部请求登记结果与取消；状态刷新只读取\`" .-> ToolkitWorkspaceHostComposition.Invocations
  ToolkitWorkspaceHostComposition.Invocations -.-> ToolkitWorkspaceCompute
  ToolkitWorkspaceHostRelease_inputs -. "\`按宿主发行资源加载 CanvasKit\`" .-> ToolkitWorkspaceCompute
  ToolkitWorkspaceHostComposition.Logic -. "\`Host 装配并单一消费文件变化；工程业务 IO 归实体\`" .-> ToolkitWorkspaceStateFiles
  ToolkitWorkspaceHostComposition.Logic -. "\`[...]\`" .-> ToolkitWorkspaceDelivery
  ToolkitWorkspaceHostComposition.Providers -. "\`[...]\`" .-> ToolkitWorkspaceDelivery
  ToolkitWorkspaceHostRelease_inputs -. "\`加载 CPU 后端与固定字体\`" .-> ToolkitWorkspaceDelivery
  ToolkitWorkspaceDelivery -. "\`真实工作区语言服务\`" .-> ToolkitWorkspaceHostComposition.Logic
  ToolkitWorkspaceDelivery -. "\`[...]\`" .-> ToolkitWorkspaceCompute
  ToolkitWorkspaceDelivery -. "\`建立真实文件边界\`" .-> ToolkitWorkspaceStateFiles
`;case`state_layer`:return`---
title: "工程状态 · 源文件、基准与事务"
---
graph TB
  ToolkitWorkspaceDeliveryAuthoringEditing@{ shape: rectangle, label: "编辑业务" }
  subgraph ToolkitWorkspaceStateEntities["\`工程实体\`"]
    ToolkitWorkspaceStateEntities.Service@{ shape: rectangle, label: "第二层：工程实体" }
    ToolkitWorkspaceStateEntities.Transactions@{ shape: rectangle, label: "候选与文件事务" }
    ToolkitWorkspaceStateEntities.Sources@{ shape: rectangle, label: "工程来源与读取基准" }
    ToolkitWorkspaceStateEntities.Formats@{ shape: rectangle, label: "实体格式与派生编码" }
  end
  ToolkitWorkspaceStateFiles@{ shape: rectangle, label: "第一层：文件管理与监听" }
  Creat_ai_project@{ shape: rectangle, label: "CreatAI 工程目录" }
  ToolkitWorkspaceStateEntities.Service -. "\`实体层唯一业务 IO；读取与提交分别授权到文件\`" .-> ToolkitWorkspaceStateFiles
  ToolkitWorkspaceStateEntities.Service -.-> ToolkitWorkspaceStateEntities.Sources
  ToolkitWorkspaceStateEntities.Sources -.-> ToolkitWorkspaceStateFiles
  ToolkitWorkspaceStateEntities.Service -.-> ToolkitWorkspaceStateEntities.Formats
  ToolkitWorkspaceStateEntities.Sources -.-> ToolkitWorkspaceStateEntities.Formats
  ToolkitWorkspaceStateEntities.Service -. "\`从暂存变更和实际文件取得语义读取基准\`" .-> ToolkitWorkspaceStateEntities.Transactions
  ToolkitWorkspaceStateEntities.Transactions -.-> ToolkitWorkspaceStateFiles
  ToolkitWorkspaceStateEntities.Transactions -.-> ToolkitWorkspaceStateEntities.Sources
  ToolkitWorkspaceStateEntities.Transactions -. "\`按路径消费就绪的派生实体\`" .-> ToolkitWorkspaceStateEntities.Formats
  ToolkitWorkspaceStateFiles -. "\`监听、读取与写入工程相对路径\`" .-> Creat_ai_project
  ToolkitWorkspaceDeliveryAuthoringEditing -. "\`编辑候选经唯一实体入口提交\`" .-> ToolkitWorkspaceStateEntities.Service
  ToolkitWorkspaceDeliveryAuthoringEditing -.-> ToolkitWorkspaceStateEntities.Sources
  ToolkitWorkspaceDeliveryAuthoringEditing -.-> ToolkitWorkspaceStateEntities.Formats
`;case`runtime`:return`---
title: "Toolkit 运行分层"
---
graph TB
  McpLogic@{ shape: rectangle, label: "工具合同与 HTTP 接入" }
  subgraph ToolkitWorkspace["\`工作区运行\`"]
    ToolkitWorkspace.Host@{ shape: rectangle, label: "Host 调度" }
    ToolkitWorkspace.Delivery@{ shape: rectangle, label: "工作区交付" }
    ToolkitWorkspace.State@{ shape: disk, label: "工程状态" }
    ToolkitWorkspace.Compute@{ shape: rectangle, label: "共享运行能力" }
  end
  Creat_ai_project@{ shape: disk, label: "CreatAI 工程目录" }
  McpLogic -.-> ToolkitWorkspace.Host
  ToolkitWorkspace.Host -. "\`实际调用 patch 匹配空壳验证明确失败与顺序输入保真\`" .-> McpLogic
  McpLogic -.-> ToolkitWorkspace.Delivery
  ToolkitWorkspace.Host -. "\`[...]\`" .-> ToolkitWorkspace.Delivery
  ToolkitWorkspace.Delivery -. "\`真实工作区语言服务\`" .-> ToolkitWorkspace.Host
  ToolkitWorkspace.Host -. "\`[...]\`" .-> ToolkitWorkspace.State
  ToolkitWorkspace.Delivery -. "\`[...]\`" .-> ToolkitWorkspace.State
  ToolkitWorkspace.Host -. "\`[...]\`" .-> ToolkitWorkspace.Compute
  ToolkitWorkspace.Delivery -. "\`[...]\`" .-> ToolkitWorkspace.Compute
  ToolkitWorkspace.State -. "\`执行实体和派生产物的依赖图\`" .-> ToolkitWorkspace.Compute
  ToolkitWorkspace.State -. "\`监听、读取与写入工程相对路径\`" .-> Creat_ai_project
`;case`workspace_services`:return`---
title: "工作区组件与生命周期"
---
graph LR
  subgraph ToolkitWorkspaceHost["\`Host 调度\`"]
    ToolkitWorkspaceHost.CompositionLogic@{ shape: rectangle, label: "Host 组合根与受控入口" }
  end
  subgraph ToolkitWorkspaceDelivery["\`工作区交付\`"]
    subgraph ToolkitWorkspaceDelivery.Presentation["\`视图与语言呈现\`"]
      ToolkitWorkspaceDelivery.Presentation.Service@{ shape: rectangle, label: "第三层：视图关联与交付" }
    end
    ToolkitWorkspaceDelivery.AuthoringEditing@{ shape: rectangle, label: "编辑业务" }
    ToolkitWorkspaceDelivery.StaticResources@{ shape: rectangle, label: "工作区静态资源服务" }
    subgraph ToolkitWorkspaceDelivery.Inspection["\`诊断与预览\`"]
      ToolkitWorkspaceDelivery.Inspection.Preview@{ shape: rectangle, label: "Canvas 预览业务" }
    end
  end
  subgraph ToolkitWorkspaceState["\`工程状态\`"]
    subgraph ToolkitWorkspaceState.Entities["\`工程实体\`"]
      ToolkitWorkspaceState.Entities.Service@{ shape: disk, label: "第二层：工程实体" }
    end
    ToolkitWorkspaceState.Files@{ shape: disk, label: "第一层：文件管理与监听" }
  end
  ToolkitWorkspaceHost.CompositionLogic -. "\`Host 装配并单一消费文件变化；工程业务 IO 归实体\`" .-> ToolkitWorkspaceState.Files
  ToolkitWorkspaceHost.CompositionLogic -. "\`Host 主动重读实体；WorkspaceServices 读取状态\`" .-> ToolkitWorkspaceState.Entities.Service
  ToolkitWorkspaceState.Entities.Service -. "\`实体层唯一业务 IO；读取与提交分别授权到文件\`" .-> ToolkitWorkspaceState.Files
  ToolkitWorkspaceHost.CompositionLogic -. "\`交付同次源快照与派生纠偏路径，汇总实际发布错误\`" .-> ToolkitWorkspaceDelivery.Presentation.Service
  ToolkitWorkspaceDelivery.Presentation.Service -. "\`消费当批声明的来源，派生结果经实体入口整批交付\`" .-> ToolkitWorkspaceState.Entities.Service
  ToolkitWorkspaceDelivery.Presentation.Service -. "\`复用工作区固定参考正文\`" .-> ToolkitWorkspaceDelivery.StaticResources
  ToolkitWorkspaceHost.CompositionLogic -. "\`WorkspaceServices.ts 装配编辑；Host.ts 提交业务命令\`" .-> ToolkitWorkspaceDelivery.AuthoringEditing
  ToolkitWorkspaceDelivery.AuthoringEditing -. "\`编辑候选经唯一实体入口提交\`" .-> ToolkitWorkspaceState.Entities.Service
  ToolkitWorkspaceHost.CompositionLogic -. "\`组合根装配工作区共享预览\`" .-> ToolkitWorkspaceDelivery.Inspection.Preview
  ToolkitWorkspaceDelivery.Presentation.Service -. "\`解析 Canvas 实际资源并在 files 模式生成独立首帧 PNG\`" .-> ToolkitWorkspaceDelivery.Inspection.Preview
  ToolkitWorkspaceDelivery.Inspection.Preview -. "\`预览只读实体资源\`" .-> ToolkitWorkspaceState.Entities.Service
  ToolkitWorkspaceDelivery.Inspection.Preview -.-> ToolkitWorkspaceDelivery.Presentation.Service
`;default:throw Error(`Unknown viewId: `+e)}};export{e as mmdSource};