import ts from 'typescript'
import { Option } from 'effect'
import path from 'node:path'

interface ExceptionType {
  readonly type: ts.Type
  readonly node: ts.Node
  readonly rethrowBinding: boolean
}

interface CatchBranch {
  readonly type: ts.Type
  readonly body: ts.Statement
}

interface CatchDispatch {
  readonly branches: readonly CatchBranch[]
  readonly passthrough: boolean
}

interface Finding {
  readonly position: number
  readonly message: string
}

interface Findings {
  readonly entries: Finding[]
  readonly caught: Map<ts.Symbol, readonly ExceptionType[]>
}

/** @anchor checked-exception-contracts */
export class CheckedExceptionRules {
  private static readonly failureSourceSuffix: string =
    '/src/toolkit/foundation/failures/Failure.ts'

  private constructor() {}

  public static check(program: ts.Program, source: ts.SourceFile): readonly Finding[] {
    const checker: ts.TypeChecker = program.getTypeChecker()
    const failureSource: ts.SourceFile = Option.getOrThrow(
      Option.fromUndefinedOr(
        program
          .getSourceFiles()
          .find((file: ts.SourceFile): boolean =>
            file.fileName.replaceAll('\\', '/').endsWith(CheckedExceptionRules.failureSourceSuffix),
          ),
      ),
    )
    const rootDeclaration: Option.Option<ts.ClassDeclaration> = Option.fromUndefinedOr(
      failureSource.statements
        .filter(ts.isClassDeclaration)
        .find(
          (declaration: ts.ClassDeclaration): boolean =>
            declaration.name?.text === 'QuillKitException',
        ),
    )
    const rootName: ts.Identifier = Option.getOrThrow(
      Option.fromUndefinedOr(Option.getOrThrow(rootDeclaration).name),
    )
    const rootSymbol: ts.Symbol = Option.getOrThrow(
      Option.fromUndefinedOr(checker.getSymbolAtLocation(rootName)),
    )
    const root: ts.Type = checker.getDeclaredTypeOfSymbol(rootSymbol)
    const findings: Findings = { entries: [], caught: new Map() }
    const visit: (node: ts.Node) => void = (node: ts.Node): void => {
      if (ts.isFunctionLike(node)) {
        CheckedExceptionRules.validateThrowsTags(node, program, checker, root, findings)
        switch (node.kind) {
          case ts.SyntaxKind.FunctionDeclaration:
          case ts.SyntaxKind.MethodDeclaration:
          case ts.SyntaxKind.Constructor:
          case ts.SyntaxKind.GetAccessor:
          case ts.SyntaxKind.SetAccessor:
          case ts.SyntaxKind.FunctionExpression:
          case ts.SyntaxKind.ArrowFunction:
            if (Option.isSome(Option.fromUndefinedOr(node.body)))
              CheckedExceptionRules.checkFunction(node, program, checker, root, findings)
            break
          case ts.SyntaxKind.MethodSignature:
          case ts.SyntaxKind.CallSignature:
          case ts.SyntaxKind.ConstructSignature:
          case ts.SyntaxKind.IndexSignature:
          case ts.SyntaxKind.FunctionType:
          case ts.SyntaxKind.ConstructorType:
          case ts.SyntaxKind.JSDocFunctionType:
            break
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return findings.entries
  }

  private static checkFunction(
    declaration: ts.FunctionLikeDeclaration,
    program: ts.Program,
    checker: ts.TypeChecker,
    root: ts.Type,
    findings: Findings,
  ): void {
    const body: ts.ConciseBody = Option.getOrThrow(Option.fromUndefinedOr(declaration.body))
    const declared: readonly ExceptionType[] = CheckedExceptionRules.throwsTypes(
      declaration,
      program,
      checker,
      root,
    )
    const actual: readonly ExceptionType[] = CheckedExceptionRules.effects(
      body,
      declaration,
      program,
      checker,
      root,
      findings,
    )
    const escaping: readonly ExceptionType[] = actual.filter(
      (exception: ExceptionType): boolean => !exception.rethrowBinding,
    )
    const reported: Set<ts.Symbol> = new Set()
    for (const exception of escaping) {
      const symbol: ts.Symbol = Option.getOrThrow(
        Option.fromUndefinedOr(exception.type.getSymbol()),
      )
      if (
        escaping.some(
          (other: ExceptionType): boolean =>
            other.type.getSymbol() !== symbol &&
            CheckedExceptionRules.inherits(exception.type, other.type, checker),
        )
      )
        continue
      if (
        !declared.some((candidate: ExceptionType): boolean =>
          CheckedExceptionRules.inherits(exception.type, candidate.type, checker),
        ) &&
        !reported.has(symbol)
      ) {
        reported.add(symbol)
        findings.entries.push({
          position: declaration.getStart(),
          message:
            'TK051 缺少覆盖 ' + checker.typeToString(exception.type) + ' 的 JSDoc @throws 契约。',
        })
      }
    }
  }

  private static validateThrowsTags(
    declaration: ts.Node,
    program: ts.Program,
    checker: ts.TypeChecker,
    root: ts.Type,
    findings: Findings,
  ): void {
    const tags: readonly ts.JSDocTag[] = CheckedExceptionRules.jsDocTags(declaration)
    for (const tag of tags) {
      if (tag.tagName.text !== 'throws') continue
      if (!ts.isJSDocThrowsTag(tag) || Option.isNone(Option.fromUndefinedOr(tag.typeExpression))) {
        findings.entries.push({
          position: tag.getStart(),
          message: 'TK051 @throws 必须声明异常类型。',
        })
        continue
      }
      for (const member of CheckedExceptionRules.contractMembers(
        Option.getOrThrow(Option.fromUndefinedOr(tag.typeExpression)).type,
        program,
        checker,
      )) {
        if (Option.isNone(CheckedExceptionRules.checkedType(member, root, checker))) {
          findings.entries.push({
            position: tag.getStart(),
            message: 'TK051 @throws 类型必须继承 QuillKitException。',
          })
        }
      }
    }
  }

  private static throwsTypes(
    declaration: ts.Node,
    program: ts.Program,
    checker: ts.TypeChecker,
    root: ts.Type,
  ): readonly ExceptionType[] {
    return CheckedExceptionRules.jsDocTags(declaration).flatMap(
      (tag: ts.JSDocTag): ExceptionType[] => {
        if (!ts.isJSDocThrowsTag(tag) || !Option.isSome(Option.fromUndefinedOr(tag.typeExpression)))
          return []
        const members: readonly ts.Type[] = CheckedExceptionRules.contractMembers(
          Option.getOrThrow(Option.fromUndefinedOr(tag.typeExpression)).type,
          program,
          checker,
        )
        return members.flatMap((member: ts.Type): ExceptionType[] => {
          const checked: Option.Option<ts.Type> = CheckedExceptionRules.checkedType(
            member,
            root,
            checker,
          )
          return Option.isSome(checked)
            ? [{ type: checked.value, node: tag, rethrowBinding: false }]
            : []
        })
      },
    )
  }

  private static checkedType(
    type: ts.Type,
    root: ts.Type,
    checker: ts.TypeChecker,
  ): Option.Option<ts.Type> {
    const alias: Option.Option<ts.Symbol> = Option.fromUndefinedOr(type.aliasSymbol)
    const constraint: Option.Option<ts.Type> =
      (type.flags & ts.TypeFlags.TypeParameter) !== 0
        ? Option.fromUndefinedOr(checker.getBaseConstraintOfType(type))
        : Option.some(Option.isSome(alias) ? checker.getApparentType(type) : type)
    if (
      Option.isSome(constraint) &&
      (constraint.value.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) === 0 &&
      (CheckedExceptionRules.inherits(constraint.value, root, checker) ||
        checker.isTypeAssignableTo(constraint.value, root))
    )
      return constraint
    return Option.none()
  }

  private static contractMembers(
    node: ts.TypeNode,
    program: ts.Program,
    checker: ts.TypeChecker,
  ): readonly ts.Type[] {
    const type: ts.Type = CheckedExceptionRules.contractType(node, program, checker)
    return type.isUnion() ? type.types : [type]
  }

  private static contractType(
    node: ts.TypeNode,
    program: ts.Program,
    checker: ts.TypeChecker,
  ): ts.Type {
    const type: ts.Type = checker.getTypeFromTypeNode(node)
    if (
      (type.flags & ts.TypeFlags.Any) === 0 ||
      !ts.isImportTypeNode(node) ||
      !ts.isLiteralTypeNode(node.argument) ||
      !ts.isStringLiteral(node.argument.literal)
    )
      return type
    const importedName: Option.Option<ts.EntityName> = Option.fromUndefinedOr(node.qualifier)
    if (Option.isNone(importedName)) return type
    const host: ts.ModuleResolutionHost = {
      ...ts.sys,
      directoryExists: (directoryName: string): boolean =>
        ts.sys.directoryExists(directoryName) ||
        program.getSourceFiles().some((source: ts.SourceFile): boolean => {
          const relative: string = path.relative(directoryName, source.fileName)
          return (
            !path.isAbsolute(relative) &&
            relative !== '..' &&
            !relative.split(path.sep).includes('..')
          )
        }),
      fileExists: (fileName: string): boolean =>
        Option.isSome(Option.fromUndefinedOr(program.getSourceFile(fileName))) ||
        ts.sys.fileExists(fileName),
      readFile: (fileName: string): ReturnType<ts.ModuleResolutionHost['readFile']> =>
        Option.match(Option.fromUndefinedOr(program.getSourceFile(fileName)), {
          onSome: (source: ts.SourceFile): string => source.text,
          onNone: (): ReturnType<ts.ModuleResolutionHost['readFile']> => ts.sys.readFile(fileName),
        }),
    }
    const resolved: Option.Option<ts.ResolvedModuleFull> = Option.fromUndefinedOr(
      ts.resolveModuleName(
        node.argument.literal.text,
        node.getSourceFile().fileName,
        program.getCompilerOptions(),
        host,
      ).resolvedModule,
    )
    if (Option.isNone(resolved)) return type
    const source: Option.Option<ts.SourceFile> = Option.fromUndefinedOr(
      program.getSourceFile(resolved.value.resolvedFileName),
    )
    if (Option.isNone(source)) return type
    let symbol: Option.Option<ts.Symbol> = Option.fromUndefinedOr(
      checker.getSymbolAtLocation(source.value),
    )
    const names: string[] = []
    let qualifier: ts.EntityName = importedName.value
    while (ts.isQualifiedName(qualifier)) {
      names.unshift(qualifier.right.text)
      qualifier = qualifier.left
    }
    names.unshift(qualifier.text)
    for (const name of names) {
      if (Option.isNone(symbol)) return type
      symbol = Option.fromUndefinedOr(
        checker
          .getExportsOfModule(symbol.value)
          .find((item: ts.Symbol): boolean => item.name === name),
      )
      if (Option.isSome(symbol) && (symbol.value.flags & ts.SymbolFlags.Alias) !== 0)
        symbol = Option.some(checker.getAliasedSymbol(symbol.value))
    }
    return Option.isNone(symbol) ? type : checker.getDeclaredTypeOfSymbol(symbol.value)
  }

  private static jsDocTags(declaration: ts.Node): readonly ts.JSDocTag[] {
    const direct: readonly ts.JSDocTag[] = ts.getJSDocTags(declaration)
    const parent: Option.Option<ts.Node> =
      (ts.isArrowFunction(declaration) || ts.isFunctionExpression(declaration)) &&
      ts.isVariableDeclaration(declaration.parent)
        ? Option.some(declaration.parent)
        : Option.none()
    return Option.isSome(parent) ? [...direct, ...ts.getJSDocTags(parent.value)] : direct
  }

  private static effects(
    body: ts.Node,
    owner: ts.FunctionLikeDeclaration,
    program: ts.Program,
    checker: ts.TypeChecker,
    root: ts.Type,
    findings: Findings,
  ): readonly ExceptionType[] {
    const effects: ExceptionType[] = []
    const collect: (node: ts.Node) => void = (node: ts.Node): void => {
      if (node !== body && ts.isFunctionLike(node)) return
      if (ts.isTryStatement(node)) {
        const attempted: readonly ExceptionType[] = CheckedExceptionRules.effects(
          node.tryBlock,
          owner,
          program,
          checker,
          root,
          findings,
        )
        const caught: Option.Option<ts.CatchClause> = Option.fromUndefinedOr(node.catchClause)
        effects.push(
          ...(Option.isSome(caught)
            ? CheckedExceptionRules.catchEffects(
                caught.value,
                attempted,
                owner,
                program,
                checker,
                root,
                findings,
              )
            : attempted),
        )
        const finalizer: Option.Option<ts.Block> = Option.fromUndefinedOr(node.finallyBlock)
        if (Option.isSome(finalizer))
          effects.push(
            ...CheckedExceptionRules.effects(
              finalizer.value,
              owner,
              program,
              checker,
              root,
              findings,
            ),
          )
        return
      }
      if (ts.isThrowStatement(node))
        effects.push(
          ...CheckedExceptionRules.throwEffects(node.expression, checker, root, findings),
        )
      if (ts.isCallExpression(node) || ts.isNewExpression(node))
        effects.push(...CheckedExceptionRules.callEffects(node, program, checker, root))
      ts.forEachChild(node, collect)
    }
    collect(body)
    return CheckedExceptionRules.uniqueTypes(effects, checker)
  }

  private static throwEffects(
    expression: ts.Expression,
    checker: ts.TypeChecker,
    root: ts.Type,
    findings: Findings,
  ): readonly ExceptionType[] {
    const symbol: Option.Option<ts.Symbol> = ts.isIdentifier(expression)
      ? Option.fromUndefinedOr(checker.getSymbolAtLocation(expression))
      : Option.none()
    if (Option.isSome(symbol)) {
      const caught: Option.Option<readonly ExceptionType[]> = Option.fromUndefinedOr(
        findings.caught.get(symbol.value),
      )
      if (Option.isSome(caught))
        return CheckedExceptionRules.narrowCaught(
          caught.value,
          checker.getTypeAtLocation(expression),
          checker,
        )
    }
    const thrown: readonly ExceptionType[] = CheckedExceptionRules.expressionTypes(
      expression,
      checker,
      root,
    )
    if (
      thrown.length === 0 &&
      Option.exists(
        symbol,
        (binding: ts.Symbol): boolean =>
          binding.declarations?.some(
            (declaration: ts.Declaration): boolean =>
              ts.isVariableDeclaration(declaration) && ts.isCatchClause(declaration.parent),
          ) === true,
      )
    )
      return [
        { type: checker.getTypeAtLocation(expression), node: expression, rethrowBinding: true },
      ]
    return thrown
  }

  private static narrowCaught(
    caught: readonly ExceptionType[],
    narrowed: ts.Type,
    checker: ts.TypeChecker,
  ): readonly ExceptionType[] {
    const members: readonly ts.Type[] = narrowed.isUnion() ? narrowed.types : [narrowed]
    const effects: ExceptionType[] = []
    for (const exception of caught) {
      for (const member of members) {
        if (CheckedExceptionRules.inherits(exception.type, member, checker)) effects.push(exception)
        else if (CheckedExceptionRules.inherits(member, exception.type, checker))
          effects.push({ ...exception, type: member })
      }
    }
    return effects
  }

  private static callEffects(
    node: ts.CallLikeExpression,
    program: ts.Program,
    checker: ts.TypeChecker,
    root: ts.Type,
  ): readonly ExceptionType[] {
    const declaration: Option.Option<NonNullable<ts.Signature['declaration']>> = Option.flatMap(
      Option.fromUndefinedOr(checker.getResolvedSignature(node)),
      (signature: ts.Signature): Option.Option<NonNullable<ts.Signature['declaration']>> =>
        Option.fromUndefinedOr(signature.declaration),
    )
    return Option.isSome(declaration)
      ? CheckedExceptionRules.throwsTypes(declaration.value, program, checker, root)
      : []
  }

  private static catchEffects(
    clause: ts.CatchClause,
    attempted: readonly ExceptionType[],
    owner: ts.FunctionLikeDeclaration,
    program: ts.Program,
    checker: ts.TypeChecker,
    root: ts.Type,
    findings: Findings,
  ): readonly ExceptionType[] {
    const binding: Option.Option<ts.VariableDeclaration> = Option.fromUndefinedOr(
      clause.variableDeclaration,
    )
    const rootBranches: readonly ts.IfStatement[] = clause.block.statements
      .filter(ts.isIfStatement)
      .filter((branch: ts.IfStatement): boolean =>
        Option.isSome(CheckedExceptionRules.branchType(branch.expression, binding, checker, root)),
      )
    if (attempted.length === 0 && rootBranches.length === 0)
      return CheckedExceptionRules.effects(clause.block, owner, program, checker, root, findings)
    const parsed: Option.Option<CatchDispatch> = CheckedExceptionRules.dispatch(
      clause,
      binding,
      checker,
      root,
    )
    if (Option.isNone(parsed)) {
      findings.entries.push({
        position: clause.getStart(),
        message: 'TK051 受检异常捕获必须使用按类型分派并以直接重抛收尾的 if 链。',
      })
      return [
        ...attempted,
        ...CheckedExceptionRules.effects(
          clause.block,
          owner,
          program,
          checker,
          root,
          findings,
        ).filter((effect: ExceptionType): boolean => !effect.rethrowBinding),
      ]
    }
    const dispatch: CatchDispatch = parsed.value
    CheckedExceptionRules.checkBranchOrder(dispatch.branches, checker, findings)
    const uncovered: ExceptionType[] = dispatch.passthrough ? [...attempted] : []
    uncovered.push(
      ...CheckedExceptionRules.uncoveredExceptions(
        clause,
        dispatch.passthrough ? [] : attempted,
        dispatch.branches,
        checker,
        findings,
      ),
    )
    const symbol: ts.Symbol = Option.getOrThrow(
      Option.fromUndefinedOr(checker.getSymbolAtLocation(Option.getOrThrow(binding).name)),
    )
    const earlier: ts.Type[] = []
    for (const branch of dispatch.branches) {
      const matching: ExceptionType[] = []
      for (const exception of attempted) {
        const type: ts.Type = CheckedExceptionRules.inherits(exception.type, branch.type, checker)
          ? exception.type
          : branch.type
        if (
          CheckedExceptionRules.inherits(type, exception.type, checker) &&
          earlier.every(
            (parent: ts.Type): boolean => !CheckedExceptionRules.inherits(type, parent, checker),
          )
        )
          matching.push({ ...exception, type })
      }
      findings.caught.set(symbol, matching)
      uncovered.push(
        ...CheckedExceptionRules.effects(branch.body, owner, program, checker, root, findings),
      )
      findings.caught.delete(symbol)
      earlier.push(branch.type)
    }
    return CheckedExceptionRules.uniqueTypes(uncovered, checker)
  }

  private static uncoveredExceptions(
    clause: ts.CatchClause,
    attempted: readonly ExceptionType[],
    branches: readonly CatchBranch[],
    checker: ts.TypeChecker,
    findings: Findings,
  ): ExceptionType[] {
    const uncovered: ExceptionType[] = []
    for (const exception of attempted) {
      const branch: Option.Option<CatchBranch> = Option.fromUndefinedOr(
        branches.find((candidate: CatchBranch): boolean =>
          CheckedExceptionRules.inherits(exception.type, candidate.type, checker),
        ),
      )
      if (Option.isNone(branch)) {
        findings.entries.push({
          position: clause.getStart(),
          message:
            'TK051 分派链未覆盖 try 调用声明的异常类型 ' +
            checker.typeToString(exception.type) +
            '.',
        })
        uncovered.push(exception)
      }
    }
    return uncovered
  }

  private static checkBranchOrder(
    branches: readonly CatchBranch[],
    checker: ts.TypeChecker,
    findings: Findings,
  ): void {
    for (let index: number = 0; index < branches.length; index += 1) {
      const current: CatchBranch = Option.getOrThrow(Option.fromUndefinedOr(branches[index]))
      for (const earlier of branches.slice(0, index)) {
        if (CheckedExceptionRules.inherits(current.type, earlier.type, checker))
          findings.entries.push({
            position: current.body.getStart(),
            message: 'TK051 异常分支必须按具体派生类型到父类型排列。',
          })
      }
    }
  }

  private static dispatch(
    clause: ts.CatchClause,
    binding: Option.Option<ts.VariableDeclaration>,
    checker: ts.TypeChecker,
    root: ts.Type,
  ): Option.Option<CatchDispatch> {
    if (
      Option.isNone(binding) ||
      !ts.isIdentifier(binding.value.name) ||
      clause.block.statements.length !== 1
    )
      return Option.none()
    const first: ts.Statement = Option.getOrThrow(
      Option.fromUndefinedOr(clause.block.statements[0]),
    )
    if (
      ts.isThrowStatement(first) &&
      ts.isIdentifier(first.expression) &&
      first.expression.text === binding.value.name.text
    )
      return Option.some({ branches: [], passthrough: true })
    if (!ts.isIfStatement(first)) return Option.none()
    const branches: CatchBranch[] = []
    let current: ts.IfStatement = first
    for (;;) {
      const type: Option.Option<ts.Type> = CheckedExceptionRules.branchType(
        current.expression,
        binding,
        checker,
        root,
      )
      if (Option.isNone(type)) return Option.none()
      branches.push({ type: type.value, body: current.thenStatement })
      const otherwise: Option.Option<ts.Statement> = Option.fromUndefinedOr(current.elseStatement)
      if (Option.isNone(otherwise)) return Option.none()
      if (ts.isIfStatement(otherwise.value)) {
        current = otherwise.value
        continue
      }
      if (!ts.isBlock(otherwise.value) || otherwise.value.statements.length !== 1)
        return Option.none()
      const rethrow: ts.Statement = Option.getOrThrow(
        Option.fromUndefinedOr(otherwise.value.statements[0]),
      )
      if (
        !ts.isThrowStatement(rethrow) ||
        !ts.isIdentifier(rethrow.expression) ||
        rethrow.expression.text !== binding.value.name.text
      )
        return Option.none()
      return Option.some({ branches, passthrough: false })
    }
  }

  private static branchType(
    expression: ts.Expression,
    binding: Option.Option<ts.VariableDeclaration>,
    checker: ts.TypeChecker,
    root: ts.Type,
  ): Option.Option<ts.Type> {
    if (
      Option.isNone(binding) ||
      !ts.isIdentifier(binding.value.name) ||
      !ts.isBinaryExpression(expression) ||
      expression.operatorToken.kind !== ts.SyntaxKind.InstanceOfKeyword ||
      !ts.isIdentifier(expression.left) ||
      expression.left.text !== binding.value.name.text
    )
      return Option.none()
    const signatures: readonly ts.Signature[] = checker
      .getTypeAtLocation(expression.right)
      .getConstructSignatures()
    const signature: Option.Option<ts.Signature> = Option.fromUndefinedOr(signatures[0])
    if (Option.isNone(signature)) return Option.none()
    const type: ts.Type = checker.getReturnTypeOfSignature(signature.value)
    return CheckedExceptionRules.inherits(type, root, checker) ||
      CheckedExceptionRules.inherits(root, type, checker)
      ? Option.some(type)
      : Option.none()
  }

  private static expressionTypes(
    expression: ts.Expression,
    checker: ts.TypeChecker,
    root: ts.Type,
  ): readonly ExceptionType[] {
    const type: ts.Type = checker.getTypeAtLocation(expression)
    const members: readonly ts.Type[] = type.isUnion() ? type.types : [type]
    return members
      .filter((member: ts.Type): boolean => CheckedExceptionRules.inherits(member, root, checker))
      .map((member: ts.Type): ExceptionType => ({
        type: member,
        node: expression,
        rethrowBinding: false,
      }))
  }

  private static uniqueTypes(
    exceptions: readonly ExceptionType[],
    checker: ts.TypeChecker,
  ): readonly ExceptionType[] {
    const unique: ExceptionType[] = []
    for (const exception of exceptions) {
      if (
        !unique.some(
          (candidate: ExceptionType): boolean =>
            ((!ts.isIdentifier(exception.node) && !ts.isIdentifier(candidate.node)) ||
              (ts.isIdentifier(exception.node) &&
                ts.isIdentifier(candidate.node) &&
                checker.getSymbolAtLocation(exception.node) ===
                  checker.getSymbolAtLocation(candidate.node))) &&
            CheckedExceptionRules.inherits(exception.type, candidate.type, checker) &&
            CheckedExceptionRules.inherits(candidate.type, exception.type, checker),
        )
      )
        unique.push(exception)
    }
    return unique
  }

  private static inherits(type: ts.Type, parent: ts.Type, checker: ts.TypeChecker): boolean {
    const parentSymbol: Option.Option<ts.Symbol> = Option.fromUndefinedOr(parent.getSymbol())
    const pending: ts.Type[] = [type]
    const visited: Set<ts.Symbol> = new Set()
    while (pending.length > 0) {
      const current: ts.Type = Option.getOrThrow(Option.fromUndefinedOr(pending.pop()))
      const symbol: Option.Option<ts.Symbol> = Option.fromUndefinedOr(current.getSymbol())
      if (Option.isNone(symbol) || visited.has(symbol.value)) continue
      if (
        Option.isSome(parentSymbol) &&
        symbol.value === parentSymbol.value &&
        checker.isTypeAssignableTo(current, parent)
      )
        return true
      visited.add(symbol.value)
      const bases: Option.Option<readonly ts.BaseType[]> = Option.fromUndefinedOr(
        checker.getDeclaredTypeOfSymbol(symbol.value).getBaseTypes(),
      )
      if (Option.isSome(bases)) pending.push(...bases.value)
    }
    return false
  }
}
