渐进迁移
========

.. decision:: 语言与视图合同迁移
   :id: b97dac77-ab12-4e39-891d-af2df8225e3a
   :status: active
   :implements: 1debd640-c6ca-44e1-828d-02fc324d74cc, 03dd7af4-46d2-4974-b1e4-7d503e6ffa23, 0215bfb7-af97-4651-b01b-c0d58b667b09, 50567d0f-ed9c-4c1b-9712-b55c26e084b5

   格式来源、转换分层和消费者身份由同一需求图追踪，避免双轨维护。完整保存旧合同并给出唯一有效解读。官方 Hjson、Chevrotain、TypeScript AST、Effect 和 LikeC4 继续承担各自职责。历史注释和路径仅说明原始语境，业务行为及其验证归所属能力域。

.. design:: 语言与视图来源、导航与追踪
   :id: d1d9a2e4-b398-4502-9b06-f8324961776a
   :status: active
   :implements: b97dac77-ab12-4e39-891d-af2df8225e3a

   四份原文按原字节移入 requirements/sources，Git blob 核对迁移前后相同；各 source 只有一个有效解读。LikeC4 的 specPath 和文件归属同步，RST 纳入唯一 toctree 和 needimport。此设计只负责来源、导航与追踪关系的迁移，不持有 Hjson、BeScript、Canvas 或分析业务对象的绑定；这些对象分别由所属能力域的实际设计承担。严格 Sphinx 构建、Git blob 比较、唯一解读及 index/HEAD 图检查验证迁移，不能代替格式转换、资源依赖、Scope 或分析行为验收。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 语言与视图原文迁移
        场景: 两棵 Git 树分别保留迁移前后路径的源文件
          当 将 Git 树中的需求原文从 "openspec/specs/hjson-format/spec.md" 迁到 "requirements/sources/hjson-format/spec.md"
          那么 迁移前后的 Git 树均交付原文，保留缩进及末尾空行

.. decision:: 工程与 Host 合同迁移
   :id: 0241619e-5503-4099-b30b-3456be382f40
   :status: active
   :implements: adbb836e-9731-4516-9e05-de7ba71ef61c, 3a56da01-d0fa-42ee-aa5b-f252e2f4664c, bc57958b-7569-4e20-8c0f-4560bc5eb0dc, f60b2116-3022-4848-9783-9f3b6709d2af

   以同一需求图追踪工程生命周期、文件与实体的控制权，明确旧配置的参考身份。完整保存旧合同并给出唯一有效解读，避免维护两套规范入口。现行 Host 由 NestJS 组合应用上下文，原生 Promise 和 AbortSignal 管理异步流程，递归 node:fs watch 交付文件通知，Effect 保留 Option、Result 与纯集合操作。文件、实体及参考配置的具体实现由各自能力域约束。旧锚点与路径属于来源，业务 TODO 和行为验证由所属能力域维护。

.. design:: 工程与 Host 来源、导航与追踪
   :id: ead1b3ba-acd4-4d46-9c60-b72e540bf8d6
   :status: active
   :implements: 0241619e-5503-4099-b30b-3456be382f40

   四份完整原文移入 requirements/sources 下各自唯一目录，Git blob 必须与迁移前一致；每份 source 对应唯一有效解读。LikeC4 的 specPath 和文件归属同步到新目录，架构仍只有原模型。此设计只负责来源、导航与追踪关系的迁移，不持有 Host、配置、文件、实体及其依赖业务对象的绑定；这些对象由相应能力域的实际设计承担。implements 保持分层，修改只触发直接关系检视。验收比较来源字节、检查唯一解读和受检 index/HEAD 的图；参考配置保持参考身份，业务 TODO 与实际行为分别由所属设计及实现验证记录。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工程与 Host 原文迁移
        场景: 迁移后未暂存的草稿不影响 Git 树中的原文
          当 将 Git 树中的需求原文从 "openspec/specs/workspace-files/spec.md" 迁到 "requirements/sources/workspace-files/spec.md"
          那么 迁移前后的 Git 树均交付原文，保留缩进及末尾空行

.. decision:: 开发基础统一迁移
   :id: d1a844b7-4ccd-4768-bacf-4bb6e6b2fb26
   :status: active
   :implements: cfac878d-3d45-4ec9-9f36-c801048a8d34, a801ae5d-c929-4c02-b8a8-ef0b17efdca7, ee53e7ee-b742-4cf6-888e-5241df5b2840, c4af0b45-2af8-4585-ac18-6bcfc697bca7, 3914e1f5-53f4-403e-b7c4-422b52a6a2ce, b7e4a1c9-2d63-4f18-8a75-6c0e9d3b5f24

   开发环境、CI、hooks、架构归属和验证共用 pnpm、uv、Sphinx-Needs 与 Git 原生入口。worktree 私有 SQLite 承载原生工具缺少的领取及事务协议，需求图和正式证明各沿用统一载体。

.. design:: 开发基础来源与验证入口
   :id: 9ff69cc3-830a-4517-a9db-ae9a137d4ab9
   :status: active
   :implements: d1a844b7-4ccd-4768-bacf-4bb6e6b2fb26

   requirements/bindings.json 关联四份完整来源，各能力域 specification.rst 保存其唯一解读，本文件保存迁移决策和设计。设计锚定根 CLI、hooks、CI 与架构中受支持的结构化对象，其他配置只提及；行为验证执行真实测试、严格构建和 Git tree 输入检查。每份来源先完成图检视，再删除对应旧规范。

   旧产品参考按工具链的参考区内容与冻结设计管理。主线移除参考区后，现役树由同一检查拒绝没有冻结声明的 ``legacy/`` 文件，补丁分支用于读取旧版格式和行为。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 开发基础原文迁移
        场景: 工具链来源的 Git 树交付原文
          当 将 Git 树中的需求原文从 "openspec/specs/toolchain/spec.md" 迁到 "requirements/sources/toolchain/spec.md"
          那么 迁移前后的 Git 树均交付原文，保留缩进及末尾空行

.. interpretation:: 先验收替代能力再移除旧逻辑
   :id: 0fc4f38b-f330-4c04-8bd2-ed320994276b
   :status: active
   :implements: 153c41b5-6127-4a42-91e0-5f3261d62a12

   替代系统须通过端到端验收，再移除旧逻辑。统一准备入口由安装生命周期和 Git hooks 使用，CI 复用同一入口以复现环境。迁移分批维持现行合同与原文的对应关系，具体顺序按能力及依赖确定。

.. decision:: 按依赖和能力划分迁移
   :id: 0fea1910-bd2c-402a-a056-66bbdc955aa4
   :status: active
   :implements: 0fc4f38b-f330-4c04-8bd2-ed320994276b

   已有 Git 分批交付、LikeC4 能力归属及 Sphinx-Needs 关系可表达迁移依赖。优先验收共享环境、统一入口和检视协议，再按能力域迁移逻辑合同、架构及实现验证。相比整体切换，分批保留未迁移的规范原文，使每批具备明确的验收范围。已替代的旧逻辑、门禁和归档可清除，Git 保留历史。

.. design:: 新版验收与环境入口
   :id: ab563261-5497-473c-a849-a51894e83794
   :status: active
   :implements: 0fea1910-bd2c-402a-a056-66bbdc955aa4

   根 mise 的 prepare 任务冻结安装 pnpm 依赖；pnpm 的 prepare 生命周期登记本仓库 Git 钩子。prepare:requirements 依赖 prepare，随后通过根脚本同步需求环境。Git 钩子复用 mise 的准备任务，在依赖就绪后启动需求检查。
   uv 使用官方源、项目默认 .venv、系统原生缓存及托管解释器目录，锁定解释器与完整依赖图；构建与独占输入集中到根 _build，需求图构建进入 _build/requirements/graph，不建立缓存 Junction 或根配置转发。
   验收覆盖冷启动、重复并发准备、Sphinx 严格构建、断链、重复有效解读、正文/关系/评分标准变化拒绝，以及达到阈值但低于满分的提醒。
   CLI 只转接成熟工具；警告仅呈现项目意见及配置，评分通过与新鲜度由项目 verdict 协议判断。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 新版验收的 Git 钩子入口
        场景: 连续准备不切换仓库的钩子入口
          当 对新的 Git 工作区连续执行两次安装生命周期
          那么 安装生命周期成功并保留唯一的仓库钩子入口

后续阶段验收
------------

.. implementation:: 工程与语言合同追踪载体
   :id: 663ae9e2-7e8b-4c32-bcc7-07b6614cf82a
   :status: active
   :implements: ead1b3ba-acd4-4d46-9c60-b72e540bf8d6, d1d9a2e4-b398-4502-9b06-f8324961776a

   requirements/sources 中保存 host-configuration、toolkit-runtime、workspace-files、file-entities、hjson-format、bescript-format、canvas-conversion 和 analysis 的完整原文。bindings.json 的 source 节点读取这些文件，各域 RST 保存唯一有效解读及业务决策、设计，index.rst 统一导航与导入，LikeC4 的 specPath 指向对应来源。迁移设计不持有业务实现对象，业务绑定由各域设计承担。

.. verification:: 追踪载体完整性验证
   :id: a84de9aa-3d0f-49cf-903d-b9fc11167bc7
   :status: active
   :implements: 663ae9e2-7e8b-4c32-bcc7-07b6614cf82a

   Git blob 比较核对来源字节，requirements check 校验唯一有效解读及关系类型，严格 Sphinx 构图拒绝重复身份和悬空引用，requirements verify index 与 verify HEAD 分别核对暂存及提交输入。此验证只检查迁移载体与关系完整性，业务转换、Host 和实体行为由所属实现验证承担。

基础替换验收必须同时覆盖真实 TS/LikeC4 结构化对象的必要片段、原子领取、令牌消费、整批失败、锁争用、恢复发布、覆盖漏项、独立 index/HEAD、变化诊断与 Git 有限继承；原生结构或评分通过不能替代这些协议验收。旧意见缺少新版领取证明时保持待审，须逐项重新领取和检视。
后续每批：逻辑合同与实现、测试及架构闭环，删除已替代规范，未迁移内容不重写。

操作入口
--------

本地使用根清单指定的 Node.js 版本及 Git。尚无 pnpm 时先 ``corepack enable``，之后只使用根 pnpm scripts。首次安装执行 ``pnpm install --frozen-lockfile``。
pnpm prepare 设置 ``core.hooksPath=tools/git-hooks`` 并准备需求环境。checkout、merge、rebase、rewrite 的 hooks 在 PATH 无 pnpm 时用 Node Corepack 执行同一冻结安装。
CPython 3.13.12、Sphinx 9.1.0、Sphinx-Needs 9.0.0 与全部传递依赖由 uv 管理，项目环境位于 ``requirements/.venv``，缓存和托管解释器使用 uv 的系统原生位置；需求图只写入 ``_build/requirements/graph``。

``pnpm requirements:check`` 检查关系 schema 与工作流配置。
``pnpm requirements:build`` 严格构建文档；并行构建使用 ``pnpm requirements build <独占分组名>``。
显式重新读取构建环境使用 ``pnpm requirements build <分组名> --fresh-env``，转交 Sphinx 原生 ``-E``；默认仍使用原生增量环境。
``pnpm requirements:context --id <UUID>`` 输出自身及直接上游全文，每条依据关系由下游负责检视。
``pnpm requirements review audit --id <UUID>`` 原子提供 documents 作者全文表、projections 受审设计自身投影、通过 UUID 引用正文的 reviews.context、完整评分标准、verdict_schema 和一次性 ticket。批量领取共享正文、投影与标准，body_tokens 包含去重后的正文及本批自身投影；仅作为上游出现的设计不输出投影。
``pnpm requirements:verify`` 对需求原文、解读、决策、设计、实现及验证执行逐项欠账棘轮；自身正文、前向依据关系及标准未变的既有欠账仅警告，新增欠账及已清偿义务回归失败，自身正文或前向依据变化必须消除该条目的全部欠账。直接上游正文变化使证明过期，已有待检视义务继续警告，已清偿义务回归阻断。下游变化不使上游证明过期，结构缺口仍独立检查。仅补证明且自身正文和前向依据未变时允许部分还债。``pnpm requirements debt status`` 定位存量、阻断原因与已清偿条目，``pnpm requirements verify --strict`` 执行全量严格诊断。基线直接从 HEAD 计算，无 HEAD 时历史欠账为空，不要求初始化或更新独立账本。
``pnpm requirements verify index`` 检查暂存终态，``pnpm requirements:verify:head`` 检查已提交终态；两者独立读取各自 tree 的全部输入，执行期间所选 tree 变化失败。
``pnpm requirements:diff`` 使用标准 Git 输出需求目录的原文差异，``--staged`` 可检查暂存输入。
``pnpm requirements:impact --id <UUID>`` 使用项目多跳影响分析。
差异入口直接使用 Git，影响入口直接使用项目 impact。

原生 ``implements`` 表达下游对上游的依据关系，条目类型区分原文、解读、决策、设计、实现和验证。
同一关系字段使项目全文上下文与检视指纹覆盖每个环节，无需第二个图解析器或摘要算法。
