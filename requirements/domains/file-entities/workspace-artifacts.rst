工程派生产物
============

.. source:: 工作区生成面与代码仓库能力对齐
   :id: dabe45c5-7597-497b-b1b1-973328cea438
   :status: active
   :source: 当前会话用户消息

   1. [派生产物] 覆盖 [SDK 声明]、[Canvas 渲染] 参考、[代码仓库] 视图、工程公开方法和 GUID 索引，明确每项职责、路径、引用与消费者。
   2. 同输入逐项对照旧版产物清单、结构和内容，明确差异范围，未声明差异报告具体路径并失败。
   3. [Canvas TSX 视图] 使用原生节点类型，数值与转换保持字节级保真，旧展示提示按实际信息需要精简。
   4. [Canvas 预览] 按真实依赖使用资源，其他 [零件 TS 视图] 保持约定结构，[代码仓库] 参考保留原指令投影。
   5. 存在性、类型引用、导航和资源解析通过实际工程编译与跳转验收。

.. source:: 零件生成成员的命名隔离与差异豁免
   :id: aa601cf5-83a5-4b3d-981e-b6dd5ec13451
   :status: active
   :source: 当前会话用户消息

   需求记录：

   1. 零件 TS 视图将全局变量集中到类型内部的对象，避免与方法和事件成员重名。
   2. 事件和新增全局变量使用与 BeScript 名称空间隔离的 TypeScript 标识符。
   3. 由此产生的命名差异进入对照测试的明确差异集合。
   4. 方法级 JSDoc 保留块壳和一行工程相对路径字段，例如 ``sourcePath: main.map_/2/scripts/TargetAppearance.code``。

.. source:: 工程支持文件的依赖、编译与渲染规则参考
   :id: 18b694ac-74a6-4422-99d0-8ccb08ede19a
   :status: active
   :source: 当前会话用户消息

   1. [Canvas 渲染] 参考统一交付到 temp/quillkit/bescript_reference/CanvasRenderer.ts，独立声明输入输出与类型，关键源码注释说明布局、绘制和动画规则。
   2. 参考与其他支持文件在实际工程配置下编译通过，按真实依赖交付必要支持资源。
   3. [BeScript Lint] 无错误的 TS 与 TSX 视图只产生实际脚本生命周期对应的标准诊断。
   4. 参考摘录由真实实现生成，完整产物树核对文件存在性、结构及编译结果，发行运行代码继续压缩混淆。

.. interpretation:: 保留工作区生成产物承担的能力
   :id: aba08cfa-09a9-4759-9ed4-b2743b45e83f
   :status: active
   :implements: dabe45c5-7597-497b-b1b1-973328cea438, 18b694ac-74a6-4422-99d0-8ccb08ede19a, aa601cf5-83a5-4b3d-981e-b6dd5ec13451

   以旧版的文件职责、内容结构、引用关系及实际消费者核对迁移。平台资料查询、TS 类型检查、全工程自定义逻辑声明、零件位置索引、代码仓库浏览和 Canvas 展示各有用途。代码仓库保留一份 GUID 对应的源码，各引用保留各自零件绑定，并在各自视图内展开为可编辑脚本。直接浏览仓库还须列出尚未引用的独立脚本。工程文件模式由 Host 交付和维护派生文件，内存模式经同一读取入口交付内容。

   以旧版在同一工程输入上实际发布的完整产物树为验收基准。现行 TSX 声明按实际相对路径和职责验证。其他产物的相对路径、存在性及内容逐项一致。清单或内容出现其他差异时，测试应报告具体路径并失败。固定文件的删除恢复仍以实际文件验证。代码仓库索引与 GUID 索引分别以实际跳转和资源解析验证用途。

   Agent 需要可查阅的布局、绘制和动画规则，工程内的节点声明需要独立编译。用户要求恢复渲染参考，并允许将原目录并入现有参考区，因此将节点声明与带关键实现注释的 ``CanvasRenderer.ts`` 一起交付至 ``bescript_reference/``。发行包继续压缩和混淆运行代码，参考摘录由构建期生成并编入模块，按工作区可读参考与包内源码暴露各自的交付位置验收。以目标工作区生成配置编译全部支持文件，应产生零诊断；一起编译 lint 无错误的 TS 与 TSX 视图时，允许实际由脚本生命周期引起的特定标准诊断，不能出现由派生产物构造或缺失依赖引起的诊断。

   TSX 按现行代码节点类型生成，允许省略旧提示文字，结构与链接按实际消费者验收；数值及转换保真遵循 :doc:`../canvas-conversion/specification`。全局变量归入零件类型内部的一个对象，事件也使用类型内部成员；生成成员的名字必须与 BES 名字隔离。方法的 JSDoc 保留块边界，正文只交付脚本的工程相对源路径。对照测试接受内联 TSX、声明、访问及事件注册引用的授权变化，以及方法 JSDoc 的精简；其余零件 TS 字节、CodeRepo 原文投影及其他 TS 输出仍按旧版核对。

.. decision:: 复用当次实体与固定 SDK 发布参考产物
   :id: 4b561764-2c2d-4bcb-b000-965330db5fb0
   :status: active
   :implements: aba08cfa-09a9-4759-9ed4-b2743b45e83f, f3997fb5-9934-49fd-b985-c3e122933a7a

   以发行 SDK 为平台资料和签名输入，SDK 声明与转换共用旧版压缩双射。全工程声明复用同次语义分析中解析后的脚本签名，仓库视图和零件视图复用同一脚本实体及 GUID 关联，位置索引使用同次打印位置。统一刷新边界发布完整产物树。对照固定旧版提交实际生成的文件清单和原始字节；测试运行只使用已记录的旧版期望和新版 Host，不依赖另一个运行时或远端分支。

   Skill 的 Canvas 指南解释用户可观察的锚点、尺寸、裁剪、绘制和 Spine 规则。复用原有 TypeScript AST 摘录方式，将关键执行方法投影为行注释，与独立接口声明共同构成渲染参考。开发宿主从同份源码生成，构建入口提前调用同一生成器，并以 esbuild 的模块加载钩子将生成结果编入运行模块。这样在现有压缩链内保留工作区可读参考，发行宿主直接交付文本。Host 仍在 Node 中调用共享渲染器生成 PNG。

   全局对象使用 TypeScript 私有标识符 ``#globals``，普通脚本继续使用普通标识符。事件函数保留在已有的静态注册位置，按所属事件和脚本绑定区分身份。固定旧版产物独立保存，测试在预期侧逐项应用用户批准的差异，实际产物按原字节比较。

.. source:: 整个 Toolkit 区域声明式全量重建
   :id: 1e165c0e-6f2f-47cf-b6f4-5197d157a851
   :status: active
   :source: 当前会话用户消息

   1. 整个 Toolkit 派生区域由同次工程状态声明完整目标树，包含视图、预览、参考、索引和编译配置。
   2. 刷新沿唯一生命周期和单向数据流核对并交付，用户测试保留区按其所有权管理。

.. source:: 真实并发、立即发布与整目录覆盖
   :id: 0a31b614-f17c-40e5-b94a-ab68763d6d4c
   :status: active
   :source: 当前会话用户消息

   1. 独立 [派生产物] 在资源预算内并发生成，就绪后立即写入各自目标路径。
   2. 已有文件字节一致时短路写入，专用生成目录按完整声明删除多余文件。
   3. CPU 密集工作在线程池执行，IO 异步调度，避免无依赖的串行与等待。
   4. [LikeC4] 声明函数线程归属，真实入口测试核对线程身份、并发重叠、落盘时序和资源成本。

.. source:: 修复自身因素造成的派生刷新刷屏
   :id: bad7dd46-8ecd-4518-bce2-1a558f93bc38
   :status: active
   :source: 当前会话用户消息

   1. 生成期间实际源状态变化时，过期计算由统一刷新生命周期收敛到最新代。
   2. [实体]、图片投影和视图发布按实际读取基准复核，修正工具自身引起的连续失效与重复报错。
   3. 回归测试覆盖源变化、取消及最新代发布。

.. interpretation:: 完整声明的范围与单项就绪的时序
   :id: 8d09ee31-64ae-431f-b853-d8c0fe29f043
   :status: active
   :implements: 0a31b614-f17c-40e5-b94a-ab68763d6d4c

   整目录覆盖决定一次刷新应核对的全部路径。每个产物只等待其输入、目标路径和实际依赖；独立产物及目录分支在资源预算内同时推进，使整次刷新尽早完成。已有目标字节一致时结束该项而不写入。专用生成目录和前端安装的专用 Skill 目录删除完整声明外的旧内容；共享目录和共享配置继续遵守各自所有权。CPU 密集任务须使用实际工作线程，文件 IO 使用异步有界调度。LikeC4 为函数登记线程约束，测试通过真实函数入口核对线程身份、重叠执行及落盘时序，架构声明和实际执行必须双向对齐。

.. interpretation:: 整个 Toolkit 区域使用一份完整声明和一个生命周期
   :id: 14bd319d-4fcb-44d5-b4d2-ad12a6e5709c
   :status: active
   :implements: 1e165c0e-6f2f-47cf-b6f4-5197d157a851, bad7dd46-8ecd-4518-bce2-1a558f93bc38

   整区覆盖包含视图、预览、参考声明、索引、渲染支持与编译配置。用户随后在同一根下划出测试源码保留区，见 :doc:`../toolkit-runtime/game-script-testing`。旧版由同一工程模型驱动期望树重建和统一保存，读取复用已生成的产物。每次重建由同次源快照声明整棵派生树，再与整个派生区域的实际树对照；触发路径不裁剪重建范围。各格式的差异只体现在声明的来源、依赖、产物和转换。

   每一批计算只消费声明绑定的文件代。首次发布期间收到的源变化由启动流程领取并刷新，后续事件由同一工作区监听循环消费。Host 读取使用当前已交付的产物和按路径登记的生成错误。

.. decision:: 由一份工作区视图声明驱动对照与交付
   :id: d2d1093b-4481-42fe-8985-94fee6b62c66
   :status: active
   :implements: 14bd319d-4fcb-44d5-b4d2-ad12a6e5709c

   使用现有逻辑实体快照、读取基准、工作线程池和实体目录 IO。以同次源快照枚举完整期望视图区，目录对照与计算同时启动，独立产物计算完成后立即进入有界 IO 队列，按声明确定目标路径，按实际字节决定短路或原子写入。路径存在父子冲突时只等待该路径的清理和目录准备。Host 保持刷新代的顺序及完成后对可读声明的一次切换。两种模式共用同一文件代的流水线和结果，只有派生落盘步骤分叉。

   完整派生声明通过实体事务交付。设计中的整树发布场景核对声明交付、旧产物清理和源文件原字节。离线测试设计中的 Float 场景核对用户用例在两种视图模式下保持原字节。

   工作区的串行刷新队列约束提交和发布顺序。实体提交统一领取本代签发的候选，过代提交报告 ``BaselineConflict``。启动交付期间收到的文件事件在 Host 打开完成前按批次处理。

.. decision:: 独立 CPU 与 IO 任务按资源预算立即调度
   :id: 4b3652d7-028a-45c9-859c-fb371844991e
   :status: active
   :implements: 8d09ee31-64ae-431f-b853-d8c0fe29f043

   复用 Host 的 Piscina 池和异步实体文件操作。池按当前可用 CPU、内存和本次显式上限确定线程数，移除固定 8 的天花板。CPU 与 IO 各自限流，计算批次不等齐，文件 IO 不按声明顺序等待。文件按独立路径原子交付，只有同一输出路径、父子目录依赖和刷新代顺序要求先后关系。前端安装以包内 Skill 声明对照专用目标目录，清理旧条目并并发处理独立文件。

.. design:: 整个 Toolkit 视图区的声明、重算与交付
   :id: 1add8b35-a882-4c7b-adfd-130e6c4c5486
   :status: active
   :implements: 4b561764-2c2d-4bcb-b000-965330db5fb0, d2d1093b-4481-42fe-8985-94fee6b62c66, 4b3652d7-028a-45c9-859c-fb371844991e

   files 模式以 ``c199b0e8ee7dfc055b5c55d582e2fcab34ab7526`` 的 ``McpViewWorkspace`` 为基准发布 ``temp/quillkit/``。零件 TS、独立 Canvas TSX 和预览 PNG 位于 ``views/``。内联 Canvas 预览按脚本及出现序号命名。参考文件统一位于 ``bescript_reference/``，包含 ``sdk.ts``、``custom-logic.d.ts``、``CodeRepo.ts``、``palette.d.ts``、TSX 导入的 ``canvas.ts`` 和渲染参考 ``CanvasRenderer.ts``。原 ``canvas_render/`` 通过同一整树对照清理。编译配置位于 ``temp/quillkit/tsconfig.json``。仓库方法位置由同次生成记录，不另发布位置索引文件。

   * ``sdk.ts`` 保留旧版的全局声明、noLib 基础类型、签名及说明；调用签名使用 :doc:`../toolkit-runtime/sdk-document` 的同一张压缩双射。
   * ``custom-logic.d.ts`` 与零件视图共用载体相对路径的逐级标识符及 ``Device_<逻辑名>_<零件编号>``。无逻辑名使用 ``anonymous``。同一作用域合并该层零件与 Canvas 声明。只声明公开脚本。同步方法返回值或 ``void``，异步方法返回 ``Promise<T>`` 或 ``FireAndForget``。跨零件调用使用同一限定名。
   * ``CodeRepo.ts`` 按工程相对目录生成旧版命名空间。浏览函数用 ``(): void`` 包裹 ``//|`` 原指令，实际可调用签名由零件绑定交付。GUID 符号使用 ``BrandedRepo``，函数位置随生成记录。
   * 零件 ``.ts`` 保留类结构、脚本和事件分区及绑定注解。普通脚本、事件脚本和代码仓库浏览函数各自生成只含一行 ``sourcePath: <工程相对路径>`` 的 JSDoc 块。源位置作为内部生成结果交付消费者。

   **生成成员。** 零件全局字段集中为类内一个 ``readonly #globals`` 对象。字段使用经统一 TS 名称转换的标识符，值按类型初始化，读取和赋值用 ``this.#globals.<标识符>``，调用遵循 :doc:`../bescript-format/specification`。无全局变量时不声明对象。同名全局变量与普通脚本各自独立。事件函数体保留在静态注册位置，保持平台签名、注册分区和绑定。对照样本见 ``c199b0e8:core/tsview/Building/DeviceTsView.Build.cs``、``c199b0e8:core/tsview/v8/scanClassMembers.ts`` 及 ``test/data/legacy-view/device-with-members.ts.txt``。对照样本中的全局变量使用 ``@bsVar``，事件以内联函数注册。

   **文件引用。** ``custom-logic.d.ts`` 引用 ``sdk.ts``；``CodeRepo.ts`` 依次引用 ``sdk.ts`` 和 ``custom-logic.d.ts``；零件 ``.ts`` 从自身所在目录引用这三个文件。GUID 索引提供从资源 GUID 到工程相对路径的映射。TSX 从所在目录导入相对的 ``bescript_reference/canvas.ts``。SDK 与 Canvas 类型模块均引用同一个 ``bescript_reference/palette.d.ts``。该固定支持文件随整区声明读取工程颜色表，工程没有配置颜色表时声明空键集。编译配置包含所有 TS 和 TSX 视图及参考区的 TS 文件。

   ``CanvasRenderer.ts`` 自包含地声明渲染入口和输入输出，规则说明与关键源码行注释覆盖布局、锚点、节点变换、文本、遮罩、图片合成、GUID 九宫格及 Spine。摘录使用 TypeScript AST 选取真实类方法，指定方法消失时生成失败。files 和 memory 经同一声明交付该参考；删除或外部修改后恢复相同正文。固定支持文件各自具有明确行数区间，实际产物树逐项检查存在性与额外文件，全部支持文件通过真实 TypeScript 编译。

   **Toolkit 派生区域必须声明式全量重建。** 每个产物必须由同一份工作区声明指定来源、依赖、归属路径和生成方式。Host 为首次装配、提交、文件监听和恢复提供同次源快照。Views 声明 ``temp/quillkit/`` 下的整棵派生树，实体层递归对照实际派生树，在一个批次完成生成、复用和删除。两种模式都读取已发布批次，只有 files 模式提交派生文件。

   数据从同次源快照经整区声明单向流入并发交付，完成后切换供消费方读取的批次。声明的计算只消费其已绑定的来源与基准。启动、提交、监听和纠偏共用同一个发布入口。产物算完即可核验和发布，独立路径无需等待同批剩余计算及写入。目标字节相同的项在写入前短路，缺失、变化和失去来源的条目由整区对照纠正。路径依赖用于保证父目录存在及同路径旧类型已清除，源基准用于阻止过期产物写入。读取或生成错误保留实际原因。读取只消费已交付批次。

   Canvas、脚本与图片投影沿同代引用读取来源。纯格式转换服务不持有独立结果缓存。视图服务按代保留已计算的产物，预览服务按工作区、路径与有效内容指纹复用首帧。源变化触发新代计算，单纯的派生目录变化直接复用本代产物纠偏。

   文件写入产生的通知由同一监听队列消费。格式自愈只回填本次提交的目标，期间保存的其他文件由后续批次捕获。实际写入失败向调用方交付错误，后续文件事件继续触发更新。

   每个独立 Canvas 交付一个可编辑 TSX 和一个首帧 PNG。VS Code 面板持续播放选定皮肤和动画。

   ``temp/quillkit/tests/`` 及其后代由用户维护，派生发布和清理跳过该区。其余路径归专用生成区。``views/``、``bescript_reference/`` 即使为空也由声明交付。文件以工程相对路径为唯一声明键，同一键同时用于生成、对照和清理。派生区中完整源快照未声明的文件及目录由整区对照强制清除；源解析或生成失败只交付诊断，不保留失去声明的旧产物。支持文件路径使用固定白名单，``views/`` 下禁止任何 JavaScript 文件；固定支持文件和绘制首帧 PNG 的生成任务纳入同一份声明。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 同一批次对照整个 Toolkit 生成树
        场景: 合并参考目录后逐文件交付完整支持内容
          那么 files Host 合并旧渲染参考目录并交付下列支持文件
            | 相对路径                              | 最少行数 | 最多行数 |
            | bescript_reference/CanvasRenderer.ts   | 800      | 3000     |
            | bescript_reference/CodeRepo.ts         | 1        | 20       |
            | bescript_reference/canvas.ts           | 15       | 40       |
            | bescript_reference/custom-logic.d.ts   | 1        | 20       |
            | bescript_reference/palette.d.ts        | 5        | 20       |
            | bescript_reference/sdk.ts              | 1000     | 100000   |
            | tsconfig.json                         | 20       | 60       |

        场景: 首次发布中的源变更收敛到最新布局和图片切片
          当 files Host 首次交付期间实际修改 Canvas 与图片 GUID
          那么 落盘视图交付最新布局及比例且错误日志为空

        场景: 一次交付修复参考文件、补齐视图和清理失效目录
          当 发布下列 Toolkit 派生文件，工程已存在被修改的参考文件和失效目录
            | 派生路径                                      | 内容       |
            | temp/quillkit/bescript_reference/custom-logic.d.ts | 正式声明   |
            | temp/quillkit/views/main.ts                    | 已生成视图 |
          那么 交付的文件与声明一致，失效目录被清除且源文件保持原字节

.. implementation:: 参考视图与编译配置接入 Host
   :id: f665901f-21d6-4914-940d-7c618e93556b
   :status: active
   :implements: 1add8b35-a882-4c7b-adfd-130e6c4c5486

   ProjectEntities 交付当次逻辑快照。ProjectViews 建立完整声明并绑定来源。memory 读取时按声明计算产物，files 在缺少实体事务交付时报告错误。ScriptReferences 生成仓库视图、源码定位和绑定索引，SdkTypeDeclarations 投影平台签名。同一份 Canvas 声明包含 TSX、首帧 PNG 和相对的类型支持。

   SDK 声明、仓库视图、全工程接口及编译配置由同一份派生声明发布。零件视图在同一次打印中生成三斜线引用、正文与位置。跨零件调用的类型指向 ``custom-logic.d.ts`` 中的公开接口；接口继承适用的 SDK 动作声明，并使用语义装配给出的同步或异步签名。仓库文件提供按路径组织的签名、GUID 符号以及从原正文提取的指令；仓库位置索引在生成签名时记录。工作区 GUID 查找仍由逻辑实体快照提供。

   CanvasTypesReference 使用 CanvasTsx 的节点声明与工程调色板声明生成类型支持。CanvasRendererReference 从真实方法生成渲染规则参考，ProjectViews 在同一派生树交付两者及编译配置。固定支持文件统一进入 bescript_reference，整树对照删除旧目录并恢复缺失或被改动的文件。Skill 同时指向工程参考和 Canvas 指南。

.. verification:: 正式 SDK 下的派生产物、节点声明和编译
   :id: 02843d1f-0309-42d7-ab2e-db4b869a8536
   :status: active
   :implements: f665901f-21d6-4914-940d-7c618e93556b

   读取 Host 实际发布的零件 TS 与 ``CodeRepo.ts``，分别核对普通脚本、事件脚本和仓库浏览函数的完整 ``sourcePath`` 注释块。

   ``views.test.ts`` 挂起一个产物的计算，在释放前读取磁盘上已完成的独立产物。批次结束后检查同内容文件身份保持、过时文件和目录被清除。

   用户验收要求：「我要求把产物形状写死在测试里面 有允许范围外的文件或者文件丢失 都是报错」。``legacy_view_artifacts.test.ts`` 使用相同小型工程输入对照固定旧版，清单中按授权合并参考目录、使用 TSX 声明及渲染实现注释参考，并核对固定参考和索引文件。含全局变量和实际事件脚本的零件 TS 以旧版原文为输入，对预期应用地图命名空间、常量构造、全局定义与访问的明确差异，再比较整份产物的字节。事件函数体保持静态注册位置。新增、缺失及内容变化分别报出文件路径。发行扩展测试枚举发布文件，整区恢复测试清除旧目录并验证节点声明与渲染参考恢复原字节。独立 TSX 回读还原相同 Canvas 字节，独立 PNG 仍按旧路径检查。

   在隔离工程启动 files Host，核对仓库视图原文、未引用脚本和两个零件绑定。通过生成的配置运行标准 TypeScript 检查，并从单个零件视图启动 TypeScript 语言服务验证补全和定义跳转。验证仓库视图拒绝写回、编辑零件视图时更新仓库源码和派生视图、派生视图被删除后恢复，以及保留各清单和实际语义诊断。memory 测试在实体更新与视图区交付之间首次读取旧声明，核对仓库仍列出旧批次来源、Canvas 仍交付原声明绑定的布局、新声明交付后两者切换。发行扩展测试检查每个 Canvas 的 TSX 和 PNG 产物，并经同一 Host 验证首帧、中间帧、循环帧和编辑后的画面。

   ``CanvasEditingSteps.ts`` 在首次视图生成的进度回调中修改 Canvas 和图片 GUID。断言落盘 TSX 和 Host 读取均为最新布局及切片，并核对错误日志为空。``canvas_conversion_dependencies.test.ts`` 验证图片内容、身份、移动和删除不会改变相同输入的纯格式转换结果，工程实体仍执行真实身份与基准校验。

   真实 Host 监听测试验证源文件自愈、仓库方法与 GUID 更新、用户测试脚本原始字节保留。文件测试检查增删硬链接不改变正文修订，外部保存不影响已发布快照，下一次捕获读取新字节。

   文件写入测试核对原生替换失败时的错误、原稿和暂存目录释放。新文件争用及外部原子保存时，提交必须保留外部写入的正文。

   空工程枚举并编译实际落盘的全部支持文件，断言 TypeScript 加载到的源码恰为支持文件且没有诊断；删除产物后逐一核对恢复字节。另用真实零件 TS 和实际发布的 Canvas TSX 验证生成配置；修改脚本后，仅读取可能未赋值的局部变量时，lint 没有 Error，TypeScript 只报告该变量的 ``TS2454``。已有视图区中多出的 JSON、JavaScript 及其他未声明文件由整区对照清除。发行扩展枚举含零件和 Canvas 的完整派生文件集合，由实际命令打开仓库定位结果，核对相对导入的支持模块和面板画面。Host 以实际 GUID 渲染纹理，移动正文及伴生文件后不修改 Canvas 引用，再核对新资源路径和后续纹理写入产生的像素。

   TypeScript 分别解析平台签名、跨零件调用的公开接口以及按目录组织的仓库浏览函数。校验 GUID 符号保留实际 GUID 品牌，定义跳转与仓库位置索引一致，错误参数、私有方法及不适用的碰撞动作产生标准诊断。

   空工程测试用生成配置编译全部支持文件，逐项断言实际文件存在、行数位于固定区间且 Host 读取与落盘一致，删除后逐一恢复原字节。VSIX 测试对实际发行宿主执行相同的支持文件验收，并比较发行参考与开发生成器的完整文本。

.. implementation:: 派生发布只拥有专用生成树
   :id: 65b2b695-db5f-4763-bfb1-ed1562125af5
   :status: active
   :implements: 1add8b35-a882-4c7b-adfd-130e6c4c5486

   派生写入通过实体事务执行。交付前校验批次声明的目录和文件输出均属于 Toolkit 派生树，派生文件的编码路径必须与声明一致。文件层按工程根校验实际目标路径。

   两种模式共享视图声明、计算、按路径交付以及文件代淘汰。files 模式由实体事务提交派生目录与文件，按受影响目录回填文件树。memory 模式只发布同代内存结果。

   缺失的派生目标由快照识别，随后经文件层排他创建并按实际内容登记交付版本。已有文件继续逐项比较内容。写入产生的文件事件继续进入原刷新链。

.. verification:: 实盘核对派生发布权限与首次基准
   :id: 362658e7-9d75-4581-acc9-39493997249b
   :status: active
   :implements: 65b2b695-db5f-4763-bfb1-ed1562125af5

   ``views.test.ts`` 用真实工作区验证越界目录和越界文件输出均使整批拒绝，源字节和既有派生文件不变。将派生区链接到另一处工程目录，验证发布拒绝且链接目标中原有文件字节不变，也没有新增产物。首次 files 模式发布后立即对照实体目录基准与实际根目录，memory 模式保持无派生父目录。``files.test.ts`` 验证链接不进入受管目录树，写入不能沿链接越出声明范围。

   ``host.test.ts`` 从缺少派生树的工程启动真实 files Host，逐一读取 64 份落盘 TSX，检查缺失目标由快照规划且无逐项探测。

   同一测试文件验证首次写出的 TSX 事件进入统一队列。后续添加未声明产物时，监听刷新清除该文件，原 TSX 的字节和文件身份保持一致。

.. source:: 用 lint 阻止反推
   :id: 5aacddf0-a559-48f3-b6e5-d0128419d9a3
   :status: active
   :source: 当前会话用户消息

   1. 静态检查阻断从下游结果反推上游路径、状态或身份，数据由所属权威单向交付。

.. interpretation:: 把单向数据流落实为可执行边界
   :id: 55ad0c6d-7d5a-41d0-92c7-49914e31668a
   :status: active
   :implements: 5aacddf0-a559-48f3-b6e5-d0128419d9a3

   结合上文视图区的单向数据流，反推是消费方从产物路径重建源身份，或取得生成能力再造一份视图作为依据。应拒绝消费方取得这些能力，并由交付方提供带来源身份与基准的视图。编辑仍可用同一身份和基准校验来源并执行规定的反向转换。门禁须实际报告错误并非零退出。

.. decision:: 用原生静态规则限制消费方能力
   :id: 71c0d967-1996-456c-9bee-20bf31eb7bd8
   :status: active
   :implements: 55ad0c6d-7d5a-41d0-92c7-49914e31668a

   TypeScript 接口切分正向生成和写回，LikeC4 与依赖检查负责模块关系。两种角色仍需访问实体类型和部分共有服务，所以只按模块判断不足以拦住从实体模块取得视图路径推导。使用现有 ESLint 导入边界检查，禁止相应能力的直接导入。这样可定位可证明的违规，无需扫描字符串、猜测函数意图或维护豁免清单。

.. design:: 视图消费者的单向依赖门禁
   :id: 6421738b-5738-4700-8311-c098d9596aea
   :status: active
   :implements: 71c0d967-1996-456c-9bee-20bf31eb7bd8

   语言服务按发布路径查询当前视图区声明，取得零件身份、视图及交付基准。编辑仅有 Host 注入的 TS 与 TSX 写回接口，并以已交付视图和通过基准校验的原实体反向转换。禁止消费方取得视图路径推导、TS 与 TSX 生成模块。根 ESLint 以错误执行，类型导入、别名和命名空间导入也受约束。LikeC4 同时限制模块依赖边。装配层和视图生产者仍负责组装生成能力。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 视图消费者的导入边界
        场景: 语言服务不能以别名取得路径推导能力
          当 用根 ESLint 的 "no-restricted-imports" 检查以下 "src/toolkit/workspace/delivery/presentation/language/LanguageQueries.ts" 内容
            """
            import { DerivedViewPaths as Paths } from '@quillkit/host/project-model/derived-view-paths'
            """
          那么 该 ESLint 规则仅在第 1 行报告错误

        场景: 编辑不能取得 TS 生成器的类型
          当 用根 ESLint 的 "no-restricted-imports" 检查以下 "src/toolkit/workspace/delivery/authoring/editing/Editing.ts" 内容
            """
            import type { TsViewConversion } from '../../presentation/conversion/ts/TsViewConversion.ts'
            """
          那么 该 ESLint 规则仅在第 1 行报告错误

        场景: 编辑不能从命名空间导入 TSX 生成器
          当 用根 ESLint 的 "no-restricted-imports" 检查以下 "src/toolkit/workspace/delivery/authoring/editing/Editing.ts" 内容
            """
            import * as Conversion from '../../presentation/conversion/tsx/CanvasViewConversion.ts'
            """
          那么 该 ESLint 规则仅在第 1 行报告错误

        场景: 语言服务可以取得已交付的视图
          当 用根 ESLint 的 "no-restricted-imports" 检查以下 "src/toolkit/workspace/delivery/presentation/language/LanguageQueries.ts" 内容
            """
            import { ProjectViewsService } from '../views/ProjectViews.ts'
            """
          那么 该 ESLint 规则没有诊断

.. implementation:: 语言和编辑只取得各自的输入能力
   :id: 3c109086-b03c-4d7c-986b-de7d60eb5e0a
   :status: active
   :implements: 6421738b-5738-4700-8311-c098d9596aea

   ProjectViews.findTs 按发布路径找已声明的零件视图，语言服务消费其身份和基准，删除 TS 路径反解入口。EditingService 仅获得 Host 注入的 ViewWriteback，删除按源重新生成 TS 与 TSX 的操作。CodebaseConfiguration 在根 ESLint 用 no-restricted-imports 阻断编辑和语言服务获取路径规则及生成器，LikeC4 移除编辑直连转换服务的依赖边。

.. verification:: 真实 ESLint 拒绝越权导入
   :id: 0085d6f6-8169-440a-a2b9-1d9e0f4ff424
   :status: active
   :implements: 3c109086-b03c-4d7c-986b-de7d60eb5e0a

   运行正式配置下的 ESLint 检查，覆盖路径别名、生成器类型导入和命名空间导入报错；允许语言服务读视图及 Host 装配转换服务。Host 读、改、提交带预览脚本的独立 Canvas，核对源文件与新视图。
