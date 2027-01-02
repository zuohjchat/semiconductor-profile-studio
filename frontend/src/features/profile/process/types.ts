import type { ProfileNode, SpecUnit, StructuralBinding } from '../document/types'
import type { SemanticCommand } from '../commands/types'

export interface ProductRef {
  productCode?: string
  platformTag?: string
  deviceStructure?: string
}

export interface CrossSectionDef {
  id: string
  name: string
  label?: string
  baseArtboardId?: string
}

export type ProcessStepMode =
  | 'pending'
  | 'carry_forward'
  | 'delta_commands'
  | 'checkpoint'
  | 'manual_override'

export type StepSyncState =
  | 'synced'
  | 'affected'
  | 'needs_review'
  | 'pending'
  | 'error'

export interface StepCheckpointSnapshot {
  nodeIds: string[]
  nodes: Record<string, ProfileNode>
  bindings: StructuralBinding[]
}

export interface StepSectionState {
  sectionId: string
  mode: ProcessStepMode
  /** Deterministic semantic commands applied on top of upstream state */
  commands?: SemanticCommand[]
  /** Independent checkpoint or protected manual result */
  checkpoint?: StepCheckpointSnapshot
  /** Explicit upstream step instance IDs (defaults to previous valid step in order) */
  upstreamStepIds?: string[]
  /** Marks an independent branch unaffected by unrelated upstream edits */
  independentBranch?: boolean
  syncState?: StepSyncState
  syncReason?: string
  manualConfirmed?: boolean
  note?: string
}

export interface ProcessStepInstance {
  /** Stable identity independent of order, stepCode, or name */
  id: string
  /** Optional stable source key from Excel/CSV for safe re-import matching */
  sourceKey?: string
  /** Preserves leading zeros (e.g. "0010", "S010") */
  stepCode: string
  /** Duplicate station names are allowed */
  name: string
  order: number
  category?: string
  keyStep?: boolean
  sourceRow?: number
  sourceSheet?: string
  rawParams?: Record<string, string | number>
  rawUnit?: string
  sourceNote?: string
  /** Per cross-section state keyed by CrossSectionDef.id */
  sections: Record<string, StepSectionState>
}

export interface ProcessVariant {
  id: string
  name: string
  baseVariantId?: string
  baseRevisionNote?: string
  createdAt: string
  /** Variant-local overrides: stepOverrides[stepId][sectionId] */
  stepOverrides: Record<string, Record<string, Partial<StepSectionState>>>
}

export interface ProcessFlowModel {
  id: string
  name: string
  product?: ProductRef
  sections: CrossSectionDef[]
  activeSectionId: string
  variants: ProcessVariant[]
  activeVariantId: string
  /** Current active step ID or 'final' */
  activeStepId: string
  viewPhase: 'after' | 'before' | 'delta'
  steps: ProcessStepInstance[]
  sourceFile?: {
    name: string
    sheet?: string
    importedAt: string
    rowCount: number
  }
}

export type DesignSpecScope = 'single_doc' | 'step_before' | 'step_after' | 'final'
export type DesignSpecExprKind = 'single_value' | 'sum' | 'difference' | 'distance'

export interface DesignFeatureRef {
  /** Optional explicit step instance ID for cross-step reference */
  stepId?: string
  /** Explicit step phase (independent of stepId): 'before' (進站) or 'after' (出站) */
  phase?: 'before' | 'after'
  /** Required to match across terms in cross-layer arithmetic */
  sectionId?: string
  /** Stable node ID (or empty when constantOffset is used) */
  nodeId?: string
  /** Parameter key (e.g. thickness, depth, oxideThick) */
  paramKey?: string
  /** Explicit location key (must match for same-location stack arithmetic) */
  location?: string
  /** Explicit direction (vertical | horizontal | normal) */
  direction?: 'vertical' | 'horizontal' | 'normal'
  /** Explicit datum reference (e.g. wafer_top, trench_bottom) */
  datum?: string
  label?: string
  /** Known engineering constant (e.g. fixed etch removal 120 nm or deposition +100 nm) */
  constantOffset?: {
    value: number
    unit: SpecUnit
    label?: string
    source?: string
  }
}

export interface DesignSpecTerm {
  ref: DesignFeatureRef
  sign: 1 | -1
}

export interface DesignSpecRule {
  id: string
  name: string
  scope: DesignSpecScope
  stepId?: string
  sectionId?: string
  exprKind: DesignSpecExprKind
  terms: DesignSpecTerm[]
  min?: number
  max?: number
  nominal?: number
  unit: SpecUnit
  sourceRef?: string
  version?: string
  enabled?: boolean
}

export type DesignCheckStatus =
  | 'pass'
  | 'ng'
  | 'needs_review'
  | 'insufficient_data'
  | 'reference_only'
  | 'not_applicable'

export interface DesignCheckSourceRef {
  stepId?: string
  stepCode?: string
  nodeId?: string
  paramKey?: string
  label: string
  valueText?: string
}

export interface DesignCheckResult {
  ruleId: string
  ruleName: string
  scope: DesignSpecScope
  stepId?: string
  stepCode?: string
  stepName?: string
  sectionId?: string
  status: DesignCheckStatus
  actualValue?: number
  unit: SpecUnit
  min?: number
  max?: number
  nominal?: number
  deltaToNominal?: number
  violationAmount?: number
  violationSide?: 'above' | 'below'
  reason: string
  expressionText: string
  sourceRefs: DesignCheckSourceRef[]
}

export interface DesignCheckSummary {
  results: DesignCheckResult[]
  ngCount: number
  needsReviewCount: number
  insufficientCount: number
  referenceOnlyCount: number
  passCount: number
  applicableCheckedCount: number
  finalNgCount: number
  intermediateNgCount: number
  /** Only true when applicableCheckedCount > 0 and all applicable checks passed */
  allCheckedPassed: boolean
  statusBanner: string
}

export interface DesignCheckChangeDelta {
  newNg: DesignCheckResult[]
  persistentNg: DesignCheckResult[]
  resolvedNg: DesignCheckResult[]
  needsReview: DesignCheckResult[]
  summaryText: string
}
