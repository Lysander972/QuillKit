import { test } from 'vitest'
import assert from 'node:assert/strict'
import { GuidFormat } from '../../../src/toolkit/project/GuidFormat.ts'
import { BescriptEscapes } from '../../../src/toolkit/script/language/format/vocabulary/BescriptEscapes.ts'
import {
  BescriptVocabulary,
  BescriptNames,
  BescriptSchema,
  BescriptTypes,
} from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'

/** @anchor bescript-vocabulary */
export class BescriptVocabularyTest {
  private constructor() {}

  static {
    test('转义与 GUID 引用按 BEScript 约定往返', (): void => {
      assert.equal(BescriptEscapes.decode('a@1b@3c@@d'), 'a:b=c@d')
      assert.equal(BescriptEscapes.decode('@2@6@8@9'), ';/ .')
      assert.equal(BescriptEscapes.decode('@@1@x@'), '@1@x@')
      assert.equal(BescriptVocabulary.encode('a:b=c@d()'), 'a@1b@3c@@d@4@5')
      assert.equal(BescriptVocabulary.encode('a\r\nb'), 'ab')
      const guid: string = '0123456789abcdef0123456789abcdef'
      assert.equal(
        BescriptVocabulary.encode('==guid:' + guid + '=='),
        '==guid@10123456789abcdef0123456789abcdef==',
      )
      assert.equal(GuidFormat.validate(guid), true)
      assert.equal(GuidFormat.validate(guid.toUpperCase()), false)
      assert.equal(BescriptNames.rejectsName('队伍'), false)
      assert.equal(BescriptNames.rejectsName('a:b'), true)
      assert.equal(BescriptNames.rejectsName('#globals'), true)
      assert.equal(BescriptNames.isBareIdentifier('#event_start_Tick'), false)
      assert.throws((): unknown =>
        BescriptSchema.parameter.parse({ typeName: 'Long', name: 'x', extra: 'lost' }),
      )
      assert.throws((): unknown =>
        BescriptSchema.color.parse({ red: 1, green: 2, blue: 3, extra: 'lost' }),
      )
    })

    test('变量类型只接受词表内的名称', (): void => {
      const parsed: VarTypeName = BescriptTypes.varType.parse('Canvas')
      assert.equal(parsed, 'Canvas')
      assert.equal(BescriptTypes.globalVarType.parse('Long'), 'Long')
      assert.throws((): VarTypeName => BescriptTypes.varType.parse('Widget'))
      assert.throws((): unknown => BescriptTypes.globalVarType.parse('Void'))
    })
  }
}
