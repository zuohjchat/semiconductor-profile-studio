import type { ProfileDocument } from '../document/types'
import type { ProcessFlowModel, ProcessStepInstance, ProcessVariant, StepSectionState } from './types'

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

export interface ReimportStepInput {
  sourceKey?: string
  stepCode: string
  name: string
  category?: string
  keyStep?: boolean
  sourceRow?: number
  sourceSheet?: string
  rawParams?: Record<string, string | number>
  rawUnit?: string
  sourceNote?: string
}

export interface ReimportDiffPreview {
  matched: Array<{ existingId: string; incoming: ReimportStepInput; moved: boolean; oldOrder: number; newOrder: number }>
  added: Array<{ incoming: ReimportStepInput; newOrder: number }>
  removed: Array<{ existing: ProcessStepInstance }>
  warnings: string[]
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

/**
 * Preview diff when re-importing a step table onto an existing ProcessFlow.
 * Matches by sourceKey first, then (stepCode + name) — never overwrites drawings by row index!
 */
export function previewReimportSteps(
  existingSteps: ProcessStepInstance[],
  incomingRows: ReimportStepInput[],
): ReimportDiffPreview {
  const matched: ReimportDiffPreview['matched'] = []
  const added: ReimportDiffPreview['added'] = []
  const warnings: string[] = []
  const usedExisting = new Set<string>()

  const bySourceKey = new Map<string, ProcessStepInstance>()
  const byCodeName = new Map<string, ProcessStepInstance[]>()
  for (const s of existingSteps) {
    if (s.sourceKey) bySourceKey.set(s.sourceKey, s)
    const ck = `${s.stepCode}::${s.name}`
    const arr = byCodeName.get(ck) ?? []
    arr.push(s)
    byCodeName.set(ck, arr)
  }

  incomingRows.forEach((row, idx) => {
    const newOrder = idx + 1
    let found: ProcessStepInstance | undefined
    if (row.sourceKey && bySourceKey.has(row.sourceKey) && !usedExisting.has(bySourceKey.get(row.sourceKey)!.id)) {
      found = bySourceKey.get(row.sourceKey)
    } else {
      const ck = `${row.stepCode}::${row.name}`
      const candidates = (byCodeName.get(ck) ?? []).filter((c) => !usedExisting.has(c.id))
      if (candidates.length === 1) {
        found = candidates[0]
      } else if (candidates.length > 1) {
        found = candidates[0]
        warnings.push(`第 ${row.sourceRow ?? newOrder} 列「${row.stepCode} ${row.name}」有多筆同名站點，已依序配對（原站號不變）`)
      }
    }

    if (found) {
      usedExisting.add(found.id)
      matched.push({
        existingId: found.id,
        incoming: row,
        moved: found.order !== newOrder,
        oldOrder: found.order,
        newOrder,
      })
    } else {
      added.push({ incoming: row, newOrder })
    }
  })

  const removed = existingSteps
    .filter((s) => !usedExisting.has(s.id))
    .map((existing) => ({ existing }))

  return { matched, added, removed, warnings }
}
