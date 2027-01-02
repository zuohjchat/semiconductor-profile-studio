import type { ProfileDocument } from '../document/types'
import type { ProcessFlowModel, ProcessStepInstance, ProcessVariant, StepSectionState } from './types'

export {
  applyReimportDiffToFlow,
  previewReimportSteps,
  type ReimportDiffPreview,
  type ReimportFieldChange,
  type ReimportMatchedItem,
  type ReimportPendingPairingItem,
  type ReimportRemovedItem,
  type ReimportStepInput,
  type ReimportStepPatch,
} from './reimportDiff'

export interface ImpactAnalysis {
  changedStepId: string
  sectionId: string
  variantId: string
  recomputeIds: string[]
  protectedManualIds: string[]
  protectedCheckpointIds: string[]
  skippedIndependentIds: string[]
  pendingIds: string[]
  downstreamOfManualIds: string[]
  summaryText: string
}

export function getSortedSteps(flow: ProcessFlowModel): ProcessStepInstance[] {
  return [...flow.steps].sort((a, b) => a.order - b.order)
}

export function getActiveVariant(flow: ProcessFlowModel, variantId?: string): ProcessVariant | undefined {
  const id = variantId ?? flow.activeVariantId
  return flow.variants.find((v) => v.id === id) ?? flow.variants[0]
}

export function getEffectiveSectionState(
  step: ProcessStepInstance,
  sectionId: string,
  variant?: ProcessVariant,
): StepSectionState {
  const base: StepSectionState = step.sections[sectionId] ?? { sectionId, mode: 'pending', syncState: 'pending' }
  const ov = variant?.stepOverrides?.[step.id]?.[sectionId]
  if (!ov) return base
  return { ...base, ...ov, sectionId }
}

/**
 * Analyze which downstream steps are affected when `changedStepId` is modified.
 * Protects checkpoints, manual_override steps, independent branches, and pending steps.
 */
export function analyzeUpstreamImpact(
  doc: ProfileDocument,
  changedStepId: string,
  sectionId?: string,
  variantId?: string,
): ImpactAnalysis | null {
  const flow = doc.processFlow
  if (!flow) return null
  const secId = sectionId ?? flow.activeSectionId ?? flow.sections[0]?.id
  const variant = getActiveVariant(flow, variantId)
  const sorted = getSortedSteps(flow)
  const startIdx = sorted.findIndex((s) => s.id === changedStepId)
  if (startIdx < 0) return null

  const recomputeIds: string[] = []
  const protectedManualIds: string[] = []
  const protectedCheckpointIds: string[] = []
  const skippedIndependentIds: string[] = []
  const pendingIds: string[] = []
  const downstreamOfManualIds: string[] = []

  const affectedSet = new Set<string>([changedStepId])
  const unverifiedAfterManual = new Set<string>()

  for (let i = startIdx + 1; i < sorted.length; i++) {
    const step = sorted[i]
    const st = getEffectiveSectionState(step, secId, variant)
    const prevStepId = sorted[i - 1].id
    const deps = st.upstreamStepIds && st.upstreamStepIds.length > 0 ? st.upstreamStepIds : [prevStepId]
    const dependsOnAffected = deps.some((d) => affectedSet.has(d))
    const dependsOnUnverified = deps.some((d) => unverifiedAfterManual.has(d))

    if (st.independentBranch && !st.upstreamStepIds?.some((d) => affectedSet.has(d))) {
      skippedIndependentIds.push(step.id)
      continue
    }
    if (!dependsOnAffected) continue

    if (st.mode === 'checkpoint') {
      protectedCheckpointIds.push(step.id)
      continue
    }
    if (st.mode === 'manual_override') {
      protectedManualIds.push(step.id)
      affectedSet.add(step.id)
      unverifiedAfterManual.add(step.id)
      continue
    }
    if (st.mode === 'pending') {
      pendingIds.push(step.id)
      affectedSet.add(step.id)
      unverifiedAfterManual.add(step.id)
      continue
    }
    if (dependsOnUnverified) {
      downstreamOfManualIds.push(step.id)
      affectedSet.add(step.id)
      unverifiedAfterManual.add(step.id)
      continue
    }
    recomputeIds.push(step.id)
    affectedSet.add(step.id)
  }

  const parts: string[] = []
  if (recomputeIds.length) parts.push(`自動重算 ${recomputeIds.length} 站`)
  if (protectedManualIds.length) parts.push(`保護人工站 ${protectedManualIds.length} 站（標為待核對）`)
  if (downstreamOfManualIds.length) parts.push(`人工站下游待核對 ${downstreamOfManualIds.length} 站`)
  if (protectedCheckpointIds.length) parts.push(`獨立基準受保護 ${protectedCheckpointIds.length} 站`)
  if (skippedIndependentIds.length) parts.push(`獨立支線略過 ${skippedIndependentIds.length} 站`)
  if (pendingIds.length) parts.push(`維持待補 ${pendingIds.length} 站`)

  return {
    changedStepId,
    sectionId: secId,
    variantId: variant?.id ?? flow.activeVariantId,
    recomputeIds,
    protectedManualIds,
    protectedCheckpointIds,
    skippedIndependentIds,
    pendingIds,
    downstreamOfManualIds,
    summaryText: parts.length ? parts.join(' · ') : '無下游站點受影響',
  }
}
