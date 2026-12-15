import { TypeStorage } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { ScriptOrigin } from '../../../src/toolkit/project/LogicalEntities.ts'
import { CallKind } from '../../../src/toolkit/script/language/format/local_ast/LocalAst.ts'
import { ScriptGroupKind } from '../../../src/toolkit/script/language/format/device_context/ScriptList.ts'
import { Option } from 'effect'
import {
  AwaitMode,
  ConstantKind,
} from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import type { ConversionBasisData } from '../../../src/toolkit/script/language/format/ts_conversion/ConversionBasis.ts'
import { BescriptConverter } from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../src/toolkit/script/language/format/device_context/DeviceContext.ts'
import { VarTypeName } from '../../../src/toolkit/script/language/format/vocabulary/Vocabulary.ts'

/** @anchor bescript-ts-text */
export class TsViewBasisFixture {
  private constructor() {}

  /** @anchor bescript-ts-text */
  public static basis(): ConversionBasisData {
    return {
      identity: {
        deviceRelativePath: '机械/测试.mech_/0',
        id: '0',
        scope: 'mech',
        namespaceName: 'Mech_Test',
        className: 'Device_Test',
        baseClassName: 'DeviceType_54',
        collidable: false,
        internalCore: Option.none(),
      },
      targets: [],
      canvasReferences: [],
      imageSlices: [],
      types: [
        { name: VarTypeName.String, tsName: 'BeString', bases: [], storage: TypeStorage.Value },
        { name: VarTypeName.Bool, tsName: 'BeBool', bases: [], storage: TypeStorage.Value },
      ],
      methods: [
        {
          kind: CallKind.Function,
          ownerType: Option.none(),
          besName: 'echo',
          tsName: 'echo',
          receiver: 'G',
          typeArguments: [],
          parameters: [
            {
              typeName: 'String',
              valueType: VarTypeName.String,
              implicitString: false,
              constant: ConstantKind.Value,
              enumName: Option.none(),
            },
          ],
          argumentOrder: [0],
          returnType: Option.none(),
          awaitMode: AwaitMode.Sync,
          advisory: Option.none(),
          requiresCollision: false,
        },
        {
          kind: CallKind.Function,
          ownerType: Option.none(),
          besName: 'predicate',
          tsName: 'predicate',
          receiver: 'G',
          typeArguments: [],
          parameters: [],
          argumentOrder: [],
          returnType: Option.some(VarTypeName.Bool),
          awaitMode: AwaitMode.Sync,
          advisory: Option.none(),
          requiresCollision: false,
        },
      ],
      events: [],
      enums: [],
    }
  }
}

/** @anchor bescript-ts-text */
export class TsViewFixture {
  private constructor() {}

  /** @anchor bescript-ts-text */
  public static context(value: string): BescriptDeviceContext {
    return {
      metadata: {
        deviceType: 54,
        logicName: Option.none(),
        mechFileGuid: Option.none(),
        stickToBone: Option.none(),
      },
      globalVariables: [],
      scriptGroups: [
        {
          kind: ScriptGroupKind.Custom,
          eventName: Option.none(),
          entries: ['first', 'second'].map(
            /**
             * @throws {import('../../../src/toolkit/foundation/failures/Failure.ts').QuillKitException} BEScript 文件、正文或本地 AST 无效。
             */
            (name: string): DeviceFunction => ({
              binding: {
                origin: ScriptOrigin.Inline,
                name,
                guid: Option.none(),
                isPrivate: false,
                sourceRelativePath: '机械/测试.mech_/0/scripts/' + name + '.code',
              },
              ast: BescriptConverter.parse(
                '\nbegincodeV2\nname:' +
                  name +
                  '\nlines:\n12:fun echo(String ' +
                  (name === 'first' ? value : '固定') +
                  ')\n/*if{fun predicate()\n  fun echo(String 启用)\n/*}\n// 注释  \nendcode',
              ),
            }),
          ),
        },
      ],
    }
  }
}
