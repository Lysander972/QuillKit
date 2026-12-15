import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { test } from 'vitest'
import { Option } from 'effect'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { LongVar, StringVar } from '../../../src/toolkit/canvas/CanvasValues.ts'
import type { CanvasDocument, CanvasNode, Var } from '../../../src/toolkit/canvas/CanvasValues.ts'

/** @anchor canvas-resource-dependencies */
export class CanvasResourceTests {
  private constructor() {}

  static {
    test('包内 Spine 名称、动画和皮肤索引往返保留，名称即使形似 GUID 也不成为文件依赖', (): void => {
      const document: CanvasDocument = CanvasTsx.read(
        `<Canvas name={"动画"}>
<UISpine name={"特效"} nameInBundle={"角色 & <变体>"} animIndex={4n} skinIndex={3n} />
<UISpine name={"包内引用"} nameInBundle={"44444444444444444444444444444444"} skinIndex={0n} />
</Canvas>`,
      )
      const bytes: Uint8Array = CanvasConverter.toBinary(document)
      const formats: readonly CanvasDocument[] = [
        CanvasConverter.fromBinary(bytes),
        CanvasTsx.read(CanvasTsx.write(document, Option.none())),
        CanvasConverter.fromInline(CanvasConverter.toInlineBase64(document)),
        CanvasConverter.fromInline(CanvasConverter.toInlineHjson(document)),
      ]
      for (const parsed of formats) {
        const node: CanvasNode = Option.getOrThrow(Option.fromNullishOr(parsed.root.children()[0]))
        const name: Var = Option.getOrThrow(node.fields.get('nameInBundle'))
        const index: Var = Option.getOrThrow(node.fields.get('animIndex'))
        const skinIndex: Var = Option.getOrThrow(node.fields.get('skinIndex'))
        const otherNode: CanvasNode = Option.getOrThrow(
          Option.fromNullishOr(parsed.root.children()[1]),
        )
        const zeroSkinIndex: Var = Option.getOrThrow(otherNode.fields.get('skinIndex'))
        assert.ok(name instanceof StringVar)
        assert.equal(name.value, '角色 & <变体>')
        assert.ok(index instanceof LongVar)
        assert.equal(index.value, 4n)
        assert.ok(skinIndex instanceof LongVar)
        assert.equal(skinIndex.value, 3n)
        assert.ok(zeroSkinIndex instanceof LongVar)
        assert.equal(zeroSkinIndex.value, 0n)
        assert.deepEqual(parsed.resourceGuids(), [])
        assert.deepEqual(CanvasConverter.toBinary(parsed), bytes)
      }
    })

    test('四种格式提取相同图片与 Spine 依赖，排除节点 guid 和普通文本', (): void => {
      const guids: readonly [string, string, string, string, string, string, string, string] = [
        '1'.repeat(32),
        '2'.repeat(32),
        '3'.repeat(32),
        '4'.repeat(32),
        '5'.repeat(32),
        '6'.repeat(32),
        '7'.repeat(32),
        '8'.repeat(32),
      ]
      const [picture, image, atlas, skeleton, json, texture, secondTexture, text]: typeof guids =
        guids
      const layout: string = `<Canvas name={"依赖"}>
<UIRect name={"容器"} slicedPicGuid={"${picture}"}>
<UIRawImage name={"图片"} guid={42n} fileGuid={"${image}"} softMaskGuid={"${picture}"} />
<UISpine name={"动画"} atlasGuid={"${atlas}"} skelGuid={"${skeleton}"} jsonGuid={"${json}"} pngGuids={["${texture}", "${secondTexture}", "${texture}"]} />
<UILabel name={"${text}"} text={"${text}"} />
<UIButton name={"空引用"} slicedPicGuid={""} />
</UIRect>
</Canvas>`
      const document: CanvasDocument = CanvasTsx.read(layout)
      const bytes: Uint8Array = CanvasConverter.toBinary(document)
      const documents: readonly CanvasDocument[] = [
        CanvasTsx.read(CanvasTsx.write(document, Option.none())),
        CanvasConverter.fromBinary(bytes),
        CanvasConverter.fromInline(CanvasConverter.toInlineBase64(document)),
        CanvasConverter.fromInline(CanvasConverter.toInlineHjson(document)),
      ]
      for (const parsed of documents) {
        const references: readonly string[] = parsed.resourceGuids()
        assert.deepEqual(references, guids.slice(0, 7))
        assert.equal(Object.isFrozen(references), true)
        assert.deepEqual(CanvasConverter.toBinary(parsed), bytes)
      }
      assert.deepEqual(CanvasTsx.read('<Canvas name={"空"} />').resourceGuids(), [])
    })
  }
}
