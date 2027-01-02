import type { BezierAnchor, BranchLockMode, FilmRegion } from '../geometry/types'
import type { PublicationStyle } from '../materials/catalog'

export const SPROFILE_SCHEMA_VERSION = '1.0.0'

export type ScaleMode = 'schematic' | 'calibrated' | 'engineering_schematic'

export type ProvenanceSource =
  | 'external_paper'
  | 'synthetic_template'
  | 'ai_candidate'
  | 'manual_trace'
  | 'user_specified'
  | 'enterprise_spec'
  | 'approved'

export interface ProvenanceRecord {
  source: ProvenanceSource
  note?: string
  updatedAt?: string
  lockedByUser?: boolean
}

export type SpecUnit = 'nm' | 'um' | 'A' | 'deg' | 'ratio'

export interface MeasurementObservation {
  id?: string
  value: number
  unit: SpecUnit
  source: string
  calibrated?: boolean
  location?: string
  note?: string
  recordedAt?: string
}

export interface EngineeringSpec {
  nominal?: number
  min?: number
  max?: number
  unit: SpecUnit
  /** Independent actual design value separated from requirement bounds (HD-24 / 4.1) */
  designValue?: number
  /** Optional location/direction/datum metadata for cross-layer design checks */
  location?: string
  sourceRef?: string
  version?: string
  sharedVarId?: string | null
  provenance?: ProvenanceRecord
  /** Legacy single measurement record (kept for backward compatibility) */
  measurement?: MeasurementObservation
  /** Passive external measurement observations (never overwrites design spec) */
  measurements?: MeasurementObservation[]
}

export type DimensionFeatureKind =
  | 'layer_thickness'
  | 'trench_depth'
  | 'trench_top_width'
  | 'trench_bottom_width'
  | 'trench_radius'
  | 'trench_taper_angle'
  | 'trench_sidewall_oxide'
  | 'trench_bottom_oxide'
  | 'branch_length'
  | 'branch_angle'
  | 'branch_entry_width'
  | 'branch_tip_width'
  | 'implant_depth'
  | 'implant_width'
  | 'spacing'
  | 'pitch'
  | 'manual'

export type DimensionLocation =
  | 'left_sidewall'
  | 'right_sidewall'
  | 'bottom'
  | 'top'
  | 'center'
  | 'left'
  | 'right'
  | 'between'
  | 'custom'

export type DimensionStatus = 'ok' | 'missing_spec' | 'detached' | 'needs_anchor'

export interface DimensionGroup {
  id: string
  name: string
  visible: boolean
  color?: string
  order?: number
}

export interface SharedSpecVariable {
  id: string
  name: string
  nominal?: number
  min?: number
  max?: number
  unit: SpecUnit
  note?: string
}

export interface ModuleInstanceRef {
  moduleId: string
  moduleName: string
  versionNum: number
  instanceId: string
  slotKey: string
  overrides: Record<string, number | string | boolean>
}

export interface ArtboardStyleOverrides {
  fontFamily?: string
  fontSize?: number
  strokeWidth?: number
  showLegend?: boolean
  nonUniformHint?: boolean
}

export interface NodeBase {
  id: string
  type: ProfileNodeType
  name: string
  parentId?: string | null
  visible: boolean
  locked: boolean
  provenance?: ProvenanceRecord
  /** Disambiguation context shown in Structure Tree (e.g. Gate / Source / Branch) */
  roleTag?: string
  /** Engineering truth specs separated from visual canvas dimensions */
  specs?: Record<string, EngineeringSpec>
  /** Pinned Process Module reference (absent for standalone / independent clones) */
  moduleRef?: ModuleInstanceRef
}

export type ProfileNodeType =
  | 'layer'
  | 'trench'
  | 'branch'
  | 'implant'
  | 'path'
  | 'group'
  | 'arrowGroup'
  | 'callout'
  | 'dimension'
  | 'insetZoom'
  | 'breakLine'
  | 'sectionLine'

export interface LayerNode extends NodeBase {
  type: 'layer'
  x: number
  y: number
  w: number
  h: number
  mat: string
  label: string
  thin: boolean
  physicalSpec?: string
}

export interface TrenchNode extends NodeBase {
  type: 'trench'
  x: number
  y: number
  w: number
  h: number
  taper: number
  radius: number
  oxideThick: number
  bottomEtch: boolean
  splitPoly: boolean
  stepped?: { depthRatio: number; inset: number }
  oxideMat: string
  fillMat: string
  lowerFillMat: string
  fillHeightRatio: number
  removedFilmRegions?: FilmRegion[]
}

export interface BranchNode extends NodeBase {
  type: 'branch'
  originX: number
  originY: number
  angleDeg: number
  length: number
  entryW: number
  tipW: number
  lockMode: BranchLockMode
  oxideThick: number
  oxideMat: string
  fillMat: string
  attachTrenchId?: string | null
}

export interface ImplantNode extends NodeBase {
  type: 'implant'
  x: number
  y: number
  w: number
  h: number
  radius: number
  mat: string
  label: string
}

export interface FreePathNode extends NodeBase {
  type: 'path'
  anchors: BezierAnchor[]
  closed: boolean
  mat: string
  strokeOnly?: boolean
  label?: string
  /** Original parametric snapshot for undoable Convert-to-Path */
  convertedFrom?: { type: string; params: Record<string, unknown> }
}

export interface GroupNode extends NodeBase {
  type: 'group'
  childIds: string[]
  collapsed?: boolean
}

export interface ArrowGroupNode extends NodeBase {
  type: 'arrowGroup'
  x: number
  y: number
  w: number
  h: number
  count: number
  label: string
}

export interface CalloutNode extends NodeBase {
  type: 'callout'
  x: number
  y: number
  tx: number
  ty: number
  text: string
  targetNodeId?: string
}

export interface DimensionNode extends NodeBase {
  type: 'dimension'
  x1: number
  y1: number
  x2: number
  y2: number
  label: string
  targetNodeId?: string
  secondaryTargetNodeId?: string
  targetParam?: string
  featureKind?: DimensionFeatureKind
  location?: DimensionLocation
  autoSync?: boolean
  dimNumber?: string
  manualNumber?: boolean
  dimGroupId?: string | null
  labelX?: number
  labelY?: number
  manualLabelPos?: boolean
  manualLabelText?: boolean
  displayName?: string
  showName?: boolean
  precision?: number
  status?: DimensionStatus
  statusReason?: string
  autoKey?: string
}

export interface InsetZoomNode extends NodeBase {
  type: 'insetZoom'
  /** Source capture box on the structure */
  x: number
  y: number
  w: number
  h: number
  /** Magnified callout lens position and size */
  viewX: number
  viewY: number
  viewW: number
  viewH: number
  zoom: number
  label: string
}

export interface BreakLineNode extends NodeBase {
  type: 'breakLine'
  x1: number
  y1: number
  x2: number
  y2: number
  orientation: 'horizontal' | 'vertical'
  amplitude: number
}

export interface SectionLineNode extends NodeBase {
  type: 'sectionLine'
  x1: number
  y1: number
  x2: number
  y2: number
  label: string
  kind: 'section' | 'center'
}

export type ProfileNode =
  | LayerNode
  | TrenchNode
  | BranchNode
  | ImplantNode
  | FreePathNode
  | GroupNode
  | ArrowGroupNode
  | CalloutNode
  | DimensionNode
  | InsetZoomNode
  | BreakLineNode
  | SectionLineNode

export interface StructuralBinding {
  id: string
  sourceId: string
  targetId: string
  edgeSegmentId?: string
  offset?: number
  constraint?: 'collinear' | 'symmetric' | 'attached' | 'fixed_depth'
  detached?: boolean
}

export interface ReferenceImage {
  imageId?: string
  pixelWidth?: number
  pixelHeight?: number
  distorted?: boolean
  dataUrl: string
  name?: string
  x: number
  y: number
  w: number
  h: number
  opacity: number
  rotation: number
  locked: boolean
  visible: boolean
}

export interface Artboard {
  id: string
  name: string
  subtitle?: string
  width: number
  height: number
  scaleMode: ScaleMode
  calibration?: import('./sem').Calibration
  referenceImage?: ReferenceImage | null
  styleOverrides?: ArtboardStyleOverrides
  nodeIds: string[]
}

export interface SavedComponent {
  id: string
  name: string
  nodes: ProfileNode[]
  bindings: StructuralBinding[]
}

export interface ProfileDocument {
  schemaVersion: string
  id: string
  name: string
  updatedAt: string
  pubStyle: PublicationStyle
  activeArtboardId: string
  artboards: Artboard[]
  nodes: Record<string, ProfileNode>
  bindings: StructuralBinding[]
  components: SavedComponent[]
  sharedSpecs?: Record<string, SharedSpecVariable>
  dimensionGroups?: DimensionGroup[]
  /** Optional Phase 4 Wave 1 multi-step process timeline model */
  processFlow?: import('../process/types').ProcessFlowModel
  /** Optional Phase 4 Wave 1 design specification check rules (single-doc, per-step, cross-layer, final) */
  designChecks?: import('../process/types').DesignSpecRule[]
  provenance: ProvenanceRecord
}
