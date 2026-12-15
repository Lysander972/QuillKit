import { Option, Record as EffectRecord } from 'effect'
import { z } from 'zod'
import { sdk } from '../../../../sdk_registry/sdk.ts'
import { CallKind } from '../../format/local_ast/LocalAst.ts'
import type { PlatformMethod } from '../../format/ts_conversion/ConversionBasis.ts'
import { MockRegistration, type SdkMockEntry } from './shared/Registration.ts'
import { SdkMocks as entry1 } from './GlobalFunc/index.mock.ts'
import { SdkMocks as entry2 } from './GlobalFunc/ai.mock.ts'
import { SdkMocks as entry3 } from './GlobalFunc/audio.mock.ts'
import { SdkMocks as entry4 } from './GlobalFunc/bool.mock.ts'
import { SdkMocks as entry5 } from './GlobalFunc/camera.mock.ts'
import { SdkMocks as entry6 } from './GlobalFunc/creatVariable.mock.ts'
import { SdkMocks as entry7 } from './GlobalFunc/create.mock.ts'
import { SdkMocks as entry8 } from './GlobalFunc/danmu.mock.ts'
import { SdkMocks as entry9 } from './GlobalFunc/debug.mock.ts'
import { SdkMocks as entry10 } from './GlobalFunc/dir.mock.ts'
import { SdkMocks as entry11 } from './GlobalFunc/dyn.mock.ts'
import { SdkMocks as entry12 } from './GlobalFunc/editorAnchor.mock.ts'
import { SdkMocks as entry13 } from './GlobalFunc/editorEvent.mock.ts'
import { SdkMocks as entry14 } from './GlobalFunc/file.mock.ts'
import { SdkMocks as entry15 } from './GlobalFunc/float.mock.ts'
import { SdkMocks as entry16 } from './GlobalFunc/float/triangle.mock.ts'
import { SdkMocks as entry17 } from './GlobalFunc/gpui.mock.ts'
import { SdkMocks as entry18 } from './GlobalFunc/guid.mock.ts'
import { SdkMocks as entry19 } from './GlobalFunc/input.mock.ts'
import { SdkMocks as entry20 } from './GlobalFunc/joystick.mock.ts'
import { SdkMocks as entry21 } from './GlobalFunc/keyboard.mock.ts'
import { SdkMocks as entry22 } from './GlobalFunc/layer.mock.ts'
import { SdkMocks as entry23 } from './GlobalFunc/long.mock.ts'
import { SdkMocks as entry24 } from './GlobalFunc/mail.mock.ts'
import { SdkMocks as entry25 } from './GlobalFunc/map.mock.ts'
import { SdkMocks as entry26 } from './GlobalFunc/map/ground.mock.ts'
import { SdkMocks as entry27 } from './GlobalFunc/map/team.mock.ts'
import { SdkMocks as entry28 } from './GlobalFunc/math.mock.ts'
import { SdkMocks as entry29 } from './GlobalFunc/mech.mock.ts'
import { SdkMocks as entry30 } from './GlobalFunc/mouse.mock.ts'
import { SdkMocks as entry31 } from './GlobalFunc/net.mock.ts'
import { SdkMocks as entry32 } from './GlobalFunc/screen.mock.ts'
import { SdkMocks as entry33 } from './GlobalFunc/script.mock.ts'
import { SdkMocks as entry34 } from './GlobalFunc/shader.mock.ts'
import { SdkMocks as entry35 } from './GlobalFunc/string.mock.ts'
import { SdkMocks as entry36 } from './GlobalFunc/system.mock.ts'
import { SdkMocks as entry37 } from './GlobalFunc/time.mock.ts'
import { SdkMocks as entry38 } from './GlobalFunc/tt.mock.ts'
import { SdkMocks as entry39 } from './GlobalFunc/ui.mock.ts'
import { SdkMocks as entry40 } from './GlobalFunc/vector3.mock.ts'
import { SdkMocks as entry41 } from './GlobalFunc/voxel.mock.ts'
import { SdkMocks as entry42 } from './GlobalFunc/webview.mock.ts'
import { SdkMocks as entry43 } from './VarFunc/Bytes.mock.ts'
import { SdkMocks as entry44 } from './VarFunc/Canvas.mock.ts'
import { SdkMocks as entry45 } from './VarFunc/Color.mock.ts'
import { SdkMocks as entry46 } from './VarFunc/Curve.mock.ts'
import { SdkMocks as entry47 } from './VarFunc/Datetime.mock.ts'
import { SdkMocks as entry48 } from './VarFunc/Device.mock.ts'
import { SdkMocks as entry49 } from './VarFunc/Dict.mock.ts'
import { SdkMocks as entry50 } from './VarFunc/Enum.mock.ts'
import { SdkMocks as entry51 } from './VarFunc/Float.mock.ts'
import { SdkMocks as entry52 } from './VarFunc/List.mock.ts'
import { SdkMocks as entry53 } from './VarFunc/Long.mock.ts'
import { SdkMocks as entry54 } from './VarFunc/Mech.mock.ts'
import { SdkMocks as entry55 } from './VarFunc/Player.mock.ts'
import { SdkMocks as entry56 } from './VarFunc/String.mock.ts'
import { SdkMocks as entry57 } from './VarFunc/Struct.mock.ts'
import { SdkMocks as entry58 } from './VarFunc/UI.mock.ts'
import { SdkMocks as entry59 } from './VarFunc/UIAvatar.mock.ts'
import { SdkMocks as entry60 } from './VarFunc/UIButton.mock.ts'
import { SdkMocks as entry61 } from './VarFunc/UIInput.mock.ts'
import { SdkMocks as entry62 } from './VarFunc/UILabel.mock.ts'
import { SdkMocks as entry63 } from './VarFunc/UILine.mock.ts'
import { SdkMocks as entry64 } from './VarFunc/UIRawImage.mock.ts'
import { SdkMocks as entry65 } from './VarFunc/UIRect.mock.ts'
import { SdkMocks as entry66 } from './VarFunc/UISpine.mock.ts'
import { SdkMocks as entry67 } from './VarFunc/Vector3.mock.ts'
import { SdkMocks as entry68 } from './EditorFunc/Device.mock.ts'
import { SdkMocks as entry69 } from './EditorFunc/ObjDevice.mock.ts'
import { SdkMocks as entry70 } from './EditorFunc/ParticleDevice.mock.ts'
import { SdkMocks as entry71 } from './EditorFunc/RepeatDevice.mock.ts'
import { SdkMocks as entry72 } from './EditorFunc/VertexDevice.mock.ts'
import { SdkMocks as entry73 } from './DeviceAction/AreaBuilding.mock.ts'
import { SdkMocks as entry74 } from './DeviceAction/ArrowBuilding.mock.ts'
import { SdkMocks as entry75 } from './DeviceAction/BeamDevice.mock.ts'
import { SdkMocks as entry76 } from './DeviceAction/BillboardDevice.mock.ts'
import { SdkMocks as entry77 } from './DeviceAction/BirthBuilding.mock.ts'
import { SdkMocks as entry78 } from './DeviceAction/BlackholeDevice.mock.ts'
import { SdkMocks as entry79 } from './DeviceAction/CameraDevice.mock.ts'
import { SdkMocks as entry80 } from './DeviceAction/CapsuleDevice.mock.ts'
import { SdkMocks as entry81 } from './DeviceAction/ClientMapLogicDevice.mock.ts'
import { SdkMocks as entry82 } from './DeviceAction/CoreDevice.mock.ts'
import { SdkMocks as entry83 } from './DeviceAction/CubeDevice.mock.ts'
import { SdkMocks as entry84 } from './DeviceAction/DecalDevice.mock.ts'
import { SdkMocks as entry85 } from './DeviceAction/Device2D.mock.ts'
import { SdkMocks as entry86 } from './DeviceAction/Device.mock.ts'
import { SdkMocks as entry87 } from './DeviceAction/ElectricArcDevice.mock.ts'
import { SdkMocks as entry88 } from './DeviceAction/ElectricBallDevice.mock.ts'
import { SdkMocks as entry89 } from './DeviceAction/EnergyShieldDevice.mock.ts'
import { SdkMocks as entry90 } from './DeviceAction/FallingLeavesDevice.mock.ts'
import { SdkMocks as entry91 } from './DeviceAction/FireDevice.mock.ts'
import { SdkMocks as entry92 } from './DeviceAction/FlareDevice.mock.ts'
import { SdkMocks as entry93 } from './DeviceAction/ForceFieldDevice.mock.ts'
import { SdkMocks as entry94 } from './DeviceAction/GalaxyDevice.mock.ts'
import { SdkMocks as entry95 } from './DeviceAction/GasPlanetDevice.mock.ts'
import { SdkMocks as entry96 } from './DeviceAction/IndicatorDevice.mock.ts'
import { SdkMocks as entry97 } from './DeviceAction/JointDevice.mock.ts'
import { SdkMocks as entry98 } from './DeviceAction/LaserDevice.mock.ts'
import { SdkMocks as entry99 } from './DeviceAction/LaserMelee.mock.ts'
import { SdkMocks as entry100 } from './DeviceAction/LightDevice.mock.ts'
import { SdkMocks as entry101 } from './DeviceAction/MagnetDevice.mock.ts'
import { SdkMocks as entry102 } from './DeviceAction/MechShooter.mock.ts'
import { SdkMocks as entry103 } from './DeviceAction/MechSlot.mock.ts'
import { SdkMocks as entry104 } from './DeviceAction/MiscFiresDevice.mock.ts'
import { SdkMocks as entry105 } from './DeviceAction/MiscVFXsDevice.mock.ts'
import { SdkMocks as entry106 } from './DeviceAction/MotorWheel.mock.ts'
import { SdkMocks as entry107 } from './DeviceAction/MuzzleDevice.mock.ts'
import { SdkMocks as entry108 } from './DeviceAction/NebulaDevice.mock.ts'
import { SdkMocks as entry109 } from './DeviceAction/ObjDevice.mock.ts'
import { SdkMocks as entry110 } from './DeviceAction/ParticleDevice.mock.ts'
import { SdkMocks as entry111 } from './DeviceAction/PistonDeviceLine.mock.ts'
import { SdkMocks as entry112 } from './DeviceAction/PistonJoint.mock.ts'
import { SdkMocks as entry113 } from './DeviceAction/PlanetDevice.mock.ts'
import { SdkMocks as entry114 } from './DeviceAction/PrefabDevice.mock.ts'
import { SdkMocks as entry115 } from './DeviceAction/RectDevice.mock.ts'
import { SdkMocks as entry116 } from './DeviceAction/Roter2Device.mock.ts'
import { SdkMocks as entry117 } from './DeviceAction/RoterDevice.mock.ts'
import { SdkMocks as entry118 } from './DeviceAction/SLGLogicDevice.mock.ts'
import { SdkMocks as entry119 } from './DeviceAction/ScanDevice.mock.ts'
import { SdkMocks as entry120 } from './DeviceAction/SlashDevice.mock.ts'
import { SdkMocks as entry121 } from './DeviceAction/SmokeDevice.mock.ts'
import { SdkMocks as entry122 } from './DeviceAction/SpineDevice.mock.ts'
import { SdkMocks as entry123 } from './DeviceAction/SpringDevice.mock.ts'
import { SdkMocks as entry124 } from './DeviceAction/SpriteDevice.mock.ts'
import { SdkMocks as entry125 } from './DeviceAction/SunDevice.mock.ts'
import { SdkMocks as entry126 } from './DeviceAction/SwitchDevice.mock.ts'
import { SdkMocks as entry127 } from './DeviceAction/TextBuilding.mock.ts'
import { SdkMocks as entry128 } from './DeviceAction/TornadoDevice.mock.ts'
import { SdkMocks as entry129 } from './DeviceAction/TrafficLightDevice.mock.ts'
import { SdkMocks as entry130 } from './DeviceAction/TrailDevice.mock.ts'
import { SdkMocks as entry131 } from './DeviceAction/TriggerBuilding.mock.ts'
import { SdkMocks as entry132 } from './DeviceAction/VolumetricLightDevice.mock.ts'
import { SdkMocks as entry133 } from './DeviceAction/WarpDevice.mock.ts'
import { SdkMocks as entry134 } from './DeviceAction/WheelColliderDevice.mock.ts'

interface OwnerRegistration {
  readonly [method: string]: SdkMockEntry
}

interface MockGroups {
  readonly GlobalFunc: OwnerRegistration
  readonly VarFunc: Readonly<Record<keyof typeof sdk.methods.VarFunc, OwnerRegistration>>
  readonly EditorFunc: Readonly<Record<keyof typeof sdk.methods.EditorFunc, OwnerRegistration>>
  readonly DeviceAction: Readonly<Record<keyof typeof sdk.methods.DeviceAction, OwnerRegistration>>
}

interface OwnerMocks {
  get(name: string): ReturnType<ReadonlyMap<string, SdkMockEntry>['get']>
}

interface OwnerIndex {
  get(owner: string): ReturnType<ReadonlyMap<string, OwnerMocks>['get']>
}

export class SdkMockRegistry {
  private constructor() {}

  // jscpd:ignore-start — 声明逐项对应 Registry 属主与命名空间，由 sdk:check 校验。
  private static readonly registrations: MockGroups = {
    GlobalFunc: {
      ...entry1.registration,
      ...entry2.registration,
      ...entry3.registration,
      ...entry4.registration,
      ...entry5.registration,
      ...entry6.registration,
      ...entry7.registration,
      ...entry8.registration,
      ...entry9.registration,
      ...entry10.registration,
      ...entry11.registration,
      ...entry12.registration,
      ...entry13.registration,
      ...entry14.registration,
      ...entry15.registration,
      ...entry16.registration,
      ...entry17.registration,
      ...entry18.registration,
      ...entry19.registration,
      ...entry20.registration,
      ...entry21.registration,
      ...entry22.registration,
      ...entry23.registration,
      ...entry24.registration,
      ...entry25.registration,
      ...entry26.registration,
      ...entry27.registration,
      ...entry28.registration,
      ...entry29.registration,
      ...entry30.registration,
      ...entry31.registration,
      ...entry32.registration,
      ...entry33.registration,
      ...entry34.registration,
      ...entry35.registration,
      ...entry36.registration,
      ...entry37.registration,
      ...entry38.registration,
      ...entry39.registration,
      ...entry40.registration,
      ...entry41.registration,
      ...entry42.registration,
    },
    VarFunc: {
      Bytes: entry43.registration,
      Canvas: entry44.registration,
      Color: entry45.registration,
      Curve: entry46.registration,
      Datetime: entry47.registration,
      Device: entry48.registration,
      Dict: entry49.registration,
      Enum: entry50.registration,
      Float: entry51.registration,
      List: entry52.registration,
      Long: entry53.registration,
      Mech: entry54.registration,
      Player: entry55.registration,
      String: entry56.registration,
      Struct: entry57.registration,
      UI: entry58.registration,
      UIAvatar: entry59.registration,
      UIButton: entry60.registration,
      UIInput: entry61.registration,
      UILabel: entry62.registration,
      UILine: entry63.registration,
      UIRawImage: entry64.registration,
      UIRect: entry65.registration,
      UISpine: entry66.registration,
      Vector3: entry67.registration,
    },
    EditorFunc: {
      Device: entry68.registration,
      ObjDevice: entry69.registration,
      ParticleDevice: entry70.registration,
      RepeatDevice: entry71.registration,
      VertexDevice: entry72.registration,
    },
    DeviceAction: {
      AreaBuilding: entry73.registration,
      ArrowBuilding: entry74.registration,
      BeamDevice: entry75.registration,
      BillboardDevice: entry76.registration,
      BirthBuilding: entry77.registration,
      BlackholeDevice: entry78.registration,
      CameraDevice: entry79.registration,
      CapsuleDevice: entry80.registration,
      ClientMapLogicDevice: entry81.registration,
      CoreDevice: entry82.registration,
      CubeDevice: entry83.registration,
      DecalDevice: entry84.registration,
      Device2D: entry85.registration,
      Device: entry86.registration,
      ElectricArcDevice: entry87.registration,
      ElectricBallDevice: entry88.registration,
      EnergyShieldDevice: entry89.registration,
      FallingLeavesDevice: entry90.registration,
      FireDevice: entry91.registration,
      FlareDevice: entry92.registration,
      ForceFieldDevice: entry93.registration,
      GalaxyDevice: entry94.registration,
      GasPlanetDevice: entry95.registration,
      IndicatorDevice: entry96.registration,
      JointDevice: entry97.registration,
      LaserDevice: entry98.registration,
      LaserMelee: entry99.registration,
      LightDevice: entry100.registration,
      MagnetDevice: entry101.registration,
      MechShooter: entry102.registration,
      MechSlot: entry103.registration,
      MiscFiresDevice: entry104.registration,
      MiscVFXsDevice: entry105.registration,
      MotorWheel: entry106.registration,
      MuzzleDevice: entry107.registration,
      NebulaDevice: entry108.registration,
      ObjDevice: entry109.registration,
      ParticleDevice: entry110.registration,
      PistonDeviceLine: entry111.registration,
      PistonJoint: entry112.registration,
      PlanetDevice: entry113.registration,
      PrefabDevice: entry114.registration,
      RectDevice: entry115.registration,
      Roter2Device: entry116.registration,
      RoterDevice: entry117.registration,
      SLGLogicDevice: entry118.registration,
      ScanDevice: entry119.registration,
      SlashDevice: entry120.registration,
      SmokeDevice: entry121.registration,
      SpineDevice: entry122.registration,
      SpringDevice: entry123.registration,
      SpriteDevice: entry124.registration,
      SunDevice: entry125.registration,
      SwitchDevice: entry126.registration,
      TextBuilding: entry127.registration,
      TornadoDevice: entry128.registration,
      TrafficLightDevice: entry129.registration,
      TrailDevice: entry130.registration,
      TriggerBuilding: entry131.registration,
      VolumetricLightDevice: entry132.registration,
      WarpDevice: entry133.registration,
      WheelColliderDevice: entry134.registration,
    },
  }

  // jscpd:ignore-end

  private static readonly globals: ReadonlyMap<string, SdkMockEntry> = new Map(
    EffectRecord.toEntries(SdkMockRegistry.registrations.GlobalFunc),
  )

  private static readonly groups: ReadonlyMap<CallKind, OwnerIndex> = new Map([
    [CallKind.VariableFunction, SdkMockRegistry.index(SdkMockRegistry.registrations.VarFunc)],
    [CallKind.DeviceFunction, SdkMockRegistry.index(SdkMockRegistry.registrations.EditorFunc)],
    [CallKind.Action, SdkMockRegistry.index(SdkMockRegistry.registrations.DeviceAction)],
  ])

  private static index(owners: Readonly<Record<string, OwnerRegistration>>): OwnerIndex {
    const result: Map<string, OwnerMocks> = new Map()
    for (const [owner, methods] of EffectRecord.toEntries(owners))
      result.set(owner, new Map(EffectRecord.toEntries(methods)))
    return result
  }

  public static entry(
    method: PlatformMethod,
    declarationOwner: Option.Option<string>,
  ): SdkMockEntry {
    if (method.kind === CallKind.Function || method.kind === CallKind.ToolFunction)
      return Option.getOrElse(
        Option.fromUndefinedOr(SdkMockRegistry.globals.get(method.besName)),
        (): SdkMockEntry => MockRegistration.unsupported,
      )
    const owner: string = Option.getOrThrow(
      Option.orElse(declarationOwner, (): Option.Option<string> => method.ownerType),
    )
    const group: OwnerIndex = Option.getOrThrow(
      Option.fromUndefinedOr(SdkMockRegistry.groups.get(method.kind)),
    )
    const entry: Option.Option<SdkMockEntry> = Option.flatMap(
      Option.fromUndefinedOr(group.get(owner)),
      (methods: OwnerMocks): Option.Option<SdkMockEntry> =>
        Option.fromUndefinedOr(methods.get(method.besName)),
    )
    if (Option.isSome(entry)) return entry.value
    if (method.kind === CallKind.VariableFunction && SdkMockRegistry.inheritsUI(owner))
      return Option.getOrElse(
        Option.fromUndefinedOr(group.get('UI')?.get(method.besName)),
        (): SdkMockEntry => MockRegistration.unsupported,
      )
    return MockRegistration.unsupported
  }

  public static support(this: void, method: PlatformMethod, owner: Option.Option<string>): string {
    return SdkMockRegistry.entry(method, owner).support
  }

  private static readonly typeBases: z.ZodType<RegistryTypeBases> = z.object({
    bases: z.array(z.string()).default([]),
  })

  private static inheritsUI(owner: string): boolean {
    for (const [name, definition] of EffectRecord.toEntries(sdk.types)) {
      if (name === owner) return SdkMockRegistry.typeBases.parse(definition).bases.includes('UI')
    }
    return false
  }
}

interface RegistryTypeBases {
  readonly bases: readonly string[]
}
