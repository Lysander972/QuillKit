统一格式入口
============

.. source:: 格式入口与完整验收原文
   :id: 3914ad8c-3eb9-4caf-842e-0fb26e673528
   :status: active
   :source: 当前会话用户消息

   1. 格式检查和修复由统一正式 CLI 提供，使用相同范围及工具配置。
   2. 每项格式要求对应有效格式化器，测试核对修复结果再次检查通过。

.. interpretation:: 检查与修复使用同一范围
   :id: 4ada3ffc-d995-40ff-a09c-a4bf6fac807f
   :status: active
   :implements: 3914ad8c-3eb9-4caf-842e-0fb26e673528

   出发点是格式错误必须能由统一入口修复，而不是继续要求 Agent 手改。由检查与修复的对应关系推导：内部 CLI 必须提供只读检查和显式修复两个入口；每种格式检查必须对应真实格式化工具，文件范围、配置与忽略规则一致。修复后检查通过，再次修复字节不变，失败保留非零退出码。既有夹具和只读参考字节边界继续有效。

   结论是全部受检查的文件格式都应有对应的自动格式化能力，并用真实输入验证修复结果与检查要求一致。工具选型和装配是下游设计选择，不能以命令字符串相同替代实际行为验证。格式化不代替业务语义校验。

.. decision:: 标准格式器与共享文本策略
   :id: 1e32ef95-2532-41f4-b1c8-13bd0751acf4
   :status: active
   :implements: 4ada3ffc-d995-40ff-a09c-a4bf6fac807f

   已有根 Prettier、LikeC4 和架构登记的检查范围。普通文本也需要与工程输出共用编码和换行策略，使只读检查与实际修复得出同一结果。

   语法排版继续使用官方解析器。仓库文本格式复用 :doc:`../bescript-format/specification` 定义的 FileText 纯函数，以原生 UTF-8 编解码和字符串操作处理编码与换行。移除独立的 BOM 和行尾修复进程。

.. design:: CLI 装配与修复后验证
   :id: 5b8cfc64-5bd7-4f0a-b986-5bef0380438a
   :status: active
   :implements: 1e32ef95-2532-41f4-b1c8-13bd0751acf4

   pnpm check:format 与 pnpm format 分别转发内部 CLI 的 format-check 和 format。FormatCommand 唯一声明 Prettier 范围，检查和修复共用该声明、根配置及原生忽略；CheckConfiguration 直接引用同一范围并校验两个根入口。LikeC4 两种模式分别使用原生命令的 --check 和写入模式；Prettier 报错时仍执行 LikeC4 与文本检查，返回汇总失败。

   通用文本修复与只读文本检查共用 CheckTextNormalization.scope 及 FileText 的格式结果和诊断。文档元素、架构字节豁免和二进制不改写。修复 BOM、CRLF、行尾空白与冗余末尾空行；非法 UTF-8 保留原字节并报错。通用文本修复之后执行官方语法格式器，最后只读检查实际产物。

   CLI 只负责范围、IO、进程调用和退出码；文件编码及换行的判断与变换由共享纯函数负责。格式问题的操作指引只指向 pnpm format。

   Node 格式器由 CLI 所属包的标准模块解析和 LikeC4 package.json 的公开 bin 声明定位，以 Node 隐藏启动官方 CLI。受检目录只提供输入、根配置与 _build 输出，不触发依赖重装。

   Prettier 原生缓存会在解析失败后错误复用结果，因此格式检查和修复均不启用该缓存。不得修改第三方源码或内部实现，也不另建缓存判断。重复检查、检查后修复及重复修复都必须继续拒绝非法输入，输入修正后正常成功。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 仓库文本检查与修复使用相同规则

        场景: 修复 BOM、CRLF 和多余空白后再次检查通过
          当 检查仓库文件 "package.json" 的编码和换行
            """
            "\uFEFF{ \t\r\n}\t\r\n\r\n"
            """
          那么 检查报告格式问题，建议的修复文本通过再次检查且字节为
            """
            "{\n}\n"
            """

        场景: 非法 UTF-8 只报告错误，保留原字节
          当 检查仓库文件 "package.json" 的十六进制字节 "c328"
          那么 在第 1 行报告 "文件不是有效 UTF-8 文本" 且没有修复内容

.. verification:: 格式入口行为验收
   :id: 4c99563e-f972-40fc-8e99-90f9d19bd795
   :status: active
   :implements: 4da8de45-41a8-4901-b7eb-883be5f35adc

   真实 CLI 行为测试覆盖 TS、TSX、JSON、HTML、CSS、YAML、Markdown 和 LikeC4 的不合规输入；检查拒绝且不改变任何输入，修复后全部检查通过，再次修复字节不变。通用文本覆盖 BOM、空格/Tab 尾随空白、hooks/编辑器配置、二进制及架构豁免隔离。解析失败仍拒绝，并继续执行独立格式器。正式验收执行 pnpm format、pnpm check:format、相关行为测试、pnpm check、严格需求构建及同树提交门禁；需求检视通过领取全文与标准后逐项登记。

   test/modules/tools/format_rules.test.ts 以独占临时仓库分别验证格式往返、语法失败恢复及非法 UTF-8 保留。已规范的文件变为非法输入后，连续检查及连续修复都失败且非法字节保持不变；输入改正后检查成功。成功路径直接调用同一 CLI 调度入口并执行原生格式器；失败路径由独立进程验证退出码和诊断，继承场景取消信号。异常报告场景步骤、命令、耗时和子进程输出。测试直接断言退出码、解析错误和文件内容。

.. source:: 结构化术语与原则化需求记录
   :id: 321b6765-0e4e-4dca-9232-40bff643038a
   :status: active
   :source: 当前会话用户关于术语表与需求整理的要求

   1. 根术语表使用单一结构化 TOML，包含中文名称、英文名称、可选英文缩写、场景与描述。
   2. 现行规范直接采用术语表词汇，术语引用使用半角方括号，并通过静态检查核对字段与引用覆盖。
   3. [需求记录] 中性化并按主题形成有序分层列表，合并重复和临时表达，以后续要求覆盖同范围旧冲突。
   4. [解读]、[决策]、[设计]、[实现]、[验证] 同样精简并结构化，保留语义、必要条件、来源及追踪关系。

.. interpretation:: 术语身份与需求语义分别由唯一正文承载
   :id: ff3bec75-2aa0-4794-82c7-52e10ce6cd82
   :status: active
   :implements: 321b6765-0e4e-4dca-9232-40bff643038a

   1. 用户要求直接调整现有正文，因此根 GLOSSARY.toml 是术语唯一源，规范引用该文件中的名称和缩写。
   2. 结构检查校验术语字段、重名及未知引用，文档语法由已有解析器处理，代码区沿其自身语法。
   3. 重组需求保留目标、范围、条件和验收语义。重复条目合并后更新直接依据，Git 保存被替代的表达。
   4. 按各层职责组织正文，推导和设计选择保持可核对，静态检查与 [需求检视] 共同维护一致性。

.. decision:: 复用根配置检查与 Sphinx 文档结构
   :id: 8826fbc3-f1c5-4d58-9208-8fb965f697db
   :status: active
   :implements: ff3bec75-2aa0-4794-82c7-52e10ce6cd82

   1. 已有 smol-toml、Zod、Sphinx 和 DOMParser，可直接读取单一术语表及生成文档。
   2. CheckConfiguration 统一校验 GLOSSARY.toml 的字段和名称，requirements:build 完成 Sphinx 构建后复用该检查器核对正文引用。
   3. RST 由 Sphinx 解析，HTML 由 DOMParser 解析，方括号仅承担单行名称标记。代码和行内代码按结构隔离。
   4. 文档在原能力域内修订和合并，沿现有 UUID 与 implements 更新关系。

.. design:: 术语字段和正文引用的静态一致性
   :id: a4fcfc8b-a7ec-45fa-9944-17b22614194f
   :status: active
   :implements: 8826fbc3-f1c5-4d58-9208-8fb965f697db

   1. GLOSSARY.toml 的 terms 数组包含 group、zh、en、description，abbreviation 可选。字段须为非空字符串，未知字段失败。
   2. 同一条目的中英文名称可以相同，不同条目的名称及缩写须唯一。
   3. 构建检查所有现行作者文档的正文，包括标题、列表与表格。引用可使用中文、英文或缩写，未知引用报告文件与名称。代码内容保持其语言边界。
   4. 需求正文按主题有序分层，同范围的后续要求覆盖旧冲突，合并时保留有效条目身份并更新直接依据。
   5. 结构检查覆盖可枚举字段与引用，正文语义按现行检视标准核对。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 单一根术语表的正文引用
        场景大纲: 识别术语并隔离代码
          当 用根术语表检查正文 "<正文>"
          那么 术语检查报告 <错误数> 项引用错误

          例子:
            | 正文 | 错误数 |
            | [Host] [MCP] | 0 |
            | [未登记名称] | 1 |
            | <code>[literal]</code> [Host] | 0 |

.. implementation:: 根术语配置与文档构建共用校验入口
   :id: 5483c8aa-c2a3-461d-a991-168246217d67
   :status: active
   :implements: a4fcfc8b-a7ec-45fa-9944-17b22614194f

   1. CheckConfiguration.glossary 使用 smol-toml 和 Zod 校验结构，以名称表核对唯一性。glossaryReferences 通过 DOMParser 遍历文档正文并识别显式引用。
   2. CheckConfiguration.run 执行字段检查，RequirementsCli.build 在成功构建后检查全部作者文档的生成 HTML。
   3. 规范、组织指南和工作流按 [需求记录] 原则统一改写，重复来源合并并更新 implements。

.. verification:: 术语结构与正文标记的行为回归
   :id: fb5bd501-73ab-4e7f-8eb1-f27b2179b333
   :status: active
   :implements: 5483c8aa-c2a3-461d-a991-168246217d67

   1. configuration_rules.test.ts 通过实际检查器验证合法中英文同名、缩写引用、缺字段、重复名称、TOML 语法错误、标题与列表及表格中的未知引用、代码隔离。
   2. ConfigurationLanguageSteps 在配置夹具中调用同一检查入口，执行 [设计] 中合法名称、未知名称与代码隔离的场景。
   3. 根 check 和 requirements:build 分别验收配置及生成正文，需求图检查核对条目身份与追踪关系。
