<!-- quillkit: 以下是QuillKit 文档 -->
## CreatAI 游戏工程

使用 QuillKit 的 `quillkit` Skill。工程路径相对 `setting.json` 所在目录，根目录写作 `.`，分隔符用 `/`。MCP 的 `view_path` 相对 `temp/quillkit/`。

- 修改前查阅 Skill 中对应的 TS 视图规范或 Canvas 组件与布局。按 `temp/quillkit/bescript_reference/sdk.ts` 核对平台 API。BeScript 只使用平台 SDK 和工程脚本，不引入外部包、递归或 `try/catch`。
- VS Code 读取磁盘视图，通过 MCP 补丁写回；Pi 用 `read`、`edit`、`write` 操作内存视图。普通文本和 `temp/quillkit/tests/` 下的测试用原生文件工具编辑。
- 地图和机械各自拥有数字 ID 的零件，地图通过引用导入机械。在结构视图新增零件后，读取生成的零件 TS 视图再写脚本。先定义再调用，删除前移除引用，改名用重构工具。
- 保持工程实体的物理文件唯一，不用链接替代源文件。工程设置、原生脚本、布局及伴生数据不直接改写；不使用 Python 或 sed 修改脚本、布局或视图。
- 写回后重读视图并核对诊断。编辑失败时按最新视图修正补丁。
<!-- quillkit: 以上是QuillKit 文档 -->
