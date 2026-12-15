SDK 值类型与模拟组织
====================

.. source:: SDK 类型语义与完整模拟
   :id: 770bb0e4-3fad-4abf-a6e8-0cd016aba08f
   :status: active
   :source: 当前会话用户消息

   1. [SDK 声明] 完整交付底层存储与引用语义，模拟目录按 SDK 结构组织。
   2. 全面支持 BeCurve、BeDatetime、BeDict、BeFloat、BeList、BeLong、BeString、BeVector3，BeNumber 按 Float 或 Long 承载。
   3. 字典和列表支持 Base64 导入导出，creatVariable.Vector3 及 G.float、G.float.triangle、G.long、G.string、G.vector3 的方法纳入支持范围。
   4. math.rand 提供模拟。G.float.perlinNoise 使用成熟实现或明确标注不支持。
   5. 结构读方法的绑定按真实有状态局部引用能力声明支持度，delay 与跨帧异步明确标注不支持。

.. interpretation:: 以发行 SDK 类型和实例方法确定模拟合同
   :id: b54d8dba-c22b-49ac-8a75-5d2cd57f6ea1
   :status: active
   :implements: 770bb0e4-3fad-4abf-a6e8-0cd016aba08f

   从类型的存储语义、赋值行为和已登记实例方法核对全面支持。发行 SDK 必须显式保存每种类型的底层值或引用属性及继承关系，读取、转换和声明生成共同消费这些定义。底层存储与复制行为分别说明，Curve 的底层引用和赋值、读取时的曲线复制均须可见。

   底层存储统一在声明的存储字段表达，摘要删除重复标签。Dict 和 List 的 Base64 来自 Registry 使用的带类型容器编码，导出和导入保留成员类型、内容、列表顺序与压缩参数。

   G.float.perlinNoise 单独按补充要求处理，允许使用现成柏林噪声库或标为不支持。其余 G.float 方法及全部三角函数仍须支持。

   BeNumber 的实际值属于 Float 或 Long。执行和容器读取保留实际数值种类及 Long 精度，类型检查接受两类实际值。点名类型的所有实例方法沿用 SDK 的参数、结果与失败行为。目录按 SDK 调用类别及属主组织，让声明覆盖、运行分派和方法实现能够对应。Vector3 实例与 G.float、G.long、G.string、G.vector3、math.rand 及 creatVariable.Vector3 均按发行 SDK 的签名模拟。结构的引用式读方法绑定只有在模拟器实现有状态局部变量绑定后才可支持；当前模拟器不支持该特性时必须在 SDK 声明中写明并建议不使用。delay 在 SDK 声明中明确标注不受离线模拟支持。

.. decision:: 复用现有解释器和值模型并按 SDK 属主归档行为
   :id: 048d32e6-485f-426c-a33a-012ecd1e28f8
   :status: active
   :implements: b54d8dba-c22b-49ac-8a75-5d2cd57f6ea1

   现有 TypeScript AST 求值、GameTestValues、GameTestObjects、GameTestFiles 和 HTTP MCP 已提供单次用例的值、对象与文件状态。复用这些入口并补齐实例方法，避免另一套执行环境和对象系统。各属主的操作迁入 sdk/VarFunc，对共同的容器协议和文本格式各保留一个实现。

   二进制标量编码复用 Bytes 方法，JSON 使用原生解析器提供的数字原文保留 Long，HJson 使用已有 HjsonDocument，压缩使用 Node 原生 zlib。曲线插值与 SDK 值类型转换依赖平台数值语义，属于解释器需要直接表达的行为。类型信息由 SDK 显式定义，读取侧消费同一份类型存储及继承数据。

   String 大小写使用 Unicode 简单映射表，保持单码点转换。包含查询用 Intl.Collator 对原字符串的子串进行比较，使规范等价字符及忽略大小写的比较使用同一套 Unicode 排序规则。小数与整数输入接受独立的标量文本格式，使用 sdk-scalar-number 格式豁免校验完整数字再转换，供 String 和 List 的文本入口共用。

   当前语言表、平台过滤响应和提示记录归单次用例管理，测试无需连接平台服务或显示实际 UI。按用户补充授权，采用不模拟 G.float.perlinNoise 的方案。其余 G.float 方法及 G.float.triangle 保持支持。

.. design:: SDK 元数据、值语义和属主模块贯穿真实测试入口
   :id: 6338728d-0bca-4b96-9cc0-9f9af5069aad
   :status: active
   :implements: 048d32e6-485f-426c-a33a-012ecd1e28f8

   Registry 生成模块的 types 按原类型名记录 storage 和 bases。SdkDocument 必须读取显式定义，缺少定义报告格式错误。工程声明的类型 JSDoc 显示底层存储，Curve 同时说明赋值与读取复制。BeNumber 声明为 BeFloat 与 BeLong 的联合，保留空常量入口；局部变量及容器泛型读取按声明类型接受实际 Float 或 Long。Struct 的引用式读方法绑定和 delay 的离线模拟边界在声明中明确标注。Dict 与 List 的 export/import 使用 Registry 二进制格式并以 Base64 表达，压缩参数按签名控制。

   模拟代码根目录为 src/toolkit/script/language/execution/sdk。按 Registry 的调用类别、属主与全局命名空间组织静态注册，公共逻辑集中在 shared/。每条原始签名的注册声明保存支持等级，完全或部分支持的条目同时保存执行方法。sdk:check 用 Registry 对象检查注册路径、原名覆盖和中央注册表的静态引用。零件 TS 视图携带打印所用的压缩表，解释器据此定位原始签名并调用注册项。

   Float 按 float32 计算，按最接近的偶数处理舍入中点，转 Long 时截断，超范围或非有限输入返回 Long 最小值。Long 保留有符号 64 位精度与回绕。Number 使用这两类实际值。String 按 UTF-16 索引、截断浮点下标、整串数字转换和文字替换。Datetime 在单次用例使用 UTC，验证日期范围、闰年、跨日、带符号的毫秒舍入和 UNIX 秒转换。Curve 保存时间、值及切线，设置点遵循时间边界，插值使用控制点切线。赋值、入容器和读取复制曲线。

   List 与 Dict 的普通赋值和 ref 保留对象关联，clone 递归复制容器。List 覆盖顺序读写、批量插入、排序、同步自定义比较、查找、打乱、文本与二进制导入导出；Long 排序直接比较 bigint。Dict 覆盖类型化读取、名称和类型查询、同名更新、删除、克隆、JSON/HJson、二进制与文件往返。导入先解析再替换目标，失败由同一 SDK 调用诊断定位。覆盖说明随实际已实现的方法交付。

   用例以 translations 提供当前语言表，以 dirtyWordResponses 提供过滤响应，并可通过 expectedNotifications 断言提示文字及持续时间。过滤调用在本次执行内消费响应。仅包含该等待的异步入口可以离线执行。G.float.perlinNoise 的 SDK 声明标为不支持，严格执行使用通用未模拟调用诊断。

   .. code-block:: gherkin

      # language: zh-CN
      功能: SDK 值类型模拟
        场景大纲: 值类型通过真实 MCP 保留状态与精度
          当 在 "<模式>" 模式执行 SDK 值类型完整行为
          那么 SDK 值类型的状态、精度、复制和序列化断言通过

          例子:
            | 模式   |
            | files  |
            | memory |

.. implementation:: 类型定义与按属主分派的 SDK 模拟
   :id: 767191b1-5363-4abd-9162-5f4ed2e3c4a1
   :status: active
   :implements: 6338728d-0bca-4b96-9cc0-9f9af5069aad

   SdkDocument 装配 PlatformType 的显式存储与继承元数据，SdkTypeDeclarations 生成存储说明和 Number 联合。FloatScriptExecution 保留声明类型并把实例和全局调用交给 SDK 属主模块，sortCustom 复用同零件同步调用。值复制、容器克隆、曲线状态和全局断言使用原值模型，容器文本、二进制和文件方法共用正式编码与文件状态入口。GameTestPlatform 管理单次用例的语言表、过滤响应和提示记录。G.float.perlinNoise 沿用默认的未模拟诊断及 SDK 标注。

.. verification:: 原生脚本经过 Host HTTP MCP 验证值类型行为
   :id: 07142b8e-d877-45cd-bcde-512eb86daf94
   :status: active
   :implements: 767191b1-5363-4abd-9162-5f4ed2e3c4a1

   SdkValueSteps 在 files 与 memory 模式载入原生脚本，经 run_game_tests 逐项断言数值精度与回绕、Number 参数的实际类型、Unicode 转换和索引、日期字段及跨日、曲线复制与插值、容器顺序与克隆、Long 排序和自定义比较、文本与二进制文件往返。独立字节夹具验证 Long 精度和带切线曲线的导入，异常用例核对范围、类型与格式错误的调用诊断。SDK 文档测试使用实际生成声明执行 TypeScript 检查，核对类型元数据与声明可以共同消费。

   同一入口验证 Float、三角函数、Long、String 和 Vector3 的全局运算，覆盖 Vector3 构造、固定区间随机数、翻译、过滤和提示记录。严格模式验证 G.float.perlinNoise 的未模拟调用诊断，SDK 验证核对不支持标注。
