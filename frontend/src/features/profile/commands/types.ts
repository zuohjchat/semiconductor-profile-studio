import type { GeometryErrorCode } from '../geometry/types'
import type {
  ArtboardStyleOverrides,
  EngineeringSpec,
  ProfileNode,
  ProvenanceSource,
  ReferenceImage,
  ScaleMode,
  SpecUnit,
  StructuralBinding,
} from '../document/types'
import type { PublicationStyle } from '../materials/catalog'

export type BooleanOp = 'union' | 'subtract' | 'intersect' | 'exclude'
export type ZOrderDirection = 'up' | 'down' | 'top' | 'bottom'

export type SemanticCommand =
  | { type: 'doc.rename'; name: string }
  | { type: 'doc.set_scale_mode'; artboardId?: string; scaleMode: ScaleMode }
  | { type: 'doc.create_artboard'; name: string; copyFromId?: string; scaleMode?: ScaleMode }
  | { type: 'doc.rename_artboard'; artboardId: string; name: string; subtitle?: string }
  | { type: 'doc.delete_artboard'; artboardId: string }
  | { type: 'doc.auto_tidy'; artboardId?: string }
  | { type: 'artboard.set_reference'; artboardId?: string; reference: ReferenceImage | null }
  | { type: 'artboard.update_reference'; artboardId?: string; patch: Partial<ReferenceImage> }
  | { type: 'artboard.calibrate_scale'; points?: import('../document/sem').Pair; length?: number; artboardId?: string; pxPerUm: number; unit: 'um' | 'nm'; scaleMode: 'calibrated' | 'engineering_schematic' }
  | { type: 'style.set_publication'; preset: PublicationStyle }
  | { type: 'node.add'; node: ProfileNode; artboardId?: string }
  | { type: 'node.update'; id: string; patch: Partial<ProfileNode> }
  | { type: 'node.delete'; ids: string[] }
  | { type: 'node.duplicate'; ids: string[]; offsetX?: number; offsetY?: number }
  | { type: 'node.array_horizontal'; ids: string[]; count: number; pitch: number }
  | { type: 'node.mirror_horizontal'; ids: string[]; axisX?: number }
  | { type: 'node.group'; ids: string[]; name?: string }
  | { type: 'node.create_group'; name?: string; artboardId?: string }
  | { type: 'node.ungroup'; groupId: string }
  | { type: 'node.set_parent'; id: string; parentId: string | null }
  | { type: 'node.reorder'; id: string; targetIndex: number; artboardId?: string }
  | { type: 'node.z_order'; ids: string[]; direction: ZOrderDirection; artboardId?: string }
  | { type: 'node.convert_to_path'; id: string }
  | { type: 'node.boolean'; ids: string[]; op: BooleanOp }
  | { type: 'trench.remove_film_region'; id: string; region: 'bottom' | 'restore_bottom' }
  | { type: 'node.align'; ids: string[]; mode: 'left' | 'centerX' | 'top' | 'distributeH' }
  | { type: 'component.save'; name: string; ids: string[] }
  | { type: 'component.insert'; componentId: string; x?: number; y?: number; artboardId?: string }
  | { type: 'component.delete'; componentId: string }
  | { type: 'spec.set'; nodeId: string; paramKey: string; spec: EngineeringSpec | null }
  | {
      type: 'spec.create_shared'
      varId?: string
      name: string
      nominal?: number
      min?: number
      max?: number
      unit: SpecUnit
      note?: string
      bindTargets?: Array<{ nodeId: string; paramKey: string }>
    }
  | {
      type: 'spec.update_shared'
      varId: string
      name?: string
      nominal?: number
      min?: number
      max?: number
      unit?: SpecUnit
    }
  | { type: 'spec.bind_shared'; nodeId: string; paramKey: string; varId: string }
  | { type: 'spec.unbind_shared'; nodeId: string; paramKey: string }
  | {
      type: 'artboard.sync_style'
      sourceArtboardId: string
      targetArtboardIds: string[]
      pubStyle?: PublicationStyle
      styleOverrides?: ArtboardStyleOverrides
      syncAnnotations?: boolean
    }
  | {
      type: 'module.insert'
      moduleId: string
      moduleName: string
      versionNum: number
      mode: 'pinned' | 'clone'
      nodes: ProfileNode[]
      bindings?: StructuralBinding[]
      x?: number
      y?: number
      artboardId?: string
    }
  | { type: 'module.set_override'; instanceId: string; paramKey: string; value: number | string | boolean }
  | { type: 'module.clear_override'; instanceId: string; paramKey: string; defaultValue?: number | string | boolean }
  | {
      type: 'module.upgrade_instance'
      instanceId: string
      targetVersionNum: number
      newDefaults: Record<string, number | string | boolean>
      preservedOverrides?: Record<string, number | string | boolean>
    }
  | { type: 'dim_group.create'; id?: string; name: string; color?: string; visible?: boolean }
  | { type: 'dim_group.update'; id: string; name?: string; color?: string; visible?: boolean }
  | { type: 'dim_group.delete'; id: string; reassignToGroupId?: string | null }
  | { type: 'dim_group.set_visibility'; visibility: Record<string, boolean> }
  | { type: 'dim.assign_group'; ids: string[]; dimGroupId: string | null }
  | {
      type: 'dim.auto_generate'
      artboardId?: string
      targetIds?: string[]
      candidateKeys?: string[]
      defaultGroupId?: string | null
      includeMissingSpec?: boolean
      overrideSpecs?: Record<string, EngineeringSpec>
    }
  | {
      type: 'spec.add_measurement'
      nodeId: string
      paramKey: string
      measurement: import('../document/types').MeasurementObservation
    }
  | {
      type: 'spec.remove_measurement'
      nodeId: string
      paramKey: string
      measurementId: string
    }

export interface DispatchOptions {
  seed?: string
  provenance?: ProvenanceSource
  label?: string
  skipHistory?: boolean
}

export interface CommandError {
  ok: false
  code:
    | GeometryErrorCode
    | 'NOT_FOUND'
    | 'LOCKED'
    | 'INVALID_COMMAND'
    | 'PROVENANCE_PROTECTED'
    | 'DUPLICATE_ID'
    | 'SPEC_RANGE_INVALID'
    | 'UNIT_MISMATCH'
    | 'MODULE_CONFLICT'
  reason: string
  targetId?: string
  commandIndex?: number
  maxValidThickness?: number
}

export interface CommandSuccess {
  ok: true
  createdIds?: string[]
  affectedIds?: string[]
  warnings?: string[]
}

export type CommandResult = CommandSuccess | CommandError
