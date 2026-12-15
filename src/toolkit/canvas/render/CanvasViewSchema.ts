import type {
  LayoutFields,
  BoxFields,
  FillFields,
  MaskFields,
  ChildLayoutFields,
  ShadowOutlineFields,
  ButtonFields,
  TextStyleFields,
  LabelFields,
  TextEffectFields,
  InputFields,
  RawImageFields,
  SpineFields,
  ScrollFields,
} from './CanvasTypesBase.ts'

/** @anchor canvas-render-schema-dts */
export interface UIRectSchema
  extends LayoutFields, BoxFields, FillFields, MaskFields, ChildLayoutFields, ShadowOutlineFields {}
/** @anchor canvas-render-schema-dts */
export interface UIButtonSchema
  extends LayoutFields, BoxFields, ShadowOutlineFields, TextStyleFields, ButtonFields {}
/** @anchor canvas-render-schema-dts */
export interface UILabelSchema
  extends LayoutFields, ShadowOutlineFields, TextStyleFields, LabelFields {}
/** @anchor canvas-render-schema-dts */
export interface TextProSchema
  extends LayoutFields, ShadowOutlineFields, TextStyleFields, TextEffectFields {}
/** @anchor canvas-render-schema-dts */
export interface UIInputSchema
  extends
    LayoutFields,
    Pick<BoxFields, 'color'>,
    ShadowOutlineFields,
    Pick<TextStyleFields, 'fontSize' | 'textAlignment'>,
    InputFields {}
/** @anchor canvas-render-schema-dts */
export interface UIRawImageSchema extends LayoutFields, ShadowOutlineFields, RawImageFields {}
/** @anchor canvas-render-schema-dts */
export interface UISpineSchema extends LayoutFields, ShadowOutlineFields, SpineFields {}
/** @anchor canvas-render-schema-dts */
export interface ScrollRectSchema extends UIRectSchema, ScrollFields {}

/** @anchor canvas-render-schema-dts */
export interface CanvasUISchema {
  readonly UIRect: UIRectSchema
  readonly UIButton: UIButtonSchema
  readonly UILabel: UILabelSchema
  readonly TextPro: TextProSchema
  readonly UIInput: UIInputSchema
  readonly UIRawImage: UIRawImageSchema
  readonly UISpine: UISpineSchema
  readonly ScrollRect: ScrollRectSchema
}
