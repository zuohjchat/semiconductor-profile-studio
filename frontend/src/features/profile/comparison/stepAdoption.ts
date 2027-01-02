import { deepClone, nextUid } from '../commands/operations'
import type { SemanticCommand } from '../commands/types'
import type { ProfileDocument } from '../document/types'
import { analyzeUpstreamImpact, getEffectiveSectionState, getSortedSteps } from '../process/engine'
import type { StepAdoptionPlan } from './types'

/** Stable fingerprint of the preview inputs; any later source/target mutation invalidates the plan. */
export function computeAdoptionPreviewFingerprint(
  doc: ProfileDocument,
  sourceVariantId: string,
  targetVariantId: string,
  sectionId: string,
): string {
  const flow = doc.processFlow
  const src = flow?.variants.find((v) => v.id === sourceVariantId)
  const tgt = flow?.variants.find((v) => v.id === targetVariantId)
  const payload = {
    updatedAt: doc.updatedAt,
    activeSectionId: flow?.activeSectionId,
    activeVariantId: flow?.activeVariantId,
    sectionId,
    steps: (flow?.steps ?? []).map((s) => ({ id: s.id, order: s.order, sections: s.sections[sectionId] })),
    source: src ? { id: src.id, stepOverrides: src.stepOverrides } : null,
    target: tgt ? { id: tgt.id, stepOverrides: tgt.stepOverrides } : null,
    designChecks: doc.designChecks ?? [],
  }
  const text = JSON.stringify(payload)
  // FNV-1a 32-bit ×2, deterministic in browser and headless Node.
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

export interface StepAdoptionOptions {
  allowOverwriteManual?: boolean
  /** Default true: create an independent working copy variant from the target baseline. */
  isolateTarget?: boolean
  /** Optional explicit working variant ID (must be unique within the flow). */
  workingVariantId?: string
}

/**
 * Build a safe step-by-step adoption plan from `sourceVariantId` into a working result based on
 * `targetVariantId`. Both the original baseline and the comparison source remain immutable.
 * Protects manual_override steps, locked nodes and missing upstream dependencies; emits an atomic
 * Command Bus batch with a preview fingerprint so stale plans cannot be written after data changes.
 */
export function buildStepAdoptionPlan(
  doc: ProfileDocument,
  sourceVariantId: string,
  targetVariantId: string,
  selectedStepIds: string[],
  sectionId?: string,
  opts?: StepAdoptionOptions,
): StepAdoptionPlan {
  const flow = doc.processFlow
  const baseDocUpdatedAt = doc.updatedAt
  const empty = (blockedReason: string, sec = ''): StepAdoptionPlan => ({
    ok: false, blockedReason, sourceVariantId, targetVariantId, sectionId: sec,
    selectedStepIds, requiredDependencyIds: [], protectedSteps: [], downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
  })
  if (!flow) return empty('文件尚未建立製程 Flow')
  const secId = sectionId ?? flow.activeSectionId
  if (!flow.sections.some((s) => s.id === secId)) return empty(`找不到切面 ${secId}`, secId)
  const srcVar = flow.variants.find((v) => v.id === sourceVariantId)
  const tgtVar = flow.variants.find((v) => v.id === targetVariantId)
  if (!srcVar || !tgtVar) return empty('找不到來源或目標實驗方案', secId)
  if (srcVar.id === tgtVar.id) return empty('來源與目標為同一方案，無需採用', secId)
  if (selectedStepIds.length === 0) return empty('請至少選取一個要採用的製程站點', secId)

  const isolate = opts?.isolateTarget !== false
  let workingVariantId: string | undefined
  if (isolate) {
    workingVariantId = (opts?.workingVariantId?.trim() || nextUid('var'))
    if (flow.variants.some((v) => v.id === workingVariantId)) {
      return empty(`工作副本識別碼 ${workingVariantId} 已存在，請重新預覽`, secId)
    }
  }
  const effectiveTargetId = workingVariantId ?? tgtVar.id
  const previewFingerprint = computeAdoptionPreviewFingerprint(doc, sourceVariantId, targetVariantId, secId)

  const selectedSet = new Set(selectedStepIds)
  const requiredDependencyIds: string[] = []
  const protectedSteps: StepAdoptionPlan['protectedSteps'] = []
  const commands: SemanticCommand[] = []
  const impactParts: string[] = []
  const stepById = new Map(getSortedSteps(flow).map((s) => [s.id, s]))

  if (isolate && workingVariantId) {
    // Reuse the existing Variant capability: clone the target baseline's overrides into a fresh
    // independent working result and activate it, so no manual copy/switch is required.
    commands.push({
      type: 'flow.variant_create',
      id: workingVariantId,
      name: `${tgtVar.name} ← ${srcVar.name} 採用工作副本`,
      baseVariantId: tgtVar.id,
      baseRevisionNote: `由「${srcVar.name}」逐站採用至「${tgtVar.name}」工作副本（預覽 ${previewFingerprint}）`,
      activate: true,
    })
  }

  for (const stepId of selectedStepIds) {
    const step = stepById.get(stepId)
    if (!step) return empty(`找不到站點 ${stepId}（候選已過期，請重新驗證）`, secId)
    const srcState = getEffectiveSectionState(step, secId, srcVar)
    const tgtState = getEffectiveSectionState(step, secId, tgtVar)
    const srcHasSection = Boolean(step.sections[secId] || srcVar.stepOverrides?.[step.id]?.[secId])
    if (!srcHasSection) return empty(`比較方案缺少切面「${secId}」的站點 ${step.stepCode} 資料`, secId)

    for (const depId of srcState.upstreamStepIds ?? []) {
      const depStep = stepById.get(depId)
      if (!depStep) continue
      const srcDep = getEffectiveSectionState(depStep, secId, srcVar)
      const tgtDep = getEffectiveSectionState(depStep, secId, tgtVar)
      if (JSON.stringify(srcDep) !== JSON.stringify(tgtDep) && !selectedSet.has(depId)) {
        requiredDependencyIds.push(depId)
      }
    }

    if (tgtState.mode === 'manual_override' && !opts?.allowOverwriteManual) {
      protectedSteps.push({ stepId, stepCode: step.stepCode, reason: '目標站點為人工覆寫成果，已受保護不覆寫' })
      continue
    }
    if (tgtState.checkpoint && Object.values(tgtState.checkpoint.nodes).some((n) => n.locked)) {
      protectedSteps.push({ stepId, stepCode: step.stepCode, reason: '目標站點含已鎖定物件，已受保護' })
      continue
    }
    if (srcState.checkpoint && Object.values(srcState.checkpoint.nodes).some((n) => n.locked)) {
      protectedSteps.push({ stepId, stepCode: step.stepCode, reason: '來源站點含已鎖定物件，禁止覆寫目標' })
      continue
    }

    if (srcState.mode === 'delta_commands' && srcState.commands) {
      commands.push({ type: 'flow.step_set_commands', stepId, sectionId: secId, variantId: effectiveTargetId, commands: deepClone(srcState.commands) })
    } else {
      commands.push({
        type: 'flow.step_set_mode',
        stepIds: [stepId],
        sectionId: secId,
        variantId: effectiveTargetId,
        mode: srcState.mode,
        checkpoint: srcState.checkpoint ? deepClone(srcState.checkpoint) : undefined,
        commands: srcState.commands ? deepClone(srcState.commands) : undefined,
        upstreamStepIds: srcState.upstreamStepIds ? [...srcState.upstreamStepIds] : undefined,
        independentBranch: srcState.independentBranch,
        reason: `由「${srcVar.name}」逐站採用`,
      })
    }

    const imp = analyzeUpstreamImpact(doc, stepId, secId, effectiveTargetId)
    if (imp) impactParts.push(`${step.stepCode}: ${imp.summaryText}`)
  }

  if (requiredDependencyIds.length > 0 || protectedSteps.length > 0) {
    // Return before any variant creation so blocked/cancelled previews leave zero side effects.
    if (requiredDependencyIds.length > 0) {
      const depCodes = requiredDependencyIds.map((id) => stepById.get(id)?.stepCode ?? id).join(', ')
      return {
        ...empty(`部分採用缺少必要上游依賴站點（${depCodes}），請一併勾選或改為整批採用`, secId),
        requiredDependencyIds: [...new Set(requiredDependencyIds)],
        protectedSteps,
        downstreamImpactSummary: impactParts.join('；'),
        previewFingerprint,
      }
    }
    return {
      ...empty('所選站點皆受人工或鎖定保護，無可套用項目', secId),
      protectedSteps,
      previewFingerprint,
    }
  }
  if (commands.length === (isolate ? 1 : 0)) {
    return { ...empty('無可採用之變更', secId), previewFingerprint }
  }
  return {
    ok: true,
    sourceVariantId,
    targetVariantId,
    baselineVariantId: isolate ? tgtVar.id : undefined,
    workingVariantId,
    previewFingerprint,
    sectionId: secId,
    selectedStepIds,
    requiredDependencyIds: [],
    protectedSteps,
    downstreamImpactSummary: impactParts.length ? impactParts.join('；') : '無額外下游影響',
    commands,
    baseDocUpdatedAt,
  }
}
