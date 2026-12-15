文件实体
========================================

.. note::

   视图区的整体声明、刷新与交付以 :doc:`workspace-artifacts` 为准。

.. source:: 启动与重读前修复工程文本和 GUID 伴生文件
   :id: 928e34ff-16b7-4ffd-a03f-bc63bd53775a
   :status: active
   :source: 当前会话用户消息

   需求记录：

   1. [游戏工程] 可维护文本统一使用 UTF-8、无 BOM 和 LF 换行。
   2. Host 在实体装配和派生刷新前执行一次统一的文本归一阶段，归一后重新读取实际文件版本。
   3. 插件管理的 [运行时工作区] 保持 GUID 伴生文件完整、无冗余。以 Registry 的文件资格与身份格式为依据，补齐和清扫由文件实体层在同一自愈阶段计算，再通过现有实体事务执行。

      1. 需要 GUID 的文件必须有对应的伴生文件。已有伴生文件保留，缺失时补齐。
      2. 主体缺失或主体不需要 GUID 时，清除冗余的伴生文件。
      3. 工具写入的暂存文件不进入 GUID 补齐范围。自愈以工程文件快照为依据，在落盘前确定最终变更，禁止先生成冗余伴生文件再删除。
   4. 仓库中的原始测试数据保留原字节和目录结构。测试可读取游戏留下的悬空伴生文件，以隔离的文件系统或独占工作副本验证会写入的流程。

.. interpretation:: 在磁盘源装配前恢复规范字节和资产身份
   :id: 76107300-1e7f-43ba-a2a8-ddb07efb9c3d
   :status: active
   :implements: 928e34ff-16b7-4ffd-a03f-bc63bd53775a

   原故障发生在工作区被写成 CRLF 后的派生计算。把修复放在 BeScript 解析内部只能改变内存输入，磁盘仍保留错误字节，也覆盖不了工程中的其他文本。旧版 GuidGuard 在装配前修改磁盘，发生写入后重新取得文件快照。沿用这个生命周期，首次处理整个工程来源，后续在源目录观察到变化时重新处理。文本归一和 GUID 的覆盖不同，载体目录中的脚本与配置也要归一，GUID 的适用范围取自 Registry。

   从正文的 GUID 资格可以得出同目录期望存在的伴生文件集合。已存在的期望条目保留，缺少的补齐，其余伴生文件清除。原子替换期间出现在工程根目录的 AGENTS.md 数字后缀暂存文件会被视为一个新的带扩展名主体。暂存由写入入口隔离，文件实体可用同一资格规则计算增删。

   Registry 的资格与身份规则用于判定哪些文件需要伴生。清扫悬空伴生属于插件自愈，原始夹具可以保留游戏积累的悬空记录，作为自愈的输入。

.. decision:: 在真实源目录重读中复用版本化文件操作
   :id: ded4e677-851a-4803-acbc-6b0762d76aa8
   :status: active
   :implements: 76107300-1e7f-43ba-a2a8-ddb07efb9c3d

   复用源目录库存、FileText、ProjectFiles 的版本比较和原子写入，保持单一监听和发布链。另起监听或后台格式化任务会和实体读写争用，解析时临时替换字符又会使磁盘、偏移量及版本失配。Registry 的 GameProject.RefreshGuids、RefreshFile 和 GetFileGUID 指定扫描范围及缺失身份的来源，CommonUtility.NewGUID 和 UID.ExplicitToString 指定裸的 32 位小写 GUID。补齐复用现有的脚本头解析和实体 UUID 分配。

   文件实体自愈使用同次目录库存对照实际伴生文件与期望集合，通过现有候选声明创建和删除意图。提交层执行计划和现有版本检查。配置写入在目标父目录下使用独占隐藏暂存目录，保持同卷原子替换。Toolkit 跳过隐藏目录，Registry 只为带扩展名的主体分配 GUID，因此暂存正文使用无扩展名的文件。

   Vitest 的模块 mock 和定点故障注入适用于受控的单测。启动真实文件实体、验证原子替换、检查实际磁盘残留及文件监听的场景使用独占磁盘工作区。直接把原始语料路径传给自愈入口会改变样本，渲染测试使用按工程复制并随用例组释放的工作区。

.. design:: 修复工程来源后按实际目录重读
   :id: 3c5400af-2048-44a7-9a31-010be7b48801
   :status: active
   :implements: ded4e677-851a-4803-acbc-6b0762d76aa8

   Host 启动和源目录刷新在实体装配前运行同一维护阶段。首次检查工程源目录中 FileText 声明的文本，后续按目录库存中的文件版本检查新增和变化的正文。保留区 temp/quillkit/tests 的正文保留用户格式，继续独立于实体装配。可解码的 UTF-8 文件去除 BOM、将 CRLF 或 CR 转为 LF，写入按原有文件用途定稿。已有规范字节和二进制保持原值。有写入时重新枚举实际源目录再进行装配，候选树继续只读。

   工程来源中的带扩展名文件需要同名伴生，资格沿用 Registry 的 temp、载体目录、伴生文件和 Excel 临时文件排除规则以及文件层的一般屏蔽规则。文件实体自愈以同批目录中的合格普通文件计算期望伴生路径。缺失路径创建裸 GUID，已有的期望路径保留，清除没有合格主体的伴生文件。对于代码读取 BeScript 头部的 GUID，对于地图、机械、Canvas 读取 Registry 约定的长度前缀 GUID，有效非零身份优先，否则使用新 UUID。新建伴生采用排他写入，删除沿用已捕获的文件版本。派生区由派生交付对账，测试区正文保留原字节。

   扫描装配与自愈共用工程模型的同一资格规则。自愈阶段统一声明创建、规范化和删除，提交后重读实际文件再发布实体。前端配置在目标父目录的独占隐藏子目录暂存完整的无扩展名正文，再原子替换正式路径并释放暂存目录。

   真实文件系统测试只在独占工作区执行会修改文件的入口。需要读取整个原始工程的渲染测试对每个工程用例组复制一次样本，组内复用副本，结束时释放。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工作区自动修复
        场景: 原始脚本的换行错误在首次派生前修复
          当 在 Host 启动前放入带 BOM 和 CRLF 的仓库脚本
          那么 派生仓库视图包含该脚本，正文已改为 UTF-8 无 BOM LF，伴生保留头部 GUID
        场景: 启动与刷新对照实际和期望的 GUID 伴生
          当 扫描包含缺失、有效和冗余伴生文件的工程，再删除一个资产正文并刷新
          那么 缺失伴生获补齐，有效伴生和正文保留，冗余伴生和被删正文的伴生被清除

.. implementation:: 源目录修复及现有文件服务重读
   :id: b72cfb75-2a9b-45ec-90a7-6f10c6b23938
   :status: active
   :implements: 3c5400af-2048-44a7-9a31-010be7b48801

   [文件系统抽象层] 建立只读文件树。WorkspaceMaintenance 依据发生变化的目录库存声明文本规范化，以及 GUID 伴生文件的补齐与清扫。它将最终意图交给 EntityChange 创建写副本并提交。EntitySources 与自愈复用 LogicalEntityPaths 的资格判定，实体操作和自愈共用 AssetGuid 分配身份。ConfigurationFile 将项目配置暂存于目标父目录的隐藏目录，最终重命名到正式路径。

   CanvasCorpusFixtures 为真实文件实体与渲染场景建立独占的样本副本，原始语料仅作为复制与读取的输入。

.. verification:: 实盘及正式派生视图核对格式和身份
   :id: 04718a35-26c9-4b21-a298-0f5c2b6e633e
   :status: active
   :implements: b72cfb75-2a9b-45ec-90a7-6f10c6b23938

   updates.test.ts 验证 Host 初次扫描及外部保存后的实际字节和 CodeRepo.ts，检查普通文件、载体目录及保留区文本、二进制保留、嵌入与既有身份保留及生成的 GUID 格式。运行时 BDD 经官方客户端读取自动修复后的仓库视图。

   运行时 BDD 通过 ProjectEntities 的启动和刷新入口，核对缺失伴生的生成、现有身份与正文保留，以及无主体或主体不合格的伴生文件从磁盘清除。setup.test.ts 在实际配置替换前挂起重命名并启动真实 Host 扫描，分别在替换前后核对目录中只有原有伴生文件，且正式指引的 GUID 字节保持。

   project_render.test.ts 验证真实自愈只删除工作副本中的悬空伴生，逐字节比较原始夹具，并核对解决作用域后副本目录被释放。

.. source:: 工程文本编码仅支持 UTF-8
   :id: 9041cc73-ddbc-47e3-87e9-a92687490014
   :status: active
   :source: 当前会话用户消息

   需求记录：

   [游戏工程] 文本只支持 UTF-8。UTF-16 等其他编码不进入读取、写回和自动转换范围。

.. interpretation:: 工程文本的 UTF-8 字节边界
   :id: 9041cc73-ddbc-47e3-87e9-a92687490015
   :status: active
   :implements: 9041cc73-ddbc-47e3-87e9-a92687490014

   从工程文本的字节读写边界划定编码范围。用户明确只支持 UTF-8，读取和写出均使用这一种编码。脚本、视图和协议的字符串位置单位由各自合同规定。二进制 Canvas 和资源按各自格式处理。

.. decision:: 工程文本使用标准 UTF-8 解码和编码
   :id: 9041cc73-ddbc-47e3-87e9-a92687490016
   :status: active
   :implements: 9041cc73-ddbc-47e3-87e9-a92687490015

   工程实体已经使用标准 TextDecoder 和 TextEncoder。选用严格 UTF-8 解码，解码错误直接交付。编码探测、自动转码和额外读取路径会扩大明确规定的支持范围，因此不引入。写出沿用现行 UTF-8 无 BOM 规则。

.. interpretation:: file-entities 迁移解读
   :id: f60b2116-3022-4848-9783-9f3b6709d2af
   :status: active
   :implements: 32189ba9-c813-449a-a288-1ba56fcf0ee7

   从文件权威、派生状态与一次候选边界读取全部原文，保留每项逻辑合同和 TODO。32 位小写十六进制 GUID、Hjson 伴生与原字节保留约束不变。MST 仅保存文件派生状态，工程文件是唯一权威；目录增量装配、Schematics 候选隔离、消费者原始基准以及 CRUD 矩阵继续有效。Host 单一消费 watch，实体主动重读；FormatEntity 共同根、完整 EntityReadBaseline、一次候选和提交后按实际 IO 重读仍按原文执行。

   从上述控制权推导，GUID 读取、目录重读、快照发布、失败状态与格式实体操作必须由真实文件和候选状态验证。实体批次在与提交共享的单次许可内分类、重读并取得同次基准；提交写入失败时若实际重读成功，仍交付该次变化供 Host 刷新。实体重读 IO 失败后，后续文件事件触发完整重读，结果交付 Host 刷新。业务读取保持消费端，失败操作不自动重做。

   工程文本写出延续旧版统一编码规则，使用 UTF-8 无 BOM。格式来源保留实际输入字节，未修改且符合编码规范的文件按原字节往返。

   原文以源文件为权威、视图为派生交付，故 `temp/quillkit/` 的产物不进入源实体装配。实体使用同一归属分类监听事件并负责 IO；Host 驱动 Views 以同次源快照声明整个 Toolkit 区域。files 递归对照整个区域，包括参考声明、渲染支持和编译配置，memory 只在内存交付。源声明不完整时其范围不能据此判定为删除。重启、目录变化、失败和两种模式的交付应分别以实际文件结果验收。

.. decision:: 以工程文件和完整基准约束实体候选
   :id: 4a1ac194-c8c3-465b-a891-3a419126d1d2
   :status: active
   :implements: f60b2116-3022-4848-9783-9f3b6709d2af

   必要性是避免内存候选、派生状态和原文件互相冒充权威。已有 MST 保存派生快照，Angular Schematics Tree 隔离候选，实体读取基准记录消费者实际看到的输入，文件原语执行 IO。选择保留文件唯一权威，由实体拥有目录装配、重读和统一提交；不把监听控制权、格式转换或文件事实复制到另一层。

   实体和候选固定到各自的源文件代。读取操作从该代交付正文并携带完整基准。候选准备装载本次操作涉及的正文，分析记录新依赖，提交时统一核对完整基准并按实际 IO 重读。独立 Canvas 复用既有 GUID 查询与二进制转换器，以同代正文与伴生文件交付格式实体。变化分类按派生目录归属执行。

   `temp/quillkit/` 全树由一份期望声明定义，由实体统一划分源与派生路径。Host 编排首次交付及后续变化。相比依赖随 Host 关闭而丢失的内存登记，固定根目录允许重启后对照树上的所有已有产物，在源声明不完整时保留无法判定的范围。files 执行派生交付，memory 保留源读取而不写出产物，两者共用实体和监听边界。

.. design:: 文件派生实体、完整读取基准与一次候选
   :id: c53356f5-5a73-4cff-a890-9fcc8367ca80
   :status: active
   :implements: 4a1ac194-c8c3-465b-a891-3a419126d1d2

   FileEntities、LogicalEntities 和 CarrierIndex 表达文件身份、载体、零件及引用归属，GuidFormat 统一校验 32 位小写十六进制 GUID。ProjectEntities 在所属工作区 Scope 内持有由文件派生的状态，首次装配与后续目录重读复用同一状态；文件始终为权威，实体不直接消费 watch。EntitySources、LogicalEntitySources 和 EntityState 区分原始输入、逻辑投影与发布快照。

   文件层先取得稳定树，EntitySources 从本代成员和预读的 GUID 装配来源，每批归并一次。LogicalEntitySources 按有效索引声明零件，未索引元数据的预读不产生额外零件。文件、资源读者与逻辑快照在全部装配成功后同步发布。

   FormatEntity 为 device、canvas、script 等格式实体的共同根。EntityReadBaseline 记录本次实际读取的实体修订和依赖，转换及编辑保留同一基准、身份和来源。文件修订、目录成员和固定输入的冲突比较与声明合并统一由 EntityBaseline 定义。EntityChange 与 EntityOperations 使用同一个 Schematics 候选。候选构造时校验写入内容，提交时核对完整基准，提交后按实际 IO 重读。实体批次入口在与提交共享的许可内分类变化、重读源目录并取得同次语义基准，释放许可后由 Host 交付 Views。

   完整基准的比较与视图指纹使用文件路径和修订、目录路径和成员、固定输入名和修订的有序元组。准备与分析核对本代，提交核对磁盘；冲突以 BaselineConflict 表明路径和阶段。Schematics 声明树差量依次建父目录、发布身份、发布新正文、更新引用、删除旧正文和身份、由深到浅删除空目录。测试源编辑同样使用实体候选。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 实体候选的读取基准
        场景: 外部写入后拒绝旧候选
          当 准备修改资源字节，外部修改同一资源后提交旧候选
          那么 准备保留资源原字节，过期提交报告基准冲突并保留外部写入

   .. code-block:: gherkin

      # language: zh-CN
      功能: 工程实体冷扫描的归并与文件读取并发
        场景: 普通资产复用扫描时读取的 GUID 伴生原文
          当 冷扫描包含普通资产、两个独立载体索引和多个索引零件的工程
          那么 工程目录各枚举一次，载体索引和索引零件元数据读取发生重叠
          而且 实体快照交付载体、普通资产和九宫格，伴生与索引文件各读一次

   新建或移动资产先发布新位置的 GUID 伴生再发布正文，移除旧位置时先移除正文。读者在装配期间使用已发布代。装配和监听失败直接报告错误。

   首次装配和目录重读跳过 `temp/quillkit/`。派生发布和事件分类按 :doc:`workspace-artifacts` 区分生成产物与 `temp/quillkit/tests/` 用户用例；其他目录中的未识别工程文件保留为 RawFile。派生目录删除事件保留目录范围，实体层统一对照实际产物；同次声明及诊断确定应保留的范围。重启不依赖已释放的 Scope 登记，监听在装配前就绪。

   实体测试覆盖 GUID、目录增删、历史读取、候选隔离和提交失败。工作区按监听批次捕获变化并发布只读实体树。Canvas 与脚本的来源引用同代文件树。脚本和清单、伴生文件的修订取自同一快照。候选由所属文件代签发，提交时统一领取。过代或来自其他工作区的候选在写入前失败。写入和重读同时失败时保留两项错误。

   Host 在设置校验后发起整区对照，并在唯一监听消费者中将实体重读结果交给 Views。零件正文和索引从同一源快照生成，经与 Canvas 和参考视图相同的批次交付。生成或发布失败分别记录，继续处理同批其他可用视图；批次错误交由 Host 日志，监听继续消费。

   `temp/quillkit/` 的派生写入归实体事务。memory 模式消费同一份派生声明，files 模式在实体事务交付缺失时报告错误。

   DeviceEntity.encode 将反向转换后的 Context 投影回零件元数据、全局变量、有序清单及脚本正文。零件类型继续由原载体索引确定。脚本通过同次转换依据确定实际路径，内联脚本从清单移除后不进入输出。仓库源码按路径合并，引用名称、顺序及私有性只写清单，同一来源的不同正文编辑明确失败。复用现有格式写出器，输出 UTF-8 无 BOM 字节并沿用原读取基准。工程测试逐文件核对原样往返、变量创建、元数据、绑定重排、共享源码修改及冲突。

.. implementation:: 冷扫描单次实体归并和结构文件并发读取
   :id: 59e6c1fa-8f56-4cb2-a711-8303092b847a
   :status: active
   :implements: c53356f5-5a73-4cff-a890-9fcc8367ca80

   文件系统抽象层按资源预算并发枚举目录、读取元数据和预读受管正文。EntitySources 只消费已发布的树，按目录匹配主体和伴生文件，一次归并得到有序快照和重复 GUID 诊断。LogicalEntitySources 按载体索引装配零件。未索引零件的受管文件同样预读，保留文件声明和目录诊断。

.. verification:: 冷扫描归并次数和文件系统读取重叠
   :id: 02e85edd-74fe-4ab1-8500-8f3587142ef3
   :status: active
   :implements: 59e6c1fa-8f56-4cb2-a711-8303092b847a

   entity_runtime.test.ts 和 EntityScanTrace 在真实工程夹具上观察平台读取与实体发布。验证每个目录一次枚举、受管文件一次预读、同代实体读取零 IO、零件按索引装配，以及独立文件在预算内并发。图片伴生变化后，新快照交付更新的 GUID 和九宫格，历史快照保持不变。

.. decision:: 按文件代一次选取脚本来源
   :id: a6f6f5ba-7fcd-4608-8acd-3545112eed0a
   :status: active
   :implements: f60b2116-3022-4848-9783-9f3b6709d2af

   同一批次从调用方持有的逻辑快照选取来源，沿实体引用读取同代文件内容。文件系统抽象层在捕获时建立稳定树，批次读取无需再访问磁盘。外部变化由下一次捕获发布，写副本只在签发代提交。

.. design:: 一次快照的脚本来源批次
   :id: 726d7f3d-d20a-4941-bc66-6ef6a94cebe2
   :status: active
   :implements: a6f6f5ba-7fcd-4608-8acd-3545112eed0a, 9041cc73-ddbc-47e3-87e9-a92687490016

   ProjectEntities.scripts 消费同一份逻辑快照，按脚本身份首次出现的顺序去重并读取。快照由调用方取得并传入，独立读取不占用实体状态写许可。仓库脚本读取正文和 GUID 伴生，内联脚本读取正文并引用所属清单修订；以现有解析器形成各来源的 ScriptEntity。批次共享文件代内已捕获的正文和元数据。读取或解析失败整批失败；输入身份不扩张为扫描全工程，不创建新缓存或写入源文件。脚本批次是语义依赖读取的一部分。

   脚本正文经严格 UTF-8 解码后交给解析器。编码失败终止读取，脚本与 GUID 伴生的文本输出使用 UTF-8 无 BOM。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 一次读取仓库脚本及其来源基准

        场景: 重复来源只交付一次且保留首次请求顺序
          当 按下表读取仓库脚本来源
            | 请求来源    |
            | second.code |
            | first.code  |
            | second.code |
          那么 批次只交付下列表中的脚本和依赖
            | AST 方法 | 来源        | 正文依赖    | GUID 依赖        |
            | second   | second.code | second.code | second.code.guid |
            | first    | first.code  | first.code  | first.code.guid  |
          而且 批次中 "second.code" 的原始正文字节对应以下 UTF-8 文本
            """
            begincode
            name:second
            lines:
            endcode
            """

        场景: 外部修改伴生文件不影响已发布的脚本批次
          当 创建快照后变更伴生文件 "first.code.guid"，再按下表读取仓库脚本来源
            | 请求来源    |
            | first.code  |
            | second.code |
          那么 批次只交付下列表中的脚本和依赖
            | AST 方法 | 来源        | 正文依赖    | GUID 依赖        |
            | first    | first.code  | first.code  | first.code.guid  |
            | second   | second.code | second.code | second.code.guid |
          而且 批次中 "first.code.guid" 的原始正文字节对应以下 UTF-8 文本
            """
            aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
            """

.. implementation:: 脚本批次引用快照内的来源
   :id: 45dca1ad-8a0d-434d-a2db-b5fa8dfbd107
   :status: active
   :implements: 726d7f3d-d20a-4941-bc66-6ef6a94cebe2

   ProjectEntities.scripts 按逻辑快照解析脚本和伴生文件。原始内容保留为文件引用，严格解码后交付 AST 与同代声明。读取不触发磁盘复核。

   ScriptEntity.encode 通过第一层 BeScript 序列化器输出当前 AST。正文及 GUID 伴生文本统一编码为 UTF-8 无 BOM，编码入口只交付字节。创建和修改脚本时，实体操作校验源码并将文本交给 EntityChange 的统一文本字节编码入口。

.. verification:: 脚本批次和并发来源变化
   :id: 1801e2d5-e095-418b-81fe-74d94c79c0c1
   :status: active
   :implements: 45dca1ad-8a0d-434d-a2db-b5fa8dfbd107

   逻辑实体操作与脚本批次场景断言请求顺序、身份去重、AST、依赖和实际字节。捕获后替换伴生文件，已发布的批次仍交付原始身份与内容。

   实际脚本正文以 UTF-16LE 写入时，实体读取交付 UTF-8 解码错误。

.. design:: 从同次实体快照读取语义输入及版本基准
   :id: fb5f5cb8-9aba-48ca-9a2b-6df5ec143c8f
   :status: active
   :implements: 4a1ac194-c8c3-465b-a891-3a419126d1d2

   ProjectEntities.publishedSemanticSnapshot 取得已发布的逻辑快照，交由 readPublishedSemantics 读取该文件代的语义结果。LogicalEntitySources 按清单定位仓库与内联脚本，与公开脚本批次共用解析入口。读取结束后核对本次使用的载体索引及 GUID、零件元数据与变量、清单、脚本正文与伴生文件，以及构成脚本组发现依据的目录。基准收录显式平台输入携带的 SDK 修订。整个批次覆盖快照内全部零件，未引用的仓库脚本和无关文件不进入基准。

   SymbolTableBuilder 与 CallGraphBuilder 消费同一快照、每个来源的一份 LocalAst、平台核心类型、方法签名和回调规则。实体服务把原快照、同次分析、SemanticAssembly 的结果和基准一起交付。Host 可将工作区平台数据和 SDK 修订注入实体服务。具名零件读取在同一许可内保留零件文件、清单和实际绑定源码的原始字节，并通过同一语义批次交付 Context、转换依据和完整读取基准。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 实体语义快照交付实际调用和输入版本

        场景: 内联方法调用另一个零件的仓库方法
          当 从下列工程文件和 SDK 修订 "sample-sdk:1" 读取实体语义快照
            | 相对路径                         | 内容                                                                                  |
            | arena.map                        | carrier                                                                               |
            | arena.map.guid                   | aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa                                                      |
            | arena.map_/mech.json             | list:["1-54","2-54"]                                                                   |
            | arena.map_/1/device.json         | type:54                                                                               |
            | arena.map_/2/device.json         | type:54                                                                               |
            | arena.map_/1/scripts/list.json   | ["Invoke"]                                                                            |
            | arena.map_/1/scripts/Invoke.code | begincodeV2\nname:Invoke\nlines:\nact 54.2.Run()\nendcode                                |
            | arena.map_/2/scripts/list.json   | [{"name":"Run","guid":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}]                             |
            | target.code                      | begincodeV2\nname:Target\nlines:\nendcode                                               |
            | target.code.guid                 | bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb                                                      |
            | unused.code                      | 无关脚本                                                                             |
            | unused.code.guid                 | cccccccccccccccccccccccccccccccc                                                      |
          那么 快照解析出调用 "Run"，并保留 SDK 修订 "sample-sdk:1" 和下列文件基准
            | 实际依赖                         |
            | arena.map.guid                   |
            | arena.map_/mech.json             |
            | arena.map_/1/device.json         |
            | arena.map_/2/device.json         |
            | arena.map_/1/scripts/list.json   |
            | arena.map_/1/scripts/Invoke.code |
            | arena.map_/2/scripts/list.json   |
            | target.code                      |
            | target.code.guid                 |

.. implementation:: 接通语义快照的实体读取和校验
   :id: 606e99c7-997f-4fc0-a5aa-4713e7f3fb73
   :status: active
   :implements: fb5f5cb8-9aba-48ca-9a2b-6df5ec143c8f

   LogicalEntitySources.semanticInput 按清单去重脚本来源，复用同代解析结果。ProjectEntities.publishedSemanticSnapshot、device 和 Lint 从同一次装配选取数据。视图发布时生成零件 TS、位置映射和语言查询数据。Host 的读请求使用当代已交付的结果。

.. verification:: 真实文件上的语义读取与过期基准
   :id: 8a568e3d-ec95-406b-ae82-1c0231be5005
   :status: active
   :implements: 606e99c7-997f-4fc0-a5aa-4713e7f3fb73

   测试实际读取内联脚本和共享仓库脚本，检查跨零件调用边、两个仓库绑定共享 AST、文件依赖集合和 SDK 修订。无关仓库正文变化不影响结果。实际清单和目录变化使旧基准失效，重读后的结果反映新清单。具名零件核对正文、清单及伴生原始字节。Host.readView 从真实临时工程交付跨零件调用文本、来源定位、声明路径及 SDK 修订。

   含 BOM 的仓库脚本经实体读取后执行编码和实际方法名修改。两次逐文件比对输出正文与 GUID 伴生的无 BOM 字节。

