import type { ProfileDocument } from '../document/types'
import type { ProcessStepInstance } from './types'
import { applyReimportDiffToFlow, computeMatchedPatchAndChanges } from './reimportApply'

export { applyReimportDiffToFlow }

export interface ReimportStepInput {
  sourceKey?: string | null
  sourceKeyExplicit?: boolean
  stepCode: string
  name: string
  category?: string | null
  keyStep?: boolean
  sourceRow?: number
  sourceSheet?: string | null
  rawParams?: Record<string, string | number> | null
  rawUnit?: string | null
  sourceNote?: string | null
}

export interface ReimportFieldChange {
  field: 'stepCode' | 'name' | 'category' | 'keyStep' | 'sourceSheet' | 'sourceNote' | 'sourceKey' | 'rawParams' | 'rawUnit' | 'engineeringValue'
  kind: 'changed' | 'cleared' | 'unit_display_only' | 'engineering_value'
  label: string
  before?: string
  after?: string
}

export interface ReimportStepPatch {
  stepCode: string
  name: string
  order: number
  sourceKey?: string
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
  incomingIndex: number
  incoming: ReimportStepInput
  moved: boolean
  modified: boolean
  hasEngineeringChange: boolean
  changes: string[]
  changeDetails: ReimportFieldChange[]
  nextPatch: ReimportStepPatch
  oldOrder: number
  newOrder: number
}

export interface ReimportRemovedItem {
  existing: ProcessStepInstance
  hasDrawingWork: boolean
  hasDesignChecks: boolean
  hasVariantOverrides: boolean
  hasMeasurements: boolean
  ambiguousCandidate?: boolean
  workSummary: string[]
}

export interface ReimportPendingPairingItem {
  incomingIndex: number
  incoming: ReimportStepInput
  newOrder: number
  candidateExistingIds: string[]
  reason: string
}

export interface ReimportDiffPreview {
  matched: ReimportMatchedItem[]
  added: Array<{ incomingIndex: number; incoming: ReimportStepInput; newOrder: number }>
  removed: ReimportRemovedItem[]
  pendingPairing: ReimportPendingPairingItem[]
  warnings: string[]
  modifiedCount: number
  movedCount: number
  unchangedCount: number
  removedWithWorkCount: number
  pendingPairingCount: number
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

function inspectRemovedStep(step: ProcessStepInstance, doc?: ProfileDocument, ambiguousCandidate = false): ReimportRemovedItem {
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
    ambiguousCandidate,
    workSummary: [...new Set(workSummary)],
  }
}

/**
 * Preview diff when re-importing a step table onto an existing ProcessFlow.
 * Never guesses step identity by occurrence order when sourceKey or (stepCode, name) collides.
 * Ambiguous steps are placed in `pendingPairing` while protecting existing drawings, specs, measurements & variants.
 */
export function previewReimportSteps(
  existingSteps: ProcessStepInstance[],
  incomingRows: ReimportStepInput[],
  doc?: ProfileDocument,
  manualPairings?: Record<number, string>,
): ReimportDiffPreview {
  const matched: ReimportMatchedItem[] = []
  const added: ReimportDiffPreview['added'] = []
  const pendingPairing: ReimportPendingPairingItem[] = []
  const warnings: string[] = []
  const usedExisting = new Set<string>()
  const assignedIncoming = new Map<number, ProcessStepInstance>()
  const ambiguousExistingIds = new Set<string>()

  const existingById = new Map(existingSteps.map((s) => [s.id, s]))

  // 0. Apply explicit manual pairings first (if user resolved ambiguous steps)
  if (manualPairings) {
    for (const [idxStr, existingId] of Object.entries(manualPairings)) {
      const idx = Number(idxStr)
      const ex = existingById.get(existingId)
      if (Number.isInteger(idx) && idx >= 0 && idx < incomingRows.length && ex && !usedExisting.has(ex.id)) {
        assignedIncoming.set(idx, ex)
        usedExisting.add(ex.id)
      }
    }
  }

  // Build frequency maps for collision detection
  const exBySourceKey = new Map<string, ProcessStepInstance[]>()
  const inBySourceKey = new Map<string, number[]>()
  for (const s of existingSteps) {
    if (usedExisting.has(s.id) || !s.sourceKey) continue
    const arr = exBySourceKey.get(s.sourceKey) ?? []
    arr.push(s)
    exBySourceKey.set(s.sourceKey, arr)
  }
  incomingRows.forEach((row, idx) => {
    if (assignedIncoming.has(idx) || !row.sourceKey) return
    const arr = inBySourceKey.get(row.sourceKey) ?? []
    arr.push(idx)
    inBySourceKey.set(row.sourceKey, arr)
  })

  // Pass 1: Strict 1-to-1 unambiguous sourceKey match
  const collidedSourceKeys = new Set<string>()
  for (const [sk, inIdxs] of inBySourceKey.entries()) {
    const exList = (exBySourceKey.get(sk) ?? []).filter((e) => !usedExisting.has(e.id))
    if (exList.length === 1 && inIdxs.length === 1) {
      assignedIncoming.set(inIdxs[0], exList[0])
      usedExisting.add(exList[0].id)
    } else if (exList.length > 0 && (exList.length > 1 || inIdxs.length > 1)) {
      collidedSourceKeys.add(sk)
      warnings.push(`來源識別碼「${sk}」發生碰撞（既有 ${exList.length} 筆、匯入 ${inIdxs.length} 筆），拒絕按順序猜配，改以站號＋站名消歧`)
    }
  }

  // Pass 2: Strict 1-to-1 unambiguous (stepCode + name) match on remaining items
  const exByCodeName = new Map<string, ProcessStepInstance[]>()
  const inByCodeName = new Map<string, number[]>()
  for (const s of existingSteps) {
    if (usedExisting.has(s.id)) continue
    const ck = `${s.stepCode}::${s.name}`
    const arr = exByCodeName.get(ck) ?? []
    arr.push(s)
    exByCodeName.set(ck, arr)
  }
  incomingRows.forEach((row, idx) => {
    if (assignedIncoming.has(idx)) return
    const ck = `${row.stepCode}::${row.name}`
    const arr = inByCodeName.get(ck) ?? []
    arr.push(idx)
    inByCodeName.set(ck, arr)
  })

  const pendingIncomingSet = new Set<number>()
  for (const [ck, inIdxs] of inByCodeName.entries()) {
    const exList = (exByCodeName.get(ck) ?? []).filter((e) => !usedExisting.has(e.id))
    if (exList.length === 1 && inIdxs.length === 1) {
      assignedIncoming.set(inIdxs[0], exList[0])
      usedExisting.add(exList[0].id)
    } else if (exList.length > 0 && (exList.length > 1 || inIdxs.length > 1)) {
      const candidateIds = exList.map((e) => e.id)
      candidateIds.forEach((id) => ambiguousExistingIds.add(id))
      for (const idx of inIdxs) {
        const row = incomingRows[idx]
        pendingIncomingSet.add(idx)
        pendingPairing.push({
          incomingIndex: idx,
          incoming: row,
          newOrder: idx + 1,
          candidateExistingIds: candidateIds,
          reason: `「${row.stepCode} ${row.name}」無唯一外部識別碼且存在多筆同名同碼候選（既有 ${exList.length} 筆、匯入 ${inIdxs.length} 筆），不可按順序猜配，已列為待配對並保護既有站點`,
        })
      }
      warnings.push(`站點「${incomingRows[inIdxs[0]].stepCode} ${incomingRows[inIdxs[0]].name}」存在多筆同名同碼且無唯一 UID，已列為待配對（保護既有圖面與規格）`)
    }
  }

  // Pass 3: Strict 1-to-1 unambiguous stepCode fallback (for renamed station or cross-sheet reimport)
  const exByCode = new Map<string, ProcessStepInstance[]>()
  const inByCode = new Map<string, number[]>()
  for (const s of existingSteps) {
    if (usedExisting.has(s.id) || ambiguousExistingIds.has(s.id)) continue
    const arr = exByCode.get(s.stepCode) ?? []
    arr.push(s)
    exByCode.set(s.stepCode, arr)
  }
  incomingRows.forEach((row, idx) => {
    if (assignedIncoming.has(idx) || pendingIncomingSet.has(idx)) return
    const arr = inByCode.get(row.stepCode) ?? []
    arr.push(idx)
    inByCode.set(row.stepCode, arr)
  })

  for (const [code, inIdxs] of inByCode.entries()) {
    const exList = (exByCode.get(code) ?? []).filter((e) => !usedExisting.has(e.id))
    if (exList.length === 1 && inIdxs.length === 1) {
      const row = incomingRows[inIdxs[0]]
      assignedIncoming.set(inIdxs[0], exList[0])
      usedExisting.add(exList[0].id)
      warnings.push(`第 ${row.sourceRow ?? inIdxs[0] + 1} 列站號「${code}」名稱由「${exList[0].name}」變更為「${row.name}」，已按唯一站號對應`)
    } else if (exList.length > 0 && (exList.length > 1 || inIdxs.length > 1)) {
      const candidateIds = exList.map((e) => e.id)
      candidateIds.forEach((id) => ambiguousExistingIds.add(id))
      for (const idx of inIdxs) {
        const row = incomingRows[idx]
        pendingIncomingSet.add(idx)
        pendingPairing.push({
          incomingIndex: idx,
          incoming: row,
          newOrder: idx + 1,
          candidateExistingIds: candidateIds,
          reason: `站號「${code}」（${row.name}）在原流程有 ${exList.length} 個同站碼實例且名稱不符，無法自動安全對應，已列為待配對`,
        })
      }
      warnings.push(`站號「${code}」存在歧義（既有 ${exList.length} 筆、匯入 ${inIdxs.length} 筆），已列為待配對並保護既有站點`)
    }
  }

  let modifiedCount = 0
  let movedCount = 0
  let unchangedCount = 0

  incomingRows.forEach((row, idx) => {
    const newOrder = idx + 1
    if (pendingIncomingSet.has(idx)) return
    const found = assignedIncoming.get(idx)
    if (found) {
      const { nextPatch, changeDetails, hasEngineeringChange } = computeMatchedPatchAndChanges(found, row, newOrder)
      const changes = changeDetails.map((c) => c.label)
      const moved = found.order !== newOrder
      const modified = changeDetails.length > 0
      if (modified) modifiedCount++
      if (moved) movedCount++
      if (!modified && !moved) unchangedCount++
      matched.push({
        existingId: found.id,
        incomingIndex: idx,
        incoming: row,
        moved,
        modified,
        hasEngineeringChange,
        changes,
        changeDetails,
        nextPatch,
        oldOrder: found.order,
        newOrder,
      })
    } else {
      added.push({ incomingIndex: idx, incoming: row, newOrder })
    }
  })

  const removed = existingSteps
    .filter((s) => !usedExisting.has(s.id))
    .map((existing) => inspectRemovedStep(existing, doc, ambiguousExistingIds.has(existing.id)))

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
    pendingPairing,
    warnings,
    modifiedCount,
    movedCount,
    unchangedCount,
    removedWithWorkCount,
    pendingPairingCount: pendingPairing.length,
  }
}
