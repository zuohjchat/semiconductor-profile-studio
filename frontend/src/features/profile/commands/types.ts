import type { GeometryErrorCode } from '../geometry/types'
import type { ProfileNode, ProvenanceSource, ReferenceImage, ScaleMode } from '../document/types'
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
  | { type: 'artboard.calibrate_scale'; artboardId?: string; pxPerUm: number; unit: 'um' | 'nm'; scaleMode: 'calibrated' | 'engineering_schematic' }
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

export interface DispatchOptions {
  provenance?: ProvenanceSource
  label?: string
  skipHistory?: boolean
}

export interface CommandError {
  ok: false
  code: GeometryErrorCode | 'NOT_FOUND' | 'LOCKED' | 'INVALID_COMMAND' | 'PROVENANCE_PROTECTED' | 'DUPLICATE_ID'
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
