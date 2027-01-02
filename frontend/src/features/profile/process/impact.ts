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

export interface ReimportMatchedItem {
  existingId: string
  incoming: ReimportStepInput
  moved: boolean
  modified: boolean
  changes: string[]
  oldOrder: number
  newOrder: number
}

export interface ReimportRemovedItem {
  existing: ProcessStepInstance
  hasDrawingWork: boolean
  hasDesignChecks: boolean
  hasVariantOverrides: boolean
  hasMeasurements: boolean
  workSummary: string[]
}

export interface ReimportDiffPreview {
  matched: ReimportMatchedItem[]
  added: Array<{ incoming: ReimportStepInput; newOrder: number }>
  removed: ReimportRemovedItem[]
  warnings: string[]
  modifiedCount: number
  movedCount: number
  unchangedCount: number
  removedWithWorkCount: number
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

function stepHasMeasurements(step: ProcessStepInstance): boolean {
  for (const sec of Object.values(step.sections ?? {})) {
    for (const node of Object.values(sec.checkpoint?.nodes ?? {})) {
      for (const sp of Object.values(node.specs ?? {})) {
        if (sp.measurement || (sp.measurements && sp.measurements.length > 0)) return true
      }
    }
  }
  return false
}

function inspectRemovedStep(step: ProcessStepInstance, doc?: ProfileDocument): ReimportRemovedItem {
  const workSummary: string[] = []
  let hasDrawingWork = false
  for (const sec of Object.values(step.sections ?? {})) {
    if (sec.mode === 'checkpoint' || sec.mode === 'manual_override' || (sec.mode === 'delta_commands' && (sec.commands?.length ?? 0) > 0)) {
      hasDrawingWork = true
      if (sec.mode === 'manual_override') workSummary.push('人工覆寫圖面')
      else if (sec.mode === 'checkpoint') workSummary.push('獨立基準圖面')
      else workSummary.push(`幾何變更 (${sec.commands?.length ?? 0} 項)`)
    }
  }
  const hasVariantOverrides = Boolean(
    doc?.processFlow?.variants.some((v) => Boolean(v.stepOverrides?.[step.id] && Object.keys(v.stepOverrides[step.id]).length > 0)),
  )
  if (hasVariantOverrides) workSummary.push('實驗方案變體覆寫')

  const hasDesignChecks = Boolean(
    doc?.designChecks?.some(
      (r) => r.stepId === step.id || r.terms.some((t) => t.ref.stepId === step.id),
    ),
  )
  if (hasDesignChecks) workSummary.push('跨層規格檢查引用')

  const hasMeasurements = stepHasMeasurements(step)
  if (hasMeasurements) workSummary.push('外部實測紀錄')

  return {
    existing: step,
    hasDrawingWork,
    hasDesignChecks,
    hasVariantOverrides,
    hasMeasurements,
    workSummary: [...new Set(workSummary)],
  }
}

/**
 * Preview diff when re-importing a step table onto an existing ProcessFlow.
 * Matches by sourceKey first, then (stepCode + name) — never overwrites drawings by row index!
 */
export function previewReimportSteps(
  existingSteps: ProcessStepInstance[],
  incomingRows: ReimportStepInput[],
  doc?: ProfileDocument,
): ReimportDiffPreview {
  const matched: ReimportMatchedItem[] = []
  const added: ReimportDiffPreview['added'] = []
  const warnings: string[] = []
  const usedExisting = new Set<string>()

  const bySourceKey = new Map<string, ProcessStepInstance[]>()
  const byCodeName = new Map<string, ProcessStepInstance[]>()
  const byCodeOnly = new Map<string, ProcessStepInstance[]>()
  for (const s of existingSteps) {
    if (s.sourceKey) {
      const sk = bySourceKey.get(s.sourceKey) ?? []
      sk.push(s)
      bySourceKey.set(s.sourceKey, sk)
    }
    const ck = `${s.stepCode}::${s.name}`
    const arr = byCodeName.get(ck) ?? []
    arr.push(s)
    byCodeName.set(ck, arr)

    const co = byCodeOnly.get(s.stepCode) ?? []
    co.push(s)
    byCodeOnly.set(s.stepCode, co)
  }

  let modifiedCount = 0
  let movedCount = 0
  let unchangedCount = 0

  incomingRows.forEach((row, idx) => {
    const newOrder = idx + 1
    let found: ProcessStepInstance | undefined
    if (row.sourceKey) {
      const skCandidates = (bySourceKey.get(row.sourceKey) ?? []).filter((c) => !usedExisting.has(c.id))
      if (skCandidates.length >= 1) {
        found = skCandidates[0]
      }
    }
    if (!found) {
      const ck = `${row.stepCode}::${row.name}`
      const candidates = (byCodeName.get(ck) ?? []).filter((c) => !usedExisting.has(c.id))
      if (candidates.length === 1) {
        found = candidates[0]
      } else if (candidates.length > 1) {
        found = candidates[0]
        warnings.push(`第 ${row.sourceRow ?? newOrder} 列「${row.stepCode} ${row.name}」有多筆同名同碼站點，已依序配對（原站點識別碼保留）`)
      } else {
        // Fallback: same stepCode uniquely exists (e.g. station renamed or cross-sheet reimport)
        const codeCandidates = (byCodeOnly.get(row.stepCode) ?? []).filter((c) => !usedExisting.has(c.id))
        if (codeCandidates.length === 1) {
          found = codeCandidates[0]
          warnings.push(`第 ${row.sourceRow ?? newOrder} 列站號「${row.stepCode}」名稱由「${found.name}」變更為「${row.name}」，已按唯一站號對應`)
        } else if (codeCandidates.length > 1) {
          warnings.push(`第 ${row.sourceRow ?? newOrder} 列站號「${row.stepCode}」（${row.name}）在原流程有 ${codeCandidates.length} 個同站碼實例且名稱不符，無法自動安全對應，已列為新增`)
        }
      }
    }

    if (found) {
      usedExisting.add(found.id)
      const changes: string[] = []
      if (found.stepCode !== row.stepCode) changes.push(`站號 ${found.stepCode} → ${row.stepCode}`)
      if (found.name !== row.name) changes.push(`站名「${found.name}」→「${row.name}」`)
      if ((found.category ?? '') !== (row.category ?? '') && row.category !== undefined) {
        changes.push(`分類 ${found.category || '無'} → ${row.category || '無'}`)
      }
      if ((found.sourceSheet ?? '') !== (row.sourceSheet ?? '') && row.sourceSheet !== undefined && found.sourceSheet !== undefined) {
        changes.push(`工作表 ${found.sourceSheet} → ${row.sourceSheet}`)
      }
      if (JSON.stringify(found.rawParams ?? null) !== JSON.stringify(row.rawParams ?? null) && row.rawParams !== undefined) {
        changes.push('參數更新')
      }
      const moved = found.order !== newOrder
      const modified = changes.length > 0
      if (modified) modifiedCount++
      if (moved) movedCount++
      if (!modified && !moved) unchangedCount++
      matched.push({
        existingId: found.id,
        incoming: row,
        moved,
        modified,
        changes,
        oldOrder: found.order,
        newOrder,
      })
    } else {
      added.push({ incoming: row, newOrder })
    }
  })

  const removed = existingSteps
    .filter((s) => !usedExisting.has(s.id))
    .map((existing) => inspectRemovedStep(existing, doc))

  const removedWithWorkCount = removed.filter(
    (r) => r.hasDrawingWork || r.hasDesignChecks || r.hasVariantOverrides || r.hasMeasurements,
  ).length

  if (removedWithWorkCount > 0) {
    warnings.push(`偵測到 ${removedWithWorkCount} 個未匹配站點含有既有圖面、規格、量測或實驗變體成果，套用前請確認保留或移除`)
  }

  return {
    matched,
    added,
    removed,
    warnings,
    modifiedCount,
    movedCount,
    unchangedCount,
    removedWithWorkCount,
  }
}
