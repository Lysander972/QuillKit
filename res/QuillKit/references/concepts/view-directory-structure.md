# 视图目录与路径

工程根目录是 `setting.json` 所在目录。VS Code 中的 Host 将可编辑的派生视图交付到磁盘上的 `temp/quillkit/views/`。Pi 中的 Host 按需生成内存视图，用 Pi 原生工具访问时从工程根传入完整相对路径，如 `temp/quillkit/views/arena.map_/1.ts`。

MCP 补丁工具使用相对于 `temp/quillkit/` 的 `view_path`。实体查询返回的 `relativePath` 和重构工具的工程路径参数使用工程相对路径。两种路径都使用 `/`。

| 目标 | 工程相对路径或来源 | MCP `view_path` |
| --- | --- | --- |
| 地图零件的脚本和全局变量 | `arena.map_/1/` | `views/arena.map_/1.ts` |
| 地图的设置、分组和零件属性 | `arena.map` 及伴生文件 | `views/arena.map.ts` |
| 机械零件的脚本和全局变量 | `机械/示例.mech_/0/` | `views/机械/示例.mech_/0.ts` |
| 机械的分组和零件属性 | `机械/示例.mech` 及伴生文件 | `views/机械/示例.mech.ts` |
| 独立 Canvas | `ui/界面.canvas` | `views/ui/界面.tsx` |
| 内联 Canvas 或曲线 | 所属零件的脚本 | 所属零件的 TS 视图内联常量 |
| SDK 的 TS 签名和说明 | 补全、类型检查与定义跳转的声明 | `bescript_reference/sdk.ts` |
| 代码仓库参考视图 | 按目录组织的脚本签名、GUID、来源路径和原始命令 | `bescript_reference/CodeRepo.ts` |
| 工程公开方法索引 | 各零件的公开方法签名、绑定来源及平台动作 | `bescript_reference/custom-logic.d.ts` |

在只读参考视图 `bescript_reference/CodeRepo.ts` 中按工程目录浏览代码仓库的脚本，或按函数注释中的 GUID 定位源码。跨零件调用可跳转到 `bescript_reference/custom-logic.d.ts` 的公开签名。编辑代码仓库脚本正文使用引用它的零件 TS 视图，导出、链接、删除代码仓库脚本使用具名重构工具。

在 VS Code 打开一份仓库脚本后，用命令面板的「QuillKit: 在代码仓库中定位当前脚本」跳转到它在 `CodeRepo.ts` 中的位置。

VS Code 的磁盘视图交付包含 `temp/quillkit/tsconfig.json`。用 `read_lint` 的 `tsc` 区段查看 TypeScript 编译诊断。Pi 可用 `temp/quillkit/bescript_reference/` 下的路径读取参考视图。

每个独立 Canvas 对应一个 Canvas TSX 视图，直接导入原生节点和字段声明。Host 生成首帧 PNG。在 VS Code 打开 `.canvas` 可查看自动刷新的 Canvas 预览和连续播放的 Spine。顶部可开关节点树，宽面板默认展开。指向或选中节点时，绿色准星标出父级锚点，黄色圆点标出节点原点。编辑布局时读取对应的 Canvas TSX 视图。内联 Canvas 编辑所属零件 TS 视图中的 TSX 布局文本，VS Code 可从原始脚本位置打开预览。

工程中的 `temp/quillkit/bescript_reference/canvas.ts` 提供 TSX 节点、属性和枚举的类型声明。相同目录的 `CanvasRenderer.ts` 提供接口声明、渲染规则及关键实现的注释摘录，两者参与工程的 TypeScript 检查。

用 [Canvas 组件与布局](canvas-component-guide.md) 处理布局的创建、提取和引用。

## 地图与机械结构视图

```ts
export default {
  kind: 'map',
  name: 'arena',
  settings: { groundType: 4 },
  children: [{ kind: 'device', id: 1, type: 10, fields: { pos: [0, 2, 0] } }],
} as const
```

| TS 字段 | 工程含义 |
| --- | --- |
| `kind` 和 `name` | 载体类型和文件名主体。机械使用 `kind: 'mech'`，省略 `settings`。 |
| `settings` | 地图 `map.json` 的 `setting` 对象。 |
| `children` | `mech.json` 的有序成员。分组写成 `{ kind: 'group', name, children }`，可设置 `hide`。保留既有分组的 `source`。 |
| `id`、`type` 和 `fields` | 零件目录数字 ID、索引类型和 `device.json` 属性。保留 ID 会保留该零件的脚本。 |

使用 `patch_mech_view`。新建时将完整声明提交到 `views/arena.map.ts`，`old_string` 为空。编辑已有视图时将待替换的原文传入 `old_string`。改 `name` 会移动载体和视图并保留 GUID，全文替换为空会删除载体。在 `children` 增删零件对象，保留 `id` 修改 `type` 或 `fields`。写回时以编辑索引重建二进制成员树，并用设置和属性声明更新二进制。

地图或机械的新建补丁也可以在 `children` 声明首批零件。添加零件后即可读取对应的数字 ID 视图，即使它还没有脚本或变量。用该视图的补丁增删改 `BeScript` 方法与 `readonly #globals` 中的全局变量。

`DeviceMethods` 按零件 ID 跳转到各零件的方法视图。机械产生器的顶部 `reference` 指向导入的机械 TS，内部核心从该视图关联到核心零件。全工程方法索引包含每张地图和每个机械的结构类型和零件方法类型。
