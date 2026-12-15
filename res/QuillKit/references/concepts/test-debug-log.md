# 测试、调试与日志

## Float 离线测试

在 `temp/quillkit/tests/` 中以普通 TS 文件保存用例。视图刷新会保留该目录。

```ts
export default {
  view: 'views/arena.map_/1.ts',
  method: 'Calculate',
  inputs: [2.5, -4],
  expected: -1.5,
}
```

用例的 `view` 是相对于 `temp/quillkit/` 的零件 TS 视图路径，`method` 是该视图中的方法名。调用 MCP 的 `run_game_tests` 时，`test_paths` 接收工程相对路径列表，例如 `['temp/quillkit/tests/float.ts']`。传入空列表或省略参数会递归运行 `temp/quillkit/tests/` 下的全部 TS 文件。批量结果用 `passed` 汇总状态，用 `results` 返回各用例的结果。使用单文件参数 `test_path` 时直接返回该用例结果。各用例结果包含 `passed`、`expected`、`actual`、用例行及返回语句所在的视图行。

用原生文件工具读取、创建或编辑 `temp/quillkit/tests/float.ts`。测试文件是普通 TS 文件。

用例使用字面量填写有限 Float 输入和期望结果。支持 Float 常量、局部变量、`G.create.float` 和 SDK 声明中标出支持的运算。超出执行范围的语句会返回错误与位置。

每个测试文件只能包含一个 `export default` 对象，字段及其值均使用字面量。`view`、`method` 和 `inputs` 必填，`inputs` 按方法参数顺序填写有限数值。至少填写一项断言，可以使用 `expected`、`expectedGlobals`、`expectedFiles` 或 `expectedNotifications`。每次运行使用独立状态。

`expected` 断言 Float 返回值。`initialGlobals` 和 `expectedGlobals` 分别设置和断言零件全局变量，`initialFiles` 和 `expectedFiles` 分别设置和断言模拟文件。`translations` 提供语言表，`dirtyWordResponses` 提供过滤响应，`expectedNotifications` 断言提示记录。`strict` 控制未模拟调用的处理方式，省略时为 `true`。

### 零件全局变量

用 `initialGlobals` 设置执行前状态，用 `expectedGlobals` 断言执行后状态。属性名使用零件视图的 `#globals` 标识符。每次执行都从声明的初值开始。下面的用例假设 `UpdateState` 是无返回值的同步方法。

用 `initialFiles` 设置模拟文件的初始字节数组，用 `expectedFiles` 断言执行后的文件内容。文件名使用 `BeBytes.fromFile` 与 `BeBytes.toFile` 的文件名参数。

`BeBytes` 按字节数组模拟。`len`、`readOffset`、`setReadOffset`、`skipRead`、`readByte`、`writeByte` 和带 SDK 返回类型投影的 `read<T>`、`write<T>` 均可在同步用例中执行。支持 Bool、Bytes、Color、Datetime、Float、Long、String 和 Vector3。文件断言按名称比较完整字节数组，MCP 结果的 `file_writes` 记录每次文件写入的字节快照和压缩参数。

```ts
export default {
  view: 'views/arena.map_/1.ts',
  method: 'UpdateState',
  inputs: [2.5],
  initialGlobals: { score: 4, panel: { ref: 'menu' } },
  expectedGlobals: { score: 6.5, activePanel: { ref: 'menu' } },
}
```

- `Float` 用有限数值，`Bool` 用布尔值，`String` 用字符串，`Long` 用有符号 64 位 bigint 字面量，例如 `9n`。省略初值时分别为 `0`、`false`、`''`、`0n`。
- `Color` 用 RGBA 字节数组，例如 `[255, 128, 0, 255]`。SDK 的通道读写使用 0～1。`Datetime` 用 UTC ISO 字符串，例如 `'2026-12-09T00:00:00Z'`，可读取日期字段、设定日期、按秒和毫秒偏移或计算秒差。
- `List` 用数组，`Dict` 和 `Struct` 用对象。数字、布尔值、字符串和 bigint 可直接作为成员。其他成员显式指定视图类型，例如 `{ type: 'BeList', value: [1, 2] }`。容器初值省略时为空。
- UI 可用 `{ ref: 'menu', active: false, text: '已关闭' }` 设置初值或断言，另可指定 `color` 和 `enabled`。同类型同标识的 UI 变量共享状态，期望只检查写出的属性。
- 其他类型用 `{ ref: '身份' }` 保存带类型的引用身份。未绑定的引用用 `null` 表示。超出模拟范围的 SDK 调用会返回调用位置。
- 返回的 `globals` 列出逐变量断言。结果仍支持同时使用 `expected` 断言 Float 返回值。

### 查询类型和 SDK 方法覆盖

用原生文件工具读取 `temp/quillkit/bescript_reference/sdk.ts`，查看 BeScript 类型、`G` 全局函数、类型 SDK 方法及零件原生 Act 方法自身的 `@mockSupport`。类型说明可模拟的状态，方法说明该操作的支持等级及参数限制。

用例默认严格。离线测试在单帧内执行。`delay` 和其他跨帧等待不受支持。严格模式递归进入同一零件的同步脚本，遇到未模拟的操作时报告方法、视图行和调用链。

用 `translations: { hello: '你好' }` 提供 `G.string.translate` 所读的语言表。用 `dirtyWordResponses` 按原文配置平台过滤响应，例如 `{ abc: '{"0:1":true}' }` 使 `G.string.dirtyReplace` 即时返回 `'**c'`。用 `expectedNotifications: [{ type: 'BeDict', value: { text: '你好', duration: 3 } }]` 断言提示顺序、内容和持续时间，结果见 `globals` 中的 `notifications`。 `G.float.perlinNoise` 不受离线模拟支持。

设置 `strict: false` 后，未使用返回值的调用会被跳过。异步入口或依赖缺失返回值时，结果为 `passed: false`，并省略实际值。`skipped` 最多显示前 5 条，`skipped_more` 按种类汇总其余记录。每次跳过的方法体中直接可见的 `await` 位置也计入。

## 本篇范围

- BeScript/TS 视图可用的调试方式与常见流程
- 日志输出与调试开关的组织方式

## 读取日志

- **游戏日志**。用当前 Agent 的原生文件工具读取游戏生成的 `Player.log`，按复现时间、方法或错误文本定位。
- **Host 日志**。排查扩展启动或运行问题时，在 VS Code 的「输出 → QuillKit」或 Pi 的 stderr 查看。
- **工具调用记录**。排查一次工具调用时，从 VS Code 侧栏打开调用记录面板，查看实际参数和结果。

## 核心认知

- 游戏逻辑侧通常以“可复现的手测”为主：先做一个最小复现，再用日志/提示把路径和关键变量打出来。
- TS 视图的“代码”本质上是对 BeScript 的可读映射；调试手段也应按 BeScript 的能力来设计（而不是按纯 TypeScript 运行时去想象）。
- 模板惯例通常是：启动时按住 `G` 进入测试模式；也常见用“特定用户 ID / 白名单”直接打开测试分支。
- 不同工程会在这个惯例上做细微调整（例如换按键、改成规则表/变量/UI 入口）；但默认先按“启动按住 `G` / 用户 ID 开关”的思路去找入口，效率最高。

## 常用调试输出：`G.debug.print`

最常用的是在关键分支打印变量/文本。下面片段来自真实 TS 视图（示例展示：读表找不到行时，拼接字符串并输出高亮颜色）：

```ts
ID = G.findExcel2<"BeString">(BeString.fromBeConst("name"), n, BeString.fromBeConst("规则"))
if (G.long.lt(ID, BeLong.fromBeConst("0"))) {
  文字 = G.create.string(BeString.fromBeConst("表格中找不到"))
  文字 = G.string.translate(文字)
  s = G.string.Format2(BeString.fromBeConst("%1 %2"), 文字, n)
  G.debug.print(s, BeColor.fromBeConst("255,50,50,205"), BeBool.fromBeConst("0"))
}
```

## 方法调用/变量跟踪：`G.debug.enable*`

需要“看执行路径”或“盯某个对象的变量变化”时，优先用统一的 debug 开关，而不是到处堆 `print`。

下面片段来自真实 TS 视图（示例把常见开关集中放到 `event_clientStart` 里，便于一键开关）：

```ts
G.debug.enable(BeBool.fromBeConst("1"))
G.debug.enableNetLog(BeBool.fromBeConst("1"))
G.debug.enableUIMemLog(BeBool.fromBeConst("1"))
G.debug.focusUILog(BeUI.fromBeConst())
G.debug.enableMethodCallLog(BeString.fromBeConst(""))
G.debug.methodProfile()
G.debug.finishMethodProfile()
G.debug.enablePlayerVarLog(BePlayer.fromBeConst(), BeString.fromBeConst(""))
G.debug.enableMechVarLog(BeMech.fromBeConst(), BeString.fromBeConst(""))
G.debug.enableStructLog(BeStruct.fromBeConst(), BeString.fromBeConst(""))
G.debug.setColor(BeColor.fromBeConst("0,0,0,255"))
G.debug.clear()
G.debug.pause(BeBool.fromBeConst("1"))
G.debug.maxRunTime(BeFloat.fromBeConst("0"))
G.debug.errorStop(BeBool.fromBeConst("1"))
G.debug.enableAStarDebug(BeBool.fromBeConst("1"))
G.debug.enableMapCullingDebug(BeBool.fromBeConst("1"))
```

## 用按键触发调试输出（示例）

为了避免“每帧刷屏”，常见做法是：按一下键才输出一次关键信息。下面片段来自真实 TS 视图（示例：按键抬起时弹提示并打印摄像机信息）：

```ts
if (G.keyboard.keyUp2(BeEnum.fromBeConst("6"))) {
  输出 = G.string.add(BeString.fromBeConst("摄像机角度"), this.CameraAngle, BeString.fromBeConst("摄像机距离"), this.CameraDistance)
  G.string.popNotify(输出, BeFloat.fromBeConst("3"))
  G.debug.print(this.CameraAngle, BeColor.fromBeConst("255,255,255,255"), BeBool.fromBeConst("0"))
  G.debug.print(this.CameraDistance, BeColor.fromBeConst("255,255,255,255"), BeBool.fromBeConst("0"))
}
```

## 关于“异常处理”和“防御代码”

- BeScript 没有 `try/catch` 这类异常捕获；TS 视图也不应写这类结构（写了也没有对应的落地能力）。
- 不要用大量“看似安全”的无意义检查把真实错误掩盖掉：调试阶段更需要让错误尽快暴露，再配合 `G.debug.*` 把问题定位到具体分支/具体变量。
- 但对“明确可能出错”的点（例如读表失败、规则缺失、关键引用为空）允许做少量提示日志，帮助快速定位配置问题；示例见上面的“表格中找不到”。

## 推荐调试流程（最小闭环）

1. 先做一个最小复现（能稳定触发）。
2. 在入口处集中开 debug 开关（方法调用/变量跟踪/错误停止等）。
3. 在关键分支加少量 `G.debug.print`，必要时改成“按键触发输出”避免刷屏。
4. 修复后关掉/收敛调试输出，再验一遍复现路径。

## 相关文档

- `tsview-writing-spec.md`
- `../tips/table-based-attribute.md`
- `../tips/performance-optimization.md`
