零件语义装配
============

.. design:: 从同次快照和符号分析装配零件转换依据
   :id: a7bf909e-6521-4b55-a8c6-5d1075d75582
   :status: active
   :implements: ca02ba7e-1f9a-42fd-b3de-c5ae705739ee

   SemanticAssembly 使用逻辑快照的零件、载体和脚本组声明，以及同次符号分析提供的全局变量、绑定来源和 LocalAst。清单顺序和空组保留。同一仓库源码可被多个清单绑定，各绑定保留名称、GUID 和引用私有标记，AST 保持共享。缺失源码报告清单路径和绑定位置。平台类型、方法、事件、枚举与标识符映射取自显式平台输入。调用图和转换基准共用同一工程的方法范围，保留非 act 方法，以及工程已声明零件类型与平台核心类型的 act 方法，供 patch 新增工程内调用。只读 TS 打印使用同一方法索引查找脚本调用，包含禁用语句，每个实际引用的方法在每份打印请求中只序列化一次。已验证的同一方法表复用索引。

   同一已发布源快照及 SDK 的零件读取复用其装配结果，保留原 Context 和转换基准引用。按快照声明读取的脚本由语义装配、仓库视图和 Canvas 预览共用，文件读取继续校验快照修订。源快照或 SDK 的变化由对应的语义读取重新装配。Worker 的生成输入按 AST 对象身份建立单次请求的脚本表，每份脚本只携带方法头、语句和行映射需要的坐标。各绑定保留顺序和身份，以索引引用脚本，完整源布局由 Host 的写回入口持有。

   地图与机械的 namespace 均使用工程相对路径转换出的逐级标识符。零件 class 和基类分别由数字 ID 与零件类型确定。事件方法在静态注册位置按所属事件和脚本绑定识别。导入机械在所属载体保留外部零件身份，在被导入机械中按平台核心类型确定内部身份。异步求解按当前脚本的显式 act 选择器构造依赖闭包，覆盖禁用语句和平台调用。找不到目标或有歧义时交付具体错误。复用第二层当前方法的异步求解，将变化沿实际引用传给调用方，直到签名稳定。交付产生器的 TS 转换基准覆盖整个导入机械，供 patch 首次调用同一机械的零件。整个计算只持有本次输入和中间结果。

   .. code-block:: gherkin

      # language: zh-CN
      功能: 零件语义装配保留仓库绑定和来源诊断

        场景: 共用一个源码的零件分别得到实际绑定
          假如 两个零件仅将下列仓库源码绑定为 "Run"，第一个零件声明全局变量 "Total"
            """
            begincodeV2
            name:Shared
            lines:
            endcode
            """
          当 用同次符号分析装配零件语义
          那么 装配结果按零件保留如下绑定，并共享同一 AST
            | 零件 | 方法 | 源码        | GUID                             |
            | 1    | Run  | shared.code | bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb |
            | 2    | Run  | shared.code | bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb |

        场景: 缺失源码报告第一个失败绑定的清单和位置
          假如 两个零件将下列仓库源码绑定为 "Run"，仅第一个零件声明全局变量 "Total"，两个零件均声明缺少源码的 "Lost"
            """
            begincodeV2
            name:Shared
            lines:
            endcode
            """
          当 用同次符号分析装配零件语义
          那么 语义装配失败并报告 "missing-source scene.map_/1/scripts/list.json [1] Lost"

.. implementation:: 交付可直接输入第二层的零件语义
   :id: b775e9e5-b236-4882-b045-5ff174eb402a
   :status: active
   :implements: a7bf909e-6521-4b55-a8c6-5d1075d75582

   SemanticAssembly.assemble 返回原零件声明、经 DeviceContextSchema 校验组和绑定的 Context 与 DeviceConversionBasis。AST 由脚本解析入口校验并保持同一引用。第二层的目标选择规则同时用于装配及双向转换。实体层的语义输入准备与完整基准读取由 LogicalEntitySources.semanticInput 接入。

   LogicalEntitySources 按快照共用 ScriptEntity，ProjectEntities 按快照及 SDK 共用装配结果，读取仍复核相应基准。SdkWorkspace 按工程实际零件类型和核心类型选取动作与回调。DevicePrintInput 按 AST 引用选取待打印方法及源坐标，每份 AST 构建一次投影，ComputeWorker 从索引还原绑定与脚本的引用关系。Worker 直接交付 TS 文本，仅对带 Option 的位置映射编码。打印输入和映射各由 JSON 解析器自底向上恢复 Option，同一遍检查标签形状，随后校验消息顶层字段。

.. verification:: 用真实分析和三层转换验证装配结果
   :id: 2459e6bd-702f-4466-a0d0-bf051f23ed0a
   :status: active
   :implements: b775e9e5-b236-4882-b045-5ff174eb402a

   测试由真实 BeScript 解析器、符号表和调用图建立输入，检查仓库共享 AST、独立绑定、空事件组、目标闭包与导入机械核心。平台方法异步标志改变时检查调用方 TS 签名随之变化。第三层打印结果与独立官方整树打印逐字比较，解析后经第二层恢复 Context。空工程和缺失源码分别验证空集合与具名错误。语义读取测试核对零件与发布快照共用 Context 和转换基准引用、脚本读取与装配共用 AST、同一快照重复读取得到同一脚本实体，并核对工程和核心类型的动作范围。线程转换测试检查相同方法表的参数映射读取次数、每个已引用方法的实际序列化次数。共享长 AST 的八个绑定使用的实际编码字节数低于独立 AST 的四分之一。两份输入均由生产 Worker 执行，比较完整 TS 和位置映射。
