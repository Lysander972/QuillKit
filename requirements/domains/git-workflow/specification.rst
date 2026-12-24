Git 协作
========================================

.. source:: CI 全量变异原文
   :id: 27d7ec02-d0dd-4bc0-8843-d77f296ebdd0
   :status: active

   1. CI 执行常规检查及行为测试，全量变异保留为本地显式入口。

.. interpretation:: CI 不执行全量变异
   :id: b8c6e8a2-e433-4773-bb92-760e4dbf05f4
   :status: active
   :implements: 27d7ec02-d0dd-4bc0-8843-d77f296ebdd0

   出发点是用户要求永久移除进入 CI 的全量变异。从实际执行边界看，触发方式和执行地点不会改变同一项 CI 检查的职责，因此自动工作流、手动 CI 工作流和本地同等 CI 入口均不执行全量变异。独立本地变异测量仍可用于专项验证，保留哪些 CI 测试和覆盖率检查由决策说明。

.. source:: 默认 CI 跳过耗时专项测试
   :id: daacabc0-fafd-40a4-a1b0-df2970a2c5f8
   :status: active

   1. CI 测试按执行开销分组。
   2. 默认 CI 省略频繁操作 Git 的 CLI 集成测试及 Canvas 渲染专项测试，降低运行超时。

.. interpretation:: 缩减默认测试集合以降低超时
   :id: fc20c546-2cab-4ded-86ce-f8ef845914f2
   :status: active
   :implements: daacabc0-fafd-40a4-a1b0-df2970a2c5f8

   执行开销集中在带真实 Git 与需求图的 CLI 回归、Canvas 原生渲染和浏览器对照。默认 CI 保留其余回归，耗时专项仍能独立验证。绝对耗时阈值还会受并行负载影响，因此 Host 性能场景单独选组，避免与常规回归争用运行预算。常规静态检查、发布验证及审计协议继续适用。

.. decision:: 默认 CI 与全量覆盖率分开执行
   :id: 3a196301-81cf-4f7d-bc4c-78e0fff638a9
   :status: active
   :implements: b8c6e8a2-e433-4773-bb92-760e4dbf05f4, fc20c546-2cab-4ded-86ce-f8ef845914f2

   复用 Vitest 原生项目选择分开执行默认回归、CLI 集成、Canvas 渲染和 Host 性能套件。绝对耗时阈值在并行负载下不稳定，性能套件单独选组以隔离默认回归负载。部分套件采集的覆盖率与已提交的全量基线不可比，故把全量覆盖率采集与棘轮一起放入手动工作流，保留 V8 和现有模块基线。

.. design:: CI 测试执行边界
   :id: c6e8bca4-c197-4ee6-8628-4d7329b95845
   :status: active
   :implements: 3a196301-81cf-4f7d-bc4c-78e0fff638a9

   默认 CI 只运行 ``regression``，保留通用检查和集成回归。真实 Git 或需求图的 CLI 集成文件进入 ``cli-integration``。Canvas 渲染测试目录、PNG 导出、Host 预览和旧版派生视图渲染对照进入 ``canvas-render``。绝对耗时性能场景进入 ``host-performance``，不与默认回归争用运行资源。默认任务无需安装 Chromium。手动工作流可分别运行 CLI 集成、Canvas 渲染、Host 性能专项或全量覆盖率，仅 Canvas 专项和全量覆盖率准备 Chromium。

   本地 ``pnpm test`` 和 ``pnpm test:coverage`` 运行所有项目，专项通过 ``pnpm test --project=项目名`` 执行。手动全量覆盖率采集后，对受检提交的模块基线比较 lines、statements、functions 和 branches，下降或缺少应测文件和模块时失败。全量变异保留本地入口。

   PR 的 tools 作业通过 check:ci 对合并树执行一次 verify HEAD --base，保持基线比较。独立 audit 作业针对 PR 提交树，主分支推送由该作业验证当前提交。audit 的 verify 同时承担需求配置、结构和 BDD 检查。工作区的 pnpm check 继续验证工作树。
   CI 的需求检查使用根锁文件指定的独立 TypeScript 追踪包。本地阅读使用 pnpm requirements:build 生成 HTML。

   .. code-block:: gherkin

      # language: zh-CN
      功能: CI 覆盖率棘轮
        场景: 分类覆盖率持平且本次没有全量变异结果
          当 CI 比较模块 "app.code" 的分支覆盖率 80 与基线 80
          那么 治理门禁通过

        场景: 单个覆盖率维度下降
          当 CI 比较模块 "app.code" 的分支覆盖率 79 与基线 80
          那么 治理门禁仅报告 "app.code: branches 79 < 80"

.. implementation:: CI 覆盖率执行入口
   :id: 017b4a71-be75-4850-879e-1661cfacfc2f
   :status: active
   :implements: c6e8bca4-c197-4ee6-8628-4d7329b95845

   ci.yml 和本地 check:ci:local 选择相同的 regression 项目。extended-tests.yml 通过手动输入选组运行 CLI 集成、Canvas 渲染、Host 性能或全量覆盖率。只有 Canvas 渲染与全量覆盖率选组安装 Chromium。全量覆盖率成功后执行 check:metrics coverage，并复用 TestMetrics 的报告校验、模块计数和基线读取。

.. verification:: CI 工作流执行验证
   :id: d4aa4bc7-d40f-4498-bf6b-a7d1d225c856
   :status: active
   :implements: 017b4a71-be75-4850-879e-1661cfacfc2f

   workflow_rules.test.ts 通过 GitHub 官方解析器检查默认回归项目、专项选组、浏览器准备条件、覆盖率采集和比较的顺序、事件条件与发布依赖。test_metrics.test.ts 在隔离 Git 工程中移除变异报告，验证覆盖率维度持平通过、相对已提交基线下降失败、比较过程保持基线字节不变。设计中的场景调用 TestMetrics 的真实比较入口，断言持平无诊断和单项下降的完整诊断。

.. interpretation:: git-workflow 迁移解读
   :id: ee53e7ee-b742-4cf6-888e-5241df5b2840
   :status: active
   :implements: e535d144-f2a6-419e-9d45-af4365550334

   出发点是协作入口、CI 事件与审计就绪、Runner 并发及写操作边界各有独立职责。从 Git 原生生命周期和事件语义推导：代码更新须验证对应 HEAD，标签变化不替代代码执行；无关事件应短路，发布消费本次成功结果，远端写操作分别遵守用户授权，合并由用户执行。

   结论是保留四项原文中的触发、比较、就绪及授权合同。旧 SQLite 的存储与传输形态由现行需求图审计协议替代，不能因更换载体遗漏输入隔离、意见有效性或实际 CI 验证；具体工作流装配与事件边界选择由决策说明，未执行的远端运行不能登记为通过。

