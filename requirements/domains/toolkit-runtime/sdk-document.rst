SDK 文档生成与读取
==================

.. source:: SDK 内容、可读性与随仓库交付
   :id: bad25439-08b1-40c3-8396-a339ca84d3ee
   :status: active
   :source: 当前会话用户消息

   1. Registry 的真实导出直接驱动 [SDK 声明]、别名和 Notes，产物随版本库交付。
   2. SDK 表达以可读性和必要信息为准，采用精简结构，打包使用已声明的输入。
   3. 生成 sdk.ts 按其声明职责登记类型注解豁免。

.. source:: 发行 SDK 平台语义验收
   :id: 070fe5fd-2c08-4ff1-be2b-2f6b4776d4e7
   :status: active
   :source: https://github.com/Lysander972/Toolkit/issues/165

   1. 发行包中的真实 [SDK 声明] 覆盖代表性常量、回调、参数、继承和适用范围。
   2. 真实脚本经过 [Host] 读取、视图编辑、提交及重读，验证调用域限制和共享源码绑定差异。

.. source:: 恢复旧版 TS 产物合同和压缩双射
   :id: 009c49ff-a4fb-46ef-8121-ea53df73af19
   :status: active
   :source: 当前会话用户消息

   1. 在规范中明确各 [派生产物] 的职责、结构、相互引用和表达能力取舍，并指明旧版依据。
   2. [SDK 声明] 与可变参数转换共用单一压缩双射，按真实 SDK 与工程视图核对映射。

.. interpretation:: 旧版压缩是 TS 调用合同
   :id: cc1efbde-8cbf-47a9-98cd-949b6c1f37d3
   :status: active
   :implements: 009c49ff-a4fb-46ef-8121-ea53df73af19

   采用旧版 ``docs/TSView_DtsGen_Spec.md`` 第 10 节的调用映射和 ``docs/TSView_Device_Spec.md`` 第 4 至 6 节的产物职责、结构及依赖。压缩必须同时决定声明形状和调用语法，TS 显示出来的调用必须能按同一规则唯一还原为原方法。只生成同名文件、只减少声明行数或只改正向转换，都没有交付这项能力。原始签名仍用于平台语义校验；TS 名称的两个查询方向只读同一组映射关系。

   旧版表达规则以生成器和实际生成文件为准，文档注明结构、映射、依赖与边界。声明、视图脚本和写回各有职责；用标准 TS 检查表达仍在 BES 子集内，按真实工程产物验收。

.. decision:: 由原始签名一次构建调用双射
   :id: 3b6855f3-4bf1-48c7-99e4-6674be24d0e6
   :status: active
   :implements: cc1efbde-8cbf-47a9-98cd-949b6c1f37d3

   复用发行 SDK 的原始签名与旧版明确登记的压缩规则，在初始化时构建一张 ``CompressionTable``。正反索引从同一批条目派生，声明直接消费同次构建的压缩分组。逐签名生成会展开旧版已经合并的接口；生成器与转换器各算一份会使声明和写回分叉。旧版规则在构建时执行，查询时不得再次运行或尝试其他来源。

.. interpretation:: SDK 导出和标注使用同一权威
   :id: 713bb0de-7107-4f2f-9655-4fd6b7158626
   :status: active
   :implements: bad25439-08b1-40c3-8396-a339ca84d3ee, 070fe5fd-2c08-4ff1-be2b-2f6b4776d4e7

   工具使用 Registry 生成并进入版本库的可读 TypeScript SDK，原始签名、别名与 Notes 随同一个模块交付。开发、打包、运行和文档查询使用仓库内的同一份数据。导出保留名称、顺序、适用范围及非默认语义，把重复结构和能从原定义推导的内容留给读取端。类型注解豁免仅覆盖生成模块，正式 TypeScript 检查继续检查该模块。

   发行包使用同一 SDK，因此行为验收用其实际定义走完 Host 读写，检查枚举值、动作继承、事件参数、超出适用范围的调用和事件、共享源码的独立绑定。工程样例提供实际写法，发行 SDK 的验收由自动回归完成。

.. decision:: 以可读的 TypeScript 字面量保存分组签名
   :id: f79811bb-81a8-43f0-8512-4cdf422fd26c
   :status: active
   :implements: 713bb0de-7107-4f2f-9655-4fd6b7158626

   Registry 将原有分组对象直接导出为 ``export const sdk = … as const``。方法按类别和属主分组，短参数元组保留顺序，枚举按名称引用。Toolkit 检入生成模块，由编译器保留精确的键名、参数元组和返回类型字面量，供索引和 mock 注册使用。显式类型注解规则仅对生成模块 ``src/toolkit/sdk_registry/sdk.ts`` 豁免，使导出对象保留字面量类型推导。该文件仍参加 TypeScript 编译。

.. design:: 读取分组 SDK 并投影转换所需数据
   :id: b30299fa-fd61-420a-b3fe-205bf67f736c
   :status: active
   :implements: f79811bb-81a8-43f0-8512-4cdf422fd26c, ca02ba7e-1f9a-42fd-b3de-c5ae705739ee, 3b6855f3-4bf1-48c7-99e4-6674be24d0e6

   UTF-8 SDK 中中文直接显示。[方法] 按类别和属主分组，全局方法直接按本名查找。[事件] 按属主及本名查找。参数为有序数组，每项为 ``[本名, 类型, 别名?, 附加属性?]``，第三位缺少别名而第四位有属性时用 ``null``。原定义中的空本名和带 ``@`` 本名保持原样。枚举成员沿用顺序，有说明或别名时附加对应属性。Notes 随所属方法或事件保存。

   生成模块保存原始签名，保留有值的摘要、说明、Notes、参数、返回类型、非默认异步模式和限制。枚举只定义一次。展示名、显示类型、默认标记和压缩结果由 TS 投影生成。类型定义按名称记录底层存储和继承关系，SDK 声明与类型校验使用同一份元数据，见 :doc:`sdk-value-mocks`。继承动作按零件继承顺序选择同名签名，事件按适用范围及继承选择。脚本方法名参数沿用原定义中的显式标记。

   开发与正式扩展都通过代码导入生成模块。打包输入只有仓库文件和已声明依赖，SDK 随代码进入产物。Host 从静态对象装配平台语义与 TypeScript 参考声明。工程内使用声明进行补全、检查和跳转，平台签名的说明与 Notes 随声明提供。工程声明提供 ``noLib`` 所需的基础类型，开发、Host 和发行扩展使用同一 TypeScript 6 编译器，以原样读取旧版 ``tsconfig.json``。

   **表达合同。** ``sdk.ts`` 是无模块的环境声明，文件头后先声明 ``noLib`` 所用类型及 BeScript 辅助类型，再声明装饰器、事件签名及基础值类型，随后交付 ``Be*`` 类型、全局调用和零件动作。分层及精确输出以 ``c199b0e8:core/sdk/BescriptDtsGenerator.cs`` 的生成顺序为准；说明见同修订 ``docs/TSView_DtsGen_Spec.md`` 第 3 至 8 节、第 10 节和第 14 节。

   * 平台全局函数按原名的点分层级进入 ``namespace G``，调用的层级和参数由 SDK 确定。平台变量方法进入所属 ``Be*`` 类型；按原类型继承关系保留成员和补全。类型使用声明中的实际类型引用作为参数、返回类型和泛型约束，常量通过各类型的 ``new`` 构造器表达。
   * 原生零件动作属于 ``DeviceActions<OwnerType>`` 的实例方法。编号类 ``DeviceType_<typeId>`` 继承对应动作；``Act`` 选择目标并使用公开自定义逻辑声明，继承范围与平台相同。事件用 ``TsViewEventSignatureMap`` 提供参数签名，通过零件的注册入口限制事件集合；事件脚本的生效参数不覆盖借用来源的原始签名。
   * ``custom-logic.d.ts`` 声明地图和机械的公开脚本，引用 ``sdk.ts``；``CodeRepo.ts`` 依次引用这两份声明，按原目录组织仓库源码及 GUID 符号；零件 TS 从自身位置引用三份文件。旧版零件视图样本见 ``test/data/legacy-view/device-with-members.ts.txt``；SDK、仓库文件、全工程声明和编译配置的旧版字节由 ``legacy_view_artifacts.test.ts`` 的独立基线锁定。

   平台已登记的签名、枚举、继承、事件和压缩变体须完整覆盖。有限可选槽保留平台接受的参数个数，类型参数保留可选的平台类型集合；省下重复声明的同时仍能唯一写回。工程公开索引省去实现和私有成员，避免零件视图间循环引用；仓库浏览正文及签名原文由各自文件提供，写回使用零件绑定和受控 TS 子集。旧版参照为同修订的 ``docs/TSView_Device_Spec.md`` 第 2 节及第 4 至 7 节。

   ``c199b0e8:core/sdk/definitions/DeviceTypeIds.cs`` 的 ``AllTypeIds`` 包括没有专属动作的通用编号。静态 SDK 显式登记每个编号的继承链。碰撞能力由具体零件的公开接口继承 ``ICollidable``。机械产生器的注册名取自静态 SDK 的 ``tsName``，原事件名用于脚本组识别。事件名关系依据同修订的 ``core/tsview/BirthBuildingEventMap.cs``。

   ``AppendEnumSubtypeClasses`` 按枚举名排序，成员按原序输出字符串值；每行至多十项，含成员说明时结束当前行。方法按转义前的展示名排序，所有方法名共用 TS 标识符转义。 ``BuildCompressedMethods`` 对变长签名以最短签名为固定槽依据，将末尾按 ``data`` 或 ``param`` 加数字命名的槽纳入可选尾槽。最长签名确定尾槽上限；实际写回仍由双射中的登记个数唯一决定。 ``AppendVarTypeClasses`` 只声明旧版提供的全局初始化入口。新增的全局类型在私有全局对象中以显式类型的空对象声明，写回读取其类型。

   **压缩双射。** 每份平台签名输入在初始化时生成一张 ``CompressionTable``。按调用类别和属主划分，在该作用域内，BeScript 原方法名唯一对应 ``(TS 方法名, 泛型类型实参, 实际参数个数)``。两个方向的索引从同一组条目构建；构建校验两侧键均唯一。未压缩方法、显式映射名、标识符转义和泛型缺席均在构建时纳入表中。声明生成、BeScript → TS、官方 TS AST → BeScript 和编辑校验共用此表。缺失或歧义直接报错。禁止再查原始签名注册表、用来源注释补找、剥后缀试探、重试原名或并存另一份映射。注册表只为签名、参数类型等平台语义提供数据。

   **旧版压缩规则。** 同类同属主、按旧版定义登记的方法族才参与压缩。数字后缀连续的同族合并为一个调用名，固定参数保留，尾部可变参数保留元素类型和实际个数上下界。旧版生成器用有上界的可选参数槽表达可变参数，不能展开成一串编号方法，也不能接受表里不存在的参数个数。返回类型后缀用受实际类型集合约束的泛型表示并返回对应类型；参数类型后缀用受约束的泛型表示相应参数。类型加数字后缀同时应用两种规则。声明保留签名约定的同步、异步行为，压缩方法的 JSDoc 告知泛型可用类型及可变参数个数上限。基线为 ``origin/fix/canvas-spine`` 的 ``docs/TSView_DtsGen_Spec.md`` 第 10 节及 ``core/sdk/definitions/`` 中的 ``CompressionHint`` 登记；不得仅按名称猜测新方法族。

   **验收。** 用发行 SDK 的实际方法走 Host 读取、TS 修改、正式提交及重读，检查 ``create.listN``、``Device.callFun``、``Device.callReturn<R>``、``UIButton.clickCB``、``List.add``。核对一个方法族只声明一个调用接口，修改参数个数或泛型后写回对应原方法，参数上下界外、未登记的泛型及未登记的调用被拒绝。对表内每一条关系检查正反往返，重复键在构建时拒绝。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 发行 SDK 的调用双射

        场景大纲: 原方法与压缩调用可以双向查询
          当 在发行 SDK 的属主 "<属主>" 下查询原方法 "<原方法>"
          那么 正向映射的调用名为 "<调用名>"，类型实参为 "<类型>"，实参数量为 <数量>
          而且 以调用路径 "<路径>" 和 <数量> 个实参反查得到 "<原方法>"

          例子:
            | 属主     | 原方法          | 调用名     | 类型 | 数量 | 路径           |
            |          | create.list1   | listN      |      | 1    | G.create.listN |
            |          | create.list3   | listN      |      | 3    | G.create.listN |
            | Device   | callReturnLong2 | callReturn | Long | 3    | callReturn     |
            | UIButton | clickCB2        | clickCB    |      | 3    | clickCB        |

        场景: 超出方法族已登记范围的调用无法反查
          当 在发行 SDK 的属主 "" 下查询原方法 "create.list3"
          那么 以调用路径 "G.create.listN" 和 11 个实参反查无映射

.. implementation:: SDK 原文索引与扩展装配
   :id: 2c811949-94fa-46fe-baa7-af8cbd7082b1
   :status: active
   :implements: b30299fa-fd61-420a-b3fe-205bf67f736c

   SdkDocument.prepare 读取分组 SDK 对象，依据签名和零件继承装配方法、事件、枚举和脚本方法名参数，并生成带签名说明的 TypeScript 声明。Host、CLI 和打包入口共用该对象。pnpm package:frontend 仅接收 VSIX 输出路径，由构建器将 SDK 模块编入扩展代码。

   SdkDocument 在读取签名时应用旧版登记的方法族，CompressionTable 从同一组映射构建两个索引和声明分组。SdkTypeDeclarations 为方法族生成带类型约束和参数上下界的签名，CallMapping 在两个方向使用同一张表。编辑器变量调用的 TS 属主用 ``EditorValue<T>`` 表达类别，来源注释只保留原有拼写，不参与方法选择。

.. verification:: 仓库 SDK 与独立签名样本
   :id: 0c8762d2-a4e3-49af-a948-d9ea6de9a577
   :status: active
   :implements: 2c811949-94fa-46fe-baa7-af8cbd7082b1

   独立样本检查本名、附加标注、参数顺序、异步、枚举值、回调位置、继承和覆盖以及事件适用范围。实际 SDK 通过根检查命令。使用正式打包入口构建并解包 VSIX，激活扩展后验证 AppID 转换、Canvas 相关编辑及 MCP 交付的 TypeScript 声明和 Notes。

   使用随发行包交付的 SDK 原文装配 Host，从地图、机械和客户端逻辑零件读取脚本，核对继承动作、枚举以及回调和事件参数。通过 TS 视图修改并提交枚举，逐字核对磁盘脚本、共享源码的两个清单与重新读取的视图。验收超出适用范围的动作与事件签名。

   对发行 SDK 的全部条目核对双向查询，并检查重复映射、未登记泛型和过多参数。用生成的 TypeScript 声明检查 ``create.listN``、``Device.callFun``、``Device.callReturn<R>``、``UIButton.clickCB``、``List.add``。五个方法族均用正式 Host 读取、修改参数个数或泛型、提交并重读，逐字核对写回的 BeScript 调用。

   ``test/data/projects/水果切切切`` 提供 SDK 使用样例。「模拟弹幕输入」使用 ``KeyCode.Return``（原脚本的 ``Enum 3``），「动图初始化」以 0.05 秒间隔登记「动图'自动刷新」。
