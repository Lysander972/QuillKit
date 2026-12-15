export enum ToolAudience {
  Mcp = 'mcp',
  Pi = 'pi',
}

// jscpd:ignore-start — 每个 MCP 工具名是独立的公开协议值。
export enum ToolName {
  patch = 'patch_mech_view',
  multiedit = 'patch_mech_view_multiedit',
  byName = 'read_entities_by_name',
  byGuid = 'read_entities_by_guid',
  outline = 'read_device_script_outline',
  reorder = 'refactor_apply_device_outline',
  deleteScript = 'refactor_script_delete',
  deleteRepositoryScript = 'refactor_script_delete_repository',
  exportRepositoryScript = 'refactor_script_to_repository',
  linkRepositoryScript = 'refactor_script_link_repository',
  renameLocalVariable = 'refactor_rename_var',
  renameGlobalVariable = 'refactor_rename_global_var',
  promoteVariable = 'refactor_var_to_global',
  removeGlobalVariables = 'refactor_vars_to_local',
  renameScript = 'refactor_rename_script',
  extractCanvas = 'refactor_canvas_extract',
  bindCanvasPath = 'refactor_canvas_import_by_path',
  bindCanvasGuid = 'refactor_canvas_import_by_guid',
  inlineCanvas = 'refactor_canvas_inline',
  lint = 'read_lint',
  gameTests = 'run_game_tests',
  calls = 'read_call_graph_method_calls',
  dead = 'read_call_graph_potential_dead_methods',
  entries = 'read_call_graph_entry_points',
  stats = 'read_call_graph_stats',
  assetSubmit = 'submit_asset_task',
  assetRead = 'read_asset_task',
  assetCancel = 'cancel_asset_task',
  assetDiscard = 'discard_asset_task',
  assetPreview = 'preview_asset_slice',
  assetConfirm = 'confirm_asset_task',
  assetApply = 'apply_canvas_assets',
}
// jscpd:ignore-end

export enum FileTool {
  Read = 'read',
  Edit = 'edit',
  Write = 'write',
}

/** @anchor toolkit-tool-exposure */
export class ToolDistribution {
  private constructor(
    public readonly mcp: ReadonlySet<ToolName>,
    public readonly files: readonly FileTool[],
  ) {}
  // jscpd:ignore-start — 发布白名单必须逐项列出每个具名工具。
  private static readonly sharedTools: readonly ToolName[] = [
    ToolName.byName,
    ToolName.byGuid,
    ToolName.outline,
    ToolName.reorder,
    ToolName.deleteScript,
    ToolName.deleteRepositoryScript,
    ToolName.exportRepositoryScript,
    ToolName.linkRepositoryScript,
    ToolName.renameLocalVariable,
    ToolName.renameGlobalVariable,
    ToolName.promoteVariable,
    ToolName.removeGlobalVariables,
    ToolName.renameScript,
    ToolName.extractCanvas,
    ToolName.bindCanvasPath,
    ToolName.bindCanvasGuid,
    ToolName.inlineCanvas,
    ToolName.lint,
    ToolName.gameTests,
    ToolName.calls,
    ToolName.dead,
    ToolName.entries,
    ToolName.stats,
    ToolName.assetSubmit,
    ToolName.assetRead,
    ToolName.assetCancel,
    ToolName.assetDiscard,
    ToolName.assetPreview,
    ToolName.assetConfirm,
    ToolName.assetApply,
  ]
  // jscpd:ignore-end
  public static readonly standard: ToolDistribution = new ToolDistribution(
    new Set([...ToolDistribution.sharedTools, ToolName.patch, ToolName.multiedit]),
    [],
  )
  public static readonly pi: ToolDistribution = new ToolDistribution(
    new Set(ToolDistribution.sharedTools),
    [FileTool.Read, FileTool.Edit, FileTool.Write],
  )
  public static forAudience(audience: ToolAudience): ToolDistribution {
    return audience === ToolAudience.Pi ? ToolDistribution.pi : ToolDistribution.standard
  }
}
