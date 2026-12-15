import { Failure, WorkspaceFailure } from '@quillkit/host/failures'
import fs from 'node:fs'
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual, promisify } from 'node:util'
import { Option } from 'effect'
import { modify, applyEdits, parseTree } from 'jsonc-parser'
import type { ParseError } from 'jsonc-parser'
import { Document, parseDocument } from 'yaml'
import { parse, stringify, TomlDate, type TomlValue } from 'smol-toml'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'
import type { Element } from '@xmldom/xmldom'
import { z } from 'zod'
import { ConfigurationFormat } from '../host_client/SetupTargets.ts'
import type { ConfigurationField } from '../host_client/SetupTargets.ts'

/** @anchor frontend-configuration-editor */
export interface ConfigurationPlan {
  readonly fileFullPath: string
  readonly previous: Option.Option<string>
  readonly next: string
  readonly changed: boolean
}

/** @anchor frontend-configuration-editor */
export class ConfigurationFile {
  private constructor() {}

  /** @anchor frontend-configuration-editor */
  public static async read(fileFullPath: string): Promise<Option.Option<Buffer>> {
    try {
      return Option.some(await readFile(fileFullPath))
    } catch (error: unknown) {
      if (WorkspaceFailure.isMissingFile(error)) return Option.none()
      throw error
    }
  }

  /**
   * @anchor frontend-configuration-editor
   * @throws {Failure<string, object>} 待读取的配置已在生成计划后发生改变。
   */
  public static async apply(plan: ConfigurationPlan): Promise<boolean> {
    if (!plan.changed) return false
    const current: Option.Option<string> = Option.map(
      await ConfigurationFile.read(plan.fileFullPath),
      (bytes: Buffer): string => bytes.toString('utf8'),
    )
    if (
      !Option.makeEquivalence<string>((left: string, right: string): boolean => left === right)(
        current,
        plan.previous,
      )
    ) {
      throw new Failure('configuration-editor', '配置已改变，请重新读取', {})
    }
    const targetFullPath: string = Option.isSome(current)
      ? await realpath(plan.fileFullPath)
      : plan.fileFullPath
    const directoryFullPath: string = dirname(targetFullPath)
    await mkdir(directoryFullPath, { recursive: true })
    const stageFullPath: string = await mkdtemp(join(directoryFullPath, '.toolkit-write-'))
    try {
      // Host 跳过隐藏目录，Registry 只为带扩展名的文件分配 GUID。
      const stagedFullPath: string = join(stageFullPath, 'content')
      await writeFile(stagedFullPath, plan.next, { flag: 'wx', flush: true })
      if (Option.isSome(current)) await chmod(stagedFullPath, (await stat(targetFullPath)).mode)
      await promisify(fs.rename)(stagedFullPath, targetFullPath)
    } finally {
      await rm(stageFullPath, { recursive: true })
    }
    return true
  }
}

/** @anchor frontend-configuration-editor */
export class ConfigurationEditor {
  private static readonly tomlValue: z.ZodType<TomlValue> = z.lazy((): z.ZodType<TomlValue> =>
    z.union([
      z.string(),
      z.number(),
      z.bigint(),
      z.boolean(),
      z.instanceof(TomlDate),
      z.array(ConfigurationEditor.tomlValue),
      z.record(z.string(), ConfigurationEditor.tomlValue),
    ]),
  )

  private constructor() {}

  /**
   * @anchor frontend-configuration-editor
   * @fallback 缺少旧配置时以空文档生成首次配置。
   * @throws {Failure<string, object>} 配置格式或托管字段无效。
   */
  public static plan(
    fileFullPath: string,
    format: ConfigurationFormat,
    previous: Option.Option<string>,
    fields: readonly ConfigurationField[],
  ): ConfigurationPlan {
    const text: string = Option.getOrElse(previous, (): string => '')
    let next: string
    switch (format) {
      case ConfigurationFormat.Jsonc:
        next = ConfigurationEditor.jsonc(text, fields)
        break
      case ConfigurationFormat.Yaml:
      case ConfigurationFormat.Toml:
        next = ConfigurationEditor.structuredDocument(text, fields, format)
        break
      case ConfigurationFormat.Xml:
        next = ConfigurationEditor.xml(text, fields)
        break
      default:
        throw new Failure('configuration-editor', '不支持的配置格式', { format })
    }
    return { fileFullPath, previous, next, changed: text !== next }
  }

  /**
   * @anchor frontend-configuration-editor
   * @throws {Failure<string, object>} JSONC 配置不是有效对象。
   */
  private static jsonc(text: string, fields: readonly ConfigurationField[]): string {
    const errors: ParseError[] = []
    if (text !== '') {
      const tree: ReturnType<typeof parseTree> = parseTree(text, errors)
      if (errors.length > 0 || tree?.type !== 'object')
        throw new Failure('configuration-editor', 'JSONC 配置必须是有效对象', {})
    }
    let result: string = text
    for (const field of fields) {
      result = applyEdits(
        result,
        modify(result, [...field.segments], field.value, {
          formattingOptions: { insertSpaces: true, tabSize: 2 },
        }),
      )
    }
    return result
  }

  /**
   * @anchor frontend-configuration-editor
   * @throws {Failure<string, object>} YAML 配置解析失败。
   */
  private static structuredDocument(
    text: string,
    fields: readonly ConfigurationField[],
    format: ConfigurationFormat,
  ): string {
    const document: Document =
      format === ConfigurationFormat.Yaml ? parseDocument(text) : new Document(parse(text))
    if (document.errors.length > 0) {
      throw new Failure('configuration-editor', 'YAML 配置解析失败', {})
    }
    for (const field of fields) document.setIn([...field.segments], field.value)
    if (format === ConfigurationFormat.Yaml) return document.toString()
    const value: Record<string, TomlValue> = z
      .record(z.string(), ConfigurationEditor.tomlValue)
      .parse(document.toJS())
    const next: string = stringify(value)
    return isDeepStrictEqual(parse(text), parse(next)) ? text : next
  }

  /**
   * @anchor frontend-configuration-editor
   * @fallback 缺少路径节点时创建用户明确要求写入的新节点。
   * @throws {Failure<string, object>} XML 配置无效或托管字段不唯一。
   */
  private static xml(text: string, fields: readonly ConfigurationField[]): string {
    const parser: DOMParser = new DOMParser({
      /** @throws {Failure<string, object>} XML 解析器报告无效内容。 */
      onError: (level: string, message: string): never => {
        throw new Failure('configuration-editor', level + ': ' + message, { level, message })
      },
    })
    const document: ReturnType<DOMParser['parseFromString']> = parser.parseFromString(
      text,
      'application/xml',
    )
    for (const field of fields) {
      let element: Element = Option.getOrThrow(Option.fromNullishOr(document.documentElement))
      const [root, ...segments]: readonly string[] = field.segments
      if (element.tagName !== root)
        throw new Failure('configuration-editor', 'XML 管理字段根节点不匹配', {})
      for (const segment of segments) {
        element = ConfigurationEditor.xmlChild(document, element, segment)
      }
      element.textContent = z.string().parse(field.value)
    }
    return new XMLSerializer().serializeToString(document)
  }

  /**
   * @fallback 缺少路径节点时创建用户明确要求写入的新节点。
   * @throws {Failure<string, object>} 托管字段重复。
   */
  private static xmlChild(
    document: ReturnType<DOMParser['parseFromString']>,
    element: Element,
    segment: string,
  ): Element {
    const matches: Element[] = []
    for (let index: number = 0; index < element.children.length; index += 1) {
      const child: Option.Option<Element> = Option.fromNullishOr(element.children.item(index))
      if (Option.isSome(child) && child.value.tagName === segment) matches.push(child.value)
    }
    if (matches.length > 1) throw new Failure('configuration-editor', 'XML 管理字段必须唯一', {})
    const found: Option.Option<Element> = Option.fromNullishOr(matches[0])
    if (Option.isSome(found)) return found.value
    const created: Element = document.createElement(segment)
    element.appendChild(created)
    return created
  }
}
