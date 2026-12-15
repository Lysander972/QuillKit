import type { FileReference } from '../../../src/toolkit/project/FileEntities.ts'
import { CanvasTsx } from '@quillkit/host/canvas/tsx'
import assert from 'node:assert/strict'
import { Option } from 'effect'
import { test } from 'vitest'
import {
  ChangePlan,
  CanvasChangePlanRequest,
  ScriptChangePlanRequest,
  OperationChangePlanRequest,
  type ChangePlanInput,
  type ChangePlanResult,
} from '../../../src/toolkit/workspace/delivery/authoring/change_plan/ChangePlan.ts'
import {
  LogicalEntitySnapshot,
  LogicalRoot,
  LogicalGuidAsset,
  UpdateBytes,
  UpdateScript,
} from '../../../src/toolkit/project/LogicalEntities.ts'
import { CanvasEntity } from '../../../src/toolkit/workspace/state/entities/formats/CanvasEntity.ts'
import { ScriptEntity } from '../../../src/toolkit/workspace/state/entities/formats/ScriptEntity.ts'
import { CanvasConverter } from '../../../src/toolkit/canvas/CanvasConverter.ts'
import { BescriptConverter } from '../../../src/toolkit/script/language/format/conversion/BescriptConverter.ts'
import { CanvasEntityFixture } from '../toolkit-file-support/CanvasTestWorkspace.ts'
import { LogicalEntityKind } from '../../../src/toolkit/project/LogicalEntities.ts'

/**
 * @anchor change-plan-contract
 * @anchor change-plan-refactor-input
 */
export class ChangePlanTests {
  private constructor() {}

  static {
    test('脚本、Canvas 和显式操作由同一纯计划入口交付', (): void => {
      const original: CanvasEntity = CanvasEntityFixture.fromDocument(
        CanvasTsx.read(
          '<Canvas name="原布局"><UILabel name="文本" text="旧值"></UILabel></Canvas>',
        ),
      )
      const updated: CanvasEntity = new CanvasEntity(
        original.declaration,
        CanvasTsx.read(
          '<Canvas name="新布局"><UILabel name="文本" text="新值"></UILabel></Canvas>',
        ),
        original.originals,
        original.baseline,
      )
      const root: LogicalRoot = new LogicalRoot(
        {
          primaryRelativePath: '.',
          files: [],
          directories: [
            {
              relativePath: '.',
              entries: ['ui.canvas', 'ui.canvas.guid', '公共.code', '公共.code.guid'],
            },
          ],
        },
        Option.none(),
      )
      const canvas: LogicalGuidAsset = new LogicalGuidAsset({
        kind: LogicalEntityKind.Canvas,
        primaryRelativePath: original.sourceRelativePath,
        parentId: root.id,
        guid: original.id,
        files: [
          {
            relativePath: original.declaration.relativePath,
            revision: original.declaration.revision,
          },
          {
            relativePath: original.declaration.guidRelativePath,
            revision: original.declaration.guidRevision,
          },
        ],
        directories: [],
      })
      const scriptSource: LogicalGuidAsset = new LogicalGuidAsset({
        kind: LogicalEntityKind.CodeRepositoryScript,
        primaryRelativePath: '公共.code',
        parentId: root.id,
        guid: 'a'.repeat(32),
        files: [
          { relativePath: '公共.code', revision: 'v1' },
          { relativePath: '公共.code.guid', revision: 'guid-v1' },
        ],
        directories: [],
      })
      const snapshot: LogicalEntitySnapshot = new LogicalEntitySnapshot(
        [root, canvas, scriptSource],
        [],
      )
      const oldText: string = 'begincodeV2\nname:first\nlines:\nfun echo(String 旧值)\nendcode'
      const newText: string = 'begincodeV2\nname:first\nlines:\nfun echo(String 新值)\nendcode'
      const script: ScriptEntity = new ScriptEntity(
        scriptSource.id,
        scriptSource.primaryRelativePath,
        { files: scriptSource.files, directories: scriptSource.directories, fixedInputs: [] },
        BescriptConverter.parse(oldText),
        [
          CanvasEntityFixture.reference(
            scriptSource.primaryRelativePath,
            new TextEncoder().encode(oldText),
          ),
        ],
      )
      const updatedScript: ScriptEntity = new ScriptEntity(
        script.id,
        script.sourceRelativePath,
        script.baseline,
        BescriptConverter.parse(newText),
        script.originals,
      )
      const input: ChangePlanInput = {
        snapshot,
        baseline: original.baseline,
        analysis: {
          table: {
            carriers: [],
            mechsByGuid: new Map(),
            devices: [],
            coreDeviceTypes: new Map(),
            globalVariables: new Map(),
            methods: [],
            methodsByKey: new Map(),
            diagnostics: [],
          },
          edges: [],
          unresolved: [],
          actionTargets: new Map(),
        },
        request: new ScriptChangePlanRequest(script, updatedScript),
      }
      const before: readonly unknown[] = structuredClone([
        input.snapshot,
        input.baseline,
        input.analysis,
        script.ast,
        updatedScript.ast,
      ])
      const originalBytes: readonly Uint8Array[] = script.originals.map(
        (file: FileReference): Uint8Array => file.copyBytes(),
      )
      const plan: ChangePlanResult = ChangePlan.plan(input)
      assert.deepEqual(plan.operations, [new UpdateScript(scriptSource.id, newText)])
      assert.deepEqual(plan.baseline.files, [...original.baseline.files, ...scriptSource.files])
      assert.deepEqual(
        ChangePlan.plan({ ...input, request: new ScriptChangePlanRequest(script, script) })
          .operations,
        [],
      )
      assert.throws(
        (): ChangePlanResult =>
          ChangePlan.plan({
            ...input,
            baseline: {
              ...input.baseline,
              files: [{ relativePath: scriptSource.primaryRelativePath, revision: 'v2' }],
            },
          }),
        {
          code: 'baseline-conflict',
          details: {
            relativePath: '公共.code',
            expected: { relativePath: '公共.code', revision: 'v2' },
            actual: { relativePath: '公共.code', revision: 'v1' },
          },
        },
      )
      const operation: UpdateBytes = new UpdateBytes(
        canvas.id,
        CanvasConverter.toBinary(updated.document),
      )
      assert.deepEqual(
        ChangePlan.plan({ ...input, request: new CanvasChangePlanRequest(original, updated) })
          .operations,
        [operation],
      )
      assert.equal(
        ChangePlan.plan({ ...input, request: new OperationChangePlanRequest(operation) })
          .operations[0],
        operation,
      )
      assert.deepEqual(
        structuredClone([
          input.snapshot,
          input.baseline,
          input.analysis,
          script.ast,
          updatedScript.ast,
        ]),
        before,
      )
      assert.equal(updatedScript.originals, script.originals)
      assert.deepEqual(
        script.originals.map((file: FileReference): Uint8Array => file.copyBytes()),
        originalBytes,
      )
    })
  }
}
