import { sdk } from '../../sdk_registry/sdk.ts'
import { Failure } from '../../foundation/failures/Failure.ts'
import { AwaitMode, ConstantKind } from '../language/format/ts_conversion/ConversionBasis.ts'
import type { ConversionBasisData } from '../language/format/ts_conversion/ConversionBasis.ts'
import { TsViewNames } from '../language/format/ts_conversion/TsViewNames.ts'
import {
  CompressionTable,
  ConversionBasis,
  type PlatformEvent,
  type PlatformMethod,
  TypeStorage,
} from '../language/format/ts_conversion/ConversionBasis.ts'
import { VarTypeName, BescriptTypes } from '../language/format/vocabulary/Vocabulary.ts'
import { CallKind } from '../language/format/local_ast/LocalAst.ts'
import type { CallbackRule } from '../analysis/CallGraph.ts'
import type { LogicalCarrier } from '../../project/LogicalEntities.ts'
import { Equivalence, Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import {
  SdkTypeDeclarations,
  type CallableDeclaration,
  type SdkEnumerationDeclaration,
  type SdkSupportLookup,
  type SdkTypeDeclarationsEvent,
} from './SdkTypeDeclarations.ts'
import { CallbackTargetScope } from '../analysis/CallGraph.ts'
import { LogicalEntityKind } from '../../project/LogicalEntities.ts'

/** @anchor semantic-assembly-pending */
export interface SdkPlatformData {
  readonly types: ConversionBasisData['types']
  readonly methods: ConversionBasisData['methods']
  readonly events: readonly SdkPlatformEvent[]
  readonly enums: ConversionBasisData['enums']
  readonly collidable: ReadonlyMap<string, CollisionPolicy>
}

export enum CollisionPolicy {
  Never = 'never',
  MechUnbound = 'mech-unbound',
  Mech = 'mech',
  Unbound = 'unbound',
}

/** @anchor sdk-document-contract */
interface SdkPlatformEvent extends PlatformEvent {
  readonly deviceTypeId: number
}

/** @anchor sdk-document-contract */
export interface SemanticPlatformInput {
  readonly revision: string
  readonly declaration: Option.Option<string>
  readonly platform: SdkPlatformData
  readonly coreDeviceTypes: ReadonlyMap<LogicalCarrier['kind'], string>
  readonly callbackRules: readonly CallbackRule[]
  readonly actionOwners: ReadonlyMap<string, readonly string[]>
}

interface WorkspaceSdk {
  readonly platform: SdkPlatformData
  readonly callbackRules: readonly CallbackRule[]
}

interface SdkParameter {
  readonly name: string
  readonly alias: Option.Option<string>
  readonly type: VarTypeName
  readonly enumName: Option.Option<string>
  readonly callback: boolean
  readonly implicitString: boolean
}

enum SdkScope {
  InGameOnly = 'InGameOnly',
  EditorOnly = 'EditorOnly',
}

interface SdkMethod {
  readonly params: readonly SdkParameter[]
  readonly returns: Option.Option<VarTypeName>
  readonly async: Option.Option<AwaitMode>
  readonly mapAlias: Option.Option<string>
  readonly scope: Option.Option<SdkScope>
  readonly obsolete: boolean
  readonly notRecommended: boolean
  readonly summary: Option.Option<string>
  readonly remarks: Option.Option<string>
  readonly reason: Option.Option<string>
  readonly notes: Option.Option<string>
  readonly requires: readonly 'Collidable'[]
}

enum CompressionMode {
  Arity = 'arity',
  Result = 'result',
  Argument = 'argument',
  ResultArity = 'result-arity',
}

class CompressionFamily {
  declare private readonly nominal: never

  public constructor(
    public readonly original: string,
    public readonly projected: string,
    public readonly mode: CompressionMode,
    public readonly parameter: number,
  ) {}

  public static from(
    mode: CompressionMode,
    names: readonly string[],
    parameter: number = 1,
  ): readonly CompressionFamily[] {
    return names.map(
      (name: string): CompressionFamily => new CompressionFamily(name, name, mode, parameter),
    )
  }
}

interface SdkEvent {
  readonly params: readonly SdkParameter[]
  readonly tsName: Option.Option<string>
  readonly summary: Option.Option<string>
  readonly allow: Option.Option<readonly number[]>
  readonly exclude: Option.Option<readonly number[]>
}

interface SdkMethodOwner {
  readonly methods: ReadonlyMap<string, SdkMethod>
}

interface SdkEventOwner {
  readonly events: ReadonlyMap<string, SdkEvent>
}

interface SdkMethodGroups {
  readonly GlobalFunc: ReadonlyMap<string, SdkMethod>
  readonly VarFunc: ReadonlyMap<string, SdkMethodOwner>
  readonly DeviceAction: ReadonlyMap<string, SdkMethodOwner>
  readonly EditorFunc: ReadonlyMap<string, SdkMethodOwner>
}

interface SdkDocumentData {
  readonly formatVersion: 3
  readonly sourceRevision: string
  readonly methods: SdkMethodGroups
  readonly types: ReadonlyMap<string, SdkTypeDefinition>
  readonly events: ReadonlyMap<string, SdkEventOwner>
  readonly enums: ReadonlyMap<string, SdkEnumerationDeclaration>
  readonly deviceTypes: ReadonlyMap<string, readonly [string, ...string[]]>
}

interface SdkTypeDefinition {
  readonly storage: TypeStorage
  readonly bases: readonly VarTypeName[]
}

/** @anchor sdk-document-contract */
interface SdkParameterShape {
  readonly description: z.ZodOptional<z.ZodString>
  readonly enum: z.ZodOptional<z.ZodString>
  readonly callback: z.ZodOptional<z.ZodLiteral<true>>
  readonly implicitString: z.ZodOptional<z.ZodLiteral<true>>
}

interface SdkEnumLabelShape {
  readonly alias: z.ZodOptional<z.ZodString>
  readonly description: z.ZodOptional<z.ZodString>
}

interface ProjectSdkMethods {
  (
    source: ReadonlyMap<string, SdkMethod>,
    kind: CallKind,
    ownerType: Option.Option<string>,
    families: readonly CompressionFamily[],
    declarationOwner: Option.Option<string>,
  ): void
}

class CompressionFamilies {
  private constructor() {}

  private static readonly compression: ReadonlyMap<string, readonly CompressionFamily[]> = new Map([
    [
      'fun:',
      [
        ...CompressionFamily.from(CompressionMode.Arity, [
          'bool.and',
          'bool.or',
          'float.add',
          'float.minus',
          'float.max',
          'float.min',
          'float.multiply',
          'long.add',
          'long.minus',
          'long.multiply',
          'string.add',
          'string.Format',
          'TranslateEx',
          'vector3.add',
          'vector3.minus',
          'vector3.multilply',
          'vector3.division',
        ]),
        new CompressionFamily('create.list', 'create.listN', CompressionMode.Arity, 0),
        ...CompressionFamily.from(CompressionMode.Result, ['map.getCustom', 'readExcel2']),
        ...CompressionFamily.from(CompressionMode.Argument, ['map.setCustom', 'findExcel2']),
        ...CompressionFamily.from(CompressionMode.Argument, ['map.setPlayerShare'], 2),
      ],
    ],
    [
      'varf:Device',
      [
        ...CompressionFamily.from(CompressionMode.Arity, [
          'callFun',
          'laterCallFun',
          'netCallFun',
          'unReliableNetCallFun',
        ]),
        ...CompressionFamily.from(CompressionMode.ResultArity, ['callReturn']),
      ],
    ],
    [
      'varf:Mech',
      [
        ...CompressionFamily.from(CompressionMode.Arity, ['callFun']),
        ...CompressionFamily.from(CompressionMode.ResultArity, ['callReturn']),
        ...CompressionFamily.from(CompressionMode.Result, ['custom']),
        ...CompressionFamily.from(CompressionMode.Argument, ['setCustom']),
      ],
    ],
    [
      'varf:Player',
      [
        ...CompressionFamily.from(CompressionMode.Result, ['playerData']),
        ...CompressionFamily.from(CompressionMode.Argument, ['setPlayerData']),
      ],
    ],
    [
      'varf:UI',
      [
        ...CompressionFamily.from(CompressionMode.Result, ['custom']),
        ...CompressionFamily.from(CompressionMode.Argument, ['setCustom']),
      ],
    ],
    [
      'varf:UIButton',
      CompressionFamily.from(CompressionMode.Arity, [
        'PointDownCB',
        'PointUpCB',
        'PointerEnterCB',
        'PointerExitCB',
        'clickCB',
      ]),
    ],
    ['varf:Canvas', CompressionFamily.from(CompressionMode.Result, ['read'])],
    [
      'varf:List',
      [
        ...CompressionFamily.from(CompressionMode.Result, ['read']),
        ...CompressionFamily.from(CompressionMode.Arity, ['add']),
      ],
    ],
    ['varf:Dict', CompressionFamily.from(CompressionMode.Result, ['read'])],
    ['varf:Struct', CompressionFamily.from(CompressionMode.Result, ['get'])],
    [
      'varf:Bytes',
      [
        ...CompressionFamily.from(CompressionMode.Result, ['read']),
        ...CompressionFamily.from(CompressionMode.Argument, ['write'], 0),
      ],
    ],
    ['act:MechShooter', CompressionFamily.from(CompressionMode.Arity, ['generate', 'shootDir'])],
    [
      'act:Device',
      [
        ...CompressionFamily.from(CompressionMode.Arity, ['callMapFunc']),
        ...CompressionFamily.from(CompressionMode.ResultArity, ['callClientMapRet']),
      ],
    ],
  ])

  public static forScope(scope: string): readonly CompressionFamily[] {
    return Option.toArray(Option.fromUndefinedOr(CompressionFamilies.compression.get(scope))).flat()
  }
}

export class SdkDocument {
  private static readonly name: z.ZodString = z.string().min(1)
  private static readonly text: z.ZodString = z.string()
  private static readonly parameterDetails: z.ZodObject<Readonly<SdkParameterShape>> =
    z.strictObject({
      description: SdkDocument.text.optional(),
      enum: SdkDocument.name.optional(),
      callback: z.literal(true).optional(),
      implicitString: z.literal(true).optional(),
    })
  private static readonly enumLabel: z.ZodObject<Readonly<SdkEnumLabelShape>> = z.strictObject({
    alias: SdkDocument.name.optional(),
    description: SdkDocument.text.optional(),
  })
  private static readonly enumMember: z.ZodType<SdkEnumerationDeclaration['members'][number]> =
    z.union([
      SdkDocument.text.transform((name: string): SdkEnumerationDeclaration['members'][number] => ({
        name,
        description: Option.none(),
      })),
      z
        .tuple([SdkDocument.text, SdkDocument.enumLabel])
        .transform(
          ([name, details]: [
            string,
            z.output<typeof SdkDocument.enumLabel>,
          ]): SdkEnumerationDeclaration['members'][number] => ({
            name: Option.getOrElse(Option.fromUndefinedOr(details.alias), (): string => name),
            description: Option.fromUndefinedOr(details.description),
          }),
        ),
    ])
  private static readonly parameterFields: readonly [
    z.ZodString,
    typeof BescriptTypes.varType,
    z.ZodOptional<z.ZodNullable<z.ZodString>>,
    z.ZodOptional<typeof SdkDocument.parameterDetails>,
  ] = [
    SdkDocument.text,
    BescriptTypes.varType,
    SdkDocument.name.nullable().optional(),
    SdkDocument.parameterDetails.optional(),
  ]
  private static readonly parameter: z.ZodType<SdkParameter> = z
    .tuple(SdkDocument.parameterFields)
    .transform((row: z.output<z.ZodTuple<typeof SdkDocument.parameterFields>>): SdkParameter => ({
      name: row[0],
      alias: Option.fromNullishOr(row[2]),
      type: row[1],
      enumName: Option.fromUndefinedOr(row[3]?.enum),
      callback: row[3]?.callback === true,
      implicitString: row[3]?.implicitString === true,
    }))

  private static readonly method: z.ZodType<SdkMethod> = z.strictObject({
    params: z.array(SdkDocument.parameter).default([]),
    returns: BescriptTypes.varType.optional().transform(Option.fromUndefinedOr),
    async: z
      .enum({ Async: AwaitMode.Async, TsAsync: AwaitMode.TsAsync })
      .optional()
      .transform(Option.fromUndefinedOr),
    scope: z.enum(SdkScope).optional().transform(Option.fromUndefinedOr),
    obsolete: z.literal(true).optional().transform(Option.fromUndefinedOr).transform(Option.isSome),
    notRecommended: z
      .literal(true)
      .optional()
      .transform(Option.fromUndefinedOr)
      .transform(Option.isSome),
    requires: z.array(z.literal('Collidable')).default([]),
    mapAlias: SdkDocument.name.optional().transform(Option.fromUndefinedOr),
    summary: SdkDocument.text.optional().transform(Option.fromUndefinedOr),
    remarks: SdkDocument.text.optional().transform(Option.fromUndefinedOr),
    reason: SdkDocument.text.optional().transform(Option.fromUndefinedOr),
    notes: SdkDocument.text.optional().transform(Option.fromUndefinedOr),
  })
  private static readonly event: z.ZodType<SdkEvent> = z.strictObject({
    params: z.array(SdkDocument.parameter).default([]),
    tsName: SdkDocument.name.optional().transform(Option.fromUndefinedOr),
    allow: z.array(z.number().int().nonnegative()).optional().transform(Option.fromUndefinedOr),
    exclude: z.array(z.number().int().nonnegative()).optional().transform(Option.fromUndefinedOr),
    summary: SdkDocument.text.optional().transform(Option.fromUndefinedOr),
    remarks: SdkDocument.text.optional(),
    notes: SdkDocument.text.optional(),
  })
  private static readonly enumeration: z.ZodType<SdkEnumerationDeclaration> = z.strictObject({
    summary: SdkDocument.text.optional().transform(Option.fromUndefinedOr),
    members: z.array(SdkDocument.enumMember).default([]),
  })
  private static readonly methods: z.ZodType<ReadonlyMap<string, SdkMethod>> =
    SdkDocument.dictionary(SdkDocument.name, SdkDocument.method)
  private static readonly ownedMethods: z.ZodType<ReadonlyMap<string, SdkMethodOwner>> =
    SdkDocument.dictionary(
      SdkDocument.name,
      SdkDocument.methods.transform((methods: ReadonlyMap<string, SdkMethod>): SdkMethodOwner => ({
        methods,
      })),
    )
  private static readonly schema: z.ZodType<SdkDocumentData> = z.strictObject({
    formatVersion: z.literal(3),
    sourceRevision: SdkDocument.name,
    types: SdkDocument.dictionary(
      SdkDocument.name,
      z.strictObject({
        storage: z.enum(TypeStorage),
        bases: z.array(BescriptTypes.varType).default([]),
      }),
    ),
    methods: z.strictObject({
      GlobalFunc: SdkDocument.methods,
      VarFunc: SdkDocument.ownedMethods,
      DeviceAction: SdkDocument.ownedMethods,
      EditorFunc: SdkDocument.ownedMethods,
    }),
    events: SdkDocument.dictionary(
      SdkDocument.name,
      SdkDocument.dictionary(SdkDocument.name, SdkDocument.event).transform(
        (events: ReadonlyMap<string, SdkEvent>): SdkEventOwner => ({ events }),
      ),
    ),
    enums: SdkDocument.dictionary(SdkDocument.name, SdkDocument.enumeration),
    deviceTypes: SdkDocument.dictionary(
      z
        .string()
        .refine(
          (id: string): boolean =>
            Number.isSafeInteger(Number(id)) && Number(id) >= 0 && String(Number(id)) === id,
        ),
      z.tuple([SdkDocument.name], SdkDocument.name),
    ),
  })

  private constructor() {}

  private static dictionary<Value>(
    key: z.ZodString,
    value: z.ZodType<Value>,
  ): z.ZodType<ReadonlyMap<string, Value>> {
    return z
      .record(key, value)
      .transform(
        (record: Record<string, Value>): ReadonlyMap<string, Value> =>
          new Map(EffectRecord.toEntries(record)),
      )
  }

  /**
   * @anchor sdk-document-contract
   * @external-input-exempt SDK 支持读取外部注册表文档，入参在此处经完整 schema 解析。
   * @throws {Failure<"sdk-document", object>} SDK 文档缺少类型、枚举或继承关系不一致。
   * @throws {Failure<"conversion-basis", { label: string; }>} 平台名称映射重复。
   * @throws {Failure<"conversion-basis", { besName: string; }>} 平台参数映射必须是完整的双向排列。
   * @throws {Failure<"compression-table", { original: string; compressed: string; }>} SDK 调用映射不是双射。
   * @throws {import('../../foundation/failures/Failure.ts').QuillKitException} SDK 文档装配失败。
   */
  public static prepare(support: SdkSupportLookup, source: unknown = sdk): SemanticPlatformInput {
    const document: SdkDocumentData = SdkDocument.schema.parse(source)
    const actionParents: ReadonlyMap<string, Option.Option<string>> = SdkDocument.actionParents(
      document.deviceTypes,
    )
    const methods: PlatformMethod[] = []
    const declarations: Map<PlatformMethod, CallableDeclaration> = new Map()
    const collidable: Map<string, CollisionPolicy> = new Map()
    const events: SdkPlatformEvent[] = []
    const callbackRules: CallbackRule[] = []
    const coreDeviceTypes: Map<LogicalCarrier['kind'], string> = new Map()
    const definitions: ReadonlyMap<string, SdkTypeDefinition> = document.types
    const types: SdkPlatformData['types'] = BescriptTypes.varType.options.map(
      /**
       * @anchor sdk-document-contract
       * @throws {Failure<"sdk-document", { name: string; }>} SDK 缺少类型定义。
       */
      (name: VarTypeName): SdkPlatformData['types'][number] => {
        const definition: SdkTypeDefinition = Option.getOrElse(
          Option.fromUndefinedOr(definitions.get(name)),
          /**
           * @anchor sdk-document-contract
           * @throws {Failure<"sdk-document", { name: string; }>} SDK 缺少类型定义。
           */
          (): never => {
            throw new Failure('sdk-document', 'SDK 缺少类型定义: ' + name, { name })
          },
        )
        return { name, tsName: 'Be' + name, bases: definition.bases, storage: definition.storage }
      },
    )
    const groups: readonly (readonly [CallKind, ReadonlyMap<string, SdkMethodOwner>])[] = [
      [CallKind.VariableFunction, document.methods.VarFunc],
      [CallKind.DeviceFunction, document.methods.EditorFunc],
    ]
    /**
     * @anchor sdk-document-contract
     * @throws {Failure<"sdk-document", object>} SDK 回调参数或枚举引用无效。
     */
    const project: ProjectSdkMethods = (
      source: ReadonlyMap<string, SdkMethod>,
      kind: CallKind,
      ownerType: Option.Option<string>,
      families: readonly CompressionFamily[],
      declarationOwner: Option.Option<string>,
    ): void => {
      for (const [name, signature] of source) {
        const compression: Option.Option<CompressionFamily> = Option.fromUndefinedOr(
          families.find((family: CompressionFamily): boolean =>
            SdkDocument.matchesFamily(family, name, signature),
          ),
        )
        const method: PlatformMethod = SdkDocument.projectMethod(
          name,
          signature,
          kind,
          ownerType,
          document.enums,
          compression,
        )
        methods.push(method)
        declarations.set(method, {
          support: support(method, declarationOwner),
          owner: declarationOwner,
          parameters: signature.params,
          summary: signature.summary,
          notes: signature.notes,
          editorOnly: Option.contains(signature.scope, SdkScope.EditorOnly),
          obsolete: signature.obsolete,
          notRecommended: signature.notRecommended,
          reason: signature.reason,
          generic: Option.flatMap(
            compression,
            (family: CompressionFamily): CallableDeclaration['generic'] => {
              if (family.mode === CompressionMode.Arity) return Option.none()
              return Option.some({
                parameterIndex:
                  family.mode === CompressionMode.Argument
                    ? Option.some(family.parameter)
                    : Option.none(),
              })
            },
          ),
        })
        for (const [argumentIndex, parameter] of signature.params.entries()) {
          if (!parameter.callback) continue
          if (parameter.type !== VarTypeName.String)
            throw new Failure('sdk-document', 'SDK 回调参数必须为 String: ' + name, { name })
          callbackRules.push({
            kind,
            ownerType,
            methodName: name,
            argumentIndex,
            targetScope: CallbackTargetScope.Visible,
          })
        }
      }
    }
    project(
      document.methods.GlobalFunc,
      CallKind.Function,
      Option.none(),
      CompressionFamilies.forScope('fun:'),
      Option.none(),
    )
    for (const [kind, owners] of groups)
      for (const [owner, { methods: definitions }] of owners) {
        project(
          definitions,
          kind,
          Option.some(owner),
          CompressionFamilies.forScope(kind + ':' + owner),
          Option.none(),
        )
        if (kind === CallKind.VariableFunction && owner === 'UI')
          SdkDocument.projectUi(owners, definitions, types, project)
      }
    const actionOwners: ReadonlyMap<string, readonly string[]> = document.deviceTypes
    for (const [id, chain] of document.deviceTypes) {
      const owner: string = chain[0]
      if (owner === 'MapCoreDevice') coreDeviceTypes.set(LogicalEntityKind.Map, id)
      if (owner === 'CoreDevice') coreDeviceTypes.set(LogicalEntityKind.Mech, id)
      collidable.set(id, SdkDocument.collisionPolicy(owner))
      events.push(...SdkDocument.projectEvents(Number(id), chain, document.events))
    }
    for (const owner of new Set([...actionOwners.values()].flat()))
      for (const { methods: definitions } of Option.toArray(
        Option.fromUndefinedOr(document.methods.DeviceAction.get(owner)),
      ))
        project(
          definitions,
          CallKind.Action,
          Option.some(owner),
          CompressionFamilies.forScope('act:' + owner),
          Option.some(owner),
        )
    const platform: SdkPlatformData = {
      methods,
      events,
      types,
      enums: [...document.enums].map(
        ([name, item]: [string, SdkEnumerationDeclaration]): SdkPlatformData['enums'][number] => ({
          name,
          tsName: name,
          values: item.members.map(
            (
              member: SdkEnumerationDeclaration['members'][number],
              index: number,
            ): SdkPlatformData['enums'][number]['values'][number] => ({
              value: String(index),
              tsName: member.name,
            }),
          ),
        }),
      ),
      collidable,
    }
    const compression: CompressionTable = SdkDocument.validatePlatform(platform)
    return {
      revision: JSON.stringify([
        document.formatVersion,
        document.sourceRevision,
        Object.fromEntries(document.types),
      ]),
      declaration: Option.some(
        SdkTypeDeclarations.encode(
          platform,
          compression,
          events,
          document.deviceTypes,
          actionParents,
          declarations,
          [...document.events.values()].flatMap(
            ({ events: definitions }: SdkEventOwner): readonly SdkTypeDeclarationsEvent[] =>
              [...definitions].map(
                ([name, event]: [string, SdkEvent]): SdkTypeDeclarationsEvent => ({
                  name,
                  parameters: event.params,
                }),
              ),
          ),
          document.enums,
        ),
      ),
      platform,
      coreDeviceTypes,
      callbackRules,
      actionOwners,
    }
  }

  /**
   * @anchor sdk-document-contract
   * @throws {Failure<"sdk-document", object>} SDK 回调参数或枚举引用无效。
   */
  private static projectUi(
    owners: ReadonlyMap<string, SdkMethodOwner>,
    definitions: ReadonlyMap<string, SdkMethod>,
    types: SdkPlatformData['types'],
    project: ProjectSdkMethods,
  ): void {
    for (const type of types) {
      if (!type.bases.includes(VarTypeName.UI)) continue
      const own: Option.Option<ReadonlyMap<string, SdkMethod>> = Option.fromUndefinedOr(
        owners.get(type.name)?.methods,
      )
      const inherited: ReadonlyMap<string, SdkMethod> = new Map(
        [...definitions].filter(
          ([name]: [string, SdkMethod]): boolean =>
            !Option.exists(own, (methods: ReadonlyMap<string, SdkMethod>): boolean =>
              methods.has(name),
            ),
        ),
      )
      project(
        inherited,
        CallKind.VariableFunction,
        Option.some(type.name),
        CompressionFamilies.forScope('varf:UI'),
        Option.some('UI'),
      )
    }
  }

  /**
   * @anchor sdk-document-contract
   * @throws {Failure<"sdk-document", { id: string; }>} SDK 零件继承链有重复。
   * @throws {Failure<"sdk-document", { id: string; owner: string; }>} SDK 动作属主的父类不一致。
   */
  private static actionParents(
    deviceTypes: SdkDocumentData['deviceTypes'],
  ): ReadonlyMap<string, Option.Option<string>> {
    const parents: Map<string, Option.Option<string>> = new Map()
    const sameParent: Equivalence.Equivalence<Option.Option<string>> = Option.makeEquivalence(
      Equivalence.String,
    )
    for (const [id, chain] of deviceTypes) {
      if (new Set(chain).size !== chain.length)
        throw new Failure('sdk-document', 'SDK 零件继承链有重复: ' + id, { id })
      for (const [index, owner] of chain.entries()) {
        const parent: Option.Option<string> = Option.fromUndefinedOr(chain.at(index + 1))
        const prior: Option.Option<Option.Option<string>> = Option.fromUndefinedOr(
          parents.get(owner),
        )
        if (Option.isSome(prior) && !sameParent(prior.value, parent))
          throw new Failure('sdk-document', 'SDK 动作属主的父类不一致: ' + owner, {
            id,
            owner,
          })
        parents.set(owner, parent)
      }
    }
    return parents
  }

  private static collisionPolicy(owner: string): CollisionPolicy {
    if (
      [
        'BirthBuilding',
        'AreaBuilding',
        'StartBuilding',
        'ClientMapLogicDevice',
        'MapCoreDevice',
        'SLGLogicDevice',
      ].includes(owner)
    )
      return CollisionPolicy.Never
    if (owner === 'PosDevice' || owner === 'TriggerBuilding') return CollisionPolicy.MechUnbound
    if (owner === 'TextBuilding' || owner === 'NoColliderBuilding') return CollisionPolicy.Mech
    return CollisionPolicy.Unbound
  }

  /**
   * @anchor sdk-document-contract
   * @throws {Failure<"conversion-basis", { label: string; }>} 平台名称映射重复。
   * @throws {Failure<"conversion-basis", { besName: string; }>} 平台参数映射必须是完整的双向排列。
   * @throws {Failure<"compression-table", { original: string; compressed: string; }>} SDK 调用映射不是双射。
   */
  public static validatePlatform(platform: SdkPlatformData): CompressionTable {
    return ConversionBasis.validatePlatform(platform, (event: SdkPlatformEvent): string =>
      JSON.stringify([event.deviceTypeId, event.name]),
    )
  }

  private static projectEvents(
    deviceTypeId: number,
    chain: readonly string[],
    sources: ReadonlyMap<string, SdkEventOwner>,
  ): readonly SdkPlatformEvent[] {
    const events: Map<string, SdkPlatformEvent> = new Map()
    for (const owner of [...chain, 'FuncDevice'])
      for (const { events: definitions } of Option.toArray(
        Option.fromUndefinedOr(sources.get(owner)),
      ))
        for (const [name, event] of definitions) {
          const applies: boolean = Option.isSome(event.exclude)
            ? !event.exclude.value.includes(deviceTypeId)
            : Option.exists(event.allow, (ids: readonly number[]): boolean =>
                ids.includes(deviceTypeId),
              )
          if (!applies || events.has(name)) continue
          events.set(name, {
            name,
            registrationName: Option.getOrElse(event.tsName, (): string => name),
            summary: event.summary,
            deviceTypeId,
            parameters: event.params.map(
              (parameter: SdkParameter): PlatformEvent['parameters'][number] => ({
                name: parameter.name,
                typeName: parameter.type,
              }),
            ),
          })
        }
    return [...events.values()]
  }

  /**
   * @fallback 签名未登记技术映射名时，TS 调用使用原方法名。
   * @anchor sdk-document-contract
   * @throws {Failure<"sdk-document", { value: string; }>} SDK 参数引用未登记的枚举。
   */
  private static projectMethod(
    besName: string,
    source: SdkMethod,
    kind: CallKind,
    ownerType: Option.Option<string>,
    enums: SdkDocumentData['enums'],
    compression: Option.Option<CompressionFamily>,
  ): PlatformMethod {
    const name: string = Option.isSome(compression)
      ? compression.value.projected
      : Option.getOrElse(source.mapAlias, (): string => besName)
    const members: string[] = (kind === CallKind.Function ? name.split('.') : [name]).map(
      TsViewNames.encode,
    )
    const tsName: string = Option.getOrThrow(Option.fromUndefinedOr(members.pop()))
    const receiver: string =
      kind === CallKind.Function
        ? ['G', ...members].join('.')
        : kind === CallKind.Action
          ? 'Act'
          : 'Be' + Option.getOrThrow(ownerType)
    return {
      kind,
      ownerType,
      besName,
      tsName,
      receiver,
      typeArguments: Option.isSome(compression)
        ? SdkDocument.generic(compression.value, source)
        : [],
      parameters: source.params.map(
        /**
         * @anchor sdk-document-contract
         * @throws {Failure<"sdk-document", { value: string; }>} SDK 参数引用未登记的枚举。
         */
        (parameter: SdkParameter): PlatformMethod['parameters'][number] => {
          const valueType: VarTypeName = parameter.type
          const enumName: Option.Option<string> = Option.filter(
            parameter.enumName,
            (name: string): boolean => name !== '@FollowVarfOwner',
          )
          if (Option.isSome(enumName) && !enums.has(enumName.value))
            throw new Failure('sdk-document', 'SDK 参数引用未登记的枚举: ' + enumName.value, {
              value: enumName.value,
            })
          return {
            typeName: valueType,
            valueType,
            implicitString: parameter.implicitString,
            constant: Option.isSome(enumName)
              ? ConstantKind.Enum
              : valueType === VarTypeName.Canvas &&
                  kind === CallKind.Function &&
                  besName === 'create.canvas'
                ? ConstantKind.Canvas
                : BescriptTypes.valueParameterTypes.has(valueType) ||
                    (valueType === VarTypeName.Icon &&
                      kind === CallKind.Function &&
                      besName === 'create.icon')
                  ? ConstantKind.Value
                  : ConstantKind.Empty,
            enumName,
          }
        },
      ),
      argumentOrder: source.params.map((_parameter: SdkParameter, index: number): number => index),
      returnType: source.returns,
      awaitMode: Option.getOrElse(source.async, (): AwaitMode => AwaitMode.Sync),
      requiresCollision: source.requires.includes('Collidable'),
      advisory:
        source.obsolete || source.notRecommended
          ? Option.some(
              Option.getOrElse(source.reason, (): string =>
                source.obsolete ? '已作废' : '标记为不推荐使用',
              ),
            )
          : Option.none(),
    }
  }

  private static generic(family: CompressionFamily, source: SdkMethod): readonly VarTypeName[] {
    if (family.mode === CompressionMode.Arity) return []
    if (family.mode === CompressionMode.Argument)
      return Option.toArray(
        Option.map(
          Option.fromUndefinedOr(source.params[family.parameter]),
          (parameter: SdkParameter): VarTypeName => parameter.type,
        ),
      )
    return Option.toArray(source.returns)
  }

  private static matchesFamily(
    family: CompressionFamily,
    name: string,
    source: SdkMethod,
  ): boolean {
    if (!name.startsWith(family.original)) return false
    // 旧版 GlobalFuncDefinitions 将 Mesh 的存取另行注册，没有附上 map 自定义数据的压缩标记。
    if (name === 'map.getCustomMesh' || name === 'map.setCustomMesh') return false
    const suffix: string = name.slice(family.original.length)
    if (family.mode === CompressionMode.Arity)
      return suffix === '' || SdkDocument.numericSuffix(suffix)
    const generic: Option.Option<VarTypeName> = Option.fromUndefinedOr(
      SdkDocument.generic(family, source)[0],
    )
    if (Option.isNone(generic)) return false
    const type: string = generic.value
    const typeSuffix: string =
      family.original === 'callReturn' && type === 'List'
        ? 'Fun'
        : family.original === 'callClientMapRet'
          ? type + 'Func'
          : ['read', 'write'].includes(family.original) && type === 'Vector3' && suffix === 'Vector'
            ? 'Vector'
            : type
    if (family.mode === CompressionMode.ResultArity)
      return (
        suffix.startsWith(typeSuffix) && SdkDocument.numericSuffix(suffix.slice(typeSuffix.length))
      )
    return suffix === typeSuffix || suffix === '_' + typeSuffix
  }

  private static numericSuffix(value: string): boolean {
    return (
      Number.isSafeInteger(Number(value)) && Number(value) >= 0 && String(Number(value)) === value
    )
  }
}

export class SdkWorkspace {
  private constructor() {}

  public static select(sdk: SemanticPlatformInput, deviceTypes: ReadonlySet<string>): WorkspaceSdk {
    const methods: PlatformMethod[] = []
    const actions: Map<string, PlatformMethod[]> = Map.groupBy(
      sdk.platform.methods.filter((method: PlatformMethod): boolean => {
        if (method.kind === CallKind.Action) return true
        methods.push(method)
        return false
      }),
      (method: PlatformMethod): string => Option.getOrThrow(method.ownerType),
    )
    const rules: CallbackRule[] = sdk.callbackRules.filter(
      (rule: CallbackRule): boolean => rule.kind !== CallKind.Action,
    )
    const actionRules: Map<string, CallbackRule[]> = Map.groupBy(
      sdk.callbackRules.filter((rule: CallbackRule): boolean => rule.kind === CallKind.Action),
      (rule: CallbackRule): string => Option.getOrThrow(rule.ownerType),
    )
    for (const id of deviceTypes) {
      const inherited: Map<string, PlatformMethod> = new Map()
      for (const owner of Option.toArray(Option.fromUndefinedOr(sdk.actionOwners.get(id)))
        .flat()
        .toReversed())
        for (const method of Option.toArray(Option.fromUndefinedOr(actions.get(owner))).flat())
          inherited.set(method.besName, method)
      const ownerType: Option.Option<string> = Option.some(id)
      for (const method of inherited.values()) {
        methods.push({ ...method, ownerType })
        for (const rule of Option.toArray(
          Option.fromUndefinedOr(actionRules.get(Option.getOrThrow(method.ownerType))),
        ).flat())
          if (rule.methodName === method.besName) rules.push({ ...rule, ownerType })
      }
    }
    return { platform: { ...sdk.platform, methods }, callbackRules: rules }
  }
}
