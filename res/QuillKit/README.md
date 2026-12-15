# QuillKit

让 AI 通过 TypeScript 视图编辑 CreatAI 的 BeScript 脚本，通过 TSX 视图调整 Canvas 布局。视图只支持能写回游戏工程的语法。脚本补全和诊断使用平台 SDK 与当前工程的声明。

## VS Code 和 Cursor

1. 在扩展视图中选择「从 VSIX 安装」，选择 `quillkit.vsix`。在 IDE 中打开 **CreatAI 游戏工程（插件通过 `setting.json` 进行定位和识别）**。
2. 打开 **QuillKit** 侧栏。工作区卡配置工程指引和 Git 文件；Claude Code、Codex 或 Cursor 卡安装用户级 `quillkit` Skill，并登记同名 HTTP MCP 服务。
3. 在对应的 Agent 会话里尝试：

   > 使用 $quillkit 找到计分面板的文本节点和更新它的脚本。先列出依据，再把分数文字调大，保持面板尺寸不变。

4. 打开对应的 `.canvas` 查看预览，用节点树核对文字位置。打开脚本视图检查诊断和引用。

## Pi

在游戏工程根目录运行 `pi install npm:quillkit-pi -l`，或通过 VS Code 侧栏的 Pi 卡登记同一包来源。Pi 扩展随包提供 Skill，直接读写内存视图。

## 排查问题

- **找不到工程**：确认打开的是 `setting.json` 所在目录。
- **编辑失败**：查看调用记录中的诊断，重新读取最新视图再提交。
- **定位日志**：游戏行为查看 `Player.log`；扩展运行情况查看 VS Code「输出 → QuillKit」或 Pi 的标准错误输出。

[MIT 许可证](../../LICENSE)
