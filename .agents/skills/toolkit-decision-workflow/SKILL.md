---
name: toolkit-decision-workflow
description: 使用独立 TypeScript 包提供的需求图追踪原文、解读、决策、设计与实现验证，并按迁移 stack 替换旧治理。
---

# Toolkit 需求图流程

先阅读根 AGENTS.md 的迁移说明，以及本次涉及的原文条目、唯一有效解读、决策和设计全文；阶段边界涉及迁移时再读取 requirements/guide/migration.rst 的相关完整条目。原文、解读和规范的入口位于 requirements/domains/，按本次条目及其直接依据领取完整正文，不因它们与其他条目位于同一文件而要求读取整份文件，不沿关系继续展开无关正文。不能用摘要或关键词匹配代替所需条目的全文。

依 requirements/guide/organization.rst 将持续有效的要求和必要语境整理为中性、原则化的 [需求记录]，合并重复，按后续要求覆盖同范围的旧冲突内容，并用有序分层列表表达。正文概念使用根 GLOSSARY.toml 的中文名称，以半角方括号标出。一次性操作和授权不登记为 source。保留有效条目 UUID，每份需求记录只有一个有效 interpretation。解读说明约束、范围、推导与结论，decision 说明必要性、已有能力和取舍，design 按行为与职责组织，implementation、verification 按入口及可观察结果组织。各层通过原生 implements 关联。

类型、关系、schema、工作流和评分配置共用 requirements/ubproject.toml。架构继续以 tools/architecture/**/*.c4 为权威。现有旧规范按能力域逐批迁移，迁移前保持原正文，不批量重写。新图不再要求平行的 REQ/INT/ADR 或 OpenSpec 四工件与归档。

本机、容器和 CI 使用官方原生 mise，统一运行 `node tools/workspace.mjs run prepare:requirements`。Git hooks 复用 mise 的准备任务。根 pnpm scripts 在 mise 环境内执行。需求图配置为 requirements/ubproject.toml；pnpm 从锁文件安装 @lilysandros/requirements-trace，需求图写入 _build/requirements/<分组>/graph。

Vite/Vitest/Storybook 项目缓存通过原生配置进入 _build；Jiti 和 tsx 关闭转译磁盘缓存，受控子进程执行同一策略。沙箱使用 pnpm store 冻结安装，不复制宿主需求图索引。任务 finally 释放自有输入；硬中断残留按 requirements/domains/toolchain/specification.rst 中的原生命令显式回收，不引入自动清理器。

按受检树 `requirements/ubproject.toml` 的 `[workflow]` 选择流程。`audit = "off"` 跳过检视，`"on"` 可检视并通过 `debt status` 的 `audit.findings` 查看提示，`"required"` 强制执行检视欠账检查。`bdd` 独立控制场景提取、校验、覆盖比较与执行。结构检查始终生效。

启用审计时，检视按 ../review-traceability/SKILL.md 执行，通过 requirements review audit 原子领取关系两侧全文、标准及随机一次性令牌，逐轴评分后通过 review record --stdin 事务登记。每条关系由下游核对自身及直接上游全文，不聚合反向引用或多跳闭包；批量领取在 documents 中共享全文，reviews.context 使用 UUID 引用。强制审计时，pnpm requirements:verify 对需求原文、解读、决策、设计、实现及验证统一检查结构、评分和同树 receipt；新增欠账与已清偿义务回归失败，仅自身正文、前向依据关系及标准未变的存量欠账警告，自身正文或前向依据变化必须消除该条目的全部欠账。直接上游正文变化使证明过期，已有待检视义务继续警告，已清偿义务回归阻断。下游变化不使上游证明失效或触发整项还债，结构缺口仍独立检查。仅补证明且自身正文和前向依据未变时允许部分还债。目录和棘轮规则见 requirements/guide/organization.rst；通过 pnpm requirements debt status 定位还债，基线直接从 HEAD 计算，无 HEAD 时历史欠账为空；不要求初始化或更新独立账本，verify --strict 保留全量诊断。

仅设计层通过 bindings.json 按实际职责选择代码与架构锚定，使用成熟结构化解析器收集实现声明壳及 docs、直接架构元素正文及子级摘要，按文件合并必要行区间，经标准 needimport 保存为独立投影；不支持的格式仅提及。投影仅参与所属设计自身的领取及指纹，下游只读取设计作者正文。批次 documents 共享作者正文，projections 只输出本批受审设计自身的投影。程序生成的审计产物不增加独立语义审计义务；未绑定清单只辅助查漏，不产生全量绑定义务或阻断，已声明目标严格校验。旧二进制正式账本及强制 OpenSpec 流程已移除，worktree 私有 SQLite 只承担领取、单次消费、待发布事务与所属 rebase 输入；正式评分和领取证明随源码同树传输。启用审计时，每次工作树 review 与默认 verify 按当前受检图清除已消失条目的证明和私有凭据，强制审计时 HEAD/index 残留仍阻断。
检视提交对象按本次领取的 ticket 和 verdict_schema 构造，由原生 JSON 序列化器即时生成并直接管道给 record --stdin；禁止手写、编辑或保存临时审计输入 JSON，禁止从既有正式意见和 receipt 反向拼装提交。正式意见、证明和机器字段由 CLI 生成，Agent 不直接改写。引号、换行和反斜杠由序列化器处理，不能臆造入口限制；封装转换器或 MCP 须有实际复现的缺口和用户授权，仍调用正式 CLI。

正式低分是待纠偏事项。依据实际检视意见修正偏离的需求转换、设计、代码或验证，暂存本次修复并重新领取、核对及登记。每轴通过评分下限后才清偿。获授权后暂存源码、图配置、正式意见及 receipt，直接执行 `git commit`，由 Git 钩子检查 index。pnpm requirements:verify:head 独立读取 HEAD 的完整输入，工作树修改不能替代或阻挡正式审计。Git 生命周期只继承有限输入中完全匹配的证明，变化或冲突保持待审。旧规范按 requirements/guide/migration.rst 分批迁移。提交、推送、PR 与合并继续遵守用户授权。
