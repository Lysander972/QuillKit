BeScript 格式
========================================

.. source:: BeColor 与 BeScriptArgument 声明整理
   :id: 89f36b9b-c5be-45a5-8cc6-3bcaaf3b12ce
   :status: active
   :source: 当前会话用户消息

   1. [SDK 声明] 写明 BeColor 调色板构造和 RGBA 分量语义。
   2. custom-logic.d.ts 复用 SDK 的 BeScriptArgument，统一常量类型表达。

.. interpretation:: bescript-type-declarations
   :id: f41fe7d1-bdde-4634-80b0-eaa08d1a1f21
   :status: active
   :implements: 89f36b9b-c5be-45a5-8cc6-3bcaaf3b12ce

   BeColor 的生成 SDK 说明调色板颜色和 RGBA 直写颜色都可读取分量，运行时按 0~1 读取。构造语法遵循下文「构造器、路径符号与静态事件函数」。SDK prelude 定义 Const 与 BeScriptArgument，方法参数使用统一映射，不再单独拼接 BeFloat、BeLong 与 Const 联合。

.. interpretation:: bescript-format 迁移解读
   :id: 03dd7af4-46d2-4974-b1e4-7d503e6ffa23
   :status: active
   :implements: 62d374e7-2073-4fd3-900f-06d0cc5d52d9, b2144c32-e0cf-4e2c-a67e-ebed8903e906, a03ba35e-fc79-4ab2-a756-2be183f13983, b3135ca9-e695-4421-aec0-eed2896a03d5, b16ea372-3ac3-4171-b293-7c18030954eb

   出发点是原文规定的格式、三层转换及工作区服务之间的数据权威和控制权。解读角度是区分格式校验、领域转换、源坐标与交付职责，不能用其中一项的通过宣称其余已完成。

   推导：CodeFile/LocalAst 由 Chevrotain lexer/CST、显式来源区间与保留式序列化承载，第一层不访问工作区。第二层显式接收 DeviceContext、basis、平台和目标闭包，用一棵独立 DTO 表达绑定、私有、事件、异步与禁用结构；共享源码不覆盖引用身份或修改共享 AST。第三层直接使用官方 parser/factory/printer；用户要求以整棵 AST 的官方打印取代自研缓存与局部装配，不再设官方打印对齐测试。位置使用 UTF-16。ESM 实现不改变 namespace/class 视图 DSL。

   TS 视图转换每次消费当前输入。逐行映射须关联来源、方法绑定、实际交付文本与读取基准；编辑回写按实际文本区间关联来源。运行时位置与正文一并交付给内存消费者，落盘由整个 Toolkit 区域的声明负责。

   “Basis 当显式查找表是合同”指转换依赖显式输入。工程模型解析脚本来源，Context 的有序组保存绑定，实体写回直接使用绑定。组种类和事件名只在组上保存；脚本清单转换成函数条目后，转换依据不再保留另一份待匹配的脚本身份。

   通过一个 TS 注释边界，把官方节点提升为保留语法形状、带类型化注释和禁用节点的 DTO。写回需要工程基准中的 Context 和 basis：方法绑定、签名原文和布局从基准取得，调用、参数值和语句结构由当前语法确定。写回只携带来源引用；正向计算的坐标供打印定位，Canvas 由主转换在已解析的参数位置处理。静态检查拒绝旁路使用 TS 注释 API、文本层读取语义与原文。

   TS 与 BES 各有唯一的转义边界，沿用旧版规则。旧版支持的名称和文本必须继续可生成、可编辑、可写回。零件视图、平台声明和 CodeRepo 不各自决定名称或字面量的编码。

   生产代码和测试同等受约束。转义逻辑集中在明确白名单，其他位置中形似转义的处理默认报错；只有实际不属于 TS/BES 转义、并在该处注释说明用途的操作才通过。固定原生输入和精确期望是被验证的数据。

   结论是保持唯一 TypeScript 三层转换链与工作区生命周期边界，以当前语义决定输出、来源只保留格式。夹具数量随测试工程内容变化，真实语料验收以当前夹具目录中实际发现的全部 ``.code`` 文件为范围，要求语料非空并逐文件执行两轮字节往返。其余验收包括独立 AST 与语义编辑断言、当前平台依据、实际位置及工作区交付。用官方 TypeScript 解析核对正文位置，files 模式随整区发布、纠偏、删除正文，memory 模式只交付内存结果。

.. decision:: 三层纯转换与官方整树打印
   :id: c906c4dd-67f0-4e0a-a377-5c0125d51d35
   :status: active
   :implements: 03dd7af4-46d2-4974-b1e4-7d503e6ffa23

   必要性是同时保持 BeScript 原文、引用身份、TypeScript 语义和工作区生命周期。已有 Chevrotain lexer/CST、LocalAst、DeviceContext、TypeScript 官方 parser/factory/printer。选择按三层转换的既有输入输出组合这些能力：第一层保留来源并建立局部 AST，第二层接受显式语义和绑定，第三层负责官方 TS 文本读写。

   选择直接交付官方整棵树的打印结果，删除外壳装配、方法片段缓存与修订判定。每次处理当前输入，代码随之少一套状态和失效规则。逐行映射由第二层提供来源、工作区提供绑定身份，第三层以官方打印文本量取实际位置。用文本区间、来源、视图读写及发布行为验收。

   零件 Context 与官方 TS AST 之间只有一棵顺序转换的 DTO 树。树形镜像视图实际使用的命名空间、类、成员、块、语句、表达式、调用、实参与类型。官方 AST 进入适配边界即提升为 DTO；生成方向先构造 DTO，只在输出边界创建官方节点。DTO 禁止官方节点、节点回指、原文副本或额外数据源。块注释位置在树内替换为有语义的注释、禁用指令或含子树的禁用控制节点。

.. design:: BeScript 文本、绑定 AST 与官方 TS 文本转换
   :id: db44b4b5-97b6-46c7-a357-ae07ff8cb505
   :status: active
   :implements: c906c4dd-67f0-4e0a-a377-5c0125d51d35

   Vocabulary 定义词汇、类型与有限转义，CodeFile 保存版本、头部与原始正文；第一层 BescriptConverter 使用 Chevrotain lexer/CST 解释正文，LocalAst 与 SourceLayout 保存局部绑定及来源区间，保留式写出从当前 AST 生成语义并恢复可保留的格式。BeScript 字面量转义和 .code 行结束位置扫描直接调用原模块的 TypeScript 实现；行扫描一次交付整份文本的 UTF-16 偏移，头部与正文解释仍在同一既有解析入口。该层没有工作区 IO、零件身份或跨请求缓存。

   BES 头部和正文解码、写出共用 Vocabulary 的旧版转义。局部 AST 的调用节点只保存结构化调用；命令原文只存于 SourceLayout。文本字段只承载注释和跳过内容。参数保留解码值，未编辑的拼写从工程基准恢复。TS 的标识符由 TsViewNames 转换，字符串字面量由 TsViewStrings 生成、由官方 TS 解析器读取；所有产物生成器使用这两处固定入口。原名、TS 转义名和压缩双方的方法键各在所属边界解释。转义不查询平台表；平台调用只查预建的压缩双射。

   BES 关键字由 Vocabulary 定义并由脚本 lint 报错。脚本 lint 使用 TsViewNames 阻止把转义后的 TS 名字当成 BES 原名。根 ESLint 在生产和测试源码的 TS 语法树中检查转义原语、标记比较以及标记的切分、拼接和改写。白名单为 Vocabulary、其字面量转义实现 BescriptEscapes、TsViewNames 和字符串字面量边界的 TsViewQuotes、TsViewStrings；非转义用途以就近的 ``@not-escape`` 说明被处理的实际格式或数据，空注释无效。TsViewQuotes 生成字面量文本，TsViewStrings 通过官方 AST 构造保留同一字面量的拼写。

   DeviceContext 保存按工程模型解析的脚本绑定、全局变量、有序脚本组和元数据。每个函数包含绑定和 LocalAst，绑定直接携带已解析的源码相对路径。转换依据提供执行身份、平台映射及调用目标。DeviceTsConverter 从绑定生成 TS 成员名，以 DTO 表达私有、事件、异步、禁用和调用关系。共享源码的不同引用保留各自身份并复用原 AST。DeviceEntity 按绑定路径写回，原 Context 标识应移除的内联脚本。

   CallMapping 正反转换均使用 :doc:`../toolkit-runtime/sdk-document` 定义的唯一压缩双射。由 TS 接收方或显式属主类型进入相应作用域，再以方法名、泛型实参及实参数量唯一确定平台调用，包括新增语句。平台调用类别必须能从 TS 表达及其唯一表项确定；相同 TS 表达对应多个平台调用时在构建表时拒绝。来源记录仅用于恢复原文格式，不参与调用识别或重名消解。

   赋值右侧的显式 ``as`` 声明 BES 赋值类型；无断言的赋值使用平台调用的结果类型。正向转换在两种类型不同时生成断言，沿用旧版 ``origin/fix/canvas-spine:core/tsview/Conversion/TsViewBodyToBescriptMapper.cs`` 的 ``TryMapAssignment`` 表达。异步遵循 ``origin/fix/canvas-spine:core/tsview/Validation/TsViewAsyncValidation.cs`` 的 ``RewriteAsyncForTsView`` 与 ``RewriteAsyncForBescript``：``Async`` 双侧等待，``TsAsync`` 只生成 TS 的 ``await``，``Sync`` 两侧均不生成等待关键字；自定义脚本的 TS 等待取有返回值的异步目标签名。落成语句按同一次解析的签名决定等待方式，``delay``、条件与循环保留各自结构。编辑文本的等待与签名不符时失败。仍绑定的语句只透传来源引用；语法适配器不得从原语句拷回表达式或调用信息，也不得将赋值类型和等待方式编码进注释。

   TsSyntax 是官方 AST 与 DTO 之间唯一解释和生成注释的边界。禁用节点在生成方向直接构建，直到官方打印时才生成 TS 注释；不得先打印再解析来构造 DTO。禁止在 TS 注释中序列化来源对象、语义对象、Base64 或内部标记。DeviceTsConverter 写回显式接收原 Context 和 basis，按类成员名确定方法身份。调用映射只从 DTO 与压缩表取得语义；已绑定的原脚本只提供原有拼写。BodyWriter 只由第一层序列化调用，唯一负责命令原文、空白和格式恢复。静态检查拒绝映射层访问官方 AST、原文恢复和 TS 文本层。

   视图类型节点使用具名的 TsViewType 类，直接以枚举区分 void 和引用类型，保留名称与类型实参。类成员、表达式、指令和语句用具名节点类表达，各类只携带自身所需的数据；同一结构的有限节点种类直接用枚举。方法体和语句来源经节点方法更新，保留节点类别及其余字段。

   第三层 TsViewText 读取官方 parser 的结果，TsViewPrinter 通过官方 factory 构造 AST，再对完整 AST 调用 ``ts.createPrinter().printFile``，直接交付其结果。引用指令进入同一棵 AST；扩展 TS AST 和标准 TS AST 无缓存。第一阶段按 BeScript AST 指纹短路，第二阶段按零件共享 Context，第五阶段的官方打印文本进入同代交付缓存。正向转换从当前布局投影源区间；TsLineMap 从同一棵 DTO 取得来源和结构，官方打印结果只用于量取 TS 语句、控制块边界与注释位置。定位不得重新提升打印后的语义或来源。源区间及视图区间均使用 UTF-16 半开偏移和从 1 开始的物理行号。共享源码按各绑定定位，生成外壳及新增语句的来源为 None。文本层不能导入语义转换、BES Context、原文布局或写回模块。根 ESLint 检查该导入边界以及注释 API 的直接、别名与解构调用。

   TsViewConversion 将映射随同次文本和读取基准交付。BES 开头和块尾的偏移与物理行号由第一层依据词法 token 一次记录，MethodOrigins 只关联脚本路径，不访问原文。写回只解析当前编辑语法，按实际编辑区间移动原视图已交付的语句范围与来源引用，由第一层统一恢复 BES 原文格式。ESLint 在工作区 TS 桥接中只允许生成入口构造和定位原视图。局部 AST 的调用只保留结构化名称和解码参数值；原有拼写由 SourceLayout 独占。内联 Canvas 由类型化常量映射直接调用唯一的 CanvasConverter，包含禁用语句内的常量；每次只解析当前参数位置的输入，不另外扫描 BES 或 TS 树，也没有替换转换器的注入接口。

   零件方法位置使用本次输出的方法身份和偏移，以结构化位置直接随 TsViewEntity 交付给内存消费者。TsViewEntity 编码只交付正文。写回接收原视图、工程基准和独立的编辑文本。编辑区间基于原视图，不从提交文本重建原视图；引用路径由工作区提供，改变引用的编辑报错。整区写入、纠偏和删除归 Views 与实体层，外部调度由 Host 编排。

   设计绑定三层纯转换、零件 Context、工作区 TS 服务及直接架构和测试；不绑定无关 Host、Canvas 缓存或整个工程模型。第一层验收递归枚举测试工程中的全部 ``.code`` 文件，要求语料非空，并在内存中逐文件比较两轮往返的 UTF-8 字节。独立 AST 及语义编辑断言、共享源码独立绑定、实际输出坐标、平台依据变化和成组发布分别检查各层，单层通过不代替其余层验收。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 原生脚本保留式解析和写出
        场景: 连续两轮保留中文值和正文末尾空行
          当 对下列原生脚本执行两轮解析及写出
            """
            begincodeV2
            name:显示文本
            lines:
            String label=fun create.string(String 中文文本)

            endcode
            """
          那么 两轮写出的 UTF-8 字节均与原生脚本一致
          而且 同一脚本改为 CRLF 后按原生格式拒绝

.. interpretation:: 保留原生属主和空字符串值
   :id: 8a3b7124-9b4e-4359-95d2-47a45bc57dd5
   :status: active
   :implements: f7842815-9006-44ef-b680-75fac86168ba

   从具体调用的语义和发布声明定位。``varf UIRect.变量.active(...)`` 调用 UI 祖先方法，原有合约要求它能生成、编译并写回同一属主。``String `` 是带空字符串值的实参，TS 需要显式传 ``""``。生成的视图应能同时完成平台调用映射和 TypeScript 检查；正向通过后还要验证编辑及写回。

.. decision:: 在建表时应用继承，以类型确定常量形状
   :id: 90f29721-c8e4-47ce-87f3-dfa48d203c92
   :status: active
   :implements: 8a3b7124-9b4e-4359-95d2-47a45bc57dd5

   旧版 ``core/sdk/BuiltinMethodMap.cs`` 的 ``GetVarFuncForward`` 和 ``GetVarFuncReverse`` 对 UI 子类型先取自身，再查 UI 基类。沿用其继承结果，在发行 SDK 投影时完成解析，保持当前双射的单次查询。旧版 ``core/tsview/Conversion/ConstFillMode.cs`` 的 ``BuildGenericConstExpression`` 依据类型决定实参形状，空字符串仍占一个槽；若按值的长度决定实参数量，视图会与声明分叉。

.. design:: UI 继承签名和带参常量的双向映射
   :id: b6dd65cf-1079-4b8d-ac96-db60a4554d15
   :status: active
   :implements: 90f29721-c8e4-47ce-87f3-dfa48d203c92

   构造平台方法时，把 UI 基类的 ``varf`` 签名按继承关系投影到子类型；子类型直接登记的同名方法优先。双向键使用调用中的子类型，继承签名保留声明归属，SDK 只在基类声明继承成员。字符串包括空值都生成一个字面量实参。构造许可、固定值和抽象 UI 占位按下文「路径树与 SDK 单类投影」处理。

   .. code-block:: gherkin

      # language: zh-CN
      功能: UI 继承方法与空字符串常量

        场景大纲: UI 子类型按自己的属主双向查询继承方法
          当 在发行 SDK 的属主 "<属主>" 下查询原方法 "active"
          那么 正向映射的调用名为 "active"，类型实参为 ""，实参数量为 1
          而且 以调用路径 "active" 和 1 个实参反查得到 "active"
          而且 以调用路径 "active" 和 0 个实参反查无映射

          例子:
            | 属主     |
            | UIRect   |
            | UILabel  |
            | UIButton |

        场景: 空字符串是带一个空实参的常量
          当 将 "String" 常量 "" 投影为 TS 表达式
          那么 TS 常量使用 "BeString.Const" 且实参如下
            """
            [""]
            """
          而且 写回得到原生常量 ""
          而且 写回旧工厂方法 "BeString.fromBeConst" 时报告 "常量必须使用 new 构造器"

.. implementation:: SDK 投影和常量实参数量
   :id: 82f0afb6-a0b5-4406-91d6-bbbb824146a4
   :status: active
   :implements: b6dd65cf-1079-4b8d-ac96-db60a4554d15

   SdkDocument 将有效继承签名送入 CompressionTable，SdkTypeDeclarations 根据声明归属生成基类成员。ConstantMapping 保留带值常量的实参，StatementMapping 报告具体缺失的属主和方法。

.. verification:: 继承调用和空字符串经过发行 SDK 编译和写回
   :id: 781fc113-e8d5-4e8a-9537-ddaefbe66372
   :status: active
   :implements: 82f0afb6-a0b5-4406-91d6-bbbb824146a4

   用发行 SDK 验证全部 UI 子类型的继承调用、参数个数及非继承属主。Host 读取并编译含继承调用及空字符串的视图；删除字符串实参应被拒绝，改变 UI 属主、实参及空分隔符后提交，用原生脚本字节核对写回。

.. interpretation:: 按参数槽验证实际变量类型
   :id: e795a46f-43f1-49d4-8c04-380f9eefd1c7
   :status: active
   :implements: d62797c1-aa70-46fc-8361-ba0a983d97de

   从零件视图读取时的 ``String → Any`` 错误出发，区分实参槽、实参语法和变量的声明类型。字符串变量可以进入 ``Any`` 参数槽，生成视图和编辑写回应一致。全局变量仍按现有合同集中在一个对象内，并以保留类型的属性参与同一参数校验。验证同时覆盖允许与拒绝的输入。

.. decision:: 参数槽规则由同一签名驱动
   :id: 9646feb9-6c40-4fa8-bd68-e83928781aa8
   :status: active
   :implements: e795a46f-43f1-49d4-8c04-380f9eefd1c7

   复用发行 SDK 已有的参数类型和隐式转字符串标记，使转换和声明消费同一投影。把宽参数槽写进类型继承会同时放宽属主、赋值和条件检查；因此只在验证实参变量时应用宽参数槽规则。常量继续由既有的类型化映射检查。

.. design:: 变量实参与常量分别校验
   :id: 2357b5ca-031c-4de8-be6d-3d402f4dfdd9
   :status: active
   :implements: 9646feb9-6c40-4fa8-bd68-e83928781aa8

   正反向都先解析变量绑定，再按参数槽验证类型。``Any`` 槽和显式允许隐式转换的 ``String`` 槽允许具体类型的变量，其他槽接受同类型及其显式子类型，例如 ``Float``、``Long`` 到 ``Number`` 和 ``UILabel`` 到 ``UI``。``Any`` 槽的常量是无参 ``new BeAny.Const()``；隐式 ``String`` 槽的常量使用 ``BeString``。属主、赋值和控制条件继续使用各自的类型规则。全局属性与局部变量共用实参验证。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 参数槽分别校验变量和常量

        场景大纲: 变量实参按参数槽和发行类型层次通过
          当 校验 "<变量>" 变量进入 "<参数>" 参数槽，隐式字符串转换 "<转换>"
          那么 变量实参通过校验

          例子:
            | 变量    | 参数   | 转换 |
            | String  | Any    | 关闭 |
            | Long    | String | 开启 |
            | Float   | Number | 关闭 |
            | Long    | Number | 关闭 |
            | UILabel | UI     | 关闭 |

        场景大纲: 普通参数槽拒绝反向继承和隐式转换
          当 校验 "<变量>" 变量进入 "<参数>" 参数槽，隐式字符串转换 "关闭"
          那么 变量实参因 "<变量> → <参数>" 被拒绝

          例子:
            | 变量   | 参数   |
            | Long   | String |
            | Number | Float  |
            | UI     | UILabel |

        场景: Any 空常量无实参并能写回
          当 将 "Any" 常量 "" 投影为 TS 表达式
          那么 TS 常量使用 "BeAny.Const" 且实参如下
            """
            []
            """
          而且 写回得到原生常量 ""

        场景: Any 槽拒绝非空常量
          当 将 "Any" 常量 "文字" 投影为 TS 表达式
          那么 常量映射报告 "此参数不允许非空常量"

.. implementation:: 调用转换共用参数槽语义
   :id: cef2c358-56b2-4a2e-bc59-67c3b1f604a0
   :status: active
   :implements: 2357b5ca-031c-4de8-be6d-3d402f4dfdd9

   SdkDocument 投影隐式转换标记和 ``Any`` 空常量规则，SdkTypeDeclarations 依同一签名生成参数类型。CallMapping 在两个方向用 ConversionBasis 验证变量实参，ConstantMapping 验证常量的类型及语法形状。

.. verification:: 原生调用、TS 诊断和编辑写回
   :id: ee9cc850-42d5-43bf-97d9-b094499208d5
   :status: active
   :implements: cef2c358-56b2-4a2e-bc59-67c3b1f604a0

   正反转换核对 ``Any`` 空常量、具体变量、隐式与普通 ``String``、数值与 UI 的子类型方向及不兼容输入。发行 SDK 样本从实际脚本生成视图，由 TypeScript 验证调用，修改为全局对象属性和空常量后正式提交，逐字核对写回脚本。

.. interpretation:: 全局对象保留标识符和变量声明类型
   :id: 0aeb5c4e-c6ca-4d00-be22-a6b874262d5d
   :status: active
   :implements: 220e1fb2-4ea8-48cd-870c-8cae210ded94

   用户以 Canvas 全局变量、UI 局部变量及字典和列表调用为例，要求保留合并后的对象形状。字段和成员访问使用标识符点号语法，生成视图不得出现字符串下标。普通调用直接使用接收方的声明类型，显式不同属主或编辑器调用类别继续表达原生语义。局部变量的首次赋值直接初始化，单独声明只适用于需要补声明的脚本返回槽。验收核对完整生成视图的访问语法、初始化结构和编辑后的原生调用。

.. decision:: 从声明绑定确定普通调用的属主
   :id: 2b4da95c-19ee-4db9-bd70-864f8a54c860
   :status: active
   :implements: 0aeb5c4e-c6ca-4d00-be22-a6b874262d5d

   字段和调用成员沿用统一的 TS 名称转换，类型由原有初始化式提供。第二层已有局部、参数与全局绑定以及 SDK 压缩双射，可直接解析和映射接收方。由原语句补找属主会遗漏新插入的调用；另加类型表或注解会重复声明。复用当前绑定，并仅在原生语句表达不同属主或调用类别时使用既有显式语法。局部声明 DTO 携带初始化式和语句来源。条件首次取值用带初始化的声明和读取该值的守卫表达，循环每轮在守卫前执行同一个初始化式。这样避免为了拆行后再赋值引入前置空声明，也避免复制循环条件调用。仅有禁用写入的局部绑定连同初始化式保留在禁用注释中。

.. design:: 零件全局标识符和直接变量调用
   :id: a4474209-469c-4f4b-9c5a-acc7719a4564
   :status: active
   :implements: 2b4da95c-19ee-4db9-bd70-864f8a54c860

   全局字段集中在一个 ``readonly #globals`` 对象中，声明、读取和赋值共用 ``TsViewNames``。第三层只接受全局对象的标识符属性声明，变量绑定只认 ``this.#globals.<标识符>``；全局对象的原型设置语法由统一的名称转换避开。每个属性由原有类型化初始化式提供具体类型。

   普通变量调用的声明类型与原生属主一致时，生成直接调用。写回使用接收方绑定的声明类型和 SDK 双射，以方法名、泛型实参与参数个数确定原生调用。显式不同的属主须通过类型校验，编辑器变量调用保留 ``EditorValue<T>`` 类别。调用识别只消费当前语法与绑定。

   所有成员访问用标识符点号语法，官方 AST 适配层只提升点号访问。局部变量首次启用赋值生成一条带类型和初始化式的 ``var`` 并携带调用来源，嵌套块使用相同规则。后续赋值仍是赋值。参数和全局绑定沿用各自的声明。只有无启用赋值且没有其他声明来源的脚本返回槽需要补裸声明。变量仅在禁用语句中赋值时，将带初始化的声明写在首个禁用注释里。条件首次写入用一个带初始化的变量声明和一个同名变量守卫实现，循环把两者放入同一循环体内，继续或下一轮都重新求值。控制语句与初始化式映射到同一条原生条件。写回先登记函数作用域的局部绑定，再沿同一赋值规则解释初始化式。异步分析读取启用的初始化式。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 零件全局标识符和直接变量调用

        场景: Canvas 全局属性与 UI 局部变量直接调用
          当 将声明 Canvas 全局变量 "gm_canvas" 的下列原生脚本生成零件视图
            """
            begincodeV2
            name:Mount
            return:UIRect gmRoot
            lines:
            UIRect parent=varf Canvas.gm_canvas.readUIRect(String Parent)
            UIRect gmRoot=varf Canvas.gm_canvas.readUIRect(String Root)
            varf UIRect.parent.addSon(var gmRoot)
            endcode
            """
          那么 生成视图使用全局标识符 "gm_canvas" 和局部变量 "parent" 直接调用
          而且 所有成员访问均使用点号，局部变量声明符合下列初始化结构
            | 名称   | 结构     |
            | parent | 调用初始化 |
            | gmRoot | 调用初始化 |
          而且 将画布路径从 "Root" 改为 "Main" 后写回原生属主和泛型方法

        场景: 返回槽缺少启用赋值才生成裸声明
          当 将声明 Canvas 全局变量 "gm_canvas" 的下列原生脚本生成零件视图
            """
            begincodeV2
            name:Mount
            return:UIRect result
            lines:
            /*UIRect result=varf Canvas.gm_canvas.readUIRect(String Root)
            /*UIRect disabled=varf Canvas.gm_canvas.readUIRect(String Disabled)
            while{Bool running=fun create.bool(Bool 0)
              UIRect child=varf Canvas.gm_canvas.readUIRect(String Child)
              fun break()
            }
            endcode
            """
          那么 所有成员访问均使用点号，局部变量声明符合下列初始化结构
            | 名称    | 结构     |
            | result  | 裸声明    |
            | running | 调用初始化 |
            | child   | 调用初始化 |
          而且 将画布路径从 "Disabled" 改为 "Paused" 后写回原生属主和泛型方法

.. implementation:: 由变量绑定读写调用和全局成员
   :id: c1971eb5-7cd5-4826-a124-62e857f78181
   :status: active
   :implements: a4474209-469c-4f4b-9c5a-acc7719a4564

   GlobalMapping 投影标识符字段与既有初始化式。VariableMapping 直接解析局部名称和全局对象属性。CallMapping 在普通调用中复用绑定的声明类型，显式属主和类别仍通过同一双射映射。StatementMapping 依据启用写入选择首次初始化的语句，回写先登记局部绑定并复用赋值解释。TsSyntax 使用官方 AST 读写点号成员、带初始化式的声明和条件守卫，TsLineMap 将守卫及声明关联到原生条件来源。

.. verification:: 带类型的属性调用经过转换和 Host 提交
   :id: d6ca1055-7c7e-4e84-ade1-2fef77d49277
   :status: active
   :implements: c1971eb5-7cd5-4826-a124-62e857f78181

   行为场景以发行 SDK 的签名生成零件视图，遍历官方 AST 确认成员访问无下标、返回槽的首赋可直接初始化，并核对裸声明只用于缺少启用赋值的返回槽。转换回归解析禁用声明、检查循环体只有一个条件调用、拒绝拆开的普通局部声明，并覆盖转义字段、同名隔离和下标拒绝。Host 回归覆盖字典泛型读取、嵌套首赋和后续赋值、循环条件及禁用初始化编辑，检查 TypeScript 诊断并比较实际落盘的原生全文。

.. interpretation:: 即时生成与写回使用同一语法
   :id: 78e39224-6f1f-422c-9f4e-3c83e603a4d7
   :status: active
   :implements: 4043a8e8-c17e-4f4a-abd2-aa878853ea02, b1cfb33a-b43a-4619-9d59-ff97cf84290b

   原生工程是派生视图的来源。读取时即时生成视图，回写只接受本次生成所用的语法，验收应把旧写法交给实际回写入口并检查失败。常量使用构造器表达空值、单值、多参或格式枚举。Canvas GUID 在视图中成为可定位到 TSX 的路径符号，声明和零件视图共用逐级命名规则。事件函数体属于原来的静态注册位置。Canvas 枚举区分原生存储格式，保留原生值的往返语义。

   工程颜色表是两类视图引用的共同来源。已有脚本与布局可以保留源数据中的颜色键，TypeScript 根据当前发布的键集合报告失联引用。单字符串 BeColor 构造从生成声明和视图回写两端移除。纯 RGBA 及原生带键形态仍须分别往返。

.. decision:: 在现有 AST 和工程索引中表达构造与引用
   :id: f333bee0-86c6-436a-afd8-d5cbc31a572c
   :status: active
   :implements: 78e39224-6f1f-422c-9f4e-3c83e603a4d7, f41fe7d1-bdde-4634-80b0-eaa08d1a1f21

   复用现有 TypeScript AST、参数槽字典和工程实体索引。构造和函数调用由不同的 AST 节点表达，派生路径既提供 SDK 符号，也用于写回查找原生 GUID。并行解析旧写法需要维护额外语法与验收分支，即时生成的视图只需要当前语法。静态注册对象已区分事件组，直接放置脚本函数即可承载同名处理器及各自来源。

   复用渲染侧的工程颜色表读取和 TypeScript 检查。发布一份包含实际颜色键的环境声明，由脚本 SDK 与 Canvas 类型模块引用。保留带键原生形态中的原始通道，把键放进受约束的表达式，避免用运行时查表值改写源数据，也避免维护两份键集或专用诊断。

.. design:: 构造器、路径符号与静态事件函数
   :id: 298ae518-9395-4b8b-b58d-877c7a96f898
   :status: active
   :implements: f333bee0-86c6-436a-afd8-d5cbc31a572c

   生成与回写采用 ``new`` 表达式，并按参数槽校验构造器类型、参数数量与字面量。Canvas 非空构造由格式枚举和载荷两参组成。内联载荷为 TSX 模板，GUID 载荷为逐级路径符号。``custom-logic.d.ts`` 声明该符号并引用对应的 ``.tsx`` 模块。地图类型使用地图名并与 Canvas 声明写入同一索引，零件视图使用同一地图命名空间。事件体直接出现在 ``static`` 中的 ``registerEvent_*`` 对象内。

   BeColor 的纯数字构造保留四个 RGBA 通道。原生仅带颜色表键时，构造器接收一个 ``ColorPalette.get("键")`` 调用。原生同时有通道和键时，保留四个数字，末尾再传该调用。回写接受同样的颜色表达式，拒绝裸字符串参数。工程生成的 ``palette.d.ts`` 声明键及其 RGBA，``ColorPalette.get`` 和 Canvas TSX 字段共用这组键。颜色表失联或键不存在时，已生成视图由 TypeScript 报告错误。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 即时生成的视图常量语法

        场景大纲: 旧工厂方法不能写回
          当 将 "<类型>" 常量 "<值>" 投影为 TS 表达式
          那么 写回旧工厂方法 "<方法>" 时报告 "常量必须使用 new 构造器"

          例子:
            | 类型   | 值  | 方法                 |
            | String | 文本 | BeString.fromBeConst |
            | Curve  | 0,1 | BeCurve.fromPoints   |

        场景大纲: 原生调色板颜色保留键及已有通道
          当 将 "Color" 常量 "<值>" 投影为 TS 表达式
          那么 写回得到原生常量 "<值>"

          例子:
            | 值                       |
            | UI-蓝色                  |
            | 255,26,0,255,UI-红色     |

.. implementation:: AST 和路径索引实现现行视图语法
   :id: cc2a31a6-ba3f-44ca-b20b-6cf544ad1adc
   :status: active
   :implements: 298ae518-9395-4b8b-b58d-877c7a96f898

   ConstantMapping 生成并读取 TsViewConstruction，TsSyntax 在两种 AST 之间映射。SdkTypeDeclarations 声明构造器签名。SemanticAssembly 从工程实体计算地图与 Canvas 名称，ScriptReferences 发布逻辑声明。MethodMapping 将各组事件函数及其脚本来源交给静态块的读写逻辑。

   ProjectPaletteReference 从同次工程快照发布颜色表声明。ConstantMapping 保留原生通道及键并使用 TsViewCall 表达键引用。SdkTypeDeclarations 只允许调色板条目进入对应构造签名。CanvasTypeDeclarations 使用相同键类型约束颜色字段和 ``palette``。

.. verification:: 现行视图往返与旧视图拒绝
   :id: 9886446d-d7c4-4291-a075-b4acd3b0c53c
   :status: active
   :implements: cc2a31a6-ba3f-44ca-b20b-6cf544ad1adc

   Gherkin 向常量回写入口交付旧工厂调用，检查诊断。SDK 工程测试修改生成视图中的旧版常量、Canvas 符号及原生调用，核对回写拒绝、TSX 定位和新 GUID 落盘。事件生命周期测试通过 Host 写回事件函数并核对源码、清单和大纲。

   转换回归检查两种原生带键形态，拒绝旧单字符串构造。Host 工程测试以真实 XLSX 生成支持文件，解除颜色表关联后检查零件 TS 和派生 Canvas TSX 的 TypeScript 诊断，恢复关联后诊断清零。使用同一批支持声明编译手写 TSX，确认颜色字段的字符串键同样随颜色表失联报错，旧单字符串构造始终报错。

.. interpretation:: 每个路径命名空间和平台值类型只有一个声明
   :id: ef932a4e-cdb6-493e-8376-e8a8a233be9d
   :status: active
   :implements: e53ddaa8-38ca-421d-9245-e119d12c8a94, bce620e2-7f82-40b5-a8d9-b1e3614ceefe

   用户指出的问题出现在实际发布的声明和零件视图。同一父路径下的 Canvas 和零件共享一个命名空间，每个层级只声明一次。目录逐级对应命名空间，地图和机械的文件名对应末端命名空间。发布声明、零件视图和跨零件调用共用该身份。零件头注释去掉重复派生的 ``outer`` 字段。每个 SDK 值类型的构造、静态成员和实例成员使用一个类声明。参照旧版 C# 确定构造许可，抽象 ``BeUI`` 禁止直接构造。保留 ``Const<T>`` 的编译期隔离。调用方只加载公开声明时，具体零件仍须满足 ``Act`` 的目标约束。

   原生字面量替换常量构造器的实参表示。Bool 用 boolean，Float 用 number，Long 用 bigint，以免有符号 64 位整数经过 number 时丢失精度。构造结果沿用 ``Const<T>`` 和原生参数槽限制。不符合现行数值语法的工程数据在源头修正。

.. decision:: 复用路径标识符、单类声明和原生参数槽
   :id: 37d5dd2e-ccac-4400-af58-e823621e9fd5
   :status: active
   :implements: ef932a4e-cdb6-493e-8376-e8a8a233be9d

   使用同一个路径作用域树组织公开零件声明和 Canvas 符号，复用已有的名称编码和零件身份。公开接口声明具体零件品牌，使语言服务能只通过索引检查跨零件调用。TypeScript 类自身的构造器返回类实例，常量构造需要返回不同的类型。将显式构造签名放在同一个类的静态 ``Const`` 成员上，保留单类、重载和 ``Const<T>`` 品牌。TypeScript 检查变量与常量的赋值和实参限制，回写按原生参数槽检查表达式、值及来源。

   旧版 ``origin/fix/canvas-spine:core/sdk/BescriptDtsGenerator.cs`` 的 ``CollectConstTypes``、``AppendFromBeConst`` 与 ``AppendUiBaseClass`` 分别给出参数类型集合、带值与无参入口及抽象 UI 类；同修订 ``core/tsview/Conversion/ConstFillMode.cs`` 给出自由值、指定消费位和固定值。用原有参数类型集合和固定值规则表达构造许可。原生 ``UI `` 空引用使用抽象类上的静态 ``Empty`` 值，维持空引用的原生往返并禁止创建基类实例。

   复用静态 ``Const`` 构造签名与官方 TypeScript 字面量 AST。选取 bigint 承载 Long 的完整精度，Float 使用数值字面量并从 AST 取得十进制原文，避免格式转换时先把脚本文本舍入为 JavaScript 数值。

.. design:: 路径树与 SDK 单类投影
   :id: e1c58b3d-6d3d-49a3-9a85-b7cf55832517
   :status: active
   :implements: 37d5dd2e-ccac-4400-af58-e823621e9fd5

   地图和机械以工程相对目录及载体文件名生成逐级命名空间。Canvas 以相同路径命名规则生成引用符号，每层作用域只输出一个声明，允许同一个节点包含公开零件类型和 Canvas TSX 引用。所有零件使用所属载体的同一限定名，零件头注释只保留有定位价值的路径和说明，移除 ``outer``。写回校验完整的限定名，拒绝旧 GUID 命名空间。

   ``custom-logic.d.ts`` 的公开零件接口声明 ``readonly __concreteBrand: true``。平台基类仍不能直接用作具体 ``Act`` 目标。

   ``sdk.ts`` 以环境类表达 BeScript 变量类型，``BeNumber`` 用 ``BeFloat | BeLong`` 表达可用的两种数值，并在同名命名空间保留 ``Const``。实例类型和静态全局初始化返回变量类型。用 ``new BeType.Const(...)`` 构造常量，结果带 ``Const<T>`` 品牌，禁止赋给变量。普通参数槽按原签名接收变量或对应常量，Any 和隐式 String 只接收本槽类型的常量，Canvas 和 Icon 专用的非空常量限于各自的创建调用。事件参数和公开脚本调用同样保留常量与变量的类型边界。回写验证同一构造语法和原生参数槽。

   * 有参：Bool 接受 boolean，Long 接受有符号 64 位范围内的十进制 bigint，Float 接受有限 float32 范围内的十进制 number。Bool 写回 ``0`` 或 ``1``，Long 写回去掉 ``n`` 的整数文本，Float 写回十进制字面量的文本。String、Vector3 接受字符串字面量，Color 遵循上文「构造器、路径符号与静态事件函数」，枚举接受参数槽绑定的具体枚举成员。空字符串用 ``new BeString.Const("")`` 表达。
   * 有参与无参：Curve 用点数组或无参表示空点列。Canvas 与 Icon 只有在各自创建方法中接受非空载荷，其他同类型参数槽接受变量或无参常量。Canvas 的非空构造使用格式枚举和载荷。
   * 仅无参：平台调用签名中其余允许占位常量的类型，Number 写回 ``?``，Datetime 写回 ``0``，其余写回空值。
   * 禁止构造：没有平台常量入口的值类型、抽象 BeUI。原生 UI 空引用用 ``BeUI.Empty``，UI 子类型按各自签名决定构造许可。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 零件视图的多级命名空间

        场景: 零件视图用完整命名空间定位写回
          当 将声明 Canvas 全局变量 "gm_canvas" 的下列原生脚本生成零件视图
            """
            begincodeV2
            name:Mount
            lines:
            UIRect parent=varf Canvas.gm_canvas.readUIRect(String Parent)
            endcode
            """
          那么 零件视图使用三级命名空间且没有 outer 注释
          而且 将画布路径从 "Parent" 改为 "Root" 后写回原生属主和泛型方法

        场景: 标量常量保留原生字面量类型和精度
          当 将声明 Canvas 全局变量 "gm_canvas" 的下列原生脚本生成零件视图
            """
            begincodeV2
            name:Scalars
            lines:
            Bool enabled=fun create.bool(Bool 1)
            Long count=fun create.long(Long 9223372036854775807)
            Float fraction=fun create.float(Float 0.125)
            endcode
            """
          那么 SDK 标量构造使用原生字面量
            | 构造器        | 字面量类型 | 字面量               |
            | BeBool.Const  | boolean    | true                 |
            | BeLong.Const  | bigint     | 9223372036854775807n  |
            | BeFloat.Const | number     | 0.125                |

.. implementation:: 从路径生成合并声明和单一 SDK 类
   :id: 7e6d8fb1-9739-4713-a0e9-dcaa9eb67cd4
   :status: active
   :implements: e1c58b3d-6d3d-49a3-9a85-b7cf55832517

   SemanticAssembly 共用路径命名，ScriptReferences 将带目标品牌的公开零件接口和 Canvas 声明插入同一棵作用域树。DeviceTsConverter 生成无 outer 的注释并根据转换依据核对命名空间。SdkTypeDeclarations 在各环境类中生成带品牌的静态常量构造签名、初始化和方法，并为 BeNumber 生成 Float 与 Long 的联合及同名 Const 入口。SdkDocument 按签名派发常量槽，ConstantMapping 双向校验构造入口、自由值、定值和抽象 UI 空引用。TsSyntax 读取字面量类别与十进制文本，ConstantMapping 校验 Long 边界和 Float 有限范围。

.. verification:: 多级工程、声明唯一性和实参写回校验
   :id: 9435c567-da11-4c50-91ab-986273c139cc
   :status: active
   :implements: 7e6d8fb1-9739-4713-a0e9-dcaa9eb67cd4

   真实工程测试用两份 Canvas 和两个地图零件占用同一三级作用域，另在同目录创建机械，核对完整命名空间树、零件注释及 SDK 中各环境类的唯一声明，以及 BeNumber 的联合类型和同名 Const 入口。语言服务单独检查调用方零件视图，验证跨零件调用没有品牌诊断并可跳转到公开索引。用发行 SDK 编译正反例，验证变量赋值、Any 和隐式 String 槽、Canvas 和 Icon 专用槽以及平台基类的目标限制。Host 测试拒绝旧常量语法、旧命名空间、错误实参和越界数值。成功写回后比较带符号的 Long、超过 number 安全整数的 Long、Float 小数和指数文本、Bool、UI、Number、Datetime 及 Canvas GUID 的原生脚本。

.. interpretation:: 按原生类型和文件形态验收视图读写
   :id: 60fce718-713f-492b-a9e5-b6a27d2cd6dd
   :status: active
   :implements: 431b6175-ad76-4577-8437-482f9e5685d5

   用户要求编写并验证独立 Canvas 的 TSX 读写，以及 Curve 和其他新类型在脚本视图中的读写。独立 Canvas 要以真实二进制文件经视图编辑和实体重读取证。脚本类型从调用签名及原生文本值出发，分别验证常量、变量引用和全局类型声明的转换。验收应涵盖原样读取和编辑后的实际落盘值。

.. decision:: 复用现有实体编辑和类型化常量映射
   :id: a1f0e417-8dfc-48af-847f-b3a0c0985995
   :status: active
   :implements: 60fce718-713f-492b-a9e5-b6a27d2cd6dd

   独立 Canvas 复用 TSX 片段缓存、实体基准和唯一候选提交。Curve 的原生字面量是逗号分隔时间和值、分号分隔各点的单行文本。沿用重构前视图的点数组表达，让时间和值作为独立的数字字段编辑，避免把原生点列语法交给视图调用者。继续使用现有 TS AST 与常量映射入口，类型名由显式 SDK 映射提供。

.. design:: Curve 和已声明值类型的 TS 表达
   :id: 4d241015-0824-4704-8c0e-80d7e9a10875
   :status: active
   :implements: a1f0e417-8dfc-48af-847f-b3a0c0985995

   词汇表接受 Curve 的脚本类型与全局声明，以及 Bytes、Icon、Mesh 全局声明。第二层用 SDK 已登记的 TS 类型表达调用、变量引用与声明。Curve 常量用 ``new BeCurve.Const(points)`` 表达，每个点由 time 和 value 两个十进制数字字段组成，空点列使用无参构造。点列以分号和逗号分隔，正反向均校验归一化时间及有限浮点点值。反向使用当前 AST 的数字拼写组成原生点列。Mesh 通过类型化变量和有签名的调用读写。非空 Icon 的创建参数按显式签名接受字符串常量，Bytes 的空值参数按显式签名拒绝非空常量。

   .. code-block:: gherkin

      # language: zh-CN
      功能: Curve 常量的点列转换

        场景: 曲线端点和长小数逐字写回
          当 将 "Curve" 常量 "0,1;1,-2.01234567890123456789" 投影为 TS 表达式
          那么 TS 曲线点为
            """
            [["0","1"],["1","-2.01234567890123456789"]]
            """
          而且 写回得到原生常量 "0,1;1,-2.01234567890123456789"

        场景: 空曲线使用无参构造
          当 将 "Curve" 常量 "" 投影为 TS 表达式
          那么 TS 常量使用 "BeCurve.Const" 且实参如下
            """
            []
            """
          而且 写回得到原生常量 ""

        场景大纲: 正向转换拒绝越界时间和 Float 溢出
          当 将 "Curve" 常量 "<点列>" 投影为 TS 表达式
          那么 常量映射报告 "<诊断>"

          例子:
            | 点列   | 诊断                           |
            | 1.2,1  | Curve 时间超出 0..1: 1.2       |
            | 0,1e39 | Curve 点值超出 Float 范围: 1e39 |

        场景: 写回时同样拒绝越界时间
          当 将 "Curve" 常量 "0,1" 投影为 TS 表达式
          那么 写回以下 TS 曲线点时报告 "Curve 时间超出 0..1: -0.1"
            """
            [["-0.1","1"]]
            """

.. implementation:: 类型化曲线参数与全局变量
   :id: ad5141d4-21b1-482c-a847-f7b89c49539a
   :status: active
   :implements: 4d241015-0824-4704-8c0e-80d7e9a10875

   Vocabulary 使 SDK、脚本和全局声明消费同一类型名。ConstantMapping 建立 TS 视图的 Curve 点数组 DTO，TsSyntax 将 DTO 转成 TypeScript AST。反向转换使用同一数值校验读取编辑后的点。当前点列参与原有 BeScript 序列化，原样常量沿用原文恢复。

.. verification:: Host 视图生成与类型编辑写回
   :id: eefb32ae-6258-423a-a8a0-cd474fe9e7aa
   :status: active
   :implements: ad5141d4-21b1-482c-a847-f7b89c49539a

   在隔离的实际工程目录中读入原生语法的 Curve、Bytes、Icon、Mesh 和两种内联 Canvas，按显式 SDK 映射生成 TS 视图。测试核对原样提交无写入，拒绝错误的曲线对象和 Bytes 非空常量，编辑点值、非空 Icon 及两种 Canvas TSX 后检查实际 UTF-8 脚本字节、Canvas 编码形态、vars.json 全局类型声明及再次读取的 TS 视图。

.. interpretation:: 文件在最后一个内容标记结束
   :id: 612e6060-320c-43bb-9b3e-e42d2a19498d
   :status: active
   :implements: b40cc565-7028-4c7d-a152-5d8ae1f94ba3

   从实际交付的文件字节区分编码、行分隔与语法内容。仓库文本和工程文本共用一处严格 UTF-8、无 BOM、LF 和无冗余尾空行的规则。工程输出的原始 ``.code``、零件与参考 TS、独立 TSX 在最后一个内容标记处直接结束。普通文本保留合法的单个终止 LF 或无终止换行；仓库语法排版继续遵循其官方格式器。标记之前的空行、缩进、空格及内联内容仍由各格式的保真规则承载。

   NUL 是可由 UTF-8 表示的正文字符。文本边界保留该字符，BOM 和换行仍按文本用途归一，各格式解析器负责校验自己的语法。

.. decision:: 在各格式的写出边界结束文件
   :id: 20121c85-2895-4634-bc9f-79cb1053b2e0
   :status: active
   :implements: 612e6060-320c-43bb-9b3e-e42d2a19498d

   统一纯函数使用平台原生 UTF-8 编解码和字符串原语。仓库检查、仓库修复和工程交付共用同一规则，不另起 BOM 或换行进程。BES、TS、TSX 复用已有序列化边界；旧版 ``origin/fix/canvas-spine:core/bescript/BescriptAstSerializer.cs`` 的 ``SerializeFull`` 写出 ``endcode`` 即返回。编辑读取保留实际换行以维持原始区间；明确的格式化或生成操作才归一化文本。语法排版继续使用 Prettier 和 LikeC4。

.. design:: 保留正文并移除文件尾部换行
   :id: 596e19f5-bb86-4b92-8ad4-b26a29e4cc58
   :status: active
   :implements: 20121c85-2895-4634-bc9f-79cb1053b2e0

   TextNormalization 集中定义三种文本用途的规则：仓库文本处理行尾空格和 Tab；普通工程文本保留正文；工程 ``.code``、TS、TSX 文件要求无尾换行。FileText 按文件用途选择策略，并使用平台原生编解码器。测试区 TS 是用户维护的源码，保留 BOM、换行和正文，其余用途的输出使用 UTF-8 无 BOM 和 LF。解码拒绝非法 UTF-8；只读检查保留 BOM 供诊断，已有工程文件读取去掉 BOM。二进制数据与其嵌入字段由原格式处理。项目候选和派生编码拒绝违反规则的字节，尾部空行中的空格或 Tab 不能绕过。根 ESLint 阻止产品逻辑自行实例化文本编解码器。

   FileText 在解码、编码和校验中保留 NUL，使工作区维护可在启动和重读时对含 NUL 的文本执行原有格式归一。

   BescriptConverter 写到 ``endcode`` 即结束，直接提交的脚本经 TextNormalization 定稿后交给 CodeFileReader 校验。TsViewPrinter 以官方打印结果定稿并对实际文本定位；参考文件共用定稿。编辑范围按原始文本计算，尾部变化单独处理。Canvas TSX 片段和模块在最后一个布局标记或语句终止符后结束。旧版完整产物对照继续生效；旧版 SDK 基线只去掉实物末尾的一个 LF。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工程文件保留正文并按用途定稿

        场景大纲: 脚本和视图移除终止换行并保留正文空白
          当定稿工程文件 "<文件>" 的文本
            """
            "\uFEFF标题\t\r\n\r\n  最后一行 \r\n\t\r\n"
            """
          那么交付的工程文件字节应编码下列文本
            """
            "标题\t\n\n  最后一行 "
            """

          例子:
            | 文件       |
            | level.code |
            | device.ts  |
            | panel.tsx  |

        场景: 普通工程文本保留一个已有的终止换行
          当定稿工程文件 "setting.json" 的文本
            """
            "{}\r\n \r\n"
            """
          那么交付的工程文件字节应编码下列文本
            """
            "{}\n"
            """

        场景: 普通工程文本归一后保留 NUL 字节
          当定稿工程文件 "notes.txt" 的文本
            """
            "\uFEFF章节\u0000内容\r\n"
            """
          那么交付的工程文件字节应编码下列文本
            """
            "章节\u0000内容\n"
            """

        场景大纲: 工程校验拒绝以 LF 结束的脚本和视图
          当校验工程文件 "<文件>" 的字节
            """
            "最后一行\n"
            """
          那么工程文件校验报告 "文件输出不得以换行结束"

          例子:
            | 文件       |
            | level.code |
            | device.ts  |
            | panel.tsx  |

.. implementation:: 脚本、TS 与 Canvas TSX 文件输出
   :id: 68cefadd-d0d8-44a1-9c64-a68c076dac01
   :status: active
   :implements: 596e19f5-bb86-4b92-8ad4-b26a29e4cc58

   工程层、视图、补丁匹配和仓库文本格式入口共用无 IO 的 TextNormalization 和 FileText。CodeFileReader 和 BescriptConverter 共享脚本终止标记。TsViewPrinter 与 ReferenceViewEntity 交付定稿正文；ToolkitEntity、EntityChange 与 PlatformFiles 在编码、候选和实际写盘边界执行各用途的规则，测试区源码保留原始文本。CanvasTsx 交付不含末尾换行的片段和模块。

.. verification:: 实际输出字节与正文无损
   :id: 9f8460b5-4fe3-49e3-88f8-29282d9229d3
   :status: active
   :implements: 68cefadd-d0d8-44a1-9c64-a68c076dac01

   真实脚本语料执行两轮严格字节比较；带冗余尾部 LF 的输入定稿后完整保留头部和正文。实体操作验证原始脚本新建、替换、直接候选写入，以及非法编码、CRLF 和多余尾换行拒绝。真实 MCP 测试检查测试区源码的 BOM、CRLF 和补丁后的原文保留。零件 TS 的来源位置基于实际交付文本；整区测试守住 TS 参考和独立 TSX 产物的结尾。CLI 实测检查无写入、修复与检查一致、再次修复无 diff，非法编码原样保留并返回错误。

   工程文本定稿场景校验含 NUL 的输出字节；updates.test.ts 在 Host 启动和外部保存后校验实盘正文保留 NUL，BOM 和换行已归一，仓库派生视图照常交付。

