VS Code 前端
============

.. source:: 新版插件、日志、一键配置与 Pi 的范围
   :id: a6701359-1f3e-4f46-958b-ad338c2c5a87
   :status: active
   :source: 当前会话用户消息

   1. VS Code 扩展提供只读信息和分层 [Canvas 预览]，语义功能通过 [语言服务器协议] 接入。
   2. [游戏日志] 由 [技能] 引导使用原生文件工具读取。
   3. 一键配置提供 Claude Code、Codex、Cursor 及后续明确要求的 [Pi 扩展] 入口，遵循用户级安装范围。

.. source:: LSP 语义 token、共享绑定与取消验收
   :id: 7166508c-6f47-49f0-b4c2-32479d410390
   :status: active
   :source: https://github.com/Lysander972/Toolkit/issues/165

   1. 真实 [语言服务器协议] 请求覆盖中文及表情的 token 起点、长度与分类，位置采用协议代码单元，工程文本使用 UTF-8。
   2. 共享脚本多绑定核对定义、悬停、诊断和分类一致时的 token。
   3. 通过 $/cancelRequest 取消在途调用，核对终态及后续请求可用性。

.. source:: 恢复旧版 Canvas 预览体验
   :id: 629f867d-f33f-4583-a9e4-1a8518b16047
   :status: active
   :source: 当前会话用户消息

   1. 预览保留节点相对位置与形状、父空间原点及当前节点对齐标记。
   2. 节点树支持顶部按钮展开与收起，按面板宽度选择默认状态。
   3. [Canvas 预览] 持续播放并随源变化自动刷新，交互状态来自同一 [Canvas 预览快照]。
   4. 请求携带可选上次快照指纹，相同指纹短路。快照交付静态首帧及可选播放数据。
   5. 动态数据第 0 秒的结果与 [Canvas 首帧 PNG] 相等，测试核对真实绘制次数，静态检查约束 Spine 共用实现。

.. source:: Git Canvas 对比和 Spine 播放回归
   :id: 4dbce6e8-5b80-49cc-a907-3fa8119f5ec6
   :status: active
   :source: 当前会话用户消息

   1. Git diff 的两侧按各自资源 URI 读取 [Canvas 布局]，平台绝对路径在 IO 边界转换。
   2. [Canvas 预览] 正常播放 Spine 动画，行为测试覆盖 Git 双侧读取和连续播放。

.. interpretation:: vscode-frontend 迁移解读
   :id: 1d901332-2f31-4180-91bb-1a6447044467
   :status: active
   :implements: 8d4678e8-279a-4023-be20-45d48a883761, a6701359-1f3e-4f46-958b-ad338c2c5a87, 7166508c-6f47-49f0-b4c2-32479d410390, 629f867d-f33f-4583-a9e4-1a8518b16047, 4dbce6e8-5b80-49cc-a907-3fa8119f5ec6

   用户把持续播放与自动刷新并列，并明确把静态首帧限定在图片文件输出。播放推进的是同一快照的姿态；自动刷新消费实际工程变化。预览请求交付首帧、节点几何及可选播放资料，接受上次指纹且同指纹不出图，无需帧时间。布局、Spine 语义和绘制继续共用；性能验收观察实际绘制和资源装配次数，复用成熟运行时的 Spine 能力通过静态边界约束。树的面板宽度默认规则和顶部开关只改变显示。

   Git 对比中的两侧各自代表打开的文件版本，即使它们指向同一个工程路径也应分别展示。旧规范按路径定位实体的约束用于工作区文件，Git 修订的字节取自该修订。Spine 回归要求从实际预览交付观察动画画面随时间推进并循环。两处回归的行为验证分别观察每侧内容和播放器呈现的像素。

   VS Code 插件对游戏工程源文件及派生视图只提供只读交互，包括 Canvas 分层预览。配置卡写入所选目标的配置文件。MCP 编辑业务仍经同一 Host 写回原版工程，Host 继续负责派生视图的生成和刷新。

   Toolkit 在 VS Code 中提供的语法呈现和语言能力统一经标准 LSP。语法着色、分类和源码范围来自服务端语义 token，不配套使用 Toolkit 注册的 TextMate grammar、自定义 Provider 或另一套语法处理链。语言标识仍可用于选择 LSP 文档，普通 TS、HTML 等文件继续由 VS Code 自身管理。共享源码的各引用作用域由 Host 同次分析提供，LSP 按绑定交付导航、悬停和诊断，并只对分类一致的范围交付语义 token。

   LSP 以协议代码单元计算列和 token 长度，工程文件继续使用 UTF-8。取消沿同一请求传到 Host，协议只返回取消状态，后续请求继续使用该连接。

   Claude Code、Codex 和 Cursor 的一键配置写入 HTTP MCP 和 Skill，继续沿用各自项目或用户范围及正式入口。工作区和 Pi 的配置范围见本域下文。旧版的 full 等级、命令防护、文件防护和上下文注入不属于现行配置合同。Pi 独立扩展由 :doc:`../toolkit-runtime/specification` 定义。

   日志通过宿主或调用方已有的原生查看能力读取。公开工具清单不发布读日志入口，提示词直接引导调用方使用原生文件读取和搜索。Toolkit 宿主日志归 VS Code 输出通道，游戏日志保留游戏自身来源，MCP 调用记录归 Host 流。以上范围替代旧来源对日志工具、语法登记、一键配置等级和 Pi 的规定。扩展的 ESM 装配、Scope、原生配置、侧栏桥接及其他未受影响的约束沿用原合同。

.. decision:: 原生宿主与同一 Host 适配
   :id: 2869dbdc-8659-426e-b8eb-78d4f86c7209
   :status: active
   :implements: 1d901332-2f31-4180-91bb-1a6447044467

   必要性是保留只读交互、配置入口及可取消生命周期，同时避免第二套工程状态。已有 VS Code 扩展宿主、Webview、WorkspaceConfiguration、AbortSignal、标准 LSP SDK、结构化解析器和 Host。选择前端容器持有同一 Host，侧栏使用单一消息桥接，Canvas 和语言服务接入复用 Host 合同；配置使用官方 CLI 或允许的结构化文件编辑。

   标准 LSP 统一持有语言协议，前端消费同一 Host 的语义结果。Canvas 面板选择快照交付与本地持久绘制会话：Host 已具备工程资源与依赖索引，Webview 有原生帧调度和 Canvas，绘制继续使用同一 CanvasKit 和 Spine 运行时。跨消息逐帧出图会重复编码和传输；另用一套展示引擎会分裂布局、合成及遮罩语义。配置沿用三个保留目标的正式入口。前端负责释放订阅与请求。

   Git 对比需要保留版本身份。通过 VS Code 已注册的 Git 文件系统按 URI 读取字节，避免按路径读取工作区文件或重复实现 Git 修订解析。Host 复用工程的资源索引、调色板及渲染器，左右各自生成快照。共享二进制读取器使用浏览器与 Node 共同提供的标准字节和字符串操作，避免引入另一份读取器。

.. interpretation:: 在仓库与扩展中识别同一产品
   :id: 0d1ec9a7-6782-43de-bbbb-93a722eb7491
   :status: active
   :implements: 6928afbf-188b-4683-b953-732ac004c2e1

   读者从 GitHub 首页了解 [QuillKit]，安装后在扩展列表和侧边栏找到它。前两处应展示同一正式标识，侧边栏在单色下仍需辨认出同一图形。图形题材、配色和文件格式由设计选定。

.. decision:: 正式图和单色图共用对话框与羽毛笔轮廓
   :id: a3d29e30-1e80-46b4-80f8-0145b89c98bd
   :status: active
   :implements: 0d1ec9a7-6782-43de-bbbb-93a722eb7491

   对话框表达语境，羽毛笔呼应执笔。直接缩小彩色图会将底色也带进活动栏，故单色版去掉底板并减少羽片切口。扩展清单已有独立的产品与视图图标入口，装包流程已复制前端资源。复用静态文件和清单路径转换，无需在扩展启动时绘图。

.. design:: 仓库首页与扩展图标的展示和装配
   :id: ae322264-b3ed-4ab2-b0dc-fe0359a7b6aa
   :status: active
   :implements: a3d29e30-1e80-46b4-80f8-0145b89c98bd

   根 README 和扩展清单的产品图标指向同一张方形 PNG。GitHub 分享图将这枚标识与产品名、技术定位并排放置。活动栏容器和侧栏视图共用透明背景的 24 像素单色 SVG。开发清单中的路径以扩展目录为基准，装包时统一转换为安装根目录下的路径。图形是否传达语境与执笔的含义由实际尺寸下的视觉检视判断。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 扩展的两版标识
        场景: 从开发清单加载两种尺寸的图标
          当 按开发扩展清单加载产品和活动栏图标
          那么 产品标识可解码为方形位图且活动栏以单色路径绘制

.. implementation:: 扩展清单装配两版标识
   :id: 9486cf18-1a3b-4a34-b8c4-4d6fc27dbecf
   :status: active
   :implements: ae322264-b3ed-4ab2-b0dc-fe0359a7b6aa

   根 README 使用前端图标目录中的 quillkit.png，分享图位于 .github/social-preview.png。ExtensionPackage 读取开发清单的 icon、viewsContainers 和 views，转换三处图标路径，将正式 PNG 和侧栏 SVG 随前端资源一起交付。

.. verification:: 开发图标解码和发行包资源核对
   :id: 5276f7a3-ba3d-4d2e-a6c3-c3016884de81
   :status: active
   :implements: 9486cf18-1a3b-4a34-b8c4-4d6fc27dbecf

   ExtensionPackagingSteps 沿开发清单读取图片，用 CanvasKit 解码位图和 SVG 路径，核对尺寸与单色填充。扩展集成测试解开正式 VSIX，按安装清单分别读取产品、容器和视图图标，与对应源资源逐字节比较。对照首页和分享图检查名称与标识，按活动栏尺寸检查笔尖和对话框轮廓。

.. interpretation:: 产品和目标平台分开命名
   :id: 9fd2f69f-6adb-493a-b05b-21a8e268cd5a
   :status: active
   :implements: 791b94a8-acbd-4647-a8d2-1941270cf974

   用户在 IDE 中打开 [CreatAI] [游戏工程]，插件通过根目录的 ``setting.json`` 识别工程。插件、[技能] 和 [MCP] 共用 [QuillKit] 名称，发行别名在术语表解释。开发者从仓库根构建，再按宿主安装，因此首页应提供 PowerShell 5 可直接执行的构建和三端安装命令。多种提示词展示从定位到修改与验证的任务，详细操作保留在专题中。

.. decision:: 展示名和注册名使用同一词组
   :id: 097cbdba-ef6f-4678-b62e-491f226a9405
   :status: active
   :implements: 9fd2f69f-6adb-493a-b05b-21a8e268cd5a

   扩展清单、配置计划与 [Pi 扩展] 已分别提供展示、注册和发现入口。显示名使用 [QuillKit]，[技能] 目录和 [MCP] 服务键使用小写 ``quillkit``，Pi 包增加宿主后缀，命名为 ``quillkit-pi``。发行包复用仓内同一份 [技能]，保留工程指引原有管理区标记以更新原段落。专题步骤集中在参考资料，避免每次会话重复加载。

   VS Code 与 Cursor 共用构建生成的 VSIX。Pi 的本地安装按目录加载扩展，因此先用 npm 安装本次构建的包，再向 Pi 登记安装目录。首页把公共构建与按宿主执行的安装分开，避免用户为安装多个插件重复构建。

.. design:: 前端生命周期、展示和配置
   :id: 6ca8c2ca-8dd4-4ff3-9234-53b2f4b22fed
   :status: active
   :implements: 2869dbdc-8659-426e-b8eb-78d4f86c7209, 097cbdba-ef6f-4678-b62e-491f226a9405

   扩展名、侧栏、命令分类和输出通道显示 [QuillKit]。配置卡安装同名产品的 ``quillkit`` [技能] 并注册同键 [MCP] 服务。[Pi 扩展] 从 ``quillkit-pi`` 包交付同名技能和工具。入口说明展示一次从定位事件到核对布局的任务，详细操作由专题索引承接。

   FrontendContainer 持有容器取消信号，FrontendComponent 持有组件取消信号和同一个 Host。工程状态读取合并组件、容器和请求的取消信号，调用取消、组件关闭或容器关闭都会中断该次请求。CanvasPreviewProvider 从 Host 取得同次首帧、节点四角、父级锚点、节点原点和可选播放数据。Webview 在快照有效期内持有共享绘制会话，复用布局和已解码资源；页面时钟推进姿态，显示帧直接交给 Canvas。面板按索引链区分同名节点并保持父子顺序，画布按可用宽高等比适配。宽面板默认展开树，顶部允许切换。覆盖层与画布共享变换，绿色准星标出父级锚点，黄色圆点标出节点原点。刷新替换快照，源删除时清空展示，关闭时释放登记和会话。

   Git 对比的每个面板以原始 Git URI 对应的字节生成一次独立快照，使用与工作区预览相同的消息和 Webview。工作区 Canvas 在当前 Host 会话的路径边界转换文档路径，再通过实体身份进入可刷新的订阅。播放快照在浏览器环境使用共享二进制读取器恢复布局和资源字节。回归验收经真实 VSIX 入口核对各修订的节点与图像，以及播放画面随时间变化和循环复位。

   LanguageClient 通过进程内标准 LSP 交付语法 token 和只读查询，文档 URI 复用前端工作区路径校验。验收核对实际 token 分类和 UTF-16 范围，以及真实请求中的导航、诊断、取消和版本失效。Canvas 验收核对父子顺序、重名节点选择、高亮与 PNG 对齐及关闭释放。两条前端链路均不调用工程编辑或提交。

   Claude Code 的 MCP 写入项目范围，Codex 的 MCP 写入用户范围，两者复用官方 CLI。Cursor 使用项目 MCP 配置并走结构化文件编辑。Skill 安装到各自用户目录。OneClickSetup 以同一目标生成和执行配置，保留未管理字段、原有的等价配置文本和重复执行零写入。

   生成安装计划时，按目标校验已有 MCP 服务表的结构以及拟写入的完整 QuillKit HTTP 注册。注册地址仅接受 HTTP 或 HTTPS。外部产品的其他配置字段由产品自身管理，结构化编辑保留未管理值。校验失败时结束计划，安装流程尚未开始。

   .. code-block:: gherkin

      # language: zh-CN
      功能: Codex 配置计划
        场景: 保留其他配置并注册 QuillKit
          当 为以下 Codex 配置规划 MCP 地址 "http://localhost:5050/mcp"
            """
            model = "configured-model"
            [mcp_servers.other]
            url = "https://example.com/other"
            """
          那么 配置计划写出下列 TOML 值
            """
            model = "configured-model"
            [mcp_servers.other]
            url = "https://example.com/other"
            [mcp_servers.quillkit]
            url = "http://localhost:5050/mcp"
            """

        场景: 已注册相同地址时保留注释与排版
          当 为以下 Codex 配置规划 MCP 地址 "http://localhost:5050/mcp"
            """
            # 由 Codex CLI 写入
            [mcp_servers.quillkit]
            url="http://localhost:5050/mcp"
            """
          那么 配置计划保持原有 TOML 字节

.. implementation:: Canvas 预览交互与 LSP 签名光标
   :id: aa5d8956-4dc0-4280-86ea-fd13d1994509
   :status: active
   :implements: 6ca8c2ca-8dd4-4ff3-9234-53b2f4b22fed

   扩展清单和日志通道使用产品展示名。SetupTargets 与 OneClickSetup 读写同一服务键和用户级目录，PiContext 交付随包技能，PiWorkspace 直接注册同名服务。首页链接使用指南与专题索引，工程指引只保留入口和写回约束。

   Host 按源与依赖变更推送快照，比较上次指纹后才运行首帧渲染。存在动态数据时，Host 用同一份播放数据在第 0 秒生成首帧，并将首帧和数据一并缓存。Webview 的 CanvasPreviewPlayer 将该数据交给同一个 CpuRenderSession，由页面独立调度。节点树和高亮使用首帧同次几何。在旧请求被取消、面板关闭或源删除时结束对应内容流，源删除时清除旧画面。LSP 签名帮助从 BeScript 解析位置或派生 TypeScript AST 的调用参数读取光标所处的参数索引。

   Git URI 由 VS Code 文件系统读取对应版本的 Canvas 字节，Host 使用同一预览服务按当前工程的资源索引和调色板绘制该快照。工作区文件仍由 Host 按实体身份订阅。共享二进制读取器使用原生 TextDecoder 严格解码 UTF-8，Webview 和 Host 使用相同规则。

   LSP 查询向 Host 传递取消信号，读取文档和查询完成后检查该信号。已取消请求返回标准 RequestCancelled，丢弃取消后完成的结果。

.. verification:: Canvas 与标准 LSP 产物验证
   :id: 9ef68aa1-d9b2-431c-87d9-bdf739ffe413
   :status: active
   :implements: aa5d8956-4dc0-4280-86ea-fd13d1994509

   VSIX 产物测试检查实际创建的日志通道、Cursor 服务和用户级技能，复用同一配置后文件保持不变。Pi 产物测试从压缩包安装，核对会话发现的技能，并调用注册的实体查询工具。人工审阅首页、使用指南和技能的任务分工，核对平台名称与术语表一致。

   扩展产物测试订阅实际 Canvas 文件的快照，核对首帧、可选播放数据、四角及两处锚点，关闭面板释放订阅。Host 测试以实际快照播放数据重放零秒和循环终点，要求 PNG 与首帧逐字节一致，并验证中间姿态发生变化而 Host 出图计数不增加。共享会话测试计数真实骨架解析、纹理解码及网格绘制。语言回归通过标准消息请求含 UTF-16 代理对的调用，核对第二个参数、现有导航、文档链接、符号和版本失效。

   VSIX 集成测试打开同一路径的两个 Git URI 并交付不同版本的真实 Canvas 字节，核对各自的节点及 PNG。播放用例分别打开 JSON 骨架和河狸的二进制骨架，将 Host 快照经消息交给 VSIX 的 Webview 模块，在只提供浏览器 API 的环境中执行实际 CanvasKit 绘制，核对呈现像素随时间改变、循环后回到起始姿态及清屏后取消帧调度。

   标准消息回归解析语义 token 的相对坐标和分类表，核对中文与表情占用的位置及其后的 token。共享源码在两个零件中解析到不同目标，分别交付定义和悬停，按绑定交付诊断，同类 token 只交付一份。测试通过取消通知使正在等待结果的请求收到 RequestCancelled，并核对同连接的下一次导航。

日志面板与前端展示边界
----------------------

.. source:: 弃用前端实体树并补齐日志
   :id: 4c916a2c-aef5-4677-a615-61486c948008
   :status: active
   :source: 当前会话用户消息

   1. 侧栏去除实体树，保留只读工具信息和 [Canvas 预览]。
   2. [Host 日志] 使用统一格式，由侧栏按钮打开独立日志面板。

.. interpretation:: 弃用工程实体树并通过侧栏按钮打开日志
   :id: 5eef2383-d68c-4109-ae07-593c200cce1f
   :status: active
   :implements: 4c916a2c-aef5-4677-a615-61486c948008, 43381683-3ac1-48c1-b52c-1f13522abb73

   原文分别约束工程实体展示、内部日志格式和打开日志的方式。移除工程实体树，保留服务于 Canvas 预览的节点选择与高亮。用户以同类插件的时间和级别为例要求采用官方日志规范，故 VS Code 负责呈现时间和级别，业务继续传递结构化字段。日志和调用记录均从侧栏按钮打开，容器由前端决策确定。

.. decision:: 原生 Pino 日志与 Host 调用记录面板
   :id: 558bb596-61cc-4cb1-abf7-29b944784020
   :status: active
   :implements: 5eef2383-d68c-4109-ae07-593c200cce1f, 3e3a3a5c-43e4-4e8a-a39e-cfd7b2c11a76

   复用已注入的唯一 Pino 输出和 Host 的 InvocationRecords 实时投影。VS Code 的 LogOutputChannel 同时提供分级写入、输出面板和持久化文件，取代普通输出通道的自定义行头及扩展写入的旧版 ``toolkit.log``。扩展只从结构化记录提取需要呈现的正文，VS Code 统一负责级别过滤、时间显示和文件生命周期。结构化调用记录需要行内详情、复制与清空，选择 VS Code WebviewPanel 承载独立编辑器页面，保留已有 Webview 消息边界与原生详情元素。普通详情用 JSON 序列化。补丁用 jsdiff 计算行差异，避免把两个改动之间的相同行误显示成增删。

.. design:: 结构化运行日志和按需调用记录
   :id: eb951d8b-cc5a-45b2-b408-7803cbd56329
   :status: active
   :implements: 558bb596-61cc-4cb1-abf7-29b944784020

   运行日志由扩展组合根配置同一 Pino Logger，接收组件、级别、消息及受控结构化上下文。扩展用 ``{ log: true }`` 创建唯一 QuillKit 通道，依级别调用 trace、debug、info、warn 或 error，Pino 的 fatal 交给 error。VS Code 负责时间、级别前缀、过滤和日志文件。正文按需带模块或组件、操作、调用标识、终态、耗时和阶段。异常按消息呈现，保留不同的嵌套错误。正文换行显示为两侧各留一空格的 ``⏎`` 标记。调用事件记录同一标识、开始与终态。日志不写密钥及完整请求响应。

   调用记录页面打开并就绪后订阅 Host 的有界调用快照，关闭页面或停止 Host 时释放订阅。面板按最近更新顺序显示工具、进行中、成功、失败、取消、耗时和可展开诊断。运行日志按钮打开 VS Code 输出面板。前端保留 Canvas 预览的节点选择，弃用工程实体树。

   记录沿用旧版紧凑卡片、状态颜色、收起摘要及展开后的独立代码区。普通调用的结果摘要和诊断使用缩进 JSON。``patch_mech_view``、``patch_mech_view_multiedit`` 展示目标视图及每项请求中的行差异，按编辑顺序排列，标明 replaceAll。未变行保留上下文，新增和删除分别以加号、减号和主题差异色标出。空原文的创建仅显示新增行。失败时仍显示提交的差异，结果或错误在下方单独以 JSON 显示。复制取得显示的结果 JSON。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 前端的原生分级日志
        场景: 组件子日志向 VS Code 原生日志通道记录单行错误正文
          当 前端日志用组件 "sidebar" 记录消息 "交互失败" 和带换行的嵌套错误
          那么 日志通道的 error 方法收到组件 "sidebar"、消息 "交互失败" 和错误 "地址解析失败；无协议 ⏎ 地址" 的单行正文

.. implementation:: 日志格式和独立调用记录页面
   :id: a0cb9317-149f-450a-9690-308adde5d8ac
   :status: active
   :implements: eb951d8b-cc5a-45b2-b408-7803cbd56329

   FrontendLog 配置 Pino 的最低级别为 trace，序列化嵌套错误，经扩展组合根注入 Host 和前端。Pino 目标流核对记录字段并将正文交给原生日志通道的对应方法。扩展关闭 Host 后由 VS Code 释放通道订阅。CallLogPanel 持有 VS Code WebviewPanel 与 Host.invocationChanges 订阅，经 SidebarMessages 和 BrowserHostBridge 交付状态、时长、诊断及补丁片段。CallLog 按记录类型展开 JSON 或用 jsdiff 渲染补丁。关闭页面释放订阅，重启 Host 时替换订阅。运行日志命令显示原生日志通道。

.. verification:: 日志输出与独立调用记录验证
   :id: 64b4455d-c6ec-476d-83f5-6aa166ecb25c
   :status: active
   :implements: a0cb9317-149f-450a-9690-308adde5d8ac

   前端日志场景经真实 Pino 子 Logger 记录带换行的嵌套错误，核对 error 方法收到带组件、消息和错误的单行正文。日志回归检查六级路由、调用标识、终态、耗时和阶段。扩展产物测试核对原生通道选项及真实启动和关闭消息。调用记录页面测试通过真实 Webview 消息边界交付普通与补丁记录，核对 JSON、每项差异的增删和上下文、复制与清空。扩展产物测试经已注册命令打开页面、聚焦已有标签，交付实际 MCP 调用并在关闭时结束投递。

旧版主页与 Host 启动
---------------------

.. source:: 恢复旧版主页与插件启动反馈
   :id: 708cec5d-6c25-420f-a787-efc2e7eff65e
   :status: active
   :source: 当前会话用户消息

   1. 侧栏固定为主页，顶部一行排列工具入口，一键配置使用卡片。
   2. 右上角提供日志、重启和 [工具调用记录] 按钮，调用记录打开 VS Code 管理的独立页面。
   3. 调用记录按旧版视觉组织，补丁展示 diff，其他调用展示 JSON。
   4. 保留版本更新检查，启动过程持续展示真实状态。界面文案服务于导航、操作与状态。

.. interpretation:: 以旧版主页为侧栏的固定内容
   :id: a2e4e126-1e82-41f6-95a1-d168c3445a50
   :status: active
   :implements: 708cec5d-6c25-420f-a787-efc2e7eff65e

   以旧版 VS Code 侧栏主页为视觉基线，保留配置指引、HTTP 地址与插件版本卡、带图标的一键配置卡、MCP 状态、会话和分类工具。取消顶部三栏与底栏，删除设置、刷新、重复说明及按模块拆开的连接状态。标题与三个操作共用一行。调用记录按钮打开 VS Code 管理的独立页面，沿用旧版记录卡片和详情样式，普通调用用 JSON，两种补丁用 diff。版本检查在版本卡内完成，启动阶段和失败由实际 Host 流程反馈。

.. interpretation:: 侧栏即时可见并持续呈现实际启动进度
   :id: b25bd254-69a6-4c66-9649-679183f5e821
   :status: active
   :implements: 0edbae01-9869-4909-8d47-4a108e0d58ee

   首屏响应取决于前端入口是否等待任何工程服务。侧栏应先可见，MCP 地址、工具与配置结果随各自实际就绪进入同一页面。切走再切回保留界面上下文和同次启动的阶段记录。进度准确性取决于所有阶段采用工作发生处的事实，可计数的工作显示实际完成数和总数，未知工作量的阶段显示当前状态和持续刷新的实测用时。完成阶段的用时固定。宿主持有启动状态，Webview 只消费状态和发送用户动作。以可控等待验证首屏和实时刷新，以实际产物与发布事件验证阶段次序及进度模式。

.. decision:: 先交付侧栏并从启动入口发布实际状态
   :id: 9870f0fa-1e39-4e75-a46e-69d290d87ad9
   :status: active
   :implements: a2e4e126-1e82-41f6-95a1-d168c3445a50, b25bd254-69a6-4c66-9649-679183f5e821

   注册侧栏并先交付 HTML，从激活入口异步加载 Host 和语言服务模块，沿用既有 esbuild 使用原生 ESM 分包。若只把扫描改成异步，激活仍要装载重依赖且首屏仍要等待 Webview 脚本。恢复旧版 VS Code 原生上下文保留以保留展开项和滚动位置，切回时补发宿主最新快照。逐阶段事件复用现有 Webview 消息，比前端轮询或按时间估算更直接。宿主用单调时钟记录阶段起止和当前用时，视图计算沿用声明总数和实际完成回调。

   原生视图标题栏承载三个动作，可直接与标题同排。运行日志打开原生输出，调用记录使用 VS Code 编辑器标签页。沿用 HTTP 会话与 Host 调用流，版本卡自动检查并支持在卡内重试。

.. design:: 旧版主页、版本卡与一次启动生命周期
   :id: 5405b650-1e0b-4041-8bd6-3a3fe6e885a9
   :status: active
   :implements: 9870f0fa-1e39-4e75-a46e-69d290d87ad9

   侧栏固定展示原主页，正文从配置指引开始。MCP HTTP 地址和插件版本优先并排，侧栏较窄时上下排列。Claude Code、Codex、Cursor 使用等宽图标卡片，随可用宽度排列。主页其余区域按 MCP 状态、近期活跃会话、分类工具的顺序排列。会话来自同一 MCP HTTP 服务，可展开查看。配置区只保留操作标签及实际状态。

   VS Code 原生视图标题栏右侧在同一行依次提供调用记录、展开运行日志、重启 Host。调用记录打开独立编辑器标签页，已有页面时直接聚焦。记录按最近更新顺序展示开始时间、工具、状态、耗时与摘要，单条可展开查看诊断和结果摘要，可复制。清空只影响页面展示。运行日志打开 VS Code 的 QuillKit 输出通道。

   打开侧栏立即显示 HTML 中的连接状态，Webview 挂载后显示主页，接入宿主最新状态。启动按实际执行交付检查工程设置、读取插件配置、加载 Host 模块与资源、扫描工程、启动已配置的资产服务、生成及发布派生视图、启动 MCP、启动语言服务、读取侧栏工程与工具信息、检测一键配置。完成 MCP 启动后立即显示地址，工具与配置结果各自就绪后发布。每到一个阶段固定上一阶段耗时。侧栏可见时每 250 毫秒重新采样当前阶段已用时间。阶段报告经扩展宿主转换为有序快照，Webview 仅显示快照中的状态和时间。仅在视图计算取得正数总量后显示原生进度条，从零递增到实际处理项总数。视图发布是随后的独立阶段。

   侧栏切换保留原页面。重新可见时补发当前快照，完成后仍可展开查看阶段用时。启动期间禁用重启。重启先展示并计时旧语言服务、MCP、Host 与所属订阅的关闭，再从检查工程设置开始新一轮。启动失败时释放已取得的资源，保留侧栏、阶段用时、失败信息和重启入口。

   侧栏首次打开时自动检查版本。版本卡内显示当前版本和检查中、已是最新、发现新版或检查失败。检查中禁用再次检查，已是最新或检查失败时可检查更新，发现新版时可打开发布页。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 前端 Host 启动重试
        场景: 根设置缺失后重试同一启动入口
          当 为前端 Host 打开缺少根设置的工程，随后补齐名为 "工程启动验证" 的根设置并重试
          那么 重试依次交付资源、扫描、视图生成、视图发布及 MCP 阶段，并读到工程名 "工程启动验证"
          而且 视图进度从零逐项达到实际总数

.. implementation:: 扩展先交付侧栏和运行日志入口
   :id: b708a52d-8f49-4d6e-a164-4e7e93883618
   :status: active
   :implements: 5405b650-1e0b-4041-8bd6-3a3fe6e885a9

   扩展清单通过 view/title 声明三个原生命令。ExtensionLifecycle 注册保留上下文的侧栏、管理一次启动或重启，并设置重启启用状态。FrontendWebview 交付初始 HTML。SidebarProvider 记录阶段和计时，逐步交付可用信息，恢复可见时重发快照。ProjectViewsService 从本次派生声明取得总数，逐项报告计算结果，再报告进入发布。Sidebar 以消息中的完成数和总数绑定原生进度条。CallLogPanel 管理独立编辑器页面。Canvas 的 Pixi Spine 纹理由正式声明的依赖解析并随扩展打包。

.. verification:: 侧栏启动、重启与独立安装产物验证
   :id: 513e9f13-0b99-4c1c-8032-12b2e5a281d8
   :status: active
   :implements: b708a52d-8f49-4d6e-a164-4e7e93883618

   独立扩展产物测试检查打包清单中的原生标题栏命令和次序，执行已注册命令打开调用记录、运行日志和重启。测试在 Host 就绪前连接侧栏，有意等待真实工程扫描，断言扫描中重复交付递增用时、已完成阶段用时固定、阶段顺序、真实视图计数、地址与工具独立交付、隐藏切回的快照和重启关闭阶段。另验证版本检查、启动失败后重试、旧 Host 关闭和同一地址重新就绪。Webview 组件测试检查首屏、两种进度模式、用时渲染及 Webview 只发送就绪动作，并验证一键配置和版本卡交互。解包扩展使用工程的 Spine 图集、骨架与纹理生成 Canvas PNG。

启动时识别 CreatAI 工程
-----------------------

.. source:: VS Code 插件启动先检查根工程设置
   :id: 4bdd185b-9c80-4cf0-824e-b3f2bb1b876d
   :status: active
   :source: 当前会话用户消息

   1. VS Code 扩展先读取工作区根 setting.json 并校验工程结构，合法时启动 [Host]。
   2. 普通工作区立即短路，保持编辑器响应。

.. interpretation:: 工作区识别以根工程设置为唯一依据
   :id: 2ff75098-3344-4767-af27-5909e6d10692
   :status: active
   :implements: 4bdd185b-9c80-4cf0-824e-b3f2bb1b876d

   用户要求避免插件在其他项目启动时递归扫描。工程识别只访问工作区根的 setting.json。文件名命中仍要校验内容符合已有工程设置合同，子目录中的同名文件不代表当前工作区。识别失败时结束工程服务启动，目录遍历、工程监听及派生写入均不得发生。首次启动与重启共用该顺序。

.. decision:: 在扩展启动入口复用工程设置解析器
   :id: ab64b5d3-8000-4ed8-8d8d-ee6cd0d8e13a
   :status: active
   :implements: 2ff75098-3344-4767-af27-5909e6d10692

   Host 打开流程会启动目录监听并装载实体，读取 Host 状态已晚于递归访问。仅判断文件存在无法识别格式和结构。扩展已有统一的启动和重启入口，工程模型已有 HJSON 解析与字段校验。在该入口通过异步文件读取调用原解析器，成功才进入资源及 Host 装配，保留侧栏的等待、失败和重试反馈。

.. design:: 校验根设置后启动工程服务
   :id: 6402697f-37fd-42d1-85a4-851912ce32cb
   :status: active
   :implements: ab64b5d3-8000-4ed8-8d8d-ee6cd0d8e13a

   扩展在关闭旧会话后只检查工作区根的 setting.json。文件缺失或路径不是文件时回到等待状态，读取、解码或结构校验错误进入已有失败状态。复用工程设置解析器检查 guid、name 和 mainMap。只有校验成功才读取工程服务配置和插件运行资源，随后启动 Host、监听、派生视图、MCP 与语言服务。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 插件识别工程根
        场景: 完整设置必须位于工作区根目录
          当 检查只有子目录包含完整设置的工作区，再把相同设置写到根目录
          那么 仅写入根目录的完整设置通过工程识别

.. implementation:: 扩展启动入口先验证工程标记
   :id: f8898abe-6f53-48fb-b05d-ec760f11070c
   :status: active
   :implements: 6402697f-37fd-42d1-85a4-851912ce32cb

   ExtensionLifecycle.open 先调用 ProjectRoot.validate。该入口通过异步 stat 和 readFile 检查根设置，以严格 UTF-8 解码后交给 ProjectSettingsParser。等待或失败反馈结束该次启动，资源装配位于解析之后。

.. verification:: 扩展产物按根设置决定是否扫描
   :id: a3433534-5f3c-42d8-a57a-6de9034038ed
   :status: active
   :implements: f8898abe-6f53-48fb-b05d-ec760f11070c

   解包的扩展先在只有嵌套设置的工作区激活，再分别用同名目录、损坏 HJSON、缺少必需字段的根设置重启。检查等待或失败状态、MCP 地址及工程目录读取和监听，验证各次均在工程服务配置读取前结束。恢复完整设置后重启，观察实际目录读取、监听与 MCP 就绪。

配置卡的文件状态
----------------

.. source:: 工作区和 Pi 配置卡
   :id: bbe7a131-6986-4fdd-93b4-02f1576f4e7b
   :status: active
   :source: 当前会话用户消息

   1. 工作区配置卡位于首项，交付 AGENTS.md 模板；[技能] 安装到用户级。
   2. [Pi 扩展] 使用真实图标，配置卡按实际文件状态显示颜色与可操作状态。

.. source:: 插件的 Skill 安装范围
   :id: c58cd143-c0e6-45b5-b938-b887e9952fa1
   :status: active
   :source: 当前会话用户消息

   1. [技能] 安装到用户级，工作区配置仅写必要的 AGENTS.md 和工具配置。

.. source:: 工作区配置补齐 Git 换行与忽略规则
   :id: 9f26bac4-15d5-4817-a0b3-ff76b29fdb45
   :status: active
   :source: 当前会话用户消息

   1. 工作区配置确保必要 .gitignore 条目及 Git 属性，工程文本统一 LF。

.. interpretation:: 五张配置卡按实际文件显示状态
   :id: ae90a604-eab5-496d-89a3-832d8650d17b
   :status: active
   :implements: bbe7a131-6986-4fdd-93b4-02f1576f4e7b, c58cd143-c0e6-45b5-b938-b887e9952fa1, 9f26bac4-15d5-4817-a0b3-ff76b29fdb45

   侧栏以工作区配置为首卡，提供 Pi 配置，并让原有三张卡按各自管理的文件显示状态。沿用旧版的待写入、已就绪、不可用判定，启用可应用的写入动作。最新原文要求首卡同时保证旧版 Git 忽略条目和 LF 属性，因而以根 AGENTS.md、.gitignore 和 .gitattributes 的实际内容判定状态。用户要求减少工程内产生 GUID 的文件，并明确 Skill 属于用户级，因此通用 Skill 由 Agent 的用户级安装承担。Pi 根据工程的 Pi 设置判定配置状态，卡片使用 Pi 官方图标。

.. decision:: 同一配置计划供检测和执行
   :id: 44d1af12-ad4d-4afa-abc5-ebfaca56984b
   :status: active
   :implements: ae90a604-eab5-496d-89a3-832d8650d17b, f3997fb5-9934-49fd-b985-c3e122933a7a

   复用 OneClickSetup、结构化编辑与原子写入。检测和写入使用相同计划，避免可点击状态与实际动作分离。首卡顺序由已有卡片目录控制。工作区卡使用 AGENTS 模板的管理区，按名称引用 quillkit Skill。Git 文本使用可提交的属性文件固定 LF，使每个检出使用同一规则，并保留已有的二进制标记和其他属性。覆盖整份已有配置会丢失项目自己的条目，因此只更新受管理规则。通用 Skill 的安装复用各 Agent 已有的用户级路径，由对应 Agent 卡负责。Pi 的 npm 包安装由 Pi 原生包管理器承担，VS Code 复用原生包来源声明。侧栏可见时复查文件，点击后重新计划并立即复查。

.. design:: 配置卡颜色、按钮和写入范围
   :id: fee37ef4-b73a-4c17-96d8-a885d80bbd2f
   :status: active
   :implements: 44d1af12-ad4d-4afa-abc5-ebfaca56984b

   待写入为黄色并启用，已就绪为绿色并禁用，不可用为红色并禁用，检测和写入过程中禁用。首卡更新根 AGENTS.md 的模板管理区，保留项目原有指引。根 .gitignore 按旧版顺序确保 temp 例外及 Agent 配置条目，移除旧版已淘汰的 temp 整目录与日志规则。根 .gitattributes 先为未指定类型的条目自动分类，再在文件末尾固定文本检出的 LF，保留用户的二进制标记。Pi 卡在项目 Pi 设置的包列表登记 ``npm:quillkit-pi``，已有同包来源时保留其版本、筛选和其他设置。Claude Code、Codex、Cursor 根据各自管理的 MCP 配置和用户级 Skill 文件检测；需要 CLI 的目标检查相应命令。目标分别报告失败。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工作区配置卡
        场景: 保留原有工程指引并补齐管理区
          当 对已有 AGENTS.md 和 CLAUDE.md 的工程应用工作区配置卡
          那么 首卡由待写入且可用变为已就绪且禁用
          而且 保留项目指引和 Claude 指引，并补齐 Git 忽略和 LF 属性

.. implementation:: 侧栏与配置计划共享文件状态
   :id: 75f89b95-e900-4e8c-a006-8b850988c5a5
   :status: active
   :implements: fee37ef4-b73a-4c17-96d8-a885d80bbd2f

   SetupTargets 将工作区卡置于首位。OneClickSetup 以 AGENTS.md 模板管理区、Git 忽略规则和属性的实际差异决定工作区卡状态和写入，各 Agent 的 Skill 计划以用户目录为根，共享文件比较和原子写入。SidebarProvider 推送状态，Sidebar 以原生按钮表达可用性和状态。OneClickSetup 依据项目设置的包列表和 Pi 的 npm 来源生成配置计划。

.. verification:: 配置状态与实际写入回归
   :id: 69f75534-380b-4e02-bdf6-a9cadcab6b17
   :status: active
   :implements: 75f89b95-e900-4e8c-a006-8b850988c5a5

   使用真实文件验证首卡状态、AGENTS.md 管理区写入、Git 规则与项目指引保留和重复应用不写入。setup.test.ts 用 Git 真实过滤器验收 core.autocrlf=true 时脚本以 LF 检出且 PNG 保留 -text。Cursor 安装测试核对用户级 Skill 和项目级 MCP 文件。另验证 Pi 包登记和损坏配置、侧栏启用与禁用按钮的实际点击，以及正式 VSIX 加载后的五张卡及配置写入。

工具详情与本次启动统计
----------------------

.. source:: 展开工具详情并显示调用统计
   :id: 134e4396-f470-4bb9-8c43-9849d63b6577
   :status: active
   :source: 当前会话用户消息

   1. 工具列表默认收起 Schema 与描述，点击可展开或收起。
   2. 按工具累计本次启动期间的调用次数与成功率。

.. interpretation:: 默认收起的工具详情与按工具累计
   :id: 809936b7-5948-47b7-befc-6c8d201101ee
   :status: active
   :implements: 134e4396-f470-4bb9-8c43-9849d63b6577

   工具列表沿用旧版的分类，工具行总览只显示工具名和本次启动的统计。按同一行展开或收起描述与 Schema。统计按工具归集，从当前 Host 启动算起，重启清零。

.. decision:: 复用真实 MCP 声明及 Host 调用记录
   :id: f19e7850-7ec7-4073-b4f7-81d95ecb910c
   :status: active
   :implements: 809936b7-5948-47b7-befc-6c8d201101ee

   侧栏通过 SDK 进程内连接取得实际 MCP tools/list 返回的描述、输入和输出 Schema，避免为侧栏再维护一套注册声明。Host 已按操作累计终态，扩充现有聚合记录开始次数，经已有事件流刷新。不能从最近 500 条调用详情重算累计值，因为详情会淘汰，界面清空也不应改变统计。

.. design:: 工具折叠与实时统计
   :id: d34bac98-62e8-43a6-90b6-e665fbbfa491
   :status: active
   :implements: f19e7850-7ec7-4073-b4f7-81d95ecb910c

   每个工具使用独立的原生 details，初始收起，工具行显示总调用次数和成功率。详情显示声明的标题、说明及输入和输出 Schema。调用开始时累计次数；成功率为成功数除以成功与失败之和，进行中与取消不进入分母，缺少可判定结果时显示横线。查询和清空展示均不增加或修改调用统计。重开侧栏读取当前 Host 累计状态，重启 Host 时释放旧订阅并清零。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 本次启动的工具调用统计
        场景: 进行中和取消计入调用次数，新一轮运行独立累计
          当 工具 "read_entities_by_name" 在一次运行中各有一次成功、失败、取消和进行中调用，再打开新一轮运行
          那么 工具 "read_entities_by_name" 的原运行显示 4 次调用、成功率 0.5，新运行暂无统计

.. implementation:: 真实工具目录及统计订阅
   :id: 84728109-d856-4089-a4ae-df469807dd57
   :status: active
   :implements: d34bac98-62e8-43a6-90b6-e665fbbfa491

   ToolkitMcp 通过进程内协议读取注册工具，McpToolCatalog 负责分组，SidebarProvider 经既有状态桥接交付描述、Schema 和实时统计。Host 订阅 InvocationRecords 的会话聚合，Sidebar 用原生 details 展示工具详情。

.. verification:: 工具展开和本次启动统计回归
   :id: eebc2c55-7fde-4505-9999-86e9157d5f11
   :status: active
   :implements: 84728109-d856-4089-a4ae-df469807dd57

   组件回归点击真实工具行展开、核对描述及输入输出 Schema，再点击收起。记录层回归核对开始次数、取消及分母，覆盖快照淘汰后的累计结果。扩展产物回归对照实际 MCP tools/list、执行成功与失败调用，并观察调用记录清空后统计仍累加、Host 重启清零。

正式发行包
----------

.. source:: 正式 VSIX 提速与混淆
   :id: b087243a-6d4e-4c71-b06d-773b91905d6b
   :status: active
   :source: 当前会话用户消息

   1. 正式 VSIX 提供独立打包命令，利用静态 OOP 结构优化运行代码并混淆。
   2. 优化作用于构建与产物，业务源码保持其可读结构，行为测试及性能基线核对效率。

.. source:: 通过 CI 管理 GitHub Release
   :id: be861aa3-4e8d-4fe5-9166-30e6443bc1ec
   :status: active
   :source: 当前会话用户消息

   1. 使用标准 GitHub Release 约定管理版本发布。
   2. CI 负责发布 VSIX 和 npm 包。

.. interpretation:: 发布优化限定在构建期
   :id: f3997fb5-9934-49fd-b985-c3e122933a7a
   :status: active
   :implements: b087243a-6d4e-4c71-b06d-773b91905d6b, be861aa3-4e8d-4fe5-9166-30e6443bc1ec, 30865599-8b9c-479a-8a33-98df83115013, 1509fe22-ce1f-4b88-9fd0-a20a0dffba11

   从已有 OOP 业务和两个使用场景出发，日常与发布各用独立命令，共享源码和宿主。发布编译可重写控制流和缩短名称，并整合细碎的 JS 分块。用真实发行包验证功能，在同一宿主对照上一版产物的冷加载和代表性计算。较少使用的路径允许有限退化，热路径与整体运行效率不能显著退化。

   按产品交付边界，Pi 通过独立 npm 包交付，VS Code 与 Cursor 使用 VSIX。发行包复用正式构建入口并保留运行资源。新的版本发布要求覆盖此前手动触发 npm 发布的方案，采用指向主分支提交的版本标签触发 Release 工作流，由 CI 验证版本、运行检查和回归测试，再发布两个原生产物。

   标签中的语义化版本必须与 VSIX 和 Pi npm 清单的版本一致，标签目标必须已经进入主分支。检查和包测试使用标签对应的同一源码提交，只有成功结果进入发布作业。Pi 包使用 npm provenance，稳定版本写入 latest，预发布版本写入 next 并标记为 GitHub 预发布。

.. decision:: 共享模块二次链接与静态压缩
   :id: ebe75097-c214-448d-9678-4745c865b1d5
   :status: active
   :implements: f3997fb5-9934-49fd-b985-c3e122933a7a

   复用 esbuild 的 Node ESM 解析与共享分块，交给 Rollup 按模块依赖和副作用合并小块，再由 Terser 多轮折叠分支并缩短词法名称。分别生成两个单文件会复制 Host 与 Worker 使用的共享模块，压缩后的 VSIX JavaScript 反而增加约 400 KiB。Closure ADVANCED 的整包试验触发第三方构造器编译错误，按属性改名会改变跨线程字段。发行版保留跨线程字段和宿主接口的属性键，压缩完全在构建期执行。

   Pi 与 VSIX 共用二次链接和压缩。pnpm 打包原生 Pi 清单及资源，npm 解析 TypeScript、CanvasKit 和 Piscina，Pi 宿主提供扩展 API。VSIX 保留 TypeScript 编译器和 Piscina 的实际运行入口及许可证。Canvas 布局、裁剪、绘制和播放规则经 Skill 手册及工作区参考交付。同一 AST 生成器在开发宿主直接执行，在构建期通过 esbuild 模块加载钩子生成参考文本，随运行模块参加二次链接、压缩和词法混淆。

   工作流完整检出提交历史。标签发布取标签提交的第一父提交作为差异检查基线，沿用现有 Git 校验和查重入口。发布版本由两个交付清单声明，CI 校验标签、VSIX 与 npm 版本一致。

.. design:: VSIX 和 Pi npm 独立装配与发布
   :id: c80a8371-8976-4d64-97fd-428df38ccbe5
   :status: active
   :implements: ebe75097-c214-448d-9678-4745c865b1d5

   ``pnpm package:frontend:release <_build 内的 VSIX 路径>`` 在独占的装包目录构建扩展 Host、计算 Worker 和 Webview。Host 与 Worker 启用语法压缩、词法标识符缩短和空白压缩，保留对外导出和属性键，包中不附加源码映射。Webview 沿用既有生产构建。两种命令复用原生 VSIX 装配和包内资源合同，正式构建不覆盖开发构建产物。VSIX 清单显式声明与 Pi npm 清单相同的版本。

   VSIX 包含 SDK、字体、CanvasKit WASM、TypeScript API 及标准库、Piscina 运行文件和 Skill。``pnpm build:pi`` 在独占装包目录压缩 Pi 扩展和计算 Worker，共用 ESM 分块，再用 ``pnpm pack`` 交付 ``_build/integration/quillkit-pi.tgz``。Pi npm 清单声明扩展入口及运行依赖，包内保留 SDK、字体、Skill 和许可证。VSIX 和 npm tarball 均排除独立 Canvas 渲染源码和源码映射。VSIX 的 Pi 配置卡只写入工程的 npm 包来源。

   日常与正式构建复用同一 Host 和 Worker。发布构建二次链接共享 ESM 模块，保留独立 Worker 入口和相对资源路径，把可合并的小块合入共享模块。发布的 VSIX Node 代码最多 32 个模块，Pi 扩展最多 18 个模块。分支折叠、词法名称和空白的缩减发生在构建期间，包内程序直接执行。

   构建期从真实渲染方法生成自包含参考，将参考正文编入运行模块。实际发行 Host 将 ``CanvasRenderer.ts`` 和 ``canvas.ts`` 交付到 ``temp/quillkit/bescript_reference/``。VSIX 的 ``src`` 区域排除源码，自有 Node 模块逐文件最多 160 行。发行宿主生成的参考正文须与开发生成器完整一致，支持文件逐个核对存在性和行数区间。

   Release 工作流响应 ``v*`` 标签。验证作业核对两个产品清单的版本和标签提交的主分支祖先关系，以标签提交的第一父提交作为检查基线。它执行 ``pnpm check:ci`` 和 regression 测试，构建并测试实际 VSIX 与 npm tarball，再将两个归档作为同次 Actions artifact 交给发布作业。验证与同提交的需求审计均成功后，发布作业向 npm registry 发布 Pi tarball 并生成 provenance，再在同一 GitHub Release 中交付 VSIX 与 Pi tarball。预发布版本使用 ``next`` dist-tag 并标记为 GitHub prerelease。重跑时核对同版本 npm 归档的 integrity。主分支的常规推送继续交付预览站。

   .. code-block:: gherkin

      # language: zh-CN
      功能: VSIX 装配的输出边界
        场景: 两种装配模式接受相同的构建目录约束
          当 要求开发和正式 VSIX 写到仓库根构建目录之外
          那么 两种装配模式均以同一输出路径错误拒绝

.. implementation:: 发布命令直接编译到装包目录
   :id: 299b3683-cd34-40d9-bb19-54fd5174a208
   :status: active
   :implements: c80a8371-8976-4d64-97fd-428df38ccbe5

   Cli 分派两种 VSIX 命令和 Pi 装配命令。ExtensionPackage 调用 NodeBundles 前端构建，在本次装包目录生成 Host、Worker 和 Webview，再装配 VSIX 资源和清单。正式 Node 构建将 esbuild 输出保留在内存中，Rollup 重新链接入口并合并候选小块，Terser 在写出各块前执行两轮压缩。Pi 装配用 pnpm 打包固定清单和依赖版本，成功后将归档移至集成产物位置。release.yml 的 verify 作业构建 VSIX 和 npm tarball，并运行两个发行包的实际测试；publish 作业在验证成功后上传 GitHub Release 资产并通过 npm provenance 发布 Pi tarball。

   发布构建直接打包 Canvas 内联格式、文本规范化、TS 视图字符串、补丁区间、九宫格放置、BeScript 字面量转义和 .code 文本行偏移扫描的 TypeScript 实现。UTF-8 文件读写、TS AST 构造、编辑顺序、业务错误和 VS Code API 保持既有边界。

   NodeBundles 的 esbuild 加载钩子调用 CanvasRendererReference，将同份参考文本编入 Host 模块。发行运行时从已编入的正文恢复工作区参考。

.. verification:: 解包运行正式 VSIX 并验证开发入口
   :id: 38156a53-19d3-4113-8bb3-2bccb891c464
   :status: active
   :implements: 299b3683-cd34-40d9-bb19-54fd5174a208

   使用正式命令的 VSIX 运行扩展集成用例，并以开发构建验证扩展的开发模式启动。解包后导入实际 Worker，检查 TS 修改范围和文字、Canvas 二进制往返及错误码；激活扩展检查包内 SDK、Host 启停、写回和 Canvas 预览。比较性能时，同一 Node 版本下交替以新进程载入上版和本版 Worker，比较冷首帧和预热后的 TS diff、Canvas 转换与 PNG 出图中位数，同时核对产物体积。集成测试直接检查两个归档的模块数量并运行包内入口，功能测试不依赖计时阈值。

   正式包的 Worker 读取内联 Canvas、Host 规范化工程文本、读取与编辑 .code 以及 MCP 编辑现有视图时，集成测试核对真实结果。业务用例覆盖 BeScript 转义表、未知标记、代理对、空行和末行无换行。VSIX 测试检查实际归档成员并通过配置卡写入 npm 来源，Pi 测试从实际 tarball 安装并运行。workflow_rules.test.ts 使用 GitHub 工作流解析器核对版本标签入口、主分支目标校验、同版本清单、发布资产、npm provenance、预发布渠道和验证依赖。

   工作流测试从实际 check:ci 与 release.yml 验证步骤取出比较基线配置，分别核对主分支推送与 PR 基线，以及版本标签的第一父提交基线。

   扩展集成测试枚举真实 VSIX，检查 ``src`` 成员和自有 Node 模块行数。启动包内 Host，逐个读取七份支持文件并核对行数、磁盘正文和读取正文，将实际渲染参考与开发生成器全文比较。
