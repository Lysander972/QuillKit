patch 文本匹配
==============

.. source:: 恢复旧版 patch 的多阶段模糊匹配
   :id: 9041cc73-ddbc-47e3-87e9-a92687490011
   :status: active
   :source: 当前会话用户消息

   1. 补丁按旧版明确阶段逐步进行模糊匹配，以唯一命中和具体冲突结果反馈。

.. interpretation:: 按旧版明确阶段恢复唯一命中
   :id: 9041cc73-ddbc-47e3-87e9-a92687490012
   :status: active
   :implements: 9041cc73-ddbc-47e3-87e9-a92687490011

   从补丁如何定位本步目标出发。用户要求恢复旧版明确的多阶段模糊并减少误命中。具体阶段顺序、全量替换边界和多命中终止由决策依据旧版实现给出，不在本解读中宣称为原文已指定的阶段清单。

.. source:: 单模块业务与测试迁移原文
   :id: 0caeaf27-665c-48ff-a2f2-7ef18f388552
   :status: active
   :source: 当前会话用户消息

   1. 模块迁移同时交付真实业务、对应行为测试和有效追踪关系。

.. interpretation:: 单模块迁移交付实际业务和行为测试
   :id: 49d88732-b7a4-41da-9f12-dfc882b95114
   :status: active
   :implements: 0caeaf27-665c-48ff-a2f2-7ef18f388552

   模块迁移同时交付可执行的业务行为和对应测试。验收应复用旧测试中的有效场景，并覆盖现行合同的变化与边界。模块选择和实现方式由下游决策确定。

.. decision:: 在唯一 PatchMatcher 中恢复旧版匹配阶段
   :id: aa73d8cd-4c0f-419d-86f4-bd8dd65fd5ad
   :status: active
   :implements: 49d88732-b7a4-41da-9f12-dfc882b95114, 9041cc73-ddbc-47e3-87e9-a92687490012

   复用 PatchEdit、PatchMatcher.apply 和原生字符串搜索。补丁分支的 McpToolRegistry.ApplyStringEdits 有换行与缩进阶段，冻结快照 adfc94be 中的同一入口和 ApplyStringEditsUnicodeSwapTests 另有双向转义阶段。选用可枚举的阶段和确定的源区间，避免相似度打分或通用 diff 选错片段。单点编辑优先使用原始精确命中，后续阶段只有前一级零命中才执行。换行和缩进仅投影到匹配文本，保留替换区间以外的原文。TS/TSX 解析继续归转换层。

   验收迁移唯一命中、全量替换、删除、空片段、顺序和旧 Unicode/缩进用例。双向转义的两个整体变体共同核对唯一位置，避免选择先尝试的候选。工程读取、候选校验与提交沿用现有入口。

.. design:: 无状态顺序匹配与完整结果交付
   :id: 04e5ecd4-cc76-43a5-b4a8-8344b5c15d66
   :status: active
   :implements: aa73d8cd-4c0f-419d-86f4-bd8dd65fd5ad, ca02ba7e-1f9a-42fd-b3de-c5ae705739ee

   PatchMatcher.apply 接受原文与非空只读编辑集合，逐项检查 oldText 非空。测试区源码使用精确模式，只按原文匹配，并可用 replaceAll 替换所有命中。视图补丁单点先做区分大小写的原文匹配，零命中时将 CRLF 和 CR 投影为 LF 后精确搜索。两级匹配均枚举重叠候选，重叠一律拒绝。默认要求唯一命中，多命中报告当前步骤原文中的零基字符串偏移，单位为 JavaScript 字符串代码单元。视图补丁的 replaceAll 在换行投影中搜索全部匹配，覆盖混合行尾中的同一片段。

   两级精确匹配均为零命中时，单点编辑将每行行首的空格和 Tab 去掉后搜索，保留行内空格与换行，空投影不命中。缩进匹配仍为零命中时，在换行投影上搜索两个整体变体，分别将未转义的字面 Unicode 四位十六进制序列解码、将非 ASCII 字符写为旧版的大写十六进制转义。两种变体都按字面搜索，包含表情代理对。两级模糊匹配各只接受一个源区间，多处匹配就终止，和零命中一样提示重读原文，不返回模糊候选位置。

   命中区间映射回原文后，原样写入 newText 并保留区间外内容。newText 可为空，不参与本步骤搜索。后续编辑读取前一步完整结果，同值替换走同一验证。中途失败交付一基编辑序号并终止整组，成功返回最终完整文本。JavaScript 字符串偏移只用于文本定位。

   模块属于 mcp.logic，复用已有 PatchEdit 与类入口，没有 IO、解析、缓存或工作区服务。此设计单独绑定匹配实现与测试；Host 生命周期设计继续拥有协议装配及其业务边界。工具注册随 Host 编辑链的正式接入完成，匹配结果直接供其消费。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 补丁按顺序匹配并保留未编辑的原文

        场景: 换行投影定位原文，下一步消费前一步结果
          当 应用以下文本补丁
            """
            {
              "source": "保留\r\n😀a\r\nb\r尾部",
              "edits": [
                {"oldText":"a\nb","newText":"中间\n文本","replaceAll":false},
                {"oldText":"中间\n文本","newText":"结果","replaceAll":false}
              ]
            }
            """
          那么 最终文本为
            """
            "保留\r\n😀结果\r尾部"
            """

        场景: 原文精确命中优先于缩进投影中的其他候选
          当 应用以下文本补丁
            """
            {
              "source":"起始\n  目标\n  结束\n起始\n\t目标\n  结束",
              "edits":[{"oldText":"起始\n  目标\n  结束","newText":"已替换","replaceAll":false}]
            }
            """
          那么 最终文本为
            """
            "已替换\n起始\n\t目标\n  结束"
            """

        场景: 第二步多处精确命中时报告本步原文的 UTF-16 偏移
          当 应用以下文本补丁
            """
            {
              "source":"seed",
              "edits":[
                {"oldText":"seed","newText":"😀目标\r\n目标","replaceAll":false},
                {"oldText":"目标","newText":"替换","replaceAll":false}
              ]
            }
            """
          那么 补丁整体失败，诊断为 "patch-ambiguous-match"，编辑序号为 2，偏移为
            """
            [2,6]
            """

        场景: Unicode 转义匹配有多个候选时拒绝猜测
          当 应用以下文本补丁
            """
            {
              "source":"一→二→三",
              "edits":[{"oldText":"\\u2192","newText":"替换","replaceAll":false}]
            }
            """
          那么 补丁整体失败，诊断为 "patch-no-match"，编辑序号为 1，偏移为
            """
            []
            """

.. implementation:: 顺序匹配与原文范围替换
   :id: cdc5ee3c-4f83-4921-94e6-28c4efc65599
   :status: active
   :implements: 04e5ecd4-cc76-43a5-b4a8-8344b5c15d66

   ``@quillkit/mcp`` 的 PatchMatcher 调用 PatchRanges，视图补丁按精确、换行、缩进和转义阶段定位范围，测试区源码只使用精确匹配并由工程文件服务写入。投影索引映射到本步原文，Unicode 转义逐个处理 UTF-16 单元。错误携带步骤序号和可确定的精确命中位置，替换直接拼接原文区间和 newText。ToolkitMcp.patch 让单条和批量 MCP 编辑共用 PatchMatcher.apply，并把视图中已经应用的编辑区间交回 Host 写回链。

.. verification:: 迁移案例与文本边界行为验证
   :id: f322f03d-1096-41b9-bf41-f55fc9324cab
   :status: active
   :implements: cdc5ee3c-4f83-4921-94e6-28c4efc65599

   test/modules/toolkit-host/patch-matching.test.ts 检查完整输出及真实失败，覆盖首尾替换、删除、同值校验、邻接和重叠、精确优先、顺序依赖和失败原子性。换行及缩进案例覆盖混合行尾、Tab、原文范围及全量边界。旧 Unicode 测试按初始字符与转义双向匹配、表情、同阶段多目标拒绝和全量禁用转义验收。精确多命中检查包含表情时的结构化原文偏移。

   PatchRanges 行为测试直接核对原文区间，覆盖混合换行、去缩进、两种 Unicode 变体、重复候选与重叠。
