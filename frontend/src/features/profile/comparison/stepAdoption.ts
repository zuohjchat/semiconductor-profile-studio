import { deepClone } from '../commands/operations'
import type { SemanticCommand } from '../commands/types'
import type { ProfileDocument } from '../document/types'
import { analyzeUpstreamImpact, getEffectiveSectionState, getSortedSteps } from '../process/engine'
import type { StepAdoptionPlan } from './types'

/**
 * Build a safe step-by-step adoption plan from `sourceVariantId` into `targetVariantId`.
 * Protects manual_override steps, locked nodes, and validates upstream dependencies
 * so partial adoption never breaks required dependencies or mutates the baseline silently.
 */
export function buildStepAdoptionPlan(
  doc: ProfileDocument,
  sourceVariantId: string,
  targetVariantId: string,
  selectedStepIds: string[],
  sectionId?: string,
  opts?: { allowOverwriteManual?: boolean },
): StepAdoptionPlan {
  const flow = doc.processFlow
  const baseDocUpdatedAt = doc.updatedAt
  const empty = (blockedReason: string, sec = ''): StepAdoptionPlan => ({
    ok: false, blockedReason, sourceVariantId, targetVariantId, sectionId: sec,
    selectedStepIds, requiredDependencyIds: [], protectedSteps: [], downstreamImpactSummary: '', commands: [], baseDocUpdatedAt,
  })
  if (!flow) return empty('文件尚未建立製程 Flow')
  const secId = sectionId ?? flow.activeSectionId
  const srcVar = flow.variants.find((v) => v.id === sourceVariantId)
  const tgtVar = flow.variants.find((v) => v.id === targetVariantId)
  if (!srcVar || !tgtVar) return empty('找不到來源或目標實驗方案', secId)
  if (srcVar.id === tgtVar.id) return empty('來源與目標為同一方案，無需採用', secId)
  if (selectedStepIds.length === 0) return empty('請至少選取一個要採用的製程站點', secId)

  const selectedSet = new Set(selectedStepIds)
  const requiredDependencyIds: string[] = []
  const protectedSteps: StepAdoptionPlan['protectedSteps'] = []
  const commands: SemanticCommand[] = []
  const impactParts: string[] = []
  const stepById = new Map(getSortedSteps(flow).map((s) => [s.id, s]))

  for (const stepId of selectedStepIds) {
    const step = stepById.get(stepId)
    if (!step) return empty(`找不到站點 ${stepId}（候選已過期，請重新驗證）`, secId)
    const srcState = getEffectiveSectionState(step, secId, srcVar)
    const tgtState = getEffectiveSectionState(step, secId, tgtVar)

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

    if (srcState.mode === 'delta_commands' && srcState.commands) {
      commands.push({ type: 'flow.step_set_commands', stepId, sectionId: secId, variantId: tgtVar.id, commands: deepClone(srcState.commands) })
    } else {
      commands.push({
        type: 'flow.step_set_mode',
        stepIds: [stepId],
        sectionId: secId,
        variantId: tgtVar.id,
        mode: srcState.mode,
        checkpoint: srcState.checkpoint ? deepClone(srcState.checkpoint) : undefined,
        commands: srcState.commands ? deepClone(srcState.commands) : undefined,
        upstreamStepIds: srcState.upstreamStepIds ? [...srcState.upstreamStepIds] : undefined,
        independentBranch: srcState.independentBranch,
        reason: `由「${srcVar.name}」逐站採用`,
      })
    }

    const imp = analyzeUpstreamImpact(doc, stepId, secId, tgtVar.id)
    if (imp) impactParts.push(`${step.stepCode}: ${imp.summaryText}`)
  }

  if (requiredDependencyIds.length > 0) {
    const depCodes = requiredDependencyIds.map((id) => stepById.get(id)?.stepCode ?? id).join(', ')
    return {
      ...empty(`部分採用缺少必要上游依賴站點（${depCodes}），請一併勾選或改為整批採用`, secId),
      requiredDependencyIds: [...new Set(requiredDependencyIds)],
      protectedSteps,
      downstreamImpactSummary: impactParts.join('；'),
    }
  }
  if (commands.length === 0) {
    return {
      ...empty(protectedSteps.length ? '所選站點皆受人工或鎖定保護，無可套用項目' : '無可採用之變更', secId),
      protectedSteps,
    }
  }
  return {
    ok: true,
    sourceVariantId,
    targetVariantId,
    sectionId: secId,
    selectedStepIds,
    requiredDependencyIds: [],
    protectedSteps,
    downstreamImpactSummary: impactParts.length ? impactParts.join('；') : '無額外下游影響',
    commands,
    baseDocUpdatedAt,
  }
}
