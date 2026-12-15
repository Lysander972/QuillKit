仓库布局
========================================

.. interpretation:: 参考区首次引入基线
   :id: 3914e1f5-53f4-403e-b7c4-422b52a6a2ce
   :status: active
   :implements: 6f164446-12cf-4b65-9c34-4f5488f700af

   从参考区首次进入仓库的时点读取原文。首个提交已包含参考区时，该提交就是基线；后续才引入时，以首次引入的提交建立同样的冻结约束。基线由当前仓库历史确定。

   结论是冻结基线取参考区在当前仓库首次出现的节点，不能要求此前不存在的节点已经含有该目录，也不能把后续重新引入当作新的首次出现。Git 历史遍历、模型登记和门禁比较方式由决策与设计确定。

.. interpretation:: 仓库分区与统一依赖配置
   :id: cfac878d-3d45-4ec9-9f36-c801048a8d34
   :status: active
   :implements: 7f93e2da-ea20-45f0-91c5-d30392835bd7

   1. [Toolkit 仓库] 按能力分区，资源、命名、测试归属、冻结参考、子模块和依赖方向遵循所属领域合同。文件白名单由 [LikeC4] 定义。
   2. Node 工作区统一使用根 pnpm-lock.yaml 与 tsconfig.json，各成员声明自身直接依赖。
   3. [需求图] 工具环境由 requirements/uv.lock 锁定，经根 prepare 安装。需求平台的配置与正文集中在 requirements。
   4. 原子写入测试随对应能力维护，已移除的 SQLite 发布实现及其回归随生命周期退出。
   5. 文档区分 [Toolkit 仓库]、[运行时工作区] 和 [测试夹具]，并采用根术语表的名称。

.. interpretation:: 包依赖和安装目录都保持单向
   :id: f72d5e9a-7637-4ad8-bfc7-23d6712b8c8e
   :status: active
   :implements: e280b883-0978-4855-8acd-e5b22fcc33e5

   包声明决定 pnpm 链接方向，包根的物理位置决定目录包含方向。报告中的 MCP 经链接回到 Host，再经普通子目录回到自身，即使包声明只有 MCP 指向 Host，磁盘遍历仍成环。「比如」表明 MCP 是复现案例，因此检查覆盖整个 workspace。机制须在常规检查和 CI 拒绝将来新增的环，既包括包依赖环，也包括和目录包含关系组合后形成的环。包根布局和执行方案由下游设计确定。

.. decision:: 依赖 Host 的独立包置于 Host 目录外
   :id: 532d3317-14b2-466b-a510-43fb9f11275d
   :status: active
   :implements: f72d5e9a-7637-4ad8-bfc7-23d6712b8c8e, cfac878d-3d45-4ec9-9f36-c801048a8d34

   MCP 协议接入和 Pi 扩展依赖 Host 的公开合同，把它们移到 Host 同级可保留两个独立包并解除现有的目录环。常规检查沿用现有 workspace 门禁和 pnpm 的项目列表。源码依赖检查覆盖实际 import，无法判断目录包含边。pnpm 的列表提供解析后的工作区包边，Graphlib 已用于项目中的图分析并提供循环检测。本项目只组合 pnpm 的依赖边和包目录包含边，不自研依赖解析和图算法。这样合法的单向嵌套包仍可保留。

.. design:: 工作区链接和包目录边界
   :id: 0ae3d4a0-a59a-4f52-9421-69a74fda7a82
   :status: active
   :implements: 532d3317-14b2-466b-a510-43fb9f11275d

   依赖 Host 的 MCP 和 Pi 扩展各有与 Host 同级的包根。包消费经包名公开入口，直接依赖由消费者声明。LikeC4 登记实际包路径和跨组件依赖，编译、Lint、Knip 和 CI 覆盖变更后的包根。

   工作区检查通过 pnpm 的锁文件列表取得全部成员及解析后的直接链接，复用同一成员清单校验游离包。对图中每个包根加入指向其链接目标和其内含成员的有向边。Graphlib 报告参与循环的包集合，检查输出每组中实际构成循环的边、路径和边类型，并返回失败。锁文件检查不递归进入 node_modules。检查由现有 check:workspace、通用检查、提交门禁与 CI 共用。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工作区包的链接和目录边界
        场景: 同级包可以单向依赖 Host
          当 检查位于 "packages/mcp" 并依赖 Host 的工作区包
          那么 治理门禁通过

        场景: 子包链接回 Host 会形成目录环
          当 检查位于 "packages/host/mcp" 并依赖 Host 的工作区包
          那么 治理门禁仅报告 "工作区包循环依赖: packages/host --目录包含--> packages/host/mcp；packages/host/mcp --pnpm 链接--> packages/host"

.. implementation:: MCP 和 Pi 扩展使用独立同级根目录
   :id: b4550f59-03e9-4b0d-b431-6786fe5b6531
   :status: active
   :implements: 0ae3d4a0-a59a-4f52-9421-69a74fda7a82

   pnpm 工作区将 MCP 和 Pi 扩展登记在 src 下，MCP 清单声明直接消费的 project-model。编译、格式和 Lint 覆盖 src，Knip 按两个包根发现入口，CI 在 src 下任意产品模块变动时触发。CheckWorkspaceHygiene 使用 pnpm 列出根锁文件中解析的工作区依赖，根据包根相对路径添加目录包含边，并通过 Graphlib 输出循环诊断。原有仓库检查入口共用该实现。

.. verification:: 验证工作区声明和实际安装后的目录环
   :id: 5847b8ef-f98c-4f73-92c4-5de2bc6bcfdc
   :status: active
   :implements: b4550f59-03e9-4b0d-b431-6786fe5b6531

   使用 pnpm install --frozen-lockfile 重建链接，逐包核对 realpath 指向声明的包根，运行 check:workspace 接受现行布局。回归测试由真实 pnpm 解析隔离工作区，断言两个同级包互依赖、子包链接回父包、子包经另一个包链接回父包都报告对应的路径和边类型，同时接收单向嵌套和名称包含共同前缀的包。根测试入口执行 MCP 调用和补丁匹配、Pi 扩展注册及 CI 触发范围回归。

.. interpretation:: 安装目录限于仓库根和登记包根
   :id: a91e3c04-2f5b-4c88-b6d1-7e4a09c2f8d3
   :status: active
   :implements: 4f7c1a2e-8b93-4d6a-9e21-c5f0a8b3d147

   从安装产物落点和链接重复出发。用户要求依赖不要在源码树里到处分裂，也不要保留多余链接。包声明仍由各成员清单负责，安装目录则只能出现在仓库根和 pnpm 工作区列出的包根。源码子目录中的 ``node_modules`` 不论是否被 Git 忽略，都视为违规残留。如何提升由决策选用 pnpm 原生命令，不在解读中指定链接器名称。

.. decision:: 使用 pnpm 官方 hoisted 布局并扫描磁盘残留
   :id: 6b2d9e71-0c4a-4f13-a8e5-1d7c6b3f902e
   :status: active
   :implements: a91e3c04-2f5b-4c88-b6d1-7e4a09c2f8d3, cfac878d-3d45-4ec9-9f36-c801048a8d34

   已有根 ``pnpm-workspace.yaml``、唯一锁文件和 CheckWorkspaceHygiene。pnpm 的 ``nodeLinker: hoisted`` 把依赖提升到仓库根的官方 ``node_modules``；``dedupeDirectDeps`` 避免根已经声明的直接依赖在成员包再链一份。isolated 默认会在每个包根和历史子目录留下重复链接，不符合本次落点要求。不引入第二套安装器，也不用 overrides 去压传递依赖版本。磁盘扫描复用现有工作区成员列表，只检查目录名，不跟随链接、不进入 ``node_modules``。

.. design:: 官方提升布局与包根以外安装目录拒绝
   :id: d0e5a817-3b9c-4e2f-91a6-48c7d2e0fb15
   :status: active
   :implements: 6b2d9e71-0c4a-4f13-a8e5-1d7c6b3f902e

   根 ``pnpm-workspace.yaml`` 声明 ``nodeLinker: hoisted`` 与 ``dedupeDirectDeps: true``。配置门禁读取同一文件，上述两项缺失或改值即失败。工作区检查用 pnpm 列出的包根生成允许的安装目录：仓库根 ``node_modules`` 以及每个登记包根下的 ``node_modules``。从仓库根遍历普通目录，跳过 ``.git``、``_build``、``.venv``、``.gitnexus`` 和 ``docs/reference``，遇到 ``node_modules`` 只核对其相对路径是否在允许集合中，不进入该目录，也不跟随符号链接。发行包在 ``_build`` 内自备运行时模块，不参与此扫描。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 依赖安装不在源码子目录复制链接

        场景: 非包根出现 node_modules 则检查失败
          当 在未登记的源码子目录建立 node_modules
          那么 工作区检查拒绝该安装目录

        场景: 仅仓库根与登记包根的 node_modules 通过
          当 只在仓库根和已登记包根建立 node_modules
          那么 工作区检查接受这些安装目录

.. implementation:: 配置声明 hoisted 并由工作区检查扫描安装目录
   :id: 1c8f4b26-7a5e-4d90-b3c1-e62f09a7d584
   :status: active
   :implements: d0e5a817-3b9c-4e2f-91a6-48c7d2e0fb15

   ``pnpm-workspace.yaml`` 写入 ``nodeLinker: hoisted`` 和 ``dedupeDirectDeps: true``。CheckConfiguration.toolchain 校验这两项。CheckWorkspaceHygiene.extraInstallDirectories 按工作区成员包根扫描磁盘，把包根以外的 ``node_modules`` 记为诊断。CommitCheck 继续调用同一工作区检查。

.. verification:: 配置门禁与磁盘安装目录行为
   :id: 9e3a70c5-1d48-4b6f-8a2c-5f17e9d0b3a6
   :status: active
   :implements: 1c8f4b26-7a5e-4d90-b3c1-e62f09a7d584

   configuration_rules.test.ts 在真实配置检查中把 ``nodeLinker`` 改成 isolated 必须失败。workspace_hygiene_rules.test.ts 在临时目录分别建立包根 ``node_modules`` 和源码子目录 ``node_modules``，断言只有后者被拒绝。正式 ``check:workspace`` 在当前工作树复扫，源码子目录不得再有安装目录。

