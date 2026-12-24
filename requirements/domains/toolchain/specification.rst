开发基础合同
============

.. interpretation:: 用同一依赖图复算现行分层与候选的差距
   :id: 3d37eca4-235b-4e78-9fb3-3f35501d22ae
   :status: active
   :implements: a9b3a43f-e11a-4031-845a-c8110707cbb3

   仓库 CLI 从实际依赖与 LikeC4 层级建立模型，用可复现的求解器生成候选，并同时计算现行和候选结构的量化分数。分差越过明确上限时，正式静态检查报错并给出更优的分组和各项指标。比较范围为 Toolkit，业务契约与生命周期由 LikeC4 说明。

.. decision:: 有向 Louvain 提议分组并按软件模块化指标复评
   :id: 981366f5-6239-472e-b204-bdbd1f13be9d
   :status: active
   :implements: 3d37eca4-235b-4e78-9fb3-3f35501d22ae

   复用日常门禁已有的 LikeC4 和 dependency-cruiser 数据，以文件级真实依赖计权。Sonargraph 与 Infomap 支持探索，常规门禁使用随锁文件准备的 Graphology 有向 Louvain，按确定性顺序采样多个分辨率。用 Bunch TurboMQ 的均值、Jain 均衡指数和双向耦合共同排序；只优化切边或模块度会遗漏规模及依赖集中度。保持现有源码组件为迁移单元，按原门禁拒绝成环及超预算的候选。

.. design:: Toolkit 分组评分与候选分差门禁
   :id: e738c9bd-27c2-4e50-88fb-b7016cec6046
   :status: active
   :implements: 981366f5-6239-472e-b204-bdbd1f13be9d

   比较 Toolkit 内每个至少有两个直属源码分支的父模块。以其下已有源码组件为顶点、范围内不同有向文件对数量为权重。现行直属分支、扁平投影和 Louvain 多分辨率划分共享该输入。候选保持组件完整，单成员组直接归父级，多成员组归入同一直属分支；同成员划分去重，单组整体合并排除。每次独立替换一个父模块的分组，对完整层级施加现有的宽度、深度、扇入、扇出和无环约束。

   每个直属分组以内部文件依赖数 I、外部传入与传出文件依赖数 A 和 E 计算 Bunch TurboMQ 项 2I/(2I+A+E)。无边分组贡献零，全部分组取均值。以分组文件数 S 计算 Jain 均衡指数 (ΣS)²/(kΣS²)。扇入、扇出各按同层不同相邻分组计数，除以对应全仓预算后取均方根，以 1 减去截到 1 的结果。四项等权，每项至多 25 分。算分中的外部边指当前父模块内的跨组边，完整架构仍参与候选可行性校验。

   正式入口默认求解并执行分差门禁。现状和已搜索的可行候选共同参与比较，分差严格大于 5 分返回失败。5 分和等权是项目治理参数。公式依据见 Bunch 论文（DOI 10.1109/TSE.2006.31）、Jain 均衡指数（arXiv:cs/9809099）和有向 Louvain（HAL 01231784）。使用 node tools/workspace.mjs exec -- pnpm check:architecture --solve 读取当前和最佳分组、各项分数、候选数和被拒原因的 JSON。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 架构分组评分的静态门禁
        场景: 评分门禁拒绝明显失衡的现行分组
          当 正式架构门禁对同一真实依赖分别检查扁平分组和两组内聚划分
          那么 扁平结构因候选分差失败，内聚划分通过

.. implementation:: 在正式架构检查中共享求解与报告
   :id: f88bdf0f-8bfe-4df5-bf2d-a6272e1b64eb
   :status: active
   :implements: e738c9bd-27c2-4e50-88fb-b7016cec6046

   ArchitectureSolver 读取现有架构检查归属和文件对。CheckArchitecture 用同一组全局层级约束验证候选并将分差送入正式失败结果。根命令使用锁定的 Graphology 和 Louvain 依赖。

.. verification:: 真实导入证明分差门禁可阻断和通过
   :id: 38543822-4671-4272-9988-9b320195b0f3
   :status: active
   :implements: f88bdf0f-8bfe-4df5-bf2d-a6272e1b64eb

   两份 LikeC4 模型使用完全相同的 TypeScript 文件和有向导入。正式架构检查在扁平分组返回失败，按两个内聚分支归并后返回成功。

.. interpretation:: 架构约束以减少混乱接线为验收目标
   :id: 2af08e78-86a3-4fa6-8ec9-d6f0f829ef47
   :status: active
   :implements: c5df261b-a5c7-4823-a672-d204b81da6b9

   用户要求架构图约束分层、模块与分组，减少混乱接线，使职责与边界可解释。“还能同步”指现状登记仍能与实际引用对齐，但对齐本身不能区分合法接线和旁路。沿依赖方向、公开入口与控制权检查：同一能力由一个模块拥有；调用方通过公开入口取得所需能力；层间引用不能绕过公开入口、另建执行链或复刻已有业务规则。引用关系登记不能作为越界豁免。测试不得复制架构图或用源码、配置的文字存在性充当证据；当前已知越界应在真实输入上产生失败。

   即使每条边单独合法，一个组件依赖太多其他组件仍会让职责和变更影响难以判断。组件间依赖边数须有上限；超限时据实际调用职责检视组件是否应进一步细分、内部是否应划分模块。拆分应理清接口与控制权；仅移动文件或让原有依赖经过一个转发层不能消除耦合。

   扇入反映变更波及的调用方，扇出反映组件自身要协调的外部依赖。共同比较两个方向、真实层级的宽度与深度、域内依赖集中程度，并用职责、生命周期及公开契约检视候选边界。

   静态旁路以架构检查退出 1 和失败导入的来源、实际目标及规则名为验收结果。同一组件边上的公开入口通过，直接引用内部文件失败；执行期旁路由编辑提交的真实结果验证。

.. decision:: 复用正式依赖检查并以公开能力验证旁路
   :id: 8ba7f573-430d-4310-bb50-772376f8735c
   :status: active
   :implements: 2af08e78-86a3-4fa6-8ec9-d6f0f829ef47

   已有 LikeC4 文件归属和 dependency-cruiser 解析结果、TypeScript 接口以及真实工作区测试。单独维护测试边表会产生两份规则，逐个封禁方法名会随内部改名失效。选择在正式架构检查入口复用同一份模型和真实依赖解析，以模块接口收窄能力，并用真实业务结果检查合法依赖下仍可发生的越权。已知旁路以可复现的失败约束修复，拒绝把当前越界登记成目标架构或把失败改成预期通过。

   边数复用正式检查已解析的直接依赖与 LikeC4 层级，避免按 import 语句计数而把模块内部重排当成耦合变化。采用按职责划分的组件边数预算，由正式检查在实际依赖超过上限时阻断；预算以组件职责和必要依赖为依据，不以现有最大边数倒推。

   结构恢复以 Sonargraph 文件依赖导出作为输入，使用 Infomap 比较层级候选，并比较候选划分的扇入、扇出、规模分布和域内有向边占比。导入是结构内聚度的代理信号，领域职责和生命周期仍由架构契约确定。日常门禁复用已锁定的 dependency-cruiser 与 Graphlib，从同一批解析结果获取真实导入。

.. design:: 用真实依赖与公开接口判定越界
   :id: 54dcf5c9-99dc-43a2-b16c-37f6d9e7c2fe
   :status: active
   :implements: 8ba7f573-430d-4310-bb50-772376f8735c

   正式静态检查使用聚合 LikeC4 的模块归属和源码解析后的依赖，检查层间方向、模块之间的环及跨模块公开入口。使用实际依赖目标判断相对路径、别名和转导出的越界；文件之间无环也不能放过归并后有环的模块。方向、入口和控制权规则独立于当前接线，登记依赖边不豁免越界。已有公开导出应直接复用。写入与执行链的控制权由模块接口收窄，禁止复刻第二份架构、添加对应的测试白名单或按字符串匹配架构实现。

   在对应架构层级将真实直接依赖归并为有向边，同一来源与目标只计一次。每个组件的对外直接依赖数使用 LikeC4 自检根声明的统一上限；恰好达到上限通过，超出时正式检查失败并列出组件、实测值、上限与目标依赖。明确归类为测试的模块边仍接受依赖对齐检查，与产品和工具的组件边数分开。用同一依赖结果保留组件内部的模块边，定位哪些职责混在一起；组件拆成内部模块后，外层组件仍按其整体对外依赖计数。验收经真实依赖解析核对重复引用不增边、增加独立目标使预算从上限内进入超限，以及内部拆分不改变外部边数。

   在层级深度不齐时，较浅的源码组件在后续投影中以同一组件参与计数。自检根同时声明扇入、直属分支数和深度预算。零扇出的依赖终点仍报告扇入，扇入预算约束同时拥有外部依赖的组件。直属宽度按含受检源码的实际父子分支计算。正式架构入口加 ``--metrics`` 输出扇入扇出明细，以及按不同文件对计数的模块内部和对外依赖边。模块有出边时，内部边占这两项合计的比例用于比较候选内聚度。

   业务验证经真实公开入口观察结果。编辑服务直达实体提交时，同一提交前校验仍须生效；缺失 Canvas 素材必须拒绝并保留工程原字节，有效编辑须实际写入。该行为适用于所有调用方，不由某个外层调用路径补做。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 跨组件公开入口
        场景: 同一合法组件边仍拒绝经别名访问内部实现
          当 架构门禁依次检查导向库公开文件和库内部文件的真实别名导入
          那么 通过公开文件的架构检查返回 0，访问内部文件返回 1

        场景: 同一源码受扇入和真实架构宽度约束
          当 对同一组真实导入分别使用合格与超限的分层预算
          那么 合格结构通过，扇入、直属分支或深度超限均失败

.. implementation:: 编辑提交边界的可执行验收
   :id: 7e7d4fef-d843-48f1-9a1a-a2041e46c047
   :status: active
   :implements: 54dcf5c9-99dc-43a2-b16c-37f6d9e7c2fe

   编辑服务提交时使用组合根注入的固定 Canvas 渲染能力，校验变更的独立及内联 Canvas，并将实际素材读取基准纳入实体提交。候选只向调用方公开基准与诊断，原始变更由编辑服务持有。预览来自同次校验；Host 从提交结果取得预览。使用正式工作区装配与实际工程文件验证这条路径。

.. interpretation:: 架构图从运行入口解释模块和契约
   :id: ab8e635d-c873-4d85-8868-b1b0cc3f1f6c
   :status: active
   :implements: fe93d995-5d1a-4ca6-a37c-cbe58f85a5d4

   文件归属和依赖对齐解决保鲜与分裂。理解系统还需要入口、职责、运行边界、状态所有者和输入输出。从首个可见视图出发，读者应能沿运行路径定位到模块、源码目录和跨边界声明，并判断资源何时建立和释放。将视图间的连通性与实际呈现的交互纳入静态验收，复用成熟建模工具的计算结果。采用哪些视图与导航节点由设计确定。

   同一文件和名称可以指向不同种类的声明。架构引用需要同时表明声明种类和访问边界。工作区用端口表达调用方所见的能力，用实现名区分应用编排和展示转换。命名约束只覆盖承担这些角色的边界，数据结构和内部计算沿用业务词汇。展示按阅读任务分层，在既有视图中区分外部入口、组织用例的服务和持有状态的组件。

.. decision:: 复用 LikeC4 计算模型和原生视图
   :id: db88f266-5d21-45d4-a966-d00f65db051b
   :status: active
   :implements: ab8e635d-c873-4d85-8868-b1b0cc3f1f6c

   现有 LikeC4 已提供静态视图、动态视图、原生跳转和发布站，架构工具已持有同一个计算模型。新增独立图文件格式或从导入图生成首页都会增加维护来源，后者也无法推断资源所有权。沿用原生视图表达交互，以已有源码归属和符号绑定定位声明，项目门禁检查 LikeC4 计算后的边和跳转。

   采用 C4 架构展示技能中按抽象层聚焦、沿有向关系阅读的原则，用原生布局和节点样式呈现。复用 TypeScript 声明索引保留节点和修饰符。统一给类加后缀会混淆业务值和服务，因此仅给已有成对端口的工作区实现登记角色，按所属层、同名端口和显式实现关系检查。

.. design:: 架构首页进入组件和业务时序
   :id: 2722c50e-ca01-4109-a2f3-48801463ce68
   :status: active
   :implements: db88f266-5d21-45d4-a966-d00f65db051b

   首页展示用户入口、运行模块、工程文件和实际交互。组件视图复用节点的职责、源码归属和源码绑定。时序按实际参与者呈现请求、重要结果、状态所有权和释放。跨边界字段全集由关联源码声明定义。标有 ``#onboarding`` 的视图必须从同样标记的首页通过节点或边跳转到达，并呈现跨节点交互。检查以 LikeC4 计算结果为准并报告失败的视图 ID。

   模块导航按源码目录展开，静态与时序视图使用同一组架构元素及关系。每个声明 ``src/`` 下 ``sourcePath`` 的模块必须出现在从首页可达的视图中。声明文件位于 ``tools/architecture/`` 下与该源码目录同构的位置。目录检查使用 LikeC4 解析结果，导航检查使用计算模型。正式门禁同时核对架构文件归属、真实源码依赖、生命周期及代码声明引用。

   首页沿请求方向横排，模块依赖和运行分层纵排，区分入口、交付、状态和支撑。源码引用按导出类、导出接口、接口签名和类方法分类。类方法再区分公开与私有、静态与实例。限定名对应的每个声明都必须属于登记类别。哈希站点只登记执行计算的方法。

   [运行时工作区] 的应用服务以 applicationServices 登记，展示适配器以 presentationAdapters 登记。实现类分别以 Service、Adapter 结尾，所属模块的 domainLayer 分别为 application、presentation。实现必须显式实现同文件导出的同词干 Port 接口。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 架构首页进入业务时序
        场景: 正式架构模型通过入门视图检查
          当 正式架构入口载入当前仓库模型
          那么 架构文件和入门视图检查通过

        场景: 工作区端口和实现按领域层对齐
          当 架构门禁检查同名端口的服务、错层适配器、错名实现和未实现端口的类
          那么 只有应用层的同名服务通过端口检查

        场景: 源码模块的架构声明应当能按目录和导航找到
          当 分别对齐、移走及隐藏一个源码模块的架构声明，再去掉首页标记
          那么 对齐时通过，目录漂移、导航遗漏和去掉首页标记均被拒绝

.. implementation:: 在共享架构模型校验入门路径
   :id: 9ae56228-5653-4939-8e24-166af13866d8
   :status: active
   :implements: 2722c50e-ca01-4109-a2f3-48801463ce68

   首页连到模块总览、工作区与 Canvas 组件图和编辑提交时序。ArchitectureRules 从同一次 LikeC4 计算读取跳转及模块在视图中的实际可见性。ArchitectureFiles 从同一次解析的源码目录声明验证 C4 文件位置。ArchitectureRules 从分类字段取得相对路径和选择器，ArchitectureFiles.codeReferences 使用 TypeScriptSource 的声明节点核对种类、修饰符、所属层和端口。工作区的用例编排集中在应用服务，TS 和 TSX 视图转换由展示适配器实现。

.. verification:: 真实模型拒绝失联和无交互的入门视图
   :id: c0b71ddd-8579-4616-8a1b-8ddcf969bba7
   :status: active
   :implements: 9ae56228-5653-4939-8e24-166af13866d8

   架构视图回归通过同一解析入口验证导航与交互，断开跳转、移除跨节点交互和隐藏源码模块分别报错。移动模块的 C4 文件而保持源码归属不变时，正式文件检查拒绝目录漂移。架构文件测试把同名声明替换为其他种类或修改静态性、可见性，核对具体类别诊断。工作区端口场景核对错层、错名和缺失实现关系逐一失败。预览站使用通过检查的仓库模型构建。

.. verification:: 直接提交无法绕过 Canvas 素材校验
   :id: f93d42cb-5aac-40e8-a2fe-39c3ed1fc57a
   :status: active
   :implements: 7e7d4fef-d843-48f1-9a1a-a2041e46c047, 73e1e850-a0c6-41cc-91ae-f3bf6ed12ebf

   对真实工作区准备有效界面和引用缺失素材的界面，均通过同一编辑服务准备并提交。对照实际工程文件字节及提交结果：有效界面写入，缺失素材的界面保持原字节。使用根测试入口运行 ``test/modules/toolkit-host/editing_boundary.test.ts``。

.. implementation:: 组件依赖环和边数预算门禁
   :id: 669214dc-8039-4452-9706-00649e86d680
   :status: active
   :implements: 54dcf5c9-99dc-43a2-b16c-37f6d9e7c2fe

   正式架构检查直接消费 dependency-cruiser 的原生对象结果，按实际文件归属建立有向图，并用 Graphlib 检查实际源码容器和各层归并后的组件环。自检根的 ``componentDependencyLimit``、``componentFanInLimit``、``componentWidthLimit`` 和 ``componentDepthLimit`` 分别提供扇出、扇入、直属分支和深度上限。组件成环或超出预算均以非零状态退出。架构报告用同一次解析提供内部与对外文件边计数。

   组件在 LikeC4 以 ``publicFiles`` 声明跨组件可导入的文件。文件归属检查确认公开文件确实存在且归本组件；dependency-cruiser 根据已解析目标拒绝跨组件直连其他文件，合法组件依赖边仍受此约束。编辑组件只公开正式的编辑接口。

.. verification:: 组件成环、边数去重及超限验证
   :id: e50546fc-dee4-4ee8-ba90-d77d7d77feea
   :status: active
   :implements: 669214dc-8039-4452-9706-00649e86d680

   在最小工作区用真实源码测试：两个内部模块引用同一组件的不同文件，外层按一条边通过；未声明的子模块间调用直接拒绝；其中一个模块改为引用另一组件，两条边各自合法、内部模块均未超限，但外层因两条外部边失败。将共享组件的第一个文件改为引用第二个内部模块，后者仍只引用共享组件的第二个文件，文件级无环且每条边都有声明，真实扫描仍报告模块环及父组件环。正式仓库检查报告实际组件超限，测试不复制生产依赖表。

   另由同一真实依赖测试先通过公开文件访问目标组件，再改为跨组件直接导入该公开文件使用的内部实现。两次保持合法的组件依赖边；只有直接访问内部文件失败。

   分层预算场景复用同一组真实导入。两个调用方通过公开文件访问拥有外部依赖的库，正常配置通过，降低扇入和直属分支预算或加入超深层级分别触发阻断。

   组件环和边数验收由 ``test/modules/tools/governance_rules.test.ts`` 的 ``GovernanceTest.dependencyBudget`` 执行。公开入口和分层预算由本规格的 Gherkin 场景执行，步骤由 ``test/bdd/tooling/ArchitectureBehaviorSteps.ts`` 注册。

.. source:: 原生缓存优化原文
   :id: 6be05692-18ba-4f2e-8d90-590fe5759ec9
   :status: active

   1. 使用工具原生缓存和增量能力，按输入正确失效，减少重复计算并 [验证] 效率收益。

.. interpretation:: 原生缓存提升执行效率
   :id: 8dffbb67-34b2-4115-bcf1-c18619065803
   :status: active
   :implements: 6be05692-18ba-4f2e-8d90-590fe5759ec9

   出发点是用户要求用原生自洽的方式做缓存优化并提升效率，同时禁止旁路与补丁。沿工具原生缓存和正确失效核对，不另建缓存判定或旁路实现。具体工具、目录和是否用于 CI，由决策选择。

.. interpretation:: 测试入口自行保证产物可用
   :id: 15fb2fc0-68bd-4767-8bc3-68db768167b0
   :status: active
   :implements: 37a53278-be60-434f-8d29-34ce1369c046

   从冷启动、源码变更及重复测试三种运行状态看，所需产物由测试入口自动准备。输入已经变化的产物须更新，内容有效的产物应直接复用。各组输入与产物独立核对，避免一组变化触发另一组构建。

.. decision:: 复用官方增量缓存
   :id: 7c500cde-0528-4bf7-8b7f-149abf17d235
   :status: active
   :implements: 8dffbb67-34b2-4115-bcf1-c18619065803, 15fb2fc0-68bd-4767-8bc3-68db768167b0

   TypeScript 和 ESLint 已配置各自增量目录，Vitest 提供实验性文件系统模块缓存，GitHub Actions 提供缓存传输。选择复用这些原生能力；工具负责输入失效，Actions 按系统、依赖和配置隔离并保存版本。缓存只减少转换和检查工作，不替代测试执行或覆盖率收集。代价是 Vitest 缓存属于实验性能力，需要真实冷、热运行核对结果和收益。

   站点和发行包的构建结果超出 Vitest 模块转换缓存的职责。选择已有工具链中的 mise 原生任务新鲜度检查和构建归档，在本机与 CI 统一复用。Actions 只传输归档目录，免去维护第二套构建键。与每次重建相比，热运行只读取声明的输入与输出；归档以有限磁盘空间换取丢失文件的快速恢复。mise 归档属于实验能力，由锁定版本的真实任务场景验证。

.. design:: CI 增量缓存传输
   :id: c941875e-eebc-48e1-8388-eae65925867e
   :status: active
   :implements: 7c500cde-0528-4bf7-8b7f-149abf17d235

   Vitest 文件系统模块缓存位于根 _build/vitest/modules；CI 使用 Actions 原生缓存传输 _build/vitest、_build/tsc 和 _build/eslint，同系统及依赖配置允许恢复最近提交的缓存，当前提交保存新版本。各工具按自身输入校验缓存，测试和覆盖率由其所属工作流实际执行。冷、热运行与源码变化检查结果及耗时。

   根测试与覆盖率脚本通过 mise 准备预览站点与集成产物。mise 按各组构建输入及输出内容判定是否跳过，产物缺失时从匹配的归档恢复，输入变化且没有匹配归档时执行对应构建。工作树内的同组构建由 mise 原生锁串行。输入扫描排除 pnpm 安装目录，依赖变更由锁文件和补丁失效。归档使用有容量上限的根 ``_build/mise-task-cache``，CI 按 runner 平台和架构传输此目录，由 mise 选择有效归档。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 测试产物自动准备与复用
        场景: 冷启动生成产物，完整产物直接复用
          当 正式产物任务从空目录构建后遇到 "完整产物"
          那么 两组产物首次生成，预览保持命中，集成状态为 "skipped" 且内容为 "old"
        场景: 单个产物丢失时从归档恢复
          当 正式产物任务从空目录构建后遇到 "缺失文件"
          那么 两组产物首次生成，预览保持命中，集成状态为 "cached" 且内容为 "old"
        场景: 输入变化只刷新所属产物
          当 正式产物任务从空目录构建后遇到 "变更输入"
          那么 两组产物首次生成，预览保持命中，集成状态为 "passed" 且内容为 "new"

.. implementation:: 官方缓存配置
   :id: ea765abf-1d2a-4a38-9a55-1ed415b57bdc
   :status: active
   :implements: c941875e-eebc-48e1-8388-eae65925867e

   Vitest 开启官方文件系统模块缓存。根测试脚本调用 mise 产物准备任务，由原生内容校验、锁及归档机制处理预览与集成构建。CI 使用官方缓存动作传输增量目录和 mise 的归档。

.. verification:: 缓存正确性与效率验证
   :id: 5a560a14-0168-442d-a106-c1c383ee9d74
   :status: active
   :implements: ea765abf-1d2a-4a38-9a55-1ed415b57bdc

   BDD 在独占目录运行实际 mise 任务声明，检查冷启动生成结果、热运行跳过、缺失文件恢复和单组输入变化后的输出更新，并核对另一组保持命中。

.. source:: 提交标题门禁纠偏原文
   :id: 53762a5c-9340-4b16-9fa4-52e6cac629c4
   :status: active

   1. 提交标题按仓库统一格式校验，正式 Git hooks 持续执行该门禁。

.. interpretation:: 恢复提交标题格式
   :id: f8b1312e-8a38-4507-bf2f-633527786fca
   :status: active
   :implements: 53762a5c-9340-4b16-9fa4-52e6cac629c4

   1. 提交标题校验属于正式 Git hooks 的持续职责，校验失败须使提交失败。
   2. 标题格式与合并标题的处理方式由 [决策] 对照既有规则确定，再由真实入口验证。

.. decision:: 恢复既有标题校验
   :id: ebfd4bf3-a39b-4f78-a199-cfa3079ed7a7
   :status: active
   :implements: f8b1312e-8a38-4507-bf2f-633527786fca

   Git hook、Git stripspace 和根 CLI 已负责消息输入、注释处理与退出码传播；现有 PR 标题规则的类型集合和 scope 约束不同。选择在现有提交消息入口恢复原有单行标题规则，沿用消息行数和行长检查，避免把 PR 的不同规则套用到提交。Git 不提供项目标题规则，单行格式校验使用原有表达式；行为测试经实际入口检查。

.. design:: 提交消息门禁
   :id: 03d2431d-e9a9-4121-8ef7-3fb250c1771a
   :status: active
   :implements: ebfd4bf3-a39b-4f78-a199-cfa3079ed7a7

   commit-msg 经 check:message 读取 Git 消息文件，使用 Git stripspace 按配置去除注释，标题须匹配既有 type(scope): subject 格式，scope 可省略，Git 自动 Merge 标题允许。每行最多 72 字符，总计最多 15 行；格式、长度或行数违规以非零退出码阻断。测试覆盖合法标题、非法类型和形态、合并标题、长度、行数、注释及正式入口。

   .. code-block:: gherkin

      # language: zh-CN
      功能: Git 提交消息校验
        场景: 配置的 Git 注释不计入行长
          当 用 ";" 作为 Git 注释字符运行提交消息检查
            """
            fix(canvas): preserve layout

            ; abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz
            """
          那么 提交消息通过检查
        场景: 格式正确的标题仍须校验正文行长
          当 用 ";" 作为 Git 注释字符运行提交消息检查
            """
            fix: preserve layout

            abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz
            """
          那么 提交消息被拒绝
        场景: 无效标题类型被拒绝
          当 用 "#" 作为 Git 注释字符运行提交消息检查
            """
            unknown(canvas): preserve layout
            """
          那么 提交消息被拒绝
        场景: 保留 Git 自动合并标题
          当 用 "#" 作为 Git 注释字符运行提交消息检查
            """
            Merge branch 'topic'
            """
          那么 提交消息通过检查

.. implementation:: 提交消息格式校验
   :id: 9cab3b87-5bff-4d9b-a55c-3027140e09e0
   :status: active
   :implements: 03d2431d-e9a9-4121-8ef7-3fb250c1771a

   CommitMessageGuard 校验 Git 处理后的标题、行长和行数，commit-msg 经根脚本调用该入口；toolchain 来源记录相同合同。

.. verification:: 提交消息门禁行为验证
   :id: f8832228-c16f-4351-b5f1-be9200ef9986
   :status: active
   :implements: 9cab3b87-5bff-4d9b-a55c-3027140e09e0

   消息门禁测试检查合法与非法标题、合并标题、Git 注释、行长和行数，正式 CLI 测试检查错误退出码。

.. interpretation:: 按依据层次核对与收敛
   :id: 20792817-1631-4dfe-b367-6b629594df48
   :status: active
   :implements: 622bd59b-d12b-490d-8c59-7e218f8c820c

   纠偏沿原文、解读、决策、设计的依据顺序进行。先核对上游语义，再修正本层及直接关系，以免错误依据继续传给设计。设计收敛后，实现与验证按设计对齐。具体修复方案由对应层说明依据。

.. interpretation:: 原则化需求记录保留语义和必要语境
   :id: f3cc43c6-d516-4fa9-bba0-c1edf24c3aa7
   :status: active
   :implements: 62d66378-e5bf-493a-aeb7-2c57c1136c1c

   1. 以要求在任务结束后是否仍约束项目为取舍依据，将持续有效的目标、范围、条件和验收语义整理为 [需求记录]。
   2. 同主题要求合并为中性、有序分层列表，后续要求覆盖同范围的旧冲突，条目保留来源与有效 UUID。
   3. 合并后将下游关联到有效依据，过程性操作由会话和 Git 历史追溯。[需求检视] 读取当前正文和直接依据核对语义。

.. decision:: 下游负责关系检视并共享批次全文
   :id: 0d334440-8051-4ab0-9cb3-a927411c705e
   :status: active
   :implements: f3cc43c6-d516-4fa9-bba0-c1edf24c3aa7, b7e4a1c9-2d63-4f18-8a75-6c0e9d3b5f24

   已有 [需求图] 的 implements、TypeScript 官方 AST、LikeC4 解析器、正文指纹和一次性令牌。必要性是同时消除无关全文汇集、跨层关系及解读失真。候选为继续按文件汇集后拆文档，或按结构化对象提取必要正文并共享批次内容；前者不能消除无关正文，选择后者。当前实现和架构锚定需求由 TypeScript 与 LikeC4 覆盖，不为没有实际锚定目标的 Markdown 增加解析与依赖。设计层维护实现与架构锚定，原文、解读、决策依次关联，不另造跨层上下文关系。

   来源登记按原则化 [需求记录] 保留持续有效的语义和必要上下文。维护指南及技能共用同一编写规则，原生 source、Git 差异和全文领取承担正文追踪。正文允许直接重写、合并和消歧，检视核对改写后的目标、范围、条件与验收语义。

   每条直接关系由下游核对两侧，修改条目时检查其与直接上游、直接下游的关系；只有实际修正了相邻正文，才由该次正文修改触发下一轮直接关系检查。程序生成的审计产物不成为新的语义审计主体。批次按 UUID 共享正文，代价是旧整文件绑定与证明须迁移和重新检视；不能继承范围已变的证明。

   对象归属必须由设计正文的实际职责说明，迁移批次只说明迁移动作，不能据此取得整批业务对象的设计权威。按设计实际需要选择结构化对象，并校验已声明锚定的目标和正文；解析器能够枚举对象，不构成必须将其全部绑定的理由。未绑定清单只辅助查漏，不据此增加全量登记或检视义务，不自动补入同文件对象、所属子级、测试、祖先或调用闭包。正文、名称、类型和标签共同描述受审对象；设计正文与代码、架构投影分别保留，投影只参与该设计自身的检视，不成为下游读取的设计正文。

   指定多条目检视使用同一次领取并共享正文，不迫使调用方在逐项重读与全量待审之间选择。领取到登记之间是否失效只取决于受审条目、直接上游、所属投影、关系和标准；无关暂存或提交不要求重读。单次命令执行期间仍固定输入，防止读到混合快照。

   token 成本按实际交付给模型的内容与要求模型填写的内容判断。已有结构化选择器支持按职责选择入口及直接数据合同；选择这些必要对象，不因位于同一文件或被入口调用而绑定全部私有类型、存储行结构及通用工具。只有自身语义确为该设计检视依据的内部对象才独立绑定；实现与测试的存在仍可核对，不能靠扩大声明清单代替行为证据。

.. decision:: 通过需求关系和 Git 核对各层依据
   :id: 614a57be-00d1-48c4-9d92-f558d6453381
   :status: active
   :implements: 20792817-1631-4dfe-b367-6b629594df48

   使用需求图保存各层的直接依据，Git 差异保留正文和关系的变化。两者已能独立核对每次转换，省去额外的阶段状态机与冻结账本。正式验收以同一受检树的需求关系、实现、验证和正式检视为准。

.. design:: 定向上下文与局部失效
   :id: dafb89b7-6e64-4997-bcae-9fa77723733c
   :status: active
   :implements: 0d334440-8051-4ab0-9cb3-a927411c705e

   context 只收集 anchor 与其 implements 直接目标的必要正文，links 仅保留前向依据。原文、解读、决策和设计保留目标条目的名称、类型、状态、标签和正文；实现取类、方法声明壳及 docs，方法不包含函数体，类壳包含成员声明，不携带方法体或字段初始化表达式；架构取直接元素本身全文，子级摘要使用原生声明中的名称、类型、标题和已声明的 summary 属性，不导入其 description、metadata 或更深子级；元素扩展遵循相同边界，元素内直接声明的关系保留自身正文。TypeScript 与 LikeC4 使用已有成熟解析器定位对象，再按文件合并所需行区间；同一行内只合并选中的区间，保留区间间隔及已选空行，不能把相离片段粘成新的声明。不支持的格式只作为提及，不汇集整个文件。代码与架构锚定由设计层持有，不通过额外 context 关系绕过分层。

   bindings 的 designs 以设计 UUID 为键，校验其在同一受检图中实际存在且为 design；TypeScript 以文件相对路径与结构化选择器共同标识对象，架构以元素身份标识。每个绑定须能从设计正文说明直接职责，迁移设计不接收无对应业务合同的整批对象。正式生成严格校验已声明目标的存在、类型和选择器；inventory 和 coverage 中未选对象只辅助查漏，不因可枚举或同文件而产生绑定及检视义务。

   绑定入口声明及表达本设计行为边界的直接数据合同，不穷举入口内部的解析中间态、历史载体和通用依赖。方法壳保留必要签名与 docs，类型名称引用不自动触发类型定义闭包；内部类型只有其自身合同直接受本设计约束时才单独领取。测试入口可定位行为证据，不把测试夹具的数据结构追加为设计合同。

   coverage 可枚举已迁移 C4 节点及其关联对象以提示遗漏，但未绑定清单不使正式命令失败，也不自动把所属子级、测试、祖先或关系加入设计锚定。未迁移规范与缺少规范归属仍分别报告。治理解析器读取完整模型不使整个模型成为某个需求工具设计的业务依据。

   覆盖检查和绑定选择消费对象身份及片段范围。只有显式 slices 和所选绑定的投影展开正文。合并片段时检查间隔至首个非空白字符，纯空白间隔按原样保留。

   架构模型校验与检视投影共用同一 LikeC4 语言服务及逐文件 AST。模型和投影生成后释放语言服务，投影保留原文件的坐标与正文；后续读取复用已生成片段。

   搬迁比较复用结构化投影。TypeScript 绑定与相对导入目标以所比较 Git 树的重命名对齐，LikeC4 以元素或关系身份对齐并比较路径字段对应的实际文件集合。作者正文、绑定对象、声明内容和关系的有效变化仍参与检视失效判定。

   作者正文与结构化投影分别保存。context.anchor 和 related 的 body 始终为作者正文，context.anchors 仅含当前受审设计自身的代码和架构投影。receipt 绑定主体内容指纹、直接关系覆盖和评分标准；自身指纹包含名称、类型、状态、标签、正文及自身投影，直接上游指纹只包含上游的作者正文和元数据，不含其投影。代码和架构投影变化只使所属设计自身证明过期；设计作者正文变化才使直接下游证明过期。每条关系由下游持有证明，未修改的更远条目、兄弟条目和程序生成的审计产物不增加审计义务。发现不一致并实际修改相邻正文时，再按该次修改检查直接关系。

   audit 在一次原子领取中输出去重的 documents 作者正文、以设计 UUID 为键的 projections、引用正文 UUID 的 reviews.context、完整评分标准与 verdict_schema，以及各条目独立 ticket。projections 仅含本批作为受审主体领取的设计投影；设计仅作为直接上游出现时不输出其投影。同一设计同时作为主体和上游时共享一份作者正文及一份自身投影，不能互相覆盖。token 数包含共享正文及本批自身投影，size 分列投影字符数，不通过固定阈值要求拆文档。登记保持快照一致、一次消费和整批事务。行为验证覆盖未选对象不阻断、非法已选目标拒绝、批次去重与角色隔离、投影变化仅使所属设计证明过期、作者正文变化使直接下游证明过期。原有令牌争用、schema、快照、Git 继承及结构门禁保持行为验证。

   interpretation 保留出发点、角度、推导和明确结论，区分原文要求与设计选择。检视逐项核对完整原文；覆盖表仅在有助于查漏时使用，不重复维护原文、不代替推导，也不把按行排版作为语义正确的条件。

   audit/status/size 的 --id 可重复传入，按 UUID 去重后只选择指定集合，仍与 --all、--pending 互斥；多条目一次构图、一次领取，共享正文和标准。review 不计算 coverage 的全仓遗漏清单，已声明绑定仍由投影生成严格校验。verify 选择的 Git tree 与 HEAD tree 相同时，本次报告直接作为 HEAD 基线，继续执行相同缺口比较；其他输入各自读取和构图，不以工作树替代 Git 输入。

   pnpm check 执行通用代码检查及一次工作树 verify；check:commit 执行通用代码检查后只对固定 index 执行一次 verify。verify 检查配置、图结构和结构欠账，并按工作流开关执行审计及 BDD。通用代码检查与需求验证分别保留实际失败结果，检查期间 index 变化仍拒绝。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 定向检视上下文
        场景: 设计的检视上下文只展开直接依据
          当 读取带有两层依据和自身设计投影的检视上下文
          那么 只交付当前设计、直接依据正文及当前设计自身投影

.. design:: 分层核对与同树验收
   :id: 0b07fac4-9c91-41e8-b7f0-247a45890dbe
   :status: active
   :implements: 614a57be-00d1-48c4-9d92-f558d6453381

   按节点类型和 implements 关系逐层核对作者正文，以设计为依据检查实现和行为验证。正式 audit/record 绑定受检内容与直接关系。index 与 HEAD 由正式入口独立读取，按同树内容校验覆盖、正文指纹与检视证明。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 分层核对与同树验收
        场景: HEAD 与暂存区各自检查同树中的需求场景
          当 已提交的需求场景有效，暂存的需求场景无效，分别检查 HEAD 与 index
          那么 已提交场景检查通过，暂存场景因方言错误被拒绝，Git 输入保持原样

.. interpretation:: 能力域组织与逐项还债
   :id: c043672f-1ea8-4697-9e3c-19f9dbcad2c7
   :status: active
   :implements: 7f23d450-7382-4445-92b7-df46933e2ba1

   出发点是现有文档新旧混杂、缺少明确组织原则，而规范数量决定迁移必须分批进行。从维护边界推导：现行合同、原始来源和未迁移旧规范必须有明确职责与位置；组织方案应参考项目架构及官方推荐方式，不能只搬文件而保留多份现行权威。具体目录及迁移批次属于决策。

   棘轮贯穿原文、解读、决策、设计、实现与验证。历史欠账未触及时只警告并提示还债；新增欠账不得通过，不能用旧账减少抵消新账。本条目正文或其追踪关系改变后必须清偿该条目的全部欠账，不能补一项关系后继续豁免其余欠账。

   结论是允许持续迁移，同时阻止欠账增加，并区分条目实际变化与单独补充检视证明。基线、变化比较及提示方式由下游设计确定，不能通过调整判定口径取消正文或关联变化后的清偿要求。

.. decision:: 原生导航与原生结构棘轮
   :id: 1959b881-4c77-4f34-92cc-51349e566271
   :status: active
   :implements: c043672f-1ea8-4697-9e3c-19f9dbcad2c7, b7e4a1c9-2d63-4f18-8a75-6c0e9d3b5f24

   已有 RST toctree、needimport、项目 V-model 缺口引擎、检视指纹及项目 receipt 校验，LikeC4 已登记能力域。候选为全量严格门禁、按总数量豁免、按条目和义务收紧；选择最后一种，前两者分别造成旧账永久阻断和新旧抵消。复用现有图与 Git，存量豁免绑定本条目正文、标准及前向依据关系，自身正文或前向依据关系变化时要求该条目全部合格。检视证明有效性与欠账是否新增分别判断：每条关系由下游核对两侧全文；直接上游正文变化使证明过期，已有待检视义务继续警告；已清偿检视义务再次产生则阻断，不能因变化发生在上游而豁免新增欠账。允许正文和前向依据关系未变的条目分步补检视。独立包统一校验结构、评分、缺口与 receipt。代价是未变旧账继续显式待审，完整合格由专项检视和严格验收证明。

   「关联」只指本条目声明的依据关系。反向引用不触发上游整项还债。「新增欠账」按条目和义务分别判定：缺失意见、证明过期和缺少领取证明属于同一待检视义务。正式低分以条目和评分轴参与 Git 棘轮；删除意见或使证明过期不能清偿已经登记的偏差。

.. design:: 单树输入与单向收紧
   :id: 72555fca-1052-432b-973c-6be41567d823
   :status: active
   :implements: 1959b881-4c77-4f34-92cc-51349e566271

   根目录只保留 index 与原生配置，guide 保存通用规则，domains 保存各能力域现行 RST，sources 保留既有原文，legacy 原样隔离未迁移规范。源码只在 index 导入一次，作者层和 BDD 统一扫描 index、guide 与 domains。

   强制审计时 verify 对需求到验证的全部受管条目执行逐项棘轮，--strict 保持全量诊断；debt status 只读列出存量、清偿项和阻断原因。基线直接从当前 HEAD 的原树计算，没有 HEAD 时历史欠账为空，不要求手动初始化或更新账本。从同一 [需求图] 重建条目自身正文与前向依据关系指纹及评分标准，与受检条目比较；自身正文或前向依据关系变化且仍有欠账时阻断，不能通过补一项依据或意见继续豁免其余欠账。直接上游正文变化使本条目的证明过期：HEAD 已有待检视义务仍按存量处理，HEAD 已清偿的待检视义务重新产生则是新增欠账，必须重新检视。反向引用变化不触发本条目整项还债或检视失效，新增结构缺口仍阻断。正文、前向依据关系和标准未变时，单独补检视证明允许逐项清偿。新增或修改未迁移文件须先完成对应迁移。

   独立读取工作树、index 或 HEAD，并始终以当前 HEAD 的正文、关系、评分和领取证明计算历史欠账；不用持久化豁免文件，也不遍历祖先重建额外上限。显式 --base 时另与指定提交比较，不能扩大 HEAD 的豁免。结构缺口按条目、类别和关系区分，同一缺口的 have 值下降也属于增债。欠账比较、图构建与 HEAD/index 检查只读；工作树 verify 与 review 协议会移除已从受检图消失的证明文件和私有凭据，不写欠账账本、不改 HEAD、不自动暂存。临时图构建输入放入根 _build 独占目录；检查结束核对 HEAD 未变。行为测试覆盖未变旧账警告、新增阻断、正文或关联变化要求整项清偿、仅补证明允许部分清偿、HEAD 已清偿义务回归拒绝、无 HEAD 和工作树/index/HEAD 隔离。关系两侧正文变化使旧证明失效，正式登记同样拒绝领取后关联正文变化。

   当前绑定格式升为版本 2，原文来源与设计对象绑定分开登记。仓库已提交的版本 1 使用 needs[].bindings，独立 HEAD 与历史基线读取须按该版本的真实文件及元素绑定重建历史正文，不能拿工作树的版本 2 替代或直接交给新 schema。版本 1 读取仅用于明确选择的 Git 历史输入；工作树与新 index 只接受版本 2。此读取边界只保全已有历史事实，不把旧绑定迁作当前设计依据，不继承范围已变化的证明。未知版本与各版本的非法字段直接失败。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 单树输入与单向收紧
        场景: 只收紧正文变化的既有欠账
          当 只修改两项已有欠账设计之一的正文，再运行需求验收
          那么 验收仅要求正文变化的设计清偿全部欠账

.. interpretation:: 缓存归属与任务生命周期
   :id: e5e699ca-f80d-4dc4-82d1-1025530ade58
   :status: active
   :implements: f9746bea-1617-4f82-90f7-43668a1e48ba

   从缓存碎片化和临时资源清理问题出发，按所有权和生命周期区分安装环境、持久缓存、构建产物及任务临时输入。每类资源应有明确的生产者、用途、落点、复用与释放方式，避免重复存储和无人释放的残留。

   结论是缓存管理应可解释、可复现并实际消除混乱；路径、开关和回收命令由决策依据工具原生能力选择，不在解读中宣称为本条原文已指定的方案。验证必须运行真实入口并观察落点、复用及正常、异常结束后的资源状态。

.. decision:: 使用原生配置收敛项目缓存
   :id: 420de4b0-7ab8-4154-9a41-ae7174d9c93d
   :status: active
   :implements: e5e699ca-f80d-4dc4-82d1-1025530ade58

   已有 Vite/Vitest cacheDir、Storybook CACHE_DIR 与 builder configLoader、Stryker ignorePatterns 和 cleanTempDir，以及任务 finally 释放。选择这些原生接口，将项目缓存集中至 _build，沙箱从共享 pnpm store 安装锁定依赖。

   Knip 内部创建 Jiti，未公开 fsCache 目录参数；JITI_FS_CACHE 只支持布尔开关。tsx 同样没有原生缓存目录配置。选择关闭两者磁盘缓存，保留进程内复用，以额外转译开销换取确定的存储归属。拒绝修改第三方实现、创建加载器或重定向整个系统 Temp。持久依赖缓存按需使用原生 prune，不设置任意过期时间或定时清空。

.. design:: 项目缓存与临时资源布局
   :id: d6418ea2-cb52-4ad3-a819-6e46412a639d
   :status: active
   :implements: 420de4b0-7ab8-4154-9a41-ae7174d9c93d

   Vite 前端与预览缓存分别进入 _build/vite/frontend 和 _build/vite/preview，配置相对自身文件定位；Vitest 使用 _build/vitest。Storybook 命令局部设置 CACHE_DIR=_build，其原生版本化缓存进入 _build/storybook。主工作区 Vite/Vitest 与 Storybook builder 使用 native 配置加载，避免 bundle 加载器在 node_modules 创建 .vite-temp。Stryker 的官方 Vitest runner 仍使用原生加载器，其临时文件归属于 _build 内沙箱并随沙箱释放。

   根 TypeScript 脚本通过 Node 原生 loader 装载 tsx，使用 TSX_DISABLE_CACHE=1。通过 tsx API 加载 TypeScript 的 ESLint、Knip、Vitest 和 Stryker 命令使用同一开关。受控子进程环境固定同一开关，不继承任意外部目录设置。Knip 局部设置 JITI_FS_CACHE=false。这些变量在集中白名单登记，CACHE_DIR 只作用于 Storybook 命令。

   Stryker 排除宿主 .gitnexus 和 _build，使用 buildCommand 冻结安装依赖，并在同一沙箱内调用根脚本构建预览和集成测试产物。每次变异测试读取自身生成的构建产物，并由 cleanTempDir=always 释放沙箱。AST、Cucumber、需求图输入和测试夹具使用任务独占目录；finally 只释放自有资源。真实行为验证覆盖正常、异常、并发隔离、原生构建及完整图读取；修改所涉正文和关系后重新领取正式检视。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 任务仅清理自己的构建目录
        场景: 查重拒绝重复源码后释放扫描目录
          当 检查两份包含下列相同代码的 TypeScript 文件
            """
            export function formatOrder(items: readonly string[], prefix: string): string {
              const lines: string[] = []
              for (const [position, item] of items.entries()) {
                const number: string = String(position + 1).padStart(2, '0')
                const label: string = item.toUpperCase()
                lines.push(`${prefix} ${number} ${label}`)
              }
              return lines.join('\n')
            }
            """
          那么 重复检查返回 1
          而且 构建目录只保留其他任务的输入

缓存维护
--------

pnpm store 使用官方系统位置。需求构建产物进入 _build/requirements 下的独占分组。ESLint、tsc、Vite、Vitest 和 Storybook 缓存分别归属根 _build 的用途目录。Prettier 不启用缓存。

正常和异常结束均释放任务独占输入。强杀、断电残留按需回收，先结束对应任务，再从仓库根执行平台原生命令。下列目标只有可再生的任务临时文件，不包含安装环境、正式证明或持久增量结果。

.. code-block:: powershell

   Remove-Item -LiteralPath './_build/requirements/inputs','./_build/requirements/gherkin','./_build/requirements/tests','./_build/tests','./_build/testing/stryker-sandbox' -Recurse -Force

.. code-block:: sh

   rm -rf -- ./_build/requirements/inputs ./_build/requirements/gherkin ./_build/requirements/tests ./_build/tests ./_build/testing/stryker-sandbox

持久共享缓存按需使用 pnpm store prune；不在 prepare、检查、测试或 hooks 中自动清空。旧版 node_modules/.vite、node_modules/.vite-temp 和 node_modules/.cache/jiti 在配置迁移后按明确路径移除。系统 Temp 中既有 Jiti/tsx 缓存可能被其他工程共享，只有结束其使用者后才按确认的路径移除，不扫描或批量清理整个 Temp。

.. interpretation:: 原生目录与单一配置
   :id: be8e9b84-2ef1-4373-85ab-6b1e91e3d060
   :status: active
   :implements: 808d4bf6-0b1e-4829-9ec1-9bfccd604252, 1a3ded4c-715c-40e2-bc89-7a43234512e1, e8f2c1a4-7b93-4d6e-a215-9c0f4e8b3d71, 30bc8ff2-4dbd-46bb-ab21-6ce9b7724b04

   用户最终指定由 mise 统一管理工具及下载来源。此前删除 mise 的选择被该决定替代；统一管理、本机与远端可自动准备、Git hooks 可复用、已有版本避免下载、按实际需要准备以及静态检查约束仍有效。每个实际消费受管依赖的入口都须在执行时调用对应原生自愈能力，缺失环境由工具补齐，已匹配环境直接复用。下载优先使用国内可达的稳定来源，使用原生完整性检查，日常检查不探测远端发行物。

.. decision:: 直接使用官方项目布局
   :id: a6123954-72ab-4a29-b79c-7eb40db8d859
   :status: active
   :implements: be8e9b84-2ef1-4373-85ab-6b1e91e3d060, 77acbdab-b642-400b-b35a-5691c3902d64

   恢复 mise 管理和调度，取代 Corepack 与仓内下载器。使用 mise 原生镜像配置、npm 与 HTTP 后端；pnpm、Playwright 各自负责对应依赖的安装与缓存。保留 pnpm 锁文件的原生完整性检查；普通检查读取仓内 Schema。

   worktree 首次消费依赖时不应停在手工安装提示，因此沿用各工具的原生自愈入口：mise 执行前补齐受管工具，pnpm 在根脚本前按锁文件同步 Node 依赖。显式 prepare 继续承担统一环境同步，消费入口复用相同工具状态与缓存。

.. design:: 原生准备入口与完整图验收
   :id: 1f643127-49d9-4f3a-825c-e550ab7763c7
   :status: active
   :implements: a6123954-72ab-4a29-b79c-7eb40db8d859

   根 mise.toml 固定工具版本、下载来源和准备任务，并开启受管工具的执行前自动安装。prepare 冻结安装 pnpm 依赖并设置 Git hooks；prepare:requirements 复用同一准备任务。prepare:browser 准备 Chromium；最小 Linux 环境可执行系统库准备任务。Java 与 Code Maat 仅是维护性报告任务的工具。CI、容器与本机调用这些任务，Git hooks 复用相同准备。由官方原生发行版提供 mise，Git hooks 使用 Node 入口启动 PATH 中的 mise。

   CheckConfiguration 核对工具版本、显式来源、冻结安装、hook 拓扑和工作流安装边界。业务工具消费准备好的环境；依赖仍以各自原生缓存和安装状态复用。每个消费入口都调用对应的原生自愈入口，准备好的环境直接短路。

   pnpm 依据工作区状态复用锁定依赖。独立包读取所选 Git 快照的配置、正文和投影，构图与场景提取共用一次解析。Stryker 沙箱通过 pnpm store 冻结离线安装。CI 缓存 pnpm 和 Chromium 原生目录。

   Windows 根入口先由 mise 建立受管工具环境，再查找 pnpm 的安装路径。pnpm 安装报告写入 stderr，首次检视的待审列表和领取结果可以从 stdout 直接解析。检视按 Git 暂存快照构图，登记读取 stdin，随后可查询已暂存证明的有效状态。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 重复运行原生安装生命周期
        场景: 准备过的工作区再次运行仍使用正式 Git 钩子
          当 对新的 Git 工作区连续执行两次安装生命周期
          那么 安装生命周期成功并保留唯一的仓库钩子入口
        场景: 需求构图仅使用 Node 依赖
          当 在没有需求虚拟环境的 worktree 运行需求构图
          那么 需求构图和 Gherkin 检查成功且未创建虚拟环境
        场景: 首次检视贯通准备与登记
          当 从无依赖的检出经根入口领取并登记需求检视
          那么 检视命令交付可直接解析的结果且登记通过回读

.. implementation:: 根脚本与环境准备入口
   :id: 79dcf66a-1d12-4cb4-84af-4e21bde4f14a
   :status: active
   :implements: 1f643127-49d9-4f3a-825c-e550ab7763c7

   mise.toml 负责准备，tools/workspace.mjs 引导 Git hooks 使用同一 mise。WorkspaceInstall 配置 Git hooks 与子模块。pnpm 通过 verifyDepsBeforeRun 在消费前同步依赖，需求命令在 Node 内调用独立包。维护性报告使用任务交付的 JDK 与 JAR。CheckConfiguration 检查根 mise 配置和依赖入口。

.. verification:: 安装、根脚本与配置漂移验证
   :id: edfc5f0d-38f6-4037-b6d5-af96fa582d6b
   :status: active
   :implements: 79dcf66a-1d12-4cb4-84af-4e21bde4f14a

   configuration_rules 验证显式镜像、冻结安装、受管工具自动安装和 hook 拓扑的漂移会失败。workflow_rules 解析正式工作流并检查其使用 mise 准备任务。workspace_hook_runtime 通过生产 post-checkout/post-merge 调用 mise 任务，使用真实 pnpm 恢复隔离工程依赖，核对缺失依赖、重复准备及锁文件失配行为，并验证 Git 终态不变。RequirementsTreeSteps 在没有虚拟环境的 worktree 通过 context 构图和 bdd lint HEAD 检查场景，确认命令成功且没有创建虚拟环境。

   requirements_debt.test.ts 破坏工作树 ubproject.toml后运行真实 HEAD 验证，再暂存同一损坏文件，检查 HEAD 继续按提交配置构图而暂存树返回 TOML 解析错误。逐轴棘轮用例在同一进程使用正式命令和真实 Git 树重建欠账，逐次验证低分、降分、撤下证明和纠偏后的结果。requirements_sources.test.ts 通过正式 CLI 进程领取和登记，再复用同一进程内的正式命令入口，逐次构图检查直接上游的名称、标签及状态变化造成的证明失效。

.. interpretation:: 根脚本入口跨操作系统统一
   :id: 5c0010c6-767f-4def-8019-05952962550d
   :status: active
   :implements: 9e34f7d5-a2d2-4cc2-aec0-01631346b549

   已准备的工作区须能在未激活 mise 环境时，通过同一仓库命令运行根 pnpm scripts，继承 mise 管理的版本和环境。Windows 的命令脚本解析属于入口职责。

.. decision:: mise 统一声明 Windows 可执行文件搜索扩展名
   :id: 5923ddbf-3cac-4e6d-b3c7-ea0843ca8750
   :status: active
   :implements: 5c0010c6-767f-4def-8019-05952962550d

   Windows 的非交互 Node 进程没有继承 PATHEXT，导致原生 mise exec 不能解析无扩展名的 pnpm 和 node；补入 COM、EXE、BAT 和 CMD 扩展名后同一命令恢复。根 mise 环境直接声明 PATHEXT。精简 PATH 的首次准备也复现 npm 引导的 Windows 平台包在两个 registry 返回 404，改由 mise 官方原生发行版提供同一可执行文件，取消 npm 引导路径。

.. design:: 根 mise 固定可执行文件搜索环境
   :id: 032088ff-d7ea-490e-af63-92307d76f5b5
   :status: active
   :implements: 5923ddbf-3cac-4e6d-b3c7-ea0843ca8750

   根 mise.toml 的 env 声明 PATHEXT 为 COM、EXE、BAT、CMD 的标准带点扩展名序列，覆盖 Windows 原生程序及命令脚本的搜索。CheckConfiguration 校验此声明。普通脚本继续经 ``mise exec -- pnpm <script>`` 执行，Node 入口直接启动同一个 mise。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 根 mise 可执行文件搜索环境
        场景: 根配置保留 Windows 命令脚本扩展名
          当 配置门禁依次检查原始 mise 配置和只保留 EXE 的配置
          那么 原始配置通过且缺少命令脚本扩展名的配置失败

.. implementation:: 修复 mise 执行环境
   :id: 55ec7375-4f6d-421e-a0ae-e9109dd115d8
   :status: active
   :implements: 032088ff-d7ea-490e-af63-92307d76f5b5

   mise.toml 增加 PATHEXT 配置，CheckConfiguration 拒绝该配置漂移。workspace.mjs 直接启动 mise。

.. verification:: 未激活的 Windows 环境运行根脚本
   :id: 81af7e46-f9cf-4d1e-a834-695acb9fa3c3
   :status: active
   :implements: 55ec7375-4f6d-421e-a0ae-e9109dd115d8

   在 PATH 仅包含官方 mise、Node、Git 及系统路径且父进程未提供 PATHEXT 的 Windows 会话中，验证 prepare:requirements、mise exec -- pnpm --version 和 mise exec -- node --version，核对版本与根清单锁定值相同。configuration_rules.test.ts 核对搜索扩展名配置漂移时正式检查失败。

.. interpretation:: TypeScript 与产物 JS 必须有唯一权威并互锁
   :id: 9b1c4e70-2a58-4d3f-8c16-e4f7a0b5d392
   :status: active
   :implements: 3e7a9c14-6b2d-4f81-a5c8-1d0e4b7f92a6

   从工具链可复现和唯一控制权出发：Node.js 与 pnpm 已经互锁，但 TypeScript 编译器版本散落在各 package.json，编译产物 JS 目标分别写在 tsconfig、esbuild、Vite/Vitest/Storybook 和运行时视图 tsconfig。结论是 TypeScript 版本以根 package.json 精确声明为唯一权威，编译产物 JS 版本全仓库只有一档，所有声明和出图路径必须相同，漂移失败。

.. decision:: 复用 CheckConfiguration 并把产物 JS 锁到最低产品宿主
   :id: 5d8f2a16-c047-4b9e-91d3-6a8e2c4f0b17
   :status: active
   :implements: 9b1c4e70-2a58-4d3f-8c16-e4f7a0b5d392

   复用 CheckConfiguration 对根清单的结构化校验和 TypeScript AST。根 package.json 的 typescript 精确版本约束全部工作区清单。编译产物 JS 锁为 ES2022 与 node20，对应 VS Code 1.100 / Electron 34 / Node 20 最低产品宿主。开发用 Node.js 版本由根 package.json 的 engines.node 固定。

.. design:: 清单、tsconfig 与出图目标同一套检查
   :id: 1a6e3c89-5f20-4d7b-b842-9c1e5a7d3048
   :status: active
   :implements: 5d8f2a16-c047-4b9e-91d3-6a8e2c4f0b17

   CheckConfiguration 读取根 package.json 的 typescript 精确版本，核对 src 下各 package.json 的 typescript 依赖；读取 tsconfig 的 target 必须是 ES2022。对 Node 打包、视图 tsconfig、Vite、预览、Vitest 和 Storybook 配置用 TypeScript AST 收集 target 字符串，只允许 ES2022、es2022 或 node20。缺失或漂移失败。视图宿主 tsconfig 与仓库编译产物使用同一 JS 目标。

   .. code-block:: gherkin

      # language: zh-CN
      功能: TypeScript 版本与编译目标互锁
        场景: 同时定位工作区版本、tsconfig 目标和出图目标漂移
          当 对齐工作区 TypeScript 版本与编译目标，执行配置检查后再故意使三处声明漂移并重跑
          那么 对齐时检查通过，漂移时检查失败并分别指出三处错误

.. implementation:: TypeScript 与产物 JS 互锁实现
   :id: 4c2f8d91-0e36-4a5b-87c1-2d9b6f4e1a03
   :status: active
   :implements: 1a6e3c89-5f20-4d7b-b842-9c1e5a7d3048

   根与工作区 package.json 的 typescript 钉在同一精确版本。tsconfig target 为 ES2022。NodeBundles 的 frontend 与 Pi 打包都使用 node20。Vite、预览、Vitest 和 Storybook 声明 es2022。运行时视图 tsconfig 的 target 为 ES2022。CheckConfiguration.language 拒绝清单、tsconfig 与出图目标漂移。

.. verification:: TypeScript 与产物 JS 漂移验证
   :id: 8e5a1b47-3c90-4f26-a618-7d2c0e9b5f14
   :status: active
   :implements: 4c2f8d91-0e36-4a5b-87c1-2d9b6f4e1a03

   configuration_rules 在真实配置上通过；工作区 typescript 版本不一致、tsconfig target 不是 ES2022、以及出图 target 写成 es2019 时检查失败。

.. interpretation:: 本地技能与可选参考资料的归属
   :id: ecaa6bd2-4e64-4480-ae44-33999eb818e5
   :status: active
   :implements: 8c272f53-5a94-4788-b19f-a8f8943c98dc

   出发点是用户取消本地 Skills 子模块、将本地内容并入当前仓库，同时保留远端独立库。从版本控制与资料使用边界推导，本地技能内容由当前仓库管理；docs/reference 中的资料独立于仓库结构，不是子模块，其存在与否不构成仓库依赖，存在时可按需查阅并按内部文档活动。

   结论是完成本地技能归并并明确可选资料边界。消费路径、引用调整和验证方式属于下游方案。

.. decision:: 由主仓库管理技能正文及消费源点
   :id: d89d0b40-7705-4c7c-a075-0ff077e18a34
   :status: active
   :implements: ecaa6bd2-4e64-4480-ae44-33999eb818e5

   已有 Git 普通文件、res/QuillKit 资源源点及 docs/reference 整体忽略规则足够表达要求。技能文件及许可随主仓库管理，发行和运行时读取同一源点。通用 gitlink 检查入口验证本仓库的普通文件形态。

.. design:: 同树技能与仓外资料边界
   :id: ce4bc401-637e-47c0-9e2f-a6f2bb423ada
   :status: active
   :implements: d89d0b40-7705-4c7c-a075-0ff077e18a34

   res/QuillKit 以普通文件管理，不保留对应 gitlink、.gitmodules 登记或子模块工作树指针，许可遵循仓库根 LICENSE。C4 以 documentation.manual 登记文件归属，CI 监听目录内容，检出不启用子模块。开发指引和合同明确技能版本随主仓库提交、reference 可选且独立。真实脚本回归从保留工程选择输入，验证双链字节往返与源文件只读；测试输入属于设计选择。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 同树技能与可选参考资料
        场景: 技能作为普通文件随同受检索引
          当 将正式技能正文与忽略规则放入隔离 Git 索引，并在参考目录加入可选资料
          那么 正式子模块检查通过，技能正文进入索引，参考资料被 Git 忽略
          而且 为普通技能目录留下旧的子模块登记会被正式检查拒绝

.. implementation:: 技能正文归并与参考边界说明
   :id: 23238e16-5bde-48b4-96c9-f02edba83cf9
   :status: active
   :implements: ce4bc401-637e-47c0-9e2f-a6f2bb423ada

   res/QuillKit 的技能正文由主仓库以普通文件维护，README 引用根 LICENSE；AGENTS 与 C4 使用同树技能合同，CI 监听该目录。docs/reference 继续由 Git 整体忽略，存在性不影响仓库输入。TS 转换回归读取颜色对对碰工程的 MechEditorCode/方法1.code，并传入显式平台签名。前端从 res/QuillKit 读取技能。

.. verification:: 普通文件与真实脚本往返验收
   :id: c9805758-d0e7-4d3d-9e71-85251b817af2
   :status: active
   :implements: 23238e16-5bde-48b4-96c9-f02edba83cf9

   Git index 中技能文件均为普通文件且没有 gitlink，docs/reference 由忽略规则排除；以当前暂存树作为受检输入。正式 gitlink 检查验证当前子模块集合；test/modules/toolkit-script/ts_conversion.test.ts 的真实脚本场景验证双链往返及源文件只读，前端 setup 与 extension 行为测试验证安装字节及资源源点读取。架构检查和需求结构检查分别报告结果。

.. interpretation:: 唯一有效解读
   :id: c20c846a-557e-4fe7-8ed0-ba72f195689e
   :status: active
   :implements: 638c682e-d34a-4136-8e59-44ec8e540131, d091395a-d095-4443-8fa0-150575a801f3

   出发点：原文要求纠正的是需求被断章取义后，错误解读仍能通过形式门禁进入设计的问题。
   解读角度：从原文到产物的每次转换，都需要可核对的完整依据和评分意见。

   推导：保全原文不能阻止授权纠偏，因此允许直接编辑，由 Git diff 留痕。
   唯一有效解读约束排除并行的矛盾结论；UUID 减少后续改号。
   UUID 是稳定条目身份；检视 key 使用原生正文与关联内容指纹，内容变化后旧意见失效。
   解读必须写明出发点、角度、推导和明确结论，决策必须说明必要性与取舍，不能以覆盖表或评分记录代替这些内容。
   关系两侧全文进入检视上下文；正文或关系变化使旧检视失效。
   检视结果应驱动纠偏。逐项核对要求、正文、实现和实际验收；发现必需项不一致、缺失或缺证时，记录依据、事实和纠偏动作，按有效要求修改实际偏离的正文、设计、代码或测试。授权变化由用户原文进入需求图。修复后重新领取当次正文与实现证据，验收合格才清偿。
   已无用途的归档可以集中清除，历史由 Git 保留。

   结论：用同一需求图贯通原文、解读、决策、设计、实现和验证。
   OpenSpec 四工件和强制归档是否保留由其实际价值决定，不能成为额外的重复权威。
   RST、结构化解析器、检视协议与下述阈值是方案选择；内部 CLI 统一转接是原文明确要求。

.. source:: 审计低分使用棘轮
   :id: 4f87da28-7355-45f8-908e-36b6766ad491
   :status: active
   :source: 当前会话用户消息

   1. [需求检视] 存量低分按 Git 基线维持或改善，新增低分轴及分数下降阻断。

.. interpretation:: 存量低分与新增偏差
   :id: 620e1c04-a9fe-41c5-b047-173635e5fb85
   :status: active
   :implements: 4f87da28-7355-45f8-908e-36b6766ad491

   用户要求 Git 门禁允许保留已经进入基线的低分项。现有意见按条目和评分轴记录偏差，以同一粒度比较可防止用一个轴的改善抵销另一个轴的回退。评分记录、纠偏意见及严格验证继续表达完整现状。

.. interpretation:: 单一实现覆盖完整追踪链
   :id: f1050879-e529-4c66-897c-4aa3af033e3f
   :status: active
   :implements: 0b5a5972-7e7e-4371-92a2-bc9d12cfe976

   从独立安装和消费两个方向核对迁移。构图、上下文、影响分析、检视、证明、欠账比较和可执行规范依赖同一份正文与关系，拆出后应由同一个 npm 包提供。架构图锚定、架构与需求及代码的对齐和审计均依赖同一 Git 输入，应由包统一解析与校验。项目提供模型文件、术语检查和场景执行。清除 Python 直接依赖也涉及开发环境和测试证据检查，原有断言诊断及 Git 输入隔离继续有效。

   审计的可用性和是否阻断验证需要分开控制。关闭时跳过审计，开启时提供检视和诊断，强制时执行审计门禁。BDD 单独控制场景提取、校验、覆盖和执行，是否强制全部暂存独立控制，关闭后允许保留工作树草稿，暂存区审计仍按已暂存内容判断。

.. decision:: 统一需求图
   :id: b616041f-b3d5-4fad-80eb-9de1d4b206ce
   :status: active
   :implements: c20c846a-557e-4fe7-8ed0-ba72f195689e, 620e1c04-a9fe-41c5-b047-173635e5fb85, f1050879-e529-4c66-897c-4aa3af033e3f

   已有能力：Git 保存正文变化；LikeC4 是架构权威；旧 SQLite 检视提供源码与架构全文、输入绑定及失效检查，旧 OpenSpec 强制四工件重复描述意图。

   选择独立 TypeScript 包 ``@lilysandros/requirements-trace``。复用已有的图查询、检视、Git 基线与 Cucumber 实现，以 tree-sitter-rst 提供指令、字段和正文范围。将节点转换为需求数据并生成 HTML，保留正文、关系、位置与指纹的含义。
   原有需求格式已包含六层条目、投影和可执行场景。直接复用 ubproject.toml 和 RST 避免迁移作者数据，移除解释器桥接使独立包和项目共用一次解析。
   pnpm 按锁文件安装 npm 发布版。独立包的 GitHub Actions 在主分支构建、测试和打包，通过 npm 可信发布上传新版本。项目根 CLI 接入架构和需求命令，保留项目专用的生命周期、目录与哈希站点规则。
   审计、BDD 和强制全部暂存的开关与工作流放在同一份 ubproject.toml 中。独立包按受检树加载配置，使根 CLI、提交检查与 CI 使用相同语义。普通和严格验证共用缺口比较，严格验证使用空基线。

   取舍：继续扩展旧系统需要自研关系图和评分状态；继续强制 OpenSpec 产生重复权威。
   因此先接通新系统并验证真实失效行为，再移除旧门禁和实现；旧规范按能力域渐进迁移。
   源码及 LikeC4 必要片段的提取、Git 输入绑定由独立包读取 [需求图]，不再依赖第三方许可或公开仓库身份。
   原文差异使用标准 Git，关系影响使用项目 impact，不自研差异算法。
   完整审计不能通过合并正文、删减覆盖或分片规避限制。环境采用下文原生目录设计，严格构建通过不代表完整检视可用。
   复用三个现有评分轴、逐轴阈值和 Git 欠账基线。每轴采用 0 至 5 六个离散档位，4 为合格下限。0 至 3 区分矛盾、核心缺失、关键缺口和局部必需项缺口；4 和 5 都要求必需项全部满足，4 保留编辑性建议。普通验证比较低分义务进退，严格验证使用全量分数。允许事务登记低分，以便保留真实发现和纠偏依据。

.. design:: 文档需求图闭环
   :id: 96840b50-0dbe-41d9-8805-e7613236017f
   :status: active
   :implements: b616041f-b3d5-4fad-80eb-9de1d4b206ce

   独立包读取 RST、TOML 和绑定，生成 needs.json、HTML 和场景块，并承担索引、影响分析、评分、证明和 Git 欠账比较。检视记录绑定正文及关联上下文指纹。

   ``[workflow]`` 中的 ``audit`` 取 ``off``、``on`` 或 ``required``。关闭时不读取评分文件、不领取、不登记、不清理证明。开启时审计问题进入 ``debt status`` 的 ``audit.findings``，验证给出提示。强制时执行下述检视欠账规则。布尔值 ``bdd`` 控制场景提取、校验、覆盖与执行。关闭后代码块保留在文档中，显式 BDD 命令报告跳过。每个 Git 输入使用自己的配置，旧快照缺少开关时沿用强制审计与开启 BDD。结构约束始终生效。

   布尔值 ``require_all_staged`` 默认开启。提交门禁和 ``verify index`` 使用暂存区配置。开启时，架构治理范围内的未暂存修改、删除及未跟踪文件会阻断验证。[Toolkit 仓库] 关闭此开关，允许部分暂存。暂存区验证只使用同一 Git 树的架构、代码和需求正文，保留工作树草稿。检查期间受检树发生变化仍失败。格式、类型等工作树检查继续独立执行。

   [Toolkit 仓库] 在 RequirementsCli.run 调用独立包，传入术语检查与 BDD 执行入口。独立包从同一 Git 输入聚合 LikeC4 模型、规范归属和 TypeScript 声明，检视正文直接使用该模型的元素与关系片段。架构命令对照真实模块导入检查依赖边。关闭审计后，缺失的锚定目标与错误的代码声明类别仍使结构检查失败。源码锚定覆盖该调用及集成测试，独立包内部实现由该包的类型声明和行为测试约束。

   所有下游条目使用原生 implements 关系指向上游，节点类型表达转换环节。
   每条 implements 关系由下游条目检视，项目 context 只返回该条目自身及其直接上游全文，不展开下游、兄弟条目或传递闭包。节点自身质量和前向依据一致性在同一次评分中检查，不新增重复检视记录。项目 receipt 绑定自身及直接上游正文和前向依据集合；下游变化不使上游证明过期，检视意见更新也不沿图继续传播。检视与查询使用同一 [需求图]。
   原文直接修改、关系重定向及评分标准变化均要求重新检视。
   启用审计时 CLI 使用同一套评分标准与阈值。待检视报告保留评分轴、理由与纠偏建议。强制审计的普通验证按条目和评分轴对照 Git 基线放行存量低分及其改善，阻断新增低分轴、存量轴分数下降和通过撤下有效证明规避偏差。严格验证报告全部低分。达到阈值的编辑性建议保留在正式意见中。评分标准变化按指纹使旧证明过期，历史评分不换算。
   设计层的代码与架构锚定保存在 bindings.json；TypeScript 官方 AST 与既有 LikeC4 解析器定位直接关联对象，按审计收敛设计投影必要片段，经标准 needs.json 与 needimport 进入同一图。元素外声明的直接关系须按结构定位，不能用导入整个模型代替定位。其他层不增加代码锚定或跨层上下文关系。
   程序生成的导入片段只承载受审正文与指纹，不因为生成过程再成为独立语义审计主体。实现状态和行为验收仍须有实际依据，不能以自动生成的描述声明功能完成。该适配层不新增第二个 RST 解析器。
   每次正式 CLI 调用使用独占输入目录和本次生成的导入文件，结束释放目录；并发检查各自读取自己的正文。

   登记入口先按受检树的配置校验 stdin，校验通过后才生成架构及代码投影并构图。非法登记输入直接交付输入诊断并释放独占目录。
   构图、场景提取及绑定校验使用本次调用生成的同一份投影文件。
   正式 verify HEAD 或 verify index 通过原生 Git tree/blob 独立选择全部受审输入；工作树修改不能替代或阻挡 HEAD 判断，检查期间所选 tree 变化直接失败。
   结构、评分标准、正式意见、全部 C4 文件及所绑定源码均纳入该一致性边界，不接受工作树修补替代已提交证明。
   原生 Git 管理合并、重写和意见 JSON 的同树传输。原子领取全文与一次性令牌、事务登记、主体覆盖与快照绑定必须保留；仅替换存储载体不能取消这些审计协议。强制 change/archive 和旧二进制正式账本不再使用。
   TypeScript 官方 AST 保留架构声明存在性和边界检查；独立编码纪律、依赖方向、冻结旧产品及测试指标门禁继续执行。旧 Scenario 聚合预算随旧审计删除，后续能力批次再将所需逻辑合同迁入统一图。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 检视依据随需求关系变化
        场景: 作者正文变化只传播到直接下游
          当 读取带有两层依据和自身设计投影的检视上下文
          而且 将设计投影与直接依据正文分别修改后生成检视简报
          那么 设计投影变化只更新设计自身指纹，直接依据正文变化只更新依据指纹
          而且 两次修改均不改变验证条目的检视简报
        场景大纲: 审计和 BDD 按独立开关生效
          当 在隔离工程设置审计为 "<审计>" 和 BDD 为 "<BDD>" 后检查错误方言
          那么 待审条目为 <条目> 项且方言检查结果为 "<结果>"
          例子:
            | 审计     | BDD   | 条目 | 结果      |
            | off      | false | 0    | fulfilled |
            | on       | false | 1    | fulfilled |
            | off      | true  | 0    | rejected  |
            | required | true  | 1    | rejected  |
        场景大纲: 由暂存区配置决定是否允许保留草稿
          当 在暂存区设置强制全部暂存为 "<开关>" 后保留源码修改和未跟踪文件
          那么 暂存区验证结果为 "<结果>" 且保留工作树草稿
          例子:
            | 开关  | 结果      |
            | true  | rejected  |
            | false | fulfilled |


.. implementation:: 低分诊断进入正式验证和待纠偏清单
   :id: 9fdf7d80-4e79-498e-8e86-b56adeb43e62
   :status: active
   :implements: 96840b50-0dbe-41d9-8805-e7613236017f

   RequirementsVerdict 根据同树评分配置给出低分轴、分数、原因和纠偏建议。RequirementsDebt 在现有 Git 欠账比较中核对同条目同轴的分数，并检查有效证明回退。RequirementsReview 通过待审查询显示需要纠偏的意见并允许重新领取。正式记录沿用原有令牌、事务和指纹协议。

.. verification:: 登记偏差后从失败到修复复审
   :id: 5e33610b-68b1-48cb-ac12-b945469f2442
   :status: active
   :implements: 9fdf7d80-4e79-498e-8e86-b56adeb43e62

   在独占 Git 工程通过正式入口领取和登记单轴低分，检查待审含纠偏意见。新增低分、存量分数下降和撤下意见触发棘轮，未变的存量低分通过普通验证并由严格验证报告。修正偏差并重新领取，确认合格评分清除该义务。

.. interpretation:: 审计协议无损保留
   :id: 359e5305-fd2c-4f0f-b324-365bad6800fc
   :status: active
   :implements: 770b3b75-431d-408a-b906-46897a16db1f

   1. [需求检视] 领取通过 CLI 原子交付受审全文及难以伪造的令牌，将阅读上下文与登记资格绑定。
   2. 令牌消费、事务及持久化按直接关联的 [决策] 和审计协议组织，登记时核对领取快照。

.. decision:: 复用原生图并保留窄审计协议
   :id: ac284ea6-39ad-4231-a09c-fbedf8a1d6bf
   :status: active
   :implements: 359e5305-fd2c-4f0f-b324-365bad6800fc, b7e4a1c9-2d63-4f18-8a75-6c0e9d3b5f24

   独立包读取正文、关联与标准数据，内部 graph/brief/verdict 层承担指纹、评分校验和一次性令牌协议。候选是恢复整套旧治理，或只补图工具缺少的审计协议。选择后者：复用 Node SQLite 事务和密码学随机数保管 worktree 私有领取状态，项目 verdict 保存评分，同树 receipt 保存领取、快照与覆盖证明。正式门禁同时验证两者，不恢复旧图解析器、复杂度算法、二进制正式账本或 OpenSpec 工件流程。

   快照记录领取来源，并约束每次命令内部的输入一致性；跨命令有效性由受审内容与标准决定。要求整个暂存区在领取到发布之间完全不变会把无关修改变成重新检视，超出直接关系范围，因此取消这一限制。保留随机令牌、一次消费、内容变化拒绝和事务登记；待发布意见同样按当前受审内容判断是否可发布。

   已有数据库凭据保存快照、指纹及关系覆盖，登记也已自动补齐正式意见的机器字段。选择让领取输出只交付提交所需的条目身份和令牌，提交 schema 只要求实际由检视者填写的评分意见；完整凭据继续由工具校验并写入正式证明。重复传输机器状态及要求模型抄写工具生成字段没有新增检视价值，只增加输入输出 token。RequirementsReviewStoreTest 核对跨进程单次消费和待发布事务，RequirementsSourcesTest 通过根 CLI 验证领取后正文变化会使证明过期。

.. interpretation:: 使用正式输入抑制审计旁路
   :id: 63384e0e-6daa-482e-8ed2-f6798daea3e2
   :status: active
   :implements: 30dfc368-ce9b-4b86-abde-bcd1c85937df

   用户要求使用正式输入并禁止凭空假设工具限制。检视意见按 CLI 的输入合同提交，格式和转义交给原生序列化器，正式证明由 CLI 生成。入口校验输入权限与字段，操作规则约束提交途径。任何额外封装的必要性应以正式入口可复现的缺口为依据。

.. interpretation:: 无效审计条目随自动流程持续清理
   :id: 7b0a26bc-dbc6-4cdb-9e69-f984f3a52586
   :status: active
   :implements: 69c16677-95b4-4903-80c9-472e7f52ace7

   出发点是已从受检图消失或不再受审的正式意见、领取证明和私有凭据仍会留下来，日常登记和检查只增加新证明。完全无效指主体已不在当前受审图中，证明失去对应条目；条目仍在图中但正文、覆盖或标准变化的证明需要重新检视，不属于这一类。

   结论是清理必须接到现有审计自动流程里持续执行，不能只靠单独的 reconcile 或 rebase 收尾。只读 Git 树检查如何对待已提交残留，由下游决策确定。

.. decision:: 工作树审计持续清理无效证明
   :id: 4e2602b0-8ba5-438e-ac9a-e0387938a39f
   :status: active
   :implements: 7b0a26bc-dbc6-4cdb-9e69-f984f3a52586

   已有 reconcile 删除工作树中已从图消失的证明，verify HEAD/index 把残留当完整性错误。候选是继续只在手动 reconcile 和 rebase 收尾时清理，或把同一清理接到每次工作树 review 协议和默认工作树 verify。选择后者，使领取、登记、状态查询和日常 verify 都会收敛无效证明。

   HEAD 与 index 检查保持只读，这些树里的残留仍失败，提交必须带上删除。工作树已无对应文件则跳过；现存文件与受检输入字节不同则拒绝覆盖。不自动暂存、不改写提交。过期但仍对应在图条目的证明只失效，等重新登记覆盖。

.. decision:: 复用原生序列化和严格提交 schema
   :id: 4c578e4c-4427-4455-bc1d-5a42cfb515fe
   :status: active
   :implements: 63384e0e-6daa-482e-8ed2-f6798daea3e2

   已有 record --stdin 使用 JSON.parse、Zod 和 Ajv，audit 已输出不含机器字段的 verdict_schema；PowerShell ConvertTo-Json 和 JavaScript JSON.stringify 能处理引号、换行、中文和反斜杠。实际缺口是 record 先补写机器字段再验证，提交者带入的这些字段会被静默覆盖，外层额外字段也会被 Zod 去除。选择复用 audit 的提交 schema 先验证原始 verdict，外层改用 Zod 严格对象，再生成并校验正式记录；失败保持整批事务零消费。相比新建转换器或 MCP，现成入口已能完成输入，新增转发层没有价值。操作规则禁止手写及落盘临时输入和直接编辑正式产物；工具校验负责字段和事务边界，真实阅读与逐项检视继续按技能执行。

.. design:: 原子领取与正式证明
   :id: e0be7742-fd1d-45bd-9c7f-7bb129150adb
   :status: active
   :implements: ac284ea6-39ad-4231-a09c-fbedf8a1d6bf, 4c578e4c-4427-4455-bc1d-5a42cfb515fe, 4e2602b0-8ba5-438e-ac9a-e0387938a39f

   requirements review audit 从同一 index 快照取得全文与评分标准，事务签发 256 位随机令牌后才统一输出。record --stdin 逐项校验令牌、受审条目及直接上游正文、所属投影、关系覆盖及标准；领取快照保存来源，无关暂存或提交不使令牌失效。每次命令开始和结束仍校验本次 HEAD、index、tree、合并父节点未变，拒绝执行期间混合输入。完整数组通过 schema 检查后才在同一事务消费令牌并记录待发布意见。独立事务使用 SQLite 原生五秒忙等待串行化，超时失败；同一令牌争用只允许一次消费成功，重复、跨条目和内容过期不得登记，批量失败不得部分消费。正式意见和 receipt 由同一待发布记录原子写入各自文件；中断后可通过 publish 重试，发布依据当前受审内容、覆盖和标准复核，证明不完整时门禁保持失败。

   AGENTS.md 只导航正式入口，需求追踪技能描述分层与受检输入，内容检视技能描述领取全文、逐轴评分和事务登记。三处指引引用同一协议及评分标准，不再各建一个只有文件名的设计节点；正文按文档类型提及，不扩张受支持的代码锚定格式。

   读取 index tree 时，将 Git 当前选择的 index 复制到根 _build/git 下本次调用的独占目录，以 GIT_INDEX_FILE 交给原生 git write-tree；成功和失败均释放本次副本。并发读取不争用主 index 的写锁，不改动主 index，不增加锁协议或重试。领取和登记仍校验实际 index tree，独占副本不放宽输入一致性。行为验证同时运行四路正式领取，核对各路结果、主 index 不变以及各自临时目录释放；SQLite 验证独立领取可串行完成、同一令牌只有一次消费成功及超时失败。

   audit 的 documents 按 UUID 保存本批次自身及直接上游作者完整正文，每份正文只输出一次；projections 只按设计 UUID 保存本批作为主体领取的设计自身投影，作为上游出现的设计不输出投影。reviews.context 通过 anchor 与 related 中的 UUID 引用正文；自身投影进入主体指纹，上游指纹只含作者正文及元数据。完整评分标准与 verdict_schema 在批次顶层共享，body_tokens 以 cl100k_base 统计去重后的正文及本批自身投影，只表示正文用量，不冒充包含协议包装和评分输出的总 token。领取不截断全文，不要求为任意 token 阈值拆分规范。context 单项查询分别返回作者全文和自身投影；影响分析仍独立提供多跳导航。

   分词词表在 audit 或 size 实际统计正文时加载。状态查询、登记、发布和欠账检查按各自使用的依赖启动。检视回归输出逐次真实 CLI 调用的命令与耗时，定位重复初始化、构图及锁等待的成本。

   对外 ticket 只含 id 与 token；快照在批次顶层保留一次，完整凭据保留在数据库及正式 receipt，不逐条向模型重复输出。对外 verdict_schema 只描述评分轴、理由、建议及可选检视说明；schema、need、criteria、criteria_fingerprint 和 reviewed_fingerprint 由 record 从有效凭据生成，不要求检视者填写。正式评分校验仍使用完整存储 schema，凭据校验、事务消费及发布行为保持一致。本设计只绑定领取登记入口及直接的令牌、意见和发布合同，不额外收集私有数据库行及诊断中间类型。

   record --stdin 的提交对象只能由本次 audit 的 ticket、verdict_schema 和实际检视意见经原生 JSON 序列化后即时管道输入；不得手写、编辑或保存临时审计输入 JSON，不得从 verdict 或 receipt 反向拼装输入。CLI 使用与 audit 输出相同的提交 schema，在构建需求图前校验完整数组、严格外层和各条原始意见，拒绝额外字段和正式存储格式。校验通过后再核对令牌与受检内容、补齐机器字段；整批失败不消费令牌或发布文件。正式格式及指纹仅由有效凭据生成。引号、换行、反斜杠与中文由原生序列化器处理，不能据此臆造 CLI 限制。AGENTS 与两项技能统一规定此操作方式。转换器或 MCP 封装只在实际复现入口缺口且符合用户授权时采用，仍须调用正式 CLI。

   正式 verify HEAD/index 将图、配置、标准、意见及证明从相应 Git tree 载入根 _build 独占目录，源码导入同一 tree；工作树修改不能替代或阻挡 HEAD 判断。项目 CLI 只读图与 `.pharaoh`，裸评分不能取得有效领取证明。作者正文或主体覆盖、关系、标准变化使证明过期；自身投影变化只使所属设计证明过期。源码与架构的未绑定清单只辅助查漏，已声明目标严格校验；报告作者正文与投影的真实审计尺寸。原生 Git 传输可保留匹配证明，失配必须待审；继承只读取当前树、直接父及所属 rebase 输入。

   status 输出首次审计、正文变化、覆盖变化、标准变化及意见失配；receipt 保存主体身份、关系及正文摘要，定位 added/removed/modified，摘要只用于诊断，授权仍绑定原生正文与标准指纹。发布在 SQLite 写事务内串行执行原子文件写入；失败保留待发布记录，重试不会消费新令牌或删除随后登记的意见。pre-rebase 仅保存本次原 HEAD；post-rewrite 先建立环境，校验 Git 提供的旧新 HEAD 映射后执行有限继承。reconcile 不扫描祖先，不自动暂存、改写提交或合并；多份匹配输入的意见冲突保持待审。

   已过期的待发布记录保留并明确提示重新领取，不阻塞其他受审内容匹配的意见发布。每次工作树 review 命令和默认工作树 verify 都会按当前受检图移除已删除或不再受审条目的正式意见、领取证明和私有凭据；工作树已无对应文件则跳过，现存文件与受检输入字节不同则拒绝覆盖，不自动暂存。verify HEAD/index 与 debt status 保持只读，这些输入中的残留证明仍阻断。条目仍在图中但证明过期的文件留待重新登记覆盖。历史由 Git 保留。

   ``review reconcile --relocate`` 以当前 HEAD 的有效证明和已暂存的迁移为输入。作者正文、直接依据、关系、评分标准和对齐后的投影一致，且暂存树仍保留原证明和意见时，保留评分及理由并发布当前指纹。行为测试通过正式入口验证纯搬迁可以继承，导入目标或架构文件集合变化时保留复审义务。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 检视令牌的整批事务
        场景: 一个无效令牌使整批拒绝且保留合法令牌
          当 登记一组包含无效令牌的检视意见，再用原令牌登记
          那么 失败的整组意见不留下待发布记录，原令牌只产生一次待发布记录

   Windows 子进程保留系统原生 APPDATA 与 LOCALAPPDATA，分别供包管理器读取用户配置与定位原生缓存；不改写用户目录。根检查保持 pnpm 工作区上下文，避免 --ignore-workspace 使每个并发子检查重复触发依赖安装。

.. implementation:: 严格区分检视提交与正式存储
   :id: 796d8084-9787-457e-a300-e6a78e03b6d9
   :status: active
   :implements: e0be7742-fd1d-45bd-9c7f-7bb129150adb

   RequirementsReviewBrief.submissionSchema 为 audit 输出和 record 原始输入校验提供同一份提交合同。RequirementsReview 对外层使用 strictObject，在补齐正式字段前以 Ajv 校验提交 verdict，拒绝正式存储字段和其他额外属性；通过后沿原有凭据、完整存储 schema、事务消费与原子发布链执行。AGENTS 和两项技能统一使用原生序列化即时管道，不产生临时审计输入文件。

.. verification:: 正式入口拒绝越界字段并保留检视文本
   :id: a0d40edc-c81f-4bef-9c55-e7f41a570640
   :status: active
   :implements: 796d8084-9787-457e-a300-e6a78e03b6d9

   requirements_sources 的真实 CLI 回归逐项提交机器字段及额外外层属性，要求非零退出且不发布正式文件；随后用相同 ticket 提交原生 JSON.stringify 生成的合法意见，验证前述拒绝未消费令牌。检视正文包含双引号、单引号、反斜杠、换行、中文与 emoji，登记后比较全部评分轴原值，验证转义和正文完整保留；既有重复消费、批量失败、发布恢复、Git 继承和 HEAD/index 验证继续执行。

.. verification:: 原生工具与文档配置验收
   :id: d2222e81-edec-451b-b808-fefe95ba4235
   :status: active
   :implements: 2f89ffe8-9c5c-4880-8d5b-10dcb730c25b, 2bc177e3-b91f-46d2-8dc0-b62ec08b6125, 0e304048-d922-4b0c-9fc7-c2e7ab6f7802

   配置验收执行根 TypeScript、ESLint、Knip、Vitest 和 requirements:build 正式入口，读取实际配置并核对退出码；requirements:build 必须在严格警告模式下生成完整 needs.json 与 HTML。pnpm 环境使用冻结锁文件，hooks 行为测试的独占工程同样建立独立工作区和锁文件。本地 Schema 由配置检查直接读取。

   治理行为测试从指向独占夹具的目录联接启动死代码检查入口，验证可达模块通过，并核对原生 Knip 报告指出实际的死文件和未使用导出。

.. interpretation:: 维护者开源文档结构与 PR 格式
   :id: 8a7e4df6-41e9-48ce-9579-dbb25ef48de4
   :status: active
   :implements: 2488f326-090f-4802-a37e-47d57df6bf70

   出发点是用户要求按开源项目规范审视文档组织、确定格式，并明确只开源、不接受外部 PR。从读者入口与维护职责推导：公开文档应清楚说明产品能力和使用方式，内部维护 PR 仍需一致、明确的格式；不得因开源身份凭空引入外部贡献或安全治理流程。

   结论是文档职责与格式必须确定并可检查。具体目录、标记语言、格式器、PR 标题规则、章节和检查方式均为设计选择，需由决策说明必要性与取舍，不能冒充用户逐项指定的要求。

.. decision:: 单一公开入口与维护者 PR 门禁
   :id: 0d7ca088-affe-4548-a689-a516a442c978
   :status: active
   :implements: 8a7e4df6-41e9-48ce-9579-dbb25ef48de4

   已有 README、产品文档、requirements 图、OpenSpec 待迁移规范、Prettier、LikeC4 和 GitHub Actions。候选是新增完整外部贡献治理，或只建立维护者入口与 PR 格式门禁；选择后者，避免为纯本地 CLI 引入安全报告、行为准则和外部贡献承诺。旧 OpenSpec records/archive 与 requirements 重复且无现行消费者，删除而不迁移为第二套记录。

.. design:: 文档格式和 PR 校验实现
   :id: 96b330a6-3ebb-422a-a237-952de74fbd1b
   :status: active
   :implements: 0d7ca088-affe-4548-a689-a516a442c978

   根 README 保留项目定位、安装、检查和文档地图；产品正文由 res/QuillKit 普通文件提供，版本由本仓库提交确定。新增 `.github/pull_request_template.md`，固定变更、验证、追踪、风险四个章节。新增 PullRequestFormat CLI，使用 Zod 读取 GitHub event JSON，校验 Conventional Commits 标题、四章节顺序和非空内容；ci workflow 的 pull_request tools job 调用同一根 script。格式脚本和 CheckConfiguration 同步检查 README 与 GitHub Markdown，格式回归测试覆盖通过和拒绝边界。LikeC4 模型登记模板、CLI、工作流和测试；requirements 继续由独立包构建，OpenSpec 仅登记待迁移规范。

   .. code-block:: gherkin

      # language: zh-CN
      功能: PR 文档格式门禁
        场景: 有效标题和四项完整正文通过
          当 检查标题为 "fix(canvas): preserve anchors" 的 PR 正文
            """
            ## 变更
            保留显式锚点
            ## 验证
            生成首帧
            ## 追踪
            Canvas 出图合同
            ## 风险
            既有示例构图变化
            """
          那么 治理门禁通过
        场景: 有效标题仍要求非空验证章节
          当 检查标题为 "fix(canvas): preserve anchors" 的 PR 正文
            """
            ## 变更
            保留显式锚点
            ## 验证
            ## 追踪
            Canvas 出图合同
            ## 风险
            既有示例构图变化
            """
          那么 治理门禁仅报告 "PR 正文章节不得为空：## 验证"

.. implementation:: 公开文档结构与 PR 门禁
   :id: 3d79fc70-a490-4d47-855a-afa859515a4b
   :status: active
   :implements: 96b330a6-3ebb-422a-a237-952de74fbd1b

   删除 openspec/records 与 openspec/changes/archive，移除对应架构元素；更新 README、AGENTS、package scripts、格式配置、CI 工作流、模型和测试。PR 模板及校验 CLI 只约束维护者内部 PR，不声明外部贡献支持；不新增 SECURITY、CONTRIBUTING 或 CODE_OF_CONDUCT 文档。

.. verification:: 文档结构和 PR 格式验收
   :id: 6094ad0b-2a4f-4579-b53c-e8567f5e596b
   :status: active
   :implements: 3d79fc70-a490-4d47-855a-afa859515a4b

   验收执行需求结构检查、严格需求构建、LikeC4 架构检查、Prettier 格式检查和 PR 格式行为测试。测试验证合法标题与四章节通过，标题不合规、章节缺失、顺序错误和空章节拒绝；外部 null 正文在 schema 边界转为 Option 并拒绝，空格不作为空值。工作流验证 pull_request tools job 调用格式入口。源码实现指向对应 design，文件级测试指向被测 implementation。格式范围核对包含 README 与 GitHub Markdown，与实际 Prettier 脚本一致。旧 OpenSpec 文件删除后不得存在模型或文档引用；HEAD 正式审计读取完整图，仍按实际追踪与检视缺口判定。

.. interpretation:: 公开资料白名单
   :id: ebca3961-c20e-4286-8d60-4e1cb10c468a
   :status: active
   :implements: 170132a3-9ff5-448e-b336-c3940cc8a1b3

   出发点是用户明确列出了可公开内容的白名单。从内容归属推导：公开接口、格式、可观察行为、公开资料和 Toolkit 自身实现可以保留，其他内容不能因已经在仓库中就自动获得公开资格。结论是按这五类内容核对公开正文与资料；具体文件的归属和处置应依据其实际内容，不增加原文没有要求的读者或审批条件。

.. interpretation:: 旧版行为参考使用补丁分支
   :id: dfc962c0-87d2-4619-a07b-227a741c8f3d
   :status: active
   :implements: fc483c30-d645-45d4-9a1e-50c18389b797

   用户指定跟随游戏更新并包含修复的旧版分支作为旧版行为依据。现役依赖与历史参考分别核对。如果旧产品副本可从 Git 追溯且现役构建、执行和测试均不依赖它，移除主线副本和对应文件归属。调研旧版行为时读取补丁分支，现行合同仍由需求图和 LikeC4 确定。

.. decision:: 公开合同与参考代码边界
   :id: 7ea5f5d9-2d24-4f3e-90fa-17aae0366a9c
   :status: active
   :implements: ebca3961-c20e-4286-8d60-4e1cb10c468a, 3914e1f5-53f4-403e-b7c4-422b52a6a2ce, dfc962c0-87d2-4619-a07b-227a741c8f3d

   必要性是按原文五类白名单判断公开内容，并维持参考区首次引入的冻结边界。已有 LikeC4 文件归属与 Git 历史足够表达边界。候选为因文件已经存在就整体放行，或依据内容及直接来源逐项归类；选择后者。留存快照的冻结基线使用首次引入节点。复用现有模型与检查入口，SDK 数据接入和 Canvas 业务验收由各自能力合同确定。

   冻结用于保持留存参考文件的原文。相比一律冻结删除，使用 Git 原生 diff 拒绝新增、修改和类型变化，已获授权的删除经正常源码和架构检视；有冻结声明的受检树重新引入参考文件时继续核对原基线。

   仓内快照与远端补丁分支持有不同版本。现役产品不消费该快照，选择删除副本并通过 Git 读取补丁分支。这样查阅可以直接覆盖游戏更新和修复，同时可从主线历史追溯快照中的旧目录结构及测试。

.. design:: 参考区内容与冻结
   :id: b62f6b1f-914f-4009-8b99-b3c8feb97bc9
   :status: active
   :implements: 7ea5f5d9-2d24-4f3e-90fa-17aae0366a9c

   公开正文与资料依据原文五类白名单及直接来源逐项核对，架构文件归属用于定位内容。旧版行为参考使用远端 fix/canvas-spine 分支，具体行为引用可追溯到补丁提交。主线删除 legacy 文件及其 LikeC4 文件归属、关系和视图。CheckLegacyFreeze 在模型无 freeze 声明时拒绝受检树中出现旧参考文件。历史受检树中有 freeze 声明时，固定提交或首次引入节点为基线，检查用 Git diff 拒绝新增、修改和类型变化并允许清理删除。旧实现仅供阅读。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 冻结历史参考区
        场景: 已冻结的参考文件在暂存树中被修改
          当 将已冻结的参考文件 "legacy/behavior.txt" 修改为 "已改写参考" 并暂存
          那么 治理门禁仅报告 "legacy/behavior.txt: 旧版参考区已冻结，禁止修改（基线 受检基线）"

.. implementation:: 参考代码与现役合同
   :id: a601bdee-d6f1-499d-8042-8c4ed7d920e3
   :status: active
   :implements: b62f6b1f-914f-4009-8b99-b3c8feb97bc9

   主线使用远端 fix/canvas-spine 阅读旧版源码及测试。Git 提交 adfc94be 可读回删除前的仓内参考快照。主线的产品与测试保留现役目录和夹具，旧参考文件和对应 LikeC4 元素已移除。根检查和提交门禁共用 CheckLegacyFreeze，在无 freeze 声明的主线上拒绝重新加入旧副本。历史冻结检查和公开资料白名单仍按各自合同执行。

.. verification:: 公开合同与参考边界验收
   :id: c607b152-3385-4996-a903-48cc72547c38
   :status: active
   :implements: a601bdee-d6f1-499d-8042-8c4ed7d920e3

   内容检视依据原文五类白名单及直接来源，公开内容的归类与冻结行为分别报告。test/modules/tools/legacy_freeze_rules.test.ts 验证首个提交或后续提交首次引入、index 引入、后续新增和改写拒绝、删除不掩盖同树新增、删除后重新引入仍沿用原基线，以及提交门禁实际拦截。迁移删除案例通过真实 Git 仓库、门禁使用的 index 冻结检查、实际提交及 HEAD 冻结检查，验证删除和架构节点移除被正确接受；测试只创建独占夹具，不运行旧产品或旧测试。主线移除快照的验收还核对补丁分支与旧快照均可由 Git 读取，扩展、预览和架构在不含参考副本的工作树完成构建，Canvas 转换和 CPU 渲染继续通过相关测试。需求结构、严格文档构建与 index/HEAD 正式检视分别执行；内容归类必须提供相应正文和来源证据。

.. interpretation:: 审计收敛原则
   :id: b7e4a1c9-2d63-4f18-8a75-6c0e9d3b5f24
   :status: active
   :implements: 3f9d2c41-7a6b-4e52-9c8d-1b4f7a2e6d03

   出发点是审计必须收敛；原文同时限定了追踪层次、修改触发范围、必要正文、欠账与令牌。从这些边界共同推导，不能用扩大正文、增加关系或为审计产物再建立审计的方式解决缺口。

   审计成本指模型读取、输出和重复检视消耗的 token；纠偏须检查领取内容是否必要、是否重复以及检视是否越过直接关系。开发工具计算量只需避免极端开销，减少构建次数不能代替 token 成本收敛。

   追踪依次为原文、解读、决策、设计，设计分别关联架构与实现；只有设计层持有代码锚定，不跳层绑定。一次正文修改检查自身与直接上下游的一致性，不自动级联；若发现不一致并实际修改了相邻正文，该次修改才触发它的直接关系检查。

   上下文按对象收集最小必要信息：实现为类、方法的壳及 docs；架构为直接相关元素本身全文，子级只留摘要且不下钻；设计及其上游为锚点名称、正文、标签等必要信息。锚定只支持能结构化解析且确有足够需求的对象和特定文件类型，按文件合并必要行集合；其他对象允许单向提及，不提供锚点和审计正文收集。

   程序生成的审计产物不能因自身的无约束语义产生新的审计需求。该定义不包括人或 Agent 撰写的文本；不能据此免除解读、决策、设计及检视意见本身的实质要求。

   欠账基线用 HEAD 计算；没有 HEAD 时没有历史欠账。完全未触及的历史欠账无需一次偿清，改动后的欠账按新条目判断，新增欠账不得通过；不能让历史欠账反复卡死无关工作。

   令牌必须难以伪造、仅能消费一次，并与原文在同一次操作中交付。有状态领取记录存入数据库，已消费令牌不能因重建或其他流程被错误重新启用。

   结论是用明确的分层、直接关系、必要正文和一次性领取约束审计范围；具体解析器装配、存储及比较算法由决策和设计论证，不能借实现选择改变上述边界。

后台进程静默执行
----------------

.. interpretation:: Toolkit 后台执行不抢占桌面
   :id: 6cbfd531-0e99-4390-8df3-2d3674450980
   :status: active
   :implements: 29c46ef1-3cd4-42cb-955a-567822374716

   弹窗修复归 Toolkit 自身的进程启动边界，覆盖产品及仓库后台操作的各层启动。后台操作应将输出和失败状态交回发起者，避免在 Windows 新开可见终端或抢焦点。显式请求打开的交互界面按用户动作显示。

.. decision:: 通过库的原生入口消除额外启动层
   :id: 602d4bb4-355d-471d-a68b-08cfe0bcdcb1
   :status: active
   :implements: 6cbfd531-0e99-4390-8df3-2d3674450980

   Toolkit 直接调用的 Git、需求构建与外部配置进程已使用隐藏窗口选项。tsx CLI、Windows esbuild CLI 和 Vitest 的 forks 池各自启动未设置 windowsHide 的后台进程。根脚本选用 Node 原生 --import 装载 tsx，并使用 esbuild Node API 的隐藏服务启动；Vitest 选用原生 threads 池，在同一个 Node 进程内并行执行。根 pnpm 脚本、构建输入和产物位置延续现有合同，不增加运行依赖。

   双版 Canvas 验收与变异测试分别沿用 Playwright 和 Stryker 的原生入口。使用 pnpm 版本补丁在实际子进程调用点固定窗口选项，不引入额外启动器。

.. design:: 根脚本直接装载 TypeScript 并静默打包
   :id: 349baf76-6826-45de-afa1-fc2212946cc8
   :status: active
   :implements: 602d4bb4-355d-471d-a68b-08cfe0bcdcb1

   根脚本以 Node --import=tsx 直接执行 Toolkit CLI 和预览资产入口，关闭转译磁盘缓存。统一 CLI 装配 VS Code 扩展和 Pi 包，复用 esbuild Node API 设置 ESM、Node 目标、外部模块和输出位置。根测试和覆盖率入口共用 Vitest 的线程池，保留工作单元隔离和并行执行。后台工具的输出和退出状态沿原 CLI 合同交还发起者。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 根打包脚本交付命令结果
        场景: 两个根脚本回传 CLI 的输出路径错误与失败退出状态
          当 要求开发和正式 VSIX 写到仓库根构建目录之外
          那么 两种装配模式均以同一输出路径错误拒绝

.. implementation:: 单进程装载与 esbuild 原生服务
   :id: 5f4ccbbf-0a55-4fbd-9841-5cd3ddf56a0f
   :status: active
   :implements: 349baf76-6826-45de-afa1-fc2212946cc8

   根 scripts 通过 Node 直接装载 tsx。Cli 将 VSIX 打包交给 ExtensionPackage，该入口与独立构建入口共用 NodeBundles。NodeBundles 向 esbuild Node API 传入 VS Code 扩展及 Pi 的入口和构建选项。CheckConfiguration 校验正式检查入口的实际声明。vitest.config.mjs 为测试和覆盖率启用 threads 池。

   根 pnpm 工作区与锁文件固定 Playwright、Stryker 和 VSCE 的启动补丁。浏览器、下载 worker、驱动、变异 worker、沙箱构建及打包依赖枚举在实际启动点设置 windowsHide。Playwright 在 Windows 禁用脱离式启动，强制清理直接执行系统目录中的 taskkill.exe。

.. verification:: Windows 后台打包、终端窗口与退出状态
   :id: dfe9bd54-ed05-4765-a25a-bb8605c8d0a5
   :status: active
   :implements: 5f4ccbbf-0a55-4fbd-9841-5cd3ddf56a0f

   根打包场景并发执行开发和正式两个 pnpm 脚本，验证输出目录错误沿 CLI 到达标准错误且退出码为 1。扩展集成测试加载实际 VSIX，从扩展和 Webview 入口验证工程、Canvas 和语言功能。配置检查校验 Vitest 实际装载的线程池选项，后台进程规则测试核对隐藏启动和外部解释器拒绝。CLI 与提交检查测试验证正常和失败退出状态。

.. interpretation:: 后台进程须可静态证明隐藏
   :id: 7e016fb0-b416-412c-a434-b2b76581bbbf
   :status: active
   :implements: a0d120e9-582b-475e-bc1c-cfed5e313199

   从重复出现的弹窗和明确指定的静态检查出发，约束应覆盖受维护的后台执行入口，从进程能力的导入、传递到实际启动参数进行检查，并拒绝把隐藏属性放在会被忽略或覆写的位置。显式用户交互仍遵循用户发起的动作。测试使用会被接受和拒绝的程序验证门禁，不能用配置中出现字段来代替。

   根检查从 pnpm 脚本启动 Node 时也属于这个边界。仓库的 Node 和 pnpm 设置应使该启动链静默执行，保留检查命令及其退出状态。

   启动边界覆盖解释器本身。正式 Windows 启动链必须直接运行原生程序或 Node 工具入口，隐藏选项也不能放行 cmd。AGENTS 写明唯一测试启动方式，静态检查压制源码和配置中的回潮，真实启动测试同时验收正常执行、失败传递和启动前拒绝。

.. decision:: 复用 ESLint 和现有隐藏启动入口
   :id: 9c510d05-2a54-41d5-a32d-29617c39d8e0
   :status: active
   :implements: 7e016fb0-b416-412c-a434-b2b76581bbbf

   进程启动选项需要结合实际导入和参数位置判断。源码正则会漏过别名与覆写，逐个手动修进程又无法阻止回归；复用 ESLint 语法树、作用域和 eslint-utils 的常量求值。根 scripts 使用 pnpm 的 Yarn shell 语法，复用 Yarn 解析器判断实际命令，把允许执行的工具与其他 Shell 表达式分开。CI 任务复用 HostProcess，减少一层隐藏选项不可控的第三方调度。

   锁定的 pnpm 11.1.2 脚本模拟器调用 cross-spawn 时没有传递 Windows 隐藏选项。保留模拟器及原生脚本语义，由 mise 的 Node 启动配置在 pnpm 加载前预加载隐藏启动约束。pnpm 自身的版本门禁对漂移返回错误，避免自动下载并另起版本进程。第三方启动点和 Toolkit 业务调用继续由各自门禁检查。

   Windows 的 pnpm、包工具批处理包装器及 VSCE 的 npm 枚举会引入命令解释器。复用 mise 的安装位置查询、pnpm 的 npm_execpath 和工具已发布的 JS bin，统一由 Node 直接执行。VSCE 原有受管补丁改用 execFile 与参数数组，保留完整依赖枚举。Vite 查询网络盘映射时直接执行 net.exe 和 use 参数，保留原有路径解析行为。修复由 pnpm 补丁声明和锁文件管理，环境安装自动应用。Windows Node 预加载约束在同步和异步启动前拒绝解释器请求。

.. design:: 后台进程能力及启动参数门禁
   :id: 5f36f203-ea6d-479c-a815-54ce9ac26bba
   :status: active
   :implements: 9c510d05-2a54-41d5-a32d-29617c39d8e0

   正式 Lint 检查受维护的源码、测试与 JavaScript 配置。Node 子进程与 Execa 的受管调用须使用具名导入、明确参数数组和不可覆写的隐藏选项。拒绝间接传递启动函数、动态取出受管能力、显式或隐式发起的命令解释器和 detached 选项。根 scripts 的配置检查只允许明确登记的工具、Node 直接加载文件和根脚本转发，拒绝命令替换、管道、后台脱离及任意 pnpm exec。pnpm 在 Windows 的命令适配继续由 HostProcess 按正式平台表负责。CI 由根脚本调用 HostProcess 执行检查；失败停止进入覆盖率。Vitest 配置须保留线程池。

   mise 通过绝对路径向 Windows Node 预加载进程约束，并保留调用者已有的 Node 参数。约束在异步子进程启动前拒绝 cmd，并覆盖同步 spawnSync、execFileSync 和 execSync；同步 API 的具名导入通过 Node 原生 syncBuiltinESMExports 同步约束。固定隐藏窗口与禁止脱离，保留原生程序、参数、标准流和退出状态。配置门禁固定预加载入口、``shellEmulator: true`` 与 ``pmOnFail: error``。

   测试统一使用 ``node tools/workspace.mjs exec -- pnpm test``。Windows workspace 入口从 ``mise where npm:pnpm`` 取得受管安装目录，再由 mise 的 Node 执行 pnpm.mjs。HostProcess 的 Windows pnpm 启动使用当前 pnpm 提供的 npm_execpath。根脚本的包工具直接运行各自 JS bin，pnpm 转发经过同一 workspace 入口。mise 的每个 run 项只包含一个原生命令，多步采用数组，使 mise 的直接执行优化适用。源码门禁同时检查封装启动对象的 file 字段，配置门禁拒绝直接 pnpm 包装器和 mise 复合命令。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 后台进程启动门禁
        场景: 拒绝未指定隐藏窗口的启动
          当 用根 ESLint 的 "toolkit-process/background" 检查以下 "tools/cli/runtime/HostProcess.ts" 内容
            """
            import { spawn } from 'node:child_process'
            spawn('node', ['worker.js'])
            """
          那么 该 ESLint 规则仅在第 2 行报告错误

        场景: 接受明确隐藏窗口的启动
          当 用根 ESLint 的 "toolkit-process/background" 检查以下 "tools/cli/runtime/HostProcess.ts" 内容
            """
            import { spawn } from 'node:child_process'
            spawn('node', ['worker.js'], { windowsHide: true })
            """
          那么 该 ESLint 规则没有诊断

        场景: 根工具链拒绝后台启动配置漂移
          当 撤掉 Node 的 pnpm 隐藏启动预加载并改变 pnpm 生命周期和版本策略
          那么 配置检查拒绝三处后台启动漂移

        场景: 封装的命令解释器入口同样被拒绝
          当 用根 ESLint 的 "toolkit-process/background" 检查以下 "tools/cli/runtime/HostProcess.ts" 内容
            """
            const launch = { file: 'cmd.exe', args: ['/c', 'node'], windowsHide: true }
            """
          那么 该 ESLint 规则仅在第 1 行报告错误

.. implementation:: 结构化启动门禁和 CI 静默调度
   :id: cc95a6b2-3423-48b8-b9de-11226d833f41
   :status: active
   :implements: 5f36f203-ea6d-479c-a815-54ce9ac26bba

   BackgroundProcess 使用 ESLint 节点和绑定引用定位调用，验证参数顺序和选项对象，对可静态求值的动态导入和命令路径继续检查。按 Windows 文件名识别命令解释器、终端启动器和控制台宿主，拒绝把它们用作后台入口；同时阻止以 tsx CLI 和 esbuild CLI 启动额外进程。正式 Lint 显式加载根配置，避免同名子目录模块屏蔽规则。BackgroundScripts 通过 Yarn 的 Shell AST 检查全部根脚本，pnpm 转发必须指向根清单中实际存在的脚本。格式测试直接加载 tsx，CI 复用 HostProcess，Vitest 配置按实际加载值校验线程池。

   根 ESLint 配置同时解析 mise 任务命令和已安装依赖的实际启动语法树。Playwright、Stryker、esbuild、Vite 与 VSCE 的受管启动点失配、缺少隐藏选项或在 Windows 允许脱离式启动时，Lint 失败。

   mise 的 NODE_OPTIONS 加载 Windows Node 进程约束，pnpm 工作区启用脚本模拟和严格版本检查。预加载在调用 ChildProcess 启动方法及同步执行方法前拒绝 cmd，并固定窗口和脱离标记。BackgroundDependencies 校验这些调用的最终选项、VSCE 两个 execFile 启动点及 Vite 的网络盘映射查询。workspace 查询 mise 的正式安装位置，HostProcess 转交 npm_execpath，根 package scripts 与 mise tasks 共用 Node 直接执行链。

.. verification:: 后台进程门禁行为
   :id: 5fd5d6af-5e6b-4803-9aa1-638889a57606
   :status: active
   :implements: cc95a6b2-3423-48b8-b9de-11226d833f41

   使用 ESLint 实际运行规则，验证隐藏缺失、复写、间接传递、名称重绑定和 CLI 旁路的诊断。常量构造的模块名、解释器别名、绝对解释器路径和脚本入口同样被拒绝；直接启动 Windows 终端或控制台宿主，即使传入隐藏选项也被拒绝。具名别名调用安全时通过，本地同名函数不受限制。配置检查使用测试清单验证 pnpm exec 与命令解释器使门禁失败，独立样例验证命令替换和后台脱离等结构也被拒绝。

   Windows 定向回归运行实际 pnpm 生命周期脚本，由外层脚本转发至内层脚本再启动 Node。回归在每层 pnpm 的 Node 原生异步启动前验证隐藏与附着标记，并断言最终 Node 进程的标准错误和退出码原样返回。配置漂移场景通过同一配置门禁验证三处诊断。

   同一 Windows 回归将脚本改为 cmd.exe 请求，断言正式预加载约束在原生启动前拒绝并返回失败。独立 Node 进程通过默认与具名导入调用同步、异步 API，验证解释器文件名、绝对路径、隐式 shell 均被拒绝，同时验证原生程序的参数重载和标准输出。ESLint 实际验证封装启动对象的解释器入口。正式根 check 执行源码、配置、已安装依赖、类型和规范门禁，根 test 执行全量回归并保留逐项耗时报告。

.. interpretation:: GitNexus 只属于仓库开发工具链
   :id: bda952ce-ebfd-4261-8136-6b56d7d3811b
   :status: active
   :implements: 55f80737-cc16-4ad2-89b3-3580b1601076

   出发点是消除 GitNexus MCP、全局安装、临时命令和自制调用层并存造成的工作区歧义。沿开发依赖、执行控制权和索引归属检查，GitNexus 只分析当前 Toolkit 仓库，不成为产品运行时或 Agent 独立工具。所有能力经根 CLI 的明确命令进入；索引使用 GitNexus 原生格式，调用方不得绕过入口直接导入包、执行 bin、接入 MCP 或另造索引与查询实现。

.. decision:: 锁定本地依赖并由根 CLI 白名单转发
   :id: 022cc25e-92e2-4a59-9bf7-3b4e0ef03aa8
   :status: active
   :implements: bda952ce-ebfd-4261-8136-6b56d7d3811b

   已有根 pnpm 依赖锁、CLI、HostProcess、Yarn Shell AST 脚本检查和 TypeScript AST 源码门禁。选择把 GitNexus 固定为根 devDependency，由根 CLI 读取包清单声明的 bin 并只开放分析、状态、诊断、查询、上下文、影响、改动和循环依赖检查。候选的 MCP、全局命令、npx、pnpm exec、直接导入及自研图实现会形成第二控制面，全部移除或拒绝。分析强制 index-only，GitNexus 不取得 AGENTS、Skill、hooks 和治理文件的写入权。

.. design:: 当前仓库 GitNexus 唯一入口与旁路门禁
   :id: f0279ea4-3d3e-4289-9276-c4ec3fa82195
   :status: active
   :implements: 022cc25e-92e2-4a59-9bf7-3b4e0ef03aa8

   根 package.json 精确锁定 GitNexus 并声明 gitnexus:analyze、status、doctor、query、context、impact、changes 和 cycles。脚本只装载根 TypeScript CLI；GitNexusCommand 从本地 node_modules/gitnexus/package.json 的 bin 字段解析正式入口，通过 HostProcess 隐藏启动并传递退出码。analyze 固定当前仓库绝对路径、根包名和 --index-only；查询类命令固定 --repo 为当前仓库路径，不接受调用方覆盖；cycles 固定调用 GitNexus 原生 check --cycles。索引写入原生 .gitnexus 并由 Git 忽略。

   BackgroundScripts 继续拒绝根脚本直接执行 gitnexus、npx 和 pnpm exec，CheckConfiguration 固定全部公开脚本文本。GitNexusBoundary 使用 TypeScript AST 检查受维护源码，除门禁定义、根 CLI 调度和唯一适配器外，拒绝 GitNexus 包说明符、全局命令及 node_modules bin 路径。README 与 AGENTS 只公布根命令、索引位置和禁止的旁路，不提供 MCP 配置或第二调用方案。

   .. code-block:: gherkin

      # language: zh-CN
      功能: GitNexus 根脚本入口
        场景: 直接命令被拒绝，根 CLI 转发通过
          当 检查根脚本 "gitnexus:analyze" 的下列命令
            """
            gitnexus analyze .
            """
          那么 治理门禁仅报告 "package.json scripts.gitnexus:analyze: 未登记的后台入口 gitnexus; 使用根脚本或已登记的原生命令"
          当 检查根脚本 "gitnexus:analyze" 的下列命令
            """
            node --import=tsx tools/cli/main.ts gitnexus analyze
            """
          那么 治理门禁通过

.. implementation:: GitNexus 本地依赖、转发命令与 AST 门禁
   :id: 4739d1fb-cd40-4fbb-ba50-1847ad6fd0f3
   :status: active
   :implements: f0279ea4-3d3e-4289-9276-c4ec3fa82195

   根依赖和允许构建清单纳入 GitNexus 及其原生依赖。GitNexusCommand 装配唯一执行入口，Cli 和根 scripts 暴露八项固定命令；CheckConfiguration 锁定命令声明，GitNexusBoundary 接入 CheckTask。仓库忽略 .gitnexus，README 和 AGENTS 说明同一套使用方式，用户级 Codex 配置移除 GitNexus MCP。

.. verification:: GitNexus 唯一入口行为验证
   :id: f0232d9b-2e31-4576-b053-b9e1718d100e
   :status: active
   :implements: 4739d1fb-cd40-4fbb-ba50-1847ad6fd0f3

   行为测试建立带真实 package.json bin 的隔离本地依赖，由 GitNexusCommand 启动 Node 入口并核对 analyze 强制当前仓库、根包名和 index-only，query 强制当前仓库 --repo，cycles 固定调用原生循环检查。AST 门禁样例验证直接包导入和全局命令失败、无关源码通过；Yarn Shell AST 样例验证根脚本直接调用 GitNexus 失败、正式 CLI 转发通过。正式 analyze/status 生成并核对当前仓库索引，context、impact、changes 与 cycles 执行真实图查询。冻结安装、相关测试、根 check 和需求图严格构建共同验证依赖锁、命令、文档与需求关系。

重复定义与代码复制
------------------

.. interpretation:: 将重复知识与代码复制纳入仓库 Lint
   :id: d9041c93-e129-42e6-aeff-6ddc547a694e
   :status: active
   :implements: 4e242bf4-c6d0-44a8-b79b-131897fa4b41

   用户要求把此前人工反复排查的重复定义和函数复制纳入日常自动检查。重复定义可能在 TypeScript 类型、验证 schema 与运行时集合之间换一种写法，函数也可能分散在不同模块。扫描应与仓库代码检查共同执行，并在诊断中给出两处出处，供开发者收敛到同一维护源。具体语法、阈值和历史存量处理属于工程决策。

   用户要求开启 jscpd 静态复制规则，覆盖复制后改名、替换字面量、修改装饰器或插入少量代码的情形。后续明确将最小行数和最小词元数恢复为官方默认值，压低短片段重复造成的误报。静态导入声明表达模块依赖，跨文件重复出现时统一排除。确认误判或确实必须保留的重复应允许在来源处局部豁免。

   TSX 是静态 UI 布局；标签、属性和页面结构相似不表示玩法或工具逻辑复制。当前代码与 Git 基线均只比较 TypeScript。TSX 继续由语法、类型、资源及 UI 契约检查。

.. decision:: 用原生复制检测和有限的词表结构检查
   :id: e4035ef4-f757-42c6-be2e-a77e5088a998
   :status: active
   :implements: d9041c93-e129-42e6-aeff-6ddc547a694e

   现有 SonarJS 识别文件内相同函数。跨文件查重由 jscpd 的原生词法扫描、函数结构扫描和 Git 基线提供。词法和函数检测无法比较 TypeScript 字面量联合与 Zod 枚举这类不同语法的相同词表，因此复用现有 TypeScript AST 提取具名有限字符串集合，按无序集合直接比较。普通词表按匹配对判断新增；内容完全相同的枚举属于同一静态值域的重复声明，当前树直接失败，不接受 Git 存量豁免。

   同一字符串枚举直接作为静态类型和 schema 的运行时值源。枚举投影由静态 OOP 风格迁移的联合棘轮处理。

   jscpd 和 DuplicateKnowledge 都只扫描 TypeScript，排除表达静态 UI 布局的 TSX。这样页面节点复用不会被报告成业务克隆，玩法与工具逻辑仍保留词法、结构和词表检查。jscpd 继续使用一致重命名、字面量归一化、装饰器跳过和短间隔合并；标识符按一对一关系匹配，以保留片段中变量的复用关系。词法阈值直接继承锁定版的原生默认参数，同一入口的基线和工作树因此使用相同阈值。结构阈值采用原生 AST 扫描的默认参数。实验性语义检测依赖嵌入模型，日常静态门禁使用确定性的词法及语法扫描。

   jscpd 的代码级排除提供正则和源码区间标记。复用 TypeScript AST 识别静态导入，覆盖跨行声明和同行相邻的业务代码。其余局部豁免使用 jscpd 原生区间标记，理由和对应代码一同维护。扫描器会重新选择相似片段的配对，原样文件之间可能因此被标为新增。使用原生 JSON 报告与相对所选提交的 Git 文件差异复核新增标记，保留全量诊断，也覆盖显式基线之后已提交的变更。

.. design:: 自动检查跨文件代码与同值词表
   :id: 89cc9b90-19ab-4559-9a02-07c21d86d80b
   :status: active
   :implements: e4035ef4-f757-42c6-be2e-a77e5088a998

   根命令 check:duplication 提供定向检查。check:lint 在 ESLint 之后执行该扫描，常规 check、提交检查与 CI 沿用同一入口。jscpd 检查 src 和 tools 下的 TypeScript，当前工作树和 Git 基线均过滤 TSX 后再投影，语言限定为 TypeScript 并跳过注释。两种检查在工作树和 Git 基线都排除 .tsx 文件，词表范围仍按 LikeC4 的实现归属确定。词法匹配沿用锁定版原生默认值，至少 5 行及 50 个词元。检查精确复制、按一致标识符和归一化字面量匹配且可跳过装饰器的复制，并合并两侧各相隔至多三行的匹配。函数结构相似度阈值为 0.8，至少 20 个节点。

   工作树和 Git 基线在扫描前统一跳过静态导入声明，保留源码位置。同行其余语句与动态导入表达式继续参与检查。

   词表检查使用 LikeC4 登记的实现文件：普通字面量联合、具名数组、Zod 枚举和集合至少包含四个不同字符串后纳入新增棘轮；字符串枚举只要非空就参与比较，两处枚举值集合完全相同时立即阻断。词表的值和两处声明身份用于比较，顺序与行号变化不构成新增。

   默认按 HEAD 比较。CI 为 PR 使用目标提交，为主分支推送使用推送前的提交。显式指定的引用必须解析为提交。jscpd 报告全树匹配，原生标记新增且至少一端文件相对所选提交发生变化的匹配阻断门禁，包含已提交、暂存、未暂存和未跟踪的文件变化。空历史按零基线检查。两项扫描读取工作区和 Git，按各自的基线规则阻断新增重复。

   确认误判或必须保留的重复时，用 ``jscpd:ignore-start`` 与 ``jscpd:ignore-end`` 包住最小必要区间，并在起始注释注明原因。它只影响 jscpd 扫描，独立的重复词表检查仍比较实际值集合。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 仓库复制检测
        场景: 未达词法阈值的相同短表达式通过
          当 检查两份包含下列相同代码的 TypeScript 文件
            """
            export const total = prices.reduce((sum, price) => sum + price, 0)
            """
          那么 重复检查返回 0

        场景: 超过词法阈值的相同计算被拒绝
          当 检查两份包含下列相同代码的 TypeScript 文件
            """
            export function summarize(values: number[]): string {
              const accepted: number[] = []
              const rejected: number[] = []
              for (const value of values) {
                const weight: number = Math.abs(value) * 7 + 11
                if (weight % 5 === 0) accepted.push(weight)
                else rejected.push(weight)
              }
              accepted.sort((left, right) => left - right)
              return accepted.join(',') + ':' + rejected.join(',')
            }
            """
          那么 重复检查返回 1

        场景: TSX 页面及词表不参与重复检查
          当 查重比较 "src/frontend/ui/CanvasPreviewPlayer.ts" 和 "src/frontend/ui/Sidebar.tsx" 中的相同声明
            """
            export enum State { Open = 'open', Closed = 'closed' }
            export const dimensions = {
              left: Math.ceil(width * 0.5),
              right: Math.max(0, width - padding),
              top: Math.ceil(height * 0.25),
              bottom: Math.max(0, height - padding),
              area: (width - padding) * (height - padding),
            }
            """
          那么 重复检查返回 0

        场景: TypeScript 同值枚举仍然被拒绝
          当 查重比较 "tools/cli/checks/CheckDuplication.ts" 和 "tools/cli/checks/CheckTask.ts" 中的相同声明
            """
            export enum State { Open = 'open', Closed = 'closed' }
            """
          那么 重复检查返回 1

.. implementation:: 接入仓库代码检查并复用实体枚举
   :id: 03d7ef8d-441c-4a13-90a3-ebcb50a41f23
   :status: active
   :implements: 89cc9b90-19ab-4559-9a02-07c21d86d80b

   CheckDuplication 使用锁定的 jscpd CLI 的最小行数和词元数默认值，并传递 TypeScript 格式、标识符和字面量归一化、装饰器跳过、间隔合并与 AST 阈值选项。入口在根构建目录的独占临时子目录投影当前与基线源码，用空格替换 TypeScript AST 识别的静态导入区间并保留换行。投影源在当前工作树与 Git 基线均由 isCloneSource 限定为 TypeScript，同一配置在相同投影路径生成 jscpd 原生基线并扫描工作树。入口读取原生 JSON 报告，以 Git 文件差异复核新增标记，并将两端位置还原为仓库相对路径。CheckDuplication 从 LikeC4 登记的实现中排除 TSX，对工作树和基线分别执行 DuplicateKnowledge。根 CLI、CommitCheck 及原 CI 入口共用该检查。实体模型只声明一次种类，MCP schema 使用同一枚举作为值源。

.. verification:: 真实 Git 基线与两类重复的回归
   :id: b2e8ae9b-5262-4a56-ada9-014a83899437
   :status: active
   :implements: 03d7ef8d-441c-4a13-90a3-ebcb50a41f23

   隔离 Git 工程实际运行同一检查，验证普通历史词表保留棘轮、新词表和跨文件函数复制分别返回失败，以及指定 Git 基线能从已提交源码找出新增复制。枚举用例验证两个成员的同值枚举和已经进入历史的同值枚举均直接失败，复用原枚举通过；结构用例继续验证忽略词表顺序及区分值有差异的词表。实际 Host 与 MCP 测试验证状态、重构与视图交付及实体输入校验。

   多提交推送回归先提交一个复制片段，再提交不相关的变更。默认比较 HEAD 时通过。设置 CI 注入的推送前基线后，同一检查拒绝已提交的复制片段，删去复制后通过。

   查重回归从实际 SDK 生成器提取方法说明表，并与实际素材步骤和 Worker 步骤一同扫描，核对局部数据豁免和 Worker 缺件场景的装配不会引入新增复制。

   在隔离工程中加入 TypeScript 实现与含同值枚举、相同字段的 TSX 页面，确认 jscpd 与 DuplicateKnowledge 均不跨格式比较。将两份实现都改为 TypeScript 后，词法复制和同值枚举继续按现有门禁失败。四行短片段、阈值以上复制、局部豁免及结束标记后的复制沿用原行为验证。

   隔离工程验证两个 TypeScript 文件中完全相同的多行、类型、等号及副作用导入通过。紧跟副作用导入、从同一行开始复制的函数仍然使门禁失败。

   在仓库以合并来源提交为比较基线执行扫描，核对源文件一致的三对已知原生误报仍可见且不会阻断。隔离工程的显式基线回归验证基线后的已提交复制仍被阻断。

可维护性分析
------------

.. interpretation:: 用确定性证据跟踪可维护性
   :id: 3dc9f2bc-4adb-4a88-8adb-44d6e39e071f
   :status: active
   :implements: c31b4174-3438-4493-93e1-04a6d25f724f

   持续追踪以同一仓库的 main 历史和当前受检源码为输入；分析器须开源、免费且不调用模型。本地和 CI 通过仓库锁定输入准备非 TypeScript 运行时。模块依赖、复杂度、共同变更、值流和状态图各自提供可复现的证据。观测到的调用、值流和共同变更用于定位，规则及状态的权威来自既定合同与实际控制状态的实现。

.. decision:: 复用分项分析器并保留原生报告
   :id: 984c5449-d200-4852-94e8-0c2d55cbaa6d
   :status: active
   :implements: 3dc9f2bc-4adb-4a88-8adb-44d6e39e071f

   模块归属与层级沿用 LikeC4 和 dependency-cruiser，查重沿用 jscpd，测试有效性沿用 Stryker。认知复杂度使用已安装的 SonarJS，圈复杂度使用 ESLint 原生规则。Code Maat 从 Git 提取共同变更；Atom 提供可定位的 TypeScript 定义及使用切片；XState 管理素材任务状态并直接从运行时状态机枚举路径。保留各自的原生证据，避免自研分析算法、单一质量总分以及重复维护状态表。

   Atom 的原生发行物和需求追踪包由 pnpm 锁定。MaintainabilityReport.run 在 _build/maintainability 的独占目录保存受检提交、共同变更、复杂度与值流报告，以供对照原始修订。

.. design:: 用 main 的可重复报告跟踪结构与行为
   :id: 8a2edc66-7206-4507-944c-0dca7fbb43f1
   :status: active
   :implements: 984c5449-d200-4852-94e8-0c2d55cbaa6d

   根命令 report:maintainability 查找工作区已经准备的 Java 和 Code Maat，直接调用托管 Java，并把同一 Java 路径交给 Atom。报告读受检 HEAD 和工作目录源码，汇报 src 和 tools 最近 500 个第一父历史中的共同变更与 TypeScript 复杂度。Atom 首批切片覆盖 TS 视图转换目录，交付解析覆盖报告；切片用来定位数据依赖，跨目录反向写入仍由其权限和行为合同判定。每次 main 推送由同一仓库 CI 保存原生 CSV、JSON 和受检提交，所有报告只写根 _build。素材任务状态机直接控制状态更新，在同一模型上验证可达性和非法转换。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 从运行时模型验证素材任务状态
        场景: 公开状态都可由实际状态机到达
          当 从素材任务的实际状态机枚举初始状态的可达路径
          那么 路径覆盖全部公开的素材任务状态

        场景: 确认阶段拒绝取消并按实际结果结算
          当 素材任务进入确认阶段
          那么 确认中拒绝取消并保留确认状态
          而且 确认写入成功使素材任务完成

.. implementation:: 接线复杂度、共同变更、值流和状态分析
   :id: 5ca6748c-57d6-4180-8ac8-95474e9b0bf0
   :status: active
   :implements: 8a2edc66-7206-4507-944c-0dca7fbb43f1

   MaintainabilityReport 启动锁定的分析器并保存其原生输出，CI 收集同一次分析的报告。AssetTasks 把自身状态转换交给 AssetTaskLifecycle；候选、收据和异步作业仍由 AssetTasks 管理。

.. verification:: 用真实仓库数据和素材生命周期验证分析
   :id: dd3cca16-6e9b-436a-b233-64bff6d4a863
   :status: active
   :implements: 5ca6748c-57d6-4180-8ac8-95474e9b0bf0

   用仓库提交历史和当前源码运行 Code Maat、ESLint 和 Atom，核对共同变更、复杂度和转换路径均有输出。素材生命周期测试从实际 XState 图枚举公开状态，并实际触发非法转换及恢复后完成的路径。

.. interpretation:: 逐函数阻止认知复杂度新增欠账
   :id: ea209a9f-a64b-4406-95aa-3f79adc6d778
   :status: active
   :implements: 0385ca8c-5775-4dcc-bb5f-44ae6a4ec336

   现有复杂度报告按函数提供分数。将受管实现函数与 Git 基线逐项比较：新函数或原本达标的函数不得超限，既有超限函数允许维持或降低分数。逐函数比较使已清偿的额度不能转移给其他函数。阈值沿用审计采用的 15 分。

.. decision:: 复用 SonarJS 和现有源码比较基线
   :id: b02d47fa-e40c-4614-b61a-ec399124880c
   :status: active
   :implements: ea209a9f-a64b-4406-95aa-3f79adc6d778

   复用锁定的 SonarJS 与 TypeScript ESLint 解析器，读取 SonarJS 结构化诊断中的超额分数。直接启用全量报错会阻断全部存量，按文件或全库总分比较允许偿还一处抵消另一处退化。现有自检已读取所选 Git 比较基线的源码，使用同一基线按函数身份配对，无需维护基线文件，也不启动维护性报告的外部分析器。

.. design:: 在共享自检中执行认知复杂度棘轮
   :id: 52f11bc0-a4f2-4de0-9084-86c5b9e15dd0
   :status: active
   :implements: b02d47fa-e40c-4614-b61a-ec399124880c

   普通检查、提交检查和 CI 使用同一个源码自检，范围为架构登记的 TypeScript 与 TSX 实现。本地以 HEAD 为基线，CI 沿用既有源码比较提交。文件内容相同直接通过。超限函数按文件及语法作用域内的声明或回调位置匹配，行号变化不影响配对。同一位置的重复身份按语法顺序区分。当前分数超过 15 且超过其基线允许值时，门禁报告当前文件、行号、分数和允许值并失败。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 认知复杂度按函数比较历史额度

        场景大纲: 同一函数移动行号后可以维持或降低复杂度
          当 比较函数 "convert" 的 <旧分支> 个独立分支与下一行同名函数的 <新分支> 个独立分支
          那么 治理门禁通过

          例子:
            | 旧分支 | 新分支 |
            | 14    | 15    |
            | 20    | 20    |
            | 20    | 19    |

        场景大纲: 达标或清偿后的额度阻止回升
          当 比较函数 "convert" 的 <旧分支> 个独立分支与下一行同名函数的 <新分支> 个独立分支
          那么 治理门禁仅报告 "src/feature.ts:2: sonarjs/cognitive-complexity: convert 认知复杂度 <新分支>，允许 <旧分支>。"

          例子:
            | 旧分支 | 新分支 |
            | 15    | 16    |
            | 19    | 20    |

.. implementation:: 接入 SonarJS 超限诊断和基线比较
   :id: 38e5e8f5-39d9-4bca-913a-50315b395c62
   :status: active
   :implements: 52f11bc0-a4f2-4de0-9084-86c5b9e15dd0

   CheckTask 将实现源码与已读取的比较提交源码交给 CognitiveComplexity。规则以 SonarJS 结构化诊断定位超限函数，按 TypeScript 语法身份配对，新增或加重的欠账由共享自检作为失败返回。

.. verification:: 验证阈值、清偿和分数回归
   :id: 36917645-f308-4608-a6a8-b08fb7c323d2
   :status: active
   :implements: 38e5e8f5-39d9-4bca-913a-50315b395c62

   CognitiveComplexityTest 使用真实 TypeScript 源码和 SonarJS，验证 15 分通过、16 分失败、存量维持与降分通过、降分后回归及欠账转移失败。行为用例验证行号移动、同名静态和实例方法以及不同调用位置的回调。

.. interpretation:: 可复现地发现和阻止内聚度退化
   :id: 1864ee0c-08fc-4e66-a3a6-ce0264c05d22
   :status: active
   :implements: 9f2dbb60-a154-4c45-a6f3-25ad0b8fd04d

   ``src`` 的顶层目录对应实际工作区包，业务模块留在所属包内。包内模块按声明的职责、源码归属及真实依赖约束收敛。架构测试固定顶层形状，正式静态检查使用成熟外部工具分析依赖并拒绝违反边界的模块。

.. decision:: 复用原生模块依赖检查
   :id: 7a294d9d-cfdd-47c8-b4bc-feebc572aec9
   :status: active
   :implements: 1864ee0c-08fc-4e66-a3a6-ce0264c05d22

   已有 dependency-cruiser 解析 TypeScript 和包导出，原生可达性规则能发现无入口的相互依赖模块组。LikeC4 已声明目录职责、入口和跨容器关系，Graphlib 已在正式检查中检测容器归并后的环。复用这套输入控制源码拓扑。类成员分组衡量的是类内部结构，单文件孤立检查也会放过相互依赖的脱离模块组。

.. design:: 使用成熟依赖分析保护模块内聚与边界
   :id: a247735a-08bc-450b-af21-34e992b667e4
   :status: active
   :implements: 7a294d9d-cfdd-47c8-b4bc-feebc572aec9

   ``src`` 顶层每个目录对应带 ``package.json`` 的工作区包。包内源码按 LikeC4 容器职责归属。dependency-cruiser 从已登记的源码入口及产品外的受检源码追踪真实导入，拒绝不可达的产品源码。跨容器导入遵循架构方向、公开文件边界、环检测与组件依赖预算。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工作区包形状与模块边界
        场景: 工作区包可以包含内部模块目录
          当 检查包内已有源码且新增 "src/product/module/entry.ts" 的产品目录
          那么 顶层包形状检查通过

        场景: 顶层源码目录缺少包清单时失败
          当 检查包内已有源码且新增 "src/fragment/entry.ts" 的产品目录
          那么 顶层包形状检查报告 "src/fragment: 顶层源码目录必须是独立包并包含 package.json"

        场景: 互相依赖的模块组必须接入产品入口
          当 架构门禁分别检查脱离入口和接回入口的包内模块组
          那么 脱离入口的模块组检查失败，接回入口后通过

        场景: 跨模块导入只能使用公布的文件
          当 架构门禁依次检查导向库公开文件和库内部文件的真实别名导入
          那么 通过公开文件的架构检查返回 0，访问内部文件返回 1

   .. implementation:: 依赖图和顶层包形状门禁
      :id: ccad0e64-fbc8-47db-9c1e-5fe0cfd1271f
      :status: active
      :implements: a247735a-08bc-450b-af21-34e992b667e4

      CheckArchitecture 运行 dependency-cruiser 的原生 ``reachable`` 规则和既有依赖边界检查。CheckArchitectureFiles 从实际工作区文件快照检查顶层包清单。Graphlib 检查源码容器和层级归并后的组件环。

   .. verification:: 顶层包和模块边界测试
      :id: be98c7e2-9ba1-4b86-b9e8-8814b5eb7a18
      :status: active
      :implements: ccad0e64-fbc8-47db-9c1e-5fe0cfd1271f

      ArchitectureFilesTest 固定产品的五个顶层包，公开预览站是独立的 src/preview 包。ArchitectureBehaviorSteps 在真实工作区快照中验证新增包内目录通过、缺失包清单的顶层目录失败。另由正式架构检查解析一组脱离入口且相互依赖的 TypeScript 文件，接回声明入口后验证转为通过。跨模块用例使用同一 TypeScript 路径别名访问公开文件和内部文件，断言各自的检查结果。

.. interpretation:: 目录与函数遵循同一职责边界
   :id: 1cb3ca23-18be-4f1a-a3f7-8e730e5aa1fa
   :status: active
   :implements: 2d892980-50f8-4e5e-b6ae-0fcad335d4eb

   出发点是文档资源、架构源码、测试步骤与正式工具入口分散。按维护对象及调用方向核对归属，目录迁移同时修正导入、构建输入和需求锚点。用户明确指定资源与测试的落点，并要求 CLI 按功能划分。由此把产品验证函数归入对应领域的测试步骤，治理工具只持有解析、检查及执行能力，测试装配依赖这些能力。

.. decision:: 沿用现有架构分析与测试执行器
   :id: b0a0faec-f94f-4b26-b44e-eccd6147e25e
   :status: active
   :implements: 1cb3ca23-18be-4f1a-a3f7-8e730e5aa1fa

   现有 LikeC4、dependency-cruiser、Cucumber 和根脚本已承担归属、依赖分析与场景执行。继续使用这些能力，按功能迁移现有实现。可执行规范解析器接收明确的步骤注册函数，测试进程持有产品和各领域步骤的装配。正式 CLI 把已经解析的场景块通过标准输入交给测试进程，避免重复提取需求全文。

.. design:: 工作区目录与依赖归属
   :id: e54cf704-2749-4779-a87e-008b290b6315
   :status: active
   :tags: bdd-exempt
   :implements: b0a0faec-f94f-4b26-b44e-eccd6147e25e

   本项描述源码及资源的静态归属，按实际文件清单、结构化导入图和正式构建验证，使用自然语言表达目录合同。

   技能与文档唯一源点为 ``res/QuillKit``。架构源码和 LikeC4 配置归入 ``tools/architecture``。BDD 步骤归入 ``test/bdd``，其中 domain、runtime、frontend、tooling 分别拥有领域转换、工作区运行时、前端和治理场景。Git 测试夹具归入 ``test/support``。CLI 的 architecture、checks、format、git、packaging、reports、requirements、runtime、workspace 目录分别拥有对应正式能力。

   领域转换步骤拥有路径、文本、Hjson、脚本及 Canvas 转换的验证函数。运行时步骤拥有文件版本、调用终态和性能窗口的验证函数。工具步骤拥有治理行为，测试进程入口统一装配各领域步骤。可执行规范解析器通过显式注册参数调用 Cucumber。进程复用根后台启动能力，按原始块的位置交付诊断。

   LikeC4 将 BDD 和夹具登记为测试代码，声明其对真实实现的导入。Vitest 的原生排除配置保留 BDD 的独立执行入口。TypeScript、ESLint、Prettier 和 Knip 的范围包含迁移后的受维护文件，构建、打包和需求绑定引用新的唯一源点。

.. implementation:: 按领域迁移并集中执行装配
   :id: d906d215-9055-46a3-8131-e0f56a048d92
   :status: active
   :implements: e54cf704-2749-4779-a87e-008b290b6315

   ConversionBehaviorSteps 持有转换与路径步骤，RuntimeFileSteps 持有文件及调用步骤，RequirementsSteps 持有工具治理步骤。RequirementsBddProcess 通过 HostProcessRunner 启动 RequirementsBddRunner，使用 ExecutableRequirements 的同一块 schema 校验输入，再向 Cucumber 传入统一装配各领域步骤的注册函数。CLI 和需求欠账检查复用已解析场景块，通过 Node 原生 IPC 交付失败诊断，保留调用方的结构化异常合同。

.. verification:: 目录迁移后的正式入口回归
   :id: 449618f6-fbce-4aef-90ad-2ba9a7d5ecf4
   :status: active
   :implements: d906d215-9055-46a3-8131-e0f56a048d92

   正式架构检查核对文件唯一归属、真实依赖边及层级循环。完整检查核对各工具的输入范围和资源源点。全量测试覆盖架构解析、CLI、需求提取执行、打包与产品行为，需求 BDD 正式入口覆盖各领域注册及原位置诊断。

.. interpretation:: 以发现方式、调用方向和交付范围判定文件归属
   :id: 4b5a64e0-ef4e-44be-be6d-ffe16d42ac3d
   :status: active
   :implements: 1a54f000-4e78-43a7-a02b-455b7ff97872

   根文件先核对仓库级原生发现、统一入口或公共文档职责。由具名消费者加载的配置随功能归属。治理代码按架构模型、源码分析、工具链边界及 ESLint 的实际调用分组。res 同时保存被程序或文档消费的资源和有参考价值的资料。仅供测试的输入归夹具。删除同时满足无实际使用方和无参考价值的内容。

.. decision:: 延用原生入口和模型文件归属检查
   :id: 7cc839c8-dfe6-4933-a501-a2470c6b5fd3
   :status: active
   :implements: 4b5a64e0-ef4e-44be-be6d-ffe16d42ac3d

   保留 pnpm、mise、Git、编辑器、TypeScript 和 Vitest 的仓库级配置。显式加载的 Vite、Stryker、Knip 和 ESLint 配置使用各工具原有的加载方式，路径随功能移动。统一使用 TypeScript 原生配置读取。LikeC4 继续登记文件和依赖，现有检查读取模型。资源依据实际使用核对，参考资料依据出处和用途核对。

.. design:: 根配置和治理模块按所有者布置
   :id: 5235fc2c-e67a-4368-8984-9d64e1488509
   :status: active
   :tags: bdd-exempt
   :implements: 7cc839c8-dfe6-4933-a501-a2470c6b5fd3

   目录归属是静态合同，使用正式配置、文件登记检查及各功能的既有行为场景验收。两套 Vite 配置各归界面入口，变异配置归测试。指标基线在固定路径 ``tools/test-metrics.json`` 跨 Git 修订比较。治理代码归入 ``tools/governance``，分为架构、源码解析、工具链边界和编码检查，编码检查内部区分 ESLint 和源码度量。沿用架构治理与编码检查的指标归属。根 TypeScript 项目读取由 ``TypeScriptProjectConfiguration.read`` 统一提供，正式类型检查在同一入口指定原生增量选项。文件改名时复用 Git 的改名结果，将查重基线的正文投影到对应的新路径。

   VS Code 所用图标和语言配置各在前端资源下集中管理。仅用于渲染、编辑回归的 PNG 归测试夹具。共享字体、Schema、发行 SDK 和公开预览各有实际消费者。Pi v1.0.0 的官方原文和校验摘要放在 ``res/architecture/pi``，供查阅历史接口和版本差异。当前架构的运行时接口以当前版本的官方资料为依据。

.. implementation:: 配置随消费入口迁移并清理资源
   :id: a1642639-a3dc-4829-9f7c-e40359e06716
   :status: active
   :implements: 5235fc2c-e67a-4368-8984-9d64e1488509

   根 scripts、mise、CI 和正式检查使用新的配置路径。Vite 依据配置所在位置定位界面入口和根构建目录。工具链配置检查、构造规则夹具及增量类型检查复用 TypeScript 项目解析。扩展清单指向集中后的语言文件和图标，装包继续从同一资源源点读取。Pi 参考资料保留官方原文及版本校验文件，由独立 LikeC4 文档节点登记。

.. verification:: 配置、架构与发行入口回归
   :id: a87870c8-defe-445a-a26a-389fd45d0748
   :status: active
   :implements: a1642639-a3dc-4829-9f7c-e40359e06716

   架构检查以实际快照核对唯一归属和模块依赖。Pi 参考目录逐文件核对 Git 原件。根门禁运行配置、格式、源码分析及需求图检查。预览构建和集成测试执行迁移后的 Vite 配置，并验证扩展语言文件、图标和打包资源。配置夹具继续从正式检查读取结果。

结构化异常
----------

.. interpretation:: 从异常对象读取分类和诊断上下文
   :id: 525bd3b9-6409-4465-89b2-9b028c6dc05e
   :status: active
   :implements: c25004a9-37e6-4fd2-9743-e64d533552ab

   出发点是项目异常需要同时向代码交付稳定的分类、向人交付诊断说明。从调用者需要恢复或解释失败的角度，构造裸 Error 会丢失分类，拼接的消息会丢失字段边界。因此受管实现创建具名异常，自动检查拒绝裸异常。调用者按异常类型或其稳定代码识别失败，直接读取相对路径、预期和实际值、诊断集合及原始原因。消息保留人读用途。具体载体、Lint 实现及边界公开字段由设计决定。

.. decision:: 复用原生异常与现有 ESLint
   :id: ba5284bd-7be9-4344-b13e-7fe3e0676302
   :status: active
   :implements: 525bd3b9-6409-4465-89b2-9b028c6dc05e

   现有异常使用原生 Error 的栈和 cause，Host 也能原样传播 Error 子类。ESLint 已处理语法选择器与捕获原因。选择具名原生子类、带类型参数的代码和上下文以及原生 AggregateError 分组，沿用现有 Lint 门禁。与新增自定义 ESLint 插件相比，语法选择器可直接阻止显式构造和常见全局入口。与为每条文案建立类相比，业务以现有职责分类，需要区分的失败再定义独立代码或子类。外部异常保留原始身份，已捕获的非 Error 值进入 cause。

.. design:: 统一异常承载和受管实现的构造规则
   :id: eead4ab2-293a-4f3b-9361-6fbe15345b76
   :status: active
   :implements: ba5284bd-7be9-4344-b13e-7fe3e0676302

   受管实现的 ESLint 检查拒绝直接调用或构造原生错误，拒绝通过全局对象访问构造器和用变量直接接收构造器。Error 类型注解、继承及对外部错误的识别继续使用原生类型。Failure 的 code 标识分类，details 持有业务上下文，message 用于展示，cause 持有原始失败。FailureGroup 保留各项失败。基准冲突携带比对所用的值，补丁匹配失败携带步骤序号和 UTF-16 偏移。MCP 按 :doc:`../toolkit-runtime/mcp-payload` 将可预期失败转换为公开提示，补丁匹配失败说明编辑序号、已知命中行和恢复操作。原始异常及内部上下文由宿主诊断保留。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 受管实现的具名异常
        场景: 拒绝直接构造原生异常
          当 用根 ESLint 的 "java-style/named-errors" 检查以下 "src/toolkit/canvas/render/CanvasDocumentValidator.ts" 内容
            """
            export class Layout {
              public static validate(): never {
                throw new Error('布局无效')
              }
            }
            """
          那么 该 ESLint 规则仅在第 3 行报告错误

        场景: 接受带分类和上下文的异常
          当 用根 ESLint 的 "java-style/named-errors" 检查以下 "src/toolkit/canvas/render/CanvasDocumentValidator.ts" 内容
            """
            import { Failure } from '../../foundation/failures/Failure.ts'
            export class Layout {
              public static validate(): never {
                throw new Failure('canvas-layout', '布局无效', { nodeId: 'root' })
              }
            }
            """
          那么 该 ESLint 规则没有诊断

.. implementation:: 迁移产品异常与工具链门禁
   :id: d11bb092-f62f-43f0-abc2-13bca5391b7f
   :status: active
   :implements: eead4ab2-293a-4f3b-9361-6fbe15345b76

   现行产品和治理代码通过 ``src/toolkit/foundation/failures/Failure.ts`` 中的 Failure 与 FailureGroup 创建失败，各实现层选择本层的分类和诊断字段。``tools/governance/coding/eslint/CodebaseConfiguration.ts`` 的 CodebaseConfiguration 对 LikeC4 登记的实现范围施加裸异常构造限制。``test/modules/tools/mature_rules.test.ts`` 验证裸异常构造、直接调用和别名被拒绝，``test/modules/tools/cli_entrypoint_rules.test.ts`` 验证异常原因保留。工程基准、补丁匹配和 MCP 响应沿用同一对象中的稳定分类。

.. verification:: 验证 Lint、基准冲突与 MCP 失败结果
   :id: 4de36612-0070-4d3c-9edb-8175dfb575b5
   :status: active
   :implements: d11bb092-f62f-43f0-abc2-13bca5391b7f

   ESLint 执行有效和无效样例，验证构造与直接调用被拒绝，具名子类与原始原因可保留。版本化文件读取场景修改实际文件后核对基准冲突代码和磁盘字节。补丁匹配测试核对代理对后的 UTF-16 偏移。MCP 协议验收比较失败提示、恢复操作及源文件字节，原生匹配字段由补丁匹配测试验证。

测试行为证据
------------

.. source:: 并发测试的文件系统隔离
   :id: a321bf58-b111-4d10-a72c-ba67ca8e5845
   :status: active
   :source: 当前会话用户消息

   1. 通过静态检查执行测试的文件系统隔离纪律。原始测试数据及共享路径保持只读。
   2. 文件系统替身的使用不能造成并发用例之间的状态污染。需要验证实际文件行为的用例在独占工作区执行。

.. interpretation:: 隔离并发测试的写入与替身状态
   :id: 0c91405b-302e-465b-bc13-0b21cc86a56c
   :status: active
   :implements: a321bf58-b111-4d10-a72c-ba67ca8e5845

   文件隔离约束磁盘目标以及替身的作用域。仓库输入、真实工程和固定共享测试路径不能承载用例的写入。Node 文件模块与文件服务原型是套件共享对象，在同一文件启用并发用例时替换它们会使任务互相观察到修改。真实原子替换与监听仍以实际文件行为验收。

.. decision:: 复用根 ESLint 的导入跟踪与固定值求值
   :id: 369b7aa1-32b9-466b-ab6c-c963695104e5
   :status: active
   :implements: 0c91405b-302e-465b-bc13-0b21cc86a56c

   根 ESLint 已覆盖测试代码并可通过 eslint-utils 的 ReferenceTracker 和静态求值识别导入别名及局部绑定。复用现有入口检查可确定的固定目标与共享 mock，保持文件级并行。真实文件操作沿用现有独占测试工作区工厂，单测通过独立依赖或替身执行。静态规则不把任意动态表达式判为安全隔离。

.. design:: 受管测试文件的固定写入目标与共享 mock 检查
   :id: 9b8dcbaa-37be-44cd-aab3-5ff7d85363fc
   :status: active
   :implements: 369b7aa1-32b9-466b-ab6c-c963695104e5

   根 ESLint 在单测、集成测试、BDD 步骤和测试支持代码中跟踪 Node 文件模块的常见修改调用以及 Host 和 PlatformFiles 打开工程的入口。可确定的固定目标报告错误，复制检查目标，移动检查两端。构建目录下的父目录创建及原生独占目录分配允许执行。通过修饰符或选项显式并发的用例中，动态写入目标须能追溯到各次用例内部的独占目录分配。已知共享文件模块或文件服务原型的 mock 与同文件显式并发调用同时出现时报告错误。直接注入每用例独立的替身可以并行。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 静态检查测试文件系统隔离
        场景: 拒绝通过别名写入原始夹具
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/bdd/tooling/FixtureSteps.ts" 内容
            """
            import { writeFile as save } from 'node:fs/promises'
            import { join } from 'node:path'
            const fixture = join('test/data', 'sample.json')
            await save(fixture, '{}')
            """
          那么 该 ESLint 规则仅在第 4 行报告错误
        场景: 拒绝并发测试写入固定构建文件
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { test } from 'vitest'
            import * as fs from 'node:fs'
            test.concurrent('bad', () => fs.writeFileSync('_build/tests/result.json', '{}'))
            """
          那么 该 ESLint 规则仅在第 3 行报告错误
        场景: 拒绝从原始夹具路径启动自愈
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { Host as Runtime } from '@quillkit/host'
            import { resolve } from 'node:path'
            await Runtime.open(resolve('test/data/projects', name), mode, logger)
            """
          那么 该 ESLint 规则仅在第 3 行报告错误
        场景: 拒绝并发写入未证明独占的动态路径
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { test } from 'vitest'
            import { writeFile } from 'node:fs/promises'
            test.concurrent('bad', () => writeFile(destination(), 'bytes'))
            """
          那么 该 ESLint 规则仅在第 3 行报告错误
        场景: 共享的临时目录不是并发用例的独占目录
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { test } from 'vitest'
            import { writeFile, mkdtemp } from 'node:fs/promises'
            import { join } from 'node:path'
            const shared = await mkdtemp('_build/tests/shared-')
            test.concurrent('bad', () => writeFile(join(shared, 'result.txt'), 'bytes'))
            """
          那么 该 ESLint 规则仅在第 5 行报告错误
        场景: 拒绝共享文件 mock 与同文件并发执行
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { it, vi } from 'vitest'
            import fs from 'node:fs'
            it.concurrent('test', async () => {
              vi.spyOn(fs.promises, 'writeFile').mockResolvedValue(undefined)
            })
            """
          那么 该 ESLint 规则仅在第 4 行报告错误
        场景: 拒绝通过并发选项启用的共享文件 mock
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { it, vi } from 'vitest'
            import fs from 'node:fs'
            it('test', { concurrent: true }, async () => {
              vi.spyOn(fs.promises, 'writeFile').mockResolvedValue(undefined)
            })
            """
          那么 该 ESLint 规则仅在第 4 行报告错误
        场景: 拒绝并发套件内共用套件级临时目录
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { describe, test } from 'vitest'
            import { writeFile, mkdtempSync } from 'node:fs'
            import { join } from 'node:path'
            describe.concurrent('suite', () => {
              const shared = mkdtempSync('_build/tests/shared-')
              test('bad', () => writeFile(join(shared, 'result.txt'), 'bytes', () => {}))
            })
            """
          那么 该 ESLint 规则仅在第 6 行报告错误
        场景: 放行独占目录中的真实写入和每用例注入的替身
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises'
            import { resolve, join } from 'node:path'
            import { test, vi } from 'vitest'
            const data = await readFile('test/data/example.txt')
            await mkdir(resolve('_build/requirements/tests'), { recursive: true })
            test.concurrent('disk', async () => {
              const root = await mkdtemp(resolve('_build/tests/scenario-'))
              await writeFile(join(root, 'sample.txt'), data)
            })
            test.concurrent('local', () => run({ writeFile: vi.fn() }))
            """
          那么 该 ESLint 规则没有诊断
        场景: 放行完全替换了写方法的模块 mock
          当 用根 ESLint 的 "toolkit-test-files/isolation" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { vi } from 'vitest'
            import { writeFile } from 'node:fs/promises'
            vi.mock('node:fs/promises', () => ({ writeFile: vi.fn() }))
            await writeFile('virtual.txt', 'bytes')
            """
          那么 该 ESLint 规则没有诊断

.. implementation:: 根 ESLint 执行测试文件隔离规则
   :id: 596c75b2-de8d-4ead-aed4-bfc522af4ea5
   :status: active
   :implements: 9b8dcbaa-37be-44cd-aab3-5ff7d85363fc

   根 ESLint 对单测、集成测试、BDD 步骤和测试支持代码启用 TestFileIsolation。规则用绑定跟踪和静态路径求值报告文件风险，运行时行为继续由独占工程下的用例验证。

.. verification:: 通过正式 ESLint 验证测试读写与 mock 边界
   :id: 6dbe3599-e22b-430f-9c94-f328384eb84c
   :status: active
   :implements: 596c75b2-de8d-4ead-aed4-bfc522af4ea5

   可执行场景使用正式 ESLint 配置，检查夹具写入、自愈入口和共享 mock 在相应行报告错误，独占写入及每用例独立替身通过。

.. interpretation:: 禁止用源码片段存在替代逻辑检查
   :id: 8aca11fa-449d-4e0b-94e0-0b2828607188
   :status: active
   :implements: 8663a282-1974-496b-bd20-3f6da6509492

   从测试是否能区分正确和错误的行为判断证据。源码中出现一段文字，可能来自注释、错误声明或错误位置，因此不能靠子串存在、正则命中或命中次数证明逻辑实现。禁止的是用法，不是方法名；结构化集合的成员断言、公开诊断和实际字节保真各验证自己的合同。测试属于门禁范围，正式实现专属的规则范围不能代替测试规则范围。

.. decision:: 用根 ESLint 执行现有 AST 检查
   :id: 3b4892d8-3267-47a6-a4a2-0912340cc17a
   :status: active
   :implements: 8aca11fa-449d-4e0b-94e0-0b2828607188

   子串检查的含义取决于实际值来源，按方法名禁用会误伤集合和诊断。复用现有 TypeScript AST 规则和 ESLint 已解析的作用域，将测试检查接入根规则；移除根自检里的独立调用，避免两套执行路径。测试文件沿用 LikeC4 的测试用途。

.. design:: 源码子串断言在测试文件报错
   :id: 28aec570-aa1f-4bd7-8956-77cdc9f66024
   :status: active
   :implements: 3b4892d8-3267-47a6-a4a2-0912340cc17a

   根 ESLint 在测试源文件上以错误报告可追踪的源码子串断言。覆盖文件读取、生成视图、TypeScript 节点文本及打印结果，识别经局部变量传递的匹配、前后缀、正则、子串位置、拆分计数及 Vitest 的非对称字符串匹配器。作用域使用绑定身份。完整源码字节的相等验证与解析后结构的断言仍可用。规则同时保留实际值与预期使用同一表达式的诊断。

   .. code-block:: gherkin

      # language: zh-CN
      功能: ESLint 区分源码子串断言与结构化结果
        场景: 拒绝通过局部变量转发的源码子串断言
          当 用根 ESLint 的 "toolkit/test-evidence" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            const view = await host.readView('CodeRepo.ts')
            const found = view.text.includes('Run')
            assert.ok(found)
            """
          那么 该 ESLint 规则仅在第 3 行报告错误
        场景: 放行解析后的结构断言
          当 用根 ESLint 的 "toolkit/test-evidence" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            const view = await host.readView('CodeRepo.ts')
            assert.deepEqual(parse(view.text), expected)
            """
          那么 该 ESLint 规则没有诊断

.. implementation:: 根 lint 同时执行实现规范和测试证据检查
   :id: 24dba275-3cfb-4da2-b665-83487c5161ae
   :status: active
   :implements: 28aec570-aa1f-4bd7-8956-77cdc9f66024

   根配置把 WorkspaceFiles 的实现与测试集合分别传给 CodebaseConfiguration。StructuralRules 在测试集合报告命中节点，跟踪文件和视图读取的局部别名；CheckTask 保留独立的实现规则。Canvas 资源用例验证实际节点的引用、尺寸和边框。

.. verification:: 正式 ESLint 配置验证拒绝与放行
   :id: 27ab7010-9bbe-4d5a-ba77-8e56129f6c42
   :status: active
   :implements: 24dba275-3cfb-4da2-b665-83487c5161ae

   使用根 ESLint 配置对测试路径执行行为样例，核对拒绝读取视图或文件后的子串断言、局部别名、正则和计数，核对解析、字节比较、诊断及集合断言通过。报告必须为错误并定位到实际断言所在行。

.. interpretation:: 以可复现的诊断阻断无效测试断言
   :id: f6ebb1cf-183b-4ff7-8d13-0088b9f240d5
   :status: active
   :implements: 79755026-50d8-4620-a694-bea228913c61

   源码文字改动可以使文本断言失败，即使对外行为不变。用 ESLint 和 SonarJS 报告可程序化识别的源码文本断言和恒真断言。工具、规则和输入固定后，检查结果可复现，并能定位到影响验收的表达式。

.. decision:: 用 ESLint 追踪源码读取和局部赋值，用 SonarJS 检查恒真断言
   :id: 3da92cd6-2ef6-4144-b699-40863a19078a
   :status: active
   :implements: f6ebb1cf-183b-4ff7-8d13-0088b9f240d5, f1050879-e529-4c66-897c-4aa3af033e3f

   根 ESLint 已用 TypeScript 语法树和词法作用域识别文件读取、视图和文本匹配。将模块对象读取及后续赋值纳入同一规则，避免重复遍历和单独的解释器环境。恒真断言继续由 SonarJS 检查。用真实 ESLint 诊断对照原规则的正反例与源码行号。

.. design:: 按源码来源阻断文本检查并按常量语义阻断恒真断言
   :id: b03e388f-d09a-4c1d-859d-f1c1828c3711
   :status: active
   :implements: 3da92cd6-2ef6-4144-b699-40863a19078a

   根 ESLint 在测试文件中追踪经 Node 文件模块对象读取的仓库生产源码。规则覆盖静态路径及文件 URL，识别项目 ``src/`` 和 ``tools/`` 下的脚本文件。直接匹配源码文本，或者先从源码计算匹配结果再断言，均报告错误。整段字节相等、解析后的结构、普通测试夹具和业务入口的结果允许断言。SonarJS 的 ``no-trivial-assertions`` 在 LikeC4 测试文件范围以错误执行。

   ``check:lint`` 和 ``check:typed`` 通过根 ESLint 执行同一测试证据规则。规则错误阻断检查。命名空间、默认导入和具名别名按作用域区分，跟踪变量初始化与后续赋值，重新赋值后依据新值判断。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 根 ESLint 阻断与业务输入无关的恒真断言
        场景: Node 恒真断言失败且保留业务结果断言
          当 用根 ESLint 的 "sonarjs/no-trivial-assertions" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import assert from 'node:assert/strict'
            assert.ok(true)
            assert.equal(render().visibleNodes.length, 1)
            """
          那么 该 ESLint 规则仅在第 2 行报告错误
        场景: Vitest 恒真断言失败且保留业务结果断言
          当 用根 ESLint 的 "sonarjs/no-trivial-assertions" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { expect } from 'vitest'
            expect(true).toBeTruthy()
            expect(render().visibleNodes).toContain('sprite')
            """
          那么 该 ESLint 规则仅在第 2 行报告错误
        场景: 恒定变量上的真值断言失败
          当 用根 ESLint 的 "sonarjs/no-trivial-assertions" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import { expect } from 'vitest'
            const expected: boolean = true
            expect(expected).toBe(true)
            """
          那么 该 ESLint 规则仅在第 3 行报告错误
        场景: 断言渲染结果的集合内容通过
          当 用根 ESLint 的 "sonarjs/no-trivial-assertions" 检查以下 "test/modules/tools/style_rules.test.ts" 内容
            """
            import assert from 'node:assert/strict'
            assert.deepEqual(render().visibleNodes, ['sprite'])
            """
          那么 该 ESLint 规则没有诊断

.. implementation:: 通过根 lint 调用静态测试证据规则
   :id: 2e2affed-5ead-4c52-a151-62ab6e695ca2
   :status: active
   :implements: b03e388f-d09a-4c1d-859d-f1c1828c3711

   TestEvidenceRules 按 ESLint 绑定身份区分文件模块、读取函数、源码值和匹配结果。普通函数调用不传播输入标签。根 lint 统一执行测试证据规则和 SonarJS。

.. verification:: 核对源码断言失败和行为断言保留
   :id: 10b10e37-87bf-495b-b073-c27ff330c7b1
   :status: active
   :implements: 2e2affed-5ead-4c52-a151-62ab6e695ca2

   正式 Gherkin 步骤检查 Node 和 Vitest 恒真断言的错误位置。style_rules.test.ts 运行根 ESLint，核对命名空间读取、默认导入、文件 URL、赋值、文本匹配结果的诊断位置，并验证同名遮蔽、重新赋值、整段字节、解析结构、普通夹具和业务结果。

.. interpretation:: 全仓库格式规则和正则豁免平等适用
   :id: a474767a-1c9e-466d-aa43-08e0a0c28892
   :status: active
   :implements: c3855552-4fe6-448d-8db3-b73d5bc2da0c

   “全部地方”规定禁令的范围，“任何地方要用”规定豁免的范围。两句合起来要求全仓库默认禁用正则，每个确有必要的使用点都必须显式写明豁免理由。自举意味着检查工具和 lint 配置也受同一约束；产品代码、工具、测试及配置的格式规则和豁免条件平等适用。

   判定依据是该位置实际使用了什么。字面量、构造器、配置字段或选择器字符串交给工具后都是正则用法。把正则放进结构化工具的配置、改用字符串表示或用于检查其他代码，都不改变禁令。已有可靠的 AST、解析器、schema 或结构化匹配能力时，直接用相应能力表达规则。

.. decision:: 按实际语法检查正则用法
   :id: df3d91cb-b45b-47b2-8f50-201c2f3ddaf3
   :status: active
   :implements: a474767a-1c9e-466d-aa43-08e0a0c28892

   JavaScript 和 TypeScript 已有 ESLint 语法树和作用域；ESLint 选择器由 ESQuery 解析；模块路径限制已有 ESLint 的模块匹配选项。优先用结构化等值和模块路径匹配替代 lint 配置中的正则，由同一根 lint 入口检查配置自身。相比搜索斜线或关键字，读取对应语言的语法树能区分真实正则、普通字符串和注释。各类文件使用各自语法的解析器，豁免标准保持一致。

.. design:: 正则禁令按真实用法覆盖全仓库
   :id: d42b2872-7546-446b-ac8a-51b16ba2dac8
   :status: active
   :implements: df3d91cb-b45b-47b2-8f50-201c2f3ddaf3

   正则默认禁止；确需使用时在实际位置明确写明原因。工具和检查配置自身按同一原则受检。对 JavaScript 和 TypeScript，依据语法树上的正则字面量和对正则构造器的实际引用；对配置，按其语言或工具的语法定位会被解释为正则的值。ESLint 配置使用逐行带理由的禁用指令，按检查规则和行限定作用域。

   ESLint 的正则配置字段经配置源码语法树定位，选择器交由 ESQuery 解析，检查属性谓词的值类型。等值和组合关系继续使用原生选择器；包名及子路径用 ESLint 的模块规则匹配。匹配证据来自实际规则行为，包括正则被拒绝、普通字符串被接受、相邻位置不继承豁免，以及原有模块边界继续成立。

   .. code-block:: gherkin

      # language: zh-CN
      功能: ESLint 自举检查配置中的正则语义

        场景: 复合选择器中的正则谓词被拒绝
          当 用根 ESLint 的 "toolkit-regex/configuration" 检查以下 "tools/governance/coding/eslint/CodebaseConfiguration.ts" 内容
            """
            const rule = {
              selector: 'Program > :matches(Literal[value=/^name$/], Identifier)',
            }
            """
          那么 该 ESLint 规则仅在第 2 行报告错误

        场景: 包含斜线的等值字符串仍可使用
          当 用根 ESLint 的 "toolkit-regex/configuration" 检查以下 "tools/governance/coding/eslint/CodebaseConfiguration.ts" 内容
            """
            const rule = { selector: 'Literal[value="/name/"]' }
            """
          那么 该 ESLint 规则没有诊断

        场景: 有理由的逐行豁免只对下一行生效
          当 用根 ESLint 的 "toolkit-regex/configuration" 检查以下 "tools/governance/coding/eslint/CodebaseConfiguration.ts" 内容
            """
            // eslint-disable-next-line toolkit-regex/configuration -- 此输入验证豁免仅覆盖下一处谓词。
            const allowed = { selector: 'Literal[value=/^one$/]' }
            const rejected = { selector: 'Literal[value=/^two$/]' }
            """
          那么 该 ESLint 规则仅在第 3 行报告错误

.. implementation:: ESLint 配置结构匹配和自举检查
   :id: 0538d32b-92d6-4b72-b345-9606d64b30f0
   :status: active
   :implements: d42b2872-7546-446b-ac8a-51b16ba2dac8

   CodebaseConfiguration 用等值选择器和模块路径匹配表达规则。根 ESLint 对 lint 配置检查正则字面量、构造器引用、正则配置字段和可静态求值的 ESQuery 选择器，测试复用正则语法和绑定检查。测试中的普通文本比较使用原生字符串断言，确需正则以逐行指令登记理由。实现源码继续由通用自检执行结构检查。

.. verification:: ESLint 配置自举与豁免行为
   :id: 4a4f75d1-db4f-415c-a6d3-1ccdec7f589b
   :status: active
   :implements: 0538d32b-92d6-4b72-b345-9606d64b30f0

   mature_rules.test.ts 运行正式规则装配，核对配置中的正则字面量、构造器引用、正则字段、复合选择器中的正则、普通字符串、显式逐行豁免及相邻调用拒绝。style_rules.test.ts 检查原有视图边界；Hjson 和 Canvas 行为测试核对替换匹配方式后仍拒绝绕过格式入口。

包导入风格统一
----------------

.. source:: 统一包内与跨包 import 风格
   :id: bf3e0a2a-fecf-487e-82f8-0cbd174514f8
   :status: active
   :source: 当前会话用户消息

   1. 全仓分别统一包内相对 import 和跨包入口 import，静态检查维护包边界及书写规则。

.. interpretation:: 包边界决定 import 书写方式
   :id: 343576f8-8bf5-4313-8238-207afd4c57ee
   :status: active
   :implements: bf3e0a2a-fecf-487e-82f8-0cbd174514f8

   ``src`` 下带 package.json 的目录构成工作区包，嵌套时由最长目录前缀确定源码归属。包内引用属于实现细节，统一使用显式相对路径；两个不同工作区包之间的引用必须使用目标包 package.json 的 exports 子路径，并在来源包声明直接 workspace 依赖。没有 package.json 归属的根源码不虚构包身份。

.. decision:: 从工作区清单和 TypeScript AST 推导 import 边界
   :id: e88e6dcd-50e7-4c94-8488-caae3d5bb814
   :status: active
   :implements: 343576f8-8bf5-4313-8238-207afd4c57ee

   package.json 已是包名、exports 和直接依赖的唯一事实源，TypeScript AST 能准确读取静态 import、export from、import type 与字面量动态 import。选择由根检查读取实际包清单并按源文件和目标路径判定边界，同时校验跨包引用已登记直接依赖；不维护第二份包名单，不用路径正则猜测归属。TypeScript 继续负责校验 exports 子路径是否真实可解析。

.. design:: 包内相对、跨包 exports 的单一规则
   :id: abe72db1-312f-4c8a-9ce3-c445a5817adc
   :status: active
   :implements: e88e6dcd-50e7-4c94-8488-caae3d5bb814

   根 CheckTask 从 ``src/**/package.json`` 生成包根和包名，StructuralRules 按最长根目录匹配导入方和相对导入目标。来源与目标属于不同包时，相对路径报错并指向目标包名；来源在包内却通过自身包名导入时同样报错。跨包源码改为目标 exports，目标包缺少实际公共入口时先补充明确子路径；包内继续使用相对路径，禁止通过自身 exports 绕回包内实现。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工作区包的导入边界

        场景大纲: 包内相对引用及声明了直接依赖的跨包引用通过
          当 来源包直接依赖 "<依赖>"，检查 TypeScript 模块声明
            """
            <声明>
            """
          那么 治理门禁通过

          例子:
            | 依赖        | 声明                              |
            |             | import './Local.ts'               |
            | @demo/shared | export * from '@demo/shared/api' |

        场景大纲: 按模块说明符的位置报告包边界违规
          当 来源包直接依赖 "<依赖>"，检查 TypeScript 模块声明
            """
            <声明>
            """
          那么 治理门禁仅报告 "<诊断>"

          例子:
            | 依赖        | 声明                                                | 诊断                                                                                |
            | @demo/shared | import '../shared/Internal.ts'                     | src/feature/Entry.ts:1: package-imports 跨包 import 必须使用目标包 exports：../shared/Internal.ts -> @demo/shared |
            |             | type Local = import('@demo/feature/local').Local    | src/feature/Entry.ts:1: package-imports 包内 import 必须使用相对路径：@demo/feature/local         |
            |             | const loading = import('@demo/shared/api')          | src/feature/Entry.ts:1: package-imports 跨包 import 必须在来源包声明直接依赖：@demo/shared       |
            |             | import './nested/Internal.ts'                       | src/feature/Entry.ts:1: package-imports 跨包 import 必须使用目标包 exports：./nested/Internal.ts -> @demo/nested |

.. implementation:: 清除跨包相对路径并接入 package-imports
   :id: 2215898f-a024-4468-85cf-5690e00ab8d7
   :status: active
   :implements: abe72db1-312f-4c8a-9ce3-c445a5817adc

   ModuleImportRules.checkImports 检查工作区实现文件的模块说明符，CheckTask 与根 check 共用该入口。Host 对 Frontend、MCP 和 Pi 等跨包消费者开放调用记录、预览、素材执行、重构、Lint、视图、编译诊断和工程模型等具名 exports。同包模块通过相对引用遵循 LikeC4 声明的依赖方向和公开文件边界。

.. verification:: 正反 import 风格与全库零违规
   :id: 9346522a-56c8-44a1-b416-94c30c2c3573
   :status: active
   :implements: 2215898f-a024-4468-85cf-5690e00ab8d7

   结构测试验证包内相对引用和跨包 exports 通过，自身包名回引及跨包相对路径分别失败。根类型检查验证新增 exports 可解析，根 check 扫描全部现役实现并要求 package-imports 零命中。

静态 OOP 风格与单一 TypeScript 实现
-----------------------------------

.. source:: 移除 Wasm 编译并保留静态 OOP 要求
   :id: 5fc5117c-cd06-4ec7-a78d-5d56a5f6925e
   :status: active
   :source: 当前会话用户消息

   1. 业务编译采用现行 TypeScript 链，移除自研 Wasm 编译入口与产物。
   2. 保留静态 OOP 风格和集中所有权要求，工具源码接受同一静态检查。

.. source:: 静态 OOP 检查成员访问与反射
   :id: 9a62c3c5-e8d9-4378-8949-e6264b31bb91
   :status: active
   :source: 当前会话用户消息

   1. 静态 OOP 风格通过具名成员和显式判别表达访问。
   2. 静态门禁覆盖字符串下标、按属性存在性判断及反射等绕过结构的动态访问。

.. interpretation:: 删除业务 Wasm 链并保留静态结构约束
   :id: 8891a792-175d-45bc-ab63-761eab33b169
   :status: active
   :implements: 5fc5117c-cd06-4ec7-a78d-5d56a5f6925e

   全仓业务计算只保留 TypeScript 实现。删除 AssemblyScript 依赖、配置、编译命令、ToolkitKernel 产物、编译期注入和运行时双路径；VS Code、Worker、Pi 与测试调用同一 TypeScript 类和方法。CanvasKit 继续作为 Canvas 渲染后端资源，不属于业务计算内核。

   静态 OOP 要求继续覆盖全部现役 TypeScript：``type`` 别名、any、条件类型、infer、映射类型和模板字面量类型直接失败；有限值域使用 enum，具名结构使用 interface 或 class；显式联合及联合投影继续由 java-style/no-union 按声明身份执行新增棘轮。仓库开发、编辑器与工具共用根 tsconfig.json。

   静态规则只有一个所有者，规则实现必须扫描自身源码。源码、根依赖和脚本中的业务 Wasm 禁令由同一所有者定义，配置检查只消费规则结果；禁止复制判断、另起扫描或在构建层维护第二套白名单。

.. interpretation:: 通过具名契约访问成员
   :id: 33d25c8f-7588-4680-bbaf-3e9520764f8e
   :status: active
   :implements: 9a62c3c5-e8d9-4378-8949-e6264b31bb91

   用户点出字符串下标和属性存在性两种漏网形式，要求检查同类动态行为。按操作语义核对，计算键和反射 API 同样能从运行时形状选取成员。门禁要求通过具名成员及显式判别表达该行为。数值下标表达有序位置，标准符号表达固定协议，固定模块路径在源码中可定位，均可保留。

.. decision:: 复用 TypeScript AST 与 ESLint 执行静态 OOP 门禁
   :id: fd682212-d705-4153-8042-117bbf692fb3
   :status: active
   :implements: 8891a792-175d-45bc-ab63-761eab33b169, 33d25c8f-7588-4680-bbaf-3e9520764f8e

   TypeScript AST 直接识别类型别名、动态类型计算、UnionTypeNode 和联合投影，以声明及写出的成员识别同一处欠账。汇总个数无法防止挪用已清偿额度。ESLint 对顶层声明、导出、状态可变性、集合输入和动态导入执行结构门禁。两者共同覆盖静态 OOP，不再借助第二编译器形成另一套语法和产物。

   复用声明级 Git 棘轮登记运行时成员反射，保留已有命中并拒绝新增。当前文件使用解析器提供的 TypeScript 类型信息识别数值下标，历史源码使用单文件类型环境，ESLint 原生规则限制反射全局和字符串求值。

   根 tsconfig.json 是开发范围唯一 TypeScript 工程配置。前端日常与发布构建复用同一 esbuild 入口，发布只启用压缩；业务行为不按构建模式切换实现。

   ESLint 预设统一启用静态 OOP 规则。StructuralRules 负责业务 Wasm 禁令，在语义 AST 遍历中检查源码，再由 CheckConfiguration 传入根依赖和脚本配置验证构建边界。规则源码与产品源码同样受检。

.. design:: 源码门禁与业务构建共用单一 TypeScript 图
   :id: bb4f6ddc-4a71-48c1-bfee-f8f0fbc06804
   :status: active
   :implements: fd682212-d705-4153-8042-117bbf692fb3

   根检查用同一 Git 比较提交读取现役源码。联合按文件、声明路径、位置种类、成员及重复次数比对，不以绝对行号标识。当前树的类型别名和动态类型计算直接失败，历史显式联合只能减少。TypeScript、ESLint、依赖图、Stryker 和 CI 共用根 tsconfig.json，工作区门禁拒绝在开发范围另设 tsconfig。

   java-style/no-reflection 按相同基线和声明路径比较运行时成员反射，覆盖非数值下标、计算成员名、``in`` 及属性存在性判断、``for…in``、``delete``、属性描述符与原型反射、计算模块路径。标准符号协议和固定动态导入路径保留。校验受检仓库自身的工具配置时，可在加载边界使用集中登记的 module-path-exempt，并指明配置来源与校验用途。ESLint 拒绝反射与代码生成全局的引用。

   构建图不包含 AssemblyScript、业务 Wasm 或 ToolkitKernel。NodeBundles 只打包 TypeScript Host、Worker、Pi 和 Webview；ExtensionPackage 只装配这些产物及声明资源。业务模块不暴露仅供另一编译器消费的导出函数或专用数值类型。

   LikeC4 的 tools.coding 是静态规则唯一架构所有者。StructuralRules 在一次语义遍历中执行 no-business-wasm，识别 AssemblyScript 模块导入、ToolkitKernel 产物路径和 ``import.meta.toolkitWasm*`` 选择器；同一类检查根清单中的 AssemblyScript 依赖与编译脚本。规则检测表达式按 AST 使用位置判断，使规则源码本身接受同一检查。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 单一 TypeScript 工程与业务实现
        场景: 业务目录不能引入独立配置或第二个编译产物
          当 检查下列业务 TypeScript 同时引入独立配置和第二套编译产物
            """
            export { ToolkitKernel } from './ToolkitKernel.wasm'
            """
          那么 单一工程门禁仅拒绝业务目录的额外配置，结构门禁拒绝业务 Wasm 导入

        场景: 字符串键与属性探测绕过具名结构
          当 以空基线检查下列 TypeScript 成员访问
            """
            value['method']()
            if ('method' in value) value.method()
            values[0]
            """
          那么 新增的两处成员反射被拒绝

.. implementation:: AST 与 ESLint 门禁及 TypeScript 单实现
   :id: 9221021f-5763-4e22-98c4-e5a575cc4c26
   :status: active
   :implements: bb4f6ddc-4a71-48c1-bfee-f8f0fbc06804

   CodebaseConfiguration 在根 ESLint 配置中展开一次 javaStyle 预设，禁止类型别名、any、条件类型、infer、映射类型和模板字面量类型。java-style/no-union 按声明身份比对显式联合及联合投影。CheckTask.sourceBaseline 从 Git 比较提交读取源码，并将改名前的文件内容关联到新路径。

   FileText 直接调用 TextNormalization，PatchMatcher 直接调用 PatchRanges，NineSlicePlacement 直接调用 NineSliceGeometry，CanvasBinary 直接调用 CanvasBinaryInput 与 CanvasBinaryOutput，脚本文本和转义直接调用各自 TypeScript 类。NodeBundles、ExtensionPackage、Cli、CheckConfiguration 和 CI 不再包含业务 Wasm 编译、注入、交付或缓存输入。

   CheckTask 对全部现役实现调用 StructuralRules；CheckConfiguration 调用 StructuralRules.checkBusinessWasmConfiguration，不保留同义判断。static_oop.test.ts 读取 StructuralRules.ts 原文并要求 no-business-wasm 零命中，同时覆盖三类源码回流和根依赖、脚本回流的失败诊断。

   java-style/no-reflection 通过解析器提供的语法树和类型信息检查当前成员访问，与同一 Git 基线按声明和出现次数比较。

.. verification:: 静态 OOP 门禁与单一业务实现
   :id: e457eea5-0648-435a-8f00-743582de26ca
   :status: active
   :implements: 9221021f-5763-4e22-98c4-e5a575cc4c26

   静态 OOP 测试覆盖必填参数、嵌套泛型、字面量和不含语法节点的字符串。当前树用例要求不存在 ``type`` 别名及动态类型计算，有限值域不再使用联合或联合投影，内容完全相同的枚举直接失败；java-style/no-union 继续验证其他显式联合不能新增。

   文本、补丁、Canvas、九宫格和脚本文本测试直接调用正式 TypeScript 入口，覆盖原有边界。日常与发布 VSIX 的解包集成测试执行相同 Worker、Host 和 MCP 行为。构建和包内容测试断言不生成、不引用、不交付 ToolkitKernel、AssemblyScript 配置或业务 Wasm 绑定。

   自举用例对规则自身全文执行正式 StructuralRules.check 并要求 no-business-wasm 零违规；负例分别验证静态导入、动态选择器、产物路径、根依赖和根脚本均被同一所有者拒绝。架构检查验证 tools.coding 的文件所有权，Lint 验证规则实现和消费方无分裂入口。

   静态 OOP 回归执行运行时棘轮，核对属性访问和反射式分派的新增命中、旧违规保留、移动到新声明触发门禁，以及点号成员、数值下标和固定路径导入通过。

.. decision:: 移植已锁定的字符差异路径选择
   :id: 3ca0765a-d3bc-42d7-ba1c-c59d6a3d717b
   :status: active
   :implements: 8891a792-175d-45bc-ab63-761eab33b169

   TS 视图写回按编辑区间保留语句来源；不同的最短编辑路径会把重复文本匹配到不同位置。现有 jsdiff 8.0.4 的字符差异路径是行为基准。选择移植上游 Myers 路径选择与边界裁剪，保留其匹配结果；更换差异算法后只核对最终文本会漏掉来源变化。开发和发布共用移植后的实现，jsdiff 保留作独立对照，前端调用日志继续使用原有行差异。发布产物随附上游许可证。

.. design:: 在 TS 视图原文本层生成差异区间
   :id: 540d65ba-c391-4768-9be8-753596a39b8a
   :status: active
   :implements: 3ca0765a-d3bc-42d7-ba1c-c59d6a3d717b

   对正文按 Unicode 码点匹配，保留重复片段的对齐选择。结果使用逐条应用时的 UTF-16 半开区间，文件尾部换行单独计算。Worker 直接调用 TsViewDiff 读取有序区间及新文本切片终点；宿主组装编辑记录，使用原有 TypeScript AST 和区间移动逻辑关联语句来源。

   .. code-block:: gherkin

      # language: zh-CN
      功能: TS 视图差异保留对齐和文件尾部边界

        场景大纲: 按当前文本坐标依次重放差异
          当 计算下列 TS 视图文本之间的差异
            """
            {"original":<原文>,"updated":<修订>}
            """
          那么 差异区间和替换内容为
            """
            <编辑>
            """

          例子:
            | 原文               | 修订            | 编辑                                                                |
            | "旧😀\\r\\n末\\r\\n" | "新😃\\r\\n末\\n" | [{"start":0,"end":3,"text":"新😃"},{"start":6,"end":8,"text":"\\n"}] |
            | "ababa"            | "babab"         | [{"start":0,"end":1,"text":""},{"start":4,"end":4,"text":"b"}]       |
            | "旧😀"             | "旧😀"          | []                                                                  |
            | "a\\ud800b"        | "a\\ud801b"     | [{"start":1,"end":2,"text":"\\ud801"}]                               |

.. implementation:: 共用码点差异实现和 Worker 编辑入口
   :id: 77014f4b-957b-4dac-addc-e4d644abf136
   :status: active
   :implements: 540d65ba-c391-4768-9be8-753596a39b8a

   TsViewDiff 在既有文本模块内计算差异，用码点到 UTF-16 的位置表和已初始化的对角线路径槽保存匹配段。UTF-16 单元读取区分成对和孤立代理单元。路径索引来自当前对角线及其邻接槽。TsViewDiff.replace 统一生成编辑对象，ComputeWorker.tsDiff 执行线程任务，开发与发布产物打包同一 TypeScript 实现。

.. verification:: 对照旧路径并解包运行真实差异行为
   :id: fd7b1d8e-92cf-4018-8985-73a35bed76fc
   :status: active
   :implements: 77014f4b-957b-4dac-addc-e4d644abf136

   差异实现测试将完整区间序列同锁定 jsdiff 对照，覆盖重复文本、多种换行、空文本、代理对和大范围替换。TS 视图测试验证孤立代理单元、实际编辑后的语句来源和写回。解包测试比较日常与发布包在重复片段与换行编辑上的精确结果。

.. decision:: 将语句来源区间移动归入原文本模块
   :id: 47783dd7-909d-4ae8-b59b-9e4adf44a6ce
   :status: active
   :implements: 8891a792-175d-45bc-ab63-761eab33b169

   TS 视图写回已有顺序编辑和来源移动规则。每条有来源的语句都需计算同一组编辑的影响，计算只需整数坐标；TypeScript AST、语句来源身份和文件写入由已有宿主管理。按整次修订传入区间和编辑，避免逐语句重复计算并保留编辑坐标语义。

.. design:: 批量移动已有语句的 UTF-16 半开区间
   :id: f2e919e4-7a1b-4bb3-9e1b-f89208552462
   :status: active
   :implements: 47783dd7-909d-4ae8-b59b-9e4adf44a6ce

   宿主校验并重放编辑，按顺序提取区间和文本长度净变化。语句前的编辑平移两端，语句后的编辑不影响来源，语句内的局部编辑只移动末端；整句替换或部分跨界使原语句解绑。将相邻且不重叠的顺序编辑归入同一段，用段首坐标中的结束位置查找语句前的编辑，一次叠加其净变化，再逐条处理与语句相交的编辑。编辑回到前面的位置或重叠时开始新段，原有编辑顺序保持。开发与发布构建使用同一算法。结果仍由原文本层对照新 AST 的方法及完整区间绑定来源。

   .. code-block:: gherkin

      # language: zh-CN
      功能: TS 视图按编辑顺序移动原语句来源

        场景大纲: 用顺序编辑更新范围或解除来源绑定
          当 移动下列语句区间，每条编辑依次给出起点、终点和长度净变化
            """
            {"ranges":<原区间>,"edits":<顺序编辑>}
            """
          那么 语句区间为，负值表示已解绑
            """
            <新区间>
            """

          例子:
            | 原区间                        | 顺序编辑                                     | 新区间                           |
            | [[3,6],[8,11]]               | [[3,3,2],[6,7,1],[9,9,1]]                    | [[5,9],[12,15]]                 |
            | [[3,6],[8,11],[13,16],[18,21]] | [[3,3,2],[6,7,1],[11,14,0],[15,17,-1],[0,0,1]] | [[6,10],[-1,-1],[-1,-1],[21,24]] |

.. implementation:: Host 按次调用语句区间移动
   :id: 902e10f8-0bbe-42d9-931b-8e396fb21803
   :status: active
   :implements: f2e919e4-7a1b-4bb3-9e1b-f89208552462

   TsViewText 在重放编辑时写入起点、终点及净变化，在 placements 按来源顺序提交区间并直接调用 TsStatementRanges.move。每段以二分查找和累计净变化跳过位于语句前的编辑，再扫描相交部分。解绑以负偏移表示。宿主保留原来源对象，继续按新 AST 的实际位置关联 BeScript 写回。

.. verification:: 有序区间移动与解包脚本写回
   :id: 6c87f803-7fd4-4182-ba2a-3ef5b27ba82a
   :status: active
   :implements: 902e10f8-0bbe-42d9-931b-8e396fb21803

   TsStatementRanges 用例覆盖顺序编辑、起点插入、局部编辑、整句替换、跨界和下游偏移。现有 TS 视图用例继续验证编辑后的来源和 CRLF 坐标。两种 VSIX 的解包测试经 MCP 修改同一 TS 视图并核对实际 BeScript 文件。

哈希计算白名单
--------------

.. source:: 哈希必须按架构白名单登记并写出理由
   :id: 2e7c4a91-8b3d-4f16-a5c8-1d9e0b6f2473
   :status: active
   :source: 当前会话用户消息

   1. 哈希使用按 [LikeC4] 白名单登记，每处说明场景和必要性。
   2. 静态检查阻断白名单外调用及重复哈希、冗余校验。

.. interpretation:: 哈希站点以架构白名单为唯一许可
   :id: 5b8d1e24-9c47-4a30-b6f1-3e8d2c5a7094
   :status: active
   :implements: 2e7c4a91-8b3d-4f16-a5c8-1d9e0b6f2473

   出发点是仓库里把 SHA-256 当成第二套身份，叠在文件 revision、Git tree 和实体基准之上。沿架构权威和 Fail-Fast 的角度，许可集合必须写在 LikeC4 元素上，每处说明为什么必须摘要、摘要替代不了什么；lint 和架构检查读取同一份名单。注释豁免会把理由藏进源码，不能作为许可。文件身份继续用 inode、mtime、ctime、size 组成的 revision；内容相等用字节比较。

.. decision:: 哈希站点由 C4 白名单约束
   :id: 8f3a6c12-1e59-4d80-9b24-7c0e5a1d3862
   :status: active
   :implements: 5b8d1e24-9c47-4a30-b6f1-3e8d2c5a7094

   已有 PlatformFiles.revision、Git.indexTree、EntityBaseline.identity、Effect Cache 键和渲染器资源指纹。检视正文和实际绘制资源需要内容指纹，离线执行按平台 SDK 的 ``string.md5`` 合同返回文本摘要。官方 Schema 与工具发行包由仓内副本、锁文件和 mise 原生校验承担。候选是注释 disable、按文件黑名单或双写摘要。选择 LikeC4 ``hash`` 元数据加 分类方法站点与 description 说明，ESLint 与架构检查共用名单。转换缓存、候选匹配、预览短路、资产 GUID、字体身份、SDK 修订和 Git index 指纹复用已有身份或字节比较。

.. design:: 架构登记哈希站点并由 AST 强制执行
   :id: 0d4b9e57-2a18-4c63-8f01-6b5d3e9a2470
   :status: active
   :implements: 8f3a6c12-1e59-4d80-9b24-7c0e5a1d3862

   LikeC4 元素用 ``hash`` 声明 SHA-256 或 MD5，分类方法字段指向执行计算的声明，description 写明用途和不可替代的对象。SHA-256 用于检视与绘制的内容指纹，已登记的 MD5 用于执行 SDK 字符串运算。解析拒绝未知算法、缺少方法、非方法引用或空说明。架构与 ESLint 保留每个文件的登记声明。HashComputation 用 TypeScript AST 识别 ``createHash``、``createHmac``、``hashSync``、``crypto.hash`` 和 ``subtle.digest``。架构检查要求每个登记声明内实际调用哈希；同文件内的导入或其他声明中的计算均不能补足。ESLint 检查包括登记文件在内的实现和测试，计算只在登记声明内通过，并禁止注释豁免。

    仓内 Schema 由 CheckConfiguration 读取本地文件；pnpm 锁文件和 mise 发行包使用各自原生完整性检查。独立包对条目正文、标准和关系覆盖计算检视指纹。CanvasRenderer 只对本次绘制的资源、字体和调色板算一次指纹。预览缓存键使用实体 revision 与视口等结构化身份。转换依赖使用 GUID 路径与文件 revision。候选匹配比较磁盘字节。Git 状态使用 write-tree。未入库资源和打包字体使用 ``unsaved`` / ``bundled`` / ``build`` 与顺序 GUID。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 未登记的哈希计算
        场景: 未登记实现不能为文件字节另算摘要
          当 用根 ESLint 的 "toolkit-hash/computation" 检查以下 "tools/cli/CheckJsonSchemas.ts" 内容
            """
            import { createHash as digest } from 'node:crypto'
            export class SchemaIdentity {
              public static compute(bytes: Uint8Array): string {
                return digest('sha256').update(bytes).digest('hex')
              }
            }
            """
          那么 该 ESLint 规则仅在第 1 行报告错误

        场景: 同文件只有登记的声明可以使用哈希
          当 用根 ESLint 的 "toolkit-hash/computation" 检查以下 "src/toolkit/canvas/render/CanvasRenderer.ts" 内容
            """
            import { createHash as compute } from 'node:crypto'
            export class CanvasRenderer {
              public static render(): string {
                return compute('sha256').digest('hex')
              }
              public static unrelated(): string {
                return compute('sha256').digest('hex')
              }
            }
            """
          那么 该 ESLint 规则仅在第 7 行报告错误

.. implementation:: 白名单站点与非许可哈希删除
   :id: 7a1c5f83-4e26-49b0-a3d8-2f9c6b0e1584
   :status: active
   :implements: 0d4b9e57-2a18-4c63-8f01-6b5d3e9a2470

   ArchitectureRules 解析 ``hash`` 元数据和分类方法引用 并导出 ``hashSites``。CheckArchitectureFiles.run 调用 HashComputation.missingSites 查验登记声明的调用，根 ESLint 配置使用同一类检查所有计算的位置。两处共用 TypeScriptSource 的声明解析。检视与绘制的 SHA-256 由 ``tools.cli.review_binding`` 和 ``toolkit.canvas.render.entry`` 登记。``toolkit.script.language.execution.string_md5`` 绑定 ``GameTestGlobalStringCalls.md5``，供离线执行 SDK 字符串运算。其他场景依实际需求使用 revision、字节比较或固定身份标记。

.. verification:: 白名单放行与非许可计算失败
   :id: 3e9d2b46-7f10-4c85-b1a4-8d6e0c2f5931
   :status: active
   :implements: 7a1c5f83-4e26-49b0-a3d8-2f9c6b0e1584

   architecture_files_rules 用最小模型验证缺少方法、非法算法被拒绝，白名单来自分类方法引用。登记方法实际计算时通过，仅导入 API 或只在同级方法计算时报告登记方法缺少计算。mature_rules 和正式场景覆盖登记方法通过、同文件其他方法与非登记文件失败，mature_rules 还验证拒绝 eslint-disable。根测试入口运行上述文件和相关治理、预览及产物测试。

工具与测试的检查输入所有权
----------------------------

.. interpretation:: 检查输入按任务注入并限制重复构造
   :id: 068c7c9d-5792-4d0b-b3a5-7497e5393696
   :status: active
   :implements: 9c2407fc-0e36-407a-b1a4-6327416618d9

   工具及测试由任务入口持有本次输入，各检查消费同一份文件清单、模型或语法树。测试在改变文件集合或模型时取得新输入。保持独立任务并发，按工作树、暂存树和提交版本隔离输入。静态检查保护取得输入和消费输入的职责边界。

   进程内已有对象时，消费对象本身。直接 JSON 往返拷贝由静态门禁拒绝。文件、网络、标准输入输出及明确使用 reviver 或 replacer 的转换仍按协议处理。

.. decision:: 使用现有架构入口和 TypeScript 解析器
   :id: 68298001-a485-4d15-9ef3-4f16c4d5dfc6
   :status: active
   :implements: 068c7c9d-5792-4d0b-b3a5-7497e5393696

   复用 ArchitectureProject、Git 文件枚举、TypeScript SourceFile 和 ESLint 原生模块限制。用显式只读数据传递代替各检查中的重复读取，避免进程全局缓存隐式共享不同版本或保留整仓 AST。独立进程继续拥有各自的输入和原生缓存。

   复用已安装的 Unicorn 拷贝规则识别直接 JSON 往返。进程内依赖图调用沿用 dependency-cruiser 的公开选项类型，把报告输出开关排除在调用契约外。

.. design:: 架构快照和逐文件语法树输入
   :id: 46457770-4452-4c88-87d1-16f09f54f6cc
   :status: active
   :implements: 68298001-a485-4d15-9ef3-4f16c4d5dfc6

   独立包的 ArchitectureProject 返回所选版本的架构模型和文件清单。归属、配置、结构、重复检测和测试指标接收清单。配置检查消费同一模型并直接使用 ESLint 配置工厂。检查层通过 ESLint 原生规则禁止导入快照加载的值入口，快照类型可作为参数合同。

   CheckTask 逐文件读取并构建一棵 TypeScript SourceFile，传给结构、环境变量、路径和导入规则，处理完该文件后释放引用。架构检视目标与模型来自同一次解析。需求切片按批共用禁用库和自动类型加载的语法诊断 Program。

   逐文件扫描的词表检查由入口按需提供源码迭代器。工具和测试中的循环体及直接递归应复用对象 schema，构造由外层任务或固定声明持有。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 架构快照和逐文件检查共用所选输入
        场景: 工作树新模块进入逐文件规则，原暂存树保持独立
          当 向已暂存架构之外的工作树增加实现模块，并在新源码中使用业务 Wasm 路径
          那么 新模块和源码只出现在工作树快照，逐文件治理只拒绝工作树的违规输入

.. implementation:: 注入架构输入与复用逐文件解析
   :id: 3a5d9f83-cbc9-4db4-85be-d3edf9b95a34
   :status: active
   :implements: 46457770-4452-4c88-87d1-16f09f54f6cc

   CommitCheck、CLI 和测试工具装配共享快照，WorkspaceFiles 筛选显式提供的路径。CheckTask 向各语法消费者传入同一 SourceFile。代码锚点检查只解析架构声明的引用文件。根 ESLint 装配约束工具检查层对 ArchitectureProject 的值导入。

   DuplicateKnowledge.scan 的输入为逐项迭代器，工作树入口在迭代时读取当前文件。CheckTask 的 reuse-object-schema 使用现有 AST 校验拒绝在循环体和直接递归中创建 Zod 对象 schema。

.. verification:: 核对输入隔离和禁止重新发现
   :id: 779e574b-a06b-4643-8c08-5b7925c82ebd
   :status: active
   :implements: 3a5d9f83-cbc9-4db4-85be-d3edf9b95a34

   架构项目用例分别比较工作树与已提交树的文件清单和架构元素。配置和指标用例改变内容时复用输入，改变模型或文件范围时更新输入。ESLint 用例验证检查层的别名值导入被拒绝，类型导入通过。原有错误用例验证各语法检查在消费已有 AST 后继续报告违规。

   根 ESLint 装配在工具、测试和 JavaScript 脚本中拒绝直接 JSON 往返拷贝。规则用例也验证原生对象拷贝、单向序列化、单向解析与显式 reviver 通过此项检查。

   结构规则用例分别验证循环体和直接递归中重建 schema 被拒绝，循环外定义以及循环输入表达式中的一次性校验通过。

.. interpretation:: 从实际工作消除测试与环境准备的重复成本
   :id: 77acbdab-b642-400b-b35a-5691c3902d64
   :status: active
   :implements: 32a2d7db-f747-4cd4-b8e9-6c01fbabd66f

   1. 以全量测试的实际耗时追踪测试动作、依赖准备及产物生命周期，定位最长用例的成本。
   2. 保留真实状态边界所需的 [验证]，消除相同输入的重复解析、进程启动和依赖安装。
   3. 环境自愈由正式入口和工具原生安装状态承担，复用方案由环境准备及可执行规范 [设计] 承接。
   4. 优化后继续核对真实入口、结果和边界，性能断言采用所属 [需求记录] 的统计口径。

Host 与 CI 性能诊断
--------------------

根检查先执行格式与治理检查，成功后依次执行死代码检查和共享类型检查。共享类型检查先收集 TypeScript 诊断，再使用同一 Program 运行 ESLint。格式检查直接复用根检查已加载的 LikeC4 模型与文件清单。主分支的可维护性报告在检查成功后生成。

CI 在启用 Node fatal report 的 Linux 作业中使用 GNU time 记录根脚本的耗时、最大 RSS 和退出码。子任务最大 RSS 表示该任务的单进程峰值。共享类型检查的 V8 老生代上限为 3072 MiB，实测峰值 RSS 超过 3584 MiB 时失败。Node fatal report 提供异常退出时进程的分配和调用栈信息。

.. interpretation:: 重任务的资源放大由静态门禁阻断
   :id: 2975bd3e-79d0-48df-8d98-802a1ad57af5
   :status: active
   :implements: 1abf78bf-590e-4e1d-95a3-20a60028cd13

   从重任务的输入规模、并发调度和测试隔离三处控制同机内存放大。静态门禁在检查阶段拒绝扩大输入或未经预算的并发。进程 RSS 和故障报告用于核对实际运行结果。

.. decision:: 复用既有检查入口及工具原生预算
   :id: 103d0f3a-b28c-42df-8e4d-f907f2005729
   :status: active
   :implements: 2975bd3e-79d0-48df-8d98-802a1ad57af5

   使用 CheckTask 已解析的 TypeScript 语法树和 CheckConfiguration 已加载的 Vitest 配置。测试的类型信息来自独立最小项目。Vitest 使用按当前运行资源计算的原生线程上限。同一检查进程按前一阶段结果调度重任务，保留原生增量缓存。

.. design:: 类型检查输入和重任务调度边界
   :id: 0337c33f-c14b-4237-a4f7-baaa75fec796
   :status: active
   :implements: 103d0f3a-b28c-42df-8e4d-f907f2005729

   根 ESLint 配置持有整仓类型图输入。共享配置工厂默认提供语法规则，类型规则的行为用例显式加载一个源文件和标准库组成的项目。ESLint API 调用明确关闭配置自动发现。代码、测试和配置进入同一资源规则。

   默认 CI 分步执行静态检查与常规测试。手动全量覆盖率单独运行。静态检查根入口运行格式与治理、类型检查、死代码、Lint 及适用的需求图验证。覆盖率与普通测试入口共用 mise 产物准备，交付站点、Host 的 ComputeWorker、Pi 扩展和发布 VSIX，再使用同一 Vitest 配置、原生线程隔离和自适应并发。VSIX 用例直接读取准备阶段交付的归档。

   浏览器对照测试由外层套件共用一次浏览器和 CanvasKit 初始化。同一项目的画布用例顺序复用一个浏览器上下文和页面，每个画布重新导航后逐项对照，项目用例组结束时关闭页面和上下文。需求验证对同一 HEAD 和 base 复用同次调用已取得的报告。VSIX 集成测试检查压缩归档大小、解包成员数、单成员大小和解包总量，顺序写出归档成员，并按独占目录中的全部保留文件核对夹具大小。

   覆盖率命令在同一 Vitest 入口开启 V8 覆盖率，使用运行时默认优化策略和按资源预算计算的线程上限。不得为降低进程树内存而牺牲测试执行速度。根脚本门禁限制该直接入口只能由 ``test:coverage`` 使用，并拒绝恢复速度折损参数。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 覆盖率重任务只从资源受管的根脚本启动
        场景: 同一 Vitest 命令只能由覆盖率脚本启动
          当 检查根脚本 "test:coverage" 的下列命令
            """
            node ./node_modules/vitest/vitest.mjs run --configLoader native --coverage
            """
          那么 治理门禁通过
          当 检查根脚本 "coverage:extra" 的下列命令
            """
            node ./node_modules/vitest/vitest.mjs run --configLoader native --coverage
            """
          那么 治理门禁仅报告 "package.json scripts.coverage:extra: 未登记的后台入口 node; 使用根脚本或已登记的原生命令"

.. implementation:: 检查入口的静态资源规则
   :id: 8afeca9b-609a-48fe-a0f0-5e219e2ebf10
   :status: active
   :implements: 0337c33f-c14b-4237-a4f7-baaa75fec796

   CheckTask 调用 ResourceBoundary 检查 ESLint 配置来源、类型项目入口及 CommitCheck 阶段调用。CheckConfiguration 核对根脚本与 Vitest 的线程池、隔离和 worker 上限。BackgroundScripts 将 ESLint 与 Vitest 的直接调用限制在正式根脚本，根脚本和 mise 任务转发这些入口时须沿用其资源参数。

   ResourceBoundary 检查 Playwright 浏览器启动位于套件共用的单次 beforeAll，拒绝持有浏览器的用例并发和测试绕过 VSIX 解包入口。VSIX 压缩归档上限为 24 MiB，解包上限为 512 个成员、单成员 12 MiB、总量 64 MiB。独占夹具目录保留量上限为 96 MiB。

.. verification:: 资源放大场景回归
   :id: c8a43d66-b9b1-4995-9bb6-a8ddf10902fb
   :status: active
   :implements: 8afeca9b-609a-48fe-a0f0-5e219e2ebf10

   用编译器解析的代码输入验证 ESLint 隐式配置与异步回调内启动重任务会被拒绝，显式隔离与顺序等待可以通过。用 Shell AST 校验正式根脚本通过、另设入口和转发追加参数被拒绝。保留语法和类型规则的行为用例。通过完整覆盖率运行与 RSS 记录核对内存实际峰值。

   AST 用例验证逐用例启动、重复启动和浏览器用例并发被拒绝。实际需求验证覆盖 HEAD 和 base 指向同一提交时的验证结果。归档用例使用小成员验证超出成员数预算立即失败，真实 VSIX 集成用例核对独占夹具上限。

.. interpretation:: 本地模拟主动启用运行时资源门禁
   :id: 81dfee65-8ca7-46c1-8e83-68712877c262
   :status: active
   :implements: 5325eced-392d-485a-b378-4360183e9e6e

   用户要求本地模拟启动时同时启动监视，持续观察内存和 CPU。超限触发同次运行失败与任务终止。适用范围是本地模拟，远端工作流保持自己的执行入口。本地默认使用宿主的资源配置，显式选择 Actions 档压低资源以重现故障。并行工作共同借用同一输入对应的重对象，内存容许时提高并发。自举静态检查约束重对象的构造所有者，资源档与并发不改变该所有权。

.. decision:: 复用原生进程计数和根脚本
   :id: b70028f6-c181-4dd1-af72-468e33cf7561
   :status: active
   :implements: 81dfee65-8ca7-46c1-8e83-68712877c262

   GNU time 已提供任务结束统计。运行时需要采样同一阶段的全部子进程并终止整组，因而本地入口使用操作系统的进程计数与终止命令。整仓类型诊断与 Lint 采用 TypeScript 原生增量编译器与 typescript-eslint 的 Program 注入能力，复用原有 TypeScript 与 ESLint 缓存。解析器闭包持有 Program，ESLint 缓存仍序列化普通配置。

   单文件规则按已解析源码对象复用符号检查器，使用弱引用避免把文件保留到分析结束之后。比较两棵文件树时按 LikeC4 路径和正文逐一核对，相同输入借用同一模型，文件清单仍来自各自的树。审计投影由模型持有一个惰性计算，按文件依次从同一语言服务取得精确范围。这样共用单次初始化和投影，又能在后台并行消费者之间保留原有的资源预算，无需跨进程传送完整模型。

.. design:: 模拟任务的进程树资源预算
   :id: 684d79fd-d5cf-48c8-87fe-4e0a1f65b25b
   :status: active
   :implements: b70028f6-c181-4dd1-af72-468e33cf7561

   ``mise run check:ci:local`` 准备工具环境后启动本地模拟。治理检查、死代码检查、共享类型检查、gitlink、预览构建、集成构建和默认 CI 所选测试项目依次运行。每个阶段在独立进程树内完成，退出后释放该阶段的内存。远端继续直接执行 CI 根脚本。

   内存阈值取所选档的 V8 最大堆的 80%，用于比较阶段进程树的常驻内存合计。CPU 以采样间隔内消耗的 CPU 时间除以实际间隔，单位为逻辑核。默认档使用宿主可用逻辑核数和当前 V8 最大堆。附加 ``--actions`` 将启动器及其后代的 CPU 亲和性压至最多 2 核，将阶段 Node 的老生代设为故障日志中的 2048 MiB，由同一 Node 读取此配置的总堆上限。``TOOLKIT_LOCAL_CI_MAX_CPU`` 用正数进一步降低 CPU 上限。测试 worker 数取资源预算和既有自适应策略的较小值。

   监视器与任务并行，每次采样检查内存和 CPU，首次超限立即终止阶段进程树并停止后续阶段。输出包含阶段、指标读数、阈值和主要进程。Windows 从 Win32_Process 读取工作集与 CPU 时间并使用 taskkill 终止进程树。Linux 从 ps 和 procfs 读取进程计数并按独立进程组终止。检查结果以任务自身的退出码为准，违反预算返回失败。

   自举工具的 Program 创建集中于 TypeScriptPrograms。共享类型检查仅打开一个整仓增量 Program。类型诊断从增量构建器取结果，ESLint 解析器和构造规则借用底层 Program。单文件符号规则对同一语法树共享检查器，不同正文保留隔离。架构输入相同的工作树和 Git 快照共用模型，各自保留文件清单。每个模型的审计投影由同一个语言服务读取，并发请求共用投影。静态门禁拒绝其他自举模块创建 Program 或加载 LikeC4 工厂。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 本地 CI 模拟的运行时资源门禁
        场景大纲: 同时监视实际进程的内存和 CPU
          当 在 <内存> KiB 和 <CPU> 个逻辑核的预算下监视 "<负载>" 进程
          那么 监视阶段返回 <退出状态>
          例子:
            | 内存   | CPU | 负载 | 退出状态 |
            | 16384  | 512 | 空闲 | 1        |
            | 524288 | 0.1 | 忙等 | 1        |
            | 524288 | 512 | 空闲 | 0        |

.. implementation:: 本地模拟监视进程
   :id: 613361bb-3e1f-4919-af5b-0189f0d2b450
   :status: active
   :implements: 684d79fd-d5cf-48c8-87fe-4e0a1f65b25b

   LocalCi 设置阶段、宿主和 Actions 档的 V8 内存阈值与 CPU 阈值。根脚本阶段由同一 Node 直接执行 pnpm 生命周期提供的入口。LocalCiMonitor 启动、测量和终止各阶段进程树，并传入所选堆大小。TypedCheck 调用 TypeScriptPrograms，根 ESLint 解析器和 ServiceConstruction 消费共享 Program。ResourceBoundary 校验自举代码的创建位置。

   TypeScriptPrograms 按 SourceFile 对象共享单文件检查器。CommitCheck 经 ArchitectureProject 比较架构源文件并复用模型。ArchitectureRules 持有投影任务并在所有文件读取完毕后释放语言服务。ResourceBoundary 同时拒绝未授权的工厂调用入口和同一所有者新增的整仓构造点。

.. verification:: 本地模拟的内存与 CPU 实测门禁
   :id: 7b54737a-9bc1-4fc8-877f-484fa9509340
   :status: active
   :implements: 613361bb-3e1f-4919-af5b-0189f0d2b450

   Gherkin 使用实际 Node 子进程执行终止与成功退出场景。空闲进程超过低内存预算时失败，忙等进程超过低 CPU 预算时失败，预算内空闲进程正常退出。

   定向回归以对象身份验证同一源码重复请求时共用检查器，同路径的新正文使用独立检查器。临时 Git 工程分别验证只更改非架构文件时共享模型，新增架构正文时工作树独立建模。投影回归核对请求共用 Promise，且完整投影保留直接子级摘要。静态门禁行为用例覆盖未经授权的导入、动态导入、构造别名和所有者中的重复构造点。

.. interpretation:: 变异任务在运行中调整进程占用
   :id: 72452c78-fde1-42e3-8d41-cf2f4ee1c756
   :status: active
   :implements: 6f90f553-2f0b-4183-9d84-42e18bb7cdca

   系统耗尽记录中提交量接近 195.84 GB 上限，单个 Node 进程提交约 32.73 GB，内核分页池 FMfn 标签约 72.59 GB。系统分页池包含其他负载，无法据此确定变异进程的占用或蓝屏归因。Vitest 的线程上限只覆盖单个运行器，Stryker 同时预建检查器和运行器，队列还保留已完成任务。应在两类工作共同派发时限制新增进程，及时释放不再使用的资源。压力仅改变后续调度，保留在途结果，任何余量下均能推进下一项。

.. decision:: 在 Stryker 工作池派发时共享可变并发额度
   :id: 4f365492-0af1-40f0-978d-b591a0ab3025
   :status: active
   :implements: 72452c78-fde1-42e3-8d41-cf2f4ee1c756

   Stryker 的启动参数只能给出静态上限，设为一仍会分别初始化两类进程。沿用受管补丁在工作池接入每次运行独立的 p-queue 队列，保留原生令牌分配、任务计划和报告。通过按需创建、空闲复用和完成后回收调节进程数量，退出时由队列的 onIdle 等待收尾。Windows 通过 Koffi 读取系统物理及提交余量，结合 Node 可用量决定是否扩张，避免使用分页池绝对值或强制终止。

.. design:: 变异工作按需启动并在压力下串行推进
   :id: 44ad1c63-9572-4d67-952d-ea045b304635
   :status: active
   :implements: 4f365492-0af1-40f0-978d-b591a0ab3025

   检查与运行共享一个起始槽位。每秒采样，预留物理内存的四分之一，每新增一个进程按 3072 MiB 估算。有待办且余量充足时每轮最多增加一个槽位，受 CPU、显式上限与 Stryker 原生令牌约束。余量低于预留时收缩，最低保留一个槽位。降速不取消正在执行的任务，空闲和完成后多余的进程由所属池释放。任务完成后移出待办集合，结束时释放工作池和采样器。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 变异任务在系统压力变化时持续推进
        场景大纲: 资源恢复后允许等待中的任务并发
          当 两项变异工作共享一个起始槽位且预留 4096 MiB，采样可用内存为 <可用> MiB
          那么 变异工作的并发额度为 <额度> 且两项工作都完成
          例子:
            | 可用 | 额度 |
            | 0    | 1    |
            | 7167 | 1    |
            | 7168 | 2    |

.. implementation:: 工作池按共享队列额度借用进程
   :id: 72d05379-58d9-404a-b347-14a61e227812
   :status: active
   :implements: 44ad1c63-9572-4d67-952d-ea045b304635

   MutationTest 将 MutationWorkers 绑定到本次 Stryker 异步调用，按秒更新并发并在退出时清除监测。两个池通过同一队列领取工作资格，各自管理可复用进程。受管补丁保留未完成项以便错误传播和释放。

.. verification:: 核对变异任务的进度和并发变化
   :id: 9db7bdf2-90eb-42f4-bbdd-204e9a943a16
   :status: active
   :implements: 72d05379-58d9-404a-b347-14a61e227812

   场景检查零余量和扩容临界值。mutation_workers.test.ts 通过真实 Stryker 工作池交错执行检查和测试，验证初始化不预建进程、降速时保留在途工作、后续任务全部交付以及池关闭后的资源释放。

.. interpretation:: 并发度随宿主资源调整
   :id: c339a5fb-44b8-42b5-9e39-35809a844e69
   :status: active
   :implements: 6f7369ef-afe3-424f-bb6f-f510e27a24a0

   开发机和 CI 都应利用当前可用的计算资源。通用并发度随 CPU、内存与任务开销调整，使用者可显式给定本次运行的上限。禁止把低并发数字和全局串行配置当作资源治理。静态门禁保护调度来源，行为用例验证不同资源输入确实产生不同并发度。

.. decision:: 使用 Node 资源读数和 Vitest 原生配置
   :id: 3766adc9-db49-42f2-8cc6-c919d0933512
   :status: active
   :implements: c339a5fb-44b8-42b5-9e39-35809a844e69

   使用 Node 的 availableParallelism 和 availableMemory 读取调度时的 CPU 与进程可用内存。沿用 Vitest 的原生 worker 池与文件调度配置。根脚本和 CI 经过同一个策略入口，避免以环境名称和机器类型维护档位，也不建立额外进程池。通过正式环境变量提供单次运行上限。

.. design:: 测试与覆盖率共享自适应并发策略
   :id: 7a64e49a-2782-434f-9e0a-26da17c66b4e
   :status: active
   :implements: 3766adc9-db49-42f2-8cc6-c919d0933512

   对本次运行先采样可用 CPU 和内存，在扣除协调进程余量后按任务类型计算内存槽位。覆盖率采集和汇总与测试工作同机运行，覆盖率的槽位预算高于普通测试。初始预算为协调进程 1024 MiB、普通测试线程 1024 MiB、覆盖率线程 1536 MiB。内存只够小规模定向测试时保留一个 worker。环境变量 ``TOOLKIT_TEST_MAX_WORKERS`` 接受正整数，只降低本次计算所得并发度。

   静态检查实际 Vitest 配置的 maxWorkers 必须调用统一策略，拒绝字面量、按环境固定数及覆盖该字段的对象成员。正式配置要求线程隔离和文件并行。重操作在其资源生命周期内另行控制。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 测试线程数遵守宿主资源和显式上限
        场景大纲: 从本次输入计算可运行线程数
          当 在 <CPU> 个 CPU 和 <内存> MiB 可用内存下为 "<任务>" 计算线程数，上限为 "<上限>"
          那么 测试并发度为 <线程>
          例子:
            | CPU | 内存  | 任务   | 上限 | 线程 |
            | 8   | 7168  | 测试   |      | 6    |
            | 8   | 7168  | 覆盖率 |      | 4    |
            | 2   | 7168  | 覆盖率 | 6    | 2    |
            | 8   | 7168  | 覆盖率 | 3    | 3    |
            | 8   | 1024  | 覆盖率 |      | 1    |
        场景: 上限必须是正整数
          当 在 8 个 CPU 和 7168 MiB 可用内存下为 "测试" 计算线程数，上限为 "0"
          那么 线程数上限输入被拒绝

.. implementation:: 原生线程池消费统一的并发度
   :id: 8fcea78a-48ed-4f03-8205-5f6a853fcac3
   :status: active
   :implements: 7a64e49a-2782-434f-9e0a-26da17c66b4e

   TestConcurrency 使用本次资源、覆盖率模式和显式上限计算 worker 数。Vitest 配置把计算结果传给原生 maxWorkers，HostProcess 向正式子进程传递环境上限。CheckTask 通过 ResourceBoundary 校验计算入口，CheckConfiguration 校验实际线程池、隔离和文件并行。

.. verification:: 对照不同 CPU、内存和任务配置
   :id: 0a0610c6-b6ee-4db0-ae25-d8dbd1bf100a
   :status: active
   :implements: 8fcea78a-48ed-4f03-8205-5f6a853fcac3

   输入多核、余量不足、覆盖率及显式上限验证计算结果和异常输入。解析实际配置形态验证固定 worker、环境固定档位和覆写统一计算结果时报错。

Host 在 VS Code Extension Host 或 Pi 的 Node 进程内执行主业务。开发者通过 Node Inspector 和 VS Code JavaScript Debugger 按需采集 CPU 和堆分配样本。使用待诊断进程的调试会话重放实际操作。

VS Code 使用 ``code --inspect-extensions=9230 <工作区>`` 启动待诊断实例，随后从开发仓库连接 ``Toolkit Host · VS Code``。Pi 启动时设置 ``NODE_OPTIONS=--inspect=127.0.0.1:9231``，随后连接 ``Toolkit Host · Pi``。在目标调试会话中使用 Take Performance Profile，选择 CPU Profile 或 Heap Profile，重放实际调用后将采样结果保存到开发仓库根的 ``_build``。


动态访问和异常捕获
------------------

.. interpretation:: 通过列表、字典和具名异常表达控制流
   :id: 9a8ddb99-070c-47dd-b8b3-3172495f155a
   :status: active
   :implements: 23174907-4e41-4085-bf99-8480ef55051c, 8fde2825-52e3-4dc8-a3ee-f9d5ea70acc3

   数值下标表示列表的位置。普通数据通过具名字段访问，动态键使用字典。对象枚举、属性探测和 undefined 比较由静态门禁定位。unknown 只在外部数据进入系统和原生异常捕获处保留，越过边界前须收窄。静态豁免标签集中登记。异常处理以项目 QuillKitException 为受检异常共同父类，通过 JSDoc 契约和类型继承静态追踪传播。异常分派必须区分已处理并消除的类型与继续上抛的类型。

   类型、受检异常和可空检查共用一条 ESLint 配置。工程只声明作用范围、异常根类、Option 声明及检查基线。由 ESLint 控制规则开关、严重级别、位置和报告，消费方只需配置规则。严格检查须能检出存量动态访问、内部 unknown 和不合规捕获，以验证清偿结果。规则由独立仓库经 CI 发布，轻量可空实现和共享插件由规则包维护。

.. decision:: 复用声明级棘轮和正式 ESLint 的类型信息
   :id: 45308121-d68d-4370-8942-bd3ca6c29bfa
   :status: active
   :implements: 9a8ddb99-070c-47dd-b8b3-3172495f155a, 525bd3b9-6409-4465-89b2-9b028c6dc05e

   独立 MIT 包 ts-java-rules 将规则和共享插件组合成 ESLint flat config 预设。共享预设能直接使用 ESLint 的规则选择、禁用说明及格式化工具。检查通过 TypeScript 解析器取得现有 Program 和 TypeChecker。包内部用轻量 Boxed Option，按配置识别受检工程的 Option 声明，无需安装 Effect。异常根类型和构造参数位置由消费方声明，以便按继承追踪传播并保留结构化上下文及原始原因。按声明比较 Git 基线可定位新增的动态访问，严格模式检查存量。GitHub Actions 通过测试后发布同一份 npm 归档。

.. design:: 静态访问和 catch 分派门禁
   :id: e23e5b0b-11aa-41e5-80af-6a714dba8e1b
   :status: active
   :implements: 45308121-d68d-4370-8942-bd3ca6c29bfa

   根 ESLint 配置用一条 javaStyle 声明启用类型、异常与可空约束。预设从解析器取得语法树和类型信息，按文件范围检查显式注解、成员权限、只读输入、具名类型、名义屏障、字典、列表访问和异常契约。规则通过 context.report 报告，ESLint 返回规则名、严重级别和行列。
   java-style/no-reflection 拒绝对象枚举、in 和对 undefined 的相等或不等探测。根检查的 ``--strict-style`` 模式对受管实现执行无基线扫描，检出 java-style/no-reflection、java-style/no-internal-unknown 或 java-style/catch-dispatch 的任一存量违规即失败。类型化门禁检查数值下标的接收者必须是数组、只读数组、元组或标准二进制数组。普通对象使用具名字段，动态字典使用 Map 或 ReadonlyMap。
   java-style/no-internal-unknown 拒绝新增内部显式 unknown。catch 绑定和带来源说明的输入边界保留。registered-exemption 拒绝未登记的豁免标签。java-style/catch-dispatch 检查显式 unknown catch 及分派链末尾的原样重抛。
   受检异常以 QuillKitException 为共同根类型。每个传播受检异常的函数、方法及回调使用具名 JSDoc ``@throws {异常类型}`` 声明契约。调用点将被调用声明的异常类型纳入当前函数契约；直接抛出的受检异常类型也纳入。已有捕获分支按 TypeChecker 类型关系消除已处理的类型，其他类型继续沿调用声明传播。声明类型必须能覆盖实际未处理类型，``@throws`` 类型本身必须继承 QuillKitException。
   捕获受检异常时使用 ``catch (cause: unknown)``，随后以单一 if、else if、else 链按派生类型到父类型排列。分支类型覆盖 try 体调用声明的受检异常。末尾 else 必须只执行 ``throw cause``，用于原样传播未声明或意外异常，即使此前已有分支匹配 QuillKitException 根类型也必须保留。
   以具名异常类型分支替代以 ``Failure.code`` 字符串识别异常的 catch 特判。FailureGroup 继承 Failure，并继续承载分组中的原始错误。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 动态结构访问和异常捕获
        场景: 拒绝新增的枚举、存在性探测和内部 unknown
          当 以空基线执行静态结构规则检查下列 TypeScript
            """
            Object.entries(value)
            if ('read' in value) value.read()
            if (key !== undefined) use(key)
            function copy(input: unknown): string { return String(input) }
            try { call() } catch (cause: unknown) { if (cause instanceof RangeError) recover() }
            """
          那么 静态结构诊断按顺序出现在 "java-style/no-reflection@1 java-style/no-reflection@2 java-style/no-reflection@3 java-style/no-internal-unknown@4 java-style/catch-dispatch@5"

        场景: 调用传播、继承顺序、分支覆盖与最终重抛按真实 TypeScript 类型检查
        当 对下列同一 TypeScript Program 执行受检异常检查
          """
          import { QuillKitException } from './toolkit/foundation/failures/Failure.js'
          export class DataFailure extends QuillKitException {}
          export class DetailedDataFailure extends DataFailure {}
          /** @throws {DetailedDataFailure} */
          export function readData(): void { throw new DetailedDataFailure() }
          /** @throws {DetailedDataFailure} */
          export function forwardData(): void { readData() }
          export function consumeData(): void {
            try { forwardData() } catch (cause: unknown) {
              if (cause instanceof DetailedDataFailure) { return }
              else if (cause instanceof DataFailure) { return }
              else { throw cause }
            }
          }
          export function invalidOrder(): void {
            try { forwardData() } catch (cause: unknown) {
              if (cause instanceof DataFailure) { return }
              else if (cause instanceof DetailedDataFailure) { return }
              else { throw cause }
            }
          }
          export function missingElse(): void {
            try { forwardData() } catch (cause: unknown) {
              if (cause instanceof QuillKitException) { return }
              throw cause
            }
          }
          """
        那么 有效传播与消费无诊断，invalidOrder 和 missingElse 均报告受检异常违规

.. implementation:: 扩展结构检查和正式 ESLint
   :id: 443f40de-02fd-45e1-ad84-114faa56587e
   :status: active
   :implements: e23e5b0b-11aa-41e5-80af-6a714dba8e1b

   CodebaseConfiguration.create 通过 CodebaseConfiguration.javaStyle 加载 ts-java-rules 的 javaStyle 预设，声明 QuillKitException 所在文件与类名、Option 构造器以及适用文件。预设注册 Unicorn 和 ESLint Comments。workspace.mjs 为 ESLint 提供当前 TypeScript 工程和 Git 基线，TypedCheck.lint 调用 lintFiles 并输出 ESLint 报告。

   Lysander972/ts-java-rules 仅从包根导出 ESLint 插件和预设。GitHub Actions 在 PR、主分支推送和版本标签上构建、测试和打包，标签与版本一致时通过 npm Trusted Publishing 发布。

.. verification:: 验证新增结构诊断
   :id: 7040ecc8-e804-4566-a5a6-243bc397e8c8
   :status: active
   :implements: 443f40de-02fd-45e1-ad84-114faa56587e

   包测试通过 ESLint Linter 验证受检异常传播、分派顺序、跨文件 Option 清空、声明级联合比较、规则级别和禁用行为。Toolkit 的 checked_exception_rules.test.ts、static_oop.test.ts、style_rules.test.ts 与 ArchitectureBehaviorSteps 通过 ESLint 验证真实 TypeScript 工程及规则诊断。

空值兜底登记
------------

.. source:: 必要的空值兜底须登记理由
   :id: c9d5bb92-3b5d-47cc-9a5f-88f2d2a1aa17
   :status: active

   1. 缺值表示错误时，显式报告错误，保留诊断信息。
   2. 业务合同规定缺值分支时，在所属声明登记缺值条件和默认值的依据。
   3. 静态检查拒绝未登记的兜底。

.. interpretation:: 默认值须有所属声明的依据
   :id: 7171f041-636b-43bf-ba82-9899209d3ea9
   :status: active
   :implements: c9d5bb92-3b5d-47cc-9a5f-88f2d2a1aa17

   空值合并和空值赋值都在缺值时引入替代值。静态门禁须检查登记是否存在。业务条件和默认值的合理性通过所属合同检视，类型已证明无效的兜底仍由既有类型化规则诊断。

.. decision:: 复用静态结构检查和方法级标签
   :id: 317992f7-e973-401f-b8ab-2fcaff739bb3
   :status: active
   :implements: 7171f041-636b-43bf-ba82-9899209d3ea9

   现有类型化规则可以拒绝多余的操作，但无法要求业务依据。ESLint 预设复用 TypeScript 解析器的语法树及已有 ``@fallback`` 标签。按运算符和 JSDoc 的所属声明核对登记，无需新增解析器或登记文件。

.. design:: 逐处检查空值运算符的登记
   :id: 003b228c-f81e-4378-af64-13f67e4c03c0
   :status: active
   :implements: 317992f7-e973-401f-b8ab-2fcaff739bb3

   受管实现和测试源码中的每个 ``??`` 或 ``??=`` 都须在所属方法、构造器、访问器或函数声明登记一条有文字理由的 ``@fallback``。标签只供所属声明使用，每条登记只覆盖一个运算符。未登记的运算符与空理由或错位的标签均报告 java-style/require-fallback-reason。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 空值兜底登记
        场景: 只有所属声明的登记可以覆盖空值运算符
          当 执行静态结构规则检查下列 TypeScript 的空值兜底
            """
            function missing(): string { return input ?? standard }
            /** @fallback 协议未提供标签时使用公开工具名。 */
            function registered(): string { return label ?? toolName }
            function assign(): void { value ??= standard }
            """
          那么 静态结构诊断按顺序出现在 "java-style/require-fallback-reason@1 java-style/require-fallback-reason@4"

.. implementation:: 根静态门禁检查空值兜底登记
   :id: 0da75073-a5de-4b9e-8e37-97a714a8747e
   :status: active
   :implements: 003b228c-f81e-4378-af64-13f67e4c03c0

   预设在实现和测试文件上启用 java-style/require-fallback-reason。ESLint 解析器保留 JSDoc，规则在运算符或无效标签所在位置报告。

.. verification:: 检查未登记和错误登记的空值操作
   :id: d1ac0015-4bb5-433f-83ae-86168fb61792
   :status: active
   :implements: 0da75073-a5de-4b9e-8e37-97a714a8747e

   ArchitectureBehaviorSteps 通过 ESLint 核对规则名和诊断行。回归用例覆盖未登记、链式合并、复合赋值、空理由、登记不足、错位和字符串文字。

字段可空性
----------

.. interpretation:: 字段可空性取决于写入值
   :id: a6e937d5-4d1e-4f57-9413-cbb074364f10
   :status: active
   :implements: 5d43b142-b95d-41d9-bed0-509cf489306b

   声明允许缺值会让调用方承担额外分支。应合并同一字段的初始化和后续写入，全部路径均有值时阻断可空声明并清除既有包装。任一路径允许缺值时保留该语义。

.. decision:: 在正式类型检查中汇总字段写入
   :id: 1dfe575c-4f44-4e91-9d7d-b9d1fd3b0aba
   :status: active
   :implements: a6e937d5-4d1e-4f57-9413-cbb074364f10

   同一字段可能在其他文件中被清空。ESLint 规则在同一 TypeScript 工程内汇总受管实现的写入，以声明和调用签名识别有值构造。规则通过配置识别目标类型，无需引入 Effect 运行时。

.. design:: 按声明汇总有值证据
   :id: 53a2e313-58d8-4f2b-a22c-77c5055edca9
   :status: active
   :implements: 1dfe575c-4f44-4e91-9d7d-b9d1fd3b0aba

   java-style/no-redundant-option 检查受管实现的类字段和对象字段。按声明合并初始化、赋值及带上下文类型的对象字面量。追踪常量、条件两支、Some 收窄和消费方登记的 Option 构造器。至少一次写入且每次都能证明有值时，在声明处报错。缺值或来源未明的写入保留可空性。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 字段可空性
        场景: 区分全路径有值和实际可空的同名字段
          当 对下列同一 TypeScript Program 执行字段可空性检查
            """
            import { Option as O } from 'effect'
            class Fixed {
              value: O.Option<number>
              constructor(flag: boolean) {
                const one = O.some(1)
                this.value = flag ? one : O.fromNullishOr(2)
              }
            }
            class Changing {
              value: O.Option<number> = O.some(1)
              clear() { this.value = O.none() }
            }
            interface Row { key: O.Option<string> }
            const row: Row = { key: O.some('a') }
            class Input {
              value: O.Option<string> = O.fromUndefinedOr(new Map<string,string>().get('x'))
            }
            """
          那么 仅第 "3 13" 行的字段被判定为恒有值

.. implementation:: 在类型化门禁执行字段分析
   :id: 7d21a148-766a-403f-8d09-a56ad015c2cc
   :status: active
   :implements: 53a2e313-58d8-4f2b-a22c-77c5055edca9

   java-style/no-redundant-option 通过 ESLint 解析器取得 TypeScript 工程，按字段声明所属文件报告始终有值的字段。CodebaseConfiguration.style 声明 Effect Option 类型及构造器。

.. verification:: 核对字段诊断和实际消费
   :id: 8a7c4871-9cbd-4145-a93b-14ccd86cb0c4
   :status: active
   :implements: 7d21a148-766a-403f-8d09-a56ad015c2cc

   包测试覆盖 Boxed Option 的完整值、空查找、清空赋值、跨文件写入和对象字段。ArchitectureBehaviorSteps 通过 ESLint 断言 Effect Option 的分支、常量、同名字段、清空和查找用例的命中行。
