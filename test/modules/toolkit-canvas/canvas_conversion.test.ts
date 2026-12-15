import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { expect, test } from 'vitest'
import { Option } from 'effect'
import {
  CanvasConverter,
  CanvasLegacyPositions,
} from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { CanvasSchema } from '../../../src/toolkit/canvas/CanvasSchema.ts'
import { CanvasTags } from '../../../src/toolkit/canvas/CanvasTags.ts'
import { FloatText } from '../../../src/toolkit/canvas/FloatText.ts'
import { CanvasBinary } from '../../../src/toolkit/canvas/CanvasBinary.ts'
import {
  BoolVar,
  CanvasDocument,
  CanvasNode,
  ColorVar,
  DictEntry,
  DictVar,
  FloatVar,
  ListVar,
  LongVar,
  StringVar,
  Vector3Var,
} from '../../../src/toolkit/canvas/CanvasValues.ts'
import type { Var } from '../../../src/toolkit/canvas/CanvasValues.ts'

/**
 * @anchor canvas-convert
 * @anchor canvas-view-precision-readability
 */
export class CanvasConversionTest {
  private constructor() {}

  static {
    test('二进制字符串长度拒绝整数溢出及截断，保留跨字节长度', (): void => {
      const name: string = '汉'.repeat(60)
      const document: CanvasDocument = new CanvasDocument(name, new CanvasNode('Canvas'))
      assert.equal(CanvasConverter.fromBinary(CanvasConverter.toBinary(document)).name, name)
      for (const encoded of [
        [0x80, 0x80, 0x80, 0x80, 0x10],
        [0x80, 0x80, 0x80, 0x80, 0x80],
      ]) {
        expect((): CanvasDocument =>
          CanvasConverter.fromBinary(Uint8Array.of(2, 0x76, 0x31, ...encoded, 16, 0, 0)),
        ).toThrow('字符串长度超出 7-bit Int32 范围')
      }
      expect((): CanvasDocument =>
        CanvasConverter.fromBinary(Uint8Array.of(2, 0x76, 0x31, 0x80)),
      ).toThrow('读取超出末尾')
    })

    test('二进制值过度嵌套时返回格式错误', (): void => {
      const bytes: number[] = [2, 0x76, 0x31, 0, 17, 1, 0, 4, 0x73, 0x6f, 0x6e, 0x73]
      for (let depth: number = 0; depth < 300; depth += 1) bytes.push(16, 1, 0)
      bytes.push(5, 0)
      expect((): CanvasDocument => CanvasConverter.fromBinary(Uint8Array.from(bytes))).toThrow(
        '二进制嵌套超过 256 层',
      )
      const root: CanvasNode = new CanvasNode('Canvas')
      let parent: CanvasNode = root
      for (let depth: number = 0; depth < 129; depth += 1) {
        const child: CanvasNode = new CanvasNode('UIRect')
        child.fields.set('name', StringVar.of('节点'))
        parent.addChild(child)
        parent = child
      }
      expect((): Uint8Array =>
        CanvasConverter.toBinary(new CanvasDocument('深层布局', root)),
      ).toThrow('二进制嵌套超过 256 层')
    })

    test('四种形态汇合到同一文件字节', (): void => {
      CanvasConversionTest.converges()
    })
    test('浮点与颜色通道按位还原', (): void => {
      CanvasConversionTest.floats()
    })
    test('TSX 颜色与原生格式保留整数通道、相邻浮点和调色板键', (): void => {
      const root: CanvasNode = new CanvasNode('Canvas')
      for (let channel: number = 0; channel <= 255; channel++) {
        const normalized: number = Math.fround(channel / 255)
        const bits: number = FloatText.bits(normalized)
        const below: number = channel === 0 ? -0 : FloatText.fromBits(bits - 1)
        const above: number = channel === 255 ? 1 : FloatText.fromBits(bits + 1)
        root.addChild(
          CanvasConversionTest.named('UIRect', [
            CanvasConversionTest.pair('name', StringVar.of(String(channel))),
            CanvasConversionTest.pair('color', ColorVar.rgba(normalized, below, above, normalized)),
          ]),
        )
      }
      for (const color of [StringVar.of('主题色 & 亮'), ColorVar.named('主题色 & 亮')])
        root.addChild(
          CanvasConversionTest.named('UIRect', [CanvasConversionTest.pair('color', color)]),
        )
      const original: CanvasDocument = new CanvasDocument('颜色', root)
      const binary: Uint8Array = CanvasConverter.toBinary(original)
      const view: string = CanvasTsx.write(original, Option.none())
      const restored: CanvasDocument = CanvasTsx.read(view)
      assert.deepEqual(CanvasConverter.toBinary(restored), binary)
      assert.equal(CanvasTsx.write(restored, Option.none()), view)
      for (const inline of [
        CanvasConverter.toInlineBase64(restored),
        CanvasConverter.toInlineHjson(restored),
      ])
        assert.deepEqual(CanvasConverter.toBinary(CanvasConverter.fromInline(inline)), binary)
    })
    test('RGBA 使用严格十进制并在归一化后舍入', (): void => {
      for (const text of ['0', '-0', '255', '25.500001', '2.55e1']) {
        const document: CanvasDocument = CanvasTsx.read(
          `<Canvas name={"color"}>
<UIRect name={"rect"} color={rgba(${text},0,0,255)} />
</Canvas>`,
        )
        const node: CanvasNode = Option.getOrThrow(
          Option.fromNullishOr(document.root.children()[0]),
        )
        const color: Var = Option.getOrThrow(node.fields.get('color'))
        assert.ok(color instanceof ColorVar)
        assert.equal(FloatText.bits(color.red), FloatText.bits(Math.fround(Number(text) / 255)))
      }
      for (const text of [
        '0x10',
        '+1',
        '.1',
        '1.',
        'NaN',
        'Infinity',
        '1e400',
        '-0.1',
        '255.000001',
      ]) {
        assert.throws((): CanvasDocument =>
          CanvasTsx.read(
            `<Canvas name={"color"}>
<UIRect name={"rect"} color={rgba(${text},0,0,255)} />
</Canvas>`,
          ),
        )
      }
    })
    test('字段、枚举和标签表拒绝封闭集合之外的输入', (): void => {
      CanvasConversionTest.closed()
    })
    test('损坏输入直接失败', (): void => {
      CanvasConversionTest.rejects()
    })
    test('二进制拒绝损坏 UTF-8 和重复的节点类型', (): void => {
      const badName: Uint8Array = Uint8Array.of(0x02, 0x76, 0x31, 1, 0xff, 16, 0, 0)
      assert.throws((): CanvasDocument => CanvasConverter.fromBinary(badName), {
        code: 'ERR_ENCODING_INVALID_ENCODED_DATA',
      })
      const duplicate: DictVar = new DictVar([
        DictEntry.of('type', StringVar.of('UIRect')),
        DictEntry.of('name', StringVar.of('node')),
        DictEntry.of('type', LongVar.of(0n)),
      ])
      expect((): CanvasNode => CanvasBinary.nodeFromDict(duplicate)).toThrow('字段重复: type')
      const name: string = '\uFEFF保留'
      const document: CanvasDocument = new CanvasDocument(name, new CanvasNode('Canvas'))
      assert.equal(CanvasConverter.fromBinary(CanvasConverter.toBinary(document)).name, name)
    })
    test('旧位置只能从原文保留，当前位置可新增和修改', (): void => {
      const start: string = '<Canvas name="layout">'
      const first: string = '<UIRect name={"first"} legacyPos={[10, 20, 0]} />'
      const second: string = '<UIRect name={"second"} pos={[3, 4, 0]} />'
      const original: CanvasDocument = CanvasTsx.read(start + first + second + '</Canvas>')
      const edited: CanvasDocument = CanvasTsx.read(
        start + second.replace('3, 4, 0', '5, 6, 0') + first + '</Canvas>',
      )
      CanvasLegacyPositions.requireWritablePositions(edited, Option.some(original))
      const current: CanvasDocument = CanvasTsx.read(start + second + '</Canvas>')
      CanvasLegacyPositions.requireWritablePositions(current, Option.none())
      CanvasLegacyPositions.requireWritablePositions(current, Option.some(original))
      for (const illegal of [
        start + first.replace('10, 20, 0', '11, 20, 0') + second + '</Canvas>',
        start + first + first + second + '</Canvas>',
      ])
        assert.throws((): void => {
          CanvasLegacyPositions.requireWritablePositions(
            CanvasTsx.read(illegal),
            Option.some(original),
          )
          // eslint-disable-next-line toolkit-test-regex/usage -- 核对旧位置只读诊断，字段名与说明间含实际位置。
        }, /旧位置.*只读/)
      assert.throws((): void => {
        CanvasLegacyPositions.requireWritablePositions(original, Option.none())
        // eslint-disable-next-line toolkit-test-regex/usage -- 核对旧位置只读诊断，字段名与说明间含实际位置。
      }, /旧位置.*只读/)
    })
    test('Base64 与原生编码一致，并拒绝宽松解码和非零填充位', (): void => {
      for (const text of ['', 'a', 'ab', 'abc']) {
        const root: CanvasNode = new CanvasNode('Canvas')
        root.addChild(
          CanvasConversionTest.named('UILabel', [
            CanvasConversionTest.pair('text', StringVar.of(text)),
          ]),
        )
        const document: CanvasDocument = new CanvasDocument('base64', root)
        const payload: string = Buffer.from(CanvasBinary.toInlineBytes(document.root)).toString(
          'base64',
        )
        assert.equal(CanvasConverter.toInlineBase64(document), 'canvas:base64=' + payload)
        assert.deepEqual(
          CanvasConverter.toBinary(CanvasConverter.fromInline('canvas:base64=' + payload)),
          CanvasConverter.toBinary(document),
        )
        expect((): CanvasDocument =>
          CanvasConverter.fromInline('canvas:base64=' + payload + '\r\n'),
        ).toThrow('Base64 不是标准编码')
      }
      const empty: CanvasDocument = new CanvasDocument('base64', new CanvasNode('Canvas'))
      assert.equal(CanvasConverter.toInlineBase64(empty), 'canvas:base64=EAAA')
      expect((): CanvasDocument => CanvasConverter.fromInline('canvas:base64=EAB=')).toThrow(
        'Base64 不是标准编码',
      )
      for (const payload of ['', 'EAA', 'EAA==', 'E*A=', 'EA=A', 'EAA= ']) {
        assert.throws((): CanvasDocument => CanvasConverter.fromInline('canvas:base64=' + payload))
      }
    })
    test('内联外壳结构化解析名称中的分隔符', (): void => {
      const root: CanvasNode = new CanvasNode('Canvas')
      root.addChild(
        CanvasConversionTest.named('UILabel', [
          CanvasConversionTest.pair('text', StringVar.of('结构化')),
        ]),
      )
      const base64Document: CanvasDocument = new CanvasDocument('画=布', root)
      const hjsonDocument: CanvasDocument = new CanvasDocument('画:布', root)
      assert.deepEqual(
        CanvasConverter.toBinary(
          CanvasConverter.fromInline(CanvasConverter.toInlineBase64(base64Document)),
        ),
        CanvasConverter.toBinary(base64Document),
      )
      assert.deepEqual(
        CanvasConverter.toBinary(
          CanvasConverter.fromInline(CanvasConverter.toInlineHjson(hjsonDocument)),
        ),
        CanvasConverter.toBinary(hjsonDocument),
      )
    })
    test('多行文本经过 TSX 后保持原文件字节', (): void => {
      const root: CanvasNode = new CanvasNode('Canvas')
      root.addChild(
        CanvasConversionTest.named('UILabel', [
          CanvasConversionTest.pair('text', StringVar.of('第一行\n第二行\t末尾\r')),
        ]),
      )
      root.addChild(
        CanvasConversionTest.named('UILabel', [
          CanvasConversionTest.pair('text', StringVar.of('null')),
        ]),
      )
      const document: CanvasDocument = new CanvasDocument('multiline', root)
      assert.deepEqual(
        CanvasConverter.toBinary(CanvasTsx.read(CanvasTsx.write(document, Option.none()))),
        CanvasConverter.toBinary(document),
      )
    })
    test('Hjson 字符串保持回车和语法边界字节', (): void => {
      const root: CanvasNode = new CanvasNode('Canvas')
      root.addChild(
        CanvasConversionTest.named('UILabel', [
          CanvasConversionTest.pair('text', StringVar.of('#tag\r\n{literal}\t')),
        ]),
      )
      root.addChild(
        CanvasConversionTest.named('UILabel', [
          CanvasConversionTest.pair('text', StringVar.of('a\rb')),
        ]),
      )
      root.addChild(
        CanvasConversionTest.named('UILabel', [
          CanvasConversionTest.pair('text', StringVar.of('},x')),
        ]),
      )
      root.addChild(
        CanvasConversionTest.named('UILabel', [
          CanvasConversionTest.pair('text', StringVar.of('\'q"r')),
        ]),
      )
      for (const text of [
        '\0\b\f',
        'null',
        'true',
        '123',
        ' leading ',
        '\\u201c',
        '\u2028\u2029',
      ]) {
        root.addChild(
          CanvasConversionTest.named('UILabel', [
            CanvasConversionTest.pair('text', StringVar.of(text)),
          ]),
        )
      }
      const document: CanvasDocument = new CanvasDocument('hjson-boundaries', root)
      const binary: Uint8Array = CanvasConverter.toBinary(document)
      assert.deepEqual(
        CanvasConverter.toBinary(
          CanvasConverter.fromInline(CanvasConverter.toInlineHjson(document)),
        ),
        binary,
      )
    })
    test('超出 float32 范围的 TSX 数值直接失败', (): void => {
      assert.throws((): CanvasDocument =>
        CanvasTsx.read(
          `<Canvas name={"overflow"}>
<UIRect name={"rect"} rot={1e39} />
</Canvas>`,
        ),
      )
    })
    test('写出二进制时拒绝节点未知字段', (): void => {
      const root: CanvasNode = new CanvasNode('Canvas')
      root.addChild(
        CanvasConversionTest.named('UIRect', [
          CanvasConversionTest.pair('unknownField', StringVar.of('value')),
        ]),
      )
      assert.throws((): Uint8Array => CanvasConverter.toBinary(new CanvasDocument('invalid', root)))
    })
    test('二进制与 TSX 拒绝非有限浮点和越界颜色', (): void => {
      assert.throws((): FloatVar => FloatVar.of(Infinity))
      assert.throws((): ColorVar => ColorVar.rgba(1.01, 0, 0, 1))
      assert.throws((): CanvasDocument =>
        CanvasTsx.read(
          `<Canvas name={"color"}>
<UIRect name={"rect"} color={rgba(256,0,0,255)} />
</Canvas>`,
        ),
      )
    })
    test('二进制拒绝变量位置上的 UI 类型标记', (): void => {
      assert.throws((): CanvasDocument =>
        CanvasConverter.fromBinary(
          Uint8Array.from([0x02, 0x76, 0x31, 0x01, 0x6e, 0x10, 0x01, 0x11, 0x03, 0x00, 0x04]),
        ),
      )
    })
  }

  /** @anchor canvas-convert */
  private static converges(): void {
    const document: CanvasDocument = CanvasConversionTest.sample()
    const binary: Uint8Array = CanvasConverter.toBinary(document)
    assert.deepEqual(CanvasConverter.toBinary(CanvasConverter.fromBinary(binary)), binary)
    assert.deepEqual(
      CanvasConverter.toBinary(
        CanvasConverter.fromInline(CanvasConverter.toInlineBase64(document)),
      ),
      binary,
    )
    assert.deepEqual(
      CanvasConverter.toBinary(CanvasConverter.fromInline(CanvasConverter.toInlineHjson(document))),
      binary,
    )
    assert.deepEqual(
      CanvasConverter.toBinary(CanvasTsx.read(CanvasTsx.write(document, Option.none()))),
      binary,
    )
    const again: CanvasDocument = CanvasConverter.fromBinary(binary)
    assert.equal(again.name, '演示')
    assert.equal(again.root.children().length, 9)
  }

  /** @anchor canvas-float */
  private static floats(): void {
    for (const value of [0.1, 1 / 3, -0.2, 0, -0]) {
      const text: string = FloatText.format(value)
      assert.equal(
        FloatText.bits(FloatText.parse(text, 'value')),
        FloatText.bits(Math.fround(value)),
      )
    }
    assert.equal(FloatText.format(Math.fround(1 / 3)), '0.33333334')
    const legacyFloats: readonly (readonly [number, string])[] = [
      [0x00000001, '1E-45'],
      [0x00000002, '3E-45'],
      [0x00800000, '1.1754944E-38'],
      [0x0f800000, '1.2621775E-29'],
      [0x3727c5ac, '1E-05'],
      [0x38d1b717, '0.0001'],
      [0x4a3bb779, '3075550.2'],
      [0x4cbebc20, '100000000'],
      [0x4e6e6b28, '1E+09'],
      [0x6b000000, '1.5474251E+26'],
      [0x6c800000, '1.2379401E+27'],
      [0x7f7fffff, '3.4028235E+38'],
    ]
    for (const [bits, text] of legacyFloats) {
      assert.equal(FloatText.format(FloatText.fromBits(bits)), text)
      assert.equal(FloatText.bits(FloatText.parse(text, 'value')), bits)
    }
    const legacyChannels: readonly (readonly [number, string])[] = [
      [0x00000001, '3.5733110840282835E-43'],
      [0x3e000001, '31.875002861022949'],
      [0x3eaaaaaa, '84.999992370605469'],
      [0x3f000001, '127.5000114440918'],
      [0x3f4137aa, '192.46267700195312'],
    ]
    for (const [bits, text] of legacyChannels) {
      assert.equal(FloatText.formatChannel(FloatText.fromBits(bits)), text)
      assert.equal(FloatText.bits(Math.fround(Number(text) / 255)), bits)
    }
    for (const invalid of ['+1', ' 1', '1 ', '.1', '1.'])
      assert.throws((): number => FloatText.parse(invalid, 'value'))
    const midpoints: readonly (readonly [string, number])[] = [
      ['1.00000005960464477539062499999', 0x3f800000],
      ['1.000000059604644775390625', 0x3f800000],
      ['1.00000005960464477539062500001', 0x3f800001],
      ['-1.00000005960464477539062500001', 0xbf800001],
    ]
    for (const [text, bits] of midpoints) {
      assert.equal(FloatText.bits(FloatText.parse(text, 'value')), bits)
    }
    const channel: number = Math.fround(0.1)
    const channelText: string = FloatText.formatChannel(channel)
    assert.equal(FloatText.bits(Math.fround(Number(channelText) / 255)), FloatText.bits(channel))
    const negativeZeroChannel: string = FloatText.formatChannel(-0)
    assert.equal(negativeZeroChannel, '-0')
    assert.equal(FloatText.bits(FloatText.parse(negativeZeroChannel, 'channel')), 0x80000000)
    const named: ColorVar = ColorVar.named('危险')
    assert.equal(Option.isSome(named.palette) ? named.palette.value : '', '危险')
  }

  /** @anchor canvas-schema */
  private static closed(): void {
    assert.equal(CanvasTags.supported('UIRect'), true)
    assert.equal(CanvasTags.supported('Missing'), false)
    assert.equal(CanvasSchema.accepts('UIRect', 'name', 6), true)
    assert.equal(CanvasSchema.accepts('UIRect', 'type', 6), false)
    assert.equal(CanvasSchema.accepts('UIButton', 'label', 6), true)
    assert.equal(CanvasSchema.kind('pngGuids'), 'list')
    assert.equal(CanvasSchema.kind('color'), 'color')
    assert.throws((): CanvasDocument => CanvasTsx.read('<Canvas name="x" extra={1} />'))
    assert.throws((): CanvasDocument =>
      CanvasTsx.read(
        `<Canvas name={"x"}>
<UIRect name={"a"} parentAnchor={UnknownAnchor.MIDDLE_CENTER} />
</Canvas>`,
      ),
    )
  }

  /** @anchor canvas-binary */
  private static rejects(): void {
    assert.throws((): CanvasDocument => CanvasConverter.fromBinary(new Uint8Array()))
    assert.throws((): CanvasDocument => CanvasConverter.fromInline('canvas:name'))
    assert.throws((): CanvasDocument => CanvasConverter.fromInline('canvas:name=****'))
    assert.throws((): CanvasDocument => CanvasConverter.fromInline('==hjson:name:\n{}=='))
    assert.throws((): CanvasDocument => CanvasConverter.fromInline('not-canvas'))
    assert.throws((): CanvasDocument => CanvasTsx.read('<Unknown />'))
    assert.throws((): Uint8Array =>
      CanvasConverter.toBinary(new CanvasDocument('x', new CanvasNode('UIRect'))),
    )
    const emptyPalette: CanvasDocument = CanvasConversionTest.emptyPalette()
    expect((): Uint8Array => CanvasConverter.toBinary(emptyPalette)).toThrow('调色板名称不能为空')
    expect((): string => CanvasConverter.toInlineBase64(emptyPalette)).toThrow('调色板名称不能为空')
    expect((): string => CanvasConverter.toInlineHjson(emptyPalette)).toThrow('调色板名称不能为空')
    expect((): CanvasDocument =>
      CanvasTsx.read(
        `<Canvas name={"n"}>
<UIRect name={"UIRect"} color={palette("")} />
</Canvas>`,
      ),
    ).toThrow('palette 需要一个非空颜色表键')
    expect((): CanvasDocument =>
      CanvasConverter.fromInline('==hjson:n:\n[{"type":"UIRect","name":"UIRect","color":""}]=='),
    ).toThrow('调色板名称不能为空')
    expect((): CanvasDocument =>
      CanvasConverter.fromBinary(
        Buffer.from(
          '027631016e10010011030004747970650606554952656374046e616d65060655495265637405636f6c6f720600',
          'hex',
        ),
      ),
    ).toThrow('调色板名称不能为空')
    expect((): CanvasDocument =>
      CanvasConverter.fromBinary(
        Buffer.from(
          '027631016e10010011030004747970650606554952656374046e616d65060655495265637405636f6c6f720c000080bf00',
          'hex',
        ),
      ),
    ).toThrow('调色板名称不能为空')
  }

  private static emptyPalette(): CanvasDocument {
    const root: CanvasNode = new CanvasNode('Canvas')
    root.addChild(
      CanvasConversionTest.named('UIRect', [
        CanvasConversionTest.pair('color', ColorVar.named('')),
      ]),
    )
    return new CanvasDocument('n', root)
  }

  private static sample(): CanvasDocument {
    const root: CanvasNode = new CanvasNode('Canvas')
    root.addChild(CanvasConversionTest.rect())
    root.addChild(CanvasConversionTest.button())
    root.addChild(
      CanvasConversionTest.named('UILabel', [
        CanvasConversionTest.pair('text', StringVar.of('甲&乙')),
      ]),
    )
    root.addChild(
      CanvasConversionTest.named('TextPro', [
        CanvasConversionTest.pair('bUNDERLAY', BoolVar.of(false)),
      ]),
    )
    root.addChild(
      CanvasConversionTest.named('UIInput', [
        CanvasConversionTest.pair('contentType', LongVar.of(1n)),
      ]),
    )
    root.addChild(
      CanvasConversionTest.named('UIRawImage', [
        CanvasConversionTest.pair('fileGuid', StringVar.of('file')),
      ]),
    )
    root.addChild(
      CanvasConversionTest.named('UISpine', [
        CanvasConversionTest.pair('pngGuids', ListVar.of([StringVar.of('a'), StringVar.of('b')])),
      ]),
    )
    root.addChild(
      CanvasConversionTest.named('ScrollRect', [
        CanvasConversionTest.pair('scrollVertical', BoolVar.of(true)),
      ]),
    )
    const nested: CanvasNode = CanvasConversionTest.rect()
    nested.addChild(CanvasConversionTest.named('UILabel', []))
    root.addChild(nested)
    return new CanvasDocument('演示', root)
  }

  private static rect(): CanvasNode {
    return CanvasConversionTest.named('UIRect', [
      CanvasConversionTest.pair('Pos', Vector3Var.of(0.1, -0.2, 0)),
      CanvasConversionTest.pair('pos', Vector3Var.of(1, 2, 3)),
      CanvasConversionTest.pair('size', Vector3Var.of(10, 20, 1)),
      CanvasConversionTest.pair('color', ColorVar.rgba(0.1, 0.2, 0.3, 1)),
      CanvasConversionTest.pair('mask', BoolVar.of(true)),
      CanvasConversionTest.pair('parentAnchor', LongVar.of(4n)),
      CanvasConversionTest.pair('rot', FloatVar.of(1 / 3)),
      CanvasConversionTest.pair('shadowColor', ColorVar.named('危险')),
    ])
  }

  private static button(): CanvasNode {
    return CanvasConversionTest.named('UIButton', [
      CanvasConversionTest.pair('label', StringVar.of('按钮“引号”')),
      CanvasConversionTest.pair('FontSize', FloatVar.of(18)),
    ])
  }

  private static named(typeName: string, fields: readonly (readonly [string, Var])[]): CanvasNode {
    const node: CanvasNode = new CanvasNode(typeName)
    node.fields.set('type', StringVar.of(typeName))
    node.fields.set('name', StringVar.of(typeName))
    for (const field of fields) node.fields.set(field[0], field[1])
    return node
  }

  private static pair<T>(name: string, value: T): readonly [string, T] {
    return [name, value]
  }
}
