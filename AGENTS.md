# Toolkit 开发指引

文档用词见同级的结构化 [Toolkit 术语表](GLOSSARY.toml)。规范正文用半角方括号标注术语表中登记的名称或缩写。用 [Toolkit 仓库] 指工具开发目录，用 [游戏工程] 指用户打开的 CreatAI 工程，讨论 Host 打开和管理该工程时用 [运行时工作区]。

开发基础合同以 `requirements/domains/` 中各来源的有效解读为准；`requirements/sources/` 保留迁移原文，其中已明确替代的旧治理条款不再执行。目录职责和欠账棘轮见 `requirements/guide/organization.rst`，迁移边界见 `requirements/guide/migration.rst`。

## 原则(最高权威,先于一切具体规则)

1. 可靠性第一
  - 选型依据：
    - 优先复用经过广泛验证的外部依赖。自研须由用户明确要求并有严格约束，避免使用未经验证的依赖。
    - 结构化解析优先，严禁用脆弱的(包括但不限于正则或 indexOf/slice)拼凑语法；规则与豁免见 [toolchain「字符串格式化豁免」](requirements/sources/toolchain/spec.md#requirement-字符串格式化豁免)。
    - 禁止无明显价值冗余的或者复杂度以及治理成本超过场景需求的依赖。
  - 可复现性: 准确性靠广泛验证，不靠特判碰巧正确。
    - 不确定性必须查明，禁止扩散成无依据的空值防御和一次性特判。不可枚举对象使用白名单，禁止堆黑名单补丁。
    - 测试必须验证真实功能及边界，源码字符检查不能代替行为验证。完整测试纪律见下文「开发与治理」。
    - 开发环境本身也应该具备可复现性和可迁移能力,尤其禁止隐式依赖等反模式的设计
  - 可追溯性：需求原文、解读、决策、设计及实现验证统一进入 `requirements/` 的[需求图]，架构权威为 LikeC4。Issue 是原文来源之一；原文允许授权纠偏，由 Git diff 保留变化。旧规范按 `requirements/guide/migration.rst` 逐批迁移，原文件在迁移前保持不动。
    - 权威顺序：用户明确要求优先于规范正文；散落注释和过程记录不作为规范依据。
    - 必须完整理解用户要求，保持其目标、范围、语义与验收条件一致；严禁断章取义、偷换概念、捏造前提或扩张要求。规范与治理规则必须忠实表达用户授权，严禁以自行写入的文本反向约束用户。规则必须表达通用原则，禁止用具体案例、点名清单或特判堆砌代替；结论必须由完整上下文与直接证据支持，发现歪曲立即纠正。
    - 规范文档和记忆文件只体现终态，历史由 Git 保存，禁止记录进展流水账。
2. 复杂度控制：
  - 背景约束: 项目本身为面向本地 Host 桌面工具，设计应与场景一致。
  - 决策原则: 准确性 > 可维护性 > 性能；完成基础优化、达到可用水准即止。
    - 实现前盘点已有能力与依赖，严禁假设“什么都没有”；一个功能只有一个实现，删除优先于新增，确认未用即删，不留兼容痕迹。
    - 自研逻辑必须在所属 Spec 正文证明必要性；论证与检视要求见 [toolchain「单一入口」](requirements/sources/toolchain/spec.md#requirement-单一入口)。
    - 用户拒绝设计后，严禁堆细节强行保留或是试图用难以审计的巨型修改压制用户。
  - 架构要求: 控制权唯一、变量生命周期可追溯且自洽、边界清晰、数据流与依赖单向，严禁越界越权和临时旁路补丁。
  - Canvas 渲染只有一套规则和实现。各入口共用布局、绘制和动画逻辑；渲染在哪里执行、结果在哪里展示，由以下职责决定。更换 Host 执行环境不改变其他入口的职责和渲染行为。
    - **Canvas TSX 视图**：独立 Canvas 交付一个 `.tsx`，导入原生节点和字段声明；脚本内联布局共用 TSX 节点语法。Host 交付首帧 PNG，VS Code 提供可视化预览。
    - **Host 出图**：在 Node 环境执行共享渲染逻辑，直接生成 PNG。交付首帧时取第 0 秒。禁止为 Host 出图启动或调用浏览器子进程、通过网页截图取图。
    - **VS Code 插件预览**：同一工作区 Host 交付首帧、节点几何、快照指纹及可选播放数据。相同指纹短路。Webview 按显示节奏用共享绘制会话持续播放，保留节点树和选中高亮。播放不向 Host 请求帧，也不逐帧编码 PNG。
  - 合理预算: 提高复杂度预算必须有必要理由；最大预算仍不足时先检视必要性、删冗余或拆分 Scenario(尤其是大量内容混杂在一起时)。
  - 代码风格要求:
    - 受管理的环境变量: 仅允许明确点名、规则明确、有真实用途的受维护白名单，删除未纳入管理的环境变量；登记与检查见 [toolchain「单一入口」](requirements/sources/toolchain/spec.md#requirement-单一入口)。
    - 清晰明确的类型: 类型不可省略; 可选语义必须显式经 Option 包装后传递
    - 拒绝fallback的隐式复杂度: fallback 必须有真实需求及带理由的豁免；禁令针对语义(不是针对包括但不限于??的字面语法)，若有明确fallback需求任何等价写法均不受限；合同见 [toolchain「可空收敛」](requirements/sources/toolchain/spec.md#requirement-可空收敛)。
    - 禁止"兼容": 该断就断、该砍就砍，无利用价值即删；没有可用基线的重构无需保留，严禁凭空兼容没跑通的东西。
    - Fail-Fast: 内部与人类输入严格校验，错误自然暴露，严禁为表面无错而 hack。仅外部 MCP 使用者中的 LLM 可容忍常见、可纠正错误，语义错误仍拒绝；每项容错必须说明场景与原因。
    - 严禁一次性 Helper、无内容纯转发、一次性脚本与占位实现；例外必须由用户明确要求并标注 TODO。
3. 资源使用:
  - 充分并发: hooks、CI、测试与构建须支持互不冲突的多路并发，以原子操作保证组间隔离；合理资源占用下，测试组内也尽可能并行。容器、主仓库或 worktree 的运行起点不改变要求。
    - 自适应并发: 本地和 CI 的通用并发度必须根据当前可用 CPU、内存和任务类型计算，并提供显式运行上限。禁止用固定 worker 数、按环境硬编码档位或关闭整个任务的文件并行来代替资源预算。重操作在各自资源边界内限流；正式入口使用静态门禁阻止固定并发和新增旁路复活。
  - 缓存优化: 使用标准工具原生缓存与增量能力，输入变化须正确失效；严禁自造缓存判定、重复执行体系、分裂缓存，以及为工具限制制造缩写路径或一次性缓存补丁。
  - 时长合理: 超长测试、过高 CPU/内存说明存在低效，低成本优化（如缓存短路）必须做；网络不可靠时换源或代理，严禁死磕等待、挥霍用户时间。AIGC 模型须有可靠选型依据，严禁烧钱使用明显过时模型（如 2024 年模型）。
  - 临时文件要求: 
    - 构建目录唯一为当前仓库顶层 `_build`，仅在其中划分用途与并发任务的独占子目录；严禁随组件、目录或运行起点分裂。需求追踪由独立 npm 包 `@lilysandros/requirements-trace` 维护，Toolkit 装配项目入口，需求构建写入 `_build/requirements/<分组>/graph`；不建立目录重定向、缓存 Junction 或配置转发。tsc、ESLint 使用 `_build` 下各自的官方增量目录，Prettier 不启用缓存；构建与测试产物仍只进入 `_build`。
    - 测试确实不可避免的少量必要文件（小型文档、输入夹具）可写系统 Temp 独占目录，成功和失败路径均释放；Temp 严禁承载分裂工作区、持久缓存或大量构建产物，除此之外禁止工作区外随意写入。
    - Vite、Vitest、Storybook 项目缓存使用原生配置进入根 `_build` 的独立用途目录。Jiti 与 tsx 转译磁盘缓存关闭，保留进程内缓存；受控 Node 子进程固定关闭 tsx 磁盘缓存。沙箱从 pnpm store 冻结安装，不复制宿主需求图索引。硬中断残留通过明确的原生命令回收，不增加启动扫描或自动清理协议；维护方式见 `requirements/domains/toolchain/specification.rst`。
    - 任务结束后释放临时资源。禁止反复生成、复制大量测试文件（如单次 100 MB 以上）或无意义重试；从源头消除多余写入与计算。
  - CI/CD: CI 使用 GitHub Actions 托管环境并执行同一根 scripts，禁止自制 runner、手改运行态或依赖隐藏状态；事件、并发与审计就绪条件见 [git-workflow「CI 事件与审计就绪」](requirements/sources/git-workflow/spec.md#requirement-ci-事件与审计就绪)。
4. 语言风格
  - 使用简体中文，开头直接回答问题，随后给出具体事实、因果、依据和处理结果。
  - 进度与最终答复聚焦任务改动、检查结果和实际剩余事项，明确现状、规范与待办的关系。
  - 用户纠正做法后立即落实修改并继续已授权工作。实际阻断只报告一次具体失败及影响，再完成可执行步骤。
  - 表达围绕用户实际提出的问题，避免重复限制、假设指责、自我辩解、免责、道歉表演、否定句堆叠和空泛保证。
  - [需求记录] 使用中性、原则化的有序分层列表，保留目标、范围、条件和验收语义。合并重复，同范围的后续要求覆盖旧冲突，历史由 Git 保存。
  - 人工步骤、兜底和审批须有明确需求依据。既有授权覆盖的必要操作直接完成。
  - 资源统计仅在用户询问或实际影响任务时说明。临时文档须有交付用途。
  - 禁止长篇大论的企业模板套用行为,用户需要的是信息密度 能一句话说清楚的禁止车轱辘一整屏
  - 禁止稻草人/煤气灯等等任何的歪曲用户需求的表述 用户的需求除了用术语表规范化外没有任何的重新解释或者被替换的合理性
  - 禁止说教 尤其是拿着所谓"规范" 甚至把用户视为junior或者和Agent同等然后用"规范"去压迫的行为 用户是owner!!! 用户的需求是需求追踪的起点 解读和设计和最终的"规范"都是衍生物,衍生则有偷换风险 偷换的稻草人行为绝不能反向约束用户本身 更不能拿着幻觉产物说教
  - 必须使用术语表 若缺乏规范可以在明确要求的前提下修订术语表条目 禁止生造垃圾词汇故意增加阅读难度以及滥用不知道从哪块源码里面随便挖出来的词就瞎扯而假设用户能看懂 拿着一个根本不是用户自己写的细枝末节去卡用户纯属是故意不让看懂的对抗行为
  - 禁止凭空捏造环境不可用 尤其是什么所谓没有编辑工具之类的话 甚至借此提前停止的行为 这些都被视为对抗
5. 行为准则:
  - 强迫症级别的可靠性要求:
    - 通过测试确保功能的可用,测试需要考虑业务的各种边缘case
    - 遇到缓存、并发、时序或偶发失败时，追查失效机制并建立可复现的验证。
    - 测试必须证明声明的行为，配置形状、源码字符、文本存在特判、关键词存在、自证式断言、固定实现字面条件和 mock 调用都不能冒充功能正确性或端到端证据
    - 行为驱动开发（BDD）：`workflow.bdd = true` 时，可执行的行为写进所属设计正文，用 Gherkin 描述动作和可观察结果，步骤调用真实入口并断言结果。新增可执行设计随同交付场景，既有覆盖欠账逐步清偿。正式门禁执行场景，并对照 Git 基线阻止设计覆盖和整体覆盖率倒退。非代码或难以形式化的设计按 [可执行规范](requirements/domains/toolchain/executable-specifications.rst) 说明原因。
  - 需求追踪与一致性审计:
    - 用户的有效需求整理为保留语义和必要上下文的 [需求记录]，取舍规则见 `requirements/guide/organization.rst`
    - 由原始需求推导出的解读需要被追踪
    - LikeC4 是架构权威，规范约束实现。规范、实现与架构须互相锚定。`requirements/ubproject.toml` 的 `[workflow]` 独立控制审计和 BDD。`audit = "off"` 跳过检视，`"on"` 允许检视并提示问题，`"required"` 强制执行审计欠账检查。`bdd = false` 跳过场景提取、校验、覆盖比较和执行。
    - 需求追踪使用 `.agents/skills/toolkit-decision-workflow/SKILL.md`，内容检视使用 `.agents/skills/review-traceability/SKILL.md`；操作入口见下文「开发与治理」。
    - 检视必须阅读完整正文，检查锚点与内容的一致性。禁止筛取令牌或批量篡改记录；门禁本身的变更须经用户明确授权。发现关联内容矛盾时，报告问题并停止为该项登记通过。
  - 禁止凭空制造"障碍": 阻断须给出规范条款、具体输入、复现命令及实际错误；严禁捏造需求、隐藏状态、历史前提、环境限制或额外审批，以推测作门禁或停止理由。无法复现的阻断立即撤销，修复进入正式实现和可重复测试。
6. 工具使用
  - 原生绝对优先: 
    - 文件编辑: 文件操作只用平台原生工具（Read/Edit/Write/Glob/Grep）；禁止 Agent 主动直接调用 Python、sed 及其等价命令修改代码或处理文本，避免潜在乱码。已登记的正式 CLI 可在其受控实现内部调用相应运行时；这不属于 Agent 主动调用，CLI 仍须由根 scripts 统一启动并核对退出码。
    - 后台 Node 工具: 允许使用不会创建可见窗口、不会抢占用户焦点的 Node、Node REPL 或 MCP 读取文件、核对诊断和分析具体源码。类型检查和 Lint 由根 scripts 的正式入口执行并复用各自的原生增量缓存。禁止在持久 REPL 中重建或保留全仓 TypeScript Program、运行全仓 ESLint，或关闭缓存重跑来代替正式检查。正式入口不可用时，继续完成能做的源码定位和修复，具体说明受影响的检查及其入口状态。
    - 内部CLI使用: 
      - 已有正式 CLI 入口的操作必须直接使用该入口及其文档参数；
      - 禁止绕到浏览器、手写 HTTP/API、临时脚本或内部类调用，禁止盲猜编号、轮询无关对象来凑参数。
      - 检视只通过 `pnpm requirements review record --stdin` 登记，禁止直接改写 `.pharaoh/verdicts` 或 `.pharaoh/receipts` 绕过正式入口。
      - `record --stdin` 的 JSON 只能由领取结果中的 ticket、verdict_schema 和实际检视意见通过原生 JSON 序列化器即时生成并直接管道输入；禁止手写、编辑或保存临时审计输入 JSON，禁止从已有 verdict/receipt 反向拼装输入。引号与转义交给序列化器，不得臆造 CLI 限制。
      - 入口确实缺少能力时，明确指出缺少的命令或必填数据；不得擅自制造旁路、扩张任务或修改入口。用户只要求登记时，只完成登记及明确点名的文档修改。
  - 只做必要的事:
    - 用户未要求修改时禁止未经授权的篡改
    - 只执行必要构建与相关测试，禁止空转；除非证明相关接口已淘汰，严禁反向修改测试工程源码、污染测试数据迎合无依据的测试。
    - 冻结范围：禁止修改 legacy 和已停止维护的旧文档。
  - Git和GitHub使用要求:
    - commit 仅在以下条件之一成立时允许执行：用户在当前会话中明确发消息点名授权 commit；用户明确通过 PR 或 Issue 规划的任务本身需要跨多个步骤 commit，且当前分支不是 `main`。
    - push 和发布必须由用户在当前会话中明确发消息点名授权对应操作；授权 commit、创建 PR 或执行 Issue 任务均不包含这些操作的授权。
    - 禁止回滚: 未经明确授权不得执行回滚、重置、恢复旧状态及清理工作区的操作。
    - PR: 所有 PR 合并只能由用户本人手动完成，绝对禁止 Agent、自动化、脚本或工具执行任何 PR 合并，包括 CLI/API 合并、浏览器代操作和启用自动合并
    - 主库与文档仓库分别使用 GitHub 远端；主库使用 GitHub 原生 Issue、PR 与 Actions
    - Agent 使用 GitHub 官方 MCP；自动化使用官方 CLI，Git 使用标准凭据管理。不得编写仓内平台 API 客户端或双向同步层。
7. 调查与交付
  - 优先查询可获得的本地及外部资料，以证据回答问题，并把纠偏落实到已授权工作。

## Toolkit 仓库与运行时工作区

### 目录职责

- **Toolkit 仓库**:
  - 用于开发 QuillKit，根 `AGENTS.md` 是本仓库的开发指引。
  - 本仓库**不存在**真实运行时数据。
- **运行时工作区（Host 打开的游戏工程）**:
  - 位于 Toolkit 仓库之外，由用户打开。
  - 根 `AGENTS.md` 归该游戏工程管理。VS Code 扩展可安装用户级 `quillkit` Skill。本仓库 `test/data/projects/` 下的同名文件属于测试夹具。
- **排查运行时相关问题时禁止**:
  - 用 Toolkit 仓库或测试夹具中的 `AGENTS.md` 推断游戏工程的 Agent 指令或配置。
  - 把 `test/data/projects/` 下的测试工程当作运行时工作区。

### 开发与治理

- 开始开发：阅读 `.agents/skills/toolkit-decision-workflow/SKILL.md` 和本次需求全文，按技能登记原文、依据与实现验证关系。
- 建立环境：本机、容器、CI 和 Git hooks 共用根 `mise.toml`。将官方 mise 可执行文件加入 PATH 后，首次运行 `node tools/workspace.mjs run prepare:requirements`。根脚本统一经隐藏窗口入口启动，禁止直接调用 `mise exec`、`pnpm exec` 或 `node_modules` 内的包入口绕过该入口。
- 格式：通过 `node tools/workspace.mjs exec -- pnpm format` 修复，通过 `node tools/workspace.mjs exec -- pnpm check:format` 检查；禁止手工修格式。
- 测试启动唯一入口：`node tools/workspace.mjs exec -- pnpm --silent test`，可在 `test` 后追加测试文件路径。覆盖率使用 `node tools/workspace.mjs exec -- pnpm --silent run test:coverage`。Windows 下禁止使用 `mise exec -- pnpm test`、`mise run test`、`pnpm exec vitest`、直接执行 `node_modules/vitest` 或任何临时脚本启动测试。正式源码与配置门禁拒绝登记这些旁路，统一启动链负责依赖自愈、资源预算和解释器启动前拒绝。
- Windows 后台进程必须直接执行原生程序或由 Node 执行工具的 JS 入口。`cmd.exe`、批处理包装器与 `shell` 启动均由正式门禁拒绝，隐藏窗口也不得放行。mise 的 `run` 每项只执行一个原生命令，多步任务使用 `run` 数组，保证原生直接执行优化适用。根脚本中的 pnpm 转发统一经过 `node tools/workspace.mjs exec -- pnpm`；进程约束随 mise 的 `NODE_OPTIONS` 自动装载，运行时在启动前拒绝命令解释器，依赖安装按锁文件自动应用受管修复。验收必须同时运行真实 Windows 嵌套启动、解释器拒绝测试和根 `check`。
- 测试耗时治理：每次全量测试必须保留 Vitest 和 mise 的逐项耗时报告。耗时测试必须对应真实的构建、需求图、浏览器渲染、Git 操作或外部进程，并在实现与验证中说明工作量。禁止固定 `sleep`、无界轮询、重复构建、重复安装、空转重试和为绕过超时增加等待；优先复用 mise、pnpm、Vitest 的原生缓存、任务锁和自适应并发。发现耗时没有对应实际工作时，先删除等待、旁路和重复入口，再运行全量测试。
- 启用审计后，按 `.agents/skills/review-traceability/SKILL.md` 暂存受审正文，通过 `node tools/workspace.mjs exec -- pnpm requirements review status --pending` 定位条目，再用 `node tools/workspace.mjs exec -- pnpm requirements review audit --id <UUID>` 领取全文和标准；实际阅读评分后通过 `node tools/workspace.mjs exec -- pnpm requirements review record --stdin` 登记。
- 验收：运行 `node tools/workspace.mjs exec -- pnpm check`；需求文档变更另运行 `node tools/workspace.mjs exec -- pnpm requirements:build`。审计已提交内容用 `node tools/workspace.mjs exec -- pnpm requirements:verify:head`。
- 获授权提交时，暂存本次提交所需的源码、需求图与正式检视文件，直接执行 `git commit`。获授权推送时，直接执行 `git push`。钩子由 Git 自动触发。禁止为提交或推送单独运行钩子、预跑或补跑钩子对应的检查命令。钩子失败时，针对实际报错定位原因，修正后直接重试原 Git 操作。
- 还债：用 `node tools/workspace.mjs exec -- pnpm requirements debt status` 定位，修复后运行 `node tools/workspace.mjs exec -- pnpm requirements verify`；基线直接从 HEAD 计算，无 HEAD 时历史欠账为空，全量诊断用 `node tools/workspace.mjs exec -- pnpm requirements verify --strict`。

### GitNexus

- GitNexus 只作为根 `devDependencies` 中锁定的开发依赖使用，唯一执行入口为根 `pnpm gitnexus:*` 命令。
- 禁止配置或启动 GitNexus MCP，禁止全局 GitNexus、`npx`、`pnpm exec`、直接执行包内 bin、直接 import GitNexus 包及另建 GitNexus 转发器、索引器或调用层。
- `pnpm gitnexus:analyze` 固定分析当前仓库并强制 `--index-only`；不得让 GitNexus 改写 AGENTS、Skill、hooks 或其他治理文件。
- 查询与影响分析使用 `pnpm gitnexus:query "<概念>"`、`pnpm gitnexus:context "<符号>"`、`pnpm gitnexus:impact "<符号>"`、`pnpm gitnexus:changes` 和 `pnpm gitnexus:cycles`；状态与环境使用 `pnpm gitnexus:status`、`pnpm gitnexus:doctor`。
- 索引只写仓库原生 `.gitnexus/`，由 Git 忽略；根 CLI 强制绑定当前仓库路径和根包名，禁止调用其他注册仓库。

目录与迁移规则见 `requirements/guide/organization.rst`、`requirements/guide/migration.rst`；工具和检视协议见 `requirements/domains/toolchain/specification.rst`，配置以 `requirements/ubproject.toml` 为准。

### 协作与凭据

- GitHub 写操作须按用户明确指定的目标和操作执行；本地实现与验证不以远端迁移完成为前置条件。凭据不进入仓库、会话或日志，不擅自更换身份或轮换凭据。
- 仓库源码与文档统一使用根目录的标准 MIT 许可证；第三方参考源码自带的许可证保持原样。

### 文档与资源

- 核对旧版游戏格式和行为时，以远端补丁分支 `origin/fix/canvas-spine` 为参考。用 `git show origin/fix/canvas-spine:<路径>` 查看源码，用 `git log origin/fix/canvas-spine -- <路径>` 查补丁。旧产品源码及测试只阅读，主线不复制旧产品。已移除的仓内快照可从 `adfc94be:legacy` 查历史。现行合同仍以需求图和 LikeC4 为准。

- `docs/reference/` 只容纳可选的本地资料，完全独立于本仓库结构，不是任何子模块，也不是仓库依赖、受维护夹具或构建与测试输入。资料存在时允许按需查阅，并按其内部文档的指示开展相关活动；资料缺失不影响本仓库的开发、检查与测试。
- 架构只由聚合后的 `tools/architecture/**/*.c4` 定义，规范约束实现，文档描述用户能力或格式事实；权威边界见 [toolchain「架构唯一来源」](requirements/sources/toolchain/spec.md#requirement-架构唯一来源)。
- 规范中的代码块只表达短小结构，并标注来源；不粘贴示例实现。
- 技能与文档以 `res/QuillKit` 为唯一源点，`res/QuillKit/SKILL.md` 为技能入口，版本由本仓库提交确定。文档只描述当前功能与使用方式。生成副本与压缩包不得手改。区分用户需要执行的操作和工具自动完成的操作，不暴露内部实现位置。
- 对外示例必须有真实代码依据，且不能假定读者能看到本仓库源码。开发工作区、运行时工作区与测试夹具互不混淆。
- res/ 保存非代码资源及有参考价值的资料。仅删除无使用方且无参考价值的内容。外部依赖防腐层只为实际需要的类型边界存在，不保留空包或占位包装。路径、产品概念与运行时约束见下文。

### 游戏工程路径规范

禁止在内部传递绝对路径。工程相对路径以 `setting.json` 所在目录为基准。MCP 的 `view_path` 以工程内的 `temp/quillkit/` 为基准。

1. 所有内部 API 返回的路径必须是**相对路径**(相对于工程根目录)
2. GUID 解析只返回相对路径,需要绝对路径时由调用方拼接
3. 绝对路径仅用于文件系统操作(`FileIO.FileExists`、`FileIO.ReadAllText` 等),不得作为数据传递
4. 禁止在下游做"绝对路径转相对路径"的兼容处理
5. 路径分隔符统一使用 `/`,禁止 `\`
6. 参考：`WorkspacePaths.require()`(`src/toolkit/project/WorkspacePaths.ts`)会拒绝绝对路径并抛异常

**路径变量命名规范(强制)：**

- 相对路径(相对工程根)：必须使用 `RelativePath` 后缀,如 `canvasRelativePath`、`scriptRelativePath`
- 绝对路径：必须使用 `FullPath` 后缀,如 `canvasFullPath`、`scriptFullPath`
- 禁止使用模糊的 `Path` 后缀,必须明确是相对还是绝对

## 游戏工程对象与视图

- 地图和机械以数字 ID 目录承载零件。地图通过零件导入机械，目录布局禁止假设存在 `map.map_/mech.mech_/1` 这种嵌套。脚本、事件和全局变量以零件为属主。
- 零件通过 GUID 引用代码仓库脚本。内联脚本可导出到代码仓库，内联 Canvas 可提取为独立 `.canvas`。Canvas 的图片以 GUID 引用，调色板常量按名称引用。
- 零件 TS 视图使用可映射回 BeScript 的 TS 语法子集。地图与机械结构视图编辑载体和零件属性。独立 Canvas 的 TSX 视图使用原生节点及字段声明，保留布局的节点顺序和父子关系。
- 在文档中区分 BeScript Lint、TypeScript 编译诊断与游戏日志。各入口与路径见 [术语表](GLOSSARY.toml)。
