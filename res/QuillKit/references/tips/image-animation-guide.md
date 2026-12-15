# 图片和动图的实现指引

## 本篇范围

- UI 图片与帧动画的实现方式
- 动图拆帧与播放策略

## 不包含

- UI 引用管理与运行时规则（见"canvas-component-guide"）
- 动画插值与缓动（见"canvas-animation-mechanism"）

## 显示图片

使用 `UIRawImage` 组件。设置 `picGuid` 属性为图片资源的 GUID，设置 `color` 属性控制颜色叠加和透明度。

## 九宫格

`UIRect` 和 `UIButton` 支持九宫格。需要设置：
- 九宫格图片的 GUID
- 左下边距（Vector3：x=左边距，y=下边距）
- 右上边距（Vector3：x=右边距，y=上边距）

九宫格实现图片拉伸时边缘不变形。

## 使用 Comfy Cloud 生成

在 VS Code 命令面板运行 **QuillKit: 设置 Comfy Cloud API Key**。在用户设置 `quillkit.assets.comfyCloud.workflows` 中按 `image-generation`、`ui-texture` 或 `spine` 登记已经在该账户运行的工作流，再重载窗口。每个条目填写：

- `workflowId` 为工作流名称或版本标识。
- `graph` 为 ComfyUI 导出的 API 格式 JSON。
- `prompt` 和 `seed` 分别填写 `["节点 ID", "输入名"]`。
- 工作流支持指定尺寸时，用同样的方式填写 `width` 和 `height`。
- 工作流用布尔输入切换透明背景时，用同样的方式填写 `transparent`。生成背景设为 `false`，生成需要透明背景的图标设为 `true`。
- `outputNodes` 为交付最终文件的节点 ID 列表。
- 工作流运行在 Comfy Cloud 自定义 Build 上时，`deploymentUrl` 填写部署根地址，如 `https://dep-<id>.run.comfy.app`。

Toolkit 源仓库的 `res/asset_generation/comfy-cloud-z-image-turbo.settings.json` 提供可复制到 VS Code 用户 `settings.json` 的图片配置示例。背景和图标使用 `image-generation`。需要九宫格时，把该条目复制到同一设置的 `ui-texture`，提交任务时将 `transparent` 设为 `false`。示例工作流的宽高用 16 的倍数。中心纹理的提示词描述可拉伸的材质和颜色，避免完整构图。该示例需要在目标 Comfy Cloud 账户上验收。

用 `submit_asset_task` 提交提示词、seed、尺寸及是否要求透明像素，用 `read_asset_task` 查看候选。普通图片工作流应输出一张 PNG 或 JPEG。九宫格工作流应输出一张中心纹理，QuillKit 会合成边框并交付切片数据，可用 `preview_asset_slice` 检查不同尺寸。Spine 工作流应输出一份 CreatAI 可读的骨架 JSON 或 SKEL、一个 ATLAS 和全部同名纹理 PNG。用 `confirm_asset_task` 将候选写入工程，Spine 目标填写一个新的 `.spine_` 目录。确认结果包含各文件的实际 GUID。

确认用于 Canvas 的 PNG 时传入 `identity`，填写 `styleVersion` 和 `role`。使用 `apply_canvas_assets`，传入 Canvas GUID、同一风格版本、已确认的资源 GUID，以及按节点序号和角色填写的 `frameTargets` 或 `iconTargets`。九宫格沿用候选的切片参数和主体范围。同一帧资源可被多个目标引用。确认状态为 `recovering` 时，由工程重读核对入库结果，通过 `read_asset_task` 查看同一提交的回执。

## 动图实现

平台不直接支持 GIF 格式。需要通过脚本逐帧切换图片实现。

实现思路：
1. 将动图拆分为单帧图片，按命名规则（如 frame_0, frame_1...）
2. 获取所有帧的 GUID，存入 List
3. 维护当前帧索引、帧间隔计时器
4. 在 `update` 中累加计时器，达到间隔时切换到下一帧
5. 循环播放时索引回到 0，单向播放时到达末帧结束

## 帧序列

帧序列图片需要连续命名，脚本按顺序加载 GUID。帧数量、帧间隔（fps）可配置。

## 注意事项

- 图片 GUID 必须正确，否则显示为空白或默认图
- 帧序列必须连续，不能有缺失
- 控制帧率避免过高的更新频率影响性能
- 大量同时播放的动图考虑使用对象池
- 静态图片优先使用单图，不要拆成帧序列

## 相关文档

- `../concepts/canvas-component-guide.md`
- `canvas-animation-mechanism.md`

