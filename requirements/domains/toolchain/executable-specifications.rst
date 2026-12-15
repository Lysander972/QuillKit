可执行规范
==========

.. source:: Issue #177 原文
   :id: 2f6e3db8-9d08-4c55-9dd7-1f80c6a38770
   :status: active
   :source: https://github.com/Lysander972/Toolkit/issues/177

   1. 规范在同一 [设计] 中结合自然语言与可执行场景，行为经正式入口形式化 [验证]。
   2. 使用成熟解析器从文档 AST 收集代码块并执行，错误报告准确源位置。
   3. 非代码或难以形式化的内容使用自然语言，并说明适用范围。


.. interpretation:: #177 实施解读
   :id: 65fd8e61-d5cf-4e75-9e15-e4a88cbced1f
   :status: active
   :implements: 2f6e3db8-9d08-4c55-9dd7-1f80c6a38770, 2315b2d5-df57-41b9-bf2e-937160c30a1b

   出发点：规范正文必须同时承载可执行行为和不能形式化的自然语言约束，且不能产生第二份手工维护的 feature 文件。

   解读角度：从规范表达、执行与错误定位的共同来源核对要求。自然语言与形式化表达混合在同一规范文档中，通过 AST 识别约定语言的代码块并执行验证，不能另建手工维护的规范来源。

   推导：必须明确可执行块的语法、所属层次和位置，才能确定哪些正文参与验证；只识别指定语言块，其他语言和缺失语言标记的块不参与。已识别块的语法错误应报告并准确定位，不能被接受为有效规范。解析与执行复用成熟库，难以形式化的部分继续使用自然语言。

   结论是在同一规范正文中确定可执行块格式及放置规则，以成熟工具识别、执行并报告缺陷位置。沿用现有需求文档体系，具体作者格式、语言、解析器、执行器及入口装配由下游确定。

.. decision:: 使用原生 AST 与 Cucumber 执行规范
   :id: 7cb1ca4d-3d65-4b7a-9c7b-0bf8a9f2f236
   :status: active
   :implements: 65fd8e61-d5cf-4e75-9e15-e4a88cbced1f, 77acbdab-b642-400b-b35a-5691c3902d64

   已有能力：根 CLI 统一运行需求工具，Sphinx-Needs 保存需求正文，Vitest 执行 TypeScript 行为测试，`_build` 提供独占构建目录。

   选择：使用 Sphinx/docutils AST 收集 RST `code-block:: gherkin` 节点，使用官方 `@cucumber/cucumber` 执行标准 Gherkin；执行接入保留为 CLI 的 TypeScript 入口，避免手写语法和第二规范文件。

   候选：Markdown AST 需要在现行 RST 之外再引入作者格式；独立 feature 文件造成第二规范来源；自研解析器和 runner 违背成熟工具优先原则。因此保留 RST 与 Sphinx-Needs 的原生结构，由窄适配器获取 literal_block 及原始行列，由官方 Cucumber 承担执行。代价是 BDD 依赖正式 prepare 已锁定的文档环境；CLI 内部受控调用该环境，不要求 Agent 主动调用 Python。

.. design:: #177 RST Gherkin 执行入口
   :id: 8dd6f4e1-0b9c-4bdf-8f5e-23c7d6a12459
   :status: active
   :implements: 7cb1ca4d-3d65-4b7a-9c7b-0bf8a9f2f236

   在根 CLI 增加 `requirements bdd lint` 与 `requirements bdd run`。命令读取 RST 正文，经 Sphinx/docutils AST 收集 design 节点内语言严格为 `gherkin` 的代码块；`lint` 校验 `# language: zh-CN` 与 Gherkin 语法，`run` 先 lint 再交给官方 Cucumber。解析消息保留文件、需求节点、行列和场景/步骤位置。语法错误、零场景、未定义步骤和断言失败返回非零退出码。

   标记大小写敏感，`python`、`typescript`、`Gherkin`、缺失语言和普通 literal block 不参与 BDD；RST 指令参数错误由 Sphinx 严格构建拒绝。已识别块必须位于 design 中，第一行严格为 `# language: zh-CN`；无匹配块的自然语言规范继续有效。语法错误、零可执行场景和 undefined、ambiguous、pending、skipped、断言失败均使执行失败，不自动纠正、不重试。

   ``pnpm requirements bdd lint [HEAD|index]`` 和 ``pnpm requirements bdd run [HEAD|index]`` 默认扫描同一作者层全部 RST。HEAD/index 复用需求 CLI 的 Git tree/blob 隔离、源码导入及结束时输入一致性校验。``requirements:check`` 纳入同一 BDD 语法检查，``requirements:verify`` 另执行覆盖棘轮与全部场景。``pnpm test`` 中的 Vitest 测试实际执行规范块，coverage 和 Stryker 使用相同测试入口，步骤直接调用真实领域实现。

   需要需求图的 check、verify 和欠账基线在同次 Sphinx needs 构建中收集 Gherkin AST，图与场景共享同一份文档解析结果。独立 bdd 命令使用同一适配器的 dummy builder 提取选中文档。两种 builder 共用节点识别、来源位置与官方 Gherkin 编译，构建产物随各自独占任务目录释放。

   Cucumber 执行器在执行非空场景集时加载。解析与语法检查只加载官方 Gherkin 编译器。测试中同一文档的语言筛选合并解析，正例与各类忽略输入共同核对提取结果；同一组步骤状态验证共用一次 AST 提取，逐项实际执行并断言来源诊断。

   唯一可执行块格式如下，块必须位于 `design` 节点正文中：

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工程相对路径校验
        场景大纲: 保留合法路径
          当 校验工程相对路径 "<路径>"
          那么 路径校验成功并返回 "<路径>"
          例子:
            | 路径                 |
            | 地图/123/script.code |
            | .                    |
            | .hidden/code         |
        场景大纲: 拒绝非法路径
          当 校验工程相对路径 "<路径>"
          那么 路径校验失败
          例子:
            | 路径         |
            | /script.code |
            | ../code      |
            |              |
            | ./code       |
            | code/..      |
            | code/.       |
            | code//part   |
            | code/        |
            | C:/code      |
            | a:b          |
            | code\part    |

   执行输入由正文派生到 `_build/requirements/gherkin/<slot>`，成功和失败均释放，不写入源码树。Sphinx-Needs 原生 Need 节点确定 UUID 和 design 类型；标准 CodeBlock 的内容来源映射确定 RST 行列，官方 Gherkin 消息保存场景与步骤 AST 位置。runner 在 Vitest 所在进程执行，以使真实领域代码计入覆盖率并受到变异；失败报告通过官方消息收集器和 Gherkin 位置工具映射到原 RST 文件、需求 UUID、场景及步骤。

   扩展覆盖时，在所属 design 的现行合同中补充 Gherkin。统一步骤注册入口调用该域真实 API，覆盖预期结果、失败和边界行为。使用同一 lint、run、覆盖率及变异入口验证结果与缺陷位置，并登记验收关系。难以形式化的段落继续用自然语言表达。

.. verification:: 可执行规范的识别、执行与错误定位验收
   :id: 4fbd8e76-2c9e-44f3-8b2c-6a7e5d1c9034
   :status: active
   :implements: b8b1d2e3-4f5a-4678-9abc-def012345678

   验收覆盖 RST `code-block:: gherkin` 收集、中文关键字和多块输入、语法错误位置、缺失步骤、零场景、错误预期失败，以及 CRLF、嵌套 design、表格、Examples 和 Doc String。测试通过真实 CLI 入口执行，不能以源码字符存在、生成文件存在或 mock 调用代替。

.. source:: 当前会话格式与严格校验要求原文
   :id: 2315b2d5-df57-41b9-bf2e-937160c30a1b
   :status: active
   :source: 当前会话用户消息

   1. 可执行规范采用明确的 Gherkin 语言和设计层代码块位置。
   2. 成熟解析器仅收集明确标注的 Gherkin 代码块，语法错误精准定位并失败。
   3. 规范编写入口说明格式、层次和执行方式。

.. interpretation:: 可执行行为进入开发原则并防止覆盖倒退
   :id: aca2a801-67e6-4a3f-ba63-e47bb6940408
   :status: active
   :implements: 6d93f60e-49ef-4bdc-bf3b-18c4d566b5c6

   出发点是已有可执行规范入口，但设计不写场景时检查仍能通过。沿设计正文到真实行为验证的路径检查覆盖，既有缺口可以逐步清偿，新增缺口和已获覆盖的倒退必须被门禁阻断。本项须进入根开发原则，并沿用可执行规范对难以形式化内容的边界。

.. decision:: 在需求验证入口按设计身份比较 Git 基线
   :id: 663b690f-e5d0-45b8-9a26-7561fa2bb253
   :status: active
   :implements: aca2a801-67e6-4a3f-ba63-e47bb6940408

   现有需求图提供设计 UUID 与来源位置，现有 Gherkin 解析和 Cucumber 执行提供实际场景，现有 verify 负责工作树、暂存树和指定提交基线。采用同一入口比较设计覆盖并执行当前场景。仅比较全部场景总数会让其他设计补场景抵消局部倒退，单独保存覆盖快照会增加基线维护，因此从受检树和相应 Git 基线重建覆盖。测试行覆盖率继续衡量代码执行，与规范覆盖的设计计量各有用途。

.. design:: 可执行设计覆盖棘轮
   :id: 87e9d9b9-b0d3-467c-aba3-0c69eba1dfe0
   :status: active
   :implements: 663b690f-e5d0-45b8-9a26-7561fa2bb253

   计量未退役的作者设计。官方 Gherkin 编译结果中同时含动作和结果的场景实例计入所属 UUID，场景大纲按 Examples 展开。场景步骤走真实入口并对可观察结果做独立断言，由内容检视核对行为范围和断言。非代码或难以形式化的设计用原生 ``:tags: bdd-exempt`` 声明，并在同一正文说明具体理由。已覆盖的设计继续计量。覆盖率为有场景的设计数除以应覆盖的设计数。

   verify 从 HEAD 重建基线，指定 ``--base`` 时也比较对应提交。保留已有未覆盖项，拒绝新增未覆盖项、仍有效的同一 UUID 场景数减少和整体覆盖率降低。严格验证要求当前应覆盖设计全部有场景。诊断定位设计文件、行和 UUID，并显示覆盖计数；debt status 列出当前待补设计。

   ``pnpm check``、提交及 CI 经既有 verify 执行棘轮和当前全部 Gherkin 场景，保留未定义、歧义、跳过和断言失败的原位置。工作树、index、HEAD 及显式基线沿用需求图现有输入隔离。定向的 bdd lint/run 分别用于检查语法和执行场景。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 设计的 BDD 场景覆盖棘轮
        场景: 保留既有待补设计
          当 同一设计的 BDD 场景从 0 个变为 0 个
          那么 BDD 棘轮通过
        场景: 补充场景提高覆盖
          当 同一设计的 BDD 场景从 0 个变为 1 个
          那么 BDD 棘轮通过
        场景: 已覆盖设计减少场景将被拒绝
          当 同一设计的 BDD 场景从 2 个变为 1 个
          那么 BDD 棘轮报告场景减少

.. implementation:: 需求验证执行覆盖棘轮和行为场景
   :id: 19c10029-c2de-44c8-9299-f356d95cc1d7
   :status: active
   :implements: 87e9d9b9-b0d3-467c-aba3-0c69eba1dfe0

   ExecutableRequirements 在正式 AST 扫描时编译 Gherkin。每个场景实例须同时包含动作和结果步骤才计入所属 UUID，场景大纲按编译器展开的 Examples 计数。BddDesign.fromGraph 从作者图排除导入节点与退役设计，并从标签读取 ``bdd-exempt``。有场景的设计始终计入分子和分母，豁免且无场景的设计不计入分母。

   RequirementsDebt 从受检树与 HEAD 取得图和场景计量，``--base`` 可指定比较提交。RequirementsBddCoverage.regressions 按 UUID 匹配，报告新增或退出豁免的未覆盖设计、场景数减少和整体覆盖率下降。逐设计诊断携带文件、行号与 UUID，覆盖率诊断交付前后计数。debt status 只交付计量和缺口。RequirementsCli.verifyStrict 在结构与评分通过后使用空覆盖基线，因此每个当前应覆盖的零场景设计都触发诊断。

   普通与严格 verify 均消费需求图构建时收集的场景，避免为覆盖计量再启动一次 Sphinx。ExecutableRequirements 共用结构校验与官方 Gherkin 编译，并把 Cucumber 的未定义、歧义、跳过和失败结果映射回作者正文位置。工作树、index、HEAD 和比较提交各自使用对应输入，定向 bdd lint/run 复用同一解析与运行入口。

.. verification:: 验证场景计量、回归和正式门禁
   :id: d585ad7a-fed1-4385-96ee-4b17311d3e19
   :status: active
   :implements: 19c10029-c2de-44c8-9299-f356d95cc1d7

   规范正文的场景通过正式比较入口验收未变欠账、增补和同一 UUID 场景数减少。executable_requirements.test.ts 使用 RST 和真实编译入口，验证只有动作或只有结果的场景不计数、有动作与结果的场景大纲按 Examples 计数。覆盖计算用例验证无场景的豁免设计从分母移除、有场景的豁免设计保留、退出豁免后报告缺场景与覆盖率下降，以及等比例迁移覆盖仍报告原设计场景减少。

   同一 RST 夹具分别经过独立 BDD 提取和正式需求图构建，比较完整场景块、来源行列与按 UUID 展开的场景数，并核对需求图中的设计身份。

   requirements_debt.test.ts 在隔离 Git 工程运行 verify HEAD 和显式 --base，将比较提交中已覆盖、受检树中失去场景的设计判为倒退。保留语法有效的失败场景，验证门禁报告失败步骤；executable_requirements.test.ts 对未定义、歧义、待实现、跳过与断言失败分别核对诊断。

