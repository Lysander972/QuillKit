import { Option } from 'effect'
import ts from 'typescript'

export interface GameTestValue {
  readonly type: string
  readonly payload: Option.Option<string>
}

export interface GameTestFileAssertion {
  readonly name: string
  readonly expected: string
  readonly actual: string
  readonly passed: boolean
}

export interface GameTestGlobalAssertion extends GameTestFileAssertion {
  readonly type: string
}

interface SignedLiteral {
  readonly expression: ts.Expression
  readonly negative: boolean
}

export class GameTestValues {
  public static readonly voidValue: GameTestValue = { type: 'void', payload: Option.none() }
  private static readonly scalarDefaults: ReadonlyMap<string, string> = new Map([
    // jscpd:ignore-start — 各 BeScript 标量类型的默认值由运行时合同分别规定。
    ['BeFloat', '0'],
    ['BeBool', 'false'],
    ['BeString', ''],
    ['BeLong', '0'],
    ['BeColor', '[0,0,0,0]'],
    ['BeDatetime', '0001-01-01T00:00:00.000Z'],
    // jscpd:ignore-end
  ])

  private constructor() {}

  public static defaultValue(type: string): GameTestValue {
    if (type === 'BeNumber') return new GameTestScalar('BeFloat', '0')
    if (type === 'BeVector3') return new GameTestVector3([0, 0, 0])
    if (type === 'BeBytes') return new GameTestBytes([])
    if (type === 'BeCurve') return new GameTestCurve([])
    return Option.match(Option.fromUndefinedOr(GameTestValues.scalarDefaults.get(type)), {
      onSome: (payload: string): GameTestValue => new GameTestScalar(type, payload),
      onNone: (): GameTestValue => ({ type, payload: Option.none() }),
    })
  }

  public static copyValue(value: GameTestValue): GameTestValue {
    if (value instanceof GameTestBytes) return value
    if (value instanceof GameTestCurve) return new GameTestCurve(value.points)
    if (value instanceof GameTestVector3) return new GameTestVector3([...value.values])
    return value instanceof GameTestScalar && GameTestValues.scalarDefaults.has(value.type)
      ? value.copy()
      : value
  }

  public static curveValue(expression: ts.Expression): Option.Option<GameTestCurve> {
    if (!ts.isArrayLiteralExpression(expression)) return Option.none()
    const curve: GameTestCurve = new GameTestCurve([])
    for (const item of expression.elements) {
      if (!ts.isObjectLiteralExpression(item) || item.properties.length !== 2) return Option.none()
      const entries: Map<string, number> = new Map()
      for (const property of item.properties) {
        if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name))
          return Option.none()
        const value: number = GameTestValues.numberLiteral(property.initializer)
        if (!Number.isFinite(value) || entries.has(property.name.text)) return Option.none()
        entries.set(property.name.text, value)
      }
      const time: Option.Option<number> = Option.fromUndefinedOr(entries.get('time'))
      const value: Option.Option<number> = Option.fromUndefinedOr(entries.get('value'))
      if (Option.isNone(time) || Option.isNone(value)) return Option.none()
      curve.setValue(Math.fround(time.value), Math.fround(value.value))
    }
    return Option.some(curve)
  }

  public static literal(type: string, expression: ts.Expression): Option.Option<GameTestValue> {
    if (type === 'BeAny') return GameTestValues.anyLiteral(expression)
    if (type === 'BeNumber')
      return GameTestValues.inferred(expression).pipe(
        Option.filter((value: GameTestValue): boolean =>
          GameTestValues.compatibleType(type, value.type),
        ),
      )
    if (type === 'BeBytes' || type === 'BeVector3')
      return GameTestValues.sequenceLiteral(type, expression)
    if (GameTestValues.scalarDefaults.has(type)) return GameTestValues.scalarValue(type, expression)
    if (expression.kind === ts.SyntaxKind.NullKeyword)
      return Option.some({ type, payload: Option.none() })
    if (!ts.isObjectLiteralExpression(expression) || expression.properties.length !== 1)
      return Option.none()
    const property: ts.ObjectLiteralElementLike = Option.getOrThrow(
      Option.fromUndefinedOr(expression.properties.at(0)),
    )
    if (
      !ts.isPropertyAssignment(property) ||
      !ts.isIdentifier(property.name) ||
      property.name.text !== 'ref' ||
      !ts.isStringLiteral(property.initializer) ||
      property.initializer.text.length === 0
    )
      return Option.none()
    return Option.some({ type, payload: Option.some(property.initializer.text) })
  }

  public static compatibleType(expected: string, actual: string): boolean {
    return (
      expected === 'BeAny' ||
      expected === actual ||
      (expected === 'BeNumber' && (actual === 'BeFloat' || actual === 'BeLong'))
    )
  }

  private static anyLiteral(expression: ts.Expression): Option.Option<GameTestValue> {
    return expression.kind === ts.SyntaxKind.NullKeyword
      ? Option.some(GameTestValues.defaultValue('BeAny'))
      : GameTestValues.inferred(expression)
  }

  private static sequenceLiteral(
    type: string,
    expression: ts.Expression,
  ): Option.Option<GameTestValue> {
    if (!ts.isArrayLiteralExpression(expression)) return Option.none()
    const values: number[] = expression.elements.map((item: ts.Expression): number =>
      GameTestValues.numberLiteral(item),
    )
    if (type === 'BeVector3')
      return values.length === 3 && values.every(Number.isFinite)
        ? Option.some(new GameTestVector3(values.map(Math.fround)))
        : Option.none()
    return values.every(
      (item: number): boolean => Number.isInteger(item) && item >= 0 && item <= 255,
    )
      ? Option.some(new GameTestBytes(values))
      : Option.none()
  }

  public static scalarValue(type: string, expression: ts.Expression): Option.Option<GameTestValue> {
    return Option.map(
      GameTestValues.scalar(type, expression),
      (payload: string): GameTestValue => new GameTestScalar(type, payload),
    )
  }

  public static format(this: void, value: GameTestValue): string {
    if (value instanceof GameTestBytes) return JSON.stringify(value.bytes)
    if (value instanceof GameTestVector3) return JSON.stringify(value.values)
    if (value instanceof GameTestCurve) return JSON.stringify(value.points)
    if (Option.isNone(value.payload)) return 'null'
    if (value.type === 'BeLong') return value.payload.value + 'n'
    if (value.type === 'BeString') return JSON.stringify(value.payload.value)
    return GameTestValues.scalarDefaults.has(value.type)
      ? value.payload.value
      : JSON.stringify({ ref: value.payload.value })
  }

  public static numberLiteral(expression: ts.Expression): number {
    const signed: SignedLiteral = GameTestValues.signedLiteral(expression)
    if (!ts.isNumericLiteral(signed.expression)) return Number.NaN
    const value: number = Number(signed.expression.text)
    return signed.negative ? -value : value
  }

  private static scalar(type: string, expression: ts.Expression): Option.Option<string> {
    switch (type) {
      case 'BeFloat': {
        const value: number = Math.fround(GameTestValues.numberLiteral(expression))
        return Number.isFinite(value) ? Option.some(String(value)) : Option.none()
      }
      case 'BeBool':
        if (expression.kind === ts.SyntaxKind.TrueKeyword) return Option.some('true')
        return expression.kind === ts.SyntaxKind.FalseKeyword ? Option.some('false') : Option.none()
      case 'BeString':
        return ts.isStringLiteral(expression) ? Option.some(expression.text) : Option.none()
      case 'BeLong':
        return GameTestValues.long(expression)
      case 'BeColor':
        return ts.isArrayLiteralExpression(expression)
          ? GameTestValues.colorBytes(expression.elements)
          : Option.none()
      case 'BeDatetime':
        if (!ts.isStringLiteral(expression)) return Option.none()
        return GameTestValues.dateLiteral(expression.text)
    }
    return Option.none()
  }

  public static colorBytes(expressions: readonly ts.Expression[]): Option.Option<string> {
    const bytes: number[] = expressions.map((expression: ts.Expression): number =>
      GameTestValues.numberLiteral(expression),
    )
    if (
      bytes.length !== 4 ||
      bytes.some((byte: number): boolean => !Number.isInteger(byte) || byte < 0 || byte > 255)
    )
      return Option.none()
    return Option.some(JSON.stringify(bytes.map((byte: number): number => Math.fround(byte / 255))))
  }

  private static dateLiteral(text: string): Option.Option<string> {
    const milliseconds: number = Date.parse(text)
    if (!Number.isFinite(milliseconds)) return Option.none()
    const iso: string = new Date(milliseconds).toISOString()
    return text === iso || text === iso.replace('.000Z', 'Z') ? Option.some(iso) : Option.none()
  }

  public static inferred(expression: ts.Expression): Option.Option<GameTestValue> {
    const node: ts.Expression = GameTestValues.signedLiteral(expression).expression
    if (ts.isNumericLiteral(node)) return GameTestValues.scalarValue('BeFloat', expression)
    if (ts.isBigIntLiteral(node)) return GameTestValues.scalarValue('BeLong', expression)
    if (ts.isStringLiteral(expression)) return GameTestValues.scalarValue('BeString', expression)
    return GameTestValues.scalarValue('BeBool', expression)
  }

  private static long(expression: ts.Expression): Option.Option<string> {
    const signed: SignedLiteral = GameTestValues.signedLiteral(expression)
    if (!ts.isBigIntLiteral(signed.expression)) return Option.none()
    const magnitude: bigint = BigInt(signed.expression.text.slice(0, -1))
    const value: bigint = signed.negative ? -magnitude : magnitude
    return BigInt.asIntN(64, value) === value ? Option.some(String(value)) : Option.none()
  }

  private static signedLiteral(expression: ts.Expression): SignedLiteral {
    if (ts.isPrefixUnaryExpression(expression) && expression.operator === ts.SyntaxKind.MinusToken)
      return { expression: expression.operand, negative: true }
    return { expression, negative: false }
  }
}

export class GameTestBytes implements GameTestValue {
  declare private readonly nominal: never
  private data: number[]
  private readPosition: number

  public constructor(bytes: ArrayLike<number>, offset: number = 0) {
    this.data = Array.from(bytes)
    this.readPosition = offset
  }

  public get bytes(): readonly number[] {
    return this.data
  }

  public get offset(): number {
    return this.readPosition
  }

  public replaceBytes(bytes: ArrayLike<number>): void {
    this.data = Array.from(bytes)
  }

  public appendBytes(bytes: Iterable<number>): void {
    for (const byte of bytes) this.data.push(byte)
  }

  public setReadPosition(offset: number): void {
    this.readPosition = offset
  }

  public advanceReadPosition(amount: number): void {
    this.readPosition += amount
  }

  public readonly type: string = 'BeBytes'
  public readonly payload: Option.Option<string> = Option.none()

  public copy(): GameTestBytes {
    return new GameTestBytes(this.bytes.slice(), this.offset)
  }
}

export class GameTestVector3 implements GameTestValue {
  declare private readonly nominal: never
  private readonly components: number[]

  public constructor(values: readonly number[]) {
    this.components = values.slice()
  }

  public get values(): readonly number[] {
    return this.components
  }

  public update(values: readonly number[]): void {
    this.components.splice(0, this.components.length, ...values)
  }

  public readonly type: string = 'BeVector3'
  public readonly payload: Option.Option<string> = Option.none()
}

export interface CurvePoint {
  readonly time: number
  readonly value: number
  readonly inTangent: number
  readonly outTangent: number
}

export class GameTestCurve implements GameTestValue {
  private readonly controlPoints: CurvePoint[]

  public constructor(points: readonly CurvePoint[]) {
    this.controlPoints = []
    for (const point of points) {
      const normalized: CurvePoint = {
        time: Math.fround(point.time > 0 ? Math.min(1, point.time) : 0),
        value: Math.fround(point.value),
        inTangent: Math.fround(point.inTangent),
        outTangent: Math.fround(point.outTangent),
      }
      const index: number = this.indexOfTime(normalized.time)
      if (index < 0) this.controlPoints.push(normalized)
      else this.controlPoints[index] = normalized
    }
    this.controlPoints.sort((left: CurvePoint, right: CurvePoint): number => left.time - right.time)
  }

  public get points(): readonly CurvePoint[] {
    return this.controlPoints
  }

  public setValue(time: number, value: number): void {
    const normalizedTime: number = time > 0 ? Math.min(1, time) : 0
    const index: number = this.indexOfTime(normalizedTime)
    if (index >= 0) {
      const point: CurvePoint = Option.getOrThrow(Option.fromUndefinedOr(this.controlPoints[index]))
      this.controlPoints[index] = {
        ...point,
        time: Math.fround(normalizedTime),
        value: Math.fround(value),
      }
      return
    }
    const point: CurvePoint = {
      time: Math.fround(normalizedTime),
      value: Math.fround(value),
      inTangent: 0,
      outTangent: 0,
    }
    this.controlPoints.push(point)
    this.controlPoints.sort((left: CurvePoint, right: CurvePoint): number => left.time - right.time)
    const inserted: number = this.controlPoints.indexOf(point)
    const previous: Option.Option<CurvePoint> = Option.fromUndefinedOr(
      this.controlPoints[inserted - 1],
    )
    const next: Option.Option<CurvePoint> = Option.fromUndefinedOr(this.controlPoints[inserted + 1])
    const slopes: number[] = []
    if (Option.isSome(previous))
      slopes.push(
        Math.fround((point.value - previous.value.value) / (point.time - previous.value.time)),
      )
    if (Option.isSome(next))
      slopes.push(Math.fround((next.value.value - point.value) / (next.value.time - point.time)))
    const tangent: number =
      slopes.length === 0
        ? 0
        : Math.fround(
            slopes.reduce((sum: number, slope: number): number => sum + slope, 0) / slopes.length,
          )
    this.controlPoints[inserted] = { ...point, inTangent: tangent, outTangent: tangent }
  }

  private indexOfTime(time: number): number {
    return this.controlPoints.findIndex(
      (item: CurvePoint): boolean =>
        Math.abs(item.time - time) <
        Math.max(
          0.000001 * Math.max(Math.abs(item.time), Math.abs(time)),
          8 * 1.401298464324817e-45,
        ),
    )
  }

  public evaluate(inputTime: number): number {
    const time: number = inputTime > 0 ? Math.min(1, inputTime) : 0
    const first: Option.Option<CurvePoint> = Option.fromUndefinedOr(this.controlPoints[0])
    if (Option.isNone(first)) return 0
    const last: CurvePoint = Option.getOrThrow(
      Option.fromUndefinedOr(this.controlPoints[this.controlPoints.length - 1]),
    )
    if (time <= first.value.time) return first.value.value
    if (time >= last.time) return last.value
    for (let index: number = 1; index < this.controlPoints.length; index += 1) {
      const right: CurvePoint = Option.getOrThrow(Option.fromUndefinedOr(this.controlPoints[index]))
      const left: CurvePoint = Option.getOrThrow(
        Option.fromUndefinedOr(this.controlPoints[index - 1]),
      )
      if (time <= right.time) {
        if (!Number.isFinite(left.outTangent) || !Number.isFinite(right.inTangent))
          return left.value
        const duration: number = right.time - left.time
        const rate: number = (time - left.time) / duration
        const rateSquared: number = rate * rate
        const rateCubed: number = rateSquared * rate
        const startWeight: number = 2 * rateCubed - 3 * rateSquared + 1
        const startTangentWeight: number = rateCubed - 2 * rateSquared + rate
        const endWeight: number = -2 * rateCubed + 3 * rateSquared
        const endTangentWeight: number = rateCubed - rateSquared
        return Math.fround(
          startWeight * left.value +
            startTangentWeight * duration * left.outTangent +
            endWeight * right.value +
            endTangentWeight * duration * right.inTangent,
        )
      }
    }
    return last.value
  }

  public readonly type: string = 'BeCurve'
  public readonly payload: Option.Option<string> = Option.none()
}

export class GameTestScalar implements GameTestValue {
  private payloadText: string

  public constructor(
    public readonly type: string,
    data: string,
  ) {
    this.payloadText = data
  }

  public get data(): string {
    return this.payloadText
  }

  public update(data: string): void {
    this.payloadText = data
  }

  public get payload(): Option.Option<string> {
    return Option.some(this.data)
  }

  public copy(): GameTestScalar {
    return new GameTestScalar(this.type, this.data)
  }
}
