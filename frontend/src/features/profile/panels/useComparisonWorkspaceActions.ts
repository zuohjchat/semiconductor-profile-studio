import { computed, nextTick, type ComputedRef, type Ref } from 'vue'
import { buildStepAdoptionPlan, computeAdoptionPreviewFingerprint, findStepDiffByCode } from '../comparison/engine'
import type { ComparisonReport } from '../comparison/types'
import type { StudioStore } from '../state/studioStore'

export interface ComparisonActionState {
  store: StudioStore
  sourceMode: Ref<'variants' | 'external_doc' | 'step_phase'>
  activeSectionId: Ref<string>
  baselineVariantId: Ref<string>
  compareVariantId: Ref<string>
  adoptStepIds: Ref<string[]>
  stepJumpCode: Ref<string>
  stepFilter: Ref<'all' | 'changed' | 'manual' | 'pending'>
  stepSearch: Ref<string>
  selectedStepId: Ref<string | null>
  report: ComputedRef<ComparisonReport>
  stepListRef: Ref<HTMLElement | null>
}

/** Isolated step adoption + step-list location interactions for the comparison workspace. */
export function useComparisonWorkspaceActions(s: ComparisonActionState) {
  const adoptionPlan = computed(() => {
    if (s.sourceMode.value !== 'variants' || s.adoptStepIds.value.length === 0) return null
    return buildStepAdoptionPlan(
      s.store.doc.value,
      s.compareVariantId.value,
      s.baselineVariantId.value,
      s.adoptStepIds.value,
      s.activeSectionId.value || undefined,
    )
  })

  function toggleAdoptStep(stepId: string) {
    const idx = s.adoptStepIds.value.indexOf(stepId)
    if (idx >= 0) s.adoptStepIds.value.splice(idx, 1)
    else s.adoptStepIds.value.push(stepId)
  }

  async function scrollToStepCard(stepId: string | null | undefined) {
    if (!stepId) return
    await nextTick()
    const card = s.stepListRef.value?.querySelector<HTMLElement>(`[data-step-id="${CSS.escape(stepId)}"]`)
    card?.scrollIntoView({ block: 'center' })
  }

  function locateStepByCode() {
    const code = s.stepJumpCode.value.trim()
    if (!code) return
    if (s.stepFilter.value !== 'all') s.stepFilter.value = 'all'
    s.stepSearch.value = ''
    const found = findStepDiffByCode(s.report.value.stepDiffs, code)
      ?? findStepDiffByCode(s.report.value.stepDiffs, code.replace(/^0+/, ''))
    if (!found) {
      s.store.showToast(`找不到站號「${code}」`, 'warn')
      return
    }
    s.selectedStepId.value = found.compareStepId || found.baselineStepId || null
    void scrollToStepCard(s.selectedStepId.value)
  }

  function executeStepAdoption() {
    const plan = adoptionPlan.value
    if (!plan || !plan.ok || !plan.workingVariantId) return
    const doc = s.store.doc.value
    // Re-verify the preview baseline before writing; stale plans can never mutate source/target.
    const currentFingerprint = computeAdoptionPreviewFingerprint(
      doc, plan.sourceVariantId, plan.targetVariantId, plan.sectionId,
    )
    if (
      plan.baseDocUpdatedAt !== doc.updatedAt ||
      plan.previewFingerprint !== currentFingerprint ||
      doc.processFlow?.variants.some((v) => v.id === plan.workingVariantId)
    ) {
      s.store.showToast('來源、目標或切面已變更，預覽計畫已過期，請重新驗證後再採用', 'error')
      s.adoptStepIds.value = []
      return
    }
    const res = s.store.dispatchBatch(plan.commands)
    if (res.ok) {
      s.adoptStepIds.value = []
      s.compareVariantId.value = plan.workingVariantId
      s.store.showToast(`已逐站採用 ${plan.selectedStepIds.length} 站至獨立工作副本（原基準與比較方案均未變，Ctrl+Z 可一次復原）`)
    } else {
      s.store.showToast(res.reason || '逐站採用失敗', 'error')
    }
  }

  return { adoptionPlan, toggleAdoptStep, executeStepAdoption, locateStepByCode, scrollToStepCard }
}
