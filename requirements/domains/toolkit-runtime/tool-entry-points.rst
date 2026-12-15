MCP 与语言服务接入
==================

.. source:: MCP 和 LSP 通过同一中间抽象层接入
   :id: ff10540a-e45b-4da2-9b82-fdf5b424b2dc
   :status: active
   :source: 当前会话用户消息

   需求记录：

   1. MCP 读写工具和插件侧 LSP 通过同一业务中间层进入 Host。
   2. SDK 声明和游戏日志使用已有视图及文件读取入口，不新增专用读取工具。
   3. 中间层必须连接真实工程实现，并以旧版保留的用户能力作为验收范围。

.. source:: MCP 与 Pi 发布各自的工具子集
   :id: 4daaa620-4afb-442f-b215-45a63f4bfc32
   :status: active
   :source: 当前会话用户消息

   1. 退役 ``workspace_status`` 与 ``read_view``。
   2. 通过调用方的原生文件工具读取 [派生视图]。Pi 的深度集成由原生文件工具读取内存视图，其余调用方读取已发布的磁盘视图。
   3. 由统一的工具层决定每个工具的发布范围，[MCP] 与 [Pi 扩展] 各自提供所需子集。
   4. 自动测试通过实际客户端入口验证名单、调用边界和读取行为。

.. source:: 抛弃 draft 机制和专用玩家日志工具
   :id: 4d3cf559-2688-4b04-a12f-1ddd394fd930
   :status: active
   :source: 当前会话用户消息

   需求记录：

   1. 视图编辑不保留跨调用 draft 状态、保存、合并和恢复入口。
   2. 游戏日志由 Skill 引导 Agent 直接读取工程中的 Player.log，不注册 read_player_log。

.. source:: Canvas 渲染校验候选状态
   :id: 9041cc73-ddbc-47e3-87e9-a92687490013
   :status: active
   :source: 当前会话用户消息

   需求记录：

   1. Canvas 格式解析通过后，使用正式 [Canvas 渲染] 检查候选状态。
   2. 候选渲染失败时拒绝写回，并交付实际诊断。

.. source:: MCP 补丁反馈、调用摘要与 HTTP 回归
   :id: b038b2b1-af30-4376-a757-15d4989dbdcd
   :status: active
   :source: GitHub Issue #164

   1. 补丁反馈使用同次候选分析与重读结果，交付实际修改的 [工程相对路径]、可定位诊断和变化，可预览的 Canvas 变更随响应返回原生 MCP 图片。
   2. 验证失败保留原字节，返回结果对应实际提交阶段。
   3. 查询、编辑和资产操作交付具名摘要，日志及侧栏共用同次状态、诊断和实体身份。摘要字段排除完整请求响应、源码、图片字节与凭据。
   4. 官方客户端通过真实回环 Streamable HTTP 验证连接、取消、完成及关闭。每次请求登记唯一终态并释放协议资源，取消和完成后的下一次请求正常处理，关闭端点时结束在途请求及连接。

.. source:: 标准 MCP 客户端连接与 GET 协商
   :id: e86ef366-b2c6-41f3-a38a-c5dcffcb8856
   :status: active
   :source: 当前会话用户消息

   1. 标准 [MCP] 客户端经 Streamable HTTP 完成连接与 GET 协商。
   2. 真实客户端回归覆盖 text/event-stream 的 Accept 协商和后续请求。

.. interpretation:: 工具调用一次交付实际结果和具名摘要
   :id: d1bb050f-f503-44fc-a302-78b4da875944
   :status: active
   :implements: b038b2b1-af30-4376-a757-15d4989dbdcd, e86ef366-b2c6-41f3-a38a-c5dcffcb8856

   从一次工具调用的执行顺序核对结果。候选分析和渲染在持久化前发生，拒写诊断按实际来源定位，写入路径来自成功执行的文件操作，派生刷新错误与提交结果分别表达。已有渲染图像属于本次工具结果。Host 从同次业务交付选取具名字段，记录层对日志与界面交付同一终态，不持有业务内容。客户端取消发生于另一 HTTP 请求，传输必须关联其会话内的在途调用，并在完成、取消和关闭时收束对应请求。原文要求真实协议与自动回归。

   原文中的 406 对应 SDK 的独立 GET 事件流协商。Toolkit 的工具响应和相关事件已经经请求对应的 POST 流交付。端点按协议表明独立 GET 流未提供，官方客户端继续完成初始化和工具调用，普通探测也不会进入 SDK 的协议错误回调。

.. interpretation:: 统一工具和插件的业务入口
   :id: b09b358a-8bde-4b30-a0ae-602e63619a83
   :status: active
   :implements: ff10540a-e45b-4da2-9b82-fdf5b424b2dc, 4d3cf559-2688-4b04-a12f-1ddd394fd930, 9041cc73-ddbc-47e3-87e9-a92687490013, 4daaa620-4afb-442f-b215-45a63f4bfc32

   旧版查询和编辑行为是恢复工程能力的参考。现役 MCP 和 LSP 从协议经过共享中间层触达实际工程，以查询得到当前实体、修改写回正式文件并刷新派生结果为验收依据。SDK 仍从通用视图读取。

   从调用方完成一次工程编辑所需的能力推导发布范围。标准 MCP 调用方用原生文件工具读取 VS Code 发布的视图及 SDK，Pi 原生读取在同一工作目录内按需生成内存视图。工程状态由宿主界面消费，工具列表和调用均移除工程状态与视图读取工具。标准 MCP 保留提交受管视图补丁的两个工具，Pi 使用原生编辑和写入。既有实体、诊断、调用图、重构和脚本测试属于共用业务。原始运行时与前端规范中的旧工具清单在此范围内由现行合同取代。

   用户明确要求完全抛弃视图编辑的 draft 机制。失败的编辑到本次调用为止，保存、读取、合并或恢复草稿均不属于迁移范围。编辑仍需要校验变更后才能写回，因此保留同一次操作中的内存候选用于校验和提交。

   Canvas 的文本可以通过格式解析但引用无效的资源。用户要求渲染检查候选新状态，因而实际渲染是写入前的验收条件。新增或修改的独立及内联 Canvas 渲染报错时，应拒绝整次编辑并保留错误诊断。

   玩家日志是游戏已经生成的文件，按最新要求由提示词引导 Agent 直接读取。旧版「旧版 MCP 读工具迁移清单」对 ``read_player_log`` 的「保持未迁移」由永久弃用取代，该工具从迁移范围和现役 MCP 清单移除。Toolkit 宿主日志沿用 :doc:`../vscode-frontend/specification` 的约定。

.. decision:: 用 Host 路由协议请求
   :id: cd4e6716-fde8-4df8-9e63-59a13bb9d147
   :status: active
   :implements: b09b358a-8bde-4b30-a0ae-602e63619a83, d1bb050f-f503-44fc-a302-78b4da875944

   工程状态、TS 与 TSX 转换、实体基准和候选提交已有唯一控制者。将工具接到 Host，可以沿用该状态及生命周期。若协议适配器读取文件或自行生成视图，会重复工程状态并失去候选写入和提交后重读。MCP 使用锁定的 SDK 注册请求及结果。共享工具注册层根据启动端提供的调用方身份逐个选择工具，再交给官方 SDK 注册。注册时选择工具，使枚举和调用天然一致。相比在各宿主内跳过整组工具或仅在客户端隐藏，登记每个工具的发布范围允许调整单项且直接约束调用。已配置的资产能力继续决定业务是否可用。LSP 使用标准客户端和服务端协议连接，进程内流共享已启动的 Host，协议连接关闭时仅释放自身资源。

   编辑使用已有候选完成同一次操作的校验和提交。草稿会为失败编辑增加一份内容及跨调用的失效和恢复状态，因此整个机制弃用。游戏已经写出 ``Player.log``，Agent 已有原生文件读取和搜索能力，由 QuillKit Skill 提示词指引读取，移除 ``read_player_log`` 专用入口。

   复用 Preview 与唯一 CPU 渲染器，对内存候选和实际资源执行完整渲染。它可以发现仅靠结构解析无法发现的资源或渲染错误。把检查放在候选提交之前，使失败直接阻止写入。渲染实际读取的依赖参与实体提交时的基准复核。

   成功反馈复用现有候选分析、CPU 渲染产物、工程操作和重读终态。工具用官方图片内容块交付 PNG，结构化结果保留路径、诊断和图片来源。HTTP 使用官方 SDK 会话关联独立 POST 上的取消通知和原请求。Host 使用该请求的取消信号收尾，SDK 继续交付工具终态，使用其原生事件流在每次响应后释放请求映射。直接中断 SDK 处理器会跳过终态发送，锁定版本的 JSON 模式将流映射保留至会话关闭。

   独立 GET 流没有服务端主动业务消息需要承载，选择 Streamable HTTP 允许的 405，保留官方 SDK 处理 POST 和会话删除。改写 Accept 会把普通探测变成长期事件流，并占用会话和连接。

.. design:: 视图读写、诊断和重构通过具名业务执行
   :id: 9aa17f6d-ade5-485c-8b86-0ef4f65c0046
   :status: active
   :implements: cd4e6716-fde8-4df8-9e63-59a13bb9d147, 0c48ab37-e408-4071-8ba9-01747c9585a2

   工具层逐项声明 [MCP] 和 [Pi 扩展] 的注册范围。标准 MCP 发布单条与批量补丁，Pi 使用原生文件工具读写视图。两端发布已接通的实体、诊断、调用图、脚本测试和重构工具，资产工具仍按实际能力注册。两端既不枚举也不接受 ``workspace_status`` 或 ``read_view`` 调用。标准 MCP 调用方以原生文件工具读取 ``temp/quillkit/`` 内的已发布视图及 SDK，Pi 用原生 ``read`` 读取内存视图或工程原文。Host 的内部工程状态读取供宿主使用。QuillKit Skill 的提示词指引 Agent 用原生文件读取和搜索工具直接查看游戏生成的 ``Player.log``。``read_player_log`` 不注册。用户在 VS Code「输出 → QuillKit」查看宿主日志。

    MCP 写操作在工作区全局写队列中顺序读取和提交。队列中的补丁直接按客户端提供的 old_string 在最新视图中匹配；仍唯一命中时继续提交，前序修改移除匹配时才返回匹配错误。实体文件版本冲突仍在事务提交边界核对。多步编辑任一步匹配失败时整个候选不写入。零件大纲重排用全体成员的排列生成脚本组清单和全局变量操作。编辑共用候选准备、提交和按实际重读刷新。内存候选仅供本次操作校验与提交。准备或校验失败时返回错误、保持源文件和视图原状，并结束本次操作。后续写请求从队列取得最新视图和实体状态。Toolkit 全面弃用草稿文件、跨请求草稿状态及草稿操作入口。

   格式解析通过后，Host 用固定视口和初始时间渲染候选中新增或改动的独立 Canvas 与脚本内联 Canvas。Preview 读取实际资源、调色板和宿主字体并调用正式 CPU 渲染。错误在提交前返回，源文件及派生视图保持原状。渲染读取的文件版本并入提交基准。成功提交的 Canvas 以预校验 PNG 作为同次工具响应的原生图片，图片来源与内容块依序对应。实际变更路径取自实体操作，诊断差异来自候选前后分析，提交后的派生刷新错误单独交付，无写入时图片列表为空。

   回环 HTTP 端点用 SDK 会话为同一客户端的请求和取消通知提供共同的作用域，请求与连接中断以及端点关闭联动至 Host。取消或完成后发送终态并结束对应 POST 的事件流。会话卸载先结束在途请求，再释放协议会话。端点关闭同时停止接入并收束所有会话。

   MCP 路径的独立 GET 在分配会话前返回 405，Allow 声明 POST 和 DELETE。官方客户端继续通过 SDK 处理初始化、工具枚举及调用，其他 HTTP 路径保留 404。

   LSP 文档同步提供工程相对路径、文本版本和取消信号。Host 与共享语言查询和诊断服务处理 BeScript 与零件 TS 的调用导航、悬停和诊断。BeScript 文档的链接、符号和语义高亮使用解析后的声明及调用范围。签名提示使用同次脚本绑定及 SDK 平台签名。TS 坐标使用转换结果的行映射，版本过期的结果不交付当前文档。

   .. code-block:: gherkin

      # language: zh-CN
      功能: MCP 批量视图编辑
        场景: 前序写入改变其他内容但目标匹配仍存在时补丁成功
          当 读取画布原文，修改名称的一处后仍用原文编辑另一处
          那么 画布二进制包含两次编辑后的名称 "左新 右新"
        场景: 批量编辑中途无法匹配时保留原文
          当 通过 MCP 修改画布名称 "原始" 并在下一步匹配不存在的文字
          那么 MCP 编辑返回错误，源文件字节与视图原文保持原值
        场景: 官方客户端在独立 GET 不可用时使用 POST
          当 官方 MCP 客户端完成初始化后协商独立事件流
          那么 独立 GET 返回 405，客户端能枚举两种补丁并查询调用图，退役的工具无法枚举或调用

.. implementation:: 连接 MCP 与进程内 LSP
   :id: f81b9b1b-0042-4fb9-9923-a72839e14b0c
   :status: active
   :implements: 9aa17f6d-ade5-485c-8b86-0ef4f65c0046

   ToolkitMcp 向 McpToolProtocol 传入端点的发布范围，各工具依同一张表进入 SDK。PiWorkspaceStartup 选择 Pi 的发布范围，PiViewTools 提供原生文件工具。侧栏通过标准 MCP 的实际枚举取得目录。ToolkitMcp 经 Host 使用 ProjectViews、ProjectEntities、Diagnostics、LanguageQueries 和 Editing。ExtensionLifecycle 启动标准 LSP 客户端并在 Host 之前结束连接。文件移动、脚本及变量改名、变量作用域转换、脚本删除及仓库操作、Canvas 抽取和内联及引用替换均生成实体操作。新建 Canvas 从 TSX 反向转换为二进制并生成 GUID 文件。重构计划与视图编辑复用实体候选提交和重读后的派生刷新。

   补丁处理在同一工具调用内完成候选准备与提交，准备失败直接交付错误。独立 Canvas 创建或更新，以及脚本新增或改动的内联 Canvas 在提交前复用正式 CPU 渲染，使用内存候选和实际资源。渲染错误结束本次操作，渲染读取的文件版本并入原提交基准。EntityChange 记录实际变更路径，Editing 从同次分析取得诊断差异，WorkspaceUpdates 保存预校验图片及派生刷新结果，McpToolProtocol 交付具名元数据和对应图片。HttpMcp 路由对独立 GET 返回 405，按 SDK 会话分发 POST、关联取消并结束作用域。正式 MCP 注册表不含草稿工具及 ``read_player_log``。``res/QuillKit/SKILL.md`` 指引 Agent 直接读取游戏生成的 ``Player.log``。

.. verification:: 通过正式协议验证真实读写
   :id: e542cfc6-e09c-4a4f-b1f3-687844a3147a
   :status: active
   :implements: f81b9b1b-0042-4fb9-9923-a72839e14b0c

    MCP 测试核对 HTTP 工具列表、Canvas 二进制写回、匹配失败和前序写入后仍可按原文命中的补丁。实体文件 revision 变化仍由提交事务核验。扩展产物测试从磁盘读取 SDK 与视图，核对脚本清单重排、Act 调用改名、仓库 GUID 与引用保护、变量作用域转换、内联 Canvas 与独立文件互转，以及从新 TSX 创建可重新读取的 Canvas。标准 LSP 请求验证定义与引用范围、文档链接、符号、语义高亮及签名提示，关闭文档后清除同步状态。

    ``test/modules/vscode-frontend/host.test.ts`` 通过真实 HTTP 工具枚举核对完整注册集合，其中没有 ``read_player_log`` 和草稿工具。``test/modules/toolkit-host/host-invocations.test.ts`` 验证前序写入未改变目标原文时补丁提交成功，前序编辑移除后续匹配时才失败并保留已提交 Canvas 字节。格式合法但引用损坏贴图的单条、批量和创建请求收到 CPU 渲染解码错误，已有正文、伴生及派生视图保持原字节，新建文件未产生。``test/modules/toolkit-host/semantic_read.test.ts`` 验证内联 Canvas 候选通过转换后因缺少资源被拒写，随后合法候选可提交。日志读取路径以 QuillKit Skill 的正文为依据。

   Host MCP 测试检查真实写回路径、同次原生 PNG 的尺寸、无写入时空路径和无图片。语义测试以两个零件共享的仓库脚本核对候选诊断的文件及行、准备阶段零写入、悬空调用实际落盘，以及修改和清除悬空调用时其他文件和诊断只交付数量。官方 Streamable HTTP 客户端连接实际回环端口，等待工具进入 Host 后取消，检查原 POST 结束、唯一取消终态、后续工具成功，并在第二个在途工具期间关闭端点，核对清理与新连接拒绝。

   host.test.ts 验证普通 GET 和标准事件流 GET 均返回 405，标准 SDK 客户端仍能初始化、枚举标准工具、查询调用图，并拒绝两种退役工具。Pi 发行包测试通过真实会话调用共享的实体查询，并通过回环客户端验证被排除的工具无法枚举或调用，再用 Pi 原生工具读写实际工程。运行时 BDD 重放同一会话的独立 GET 和 POST 工具查询。

.. source:: LSP 同代语义发布与源码打开
   :id: 353817a5-1311-4ccd-8d19-94899a19b687
   :status: active
   :source: 当前会话用户消息

   1. 每个文件代发布时固定准备 [BeScript] 语言数据，复用已有视图与分析结果。
   2. 语言数据与同代视图一起交付，首次打开文档即可使用。
   3. 同一代复用，换代整体淘汰。

.. interpretation:: 按文件代固定发布语言数据
   :id: a03cf19d-a35e-42c0-85cc-2360b75ce462
   :status: active
   :implements: 353817a5-1311-4ccd-8d19-94899a19b687

   文件代发布固定触发语言投影。语言服务取得与视图相同的语义、源码布局和视图映射，跨请求复用至文件代结束。

.. decision:: 按已发布快照复用整库语义
   :id: 8d2aea13-c4ed-496b-a087-4af7323fbcf3
   :status: active
   :implements: a03cf19d-a35e-42c0-85cc-2360b75ce462

   每次文件代发布固定触发 [BeScript] 语言投影。语言查询与诊断复用实体层持有的同代零件 Context、脚本绑定、符号表和完整调用图。LanguageQueries 同次取得视图产品和语义引用，预先计算来源布局、符号、链接、区分全局变量与局部变量的语义着色及零件 TS 文档结构，随文件代整体释放。

.. design:: 发布同代语言投影并在 BeScript 文档打开时复用
   :id: 8336f1d6-edee-4800-8c8d-5808c9104506
   :status: active
   :implements: 8d2aea13-c4ed-496b-a087-4af7323fbcf3

   WorkspaceUpdates 在视图发布时调用 LanguageQueries.publish，建立本代语言索引。标准 LSP ``textDocument/didOpen`` 登记文档并定位来源。查询只消费已发布结果，文档文本、版本及请求取消遵循语言查询合同。

   .. code-block:: gherkin

      # language: zh-CN
      功能: BeScript 打开时复用已发布语言语义
        场景: 打开源码后首次查询复用已准备的整库语义
          当 通过标准 LSP 打开 BeScript 文档
          那么 首次查询前 Host 文档准备完成，查询返回该源码的方法符号

.. implementation:: 按文件代发布整库语义与着色
   :id: 075aea45-3cb3-4920-9a0f-eadf32c26f96
   :status: active
   :implements: 8336f1d6-edee-4800-8c8d-5808c9104506

   LanguageQueries.publish 从同一份 ViewGeneration 获取语义与视图引用，并预先计算脚本来源布局、符号、链接、区分全局变量与局部变量的语义着色及零件 TS 文档结构。Host 在文档定位和查询时使用同代发布结果，订阅、打开与关闭文档均不重复组装语义。

.. verification:: 打开文档与跨请求复用同代语义快照
   :id: 1ad79809-5fca-44ac-a85c-16a6da375576
   :status: active
   :implements: 075aea45-3cb3-4920-9a0f-eadf32c26f96

   ``test/bdd/frontend/LanguageBehaviorSteps.ts`` 通过真实 Host 和标准 LSP 打开 BeScript 文档，等待文档准备完成后查询方法符号，确认首次请求前已完成语义准备。``test/modules/vscode-frontend/language.test.ts`` 核对定义、诊断和语义 token 请求复用同一实体快照，并在修改实体源码后连续查询导航，验证新快照只装配一次；关闭和重开遵循文档同步生命周期。

视图读取与全工程 Lint
---------------------

.. interpretation:: 视图请求处理发布时序，Lint 减少重复工作
   :id: fd1cc0ae-327b-4f07-a6cd-2165371e15d2
   :status: active
   :implements: 63cb92b7-929e-4d07-bc15-841c98480762

   已发布的合法路径应交付正文或同代生成错误。源文件变更到监听批次发布之间存在时差。查询可以返回已交付正文，或等待已进入队列的刷新。路径在读取的文件代中缺失时，提示具体目标路径。Lint 性能以同一工程和同一 [MCP] 结果为比较边界，保留规则、定位、过滤及编译诊断，消除跨布局和跨调用的固定字体开销。

   常驻诊断随 Host 打开、工程变更和关闭运行。读取只消费工作区的完整诊断批次，不能作为持续诊断的触发条件。
   初始工程和每个已发布的 [工作区文件代作用域] 各触发一次完整 [BeScript Lint] 及增量 [TypeScript 编译诊断]。同一批次连续十次读取都复用该结果。重复刷新事件不能为同一文件代制造额外计算。

.. decision:: 复用工作区刷新和文字测量会话
   :id: fe186b84-05f8-4ebd-a7a6-bdabaae1650f
   :status: active
   :implements: fd1cc0ae-327b-4f07-a6cd-2165371e15d2

   Host 已拥有实体差异核对、派生发布及批次许可。读取与已开始的发布批次共用队列。监听交付事件之前以当前已发布文件代为依据，按路径交付正文、生成错误或缺失提示。查询复用发布结果，避免重复扫描磁盘或生成产物。

   文字检查每次创建会话都可能重新注册固定字体。静态资源服务在工作区范围复用渲染会话已有的惰性字体提供器，工作区关闭时释放。布局检查同步完成并独立收取诊断。后端初始化不再为验证字体额外注册后丢弃，实际排版按已有字体契约注册和验证。

   Host 已调度初始视图、文件监听和提交刷新。由同一调度通知诊断服务，保持一个合并变更的后台消费者，避免每次查询重新扫描或监听相同工程第二次。驻留的增量编译程序随诊断批次更新。

   固定 SDK 语义声明与其 TypeScript 文件投影、Canvas 节点类型、渲染参考、编译配置和发行字体由工作区静态资源服务装配一次并在服务存活期间复用。工程仓库、公开逻辑、工程调色板、[零件 TS 视图]和 Canvas TSX 取决于实际工程文件，沿用现有派生声明按文件代更新。

.. design:: 读取已发布视图与 Canvas 文字批量诊断
   :id: 26fe97c4-a84f-4c51-8d22-088ea24e9b2a
   :status: active
   :implements: fe186b84-05f8-4ebd-a7a6-bdabaae1650f

   Host 在工作区发布队列中读取当代视图。正在发布时等本批结束，按路径交付结果或生成错误。目标未声明时报告路径缺失。读请求不探测磁盘或触发新的生成批次。[MCP] 的 ``view_path`` 相对 ``temp/quillkit/``。

   ``read_lint`` 的 Canvas 字号检查在工作区范围复用一份惰性文字测量会话。首次需要排版时注册字体，各布局同步检查，完成后提取本布局的诊断。诊断仍绑定独立 Canvas 文件或内联脚本位置，会话由 Host 生命周期释放。

   启动后异步形成初始诊断。每个已发布的源文件代计算一次完整 Lint 与增量编译，单独纠正派生文件时沿用同一代诊断。较新的通知使过期结果退出发布资格。等待中的请求共享最新批次。已有结果的重复请求直接分页和投影，同一代连续十次 ``read_lint`` 不增加 Lint 计算或固定资源装配。Host 关闭时取消后台诊断并释放其资源。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 宿主视图读取与 Canvas 文字诊断
        场景: 外部创建布局由监听批次发布
          当 在运行中的工程确认未发布视图缺失，再写入独立 Canvas 并等待派生文件
          那么 视图正文显示布局名 "新建布局"

        场景: 首次读取内存视图使用已提交的修改
          当 在首次宿主读取内存视图前通过 MCP 修改已有 Canvas
          那么 视图正文显示布局名 "修改后"

        场景: 同一字体的多份布局分别定位字号警告
          当 通过 MCP 读取两个使用同一字体的超高字号布局的警告并重复读取十次
          那么 字号警告分别定位到 "a.canvas" 和 "b.canvas"

.. implementation:: Host 读取协调与工作区字体复用
   :id: ee28edb0-f66f-4378-9f30-adb5bb6354d7
   :status: active
   :implements: 26fe97c4-a84f-4c51-8d22-088ea24e9b2a

   WorkspaceUpdates 通过同一队列协调 ProjectEntities.refresh、派生发布和 ProjectViews 读取。ProjectViews 按路径交付当前文件代的产物、生成错误或类型化缺失。ToolkitMcp 交付路径说明与公开缺失提示。WorkspaceUpdates 启动工作区诊断消费者并在刷新后通知。DiagnosticsService 合并通知、等待完整结果并跳过过期批次。同一代消费者只调用一次脚本 Lint 和增量编译，MCP 请求只投影已经完成的结果。
   StaticWorkspaceResources 在工作区 Scope 一次装配固定支持正文和文字检查会话。ProjectViews 逐代复用固定支持正文，将动态工程视图交给声明、对照和交付流程。WorkspaceUpdates 在源文件代变化并发布视图后通知诊断消费者。仅纠正派生文件的事件沿用本代诊断。

.. verification:: 真实 MCP 发布竞态与字体工作量
   :id: e3576903-3402-4fde-9638-008f368f07ea
   :status: active
   :implements: ee28edb0-f66f-4378-9f30-adb5bb6354d7

   行为场景检查文件模式中未发布路径的缺失提示和外部落盘后经监听发布的 Canvas 正文，以及内存模式中 MCP 补丁后交付的视图正文。Host MCP 回归暂停新视图发布，在实际发布期间请求目标并核对交付正文和未知路径的公开提示。以 16 份真实 Canvas、发行字体和 SDK 声明验证 Host 打开后且首次 MCP 调用前已运行一代诊断；以真实 CanvasKit 排版调用及 TypeScript 配置文件读取分别计数。同代连续十次读取后，两种计算及字体注册次数都保持不变。修改一个真实 Canvas 文件后，完整 Lint 与编译各增加一次，动态 TSX 和字号诊断跟随新文件代，固定 SDK、节点类型、渲染参考和编译配置复用原文，再连续十次读取不增加计算次数。

补丁全量替换与 TypeScript 编译诊断
----------------------------------

.. source:: 废除批量替换限制并补齐 TSC
   :id: 03aa4f17-2fe1-4bd8-88be-26b3da0168e3
   :status: active
   :source: 当前会话用户消息

   1. 单点及批量补丁均允许 replace_all，按实际命中范围替换。
   2. read_lint 同时交付 [BeScript Lint] 与 [TypeScript 编译诊断]。

.. interpretation:: 补丁入口语义一致并交付标准编译诊断
   :id: facb3936-adae-4f31-af9b-9e17b0d4f524
   :status: active
   :implements: 03aa4f17-2fe1-4bd8-88be-26b3da0168e3

   两个补丁入口都支持全量替换，废除批量入口单独禁止该选项的规则。批量逐条应用，与独立编辑共享 :doc:`patch-matching` 的匹配规则。标准 TSC 诊断加入现役 ``read_lint``，与脚本和调用图诊断同时交付。实现可以复用 TypeScript 编译器进程内增量能力。

.. decision:: 复用补丁匹配器和标准 TypeScript 编译器
   :id: 33bd1f2b-e5b5-4ae1-977b-b341958b56ad
   :status: active
   :implements: facb3936-adae-4f31-af9b-9e17b0d4f524

   单条和批量已共用请求字段与匹配器，通过协议行为验证确保全量替换在两个入口都可用。旧版每次启动全局 tsc，再解析命令行文本。选择工作区级的 TypeScript 原生增量诊断程序，以固定生成的 ``temp/quillkit/tsconfig.json`` 和同代产物为编译输入，直接读取结构化诊断。同一工作区复用程序及未变化文件的语义检查。

.. design:: 全量替换与工程编译诊断
   :id: f85731eb-5be6-4528-97fb-a68f5b115dbf
   :status: active
   :implements: 33bd1f2b-e5b5-4ae1-977b-b341958b56ad

   ``patch_mech_view`` 接受 ``replace_all``，``patch_mech_view_multiedit`` 的每条编辑各自接受该字段。默认要求唯一命中。全量替换处理换行归一化后的全部非重叠精确命中，下一步使用本步结果。任一步失败终止整个补丁。两入口共用 :doc:`patch-matching` 的阶段和原文区间规则。

   ``read_lint`` 保留脚本与调用图结果，同次返回独立的 ``tsc`` 区段，复用严重度、起点和上限。TypeScript 解析 Host 生成的固定配置并编译同代派生文件，交付编译配置、语法和语义诊断，保留标准诊断码及文件的一基行列。程序由 Host 持有，关闭时释放，编译过程零输出。

   .. code-block:: gherkin

      # language: zh-CN
      功能: MCP TypeScript 编译诊断
        场景: 独立交付实际工程编译诊断及文件位置
          当 以含下列 BeScript 的工程启动 Host 并通过 MCP 读取编译错误及单条分页
            """
            begincodeV2
            name:Start
            lines:
            Float score=fun create.string(String 文字)
            endcode
            """
          那么 单条分页保留载体视图的编译诊断码 "TS6053" 和位置 1 行 22 列

.. implementation:: MCP 补丁与编译诊断入口
   :id: 6c10f901-b679-442c-85ed-f583f325fcc2
   :status: active
   :implements: f85731eb-5be6-4528-97fb-a68f5b115dbf

   ToolkitMcp 的单条与批量入口共用 PatchMatcher 和 Host 候选提交。DiagnosticsService 在源文件代发布后调用 TsCompilerDiagnostics，复用 TypeScript 的 SemanticDiagnosticsBuilderProgram。Host 的 ``readDiagnostics`` 读取该批次。ToolkitMcp 对两组诊断分别应用同一筛选及分页参数。

.. verification:: 精确替换和编译诊断的协议回归
   :id: 7c734ebb-707f-4d9d-96d3-45893d4e6622
   :status: active
   :implements: 6c10f901-b679-442c-85ed-f583f325fcc2

   Host MCP 测试通过两种补丁工具执行真实 Canvas 写回，检查全部替换、后续编辑用转义形式定位前一步写入的实际字符，以及失败后的原始字节。格式合法但引用损坏资源的两类补丁均返回渲染错误，正文和伴生文件原始字节保持一致。BDD 通过 ``read_lint`` 检查已发布载体视图引用缺失的原生诊断码及行列，并从同批诊断中按错误分页。

MCP 原文参数与使用说明
----------------------

.. source:: MCP 原文参数与工具描述
   :id: 59a2c88c-2611-4762-b512-1d7e1682b9ee
   :status: active
   :source: 当前会话用户消息

   1. [MCP] 参数按原文传入，由协议序列化处理转义，工具描述明确该约定。
   2. 接口行为测试覆盖特殊字符和原文往返，描述按使用者视角核对可读性与旧版有效信息。

.. interpretation:: 从调用者手上的原文出发
   :id: 7d5317f0-4e5b-48de-9978-9434b87ee3ca
   :status: active
   :implements: 59a2c88c-2611-4762-b512-1d7e1682b9ee

   从调用者怎样找到参数、怎样选工具和怎样验证结果出发：路径、名称、提示词和正文按其原值传入，JSON 编码由客户端处理。补丁直接使用读取到的源码拼写。描述应说明调用所需的路径基准、输入来源、匹配方式及写入条件；对照旧版找回仍适用的用法，实际行为已经变化的地方说明现行用法。用正式客户端请求和业务结果检验原文，而不是检查实现字符。

.. decision:: 原文通过标准参数和业务入口
   :id: 3b0f445d-d53e-43b3-b6d4-f11691dc5d40
   :status: active
   :implements: 7d5317f0-4e5b-48de-9978-9434b87ee3ca

   标准 SDK 已负责传输编解码，业务入口已接收普通字符串。额外编码层会改变字面值并混淆 TS/TSX 源码自身的语法。使用 SDK 公开的工具描述和 Zod 参数说明，将各入口共通的原文规则放在注册处，参数的边界和示例放到相关工具。旧版注册表用于核对操作信息，运行时查询与编辑语义使用现行合同。

.. design:: MCP 工具描述说明原文及操作边界
   :id: 706d3a28-288e-4f2d-bccb-74694db61942
   :status: active
   :implements: 3b0f445d-d53e-43b3-b6d4-f11691dc5d40

   字符串参数规则按 :doc:`mcp-payload` 在服务初始化时说明一次。路径注明相对于工程根还是 ``temp/quillkit/``；代码片段保留当前视图的换行、缩进和标点，名称使用对应工程实体的原名。实体名称查询按字面子串，补丁批量逐步匹配且整组通过后写回。工具描述说明创建 Canvas 的入口、来源行号的基准和重构的作用范围，SDK 从只读视图查阅。

   .. code-block:: gherkin

      # language: zh-CN
      功能: MCP 工具枚举及原文查询
        场景: 名称参数中的方括号作为文字匹配
          当 通过 MCP 枚举工具后用 "[图标]" 查询 Canvas 原名
          那么 工具说明原文参数规则，查询只找到 "界面 [图标].canvas"

.. implementation:: 通过正式工具注册交付说明
   :id: 4da4bef0-4c2e-45cb-8eee-ec518329e1f0
   :status: active
   :implements: 706d3a28-288e-4f2d-bccb-74694db61942

   ToolkitMcp 使用 SDK 初始化说明交付共用原文规则。McpToolProtocol 声明共享路径和原名参数。ToolkitMcp、McpRefactors 与 McpAssets 为当前视图、查询、重构及素材参数登记可操作的说明。原文沿 SDK 参数进入现有 Host 调用。

.. verification:: 从回环 HTTP 验证原文调用
   :id: 84943ebe-9446-4ca7-913a-7d257aeab85b
   :status: active
   :implements: 4da4bef0-4c2e-45cb-8eee-ec518329e1f0

   ``mcp-original-text.test.ts`` 用官方 HTTP 客户端创建、读取、单条修改及批量修改包含中文、表情、引号、反斜杠和换行的 Canvas；比较写回的二进制，并用括号字面查询核对返回的原样路径。前端 Host 测试从正式初始化响应验证原文参数说明。

脚本组生命周期与语言查询缓存
----------------------------

.. source:: 脚本创建、相对路径与 LSP 响应
   :id: 2c0179ec-eb52-4bfe-a243-5fa292d6ddb6
   :status: active
   :source: 当前会话用户消息

   1. 新建 [方法] 最终创建真实 .code 文件，首个或最后一个脚本的变化同步维护脚本组和 list.json。
   2. 内部路径采用 [工程相对路径]，统一使用 /，单独的点表示工程根目录。
   3. [语言服务器协议] 的上游复用同次计算与有效缓存，真实请求测试覆盖打开源码的响应时间。

.. interpretation:: 从写回文件和打开脚本的结果验收
   :id: 739f0fea-bbed-4f85-8942-6aafcb95e722
   :status: active
   :implements: 2c0179ec-eb52-4bfe-a243-5fa292d6ddb6

   从调用者的两条路径检查：新增方法后，实际源码和清单须同时存在，后续增删须保持方法和文件一致；打开同一工程版本的源码时，语言结果应重用工程语义，工程发生变更要交付新结果。工程根路径规则集中在使用说明中。删除最后一项时移除该组是生命周期的实现选择。

.. decision:: 复用实体事务和已发布快照
   :id: e5d7e67c-146b-4d9b-8118-0d1df7972f3c
   :status: active
   :implements: 739f0fea-bbed-4f85-8942-6aafcb95e722

   TS 转换已保留旧方法的绑定，但新方法缺少绑定；用现有视图的自定义方法语法及事件注册确定新内联方法的归属。由实体候选统一提交源码与清单，避免逐文件保存产生中间状态。每个语言请求之前重复生成工程符号表和调用图；选择由文件代持有唯一的语义组装结果，避免在各 LSP 请求分别保留同一份工程分析。候选验证继续使用其严格读取入口。

.. design:: 完整脚本组写入和工程语义复用
   :id: b0c4794e-fee7-451f-935a-7014bf99fc01
   :status: active
   :implements: e5d7e67c-146b-4d9b-8118-0d1df7972f3c

   新内联方法使用正式 BeScript 视图语法，写成所属自定义或事件脚本组的 BeScript V2 文件。新增首条时一并创建组与清单，后续追加或删除同时更新源码和有序清单；删除最后一项移除该组。仓库绑定的删除仅解除引用。QuillKit Skill 说明工程相对路径及根目录的写法。

   共享语言语义缓存只保留一个已发布快照，查询同一快照复用语义结果；新快照重新计算，失败结果不长期留存。视图参考与语言服务使用同一缓存。LSP 仍校验文档版本和文本。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 零件自定义脚本组生命周期
        场景: 新建首个方法并删除最后一个方法
          当 通过 Host 的零件视图创建首个自定义方法 "首次"，再删除该方法
            """
            public 首次 = BeScript({ name: "首次" })(() => {});
            """
          那么 新增时写入只含 "首次" 的清单和下列 V2 源码，删除后移除整组
            """
            begincodeV2
            name:首次
            lines:
            endcode
            """

.. implementation:: 接通转换、实体操作和共享查询
   :id: 65e4c32d-fc77-4e5d-8b0f-f55e701699f3
   :status: active
   :implements: b0c4794e-fee7-451f-935a-7014bf99fc01

   DeviceTsConverter 绑定新增方法；DeviceEntity 和 ChangePlan 将源码及清单交给 EntityOperations 的同一候选树。EntityGeneration 在文件代内持有一次语义组装结果。LanguageQueries 和 ProjectViews 消费其结果。

.. verification:: 方法增删与重开文档回归
   :id: 57f531b3-ec20-475c-b8f9-334f5c80bdaf
   :status: active
   :implements: 65e4c32d-fc77-4e5d-8b0f-f55e701699f3

   ``mcp-script-lifecycle.test.ts`` 通过真实工具创建、追加、删除及重建，检查源码、清单、目录与大纲。标准 LSP 测试在多个请求与关闭重开后核对工程语义只组装一次；真实修改被引用文件后，检查导航行号更新且工程语义只重新组装一次。

受管实体的视图补丁
------------------

.. interpretation:: 按视图作用范围创建和编辑源实体
   :id: 0f586137-461f-468e-8b9f-160ad9db258b
   :status: active
   :implements: 2c9f4174-0bc1-443a-8740-35d6d9cbce1c

   从空工程发起补丁并继续编辑新建实体。地图和机械由结构视图声明，零件的 ID、类型与属性也由该结构声明。零件 TS 视图的补丁写入方法和变量，即使该零件尚无脚本组或变量文件。仅移除用户点名的独立文件重命名入口。

.. decision:: 复用结构与零件视图的事务
   :id: 14ee2d5b-fcff-438a-a036-854d593c9495
   :status: active
   :implements: 0f586137-461f-468e-8b9f-160ad9db258b

   结构视图已有载体、索引和零件元数据编解码，零件视图已有依赖类型和 SDK 的脚本转换及变量操作。复用这两层和同一候选提交入口，由 Host 按目标存在状态决定新建，协议层提供明确的空原文创建意图。删除通用文件移动重构分支，实体层的移动操作仍用于脚本重命名和载体结构写回。

.. design:: 空原文创建与新建载体后续补丁
   :id: 7dcbbc4b-567b-423c-8994-d749ad57b3e7
   :status: active
   :implements: 14ee2d5b-fcff-438a-a036-854d593c9495

   单条补丁以空原文、完整正文且未启用全量替换表达创建。合法的未占用载体视图创建原生载体、GUID、索引和正文声明的零件，后续在载体的 children 写入零件增删与属性修改。提交后发布新零件 TS 视图，由该视图按原有转换和提交规则增删改方法和变量。删除最后一个变量清空原有变量表。已有视图通过非空原文编辑，空原文请求不得覆盖已有实体。工具枚举移除独立文件重命名。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 用 MCP 视图补丁从空工程创建实体
        场景: 编辑新建机械和地图
          当 用补丁新建地图和机械，再编辑新机械的零件、方法和变量
          那么 新建和修改写入原生工程，删除后清空变量表并移除方法组和载体文件

        场景: 非法创建保持空工程
          当 用下列声明尝试非法创建，分别检查诊断并确认工程目录只有设置文件
            """
            export default { kind: "mech", name: "ship", children: [] }
            """

        场景: 保护已发布机械
          当 对新建机械重复创建并提交已失去原文匹配的补丁

        场景: 退役独立重命名
          那么 独立文件重命名工具无法枚举或调用

.. implementation:: 协议和编辑层共用视图目标判定
   :id: 387da75a-4ed9-4728-9938-69336ef5efd2
   :status: active
   :implements: 7dcbbc4b-567b-423c-8994-d749ad57b3e7

   ToolkitMcp 将创建意图与原文匹配传入 Host.patchView；Editing 对载体和 Canvas 的源实体决定创建或编辑，并用原结构操作和零件转换准备候选。McpRefactors 与 ChangePlan 移除独立文件重命名及其动作。

.. verification:: 从空工程验证正式 MCP 写回
   :id: 7583d981-bc5e-4bc6-9fdf-ebf690e6ce9a
   :status: active
   :implements: 387da75a-4ed9-4728-9938-69336ef5efd2

   RuntimeMcpSteps 调用真实 MCP 工具，检查原生载体、零件字段、脚本源码和清单、变量文件以及删除行为。非法目标的三种拒绝均比较返回的业务诊断和工程目录。已发布机械的重复创建和原文无法命中的补丁均比较完整源文件与视图原文。正式工具枚举和调用共同验证独立文件重命名已退役。
