import type { ProjectEntities } from '../../state/entities/ProjectEntities.ts'
import { ViewMode } from '../../delivery/presentation/views/ProjectViews.ts'

/** @anchor workspace-service-stack */
export interface WorkspaceStatus {
  readonly viewMode: ViewMode
  readonly settings: ReturnType<ProjectEntities['settings']>
}
