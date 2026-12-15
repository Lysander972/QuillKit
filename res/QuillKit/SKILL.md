---
name: quillkit
description: 使用 QuillKit 开发 CreatAI 游戏。适用于查询工程实体与 SDK、编写 BeScript、编辑 Canvas、重构脚本、运行游戏脚本测试和排查游戏日志。
---

# QuillKit 游戏开发

从 `setting.json` 所在的工程根目录开始。用 `read_entities_by_name` 或 `read_entities_by_guid` 定位实体，用 `read_device_script_outline` 查看零件脚本、顺序和全局变量。按属主和名称在 `temp/quillkit/bescript_reference/sdk.ts` 核对事件、参数和返回值。

## 选择编辑入口

- **VS Code + MCP**：用文件工具读取 `temp/quillkit/views/` 下的磁盘视图，用 `patch_mech_view` 或 `patch_mech_view_multiedit` 写回。`view_path` 相对 `temp/quillkit/`，例如 `views/arena.map_/1.ts`。从最新视图复制 `old_string`，仅在需要全部替换时用 `replace_all`。
- **Pi**：用 `read`、`edit`、`write` 操作内存视图，传入完整工程相对路径，如 `temp/quillkit/views/arena.map_/1.ts`。用 `write` 新建独立 Canvas 或完整替换视图。

## 按任务查阅

| 任务 | 操作与参考 |
| --- | --- |
| 脚本与事件 | 阅读 [TS 视图规范](references/concepts/tsview-writing-spec.md)。仅使用可转换为 BeScript 的语法。代码仓库脚本通过引用它的零件编辑。 |
| 界面与动画 | 阅读 [Canvas 组件与布局](references/concepts/canvas-component-guide.md)。独立布局用 TSX，内联布局改所属脚本。核对首帧或 VS Code 预览。 |
| 地图、机械和零件 | 查阅[视图目录与路径](references/concepts/view-directory-structure.md)。新建载体或独立 Canvas 时，用单条补丁提交未占用路径、空 `old_string` 和完整正文，省略指纹及 `replace_all`。清空载体视图会删除载体。 |
| 其他玩法 | 从[专题索引](references/index.md)和[示例](references/examples/index.md)选取相关内容，按当前工程调整引用和参数。 |

## 检查结果

脚本改名、移动、变量归属和 Canvas 引用变更用具名重构工具。用 `read_call_graph_method_calls` 核对调用方。提交后检查变更路径并重读视图；基准变化或匹配失败时按最新正文修正补丁。

用 `read_lint` 查看诊断。测试文件用原生文件工具写入 `temp/quillkit/tests/`，用 `run_game_tests` 执行。排查游戏行为时直接读取 `Player.log`。测试范围、参数及宿主日志见[测试、调试与日志](references/concepts/test-debug-log.md)。
