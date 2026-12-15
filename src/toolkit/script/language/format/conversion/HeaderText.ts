import { Option } from 'effect'
import { BescriptVocabulary } from '../vocabulary/Vocabulary.ts'
import type { ScriptHeader, ScriptParameter } from '../vocabulary/Vocabulary.ts'
import type { SourceField } from '../local_ast/SourceLayout.ts'

/** @anchor bescript-header-output */
export class HeaderText {
  private readonly parameters: readonly ScriptParameter[]
  public readonly lines: ReadonlyMap<string, string>

  /** @anchor bescript-header-output */
  public constructor(header: ScriptHeader) {
    this.parameters = header.parameters
    const parameterText: (parameter: ScriptParameter) => string = (
      parameter: ScriptParameter,
    ): string => parameter.typeName + ' ' + parameter.name
    const fields: Map<string, string> = new Map([['name', 'name:' + header.name]])
    if (Option.isSome(header.comment))
      fields.set('comment', 'comment:' + BescriptVocabulary.encode(header.comment.value))
    if (Option.isSome(header.guid)) fields.set('guid', 'guid:' + header.guid.value)
    if (Option.isSome(header.color)) {
      fields.set(
        'color',
        'color:' +
          [header.color.value.red, header.color.value.green, header.color.value.blue].join(','),
      )
    }
    if (header.parameters.length !== 0)
      fields.set('params', 'params:' + header.parameters.map(parameterText).join(','))
    if (Option.isSome(header.returnParameter))
      fields.set('return', 'return:' + parameterText(header.returnParameter.value))
    if (header.debug) fields.set('debug', 'debug:1')
    if (header.skip) fields.set('skip', 'skip:1')
    if (header.isPrivate) fields.set('private', 'private:1')
    this.lines = fields
  }

  /** @anchor bescript-header-output */
  public replacements(
    sourceFields: readonly SourceField[],
    begin: string,
  ): ReadonlyMap<string, string> {
    const values: Map<string, string> = new Map([['version', begin]])
    for (const field of sourceFields) values.set(field.key, this.value(field.key))
    this.parameters.forEach((parameter: ScriptParameter, index: number): void => {
      values.set('parameterType' + String(index), parameter.typeName)
      values.set('parameterName' + String(index), parameter.name)
    })
    return values
  }

  /** @anchor bescript-header-output */
  public value(key: string): string {
    const line: Option.Option<string> = Option.fromUndefinedOr(this.lines.get(key))
    if (Option.isSome(line)) return line.value
    if (key === 'params') return 'params:'
    return ''
  }
}
