静态预览与发布
==============

.. source:: 公开站点讲述 UGC 游戏开发实践并展示实机截图
   :id: 7e760d43-afa8-4715-ae53-f0e2be33fe10
   :status: active

   1. 公开站点自包含，展示用户提供的 Blockout Puzzle 和《兔兔回家》两张实机截图，替换原选关首帧。
   2. 站点构建及发布消费已保存的静态资源。工程 [Canvas 首帧 PNG] 使用显式出图入口独立生成。
   3. [Host]、[Canvas 预览] 和 Storybook 按各自入口管理运行环境。
   4. 使用 QuillKit 正式标识。以通用模型编辑低资源 DSL 的困难为主线，CreatAI 与 [BeScript] 作为本项目实例。
   5. 按作者给出的取舍和迭代讲解微调与少样本提示、双向转译、TypeScript 选型、视图保真与可读性、视觉反馈、诊断与放弃差分、Skill 和有限自动化测试。用相关论文说明低资源、转译与视觉反馈，说明通用模型通过 [MCP] 开发原型的实践。
   6. 章节与示例可在站内阅读。除专门的文档入口外，页面链接避免直达文件。
   7. 从模型意图正确但输入细节导致编辑失败的经历，讲清 [MCP] 参考 Claude Code 编辑参数与模型后训练经验、借鉴 TOON 有限内联并精简 JSON、对 Unicode 转义和缩进差异分级容错的取舍。

.. interpretation:: 以真实静态画面和可在站内读完的案例解释设计
   :id: 2aeb33e0-b28d-4fd1-b3df-b8a3d5ffa79b
   :status: active
   :implements: 7e760d43-afa8-4715-ae53-f0e2be33fe10

   1. 自包含站点按原始比例展示两张指定实机图，构建、浏览与发布使用同一组图片。
   2. 独立的 [Canvas 渲染] 仍可单独验证 [Canvas 首帧 PNG]。
   3. 内部 [Host] 展示和 Storybook 各有构建入口，公开站点按静态资源合同交付。
   4. 读者需要从 UGC 开发问题理解工具选型。页面以原生语句、编辑视图、写回结果和测试期望串起脚本案例，用实际游戏画面解释 XML、预览和 TSX 的演进。区分作者经验、研究结果与断言示例，交代模型选择、约束、迭代和引擎模拟边界。
   5. 页头与站点图标共用产品标识。站内呈现示例，研究引用指向论文介绍，文档与项目入口独立提供；单页分章或多页均可。
   6. 从编辑失败推导参数习惯、返回信息密度和原文定位三个设计问题。以局部编辑参数与转义举例，解释熟悉的调用形式、精简 JSON 和唯一匹配的作用及边界。

.. decision:: 显式出图与独立站点构建
   :id: 7f6ff1a2-0b83-40b4-91d0-cbee53359604
   :status: active
   :implements: 2aeb33e0-b28d-4fd1-b3df-b8a3d5ffa79b

   两张截图包含游戏运行时的棋盘、目标和操作区，单独渲染静态布局无法取得这些状态。采用 Vite 静态引用原图，显式出图继续独立运行，避免发布依赖工程和渲染器。

   选用单页锚点和并排、单图切换，复用已有 React 组件，便于在同一页比较两款游戏。页头和图标共用正式资源。沿用乘法修改串起转译、[MCP] 补丁和断言，读者无需另开源码文件。

.. design:: 实机截图展示与独立首帧验证
   :id: 8038ac62-4c56-46c1-bf23-ce44f8fc83dc
   :status: active
   :implements: 7f6ff1a2-0b83-40b4-91d0-cbee53359604

   build:preview:assets 通过 CanvasAssets 独立读取《兔兔回家》选关布局与引用，用共享 CPU 渲染器生成首帧回归样本。build:preview 只发布用户提供的两张游戏实机图及站点资源。

   主页使用正式标识，按照语法困难、转译、视图迭代、[MCP] 编辑、界面演进、诊断和测试讲解 UGC 实践。补丁示例说明三个必填字段、后训练经验、精简 JSON 和单处编辑的逐级匹配，多个候选需重新定位。导航定位章节，研究引用进入摘要，文档区提供使用与项目入口。实机图默认并排，可分别查看并返回对照。作者经验与研究结论由内容检视核对。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 独立维护 Canvas 示例 PNG
        场景: 保存的静态图片对应 CPU 绘制的 Canvas 首帧
          当 用保存示例图的正式入口绘制 Canvas 首帧
          那么 绘制的 PNG 与显式出图保存的图片字节一致
        场景: 示例图片字节不同时报告简短错误
          当 将另一张有效 PNG 用作显式出图的 Canvas 示例
          那么 示例图片比对只报告简短的图片过期错误

.. implementation:: 实机图与开发叙事静态交付
   :id: c305ac28-11a8-4335-a778-ab58bafa1017
   :status: active
   :implements: 8038ac62-4c56-46c1-bf23-ce44f8fc83dc

   PreviewPage 用同一乘法案例说明视图读写、[MCP] 输入与断言。ProductCarousel 在两张原图的并排和单独展示之间切换。Vite 引用正式图标和两张实机截图。CanvasExample 独立维护首帧样本，指定项目的双布局导出使用独立构建目录。

.. verification:: 公开构建中的保存图片验证
   :id: 8ce74e40-467f-4473-803b-c02a9078f843
   :status: active
   :implements: c305ac28-11a8-4335-a778-ab58bafa1017

   PreviewPageTest 解析章节目标、外链用途与转义示例，实际操作两个单图按钮并返回对照，确认每步可见的图片及选中状态。PreviewArtifactsTest 比对发布的两张 PNG 与原图字节、检查静态目录白名单。独立的首帧场景重绘选关布局并验证过期样本报错。

.. decision:: 静态构建直接发布
   :id: 7f789fe3-66cf-42b8-80ae-f8a82027abde
   :status: active
   :implements: 2aeb33e0-b28d-4fd1-b3df-b8a3d5ffa79b

   Vite 和既有静态产物白名单提供构建和验证。选择发布同次静态构建，渲染采用单独入口生成站点的静态贴图。将每次发布与出图绑定会让站点额外依赖工程资源和渲染器。Storybook 单独构建。

.. design:: 静态站点发布边界
   :id: f439ba5d-c42b-4346-a21b-7691cda77944
   :status: active
   :implements: 7f789fe3-66cf-42b8-80ae-f8a82027abde

   CI 完成检查、覆盖率套件中的静态产物检查及审计后发布同次站点，不调用 CPU 产物生成。工作流测试检查发布依赖和实际命令，静态产物测试检查输出与资源边界。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 静态站点发布门禁
        场景: 推送 main 且两个前置作业成功时发布
          当 CI 接收 "push" 事件和引用 "refs/heads/main"，工具检查结果为 "success"、审计结果为 "success"
          那么 静态站点发布作业执行
        场景大纲: 发布条件未满足时跳过
          当 CI 接收 "<事件>" 事件和引用 "<引用>"，工具检查结果为 "<工具>"、审计结果为 "<审计>"
          那么 静态站点发布作业跳过

          例子:
            | 事件         | 引用               | 工具      | 审计      |
            | pull_request | refs/heads/main    | success   | success   |
            | push         | refs/heads/feature | success   | success   |
            | push         | refs/heads/main    | failure   | success   |
            | push         | refs/heads/main    | success   | cancelled |

.. implementation:: 静态站点工作流
   :id: 8d50a25d-feba-4ed7-a723-544292288c88
   :status: active
   :implements: f439ba5d-c42b-4346-a21b-7691cda77944

   CI 上传覆盖率测试前构建的站点并由发布作业消费；CPU 产物入口不在发布链中。

.. verification:: 静态站点与工作流验证
   :id: dcf641fa-74e3-4754-81bb-3078ada0f94d
   :status: active
   :implements: 8d50a25d-feba-4ed7-a723-544292288c88

   工作流测试检查 push 发布条件、作业依赖和命令序列；预览测试检查同次构建的静态产物。

.. interpretation:: 预览资源、侧栏场景与静态站点职责
   :id: d08042ee-aa8b-4948-9623-5fdd4ac6c02a
   :status: active
   :implements: e67d535f-db4e-45c2-81ed-1712caaba8b8

   1. [Canvas TSX 视图]、内部出图和公开站点分别按编辑、渲染及静态展示职责交付。[Canvas 预览] 保留节点树选择与高亮，复用同一套布局与绘制。
   2. 侧栏场景复用正式侧栏、消息合同和样式。

      a. Storybook 通过模块 mock 装配有限内存状态，重新加载恢复初始状态。
      b. 配置与消息订阅由场景验证，VS Code 标题栏操作由扩展产物测试验证。
      c. 侧栏按现行前端主页合同组织，架构入口位于公开站点主页。

   3. 指定 [游戏工程] 的导出入口解析两个 [Canvas 布局] 的实际引用和颜色，支持两种 GUID 元数据，按颜色表的指定列和通道读取。

      a. 缺少资源或颜色时终止，并交付实际错误。
      b. [Host] 在 Node 执行共享 [Canvas 渲染]，输出 PNG 及可读回的 TSX。
      c. 资源变化按实际引用刷新产物，[验收] 核对纹理像素、图像尺寸和 TSX 回读。

   4. 主页、Storybook 和架构入口共享部署基址，产物进入根 _build，按静态白名单发布。
   5. 桌面叙事以同一 CSS 时间轴驱动固定舞台和双向播放，小屏与减少动效模式保持内容可见。几何和动画在具备对应计算能力的环境 [验证]，happy-dom 承担组件行为检查。
   6. main 发布消费同次代码检查、静态站点验证及正式审计的成功结果。

.. decision:: 单一 CPU 产物与正式侧栏场景
   :id: e21b073f-0452-415c-b0d5-e57cb23be2f5
   :status: active
   :implements: d08042ee-aa8b-4948-9623-5fdd4ac6c02a

   1. 复用 CanvasConverter 的格式及引用投影、共享 [Canvas 渲染] 的布局和绘制，以及 React 侧栏与消息合同。构建和解析使用 Vite、Storybook 与 read-excel-file。
   2. [Host] 按实际引用和调色板出图，[Canvas 预览] 使用同一 Host 的画面与节点几何。
   3. 公开站点读取静态图片，Storybook 用有限场景装配正式侧栏，使各入口的输入与生命周期清晰可追踪。

.. design:: 预览场景、资源与站点交付
   :id: 0fbff254-996c-47dd-a249-64e5e4454691
   :status: active
   :implements: e21b073f-0452-415c-b0d5-e57cb23be2f5

   1. PreviewScenario 按消息合同提供实例内固定状态及动作。正式侧栏展示配置并释放订阅，Storybook 用原生 mock 装配同一桥接，构建进入根 _build 的独占用途目录。
   2. CanvasAssets 从指定 [游戏工程] 的两个 [Canvas 布局] 提取资源和调色板颜色，将固定字体、视口和显式时间交给共享 [Canvas 渲染]，生成 PNG 与 TSX。缺少资源、颜色或图片格式不受支持时失败。
   3. 主页读取两张静态实机截图，以 MotionTrack 和 CSS 时间轴组织舞台、双栏、图片切换及架构入口。
   4. 静态白名单检查生成文件，发布消费同次检查、静态站点验证和审计的成功结果。
   5. [验证] 覆盖资源准备与失败、侧栏配置和订阅、主页切换及构建产物。交互画面、Host 图像、CSS 几何和时间轴分别核对对应结果。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 独立预览场景的订阅和配置
        场景: 释放订阅后仅向当前观察者交付配置变更
          当 两个观察者连接预览场景，释放其中一个后使用场景配置卡 "codex"
          那么 只有仍连接的观察者收到配置卡 "codex" 就绪，其余卡片保留初始状态
