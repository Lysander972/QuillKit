import type { FormatEntity } from '../../../../state/entities/formats/FormatEntity.ts'

/** @anchor derived-view-delivery */
export enum ViewKind {
  Canvas = 'canvas',
  Carrier = 'carrier',
  Device = 'device',
  Reference = 'reference',
  Artifact = 'artifact',
}

export interface ViewDefinition {
  readonly kind: ViewKind
  readonly content: () => Promise<FormatEntity>
}

export interface ViewDeclaration {
  readonly definitions: ReadonlyMap<string, ViewDefinition>
  readonly failures: readonly Error[]
}
