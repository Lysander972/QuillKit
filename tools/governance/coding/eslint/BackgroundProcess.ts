import { getPropertyName, getStringIfConstant } from '@eslint-community/eslint-utils'
import { win32 } from 'node:path'
import { Option } from 'effect'
import type { Rule, Scope } from 'eslint'
import { z } from 'zod'

/** @anchor background-process-boundary */
export class BackgroundProcess {
  private static readonly modules: ReadonlySet<string> = new Set([
    'child_process',
    'node:child_process',
    'execa',
  ])
  private static readonly launchers: ReadonlySet<string> = new Set([
    'tsx/cli',
    'esbuild/bin/esbuild',
  ])

  private static readonly commands: ReadonlySet<string> = new Set([
    'spawn',
    'spawnSync',
    'execFile',
    'execFileSync',
    'execa',
  ])
  private static readonly shells: ReadonlySet<string> = new Set([
    'bash',
    'cmd',
    'conhost',
    'cscript',
    'dash',
    'fish',
    'ksh',
    'openconsole',
    'powershell',
    'pwsh',
    'sh',
    'start',
    'windowsterminal',
    'wscript',
    'wt',
    'zsh',
  ])
  private static readonly scriptExtensions: ReadonlySet<string> = new Set(['.bat', '.cmd', '.ps1'])

  private constructor() {}

  public static readonly rule: Rule.RuleModule = {
    meta: {
      schema: [],
      messages: {
        access: '后台进程能力必须通过具名导入直接调用，禁止转交、动态加载或间接执行。',
        shell: '后台命令不得直接经过命令解释器或终端启动器。请直接调用工具的原生入口。',
        options:
          '后台进程必须使用参数数组和显式 windowsHide: true；禁止 shell、detached 和不可静态确定的选项。',
      },
    },
    create: BackgroundProcess.listeners,
  }

  private static readonly typeOnly: z.ZodType = z.union([
    z.object({ importKind: z.literal('type') }),
    z.object({ exportKind: z.literal('type') }),
  ])

  private static listeners(this: void, context: Rule.RuleContext): Rule.RuleListener {
    return {
      'Property[key.name="file"], Property[key.value="file"]'(node: Rule.Node): void {
        if (
          node.type === 'Property' &&
          BackgroundProcess.shell(BackgroundProcess.value(context, node.value, node))
        )
          context.report({ node: node.value, messageId: 'shell' })
      },
      ImportDeclaration(node: Rule.Node): void {
        if (node.type !== 'ImportDeclaration') return
        const source: ReturnType<typeof Option.getOrNull<string>> =
          typeof node.source.value === 'string' ? node.source.value : null
        if (BackgroundProcess.launcher(source)) context.report({ node, messageId: 'access' })
        if (!BackgroundProcess.module(source)) return
        if (BackgroundProcess.typeOnly.safeParse(node).success) return
        for (const specifier of node.specifiers) {
          if (BackgroundProcess.typeOnly.safeParse(specifier).success) continue
          if (
            specifier.type !== 'ImportSpecifier' ||
            specifier.imported.type !== 'Identifier' ||
            !BackgroundProcess.commands.has(specifier.imported.name)
          ) {
            context.report({ node: specifier, messageId: 'access' })
            continue
          }
          BackgroundProcess.checkReferences(
            context,
            context.sourceCode.getDeclaredVariables(specifier),
          )
        }
      },
      ImportExpression(node: Rule.Node): void {
        if (node.type !== 'ImportExpression') return
        const source: ReturnType<typeof Option.getOrNull<string>> = BackgroundProcess.value(
          context,
          node.source,
          node,
        )
        if (BackgroundProcess.module(source) || BackgroundProcess.launcher(source))
          context.report({ node, messageId: 'access' })
      },
      CallExpression(node: Rule.Node): void {
        if (node.type !== 'CallExpression') return
        for (const arg of node.arguments) {
          if (
            arg.type === 'Literal' &&
            typeof arg.value === 'string' &&
            (BackgroundProcess.module(arg.value) || BackgroundProcess.launcher(arg.value))
          ) {
            context.report({ node, messageId: 'access' })
            return
          }
        }
      },
      'MemberExpression[property.name="getBuiltinModule"], MemberExpression[property.value="getBuiltinModule"], Property[parent.type="ObjectPattern"][key.name="getBuiltinModule"], Property[parent.type="ObjectPattern"][key.value="getBuiltinModule"]'(
        node: Rule.Node,
      ): void {
        context.report({ node, messageId: 'access' })
      },
      'ExportNamedDeclaration, ExportAllDeclaration'(node: Rule.Node): void {
        if (
          (node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') &&
          typeof node.source?.value === 'string' &&
          BackgroundProcess.module(node.source.value) &&
          !BackgroundProcess.typeOnly.safeParse(node).success
        )
          context.report({ node, messageId: 'access' })
      },
    }
  }

  private static checkReferences(
    context: Rule.RuleContext,
    bindings: readonly Scope.Variable[],
  ): void {
    for (const binding of bindings) {
      for (const reference of binding.references) {
        BackgroundProcess.reference(context, reference)
      }
    }
  }

  private static module(value: ReturnType<typeof Option.getOrNull<string>>): boolean {
    return typeof value === 'string' && BackgroundProcess.modules.has(value)
  }

  private static launcher(value: ReturnType<typeof Option.getOrNull<string>>): boolean {
    return typeof value === 'string' && BackgroundProcess.launchers.has(value)
  }

  private static value(
    context: Rule.RuleContext,
    expression: Parameters<typeof getStringIfConstant>[0],
    node: Parameters<Rule.RuleContext['sourceCode']['getScope']>[0],
  ): ReturnType<typeof Option.getOrNull<string>> {
    return getStringIfConstant(expression, context.sourceCode.getScope(node))
  }

  private static shell(value: ReturnType<typeof Option.getOrNull<string>>): boolean {
    if (typeof value !== 'string') return false
    // eslint-disable-next-line no-restricted-properties -- Windows 启动器文件名按大小写不敏感匹配。
    const name: string = win32.basename(value).toLowerCase()
    const extension: string = win32.extname(name)
    return (
      BackgroundProcess.scriptExtensions.has(extension) ||
      BackgroundProcess.shells.has(win32.basename(name, extension))
    )
  }

  private static reference(context: Rule.RuleContext, reference: Scope.Reference): void {
    const identifier: Scope.Reference['identifier'] = reference.identifier
    if (identifier.type !== 'Identifier') {
      context.report({ node: identifier, messageId: 'access' })
      return
    }
    const call: Option.Option<Parameters<Rule.RuleContext['sourceCode']['getScope']>[0]> =
      Option.fromUndefinedOr(context.sourceCode.getAncestors(identifier).at(-1))
    if (
      Option.isNone(call) ||
      call.value.type !== 'CallExpression' ||
      call.value.callee !== identifier
    ) {
      context.report({ node: identifier, messageId: 'access' })
      return
    }
    const executable: Option.Option<(typeof call.value.arguments)[number]> = Option.fromUndefinedOr(
      call.value.arguments[0],
    )
    const options: Option.Option<(typeof call.value.arguments)[number]> = Option.fromUndefinedOr(
      call.value.arguments[2],
    )
    if (
      Option.isNone(executable) ||
      executable.value.type === 'SpreadElement' ||
      call.value.arguments[1]?.type !== 'ArrayExpression' ||
      Option.isNone(options) ||
      options.value.type !== 'ObjectExpression' ||
      !BackgroundProcess.hidden(options.value)
    ) {
      context.report({ node: call.value, messageId: 'options' })
      return
    }
    if (BackgroundProcess.shell(BackgroundProcess.value(context, executable.value, identifier)))
      context.report({ node: executable.value, messageId: 'shell' })
  }

  private static hidden(
    options: Parameters<Rule.RuleContext['sourceCode']['getScope']>[0],
  ): boolean {
    if (options.type !== 'ObjectExpression') return false
    let hidden: boolean = false
    for (const property of options.properties) {
      if (property.type !== 'Property' || property.computed || property.kind !== 'init')
        return false
      const key: ReturnType<typeof getPropertyName> = getPropertyName(property)
      if (typeof key !== 'string' || key === '__proto__' || key === 'shell' || key === 'detached')
        return false
      if (key === 'windowsHide') {
        if (hidden || property.value.type !== 'Literal' || property.value.value !== true)
          return false
        hidden = true
      }
    }
    return hidden
  }
}
