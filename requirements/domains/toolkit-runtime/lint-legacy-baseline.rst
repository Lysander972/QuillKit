旧版 Lint 行为基线
==================

.. source:: 其余 Lint 对齐、差异登记和行为验收
   :id: 47821068-8570-431b-b1ba-f49eb25eab08
   :status: active
   :source: 当前会话用户消息

   1. [BeScript Lint] 的规则以旧版规则描述为基线，明确登记新增、删除及行为变更。
   2. 行为测试核对实际规则效果，旧版描述作为验收依据。

.. interpretation:: 以固定版本的规则描述验收新版诊断
   :id: f3f07909-a3bd-4271-941c-a590c640298c
   :status: active
   :implements: 47821068-8570-431b-b1ba-f49eb25eab08

   对齐范围包含脚本、调用图、零件、载体以及工作区 Lint。旧版规则表给出意图，实际发出点补充适用范围、例外、严重性及位置。两者有出入时保留出入，既有规则的缺少接线单独记录。新版的新增、移除、规则变更须有明确依据，迁移缺口本身不构成目标规则变更。验收以新版入口的可观察行为为准，给定有效和违规的输入验证诊断 ID、严重性、来源位置及数量。旧版源码是查阅依据，验收只执行新版。

.. decision:: 以补丁分支固定提交为基线并复用领域诊断
   :id: 86b09320-c43d-4710-8a88-b87588561ad1
   :status: active
   :implements: f3f07909-a3bd-4271-941c-a590c640298c

   选用 ``origin/fix/canvas-spine`` 的 ``ec58b9ea102c8913d644b0ae746bc9c0d328c67e``。规则表 ``core/lint/LintRules.md``、规则标识 ``core/lint/LintRules.cs``、``docs/MCP_Lint_Spec.md`` 和 ``core/lint/LintEngine*.cs`` 共同定位旧规则。直接使用历史规则表会漏掉实际运行的规则，也会把仅有声明的条目标为已运行。以规则标识为索引，同时登记文档与实际发出条件。

   新版继续使用 LocalAst、SDK 签名、逻辑实体、调用分析和 Canvas 校验作为判定依据。运行时约束以实际参数检查和目标查找行为为准。旧工具的诊断级别和建议属于 Lint 合同，分别登记。每次对齐明确可观察的有效输入、失败条件及适用范围，再用新版真实入口执行正反例。复刻旧版文件扫描或直接运行旧版会引入另一套工程识别、解析与依赖，且无法验证新版入口。

.. design:: 逐条对齐旧版诊断并登记行为差异
   :id: 43476219-4953-423d-a490-0f75cb898f32
   :status: active
   :implements: 86b09320-c43d-4710-8a88-b87588561ad1

   下列条目使用固定提交内的文件名作为出处。未列入“明确的新版差异”的旧版已生效行为继续作为新版验收目标。现有设计见 :doc:`pure-lint`。

   **方法和零件**

   * ``LINT-AST-PARSE-ERROR`` （Error，脚本来源）。规则表要求报告 AST 构建失败。新版保存失败文件及原解析错误，继续检查有效脚本。缺少结构化行号时定位文件。
   * ``LINT-LINT-ERROR``（Error，失败源路径和可用行号）。``LintEngine.cs``、``MethodCalls`` 在基础数据或注册签名缺失时报告检查失败，规范要求其余规则继续执行。新版定位未知事件的清单首行和未知 fun、varf 的调用行，同批继续检查。自定义 act 的解析保留目标分析，缺源和解析失败使用各自诊断。
   * ``LINT-NAME-KEYWORD``（Error）、``LINT-NAME-APOSTROPHE``（Info）。``Naming`` 分别检查 BES 关键字和分组符号，定位名称来源。新版覆盖方法、参数、返回槽、局部声明及零件全局名。零件逻辑名使用原生文本字符约束。
   * ``LINT-PARAM-CLASH-GLOBAL``、``LINT-GLOBAL-CLASH-RETURN``（Error，脚本头部）。``UnusedVars.ValidateScriptVariableConflicts`` 按同一零件全局作用域检查参数和返回槽名称。新版已接线。
   * ``LINT-VAR-GLOBAL-TYPE-MISMATCH``（Error，首次冲突语句）。规则表把参数、返回和局部一并描述，``UnusedVars.ValidateScriptVariableConflicts`` 将头部重名单独报告，类型冲突使用局部声明。新版已按实际发出条件接线。
   * ``LINT-GLOBAL-CLASH-SCRIPT-NAME`` （Warning，零件变量文件）。 ``LintEngine.ValidateGlobalScriptNameClashes`` 对同一零件的每个同名全局变量报告一次，即使多个脚本条目同名。新版按符号表的绑定名和零件配置接线。
   * ``LINT-GLOBAL-CLASH-BUILTIN-PARAM`` （Error，零件变量文件）。 ``LintEngine`` 与 ``Builtins`` 用 SDK 注册的内置事件参数名与全局名比较。新版使用完整 SDK 事件参数集合。
   * ``LINT-NAME-CLASH-BUILTIN`` （Error，脚本来源）。 ``LintEngine`` 与 ``Builtins`` 检查自定义脚本名与内置零件动作同名。新版用 SDK 全部动作名称检查原始脚本名。
   * ``LINT-NAME-CLASH-EVENT`` （Error，脚本来源）。 ``Events.ValidateCustomScriptNameClashEvent`` 对自定义脚本名查该类型允许的事件名。新版使用当前零件类型的 SDK 事件。
   * ``LINT-EVENT-DEVICE-MISMATCH``（Error，事件组）。规则表列为已实现。``Events.ValidateEventDeviceMatch`` 对已知事件校验允许的零件类型，在旧版 ``core`` 中只有定义。新版对比全量 SDK 事件和当前零件的有效事件，定位清单首行。
   * ``LINT-BIRTH-BUILDING-EVENT-CLASH-CORE``（Warning，产生器脚本）。``Events`` 按产生器事件映射匹配目标机械核心，映射事件组内脚本同名才报告。新版使用已解析的导入核心和 SDK 事件注册名关联清单，逐个产生器绑定报告。
   * ``LINT-VAR-UNUSED`` （Warning，脚本或变量文件）。 ``UnusedVars`` 检查未读参数、局部变量及同一零件没有被各脚本读取的全局变量。新版共用实参和属主的有效读取判定，按共享源码的每个挂载计算。参数遮蔽和禁用语句不算全局读取。清单缺源或解析失败时，受影响零件不报告全局未读。
   * ``LINT-VAR-INLINABLE-CONST`` （Warning，赋值点）。 ``UnusedVars`` 要求 Float、Long、Bool、Color、String、Vector3 的 create 常量单赋值，所有消费位置允许内联，排除参数、返回槽和全局名。新版使用已知 SDK 签名及 AST 控制块确认替换位置和赋值可达性，支持旧版单一 create.string 消费的常量折叠。
   * ``LINT-VAR-INLINABLE-EXPR`` （Warning，赋值点）。 ``UnusedVars.CollectInlinableVarDiagnostics`` 的候选只来自 Fun 赋值：create 系列且实参全是常量走常量内联，其余 Fun 布尔返回值才走表达式内联。varf、dvf、act 以及带变量实参的 create.bool 包装赋值不进入该条。旧版要求 Bool 单赋值单消费且唯一消费处为 if 条件的 ``create.bool``。新版另外要求生产调用与 if 同块相邻、签名已确认且移动后符合条件限制，保持求值顺序。
   * ``LINT-TEXT-UNSUPPORTED-CHARACTER``（Error，源码文本行或资源来源）。``TextCharacters`` 校验脚本、列表文本、零件逻辑名、全局名及注释、Canvas 解析后的字符串；``Tables`` 检查表格文本列。新版共用逐行字符校验，允许 BMP 非控制字符、Tab、LF、CR，代码文件由 LF 合同在解析时处理 CR。

   **内置调用**

   下列规则来自 ``MethodCalls`` 和 ``Diagnostics``，定位调用语句。

   * ``LINT-CALL-PARAM-SIGNATURE-MISMATCH`` （Error 或 Warning）。多参报 Error，少尾参且已提供参数类型相符报 Warning，不兼容类型报 Error。类型检查允许 Any、Long 或 Float 到 Number、UI 家族到 UI，以及 SDK 标注的 String 隐式转换。新版按 SDK 定义的类型关系接线。
   * ``LINT-CALL-NOT-RECOMMENDED`` （Warning）。SDK 标注不推荐或已作废，报告 SDK 原因或已作废说明。新版将登记的说明投影到平台方法。
   * ``LINT-CALL-PARAM-IMPLICIT-TOSTRING-NOT-ALLOWED`` （Error）。未标注允许隐式转换的 String 形参收到非 String 值。新版已接线。
   * ``LINT-CALL-PARAM-ANY-MUST-VAR`` （Error）。Any 形参收到非 Any 的常量，变量和 Any 常量允许。新版已接线。
   * ``LINT-CALL-CONDITION-CONST-MUST-VAR`` （旧版 Error，新版 Warning）。if 或 while 的条件调用为 ``create.bool``、``bool.not``、``bool.and``、``bool.equal`` 或 ``bool.xor`` 时，运行时按条件对第一个 Bool 常量实参提示并继续准备脚本。新版保留同样的条件范围和提示粒度。普通调用、其他条件函数、变量和不同类型的实参不触发此条。
   * ``LINT-CALL-CONST-VALUE-MUST-BLANK`` （Error）。不支持写入值的常量类型必须留空，Enum 及 create.canvas 的 Canvas 常量允许写值，共用常量类型合同包含 Curve。新版检查已注册内置调用，共用类型词汇和固定常量合同。
   * ``LINT-FINDEXCEL2-KEY-MUST-NOT-ID`` （Error）。 ``findExcel2_*`` 首实参为值等于 ``id`` 的常量。新版已接线。
   * ``LINT-STRUCT-GETTER-NO-COPY`` （Warning）。Struct 的 get 系列第二实参为值等于 ``0`` 的常量。新版已接线。
   * ``LINT-CALL-FILENAME-NOT-FOUND``（Error）。``FilenameParams`` 根据注册的调用与实参位置核对工程文件名，检查静态文件名。新版对比工程资源的文件名与静态 String 实参。用户目录读取由运行时查找。

   **目标与调用图**

   * ``LINT-STRUCT-DEVICE-LOGICNAME-DUPLICATE`` （Warning，逐个重复零件的配置文件）。 ``CallTargets`` 按载体检查非空逻辑别名是否重复。新版以逻辑实体及其载体身份检查。
   * ``LINT-CALL-ACT-TARGET-ALIAS-NOT-UNIQUE`` （Warning）与 ``LINT-CALL-ACT-TARGET-ALIAS-NOT-FOUND`` （Error）定位到调用点。 ``CallTargets`` 在调用方载体作用域内按逻辑别名计数，先于类型和方法匹配。机械产生器使用导入机械作用域。新版调用图分别提供作用域内别名计数和按类型解析的目标。
   * ``LINT-CALL-ACT-SELF-MUST-USE-THIS`` （Error，调用点）。 ``CallTargets`` 在目标零件确定为自身且使用别名或数字时报告，也适用于已登记的内置动作。新版消费同次分析的确定零件目标，独立于方法调用边。
   * ``LINT-CALL-ACT-CAPABILITY-UNAVAILABLE`` （Error，调用点）。 ``CallTargets`` 对确定的零件实例按内置动作登记的能力要求报告实际缺少的能力。新版复用平台动作的碰撞要求和语义装配的零件碰撞能力，只有目标明确时报告。
   * ``LINT-CALL-DYNAMIC-METHOD-NOT-FOUND``（Error，调用点）。规则表要求全工程存在同名非私有自定义脚本。``CallTargets`` 实际检查常规调用、循环与调度、UIButton 回调、setAnimEvent 等登记族上的常量名称，对带别名的写法另外核对作用域内的别名，方法集合实际含私有。新版调度查动作接收者，动画查动作接收者及其载体，按钮以当前脚本零件为起点，允许别名；Device 和 Mech 变量动态调用按可能的有效公开方法集合检查，Mech 限机械核心及产生器注入的方法。变量实参留给运行时求值。
   * ``LINT-CALL-DYNAMIC-MAP-METHOD-FORMAT`` 与 ``LINT-CALL-DYNAMIC-MAP-METHOD-NOT-FOUND`` （Error，调用点）。 ``CallTargets`` 对 callClientMapRet 系列和 callMapFunc 系列的首个 String 常量要求恰好一处点且两段非空，再核对指定零件类型的公开自定义方法。新版在工程地图中按唯一别名定位目标零件，再匹配其公开自定义方法。动态 String 变量由运行时求值。
   * ``LINT-CALL-RECURSION``（Error，调用点）。``LintEngine.ValidateCallGraphRecursion`` 报告可静态确定的闭环，消息提供调用链。新版已接线。
   * ``LINT-CALL-RECURSION-POTENTIAL``（Warning，未解析调用点）。``LintEngine.ValidateCallGraphRecursion`` 对未解析 act 提示潜在递归，排除已知内置动作。新版已移除该条目。

   **项目结构和资源**

   * ``LINT-STRUCT-MISSING-IDENTITY``（Error，载体或零件）。规则表要求缺失目录身份时报告，允许从目录名推导身份。``LintRules.cs`` 的注释曾写过相反的推导限制，旧 ``core/lint`` 中无发出点。
   * ``LINT-STRUCT-DEVICE-MISSING-JSON``、``LINT-STRUCT-MECH-MISSING-JSON``、``LINT-STRUCT-MECH-DEVICE-NOT-FOUND``（Error），``LINT-STRUCT-MECH-ORPHAN-DEVICE``（Warning）。规则表分别要求校验已识别载体的零件配置、载体配置、已引用目录、未引用零件。旧 ``core/lint`` 中无发出点。新版投影已有实体结构诊断，缺索引须有符合载体格式的零件目录证据。
   * ``LINT-STRUCT-SCRIPT-ORPHAN`` （Warning，清单首行）。 ``ScriptOrphan`` 检查列表条目缺源或未列入列表的脚本文件。新版使用符号表的缺源记录和脚本组未挂载的 .code 文件，覆盖内联和仓库两种清单绑定。规则表另提未被任何列表或 GUID 引用的独立脚本，固定提交的发出范围是脚本组清单。
   * ``LINT-STRUCT-GUID-DUPLICATE``（Error，冲突伴生文件首行）。``Guid`` 对首个资源之后的冲突报告一次。新版按路径排序确定首个资源，诊断引用首个伴生文件。歧义绑定不选址，其它脚本继续检查。
   * ``LINT-STRUCT-MAP-MULTIPLE``（Warning，工程根）。规则表提出多地图或缺少名为 main 的地图时报告，旧 ``core/lint`` 中无发出点。现行载体识别以地图文件及结构为准。
   * ``LINT-STRUCT-TABLE-FORMAT``（Error，表文件及出错行）。``Tables`` 按游戏读取规则检查 .xlsx 列名、类型行、ID 和单元格格式。新版读取首工作表，检查首列、重复列名、支持类型、整数 ID 及值类型，每表输出首个格式问题。实体读取保留源版本校验。
   * ``LINT-STRUCT-COLOR-PALETTE-FORMAT``（Error，颜色表）。``ColorPalette`` 检查 setting.json 指到的既有颜色表的格式。新版选中唯一的已登记资源，复用 Canvas 的颜色表规则。
   * ``LINT-STRUCT-CANVAS-MALFORMED`` （Error，Canvas 来源或内联调用）。 ``Canvas`` 检查结构、字段和布局约束。新版独立和内联 Canvas 的解析及布局错误均进入此规则。有效布局继续用于文字可见性检查。
   * ``LINT-CANVAS-TEXT-INVISIBLE``（Warning，Canvas 来源或调用）。``Canvas.ValidateCanvasTextVisibility`` 对有可见文字内容却未形成可见文字的节点报告。新版 Canvas 渲染诊断已有对应入口。
   * ``LINT-CALL-CANVAS-UI-PATH-NOT-FOUND``（Error，调用点）。``Canvas`` 对 Canvas.readUI 系列的静态路径，在已知布局的同类 UI 路径集合中找不到时报告。新版并入独立和启用的内联布局路径，排除运行时路径变量，TextPro 和滚动容器分别归入 UILabel 和 UIRect。
   * ``LINT-STRUCT-UI-NAME-MISMATCH``（Warning，独立 Canvas）和 ``LINT-STRUCT-UI-INLINE-BINARY``（Warning，脚本内联位置）。规则表分别描述文件名与布局名不一致或缺名，以及脚本内联二进制布局。旧 ``core/lint`` 中无发出点。

   **明确的新版差异**

   * 新增 ``LINT-CANVAS-RESOURCE-GUID-MISSING``，独立和内联 Canvas 缺图时报告 Warning，刷新日志不发对应告警并继续出白图。依据为“缺guid不应该进日志而是应该进Lint”。
   * 新增 ``LINT-NAME-TS-ESCAPED``，错误使用 TS 视图转义拼写时按现行转换合同给 Error。标准 TypeScript 诊断作为独立通道交付。
   * 移除 ``LINT-CALL-RECURSION-POTENTIAL``。递归报告只使用确定静态闭环及完整回链。回调候选、缺失目标和无法展开的调用继续由分析保留原事实。
   * 方法检查对共享的代码仓库源码按零件绑定执行，局部未读变量使用真实声明行。源码依据新版代码文件 LF 合同校验换行。其余未接线的旧规则保持对齐目标。
   * 调用规则只检查启用语句。新版类型关系由 SDK 定义，常量检查接受新版格式中的固定原生值。
   * 条件 Bool 常量由 Error 调整为 Warning，同一条件只提示第一个 Bool 常量，符合脚本可以继续准备的行为。
   * 地图动态方法必须来自别名命中的目标零件。变量内联须保留原求值顺序，缺源后的全局未读检查须等待该零件的脚本齐全。
   * 常规动态调用按接收者查找，[零件]和[机械]变量只在所有符合类型及可见性的候选均缺少该名称时报告。按钮在别名无法解析但当前零件有同名回调时保留运行时行为。用户目录的 ``LoadUserPic`` 退出工程资源文件存在性检查。
   * 检查已登记的事件是否适用于当前[零件]类型，并执行四项载体结构检查。未知事件独立报签名缺失。结构诊断要求载体索引或数字零件配置作为文件证据。
   * 身份缺失、多地图、Canvas 文件名与布局名差异和二进制内联只有旧版规则声明，维持其实际诊断行为。表格类型按读取时的空白处理，跳过空 ID 单元格，首列及类型规则保留旧版 Lint 的约束。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 条件 Bool 常量采用旧版限制

        场景: 只限制指定条件函数的 Bool 常量参数
          当 检查同一个零件的下列方法
            | 名称 | 参数      | 正文                                  |
            | 普通 |           | fun create.bool(Bool 1)              |
            | 变量 | Bool 条件 | if{fun bool.not(var 条件)\n}         |
            | 常量 |           | while{fun bool.equal(Bool 1:Bool 0)\n} |
          那么 只交付以下脚本诊断
            | 方法 | 相对源码     | 行 | 严重性 | 规则                                    |
            | 常量 | 源码/2.code | 1  | warning | LINT-CALL-CONDITION-CONST-MUST-VAR     |

        场景: 静态别名检查与递归证据独立
          当 检查同一个零件的下列方法
            | 名称 | 参数 | 正文                    |
            | 调用 |      | act 54./缺失.目标()     |
            | 自身 |      | act 54./零件0.目标()   |
            | 正常 |      | act 54.this.目标()     |
            | 目标 |      |                        |
          那么 只交付以下脚本诊断
            | 方法 | 相对源码     | 行 | 严重性 | 规则                                  |
            | 调用 | 源码/0.code | 1  | error  | LINT-CALL-ACT-TARGET-ALIAS-NOT-FOUND |
            | 自身 | 源码/1.code | 1  | error  | LINT-CALL-ACT-SELF-MUST-USE-THIS     |

        场景: 变量读取只计算启用语句
          当 检查同一个零件的下列方法
            | 名称 | 参数                 | 正文                           |
            | 启用 | Long 值              | fun create.long(var 值)       |
            | 禁用 | Long 值              | /*fun create.long(var 值)     |
          那么 只交付以下脚本诊断
            | 方法 | 相对源码     | 行 | 严重性  | 规则             |
            | 禁用 | 源码/1.code |    | warning | LINT-VAR-UNUSED |

.. implementation:: 在现行方法和工程 Lint 入口接入旧版规则
   :id: 3df231fd-797c-4875-84a6-5d40d3e6e8ef
   :status: active
   :implements: 43476219-4953-423d-a490-0f75cb898f32

   ScriptRules 使用启用节点检查条件 Bool 实参，用当前零件 SDK 事件和 SDK 内置动作校验自定义脚本名称。BuiltinCallLint 用 ConversionBasis 查已登记的内置签名、类型关系和碰撞要求，检查参数、常量、调用建议、查询列、Struct 读取和动作能力。CallGraphBuilder 在已有 act 解析作用域内同时保留别名计数和可确定零件身份，ScriptRules 据此检查别名和自身调用。Diagnostics 按完整符号表检查全局变量名称冲突和同载体重复别名，位置分别为 vars.json 和 device.json。DiagnosticsService.unlistedScripts 用脚本组内尚未挂载的原始 .code 子节点生成清单诊断。各条规则的实现状态在逐条基线中登记。

   ProjectEntities 保存 Lint 输入和严格语义结果。符号收集保留歧义脚本绑定的来源候选，并只以唯一 GUID 建立机械导入。严格语义解算仍检查工程 GUID 唯一。Diagnostics 在工作区读取时投影载体、GUID、事件、清单和脚本解析问题。BuiltinCallLint 对已知接收者检查调度、动画和按钮方法，按变量类型约束其余动态方法候选，并检查工程资源文件名。VariableInlineLint 根据 AST 和签名检查内联条件，表达式内联只接受 Fun 布尔返回值。WorkbookLint 检查第一张工作表，颜色表共用 Canvas 调色板字段校验。CanvasLint 收集按节点类型区分的原生路径及可见字符串，布局使用 CanvasRenderer 的共享布局计算。

.. verification:: 在新版入口核对规则标识、严重性和来源
   :id: e10b7856-ef72-49b9-860b-26fe1bcb3c4b
   :status: active
   :implements: 3df231fd-797c-4875-84a6-5d40d3e6e8ef

   Gherkin 使用真实脚本解析、绑定和 ScriptLint，断言含两个常量的条件交付一条 Warning，核对规则标识、方法和源行，并排除普通调用与变量实参。lint.test.ts 补充全部指定函数、其他条件函数、禁用节点及源码引用的覆盖。

   lint.test.ts 用仓内 SDK 及真实源码验证少参、多参、不兼容类型、Any 变量和常量、String 显式转换限制、查询列、Struct 复制及作废提示。静态调用回归覆盖不同零件类型的同名别名、缺少目标、内置自身动作、this 和禁用语句。host-invocations.test.ts 通过 read_lint 检查自定义方法与内置名称、按类型约束的事件名、全局变量与事件参数、同零件脚本重名去重，以及载体内同名零件逐个定位。

   动作能力的 Host 回归使用同一 SDK 动作调用不可碰撞和可碰撞零件，只在缺少所需能力的调用位置给出错误。

   清单一致性复用实体快照的脚本组子节点。Host 回归在同一个脚本组放置已登记脚本、未登记 .code 和说明文本，仅后者中的 .code 触发清单首行的 Warning。

   「不推荐的 SDK 方法保留登记的原因，普通方法不提示」通过 SDK 文档解析及真实 LocalAst 执行，核对显式不推荐的原因、源行和级别。

   新版 Host 回归检查内联及仓库挂载缺源、脚本和 Canvas 解析错误以及同批有效脚本的诊断；工作区全局检查覆盖启用读取、禁用读取与绑定缺源。地图调用回归检查未限定名称、格式错误、别名缺失、错误类型和私有方法，同时验证公开目标及变量实参。方法 Lint 回归验证常量与表达式内联，并排除多次赋值、Any、受限条件、重复引用、求值会跨语句、varf 读值以及 create 系列包装赋值的情况。

   Host 入口验证载体四种结构异常各自的诊断标识、级别和位置，同批普通 source map 不触发载体告警。事件场景覆盖已知但不适用的事件、未知事件及映射核心组重名，跨事件同名保持有效。GUID 场景验证重复仓库文件定位伴生文件首行并继续输出有效脚本的调用诊断。动态方法场景覆盖调度接收者、按钮别名及私有回调、动画的第三实参、Device 公共方法及机械核心的候选范围。

   Host 资源场景用真实工作簿证明标准表格可读、错误调色板和损坏文件分别定位，检查工程内图片、缺失图片、变量文件名和用户目录图片。工作表规则测试核对空单元格、重复 ID、整数上下界、向量、颜色和文本字符。Canvas 场景验证同名节点类型错误、缺路径、布局尺寸失败、变量路径，以及 Canvas、脚本清单、零件和全局变量的字符限制。缺资源的内联及独立 Canvas 均保有白图预览和相应诊断，并发刷新日志无缺图诊断。
