import type {} from '../../../../../foundation/failures/Failure.ts'
import type { EntityReadBaseline } from '../../../../../project/LogicalEntities.ts'
import type { ScriptGroup } from '../../../../../script/language/format/device_context/ScriptList.ts'
import { posix } from 'node:path'
import { Option } from 'effect'
import { z } from 'zod'
import { WorkspacePaths } from '../../../../../project/WorkspacePaths.ts'
import { DevicePrintInput } from '../../../../../script/language/format/ts_conversion/DeviceTsConverter.ts'
import { type Compute } from '../../../../compute/WorkspaceCompute.ts'
import {
  ComputePayload,
  TsPrintWire,
  type TsPrintInput,
  type TsPrintResult,
  type TsRevisionInput,
  type TsRevisionMessage,
  type TsRevisionResult,
} from '../../../../compute/ComputeContracts.ts'
import type {
  BescriptDeviceContext,
  DeviceFunction,
} from '../../../../../script/language/format/device_context/DeviceContext.ts'
import {
  ConversionBasis,
  type ConversionBasisData,
} from '../../../../../script/language/format/ts_conversion/ConversionBasis.ts'
import type {
  TsTextEdit,
  TsViewOutput,
} from '../../../../../script/language/format/ts_text/TsViewText.ts'
import type { TsLineMapping } from '../../../../../script/language/format/ts_text/TsLineMap.ts'
import type { DeviceEntity } from '../../../../state/entities/formats/DeviceEntity.ts'
import { TsViewEntity } from '../../../../state/entities/formats/ToolkitEntity.ts'

interface TsViewSource {
  readonly id: string
  readonly context: BescriptDeviceContext
  readonly conversionBasis: ConversionBasisData
  readonly baseline: EntityReadBaseline
}

/** @anchor ts-service-contract */
export interface TsViewConversionPort {
  /** @anchor bescript-ts-text */
  print(
    context: BescriptDeviceContext,
    basis: ConversionBasisData,
    references: readonly string[],
  ): Promise<TsViewOutput>
  /**
   * @anchor ts-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 视图路径不符合工程相对路径规范。
   */
  toTs(
    device: TsViewSource,
    viewRelativePath: string,
    references: readonly string[],
    executionTarget: TsPrintInput['executionTarget'],
  ): Promise<TsViewEntity>
  /** @anchor ts-service-contract */
  fromTs(
    view: TsViewEntity,
    updatedText: string,
    baseline: DeviceEntity,
    edits: Option.Option<readonly TsTextEdit[]>,
  ): Promise<DeviceEntity>
}

/** @anchor ts-service-contract */
/** @ioc-factory DeliveryProviders.register */
export class TsViewConversionAdapter implements TsViewConversionPort {
  declare private readonly nominal: never
  public constructor(private readonly compute: Compute) {}

  private static readonly outputShape: z.ZodType = z.object({
    lineMap: z.array(z.object({})),
    positions: z.array(z.object({})),
    language: z.object({}),
  })

  /** @external-input-exempt 打印线程返回的映射对象在调用边界校验。 */
  private static validOutput(this: void, value: unknown): boolean {
    return TsViewConversionAdapter.outputShape.safeParse(value).success
  }

  /**
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public async print(
    context: BescriptDeviceContext,
    basis: ConversionBasisData,
    references: readonly string[],
    executionTarget: TsPrintInput['executionTarget'] = Option.none(),
  ): Promise<TsViewOutput> {
    const { text, mappings }: TsPrintResult = await this.compute.run(
      ComputePayload.tsPrint,
      /**
       * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
       */
      (): string => {
        const input: TsPrintInput = {
          ...DevicePrintInput.prepare(context, basis),
          references,
          executionTarget,
        }
        return JSON.stringify(input)
      },
    )
    return {
      text,
      ...TsPrintWire.decode(
        mappings,
        z.custom<Omit<TsViewOutput, 'text'>>(TsViewConversionAdapter.validOutput),
      ),
    }
  }

  /**
   * @anchor ts-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').Failure<string, object>} 视图路径不符合工程相对路径规范。
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public async toTs(
    device: TsViewSource,
    viewRelativePath: string,
    references: readonly string[],
    executionTarget: TsPrintInput['executionTarget'],
  ): Promise<TsViewEntity> {
    const paths: readonly string[] = [
      ...references,
      ...Option.toArray(
        Option.flatMap(
          device.conversionBasis.identity.internalCore,
          (
            core: Option.Option.Value<ConversionBasisData['identity']['internalCore']>,
          ): Option.Option<string> => core.carrierViewRelativePath,
        ),
      ),
    ]
    const directory: string = posix.dirname(WorkspacePaths.require(viewRelativePath))
    const view: TsViewOutput = await this.print(
      device.context,
      device.conversionBasis,
      paths.map((relativePath: string): string => posix.relative(directory, relativePath)),
      executionTarget,
    )
    return new TsViewEntity(
      device.id,
      viewRelativePath,
      device.baseline,
      view,
      ConversionBasis.validatePlatform(device.conversionBasis),
    )
  }

  private static mapGroups(
    groups: BescriptDeviceContext['scriptGroups'],
    convert: (entry: DeviceFunction) => DeviceFunction,
  ): BescriptDeviceContext['scriptGroups'] {
    return groups.map((group: ScriptGroup<DeviceFunction>): ScriptGroup<DeviceFunction> => ({
      kind: group.kind,
      eventName: group.eventName,
      entries: group.entries.map(convert),
    }))
  }

  /**
   * @anchor ts-service-contract
   * @throws {import('../../../../../foundation/failures/Failure.ts').QuillKitException} 工作区失败。
   */
  public async fromTs(
    view: TsViewEntity,
    updatedText: string,
    baseline: DeviceEntity,
    edits: Option.Option<readonly TsTextEdit[]>,
  ): Promise<DeviceEntity> {
    if (updatedText === view.text) return baseline
    const sources: Map<string, DeviceFunction['ast']> = new Map()
    const context: BescriptDeviceContext = {
      metadata: baseline.context.metadata,
      globalVariables: baseline.context.globalVariables,
      scriptGroups: TsViewConversionAdapter.mapGroups(
        baseline.context.scriptGroups,
        ({ binding, ast }: DeviceFunction): DeviceFunction => {
          sources.set(binding.sourceRelativePath, ast)
          return {
            binding,
            ast: {
              header: ast.header,
              nodes: ast.nodes,
              source: Option.none(),
              version: ast.version,
              sourceText: '',
            },
          }
        },
      ),
    }
    const output: string = await this.compute.run(
      ComputePayload.tsRevise,
      (): TsRevisionMessage => {
        const conversion: ConversionBasisData = baseline.conversionBasis
        const methods: ConversionBasisData['methods'] = conversion.methods
        const basis: TsRevisionInput['basis'] = {
          identity: conversion.identity,
          targets: conversion.targets,
          types: conversion.types,
          events: conversion.events,
          enums: conversion.enums,
          canvasReferences: conversion.canvasReferences,
          imageSlices: conversion.imageSlices,
        }
        const input: TsRevisionInput = {
          original: {
            text: view.text,
            lineMap: view.lineMap.flatMap(
              ({ view, statement }: TsLineMapping): TsRevisionInput['original']['lineMap'] =>
                Option.isSome(statement) ? [{ view: { start: view.start }, statement }] : [],
            ),
          },
          updated: updatedText,
          edits,
          basis,
          context,
        }
        return { revision: JSON.stringify(input), methods: JSON.stringify(methods) }
      },
    )
    const result: TsRevisionResult = TsPrintWire.decode(
      output,
      z.object({
        context: z.object({
          scriptGroups: z.custom<BescriptDeviceContext['scriptGroups']>(Array.isArray),
          globalVariables: z.custom<BescriptDeviceContext['globalVariables']>(Array.isArray),
        }),
        imageSliceEdits: z.custom<TsRevisionResult['imageSliceEdits']>(Array.isArray),
      }),
    )
    return baseline.withContext(
      {
        metadata: baseline.context.metadata,
        globalVariables: result.context.globalVariables,
        scriptGroups: TsViewConversionAdapter.mapGroups(
          result.context.scriptGroups,
          (item: DeviceFunction): DeviceFunction => {
            const original: Option.Option<DeviceFunction['ast']> = Option.fromUndefinedOr(
              sources.get(item.binding.sourceRelativePath),
            )
            if (Option.isNone(original)) return item
            return {
              binding: item.binding,
              ast: {
                header: item.ast.header,
                nodes: item.ast.nodes,
                source: original.value.source,
                version: item.ast.version,
                sourceText: original.value.sourceText,
              },
            }
          },
        ),
      },
      result.imageSliceEdits,
    )
  }
}
