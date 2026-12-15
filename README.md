<img align="right" src="res/frontend/icons/quillkit.png" width="112" height="112" alt="QuillKit" />

# QuillKit

**面向 AI Agent 的 CreatAI 开发工具链**

QuillKit 让 AI 通过 TypeScript 编辑 BeScript 脚本，通过 TSX 调整 Canvas 布局。它提供 SDK 语义分析、代码诊断、可视化预览和自动化测试，并将校验后的改动写回游戏原生文件。

## 开始使用

在 IDE 中打开 **CreatAI 游戏工程（插件通过 `setting.json` 进行定位和识别）**。在 VS Code 或 Cursor 的 **QuillKit** 侧栏中，先应用工作区配置，再选择你使用的 Agent。使用 Pi 时，在游戏工程根目录启动会话。详见[使用指南](res/QuillKit/README.md)。

## 从源码构建和安装

把 Node.js、Git、[mise](https://mise.jdx.dev/) 和目标宿主的命令行工具加入 PATH。在 **Toolkit 仓库根目录**打开 Windows PowerShell 5.1，先执行构建，再选择对应的安装命令。VS Code 和 Cursor 共用一份 VSIX，Pi 使用独立的 npm 包。

```powershell
& {
    node tools/workspace.mjs run prepare:requirements
    if ($LASTEXITCODE -ne 0) { throw '环境准备失败' }
    node tools/workspace.mjs exec -- pnpm build:integration
    if ($LASTEXITCODE -ne 0) { throw '扩展构建失败' }
}
```

### VS Code

```powershell
code --install-extension .\_build\integration\quillkit.vsix --force
code --list-extensions --show-versions | Select-String '^quillkit\.quillkit@'
```

### Cursor

```powershell
cursor --install-extension .\_build\integration\quillkit.vsix --force
cursor --list-extensions --show-versions | Select-String '^quillkit\.quillkit@'
```

### Pi

使用已安装的 Pi 和 npm。下面的命令将本次构建的包安装到 npm 全局目录，再把该目录中的扩展登记到当前用户的 Pi 配置。运行 `pi list` 可核对安装路径。

```powershell
& {
    npm.cmd install --global .\_build\integration\quillkit-pi.tgz
    if ($LASTEXITCODE -ne 0) { throw 'Pi 扩展安装失败' }
    $npmRoot = npm.cmd root --global
    if ($LASTEXITCODE -ne 0) { throw '无法定位 npm 全局目录' }
    pi.cmd install (Join-Path $npmRoot 'quillkit-pi')
    if ($LASTEXITCODE -ne 0) { throw 'Pi 扩展登记失败' }
    npm.cmd list --global quillkit-pi --depth=0
}
```

## 发布版本

维护者在 `src/frontend/package.json` 和 `src/pi_plugin/package.json` 中设置相同的语义化版本，将变更合并到 `main` 后，在该提交创建并推送 `v<版本>` 标签。Release 工作流核对版本及主分支归属，运行 CI 检查、回归测试和需求审计，成功后通过 GitHub Release 交付 VSIX 与 Pi npm 包。稳定版发布到 npm `latest`，预发布版本发布到 `next`。npm 发布读取 GitHub Actions 的 `npm` 环境中的 `NPM_TOKEN`。

## 提示词示例

**追踪计分逻辑**

> 使用 $quillkit 追踪当前工程的计分逻辑。找出分数在哪个事件中更新、由哪个界面显示，列出相关文件，先不修改。

**排查重复触发**

> 使用 $quillkit 排查为什么第二局开始后每次得分会加两次。沿调用图检查事件注册、重开和清理逻辑，给出触发链和修复建议。

**调整 Canvas 布局**

> 使用 $quillkit 找到结算面板，把得分数字放大 20%，保持面板尺寸和按钮位置不变。检查四位数得分是否会与旁边的文字重叠。

**重构脚本**

> 使用 $quillkit 找到负责倒计时的零件，把其中的自定义方法 Tick 改名为 UpdateCountdown。同步更新调用点，列出修改的文件和新增诊断。

**编写并运行测试**

> 使用 $quillkit 为计算奖励的 Float 方法添加零分、临界分数和超过上限三组测试。按现有规则写出预期值，运行测试并列出失败用例的实际值。

## 文档

- [Skill 入口](res/QuillKit/SKILL.md) · [开发专题](res/QuillKit/references/index.md) · [示例](res/QuillKit/references/examples/index.md)
- [参与开发](AGENTS.md) · [术语表](GLOSSARY.toml) · [需求与设计](requirements/index.rst) · [架构](tools/architecture/model.c4)

[MIT 许可证](LICENSE)
