import type { ProfileNode, SpecUnit } from '../document/types'
import type { DesignCheckStatus, DesignSpecRule, StepCheckpointSnapshot } from '../process/types'
import type { SemanticCommand } from '../commands/types'

export type CompareViewMode = 'side_by_side' | 'curtain' | 'overlay' | 'original'
export type CompareTab = 'final' | 'step' | 'engineering' | 'ng'

export interface CompareSourceRef {
  kind: 'variant' | 'artboard' | 'document' | 'step_phase'
  label: string
  docId?: string
  variantId?: string
  variantName?: string
  revisionLabel?: string
  sectionId?: string
  sectionName?: string
  stepId?: string
  stepCode?: string
  phase?: 'before' | 'after' | 'final'
}

export type NodeDiffStatus =
  | 'added'
  | 'removed'
  | 'geometry_changed'
  | 'material_changed'
  | 'engineering_changed'
  | 'style_only'
  | 'unchanged'

export interface NodeDiffEntry {
  nodeId: string
  nodeName: string
  nodeType: ProfileNode['type']
  status: NodeDiffStatus
  isStructuralChange: boolean
  baselineNode?: ProfileNode
  compareNode?: ProfileNode
  geometryChanges: string[]
  materialChange?: { from: string; to: string }
  engineeringChanges: string[]
  styleOnlyChanges: string[]
  bounds?: { x: number; y: number; w: number; h: number }
}

export type StepDiffStatus =
  | 'added'
  | 'removed'
  | 'moved'
  | 'modified'
  | 'unchanged'
  | 'unmatched_baseline'
  | 'unmatched_compare'

export interface StepDiffEntry {
  stepKey: string
  baselineStepId?: string
  compareStepId?: string
  stepCode: string
  stepName: string
  status: StepDiffStatus
  baselineOrder?: number
  compareOrder?: number
  sectionStatus: 'matched' | 'missing_baseline_section' | 'missing_compare_section'
  hasConfigChange: boolean
  hasGeometryChange: boolean
  hasMaterialChange: boolean
  hasSpecChange: boolean
  hasStyleOnlyChange: boolean
  isManualOverride: boolean
  isIndependentBranch: boolean
  isPending: boolean
  changeTags: string[]
  summary: string
  nodeDiffs: NodeDiffEntry[]
  nodeDiffSummary: { added: number; removed: number; modified: number; styleOnly: number }
  baselineSnapshot?: StepCheckpointSnapshot
  compareSnapshot?: StepCheckpointSnapshot
}

export type EngineeringDiffReliability =
  | 'quantitative'
  | 'uncalibrated'
  | 'anisotropic'
  | 'unmatched_section'
  | 'different_location'
  | 'unit_mismatch'
  | 'insufficient_data'

/** Distinguishes what actually changed in an engineering specification without fabricating numeric deltas. */
export type SpecChangeKind =
  | 'none'
  | 'engineering_value'
  | 'spec_limits'
  | 'version_only'
  | 'unit_expression_only'

export type SpecMappingStatus =
  | 'matched'
  | 'missing_spec'
  | 'added_spec'
  | 'disabled_spec'
  | 'unmatched_spec'

export interface EngineeringDiffItem {
  id: string
  stepId?: string
  stepCode?: string
  sectionId?: string
  nodeId: string
  nodeName: string
  paramKey: string
  featureLabel: string
  sourceKind: 'design_spec' | 'design_check' | 'external_measurement'
  unit: SpecUnit
  baselineValue?: number
  compareValue?: number
  baselineDisplay: string
  compareDisplay: string
  delta?: number
  deltaDisplay: string
  percentDelta?: number
  percentDisplay?: string
  baselineRange?: { min?: number; nominal?: number; max?: number; specVersion?: string }
  compareRange?: { min?: number; nominal?: number; max?: number; specVersion?: string }
  specVersionChanged: boolean
  specChangeKind?: SpecChangeKind
  measurementBaseline?: { value: number; unit: SpecUnit; source?: string }
  measurementCompare?: { value: number; unit: SpecUnit; source?: string }
  reliability: EngineeringDiffReliability
  reliabilityNote?: string
  changed: boolean
}

export type NgDiffCategory =
  | 'new_ng'
  | 'persistent_ng'
  | 'resolved_ng'
  | 'needs_review'
  | 'insufficient_data'
  | 'pass_unchanged'

export type NgCauseKind =
  | 'direct_edit'
  | 'upstream_propagation'
  | 'spec_version_change'
  | 'manual_override'
  | 'missing_data'
  | 'resolved'
  | 'unknown'

export interface NgCauseEvidence {
  stepId?: string
  stepCode?: string
  stepName?: string
  nodeId?: string
  nodeName?: string
  paramKey?: string
  description: string
  evidence: string
}

export interface NgDiffEntry {
  ruleId: string
  ruleName: string
  scope: DesignSpecRule['scope']
  stepId?: string
  stepCode?: string
  sectionId?: string
  category: NgDiffCategory
  causeKind: NgCauseKind
  causeSummary: string
  baselineStatus: DesignCheckStatus
  compareStatus: DesignCheckStatus
  baselineValue?: number
  compareValue?: number
  unit: SpecUnit
  delta?: number
  deltaDisplay?: string
  violationAmount?: number
  violationSide?: 'above' | 'below'
  baselineLimitsText: string
  compareLimitsText: string
  baselineSpecVersion?: string
  compareSpecVersion?: string
  specChangeKind?: SpecChangeKind
  specMappingStatus?: SpecMappingStatus
  rootCauseChain: NgCauseEvidence[]
  targetNodeIds: string[]
}

export interface NgDiffSummary {
  newNg: number
  persistentNg: number
  resolvedNg: number
  needsReview: number
  insufficientData: number
  missingSpecCount: number
  addedSpecCount: number
  disabledSpecCount: number
  unmatchedSpecCount: number
  directEditCount: number
  downstreamNgCount: number
  banner: string
}

export interface DesignCheckVersionDiff {
  ruleId: string
  ruleName: string
  baselineVersion?: string
  compareVersion?: string
  baselineSourceRef?: string
  compareSourceRef?: string
  baselineUnit?: SpecUnit
  compareUnit?: SpecUnit
  baselineLimitsText: string
  compareLimitsText: string
  kind: SpecChangeKind
  limitsEquivalent: boolean
  engineeringValueChanged: boolean
}

export interface StepComparisonScope {
  stepId: string
  stepCode?: string
  stepName?: string
  sectionId?: string
  beforeRuleCount: number
  afterRuleCount: number
  downstreamImpactSummary?: string
  fullFlowExistingNgCount: number
  note: string
}

export interface FinalProductDiff {
  baselineSnapshot: StepCheckpointSnapshot
  compareSnapshot: StepCheckpointSnapshot
  nodeDiffs: NodeDiffEntry[]
  structuralChangeCount: number
  styleOnlyChangeCount: number
  hasEngineeringChanges: boolean
  summaryText: string
}

export interface ComparisonReport {
  baseline: CompareSourceRef
  compare: CompareSourceRef
  sectionId?: string
  sectionName?: string
  sectionMatched: boolean
  sectionWarning?: string
  stepDiffs: StepDiffEntry[]
  finalDiff: FinalProductDiff
  engineeringDiffs: EngineeringDiffItem[]
  ngDiffs: NgDiffEntry[]
  ngSummary: NgDiffSummary
  designCheckVersionDiffs?: DesignCheckVersionDiff[]
  stepScope?: StepComparisonScope
  summaryText: string
  computedAtMs: number
}

export interface StepAdoptionPlan {
  ok: boolean
  blockedReason?: string
  sourceVariantId: string
  targetVariantId: string
  /** When isolating the target, a fresh working variant cloned from targetVariantId receives the adopted steps. */
  baselineVariantId?: string
  workingVariantId?: string
  /** Content fingerprint of the source/target preview; stale plans must be rejected before dispatch. */
  previewFingerprint?: string
  sectionId: string
  selectedStepIds: string[]
  requiredDependencyIds: string[]
  protectedSteps: Array<{ stepId: string; stepCode: string; reason: string }>
  downstreamImpactSummary: string
  commands: SemanticCommand[]
  baseDocUpdatedAt: string
}
