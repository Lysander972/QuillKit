import type { EntityReadBaseline } from '../../../../project/LogicalEntities.ts'
import { Option } from 'effect'
import type { ScriptEntity } from '../../../state/entities/formats/ScriptEntity.ts'
import type { CanvasEntity } from '../../../state/entities/formats/CanvasEntity.ts'
import type { CanvasDocument } from '../../../../canvas/CanvasValues.ts'

/** @anchor change-plan-refactor-input */
abstract class RefactorRequest {
  declare private readonly nominal: never

  /** @anchor change-plan-refactor-input */
  protected constructor(
    public readonly subjectId: string,
    public readonly baseline: EntityReadBaseline,
  ) {}
}

/** @anchor change-plan-refactor-input */
export enum RenameScope {
  LocalVariable = 'local-variable',
  GlobalVariable = 'global-variable',
  Script = 'script',
}

/** @anchor change-plan-refactor-input */
export interface SymbolRename {
  readonly oldName: string
  readonly newName: string
}

/** @anchor change-plan-refactor-input */
export class RenameRefactorRequest extends RefactorRequest {
  declare private readonly renameNominal: never

  /** @anchor change-plan-refactor-input */
  public constructor(
    subjectId: string,
    baseline: EntityReadBaseline,
    public readonly scope: RenameScope,
    public readonly renames: readonly SymbolRename[],
  ) {
    super(subjectId, baseline)
  }
}

export interface ScriptGroupOrder {
  readonly group_name: string
  readonly ordered_names: readonly string[]
}

export interface VariableOrder {
  readonly name: string
}

export interface DeviceOrder {
  readonly script_groups: readonly ScriptGroupOrder[]
  readonly global_variables: readonly VariableOrder[]
}

export class ReorderDeviceRequest extends RefactorRequest {
  declare private readonly reorderNominal: never

  public constructor(
    deviceId: string,
    baseline: EntityReadBaseline,
    public readonly order: Option.Option<DeviceOrder>,
  ) {
    super(deviceId, baseline)
  }
}

interface DeviceScriptTarget {
  readonly deviceRelativePath: string
  readonly groupName: string
  readonly scriptName: string
}

interface CanvasCallTarget {
  readonly scriptRelativePath: string
  readonly line: number
}

export enum CanvasTargetKind {
  Guid = 'guid',
  Path = 'path',
}

interface CanvasTarget {
  readonly kind: CanvasTargetKind
  readonly value: string
}
interface ExtractCanvasAction extends CanvasCallTarget {
  readonly kind: 'extract-canvas'
}
interface InlineCanvasAction extends CanvasCallTarget {
  readonly kind: 'inline-canvas'
}
interface BindCanvasAction extends CanvasCallTarget {
  readonly kind: 'bind-canvas'
  readonly target: CanvasTarget
}
interface CreateCanvasAction {
  readonly kind: 'create-canvas'
  readonly canvasRelativePath: string
  readonly tsx: string
}
interface DeleteRepositoryScriptAction {
  readonly kind: 'delete-repository-script'
  readonly guid: string
}
interface RenameScriptAction {
  readonly kind: 'rename-script'
  readonly scriptRelativePath: string
  readonly newName: string
}
interface DeleteDeviceScriptAction extends DeviceScriptTarget {
  readonly kind: 'delete-device-script'
  readonly force: boolean
}
interface ExportRepositoryScriptAction extends DeviceScriptTarget {
  readonly kind: 'export-repository-script'
}
interface RenameLocalVariableAction {
  readonly kind: 'rename-local-variable'
  readonly scriptRelativePath: string
  readonly renames: readonly SymbolRename[]
}
interface RenameGlobalVariableAction {
  readonly kind: 'rename-global-variable'
  readonly deviceRelativePath: string
  readonly renames: readonly SymbolRename[]
}
interface PromoteVariableAction {
  readonly kind: 'promote-variable'
  readonly groupRelativePath: string
  readonly scriptName: string
  readonly variableName: string
  readonly allowOtherUsages: boolean
}
interface RemoveGlobalVariablesAction {
  readonly kind: 'remove-global-variables'
  readonly deviceRelativePath: string
  readonly names: readonly string[]
  readonly requireNoRefs: boolean
}
interface LinkRepositoryScriptAction extends DeviceScriptTarget {
  readonly kind: 'link-repository-script'
  readonly guid: string
  readonly force: boolean
}

export enum CanvasRefactorKind {
  ExtractCanvas = 'extract-canvas',
  InlineCanvas = 'inline-canvas',
  BindCanvas = 'bind-canvas',
}
export enum VariableRefactorKind {
  RenameLocalVariable = 'rename-local-variable',
  RenameGlobalVariable = 'rename-global-variable',
  PromoteVariable = 'promote-variable',
  RemoveGlobalVariables = 'remove-global-variables',
}

/** @anchor change-plan-refactor-input */
export interface RefactorActions {
  readonly 'create-canvas': CreateCanvasAction
  readonly 'extract-canvas': ExtractCanvasAction
  readonly 'inline-canvas': InlineCanvasAction
  readonly 'bind-canvas': BindCanvasAction
  readonly 'delete-repository-script': DeleteRepositoryScriptAction
  readonly 'rename-script': RenameScriptAction
  readonly 'delete-device-script': DeleteDeviceScriptAction
  readonly 'export-repository-script': ExportRepositoryScriptAction
  readonly 'rename-local-variable': RenameLocalVariableAction
  readonly 'rename-global-variable': RenameGlobalVariableAction
  readonly 'promote-variable': PromoteVariableAction
  readonly 'remove-global-variables': RemoveGlobalVariablesAction
  readonly 'link-repository-script': LinkRepositoryScriptAction
}

export interface CanvasReferenceUsage {
  readonly baseline: EntityReadBaseline
  readonly referenced: boolean
}

export interface PreparedCanvasAction extends Omit<CreateCanvasAction, 'tsx'> {
  readonly document: CanvasDocument
}

export class WorkspaceRefactorRequest extends RefactorRequest {
  declare private readonly workspaceNominal: never

  public constructor(
    baseline: EntityReadBaseline,
    public readonly action: RefactorActions[keyof RefactorActions],
    public readonly createdGuid: Option.Option<string>,
    public readonly originalScript: Option.Option<ScriptEntity>,
    public readonly canvas: Option.Option<CanvasEntity>,
    public readonly referenceScripts: readonly ScriptEntity[],
    public readonly referenceCanvases: readonly CanvasReferenceUsage[],
    public readonly createdCanvas: Option.Option<CanvasDocument> = Option.none(),
  ) {
    super('.', baseline)
  }
}
