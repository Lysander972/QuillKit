Canvas 渲染需求来源
===================

.. source:: Canvas 历史位置与当前位置的读写边界
   :id: e7aec42d-0859-42ab-b6ed-052348e3dd72
   :status: active
   :source: 当前会话用户消息

   1. [Canvas 布局] 的原生历史字段 pos 只读，当前字段 Pos 可读写。
   2. [Canvas TSX 视图] 分别以 legacyPos 和 pos 表达两者，保持字段与坐标基准。

.. source:: 半透明图片的阴影与描边
   :id: 397d6594-138a-4858-abe3-97e44c673d2c
   :status: active

   1. 图片阴影和描边根据真实像素透明度生成轮廓，覆盖半透明像素。
   2. 新版与旧版参考按游戏行为同步修正，并用图像结果回归。

.. source:: 旧版 60 像素边距九宫格
   :id: 31fee524-4d37-4d9a-876d-735bbdf0b07b
   :status: active

   1. 60 像素边距的九宫格按游戏导入尺寸与切片规则完整绘制，各区保留正确纹理。

.. source:: 两版图片渲染纠偏
   :id: b9e5ad5c-5d9e-45dc-acf5-f927cc33dbe6
   :status: active

   1. 新版与旧版参考共同按游戏行为核对半透明图片特效和九宫格导入尺寸，修正两端结果。

.. source:: 旧版浏览器渲染的确定性
   :id: 08e5f46b-b4a0-4455-9cf8-b4f51dd02d00
   :status: active

   1. 旧版参考渲染按图像前后依赖建立确定的偏序执行关系，独立任务充分并发。
   2. 明确底层绘制实现与执行时序，排除无头浏览器的隐藏替代渲染路径，重复输入产生稳定结果。

.. source:: 悬空图片 GUID 与新版旧版对照
   :id: 29f85456-b78a-4bc2-b93e-32a563b789b4
   :status: active
   :source: 当前会话用户消息

   1. 悬空图片 [GUID] 发出警告并指向白图，仍可完成渲染。
   2. 新版与更新后的旧版参考使用相同缺图语义和确定性输入进行渲染比较。

.. source:: 九宫格裁切与边距的行为基准
   :id: 1cd68b5a-0bad-42a5-8247-297a7d1b0831
   :status: active
   :source: 当前会话用户消息

   1. 九宫格裁切与边距按 Unity 游戏本体行为实现和 [验证]。

.. source:: 旧版 Canvas 遮罩
   :id: beb96a45-6a88-40f3-97fd-fa61284f2e39
   :status: active
   :source: 当前会话用户消息

   1. 遮罩采用 Unity Mask 机制，按遮罩图形限制后代绘制范围。

.. source:: 新版和旧版渲染的稳定一致性
   :id: 49f018db-3d90-4318-8742-cbe3a2a4fef9
   :status: active
   :source: 当前会话用户消息

   1. 逐模块核对新版和旧版参考的渲染结果，再核对组合画面。
   2. 图像一致性门限为 98%，重复执行结果稳定。

.. source:: 图片乘色包含 alpha
   :id: 92ecdfb8-ef03-43ca-9abe-7b11442a98f4
   :status: active
   :source: 当前会话用户消息

   1. 图片颜色按 RGBA 四个分量逐项相乘，alpha 使用同一乘法规则。

.. source:: Rect 族对照游戏本体
   :id: eccb3cac-e660-451e-a012-79dbbd299145
   :status: active
   :source: 当前会话用户消息

   1. Rect 及其继承类型按游戏本体核对，覆盖九宫格、基类属性、滑动区域和 Button。
   2. 新版与旧版参考同步修正与本体存在的差异，预览按实际组件行为显示。

.. source:: Label 与 TextPro 对照游戏本体
   :id: a93cc383-9c4a-499c-8c0d-da774684d995
   :status: active
   :source: 当前会话用户消息

   1. Label 与 TextPro 按游戏本体特性核对，新版与旧版参考同步修正行为差异。

.. source:: TextPro 艺术字与不可见字号警告
   :id: b007018f-e185-4f1a-86ed-0a43e94307cc
   :status: active
   :source: 当前会话用户消息

   1. TextPro 艺术字按游戏本体实现和 [验证]。
   2. 字号导致文本不可见时保持游戏行为，并由 [BeScript Lint] 报告警告。

.. source:: Canvas 测试资源可迁移
   :id: 54d2967a-1669-43ec-b80e-ca9afec13085
   :status: active
   :source: 当前会话用户消息

   1. [Canvas 渲染] 测试资源纳入可迁移的统一准备流程，资源缺失由正式入口补齐。
   2. 查明并修正 LFS 与资源依赖造成的稳定失败，使相同输入可重复测试。
