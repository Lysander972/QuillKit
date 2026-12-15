游戏脚本离线测试与质量工具
==========================

测试源码保留
------------

.. interpretation:: 测试区使用精确补丁并支持全量运行
   :id: 53114fa2-20f2-4a66-be45-f4e930ea0837
   :status: active
   :implements: 5d74b3af-6ec6-4f7b-aa50-bc3b2969ffe8

   测试区保存用户自定义的普通 TS，其源码格式由用户控制。补丁必须逐字符匹配并原样写入，因此换行和缩进也参与匹配，不能沿用视图补丁的降级匹配。多个编辑和全量替换仍可使用。空测试列表表示全量，目标缺失或全量时没有测试文件应说明创建方法。Skill 详细说明用例和执行规则。

.. decision:: 复用补丁和工程文件服务
   :id: 13b58435-fd3b-4f7d-bc43-d5e7f037e30e
   :status: active
   :implements: 53114fa2-20f2-4a66-be45-f4e930ea0837

   现有补丁已提供多项顺序处理和全量替换，工作区已有串行写入队列和工程文件服务。独立实现一套补丁和写入流程会重复这些行为，因此复用现有入口，仅为测试区选择逐字符匹配并原样交付。多处命中时使用 ``replace_all`` 替换所有命中，未指定时报告歧义。测试列表为空时递归发现保留区 TS 文件，缺失时返回用例创建指引。测试声明和执行规则写入 QuillKit Skill。

.. design:: 测试源码补丁与列表执行
   :id: 22fb58be-c9b0-42b4-9098-058f688f2adf
   :status: active
   :implements: 13b58435-fd3b-4f7d-bc43-d5e7f037e30e

   MCP 读取和补丁支持 ``tests/`` 中的 TS 文件。匹配包含换行和缩进，批量编辑按顺序进行，整组成功后写入。多处命中时使用 ``replace_all`` 替换所有命中，未指定时报告歧义。``run_game_tests`` 接收工程相对路径列表，空列表发现全部测试，返回各项结果及汇总。缺失目标或空测试区返回创建用例的指引。Skill 说明测试声明、执行、断言和模拟范围。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 测试区补丁与列表执行
        场景: 通过 MCP 编辑和运行测试
          当 通过 MCP 精确编辑测试区并运行测试列表
          那么 测试区保留原文并返回创建指引和全量测试结果

.. implementation:: 测试区原文写入与执行选择
   :id: bcb79306-d1f7-4caf-92a6-55178317e53d
   :status: active
   :implements: 22fb58be-c9b0-42b4-9098-058f688f2adf

   Host 在写入队列中通过工程文件服务读取和交付测试源码，MCP 补丁使用精确匹配。测试执行按路径列表逐项读取，空列表递归发现 TS 文件。

.. verification:: 真实 MCP 测试区编辑和列表执行
   :id: 149600fa-58b0-496f-afa6-be737855a9a4
   :status: active
   :implements: bcb79306-d1f7-4caf-92a6-55178317e53d

   真实 HTTP MCP 会话在 files 和 memory 模式检查缺失指引、创建、精确匹配、全量替换、多项编辑、原文保留及空列表与指定列表执行。

.. interpretation:: TS 测试与派生视图相邻且分别归属
   :id: c2cc3e56-0ec8-40c2-820d-b9b622f27aac
   :status: active
   :implements: c4e667ab-8582-4a57-b4e0-af505fdf9d7e

   用户选用 ``temp/quillkit/`` 是为了避开游戏本体在其他位置生成 GUID。Agent 写的 TS 用例需要在多次视图生成和工具重启后保留，并能使用当前工程的脚本与支持类型。因此该目录下需要明确的用户源码边界。子目录名称和具体路由由决策确定。

.. decision:: 保留 temp/quillkit/tests 给用户维护
   :id: 8cc83ef1-87d3-412f-b30f-8bcbbe264353
   :status: active
   :implements: c2cc3e56-0ec8-40c2-820d-b9b622f27aac

   工程根下独立目录有游戏生成 GUID 的干扰，把用例混入 ``views/`` 会进入视图校验、写回和失效清理。选择 ``temp/quillkit/tests/`` 作为唯一用户保留区，统一覆盖路径归属、整树对账、变更分类及 Pi 的视图路由。测试源码可由原生文件工具或 MCP 精确补丁编辑，测试运行读取该目录。派生区按 :doc:`../file-entities/workspace-artifacts` 的完整声明恢复和清理。

   Float 场景在启动 Host 前写入用例，修改游戏脚本并重新执行。核对用例保持原字节且执行结果使用修改后的脚本。派生文件的恢复和无来源文件清理沿用整树发布场景。

MCP 测试执行
------------

.. interpretation:: 用户用普通 TS 编写用例并从 MCP 获得结果
   :id: 9f17a54c-94cc-4491-829d-2cd2ded8c6a1
   :status: active
   :implements: ebec740d-15d0-4555-a89c-b0d6083ed0ef

   测试由 Toolkit 执行，Agent 通过现有 MCP 工作流触发。TS 用例需要调用当次工程脚本，指定输入并读取可断言的结果。用户倾向于由 Toolkit 随发行物提供固定工具，测试依赖在工程之间保持可复现，无需 Agent 设置 Node 运行入口或安装包。

.. decision:: Host 以同次视图和固定内置能力运行测试
   :id: bd2b8086-5830-4978-88ab-6d11caccf824
   :status: active
   :implements: 9f17a54c-94cc-4491-829d-2cd2ded8c6a1

   复用 :doc:`tool-entry-points` 中的 Host 工具路由、已发布视图和位置映射。只提供目录还需要使用者另行搭建执行环境，从磁盘直接读取派生文件会排除 memory 模式。由 Host 读取当前零件视图，可让 files 与 memory 两种模式执行同一份逻辑。测试执行限定在本次请求，通过 MCP 交付用例终态、断言期望与实际值、测试位置和相关脚本视图位置。

   当前用例采用对象字面量，由 Toolkit 解释输入和期望值，工程脚本经同次视图载入。用例不执行导入，因此不依赖外部包或 Node 内置模块。提供固定测试模块、事件输入和日志读取属于后续扩展。

SDK 子集模拟
------------

.. interpretation:: 以可控制的输入和可观察的结果圈定模拟范围
   :id: a8045b7c-522f-4b9f-a417-fa97b0782ac0
   :status: active
   :implements: aeef472f-0f70-4e0a-af61-5284906c3e9d

   用户希望用有限 SDK 行为证明当前游戏脚本的运行结果。除纯计算之外，容器、UI、调试以及零件变量让同一个用例可以验证一串事件造成的状态变化。机械与零件只需提供调用和保存状态所需的身份与关系。依赖 3D 场景计算的调用应在触及时明确指出具体方法与位置。覆盖范围由真实用例经过的行为决定。

.. decision:: 按 SDK 行为族实现确定性的工作状态
   :id: 8fde6ca3-d528-4d41-8aeb-5457e0e23355
   :status: active
   :implements: a8045b7c-522f-4b9f-a417-fa97b0782ac0

   复用 :doc:`sdk-document` 的视图调用名及类型识别平台调用。逐用例写替身会重复定义同一 SDK 调用，全量模拟会引入场景和引擎行为。选择由 Toolkit 按行为族实现用例需要的签名。运行到缺少模拟的方法时，MCP 给出调用和视图位置。

   首个集成验收以 Float 计算为限，经 MCP 运行真实零件脚本，再修改计算重跑同一用例。后续状态范围由下方设计定义。静态布局实例化、UI 回调、调试日志和跨零件调用待后续设计。

Float 最小闭环
--------------

.. design:: TS 用例直接断言当前视图的 Float 返回值
   :id: 427c7b5c-4c7c-4fee-90d8-1636de395a7c
   :status: active
   :implements: 8cc83ef1-87d3-412f-b30f-8bcbbe264353, bd2b8086-5830-4978-88ab-6d11caccf824, 8fde6ca3-d528-4d41-8aeb-5457e0e23355

   ``run_game_tests`` 接收保留区内的工程相对 TS 路径列表，空列表执行全部测试。用例默认导出含 ``view``、``method``、``inputs``、``expected`` 的对象字面量。视图路径相对于 ``temp/quillkit/``，方法名采用视图中的标识符。输入与期望使用有限的 Float 数值字面量。Host 从同次已交付视图执行方法，返回实际值、期望值、用例行和零件视图返回行。

   使用官方 TypeScript AST 解析测试声明，复用现有 TS 视图的脚本位置与签名读取。首版用受限求值表达 Float 参数、常量、局部赋值、返回和 ``G.create.float`` 及二元加、减、乘，按 float32 表示有限输入和计算结果。选用受限求值是为了使用真实视图正文，同时避免为一个纯计算验收引入完整 JS 执行环境和 SDK 对象系统。遇到未开放语法或当前离线 mock 范围不支持的 SDK 调用时，返回具体语句或调用以及视图行号。

   执行与视图刷新使用同一批次许可，复用当前诊断批次的增量 TypeScript 程序中的零件视图语法树。脚本修改后重跑使用新发布代。

   ``temp/quillkit/tests/`` 从派生目录对账、变更分类和 Pi 视图拦截中划出。测试读取共用工程文件服务。用例声明只允许字面量，导入及模块执行留到后续设计。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 游戏脚本 Float 离线测试
        场景大纲: 同一个保留用例观察真实脚本的修改
          当 在 "<模式>" 模式通过 MCP 运行同一个 Float 用例并修改真实脚本
          那么 Float 用例保留源码并报告脚本修改后的结果

          例子:
            | 模式   |
            | files  |
            | memory |

.. implementation:: 保留测试源码并执行实际 Float 视图方法
   :id: 90b83dc9-3716-4faf-a5fb-c058f679b65e
   :status: active
   :implements: 427c7b5c-4c7c-4fee-90d8-1636de395a7c

   派生路径模型统一识别测试区，发布、变更和 Pi 路由按此归属处理。Host 通过实体文件服务读取用例，再取已经交付的零件视图。测试声明使用 TypeScript AST，脚本执行复用视图签名和脚本区间，由 FloatScriptExecution 求值 Float 及当前 mock 覆盖表支持的 SDK 调用；未开放语法和不支持的 SDK 调用返回实际语句与视图行号。MCP 通过 Host 的受控查询入口向用户返回断言结果。

   WorkspaceUpdates 串行取得用例和当前视图。GameScriptTests 从 DiagnosticsService 读取同代的 TypeScript SourceFile，交给 FloatScriptExecution 求值。

.. verification:: 两种视图模式重跑同一保留用例
   :id: 2694f42c-ea37-45fb-8aec-4f7f618b4645
   :status: active
   :implements: 90b83dc9-3716-4faf-a5fb-c058f679b65e

   真实 HTTP MCP 会话读取地图零件中的原生 Float 加法脚本。测试通过后将加法改为乘法，观察预期与实际值的差异，核对保留用例的原字节。再改成除法，验证两种严格度均返回除法结果且无跳过记录。

   runtime_mcp_mock.test.ts 在 files 和 memory 两种模式中通过实际 MCP 修改零件视图后立即重跑同一列表，检查结果从通过更新为实际值 6、期望值 5 且断言失败。

零件全局状态
------------

.. interpretation:: 用例在独立零件状态上运行真实脚本
   :id: db3c6fc2-102d-43e0-b4e0-9f0e267d3054
   :status: active
   :implements: 2eb021bc-d043-4cb2-a5aa-c50e92d984bb

   用户要求把零件全局变量的类型、可控初始值和对象身份纳入现有 MCP 测试链。以视图声明决定变量集合与类型，用例设置初值并读取写入后的结果。缺少模拟行为的类型仍须允许传递身份，以验证脚本实际选取或赋给了哪一个对象。每次用例执行使用独立状态。

.. decision:: 复用视图变量声明并按值或带类型引用建模
   :id: f706dc30-dd25-487c-abf9-3a16a79e1158
   :status: active
   :implements: db3c6fc2-102d-43e0-b4e0-9f0e267d3054

   视图已有和原生 vars.json 对应的全局属性及类型投影。直接复用该结构，无需测试侧重复声明变量类型。Float、Bool、String、Long 承载类型化的标量。扩展类型按本节下方决策承载可变状态。其余全局类型以声明类型和标识表达引用身份或未绑定状态，足以验证引用赋值和保留别名。

.. design:: 全局初值、标量状态和引用身份断言
   :id: 419f1b0c-b520-4c40-8bc2-c99c9cd93447
   :status: active
   :implements: f706dc30-dd25-487c-abf9-3a16a79e1158

   用例可提供 ``initialGlobals`` 和 ``expectedGlobals`` 对象，属性名使用目标零件视图 ``#globals`` 中的标识符。未声明的变量和类型不匹配的字面量报告用例行。单次执行从零值开始并应用初值，再执行当前视图中的实际方法。全局读写适用声明类型，执行结束后逐项比较期望与实际。同步无返回值的方法可以只断言全局状态，Float 返回断言沿用原接口。

   * Float 使用有限 float32，默认值为 0，保留已有三种二元运算。Bool、String 和 Long 分别使用布尔值、字符串和有符号 64 位 bigint，默认值为 false、空字符串和 0n。这四类支持常量、构造、读取、赋值和断言。
   * 引用用 ``{ ref: "身份" }`` 表达，``null`` 表达未绑定状态。类型和标识都相同表示同一引用。赋值和已登记的 ``.ref()`` 保留身份。Color、Datetime、List、Dict、Struct 和 UI 的状态及方法见下方设计。其余类型只保留带类型的引用身份。
   * 断言结果带变量名、视图类型、格式化期望、格式化实际和通过状态。Long 以带 n 的十进制表示交付，避免 JSON 数值损失。每次 MCP 调用重新构造变量状态。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 游戏脚本全局变量状态
        场景大纲: 同一用例每次从声明的初值执行并验证引用身份
          当 在 "<模式>" 模式通过 MCP 执行 "基础类型" 原生脚本
          那么 全局状态保留精确的标量值和引用身份

          例子:
            | 模式   |
            | files  |
            | memory |

.. implementation:: 全局状态与 Float 执行共用同一次调用
   :id: 05758451-0850-4e8e-a8be-53f8c939f88e
   :status: active
   :implements: 419f1b0c-b520-4c40-8bc2-c99c9cd93447

   用例读取沿用原 Host 路径。执行时复用视图的全局声明投影，解析并应用用例初值。求值器通过同一作用域区分局部和全局变量，按类型保存值与引用标识。MCP 返回各项全局断言结果。

.. verification:: 通过真实 MCP 检查全局增量及身份
   :id: c9cdf7e4-896f-4087-b21f-679ef633d679
   :status: active
   :implements: 05758451-0850-4e8e-a8be-53f8c939f88e

   两种视图模式使用原生零件变量和脚本执行一次加分、布尔与文本写入以及 UI 引用转移。检查 64 位边界值、原引用与别名、另一个不同引用、未绑定引用。重复执行得到相同结果。错误期望返回失败结果，错类型初值定位到用例行。

颜色、日期、容器与 UI 状态
----------------------------

.. interpretation:: 全局状态模拟限于点名类型
   :id: 38faea36-f8e4-477f-aa01-2e9ed731f5bd
   :status: active
   :implements: bb1c2b00-d8b9-4d8b-9cd7-483fffb1ea3f

   在已经实现的 Float、Bool、String、Long 和引用身份基础上，用户明确要求为 Color、Datetime、List、Dict、Struct 及 UI 提供可初始化、可由真实脚本修改、可断言的状态。其余类型延续带类型的引用身份约定。

.. decision:: 在同一用例作用域中实现点名类型的确定性状态
   :id: e66bfc82-729f-4b25-9af7-491d26ba4e87
   :status: active
   :implements: 38faea36-f8e4-477f-aa01-2e9ed731f5bd

   复用现有 TypeScript AST、全局类型投影、MCP 测试入口及 SDK 的方法和泛型名称。值类型采用固定字面量，容器按成员类型建模，UI 通过具名实例共享控件状态。选择直接设置这些状态，使每次执行都可以重放同一输入。完整引擎或 Canvas 运行时会扩大当前用例的输入和行为范围。离线日期使用用例给定的 UTC 值。UI 覆盖控件自身的显隐、文字、颜色和按钮启用。

.. design:: 为颜色、日期、容器及 UI 设置初值并断言脚本结果
   :id: 30cc6473-25c8-4616-b1f1-d5c9688da8a6
   :status: active
   :implements: e66bfc82-729f-4b25-9af7-491d26ba4e87, 419f1b0c-b520-4c40-8bc2-c99c9cd93447

   ``initialGlobals`` 和 ``expectedGlobals`` 沿用零件全局变量名。下列类型在每次用例内独立创建。

   * Color 初值和期望使用四个 RGBA 字节，默认透明黑。支持通道读取和修改、复制及相等判断。SDK 通道读写使用 0～1。
   * Datetime 使用 UTC ISO 字符串，默认公元 1 年 1 月 1 日零时。支持字段读取、``set``、``copy``、``addSecInt``、``delta``。
   * List 用数组，Dict 和 Struct 用对象字面量，默认空容器。可从数值、布尔、字符串、bigint 推断成员类型，其他成员用 ``{ type: "BeList", value: [...] }`` 等显式指定视图类型。List 按顺序比较，Dict 和 Struct 按成员名及类型比较。脚本通过 SDK 方法添加、读取和更新成员，Dict 支持删除成员，Struct 支持读取成员副本。
   * UI 用 ``{ ref: "身份", active, text, color, enabled }`` 表达，只有 ``ref`` 必填。同类型同标识的初值共享状态。期望按身份和显式填写的属性断言。脚本可以读取显隐、更新显隐和颜色、设置文本或按钮是否启用。未绑定用 ``null`` 表达。
   * 未登记的方法由现有执行诊断报告相关 SDK 调用和视图行。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 游戏脚本全局变量类型扩展
        场景大纲: 原生脚本更新点名的全局状态并保持对象身份
          当 在 "<模式>" 模式通过 MCP 执行 "SDK 模拟覆盖" 原生脚本
          那么 颜色、日期、容器和 UI 状态断言全部通过

          例子:
            | 模式   |
            | files  |
            | memory |

.. implementation:: 扩展现有全局状态的字面量、比较和成员求值
   :id: a32f2a16-2488-43ff-881f-6c9fc190e57e
   :status: active
   :implements: 30cc6473-25c8-4616-b1f1-d5c9688da8a6

   全局声明决定解析类型。值行为和容器行为从同一视图调用分派。期望单独解析，UI 的标识在本次初值中共享。MCP 交付各变量的期望、实际和通过状态。

.. verification:: 通过 MCP 重放颜色、日期、容器与 UI 的状态变化
   :id: 6a8c96ba-b6d1-42bd-846e-c87532addad9
   :status: active
   :implements: a32f2a16-2488-43ff-881f-6c9fc190e57e

   两种视图模式均通过真实原生脚本修改颜色通道、跨年加秒、读取嵌套容器、更新三个容器并通过 UI 别名修改显示状态、文本及颜色。断言未模拟的机械仍保留可转移的引用身份。用同一初值重跑得到相同结果，再交换期望的列表顺序，断言只有这一项失败。

SDK 离线模拟覆盖
------------------

.. interpretation:: 从 SDK 定义文本查看模拟范围
   :id: 4270f3ab-bb95-4963-b146-2f23ecf3a606
   :status: active
   :implements: dca9ea82-61f2-4a4a-8fb1-dd7148eabe20

   类型的范围由原文列出的 30 种 BeScript 类型封闭定义。类型标注描述该类型能承载的状态，只有引用身份属于部分支持。方法标注描述具体操作及参数限制，独立于类型等级，覆盖 G 各层命名空间、这 30 种类型的 SDK 方法和零件原生动作。生成语法与辅助声明保留自身业务文档。

   严格执行递归进入可解析的同步脚本调用，以调用链和视图位置指出未模拟的操作或异步方法。单帧约束使异步自定义方法整体不可执行。非严格执行报告跳过次数，区分异步 SDK 与异步自定义方法并限制名称明细，依赖缺失返回值的断言无法取得实际值。

.. decision:: 通过每条 SDK 声明自身的 JSDoc 说明覆盖
   :id: 39db3a8a-55c7-4791-897c-1a9f84cd9650
   :status: active
   :implements: 4270f3ab-bb95-4963-b146-2f23ecf3a606

   SDK 声明已经随工程视图交付。文件头汇总无法在阅读类、方法或悬停时直接说明该声明的覆盖。复用现有类与签名生成点，在原注释中写入 ``@mockSupport``，以完整 TS 名称关联有限的模拟行为。生成器给未模拟的声明逐项写入“不支持”。用户通过原有文件或视图读取入口查看。

   用例字段 ``strict`` 默认启用严格执行。复用现有求值器执行同一零件内的同步脚本调用，局部变量按调用隔离，全局状态在用例内共享。以实际分派确定已模拟的底层方法和签名。非严格模式跳过独立调用，遇到需要未知结果的计算则结束该用例并报告跳过。

   异步脚本入口及已解析到的同零件异步调用在进入方法体前判定。视图生成已将需要等待的操作投影为 ``await``。为交代整段跳过造成的影响，非严格反馈统计该方法体直接可见的异步位置，以原有用例结果附带计数和限量摘录。

.. design:: 在 sdk.ts 的类和方法声明上各自标注离线模拟范围
   :id: bea0799c-c35d-4ba5-9b18-9c5b2aeadf59
   :status: active
   :implements: 39db3a8a-55c7-4791-897c-1a9f84cd9650

   ``bescript_reference/sdk.ts`` 中原文指定的 30 种 BeScript 类型、这些类型对应的 SDK 方法、``G`` 各级函数和零件原生 Act 方法各有一条 ``@mockSupport``。类型和方法独立给出完全支持、部分支持或不支持。压缩签名的部分支持写明已模拟的实参或泛型限制。仅保留带类型身份的类型标为部分支持。枚举、构造签名、全局变量初始化、脚本和事件语法、Act 目标定位器及零件声明容器沿用原有声明，模拟标注范围以原文所列范围为准。

   行为用例验证颜色复制、日期跨年和差值、容器清空与缺项、UI 输入框与按钮状态。无效颜色、日期、越界、绑定读取及不适用类型的排序返回 SDK 语句所在视图行。值类型的完整实例方法与目录职责见 :doc:`sdk-value-mocks`。

   ``BeAny`` 的任意类型参数传递和混合类型容器成员均使用实际求值结果保留类型。``BeBool`` 覆盖创建、非、相等、异或，以及 2～6 参数的与和或。``BeBytes`` 按 Registry 注册的泛型 ``read<T>`` 和 ``write<T>`` 处理 Bool、Bytes、Color、Datetime、Float、Long、String、Vector3；字节顺序、编码长度前缀、读取指针和文件写入快照均可观察和断言。用例声明 ``initialFiles`` 和 ``expectedFiles``，缺失文件保持缺失，文件读取不会重置原 Bytes 读指针。

   ``BeColor`` 的实例 ``fromHSV``、``toHSV``、``equal``、``lerp``、``toHex`` 和 ``toVec`` 按 Registry 的实例签名执行。HSV 的 H、S、V 各在 0～1，RGBA 转十六进制为 RRGGBBAA，Vector3 分量分别对应范围 0～1 的 RGB。插值系数遵循 Color.Lerp 的 0～1 截断。

   .. code-block:: gherkin

      # language: zh-CN
      功能: SDK mock 真实执行链路
        场景大纲: 同一原生方法通过 Host 和 run_game_tests 断言 SDK 与文件状态
          当 在 "<模式>" 模式通过 MCP 执行 "SDK 模拟覆盖" 原生脚本
          那么 颜色、日期、容器和 UI 状态断言全部通过

          例子:
            | 模式   |
            | files  |
            | memory |

   ``strict`` 只接受布尔字面量。同一零件的同步 ``Act.self`` 脚本调用继续进入方法体。底层未实现的方法和不支持的签名变体在严格模式返回 ``game-test-unsupported`` 及其视图位置和调用链。非严格模式跳过未使用返回值的调用，执行其后的可支持语句并返回 ``skipped``。需要缺失的返回值时，返回 ``passed: false``、跳过详情并省略实际值。非法输入及断言失败沿用原有行为。

   ``run_game_tests`` 工具说明写明测试只在单帧内执行。SDK 声明将 ``delay`` 标为不支持。只等待用例即时响应的入口可在当前帧执行，见 :doc:`sdk-value-mocks`。非严格模式遇到需要跨帧等待的入口时返回 ``passed: false`` 并省略实际值。``skipped`` 最多列前 5 条跳过记录。其余记录按种类计入 ``skipped_more``，仅列确有省略的种类。被跳过方法体直接可见的 ``await`` 位置也按每次跳过计入。

   .. code-block:: gherkin

      # language: zh-CN
      功能: SDK 离线测试覆盖
        场景大纲: 每个 SDK 声明单独标注模拟程度
          当 在 "<模式>" 模式读取 SDK 定义中的离线模拟覆盖
          那么 只有指定 BeScript 类型和真实 SDK 方法各有一条模拟说明

          例子:
            | 模式   |
            | files  |
            | memory |

        场景大纲: 在嵌套脚本中按严格程度处理未模拟的底层方法
          当 在 "<模式>" 模式以两种严格度运行三层原生脚本
          那么 严格用例报告底层缺失模拟，非严格用例跳过并断言后续状态

          例子:
            | 模式   |
            | files  |
            | memory |

        场景大纲: 异步方法跳过并汇总次数
          当 在 "<模式>" 模式验证异步脚本的离线测试反馈
          那么 仅按种类汇总省略的 13 条跳过记录

          例子:
            | 模式   |
            | files  |
            | memory |

.. implementation:: 在 SDK 声明生成时交付覆盖说明
   :id: 0b040a72-db96-45d6-8d49-15e4d80c8506
   :status: active
   :implements: bea0799c-c35d-4ba5-9b18-9c5b2aeadf59

   SdkTypeDeclarations 在 BeScript 类型、真实 SDK 方法和 delay 的生成点写入 JSDoc。GameScriptTests 读取严格度，FloatScriptExecution 递归执行同一零件的同步方法，并在进入异步方法前检查等待能否用即时响应完成。需要跨帧的方法按严格度诊断或记录跳过及方法体内的等待位置。BeAny、BeBool、BeBytes 和 BeColor 的受支持操作由同一求值路径执行；GameTestFiles 为初始文件建立字节状态、保存每次写入快照并参与断言。RuntimeMcpSteps 在 files 与 memory 模式连接 Host HTTP MCP，先核对实际 SDK 声明，再运行原生方法并断言返回状态和文件快照。ToolkitMcp 返回文件断言和写入快照，将超出五条的跳过记录按种类汇总。

.. verification:: 验证交付的 SDK 文本和原生脚本行为
   :id: edda3251-c348-461f-94ea-2284dd060bdc
   :status: active
   :implements: 0b040a72-db96-45d6-8d49-15e4d80c8506

   ``test/modules/tools/runtime_mcp_mock.test.ts`` 在 files 和 memory 两种模式连接真实 Host HTTP MCP，运行原生 ``UpdateValues`` 方法。测试用 TypeScript AST 核对 SDK 类型集合、mock 标注唯一性和标注文本，再逐项断言 Any 混合类型传递、Bool 的 2～6 参数与/或和其他运算、Bytes 的各类型编解码、读指针及文件初值/最终字节/写入快照、Color 的 Registry 实例方法结果。重复运行结果一致。12 项输入、文件、容器和未模拟行为边界分别断言 SDK 行号与诊断内容。三层同步脚本验证严格诊断链与非严格跳过后继续断言。异步场景检查工具说明、入口与重复调用两种路径、严格失败及非严格计数和摘录，并通过全局变量断言验证异步方法体未执行。Float 场景检查依赖缺失结果时没有实际值。

工程质量工具 TODO
------------------

**状态机建模。** 复用仓库现有的 XState，以一个多阶段玩法验证模型生成的事件序列。将状态转换集中在明确的脚本入口，经 MCP 检验真实脚本的状态和副作用。根据样例结果决定是否需要生成 BeScript 转换实现。

**工程脚本查重。** 复用 :doc:`../toolchain/specification` 的 jscpd 扫描和报告处理。按同次视图的源身份提取业务正文，排除生成样板和同一仓库脚本的多次绑定，报告将两个独立重复片段定位到可编辑视图。
