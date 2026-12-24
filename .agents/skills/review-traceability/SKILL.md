---
name: review-traceability
description: 阅读需求关系两侧全文，按仓内评分标准登记绑定正文与标准指纹的检视意见。
---

# 需求图检视

先读取受检树 `requirements/ubproject.toml` 中的 `workflow.audit`。`off` 跳过检视，`on` 可按下述流程检视，审计问题仅提示，`required` 强制执行审计欠账检查。`workflow.bdd` 独立控制可执行场景。

先暂存本次受审正文，执行 `pnpm requirements review status --pending` 定位变化。
执行 `pnpm requirements review audit --id <UUID>`，重复 `--id <UUID>` 可一次领取指定集合；或用 `--pending` 领取全部待审。一次原子输出包含 documents 作者全文表、projections 设计自身投影、reviews.context、完整评分标准、verdict_schema 与各条目的随机一次性 ticket。按 context.anchor 和 context.related 的 UUID 阅读 documents 中的完整正文；当前受审设计在 projections 中的源码与 LikeC4 投影也须实际阅读。投影仅用于所属设计自身检视，设计作为上游时只读取其作者正文。批次内共享正文和自身投影各输出一次，必须核对各条关系。只读 context 或 brief 查询不产生可登记凭据。

每条 implements 关系由下游条目负责检视，同一次评分检查自身质量及直接上游一致性。范围仅为自身及直接上游，不展开下游、兄弟条目或多跳闭包。正式证明按此范围失效，更新检视意见不传播失效；反向引用集合变化不要求上游重新检视，结构缺口仍独立检查。
按 requirements/guide/organization.rst 核对 [需求记录] 的完整正文及必要语境。记录采用中性、有序分层表达，合并重复，并由后续要求覆盖同范围旧冲突。改写保留目标、范围、条件和验收语义，变化由 Git 留痕。

逐轴给出整数分数和具体理由，低于满分给出可执行建议。解读须结合完整原文核对目标、范围、条件及验收，写明出发点、角度、推导和明确结论，区分用户要求与设计选择。覆盖表仅辅助查漏，不代替推导，不重复维护原文，也不以按行排版证明语义正确；决策须核对已有能力、必要性、候选及取舍。
按评分标准的六档逐轴核对。与原文目标、范围或验收矛盾该轴为 0，任何必需项不一致、缺失或缺证均低于放行线。理由写明直接依据及实际差异，建议写明要修的正文、设计、代码或测试和对应验收。先登记真实低分，再纠正实际偏离并运行对应验证。修复后暂存、重新领取和评分，以合格复审清偿。4 分只保留编辑性建议，不能用来放行必需项偏差。
按本次领取的 verdict_schema 填写评分意见，以非空数组保存 id、ticket.token 和 verdict，经 stdin 交给正式入口。ticket 只提供 id 与 token；正式意见中的身份、schema 和指纹字段由工具从凭据生成，无需抄写。输入对象必须由原生 JSON 序列化器即时生成并直接管道给 CLI；禁止手写、编辑或保存临时 JSON，禁止从既有 verdict/receipt 反向拼装输入：

`pnpm requirements review record --stdin`

令牌绑定受审条目及直接上游正文、所属投影、关系覆盖、评分标准，快照记录领取来源；无关暂存或提交不要求重新领取。每次命令内部固定 HEAD、index、tree 和合并上下文；重新领取替代旧令牌，登记整批校验后事务消费。受审内容变化后重新领取全文、重新评分。发布中断使用 `pnpm requirements review publish` 重试，并按当前受审内容复核。
不直接编辑 `.pharaoh/verdicts` 或 `.pharaoh/receipts`，不批量套用同一意见，也不以通过结构检查代替检视。原生裸评分缺少领取证明，在强制审计时计入欠账。引号、换行和反斜杠交给原生序列化器，不得臆造 CLI 限制；转换器或 MCP 封装须有实际复现的入口缺口和用户授权，并仍调用正式 CLI。
执行 `pnpm requirements:verify`。正式低分按条目和评分轴比较 Git 基线，存量分数可维持或改善，新增低分轴和存量低分轴降分阻断。`review status --pending` 显示评分轴、理由和纠偏动作。基线已经指出的偏差以有效合格复审清偿。缺失、过期和缺少领取证明按需求指南的逐项棘轮处理。使用 `pnpm requirements debt status` 定位存量、阻断原因与已清偿条目，`pnpm requirements verify --strict` 查看全量缺口。
阈值由 `requirements/ubproject.toml` 定义，未满分建议保存在正式意见中，后续专项检视读取这些建议。

仅设计层按实际职责选择代码与架构锚定。实现收集类、方法声明壳及 docs，架构收集直接元素正文及不继续下钻的子级摘要；使用成熟结构化解析器定位对象，再按文件合并必要行区间。不支持的格式仅提及，不整体导入。程序生成的审计产物不增加独立语义审计义务；修改受审正文后重新领取。未绑定清单只辅助查漏，不增加全量绑定或检视义务，已声明目标严格校验，未迁移规范单独报告。自身投影变化使所属设计证明过期，直接上游投影变化不影响下游证明。正式意见及 receipt 随源码暂存，由 `git commit` 自动触发的钩子检查 index，`pnpm requirements:verify:head` 检查 HEAD；两者独立读取各自 blob。

工作树 `review` 与默认 `pnpm requirements:verify` 会清除已消失条目的证明；`verify HEAD`、`verify index` 与 `debt status` 只读。
`pnpm requirements review reconcile` 只从当前 HEAD 与合并直接父继承正文、覆盖和标准完全匹配的证明；意见冲突保持待审。pre-rebase 记录所属输入，post-rewrite 校验 Git 重写映射后额外使用该输入；不扫描任意祖先，不自动提交或合并。
