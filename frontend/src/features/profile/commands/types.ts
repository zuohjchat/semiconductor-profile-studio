import type { GeometryErrorCode } from '../geometry/types'
import type { ProfileNode, ProvenanceSource, ScaleMode } from '../document/types'
import type { PublicationStyle } from '../materials/catalog'

export type SemanticCommand =
  | { type: 'doc.rename'; name: string }
  | { type: 'doc.set_scale_mode'; artboardId?: string; scaleMode: ScaleMode }
  | { type: 'doc.create_artboard'; name: string; copyFromId?: string; scaleMode?: ScaleMode }
  | { type: 'style.set_publication'; preset: PublicationStyle }
  | { type: 'node.add'; node: ProfileNode; artboardId?: string }
  | { type: 'node.update'; id: string; patch: Partial<ProfileNode> }
  | { type: 'node.delete'; ids: string[] }
  | { type: 'node.duplicate'; ids: string[]; offsetX?: number; offsetY?: number }
  | { type: 'node.array_horizontal'; ids: string[]; count: number; pitch: number }
  | { type: 'node.mirror_horizontal'; ids: string[]; axisX?: number }
  | { type: 'node.group'; ids: string[]; name?: string }
  | { type: 'node.ungroup'; groupId: string }
  | { type: 'node.convert_to_path'; id: string }
  | { type: 'trench.remove_film_region'; id: string; region: 'bottom' | 'restore_bottom' }
  | { type: 'node.align'; ids: string[]; mode: 'left' | 'centerX' | 'top' | 'distributeH' }

export interface DispatchOptions {
  provenance?: ProvenanceSource
  label?: string
  skipHistory?: boolean
}

export interface CommandError {
  ok: false
  code: GeometryErrorCode | 'NOT_FOUND' | 'LOCKED' | 'INVALID_COMMAND' | 'PROVENANCE_PROTECTED'
  reason: string
  targetId?: string
  maxValidThickness?: number
}

export interface CommandSuccess {
  ok: true
  createdIds?: string[]
  affectedIds?: string[]
  warnings?: string[]
}

export type CommandResult = CommandSuccess | CommandError
