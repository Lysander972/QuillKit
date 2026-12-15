纯脚本静态检查
==============

.. source:: 落实纯 Lint 原文
   :id: 63ff614b-6780-474d-ab62-134b846bd182
   :status: active
   :source: https://github.com/Lysander972/Toolkit/issues/159

   1. [BeScript Lint] 方法级规则消费 LocalAst 与完整 Context，调用图规则对同次完整分析执行一次。
   2. 纯规则只依赖显式输入，诊断持有与工程读取归属各自服务。
   3. 模块迁移同时交付真实规则、行为验证及正式检查。

.. source:: 以旧版证据校准 Lint 与刷新日志
   :id: 9cf51676-4ab6-4977-a601-46519970a99a
   :status: active
   :source: 当前会话用户消息

   1. [BeScript Lint] 依据旧版规则及明确差异校准，递归检查保留可定位的调用链。
   2. 缺失 [GUID] 通过 Lint 诊断，修正误判及其引起的重复日志。
   3. 规则与刷新通过实际输入回归测试保护。

.. interpretation:: 完成方法规则和完整调用图的纯检查
   :id: cd46dd32-0e3b-4799-9bd9-89099b16e2f4
   :status: active
   :implements: 63ff614b-6780-474d-ab62-134b846bd182, 9cf51676-4ab6-4977-a601-46519970a99a

   从现有 toolkit.lint 的职责和同次输入一致性出发，方法检查以 methodKey 区分共享源码的各个零件绑定，使用 LocalAst 的节点和该零件完整 Context 的变量作用域，返回自己的规则诊断。全图检查直接消费原 CallGraph，从可确定的调用边提取闭环路径。动态注册及候选边继续归原分析与导航。Canvas 缺失资源绑定到独立画布或内联脚本位置，由诊断层发布，预览继续交付白图。诊断结果的持有和失效归 Diagnostics。

   对照 ``origin/fix/canvas-spine`` 的 ``core/analysis/CallGraphBuilder.cs``、``core/lint/LintEngine.cs``、``LintEngine.UnusedVars.cs``、``LintEngine.Naming.cs``、``LintEngine.TextCharacters.cs`` 与 ``docs/MCP_Lint_Spec.md``。旧版闭环排除动态回调边并打印链路，旧版未解析 act 的风险提示只有定位。按本次要求，缺少完整闭环的调用仍留在分析结果，不发递归诊断。复用旧版诊断粒度，变量头部名称冲突和局部声明类型冲突各有独立条件，非法字符按行合并。保留有现行语法或转换合同支持的命名规则和真实的自身调用规则。

   结论是替换两个入口的 TODO，并用真实解析和分析验证有效输入、错误输入、位置与严重性、共享绑定、重复计算和输入保真。模块的 high 策略要求以独立预期验证自研规则，floorOpen 按架构开启，棘轮沿用已有指标入口。具体规则组织和图算法库属于下游设计选择。

.. decision:: 复用领域合同并选用 Graphlib 计算强连通分量
   :id: 2d1961f6-6110-4d0d-b15d-86297442a6f3
   :status: active
   :implements: cd46dd32-0e3b-4799-9bd9-89099b16e2f4

   已有 LocalAst、完整 BescriptDeviceContext、SymbolMethod 和 CallGraph 分别提供语句、变量与方法组成、引用身份和调用边；Chevrotain 已完成解析。原生 Map/Set 足够收集方法内声明和使用，ESLint 面向开发 TypeScript，不能解释这些游戏语义。规则保留为所属模块内的具名纯入口，以固定注册表组合；每次调用独占临时集合并返回结果。

   复用 Graphlib 的有向图和强连通分量，仅投影确定静态边。分量识别可能成环的边，再对报告的边求一条可回到起点的实际最短路径；无需枚举所有环。将回调候选加入图会把注册关系当作执行关系，甚至把未知变量和当前方法连成自环，因此递归诊断不消费这些候选。

   GUID 存在性复用工程资源身份与 Canvas 文档的资源引用。静态 Lint 无需解码图片或生成 PNG。渲染结果仍携带白图和节点告警，后台刷新日志滤掉对应的缺图告警。格式解析与实际解码错误维持原有错误通道。

   自研部分只解释现有领域合同：方法参数及返回与全局变量的名称和类型关系、实际局部变量的使用、语言标识符、支持字符范围及自身调用写法。这些规则依赖游戏语义，解析器和图算法库都不承担该职责。结构和 IO 错误继续由格式、实体与分析层交付，规则不重做它们的读取或来源诊断。

.. design:: 注册方法规则并对完整图计算递归诊断
   :id: 812c75e5-1ad6-4d7d-9874-2c2310d8532d
   :status: active
   :implements: 2d1961f6-6110-4d0d-b15d-86297442a6f3

   ScriptLint.inspect 按 methodKey 取得原分析中的绑定及 sourceRelativePath，一次收集 LocalAst 中启用的节点，再通过固定规则注册表调用 VariableLint、ScriptRules 和 BuiltinCallLint。每个规则只返回本次结果；全局静态字段仅保存只读注册表和词汇。节点嵌套按正文顺序展开，禁用块内独立启用的子节点仍按节点自身状态处理，与调用分析一致。skip 方法保留标识符检查，执行规则跳过。旧版规则及 SDK 检查详见 :doc:`lint-legacy-baseline`。

   方法规则标识、严重性和条件如下：

   * LINT-PARAM-CLASH-GLOBAL，error：参数与本零件全局变量同名。
   * LINT-GLOBAL-CLASH-RETURN，error：返回槽与全局变量同名。
   * LINT-VAR-GLOBAL-TYPE-MISMATCH，error：语句返回变量与同名全局变量类型不同，每个变量报告首次冲突语句。参数和返回槽的重名由各自规则报告一次。
   * LINT-VAR-UNUSED，warning：参数或局部变量没有启用的实参或变量属主消费；全局变量及方法返回槽不在此规则范围。
   * LINT-NAME-KEYWORD，error：脚本原名、方法绑定名、参数、返回槽或局部变量使用 BES 关键字。
   * LINT-NAME-TS-ESCAPED，error：上述 BES 名称误用了 TS 转义后的拼写；用同一个 TS 命名规则辨识。
   * LINT-NAME-APOSTROPHE，info：上述标识符包含分组符号。
   * LINT-TEXT-UNSUPPORTED-CHARACTER，error：正文包含 BMP 之外的码点或控制字符；同一行列出不同非法码点且只发一条诊断。Tab、LF 按文本合同允许，CR 在代码文件读取时由 LF 合同拒绝。
   * LINT-CALL-ACT-SELF-MUST-USE-THIS，error：原分析的 act 目标确定为当前零件，属主写法不是 this。自定义方法和内置动作使用同一目标证据。

   方法头部诊断没有正文位置时使用 None；语句诊断使用原 AST 的 1-based line 和 sourceRef；字符错误按 sourceText 中的实际换行和码点定位。severity、message、methodKey 和工程相对源码位置均保留在共同 LintDiagnostic 中。

   CallGraphLint.inspect 仅对静态边计算强连通分量。只有边和实际闭合回链共同存在时生成 LINT-CALL-RECURSION/error，消息列出各步零件及方法直至回到起点。对调用点保留真实边位置，同一绑定中的同一 AST 调用只报告一次。只进入环的外部边、回调注册、动态与潜在静态候选以及未解析调用均不发递归诊断。

   Diagnostics 将独立 Canvas 和启用的内联 Canvas 的资源 GUID 与同次工作区已有资源匹配，按画布及 GUID 报告 LINT-CANVAS-RESOURCE-GUID-MISSING/warning。独立画布定位其源文件，内联画布定位调用行及方法绑定。内联结构错误定位到原调用并交付独立规则。Host 发布白图预览时不把缺图告警写日志。

   调用方在每方法循环之外调用 CallGraphLint；本设计的纯入口不驱动实体、视图或诊断服务。toolkit.script.lint 显式声明 high 策略并打开 floorOpen；已有 TestMetrics 入口维护指标棘轮。floorOpen 与 TODO 同时存在由指标入口拒绝，不增加额外数值档位。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 真实脚本的规则诊断和递归边界

        场景: 静态环只在参与递归的调用点报错
          当 检查同一个零件的下列方法
            | 名称 | 参数 | 正文                       |
            | 入口 |      | act 54.this.甲()           |
            | 甲   |      | act 54.this.乙()           |
            | 乙   |      | act 54.this.甲()           |
          那么 只交付以下脚本诊断
            | 方法 | 相对源码     | 行 | 严重性 | 规则                |
            | 甲   | 源码/1.code | 1  | error  | LINT-CALL-RECURSION |
            | 乙   | 源码/2.code | 1  | error  | LINT-CALL-RECURSION |

        场景: 变量和常量回调不构成可证实的递归
          当 检查同一个零件的下列方法
            | 名称 | 参数        | 正文                     |
            | 甲   | String 目标 | fun callback(var 目标)   |
            | 乙   |             | act 54.this.甲()         |
            | 丙   |             | act 54.this.甲()         |
            | 丁   |             | fun callback(String 丁)  |
          那么 不交付脚本诊断

        场景: 未使用的局部变量报告声明位置
          当 检查同一个零件的下列方法
            | 名称 | 参数 | 正文                     |
            | 检查 |      | Long 未使用=fun value()  |
          那么 只交付以下脚本诊断
            | 方法 | 相对源码     | 行 | 严重性  | 规则            |
            | 检查 | 源码/0.code | 1  | warning | LINT-VAR-UNUSED |

.. implementation:: 方法规则注册与 Graphlib 完整图检查
   :id: f3587181-5e51-49a7-95e1-0a228661beaf
   :status: active
   :implements: 812c75e5-1ad6-4d7d-9874-2c2310d8532d

   ScriptLint.ts 准备当前方法的只读输入并按注册表执行。VariableLint.ts 处理声明、使用及全局关系，ScriptRules.ts 处理命名、按行汇总文本码点和 act 自身写法。CallGraphLint.ts 从原分析的静态边计算闭合路径并记录调用点。Diagnostics.ts 以实体资源 GUID 检查独立和内联 Canvas，CanvasPreview.ts 保留白图并排除对应日志。C4 记录正式模块、high 策略及 floorOpen，指标解析维护开启标志与 TODO 的一致性。

.. verification:: 真实解析、多绑定、来源与递归行为
   :id: 90e16260-f7c9-4eb8-9ba7-d68f3066bec2
   :status: active
   :implements: f3587181-5e51-49a7-95e1-0a228661beaf

   LintFixture 从真实 .code 原文经 BescriptConverter、逻辑实体、SymbolTableBuilder 和 CallGraphBuilder 构造同次输入。lint.test.ts 核对规则标识、严重性、闭环消息、方法绑定和真实正文位置，覆盖重复声明和字符、属主消费、禁用语句、共享 AST 的独立全局作用域、直接和间接递归、变量与常量回调以及外部无环边。Host 文件模式回归确认独立和内联白图 PNG 都存在，缺图进入 Lint，JavaScript source map 与缺图均不产生相应刷新日志。fast-check 生成参数名称并验证同名全局只改变对应绑定的结果。Lint 覆盖率由模块指标棘轮验证。
