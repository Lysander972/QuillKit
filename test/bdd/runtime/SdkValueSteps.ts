import assert from 'node:assert/strict'
import type { Host } from '../../../src/toolkit/workspace/host/composition/Host.ts'

import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { Option } from 'effect'
import { z } from 'zod'
import type { RuntimeStepRegistration } from './WorkspaceComputeSteps.ts'
import { RuntimeMcpSteps } from './RuntimeMcpSteps.ts'
import { ViewMode } from '../../../src/toolkit/workspace/delivery/presentation/views/ProjectViews.ts'
import { BescriptEscapes } from '../../../src/toolkit/script/language/format/vocabulary/BescriptEscapes.ts'
import { Failure, FailureGroup } from '../../../src/toolkit/foundation/failures/Failure.ts'

interface SdkValueWorld {
  sdkValuesPassed: boolean
}

interface SdkScriptCase {
  readonly name: string
  readonly body: string
}

interface SdkValueCase extends SdkScriptCase {
  readonly expected: string
  readonly initialFiles: string
  readonly platform?: string
}

interface SdkValueFailureCase extends SdkScriptCase {
  readonly diagnostic: string
}

/** 通过 Host 读取原生脚本，再从 MCP 执行相同的 SDK 值行为。 */
export class SdkValueSteps {
  private constructor() {}

  /** @fallback 用例未指定平台覆盖项时，测试源码省略该字段。 */
  public static register(steps: RuntimeStepRegistration): void {
    steps.When(
      '在 {string} 模式执行 SDK 值类型完整行为',
      { timeout: 120_000 },
      async function (this: SdkValueWorld, mode: string): Promise<void> {
        await SdkValueSteps.verify(z.enum(ViewMode).parse(mode))
        this.sdkValuesPassed = true
      },
    )
    steps.Then(
      'SDK 值类型的状态、精度、复制和序列化断言通过',
      function (this: SdkValueWorld): void {
        assert.equal(this.sdkValuesPassed, true)
      },
    )
  }

  public static async verify(mode: ViewMode): Promise<void> {
    const testRelativePath: string = 'temp/quillkit/tests/sdk-values.ts'
    await RuntimeMcpSteps.session(
      async (
        client: Client,
        _workspaceFullPath: string,
        _endpoint: URL,
        host: Host,
      ): Promise<void> => {
        const failures: Error[] = []
        for (const scenario of SdkValueSteps.cases) {
          try {
            const platform: string = Option.getOrElse(
              Option.fromUndefinedOr(scenario.platform),
              (): string => '',
            )
            const source: string = `export default { view: "views/arena.map_/1.ts", method: ${JSON.stringify(scenario.name)}, inputs: [], initialFiles: ${scenario.initialFiles}, expectedGlobals: { result: ${scenario.expected} } ${platform} }`
            await RuntimeMcpSteps.saveTest(host, testRelativePath, source)
            const result: Awaited<ReturnType<typeof RuntimeMcpSteps.runGameTest>> =
              await RuntimeMcpSteps.runGameTest(client, testRelativePath)
            assert.notEqual(
              result.isError,
              true,
              scenario.name + ' ' + JSON.stringify(result.content),
            )
            assert.equal(
              result.structuredContent?.passed,
              true,
              scenario.name + ' ' + JSON.stringify(result.structuredContent),
            )
          } catch (error: unknown) {
            failures.push(new Failure('sdk-value-case', scenario.name, { mode }, { cause: error }))
          }
        }
        for (const scenario of SdkValueSteps.failureCases) {
          const source: string = `export default { view: "views/arena.map_/1.ts", method: ${JSON.stringify(scenario.name)}, inputs: [], expectedGlobals: { result: {} } }`
          await RuntimeMcpSteps.saveTest(host, testRelativePath, source)
          const result: Awaited<ReturnType<typeof RuntimeMcpSteps.runGameTest>> =
            await RuntimeMcpSteps.runGameTest(client, testRelativePath)
          assert.equal(result.isError, true, scenario.name)
          assert.ok(
            JSON.stringify(result.content).includes(scenario.diagnostic),
            scenario.name + ' ' + JSON.stringify(result.content),
          )
        }
        if (failures.length !== 0)
          throw new FailureGroup('sdk-value-cases', 'SDK 值类型行为失败', failures)
      },
      mode,
      Option.some(async (workspaceFullPath: string): Promise<void> => {
        await RuntimeMcpSteps.gameFixture(
          workspaceFullPath,
          [
            ...[...SdkValueSteps.cases, ...SdkValueSteps.failureCases].map(
              (scenario: SdkScriptCase): readonly [string, string] => [
                scenario.name,
                'begincodeV2\nname:' +
                  scenario.name +
                  '\nlines:\nDict result=fun create.dict()\n' +
                  scenario.body +
                  '\nendcode',
              ],
            ),
            [
              'Compare',
              'begincodeV2\nname:Compare\nparams:Dict left,Dict right\nreturn:Long difference\nlines:\nLong difference=varf Dict.left.readLong(String score:Bool 1)\nLong other=varf Dict.right.readLong(String score:Bool 1)\nvarf Long.difference.minusEqual(var other)\nendcode',
            ],
            [
              'EchoNumber',
              'begincodeV2\nname:EchoNumber\nparams:Number number,String key\nlines:\nvarf Dict.result.insert(var key:var number)\nendcode',
            ],
          ],
          [
            [
              'arena.map_/1/vars.json',
              JSON.stringify([
                { name: 'result', type: 'Dict' },
                { name: 'clock', type: 'Datetime' },
              ]),
            ],
          ],
        )
      }),
    )
  }

  private static globalCase(
    name: string,
    prelude: string,
    entries: readonly (readonly [string, string, string, string])[],
  ): SdkValueCase {
    return {
      name,
      initialFiles: '{}',
      body: [
        prelude,
        ...entries.flatMap(
          ([key, type, expression]: readonly [
            string,
            string,
            string,
            string,
          ]): readonly string[] => [
            type + ' ' + key + '=' + expression,
            'varf Dict.result.insert(String ' + key + ':var ' + key + ')',
          ],
        ),
      ].join('\n'),
      expected:
        '{' +
        entries
          .map(
            ([key, _type, _expression, expected]: readonly [
              string,
              string,
              string,
              string,
            ]): string => key + ':' + expected,
          )
          .join(',') +
        '}',
    }
  }

  // jscpd:ignore-start — 独立输入与手算期望覆盖每个 SDK 注册方法及其重载。
  private static readonly globalCases: readonly SdkValueCase[] = [
    SdkValueSteps.globalCase('GlobalFloats', '', [
      ['abs', 'Float', 'fun float.abs(Float -4)', '4'],
      ['add', 'Float', 'fun float.add(Float 1:Float 2)', '3'],
      ['addThree', 'Float', 'fun float.add1(Float 1:Float 2:Float 3)', '6'],
      ['addFour', 'Float', 'fun float.add2(Float 1:Float 2:Float 3:Float 4)', '10'],
      ['addFive', 'Float', 'fun float.add3(Float 1:Float 2:Float 3:Float 4:Float 5)', '15'],
      ['precision', 'Float', 'fun float.add1(Float 16777216:Float 1:Float -16777216)', '0'],
      ['minus', 'Float', 'fun float.minus(Float 8:Float 2)', '6'],
      ['minusThree', 'Float', 'fun float.minus1(Float 8:Float 2:Float 1)', '5'],
      ['minusFour', 'Float', 'fun float.minus2(Float 8:Float 2:Float 1:Float 3)', '2'],
      ['multiply', 'Float', 'fun float.multiply(Float 3:Float 2)', '6'],
      ['multiplyThree', 'Float', 'fun float.multiply1(Float 3:Float 2:Float 4)', '24'],
      ['multiplyFour', 'Float', 'fun float.multiply2(Float 3:Float 2:Float 4:Float 5)', '120'],
      ['maximum', 'Float', 'fun float.max(Float -4:Float -2)', '-2'],
      ['maximumThree', 'Float', 'fun float.max1(Float -4:Float -2:Float 9)', '9'],
      ['maximumFour', 'Float', 'fun float.max2(Float -4:Float -2:Float 9:Float 11)', '11'],
      ['minimum', 'Float', 'fun float.min(Float -4:Float -2)', '-4'],
      ['minimumThree', 'Float', 'fun float.min1(Float -4:Float -2:Float -9)', '-9'],
      ['minimumFour', 'Float', 'fun float.min2(Float -4:Float -2:Float -9:Float -11)', '-11'],
      ['division', 'Float', 'fun float.division(Float 5:Float 2)', '2.5'],
      ['modulo', 'Float', 'fun float.mod(Float -5:Float 2)', '-1'],
      ['power', 'Float', 'fun float.pow(Float 2:Float 4)', '16'],
      ['root', 'Float', 'fun float.root(Float 16:Float 2)', '4'],
      ['log', 'Float', 'fun float.log(Float 8:Float 2)', '3'],
      ['clamp', 'Float', 'fun float.clamp(Float 7:Float 1:Float 3)', '3'],
      ['reversedClamp', 'Float', 'fun float.clamp(Float 2:Float 5:Float 1)', '5'],
      ['lerp', 'Float', 'fun float.lerp(Float 1:Float 3:Float 2)', '5'],
      ['smooth', 'Float', 'fun float.SmoothStep(Float 1:Float 3:Float 0.5)', '2'],
      ['smoothClamp', 'Float', 'fun float.SmoothStep(Float 1:Float 3:Float 2)', '3'],
      ['roundEven', 'Float', 'fun float.round(Float 2.5:Float 0)', '2'],
      ['roundOdd', 'Float', 'fun float.round(Float -3.5:Float 0)', '-4'],
      ['factorial', 'Float', 'fun float.factorial(Float 5.9)', '120'],
      ['gt', 'Bool', 'fun float.gt(Float 2:Float 1)', 'true'],
      ['gte', 'Bool', 'fun float.gte(Float 2:Float 2)', 'true'],
      ['lt', 'Bool', 'fun float.lt(Float 1:Float 2)', 'true'],
      ['lte', 'Bool', 'fun float.lte(Float 2:Float 2)', 'true'],
      ['range', 'Bool', 'fun float.inRange(Float 2:Float 1:Float 2)', 'true'],
      ['approximately', 'Bool', 'fun float.Approximately(Float 1:Float 1)', 'true'],
      ['unequal', 'Bool', 'fun float.notEqual(Float 1:Float 1.000001)', 'true'],
      ['acos', 'Float', 'fun float.triangle.acos(Float -1)', '180'],
      ['asin', 'Float', 'fun float.triangle.asin(Float 1)', '90'],
      ['atan', 'Float', 'fun float.triangle.atan(Float 1)', '45'],
      ['sin', 'Float', 'fun float.triangle.sin(Float 30)', '0.5'],
      ['cos', 'Float', 'fun float.triangle.cos(Float 60)', '0.5'],
      ['tan', 'Float', 'fun float.triangle.tan(Float 45)', '1'],
      ['tanh', 'Float', 'fun float.triangle.tanh(Float 0)', '0'],
      ['e', 'Float', 'fun float.e()', '2.7182817459106445'],
      ['pi', 'Float', 'fun float.pi()', '3.1415927410125732'],
    ]),
    SdkValueSteps.globalCase('GlobalLongs', '', [
      ['add', 'Long', 'fun long.add(Long 9007199254740993:Long 1)', '9007199254740994n'],
      ['addThree', 'Long', 'fun long.add1(Long 1:Long 2:Long 3)', '6n'],
      ['addFour', 'Long', 'fun long.add2(Long 1:Long 2:Long 3:Long 4)', '10n'],
      ['addFive', 'Long', 'fun long.add3(Long 1:Long 2:Long 3:Long 4:Long 5)', '15n'],
      ['wrap', 'Long', 'fun long.add(Long 9223372036854775807:Long 1)', '-9223372036854775808n'],
      ['minus', 'Long', 'fun long.minus(Long 8:Long 2)', '6n'],
      ['minusThree', 'Long', 'fun long.minus1(Long 8:Long 2:Long 1)', '5n'],
      ['minusFour', 'Long', 'fun long.minus2(Long 8:Long 2:Long 1:Long 3)', '2n'],
      ['multiply', 'Long', 'fun long.multiply(Long 3:Long 2)', '6n'],
      ['multiplyThree', 'Long', 'fun long.multiply1(Long 3:Long 2:Long 4)', '24n'],
      ['multiplyFour', 'Long', 'fun long.multiply2(Long 3:Long 2:Long 4:Long 5)', '120n'],
      [
        'maximum',
        'Long',
        'fun long.max(Long 9007199254740993:Long 9007199254740992)',
        '9007199254740993n',
      ],
      [
        'minimum',
        'Long',
        'fun long.min(Long 9007199254740993:Long 9007199254740992)',
        '9007199254740992n',
      ],
      ['abs', 'Long', 'fun long.abs(Long -4)', '4n'],
      ['clamp', 'Long', 'fun long.clamp(Long 2:Long 5:Long 1)', '1n'],
      ['modulo', 'Long', 'fun long.mod(Long -5:Long 2)', '-1n'],
      ['division', 'Float', 'fun long.division(Long 5:Long 2)', '2.5'],
      ['power', 'Long', 'fun long.pow(Long 2:Long 54)', '18014398509481984n'],
      ['negativePower', 'Long', 'fun long.pow(Long 2:Long -1)', '0n'],
      ['factorial', 'Long', 'fun long.factorial(Long 13)', '1932053504n'],
      ['lerp', 'Long', 'fun long.lerp(Long 1:Long 4:Float 0.5)', '2n'],
      ['rand', 'Long', 'fun long.rand(Long 4294967303:Long 4294967303)', '7n'],
      ['equal', 'Bool', 'fun long.equal(Long 9007199254740993:Long 9007199254740992)', 'false'],
      ['unequal', 'Bool', 'fun long.notEqual(Long 1:Long 2)', 'true'],
      ['gt', 'Bool', 'fun long.gt(Long 2:Long 1)', 'true'],
      ['gte', 'Bool', 'fun long.gte(Long 2:Long 2)', 'true'],
      ['lt', 'Bool', 'fun long.lt(Long 1:Long 2)', 'true'],
      ['lte', 'Bool', 'fun long.lte(Long 2:Long 2)', 'true'],
      ['range', 'Bool', 'fun long.inRange(Long 2:Long 1:Long 2)', 'true'],
      ['and', 'Long', 'fun long.BitAnd(Long 5:Long 3)', '1n'],
      ['or', 'Long', 'fun long.BitOr(Long 5:Long 3)', '7n'],
      ['xor', 'Long', 'fun long.BitXOr(Long 5:Long 3)', '6n'],
      ['not', 'Long', 'fun long.BitNot(Long 0)', '-1n'],
      ['left', 'Long', 'fun long.LeftShift(Long 1:Long 63)', '-9223372036854775808n'],
      ['right', 'Long', 'fun long.RightShift(Long -8:Long 65)', '-4n'],
    ]),
    SdkValueSteps.globalCase(
      'GlobalStrings',
      `Long number=fun create.long(Long 9007199254740993)
String a=fun create.string(String A)
String b=fun create.string(String B)
List items=fun create.list2(var a:var number)`,
      [
        ['add', 'String', 'fun string.add(var a:var number)', '"A9007199254740993"'],
        ['addThree', 'String', 'fun string.add1(var a:var b:var number)', '"AB9007199254740993"'],
        ['addFour', 'String', 'fun string.add2(var a:var b:var a:var b)', '"ABAB"'],
        ['addFive', 'String', 'fun string.add3(var a:var b:var a:var b:var a)', '"ABABA"'],
        [
          'format',
          'String',
          'fun string.Format1(String %1/%1:var number)',
          '"9007199254740993/9007199254740993"',
        ],
        ['formatTwo', 'String', 'fun string.Format2(String %2%1:var a:var b)', '"BA"'],
        [
          'formatThree',
          'String',
          'fun string.Format3(String %3%2%1:var a:var b:var number)',
          '"9007199254740993BA"',
        ],
        [
          'formatFour',
          'String',
          'fun string.Format4(String %4%3%2%1:var a:var b:var a:var b)',
          '"BABA"',
        ],
        [
          'formatFive',
          'String',
          'fun string.Format5(String %5%4%3%2%1:var a:var b:var a:var b:var a)',
          '"ABABA"',
        ],
        ['equal', 'Bool', 'fun string.equal(var a:var b)', 'false'],
        ['unequal', 'Bool', 'fun string.notEqual(var a:var b)', 'true'],
        ['join', 'String', 'fun string.join(var items:String |)', '"A|9007199254740993"'],
        ['md5', 'String', 'fun string.md5(String abc)', '"900150983cd24fb0d6963f7d28e17f72"'],
        [
          'color',
          'String',
          'fun string.AddColor(var a:Color 255,128,0,255)',
          '"<color=#FF8000>A</color>"',
        ],
      ],
    ),
    SdkValueSteps.globalCase(
      'GlobalVectors',
      `Vector3 x=fun creatVariable.Vector3(Float 1:Float 0:Float 0)
Vector3 y=fun creatVariable.Vector3(Float 0:Float 1:Float 0)
Vector3 z=fun creatVariable.Vector3(Float 0:Float 0:Float 1)
Vector3 diagonal=fun creatVariable.Vector3(Float 2:Float 4:Float 0)`,
      [
        ['add', 'Vector3', 'fun vector3.add(var x:var y)', '{type:"BeVector3",value:[1,1,0]}'],
        [
          'addThree',
          'Vector3',
          'fun vector3.add1(var x:var y:var z)',
          '{type:"BeVector3",value:[1,1,1]}',
        ],
        [
          'addFour',
          'Vector3',
          'fun vector3.add2(var x:var y:var z:var x)',
          '{type:"BeVector3",value:[2,1,1]}',
        ],
        [
          'addFive',
          'Vector3',
          'fun vector3.add3(var x:var y:var z:var x:var y)',
          '{type:"BeVector3",value:[2,2,1]}',
        ],
        ['minus', 'Vector3', 'fun vector3.minus(var x:var y)', '{type:"BeVector3",value:[1,-1,0]}'],
        [
          'minusThree',
          'Vector3',
          'fun vector3.minus1(var x:var y:var z)',
          '{type:"BeVector3",value:[1,-1,-1]}',
        ],
        [
          'multiply',
          'Vector3',
          'fun vector3.multilply(var x:Float 2)',
          '{type:"BeVector3",value:[2,0,0]}',
        ],
        [
          'multiplyThree',
          'Vector3',
          'fun vector3.multilply1(var x:Float 2:Float 3)',
          '{type:"BeVector3",value:[6,0,0]}',
        ],
        [
          'multiplyFour',
          'Vector3',
          'fun vector3.multilply2(var x:Float 2:Float 3:Float 4)',
          '{type:"BeVector3",value:[24,0,0]}',
        ],
        [
          'division',
          'Vector3',
          'fun vector3.division(var diagonal:Float 2)',
          '{type:"BeVector3",value:[1,2,0]}',
        ],
        [
          'divisionThree',
          'Vector3',
          'fun vector3.division1(var diagonal:Float 2:Float 2)',
          '{type:"BeVector3",value:[0.5,1,0]}',
        ],
        [
          'divideVector',
          'Vector3',
          'fun vector3.dividVec(var diagonal:var diagonal)',
          '{type:"BeVector3",value:[1,1,0]}',
        ],
        ['dot', 'Float', 'fun vector3.dot(var x:var y)', '0'],
        ['cross', 'Vector3', 'fun vector3.cross(var x:var y)', '{type:"BeVector3",value:[0,0,1]}'],
        ['equal', 'Bool', 'fun vector3.equal(var x:var x)', 'true'],
        ['unequal', 'Bool', 'fun vector3.notEqual(var x:var y)', 'true'],
        ['distance', 'Float', 'fun vector3.distance(var x:var x)', '0'],
        ['angle', 'Float', 'fun vector3.angle(var x:var y)', '90'],
        ['signedAngle', 'Float', 'fun vector3.signedAngle(var y:var x:var z)', '-90'],
        [
          'lerp',
          'Vector3',
          'fun vector3.lerp(var x:var y:Float 2)',
          '{type:"BeVector3",value:[-1,2,0]}',
        ],
        [
          'slerp',
          'Vector3',
          'fun vector3.slerp(var x:var x:Float 0.5)',
          '{type:"BeVector3",value:[1,0,0]}',
        ],
        [
          'rotate',
          'Vector3',
          'fun vector3.rotateAround(var x:var z:Float 0)',
          '{type:"BeVector3",value:[1,0,0]}',
        ],
        [
          'rotatePos',
          'Vector3',
          'fun vector3.rotateAroundPos(var diagonal:var x:var z:Float 0)',
          '{type:"BeVector3",value:[2,4,0]}',
        ],
        [
          'rotateTo',
          'Vector3',
          'fun vector3.rotateTo(var x:var y:Float 0)',
          '{type:"BeVector3",value:[1,0,0]}',
        ],
        [
          'reflect',
          'Vector3',
          'fun vector3.reflect(var x:var x)',
          '{type:"BeVector3",value:[-1,0,0]}',
        ],
        [
          'bezier',
          'Vector3',
          'fun vector3.bezier(var x:var y:var z:Float 0.5)',
          '{type:"BeVector3",value:[0.25,0.5,0.25]}',
        ],
      ],
    ),
  ]
  // jscpd:ignore-end

  private static readonly cases: readonly SdkValueCase[] = [
    ...SdkValueSteps.globalCases,
    {
      name: 'PlatformStrings',
      initialFiles: '{}',
      platform:
        ',translations:{hello:"你好"},dirtyWordResponses:{"A😀BC":\'{"1:2":true,"4:4":true}\'},expectedNotifications:[{type:"BeDict",value:{text:"你好",duration:3}}]',
      body: `String translated=fun string.translate(String hello)
String filtered=fun string.dirtyReplace(String A😀BC)
fun string.dirtyReplace(String A😀BC)
fun string.popNotify(var translated:Float 3)
varf Dict.result.insert(String translated:var translated)
varf Dict.result.insert(String filtered:var filtered)`,
      expected: '{translated:"你好",filtered:"A**B*"}',
    },
    {
      name: 'GlobalSdkValues',
      initialFiles: '{}',
      body: `Vector3 axis=fun creatVariable.Vector3(Float 0:Float 0:Float 1)
Vector3 point=fun creatVariable.Vector3(Float 2:Float 0:Float 0)
Vector3 pivot=fun creatVariable.Vector3(Float 1:Float 0:Float 0)
Vector3 rotated=fun vector3.rotateAroundPos(var point:var pivot:var axis:Float 90)
varf Vector3.point.setY(Float 5)
Float y=varf Vector3.point.y()
Float sine=fun float.triangle.sin(Float 30)
Long total=fun long.add1(Long 9007199254740993:Long 1:Long 2)
Float random=fun math.rand(Float 7:Float 7)
String ok=fun create.string(String ok)
String formatted=fun string.Format2(String %2/%1:var total:var ok)
varf Dict.result.insert(String rotated:var rotated)
varf Dict.result.insert(String y:var y)
varf Dict.result.insert(String sine:var sine)
varf Dict.result.insert(String random:var random)
varf Dict.result.insert(String formatted:var formatted)`,
      expected:
        '{rotated:{type:"BeVector3",value:[1,1,0]},y:5,sine:0.5,random:7,formatted:"ok/9007199254740996"}',
    },
    {
      name: 'NumberValues',
      initialFiles: '{}',
      body: `Long high=fun create.long(Long 9007199254740993)
Float fraction=fun create.float(Float 1.5)
act 54.this.EchoNumber(var high:String integer)
act 54.this.EchoNumber(var fraction:String decimal)`,
      expected: '{integer:9007199254740993n,decimal:1.5}',
    },
    {
      name: 'NumericBoundaries',
      initialFiles: '{}',
      body: `String text=fun create.string(String Infinity)
Float infinity=varf String.text.toFloat()
Long overflow=varf Float.infinity.toLong()
varf String.text.set(String NaN)
Float nan=varf String.text.toFloat()
Long invalid=varf Float.nan.toLong()
Float tie=fun create.float(Float 3.5)
Float rounded=varf Float.tie.round()
varf Float.tie.set(Float -1.5)
Float negative=varf Float.tie.round()
varf String.text.set(String 9223372036854775808)
Long failed=varf String.text.toLong()
varf Dict.result.insert(String overflow:var overflow)
varf Dict.result.insert(String invalid:var invalid)
varf Dict.result.insert(String rounded:var rounded)
varf Dict.result.insert(String negative:var negative)
varf Dict.result.insert(String failed:var failed)`,
      expected:
        '{overflow:-9223372036854775808n,invalid:-9223372036854775808n,rounded:4,negative:-2,failed:0n}',
    },
    {
      name: 'UnicodeValues',
      initialFiles: '{}',
      body: `String text=fun create.string(String ßᾀ)
String upper=varf String.text.ToUpper()
varf String.text.set(String ΟΣ)
String lower=varf String.text.ToLower()
varf String.text.set(String café)
Bool canonical=varf String.text.contain(String café:Bool 0)
varf String.text.set(String 字😀)
Float length=varf String.text.length()
String surrogate=varf String.text.getChar(Float 1)
Long code=varf String.surrogate.toAsc()
varf Dict.result.insert(String upper:var upper)
varf Dict.result.insert(String lower:var lower)
varf Dict.result.insert(String canonical:var canonical)
varf Dict.result.insert(String length:var length)
varf Dict.result.insert(String code:var code)`,
      expected: '{upper:"ßᾈ",lower:"οσ",canonical:true,length:3,code:55357n}',
    },
    {
      name: 'BinaryFixtures',
      initialFiles:
        '{"curve.bin":[3,122,105,112,20,29,0,0,0,120,156,19,100,100,96,76,150,99,98,64,5,13,14,12,12,13,246,12,12,12,14,48,17,0,47,25,2,86,0,0]}',
      body: `List items=fun create.list()
varf List.items.import(String EAMAGAEAAAAAACAAAQAAwD8GA+Wtlw==:Bool 0)
String encoded=varf List.items.export(Bool 0)
Dict data=fun create.dict()
varf Dict.data.import(String EQEAAWMeAgAAAAAAAAAAAAAAAAAAAIBAAACAPwAAAEAAAAAAAAAAAA==:Bool 0)
Dict loaded=fun create.dict()
varf Dict.loaded.fromFile(String curve.bin:Bool 0)
Curve fileCurve=varf Dict.loaded.readCurve(String c:Bool 1)
Float fromFile=varf Curve.fileCurve.evaluate(Float 0.5)
Curve curve=varf Dict.data.readCurve(String c:Bool 1)
Float interpolated=varf Curve.curve.evaluate(Float 0.5)
List texts=fun create.list1(var curve)
String displayed=varf List.texts.print()
varf Dict.result.insert(String items:var items)
varf Dict.result.insert(String encoded:var encoded)
varf Dict.result.insert(String interpolated:var interpolated)
varf Dict.result.insert(String fromFile:var fromFile)
varf Dict.result.insert(String displayed:var displayed)`,
      expected:
        '{items:{type:"BeList",value:[9007199254740993n,1.5,"字"]},encoded:"EAMAGAEAAAAAACAAAQAAwD8GA+Wtlw==",interpolated:1.5,fromFile:1.5,displayed:"0,0;1,2 "}',
    },
    {
      name: 'ContainerTextValues',
      initialFiles: '{}',
      body: `Dict data=fun create.dict()
varf Dict.data.fromHJson(String ${BescriptEscapes.encode('{number: 1.5, text: "字", flag: true, items: [1, 2]}')})
String text=varf Dict.data.toHJson()
Dict restored=fun create.dict()
varf Dict.restored.fromHJson(var text)
Float size=varf Dict.restored.compressBytes()
Bool sized=varf Float.size.inside(Float 1:Float 1000)
Long missing=varf Dict.restored.readLong(String absent:Bool 0)
String unknown=varf Dict.restored.types(String absent)
Dict alias=varf Dict.restored.ref()
Long value=fun create.long(Long 7)
varf Dict.alias.insert(String value:var value)
List floats=fun create.list()
varf List.floats.inserFloats(Float 0:String 3 1.5)
varf List.floats.add(var value)
List vectors=fun create.list()
varf List.vectors.insertVecs(Float 0:String 1,2,3 4,5,6)
String detail=varf Dict.restored.detail()
Bool detailed=varf String.detail.contain(String 元素:Bool 0)
List empty=fun create.list()
String printed=varf List.empty.print()
varf Dict.result.insert(String restored:var restored)
varf Dict.result.insert(String sized:var sized)
varf Dict.result.insert(String missing:var missing)
varf Dict.result.insert(String unknown:var unknown)
varf Dict.result.insert(String floats:var floats)
varf Dict.result.insert(String vectors:var vectors)
varf Dict.result.insert(String detailed:var detailed)
varf Dict.result.insert(String printed:var printed)`,
      expected:
        '{restored:{type:"BeDict",value:{number:1.5,text:"字",flag:true,items:{type:"BeList",value:[1,2]},value:7n}},sized:true,missing:0n,unknown:"",floats:{type:"BeList",value:[3,1.5,7n]},vectors:{type:"BeList",value:[{type:"BeVector3",value:[1,2,3]},{type:"BeVector3",value:[4,5,6]}]},detailed:true,printed:""}',
    },
    {
      name: 'FloatValues',
      initialFiles: '{}',
      body: `Float number=fun create.float(Float -2.5)
Float magnitude=varf Float.number.abs()
Float floor=varf Float.number.floor()
Float ceiling=varf Float.number.ceiling()
Float rounded=varf Float.number.round()
Long integer=varf Float.number.toLong()
Bool inside=varf Float.number.inside(Float -3:Float -2)
Bool inverted=varf Float.number.inside(Float -2:Float -3)
varf Float.number.set(Float 1)
varf Float.number.addEqual(Float 0.5)
varf Float.number.minusEqual(Float 0.25)
varf Dict.result.insert(String number:var number)
varf Dict.result.insert(String magnitude:var magnitude)
varf Dict.result.insert(String floor:var floor)
varf Dict.result.insert(String ceiling:var ceiling)
varf Dict.result.insert(String rounded:var rounded)
varf Dict.result.insert(String integer:var integer)
varf Dict.result.insert(String inside:var inside)
varf Dict.result.insert(String inverted:var inverted)`,
      expected:
        '{ number: 1.25, magnitude: 2.5, floor: -3, ceiling: -2, rounded: -2, integer: -2n, inside: true, inverted: false }',
    },
    {
      name: 'LongValues',
      initialFiles: '{}',
      body: `Long number=fun create.long(Long 9223372036854775807)
varf Long.number.addEqual(Long 1)
varf Dict.result.insert(String wrapped:var number)
varf Long.number.minusEqual(Long 1)
varf Dict.result.insert(String restored:var number)
varf Long.number.set(Long -2)
Long magnitude=varf Long.number.abs()
String binary=varf Long.number.toBinary()
Float small=varf Long.number.toFloat()
Long highBit=varf Long.magnitude.bitSwitch(Float 63:Bool 1)
Bool inside=varf Long.number.inside(Long -3:Long -1)
varf Dict.result.insert(String number:var number)
varf Dict.result.insert(String magnitude:var magnitude)
varf Dict.result.insert(String binary:var binary)
varf Dict.result.insert(String small:var small)
varf Dict.result.insert(String highBit:var highBit)
varf Dict.result.insert(String inside:var inside)`,
      expected:
        '{ wrapped: -9223372036854775808n, restored: 9223372036854775807n, number: -2n, magnitude: 2n, binary: "' +
        '1'.repeat(63) +
        '0", small: -2, highBit: -9223372036854775806n, inside: true }',
    },
    {
      name: 'StringValues',
      initialFiles: '{}',
      body: `String text=fun create.string(String Ab,字,Ab)
String lower=varf String.text.ToLower()
String upper=varf String.text.ToUpper()
Bool contains=varf String.text.contain(String ab:Bool 1)
Bool equal=varf String.text.equal(String Ab,字,Ab)
Float first=varf String.text.find(String Ab:Bool 0)
Float last=varf String.text.find(String Ab:Bool 1)
String character=varf String.text.getChar(Float 3.9)
String part=varf String.text.substring(Float 3.9:Float 1.9)
Float length=varf String.text.length()
List pieces=varf String.text.split(String ,)
String replaced=varf String.text.replace(String Ab:String $&)
Long code=varf String.part.toAsc()
varf String.text.set(String 9223372036854775807)
Long integer=varf String.text.toLong()
varf String.text.set(String 1.25e2)
Float decimal=varf String.text.toFloat()
varf String.text.set(String 12oops)
Float invalid=varf String.text.toFloat()
varf Dict.result.insert(String lower:var lower)
varf Dict.result.insert(String upper:var upper)
varf Dict.result.insert(String contains:var contains)
varf Dict.result.insert(String equal:var equal)
varf Dict.result.insert(String first:var first)
varf Dict.result.insert(String last:var last)
varf Dict.result.insert(String character:var character)
varf Dict.result.insert(String part:var part)
varf Dict.result.insert(String length:var length)
varf Dict.result.insert(String pieces:var pieces)
varf Dict.result.insert(String replaced:var replaced)
varf Dict.result.insert(String code:var code)
varf Dict.result.insert(String integer:var integer)
varf Dict.result.insert(String decimal:var decimal)
varf Dict.result.insert(String invalid:var invalid)`,
      expected:
        '{ lower: "ab,字,ab", upper: "AB,字,AB", contains: true, equal: true, first: 0, last: 5, character: "字", part: "字", length: 7, pieces: {type:"BeList",value:["Ab","字","Ab"]}, replaced: "$&,字,$&", code: 23383n, integer: 9223372036854775807n, decimal:125, invalid:0 }',
    },
    {
      name: 'DatetimeValues',
      initialFiles: '{}',
      body: `varf Datetime.clock.set(Float 2024:Float 2:Float 29:Float 23:Float 59:Float 59)
Datetime copied=varf Datetime.clock.copy()
Datetime moved=varf Datetime.clock.addSecInt(Long 1:Long 250)
Datetime added=varf Datetime.clock.addTime(Long 1:Long 0:Long 0:Long 1)
Datetime old=varf Datetime.clock.addSec(Float 1.5)
Float year=varf Datetime.clock.year()
Float month=varf Datetime.clock.month()
Float day=varf Datetime.clock.day()
Float hour=varf Datetime.clock.hour()
Float minute=varf Datetime.clock.min()
Float second=varf Datetime.clock.sec()
Float millisecond=varf Datetime.moved.Millisecond()
Datetime fraction=varf Datetime.moved.addSec(Float -0.0015)
Float roundedMilliseconds=varf Datetime.fraction.Millisecond()
Long days=varf Datetime.clock.daysInMonth()
Float delta=varf Datetime.clock.delta(var moved)
Float dayDelta=varf Datetime.clock.dayDelta(var added)
varf Datetime.clock.fromUnixTime(Long 2147483648)
Long unix=varf Datetime.clock.unixTime()
varf Dict.result.insert(String copied:var copied)
varf Dict.result.insert(String moved:var moved)
varf Dict.result.insert(String added:var added)
varf Dict.result.insert(String old:var old)
varf Dict.result.insert(String year:var year)
varf Dict.result.insert(String month:var month)
varf Dict.result.insert(String day:var day)
varf Dict.result.insert(String hour:var hour)
varf Dict.result.insert(String minute:var minute)
varf Dict.result.insert(String second:var second)
varf Dict.result.insert(String millisecond:var millisecond)
varf Dict.result.insert(String roundedMilliseconds:var roundedMilliseconds)
varf Dict.result.insert(String days:var days)
varf Dict.result.insert(String delta:var delta)
varf Dict.result.insert(String dayDelta:var dayDelta)
varf Dict.result.insert(String unix:var unix)`,
      expected:
        '{ copied:{type:"BeDatetime",value:"2024-02-29T23:59:59Z"}, moved:{type:"BeDatetime",value:"2024-03-01T00:00:00.250Z"}, added:{type:"BeDatetime",value:"2024-03-02T00:00:00Z"}, old:{type:"BeDatetime",value:"2024-03-01T00:00:00.500Z"}, year:2024,month:2,day:29,hour:23,minute:59,second:59,millisecond:250,roundedMilliseconds:248,days:29n,delta:1.25,dayDelta:1,unix:2147483648n }',
    },
    {
      name: 'CurveValues',
      initialFiles: '{}',
      body: `Curve curve=fun create.curve(Curve )
varf Curve.curve.setValue(Float -1:Float 2)
varf Curve.curve.setValue(Float 2:Float 6)
List points=varf Curve.curve.points()
Float before=varf Curve.curve.evaluate(Float -1)
Float after=varf Curve.curve.evaluate(Float 2)
varf Dict.result.insert(String copied:var curve)
varf Curve.curve.setValue(Float 0:Float 9)
Curve stored=varf Dict.result.readCurve(String copied:Bool 1)
Float independent=varf Curve.stored.evaluate(Float 0)
varf Dict.result.insert(String points:var points)
varf Dict.result.insert(String before:var before)
varf Dict.result.insert(String after:var after)
varf Dict.result.insert(String independent:var independent)`,
      expected:
        '{ copied:{type:"BeCurve",value:[{time:0,value:2},{time:1,value:6}]}, points:{type:"BeList",value:[{type:"BeVector3",value:[0,2,0]},{type:"BeVector3",value:[1,6,0]}]},before:2,after:6,independent:2 }',
    },
    {
      name: 'ContainerValues',
      initialFiles: '{}',
      body: `Long first=fun create.long(Long 9007199254740993)
Long second=fun create.long(Long 9007199254740992)
Long third=fun create.long(Long 9223372036854775807)
Long negative=fun create.long(Long -1)
Long five=fun create.long(Long 5)
Long eight=fun create.long(Long 8)
Long nine=fun create.long(Long 9)
Float three=fun create.float(Float 3)
Float one=fun create.float(Float 1)
List items=fun create.list3(var first:var second:var third)
varf List.items.sort(Bool 1)
String type=varf List.items.types(Float 0.9)
List cloned=varf List.items.clone()
varf List.cloned.remove(Float 0)
varf List.cloned.insert(Float 0.9:var negative)
varf List.cloned.swap(Float 0:Float 1.9)
varf List.cloned.reverse()
varf List.cloned.multipleRemove(Float 0:Float 1)
varf List.cloned.replace(Float 0:var five)
List inserted=fun create.list1(var eight)
varf List.cloned.insertList(Float 1:var inserted)
varf List.cloned.insertMulti(var nine:Float 1.5)
Float found=varf List.cloned.find(var nine)
List floats=fun create.list2(var three:var one)
Float maximum=varf List.floats.max()
Float minimum=varf List.floats.min()
String printed=varf List.floats.print()
String encoded=varf List.items.export(Bool 1)
List imported=fun create.list()
varf List.imported.import(var encoded:Bool 1)
varf List.imported.random()
varf List.imported.sort(Bool 1)
Dict nested=fun create.dict()
varf Dict.nested.insert(String list:var items)
Dict independent=varf Dict.nested.clone()
varf List.items.clear()
varf Dict.result.insert(String type:var type)
varf Dict.result.insert(String cloned:var cloned)
varf Dict.result.insert(String found:var found)
varf Dict.result.insert(String maximum:var maximum)
varf Dict.result.insert(String minimum:var minimum)
varf Dict.result.insert(String printed:var printed)
varf Dict.result.insert(String imported:var imported)
varf Dict.result.insert(String independent:var independent)`,
      expected:
        '{type:"Long",cloned:{type:"BeList",value:[5n,8n,9007199254740993n,9n,9n]},found:3,maximum:3,minimum:1,printed:"3 1 ",imported:{type:"BeList",value:[9007199254740992n,9007199254740993n,9223372036854775807n]},independent:{type:"BeDict",value:{list:{type:"BeList",value:[9007199254740992n,9007199254740993n,9223372036854775807n]}}}}',
    },
    {
      name: 'JsonValues',
      initialFiles: '{}',
      body: `Dict data=fun create.dict()
varf Dict.data.fromJson(String ${BescriptEscapes.encode('{"large":9223372036854775807,"decimal":1.5,"nested":[true,"字"]}')})
Float tenth=fun create.float(Float 0.1)
varf Dict.data.insert(String tenth:var tenth)
String infinity=fun create.string(String Infinity)
Float nonFinite=varf String.infinity.toFloat()
varf Dict.data.insert(String nonFinite:var nonFinite)
String json=varf Dict.data.Fun_toJson()
varf Dict.data.remove(String tenth)
varf Dict.data.remove(String nonFinite)
String type=varf Dict.data.types(String large)
List names=varf Dict.data.names()
Float count=varf Dict.data.count()
Bool contains=varf Dict.data.contains(String decimal)
String compressed=varf Dict.data.export(Bool 1)
Dict restored=fun create.dict()
varf Dict.restored.import(var compressed:Bool 1)
varf Dict.restored.toFile(String state.bin)
varf Dict.restored.clear()
varf Dict.restored.fromFile(String state.bin:Bool 0)
varf Dict.restored.remove(String decimal)
varf Dict.result.insert(String json:var json)
varf Dict.result.insert(String type:var type)
varf Dict.result.insert(String names:var names)
varf Dict.result.insert(String count:var count)
varf Dict.result.insert(String contains:var contains)
varf Dict.result.insert(String restored:var restored)`,
      expected: `{json:'{"large":9223372036854775807,"decimal":1.5,"nested":[true,"字"],"tenth":0.1,"nonFinite":0}',type:"Long",names:{type:"BeList",value:["large","decimal","nested"]},count:3,contains:true,restored:{type:"BeDict",value:{large:9223372036854775807n,nested:{type:"BeList",value:[true,"字"]}}}}`,
    },
    {
      name: 'CustomSort',
      initialFiles: '{}',
      body: `Dict first=fun create.dict()
Dict second=fun create.dict()
Long high=fun create.long(Long 9007199254740993)
Long low=fun create.long(Long 9007199254740992)
varf Dict.first.insert(String score:var high)
varf Dict.second.insert(String score:var low)
List items=fun create.list2(var first:var second)
varf List.items.sort2(Bool 1:String score)
Float found=varf List.items.find2(String score:var high)
varf List.items.reverse()
varf List.items.sortCustom(String Compare)
varf Dict.result.insert(String items:var items)
varf Dict.result.insert(String found:var found)`,
      expected:
        '{items:{type:"BeList",value:[{type:"BeDict",value:{score:9007199254740992n}},{type:"BeDict",value:{score:9007199254740993n}}]},found:1}',
    },
  ]

  // jscpd:ignore-start — 每项独立验证一种失败输入及其诊断。
  private static readonly failureCases: readonly SdkValueFailureCase[] = [
    {
      name: 'UnsupportedPerlinNoise',
      body: 'Float noise=fun float.perlinNoise(Float 1:Float 2)',
      diagnostic: 'G.float.perlinNoise',
    },
    {
      name: 'InvalidDate',
      body: 'varf Datetime.clock.set(Float 2023:Float 2:Float 29:Float 0:Float 0:Float 0)',
      diagnostic: '日期或时间无效',
    },
    {
      name: 'DateOverflow',
      body: 'varf Datetime.clock.set(Float 9999:Float 12:Float 31:Float 23:Float 59:Float 59)\nDatetime value=varf Datetime.clock.addSecInt(Long 1:Long -1000)',
      diagnostic: '超出有效范围',
    },
    {
      name: 'LongAbsOverflow',
      body: 'Long number=fun create.long(Long -9223372036854775808)\nLong value=varf Long.number.abs()',
      diagnostic: '绝对值溢出',
    },
    {
      name: 'BitIndexOverflow',
      body: 'Long number=fun create.long(Long 1)\nLong value=varf Long.number.bitSwitch(Float 64:Bool 1)',
      diagnostic: 'bit 序号超出范围',
    },
    {
      name: 'InvalidSubstring',
      body: 'String text=fun create.string(String abc)\nString value=varf String.text.substring(Float 1:Float 0)',
      diagnostic: '子串范围无效',
    },
    {
      name: 'EmptySplit',
      body: 'String text=fun create.string(String )\nList value=varf String.text.split(String ,)',
      diagnostic: '文字为空',
    },
    {
      name: 'MissingDictMember',
      body: 'Long value=varf Dict.result.readLong(String absent:Bool 1)',
      diagnostic: '没有该成员',
    },
    {
      name: 'ChangedDictMemberType',
      body: 'Long first=fun create.long(Long 1)\nFloat second=fun create.float(Float 2)\nvarf Dict.result.insert(String value:var first)\nvarf Dict.result.insert(String value:var second)',
      diagnostic: '类型不能改变',
    },
    {
      name: 'InvalidListIndex',
      body: 'List items=fun create.list()\nLong value=varf List.items.readLong(Float 0)',
      diagnostic: '下标超出范围',
    },
    {
      name: 'InvalidListText',
      body: 'List items=fun create.list()\nvarf List.items.inserFloats(Float 0:String 1  2)',
      diagnostic: '浮点文本无效',
    },
    {
      name: 'TruncatedBinary',
      body: 'List items=fun create.list()\nvarf List.items.import(String EA==:Bool 0)',
      diagnostic: '数据被截断',
    },
  ]
  // jscpd:ignore-end
}
