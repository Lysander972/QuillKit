import { Failure } from '../../../foundation/failures/Failure.ts'
import { Option } from 'effect'
import { applySnapshot, destroy, getSnapshot, types } from 'mobx-state-tree'
import type {
  IArrayType,
  IModelType,
  ISimpleType,
  IType,
  Instance,
  ModelProperties,
} from 'mobx-state-tree'
import type {
  EntityDiagnostic,
  EntitySnapshot,
  FileEntity,
  ScannedFileEntity,
} from '../../../project/FileEntities.ts'
import { LogicalDiagnosticKind, LogicalEntitySnapshot } from '../../../project/LogicalEntities.ts'

/** @anchor entity-state */
interface FileProperties extends ModelProperties {
  readonly relativePath: ISimpleType<string>
  readonly guid: ISimpleType<string>
  readonly revision: ISimpleType<string>
  readonly guidRelativePath: ISimpleType<string>
  readonly guidRevision: ISimpleType<string>
  readonly imageSlices: IType<
    ScannedFileEntity['imageSlices'],
    ScannedFileEntity['imageSlices'],
    ScannedFileEntity['imageSlices']
  >
}

/** @anchor entity-state */
interface StateProperties extends ModelProperties {
  readonly files: IModelType<FileStateProperties, object>
  readonly logical: IType<LogicalEntitySnapshot, LogicalEntitySnapshot, LogicalEntitySnapshot>
}

/** @anchor entity-state */
interface FileStateProperties extends ModelProperties {
  readonly entities: IArrayType<IModelType<FileProperties, object>>
  readonly diagnostics: IType<
    readonly EntityDiagnostic[],
    readonly EntityDiagnostic[],
    readonly EntityDiagnostic[]
  >
  readonly directories: IType<
    EntitySnapshot['directories'],
    EntitySnapshot['directories'],
    EntitySnapshot['directories']
  >
}

/** @anchor entity-state */
export class EntityState {
  private static readonly file: IModelType<FileProperties, object> = types.model('FileEntity', {
    relativePath: types.identifier,
    guid: types.string,
    revision: types.string,
    guidRelativePath: types.string,
    guidRevision: types.string,
    imageSlices: types.frozen<ScannedFileEntity['imageSlices']>(),
  })

  private static readonly model: IModelType<StateProperties, object> = types.model(
    'ProjectEntities',
    {
      files: types.model('FileEntities', {
        entities: types.array(EntityState.file),
        diagnostics: types.frozen<readonly EntityDiagnostic[]>(),
        directories: types.frozen<EntitySnapshot['directories']>(),
      }),
      logical: types.frozen<LogicalEntitySnapshot>(),
    },
  )

  private active: Option.Option<Instance<IModelType<StateProperties, object>>> = Option.some(
    EntityState.model.create({
      files: { entities: [], diagnostics: [], directories: [] },
      logical: new LogicalEntitySnapshot([], []),
    }),
  )
  private get tree(): Instance<IModelType<StateProperties, object>> {
    return Option.getOrThrowWith(
      this.active,
      (): Error => new Failure('entity-state', '实体服务已关闭', {}),
    )
  }

  /** @anchor entity-state */
  public replace(snapshot: EntitySnapshot): EntitySnapshot {
    applySnapshot(this.tree.files, snapshot)
    return this.snapshot()
  }

  /** @anchor entity-state */
  public snapshot(): EntitySnapshot {
    return getSnapshot(this.tree.files)
  }

  /** @anchor entity-state */
  public replaceLogical(snapshot: LogicalEntitySnapshot): LogicalEntitySnapshot {
    applySnapshot(this.tree, {
      ...getSnapshot(this.tree),
      logical: snapshot,
    })
    return this.logicalSnapshot()
  }

  /** @anchor entity-state */
  public logicalSnapshot(): LogicalEntitySnapshot {
    return getSnapshot(this.tree).logical
  }

  /**
   * @anchor entity-state
   * @throws {Failure<"entity-state", { guid: string; }>} GUID 对应多个实体。
   */
  public resolve(guid: string): Option.Option<FileEntity> {
    const snapshot: EntitySnapshot = this.snapshot()
    const conflict: Option.Option<EntityDiagnostic> = Option.fromUndefinedOr(
      snapshot.diagnostics.find(
        (item: EntityDiagnostic): boolean =>
          item.kind === LogicalDiagnosticKind.DuplicateGuid && Option.contains(item.guid, guid),
      ),
    )
    if (Option.isSome(conflict)) throw new Failure('entity-state', conflict.value.detail, { guid })
    return Option.fromUndefinedOr(
      snapshot.entities.find((entity: FileEntity): boolean => entity.guid === guid),
    )
  }

  /** @anchor entity-state */
  public close(): void {
    destroy(this.tree)
    this.active = Option.none()
  }
}
