import type {} from '../../../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { posix, type ParsedPath } from 'node:path'
import { ConversionBasis } from '../../../../../script/language/format/ts_conversion/ConversionBasis.ts'
import { TsViewNames } from '../../../../../script/language/format/ts_conversion/TsViewNames.ts'
import { TsViewStrings } from '../../../../../script/language/format/ts_conversion/TsViewStrings.ts'
import {
  LogicalCarrier,
  type EntityReadBaseline,
  type LogicalEntityKind,
} from '../../../../../project/LogicalEntities.ts'
import type {
  ScriptParameter,
  VarTypeName,
} from '../../../../../script/language/format/vocabulary/Vocabulary.ts'
import type { ScriptEntity } from '../../../../state/entities/formats/ScriptEntity.ts'
import type { EntitySemanticSnapshot } from '../../../../state/entities/sources/EntityReadBaseline.ts'
import {
  SemanticAssembly,
  type ResolvedSemanticDevice,
} from '../../../../../script/semantic/SemanticAssembly.ts'
import {
  ReferenceViewEntity,
  RepositoryViewEntity,
} from '../../../../state/entities/formats/ToolkitEntity.ts'
import { DerivedViewPaths } from '../../../../../project/DerivedViewPaths.ts'

interface RepositoryDirectory {
  readonly directories: Map<string, RepositoryDirectory>
  readonly scripts: Map<string, readonly [string, ScriptEntity]>
}

interface LogicNamespace {
  readonly children: Map<string, LogicNamespace>
  readonly declarations: (readonly [string, ...string[]])[]
  carrierKind: Option.Option<LogicalEntityKind>
}

/** @anchor workspace-script-references */
export class ScriptReferences {
  private constructor() {}

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static repository(
    scripts: ReadonlyMap<string, ScriptEntity>,
    references: readonly string[],
  ): RepositoryViewEntity {
    const sourceLines: Map<string, number> = new Map()
    const guids: string[] = []
    const lines: string[] = [
      ...ScriptReferences.directives(references),
      '/**',
      ' * CodeRepo.ts（临时视图）',
      ' * - 每个方法对应工程中非地图/机械目录下的一个 .code 脚本文件',
      ` * - 若脚本包含内联 canvas，则其预览图按源码出现顺序命名为 ${DerivedViewPaths.viewsRelativePath}/.../{脚本名}_inline_{N}.png`,
      ' * - 方法体内为原版 BeScript 命令行（以 `//|` 记录），不做 TS 语义转换',
      ' * - 写回时仅替换源文件的命令区块（lines: ... endcode 之间）',
      ' * - 此文件内容固定，如需修改需要使用 MCP 提供的 refactor 工具',
      ' */',
    ]
    const root: RepositoryDirectory = { directories: new Map(), scripts: new Map() }
    for (const [guid, script] of scripts) {
      const { dir, name }: ParsedPath = posix.parse(script.sourceRelativePath)
      let parent: RepositoryDirectory = root
      for (const segment of dir.split('/').filter(Boolean)) {
        if (!parent.directories.has(segment))
          parent.directories.set(segment, { directories: new Map(), scripts: new Map() })
        parent = Option.getOrThrow(Option.fromUndefinedOr(parent.directories.get(segment)))
      }
      parent.scripts.set(name, [guid, script])
    }
    const emit: (
      directory: RepositoryDirectory,
      namespace: string,
      depth: number,
      exported: boolean,
    ) => void =
      /**
       * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<"ts-view-names", {}>} 命名空间或脚本名冲突。
       */
      (
        directory: RepositoryDirectory,
        namespace: string,
        depth: number,
        exported: boolean,
      ): void => {
        const indent: string = '  '.repeat(depth)
        const memberIndent: string = indent + '  '
        const names: TsViewNames = new TsViewNames()
        lines.push(indent + (exported ? 'export ' : '') + 'namespace ' + namespace + ' {')
        for (const name of [...directory.directories.keys()].sort()) {
          const child: RepositoryDirectory = Option.getOrThrow(
            Option.fromUndefinedOr(directory.directories.get(name)),
          )
          emit(child, names.unique(name), depth + 1, true)
        }
        for (const name of [...directory.scripts.keys()].sort()) {
          const [guid, script]: readonly [string, ScriptEntity] = Option.getOrThrow(
            Option.fromUndefinedOr(directory.scripts.get(name)),
          )
          const sourceRelativePath: string = script.sourceRelativePath
          lines.push(
            memberIndent + '/**',
            memberIndent + ' * sourcePath: ' + sourceRelativePath,
            memberIndent + ' */',
          )
          sourceLines.set(sourceRelativePath, lines.length)
          lines.push(memberIndent + 'export function ' + names.unique(name) + '(): void {')
          const source: Option.Option.Value<ScriptEntity['ast']['source']> = Option.getOrThrow(
            script.ast.source,
          )
          for (const entry of [...source.nodes].sort(
            (first: (typeof source.nodes)[number], second: (typeof source.nodes)[number]): number =>
              first.id - second.id,
          )) {
            lines.push(memberIndent + '  //|' + entry.command + entry.suffix.slice(0, -1))
          }
          lines.push(memberIndent + '  return;', memberIndent + '}')
          const compact: string = guid.replaceAll('-', '')
          guids.push(
            'declare const guid_' +
              compact +
              ': BrandedRepo<' +
              TsViewStrings.quote(compact) +
              '>;',
          )
        }
        lines.push(indent + '}')
      }
    emit(root, 'CodeRepo', 0, false)
    return new RepositoryViewEntity(
      {
        files: [...scripts.values()].flatMap(
          (script: ScriptEntity): EntityReadBaseline['files'] => script.baseline.files,
        ),
        directories: [],
        fixedInputs: [],
      },
      [...lines, ...guids].join('\n'),
      sourceLines,
    )
  }

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public static logic(
    snapshot: EntitySemanticSnapshot,
    references: readonly string[],
  ): ReferenceViewEntity {
    const root: LogicNamespace = {
      children: new Map(),
      declarations: [],
      carrierKind: Option.none(),
    }
    const lines: string[] = [
      ...ScriptReferences.directives(references),
      '/**',
      ' * 全工程自定义逻辑声明（只读索引，禁止手动修改）',
      ' * 此文件呈现的是经 BeScript/BeScriptAsync 转换后的最终对外签名：',
      ' *   同步无返回值 → void',
      ' *   同步有返回值 → T',
      ' *   异步无返回值 → FireAndForget（调用方无需 await）',
      ' *   异步有返回值 → Promise<T>（调用方必须 await）',
      ' *   只有异步有返回值才会阻塞调用方(即与调用方是否接收无关)',
      ' */',
    ]
    for (const entity of snapshot.entities.entities) {
      if (!(entity instanceof LogicalCarrier)) continue
      const name: string = SemanticAssembly.pathName(entity.primaryRelativePath)
      ScriptReferences.logicScope(root, name.split('.')).carrierKind = Option.some(entity.kind)
    }
    for (const device of snapshot.devices) {
      const { identity }: ResolvedSemanticDevice['conversionBasis'] = device.conversionBasis
      const basis: ConversionBasis = ConversionBasis.create(device.conversionBasis)
      const declaration: [string, ...string[]] = [
        'interface ' +
          identity.className +
          ' extends ' +
          identity.baseClassName +
          (identity.collidable ? ', ICollidable' : '') +
          ' {',
        '  readonly __concreteBrand: true;',
      ]
      for (const method of device.referenceTarget.methods) {
        if (method.isPrivate) continue
        declaration.push(
          '  ' +
            method.tsName +
            ScriptReferences.signature(
              basis,
              method.parameters,
              method.returnType,
              method.asynchronous,
            ),
        )
      }
      declaration.push('}')
      ScriptReferences.logicScope(root, identity.namespaceName.split('.')).declarations.push(
        declaration,
      )
    }
    for (const { name, sourceRelativePath } of SemanticAssembly.canvasReferences(
      snapshot.entities,
    )) {
      const parts: string[] = name.split('.')
      const symbol: string = Option.getOrThrow(Option.fromUndefinedOr(parts.pop()))
      const targetRelativePath: string = posix.relative(
        posix.dirname(ReferenceViewEntity.logicRelativePath),
        DerivedViewPaths.forCanvas(sourceRelativePath),
      )
      ScriptReferences.logicScope(root, parts).declarations.push([
        'const ' +
          symbol +
          ': typeof import(' +
          TsViewStrings.quote(targetRelativePath) +
          ').default;',
      ])
    }
    return new ReferenceViewEntity(
      ReferenceViewEntity.logicRelativePath,
      snapshot.baseline,
      [...lines, ...ScriptReferences.emitLogicScope(root, '')].join('\n'),
    )
  }

  private static logicScope(root: LogicNamespace, parts: readonly string[]): LogicNamespace {
    let scope: LogicNamespace = root
    for (const part of parts) {
      if (!scope.children.has(part))
        scope.children.set(part, {
          children: new Map(),
          declarations: [],
          carrierKind: Option.none(),
        })
      scope = Option.getOrThrow(Option.fromUndefinedOr(scope.children.get(part)))
    }
    return scope
  }

  private static emitLogicScope(
    scope: LogicNamespace,
    indent: string,
    lines: string[] = [],
  ): readonly string[] {
    const prefix: string = indent.length === 0 ? 'declare ' : indent + 'export '
    if (Option.isSome(scope.carrierKind))
      lines.push(prefix + 'type Kind = ' + TsViewStrings.quote(scope.carrierKind.value) + ';')
    for (const name of [...scope.children.keys()].sort()) {
      lines.push(prefix + 'namespace ' + name + ' {')
      ScriptReferences.emitLogicScope(
        Option.getOrThrow(Option.fromUndefinedOr(scope.children.get(name))),
        indent + '  ',
        lines,
      )
      lines.push(indent + '}')
    }
    for (const [head, ...body] of scope.declarations.toSorted(
      (left: readonly [string, ...string[]], right: readonly [string, ...string[]]): number =>
        left[0].localeCompare(right[0], 'en'),
    )) {
      lines.push(prefix + head)
      for (const line of body) lines.push(indent + line)
    }
    return lines
  }

  private static directives(references: readonly string[]): readonly string[] {
    return references.map(
      (relativePath: string): string => '/// <reference path="' + relativePath + '" />',
    )
  }

  private static signature(
    basis: ConversionBasis,
    parameters: readonly ScriptParameter[],
    returned: Option.Option<VarTypeName>,
    asynchronous: boolean,
  ): string {
    const args: string = parameters
      .map(
        /**
         * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<"ts-view-names", {}>} 参数名冲突。
         */
        (parameter: ScriptParameter): string => {
          const type: string = basis.type(parameter.typeName)
          return TsViewNames.encode(parameter.name) + ': BeScriptArgument<' + type + '>'
        },
      )
      .join(', ')
    const result: string = Option.match(returned, {
      onNone: (): string => 'void',
      onSome: (type: VarTypeName): string => basis.type(type),
    })
    const returns: string = asynchronous
      ? Option.isSome(returned)
        ? 'Promise<' + result + '>'
        : 'FireAndForget'
      : result
    return '(' + args + '): ' + returns + ';'
  }
}
