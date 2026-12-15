# 内联 Canvas 示例

先从现有 TS 视图确认目标常量使用的构造器。下面是节点内联形态的布局常量，作为已有 Canvas 参数位置的替换参考。

```ts
BeCanvas.fromNodeConst(
  "界面",
  `
<Canvas name="界面">
  <UILabel name="标题" pos={[0, 120, 0]} text="准备开始" />
</Canvas>
`,
)
```

构造器的名称参数与 `BeCanvas` 的布局名称保持一致。布局文本使用无插值的反引号字面量。原视图使用 `BeCanvas.fromBase64Const` 时保留该构造器及其单个布局参数。
