import { computed, ref, watch } from 'vue'
import { analyzeUpstreamImpact, type ImpactAnalysis, type ResolvedTimeline } from '../process/engine'
import { resolveFlowWithBus } from '../process/replayAdapter'
import { diffDesignChecks, evaluateAllDesignChecks } from '../process/specChecker'
import { create20StepDemoDocument, create356StepSyntheticDocument } from '../process/syntheticFlows'
import type { DesignCheckChangeDelta, DesignCheckSummary } from '../process/types'
import type { StudioStore } from './studioStore'

export function createProcessTimelineState(store: StudioStore) {
  const dockExpanded = ref(false)
  const lastChangeDelta = ref<DesignCheckChangeDelta | null>(null)
  const lastImpact = ref<ImpactAnalysis | null>(null)
  let prevCheckSummary: DesignCheckSummary | null = null
  let prevDocId = store.doc.value.id

  const hasFlow = computed(() => Boolean(store.doc.value.processFlow))
  const flow = computed(() => store.doc.value.processFlow ?? null)

  const timeline = computed<ResolvedTimeline | null>(() => {
    if (!store.doc.value.processFlow) return null
    return resolveFlowWithBus(store.doc.value)
  })

  const designChecks = computed<DesignCheckSummary>(() => {
    return evaluateAllDesignChecks(store.doc.value, timeline.value)
  })

  // Isolate timeline state whenever a different document or account is loaded
  watch(
    () => store.docEpoch.value,
    () => {
      lastChangeDelta.value = null
      lastImpact.value = null
      prevDocId = store.doc.value.id
      prevCheckSummary = designChecks.value
    },
  )

  // Track design check deltas automatically on any engineering edit (not only demo buttons)
  watch(
    designChecks,
    (next) => {
      if (store.doc.value.id !== prevDocId) {
        prevDocId = store.doc.value.id
        prevCheckSummary = next
        lastChangeDelta.value = null
        lastImpact.value = null
        return
      }
      if (prevCheckSummary) {
        const delta = diffDesignChecks(prevCheckSummary, next)
        if (delta.newNg.length || delta.resolvedNg.length) {
          lastChangeDelta.value = delta
          if (delta.newNg.length > 0) {
            store.showToast(`⚠ 修改後產生 ${delta.newNg.length} 項新增規格 NG（點擊底部或右側面板檢視原因）`, 'warn')
          }
        }
      }
      prevCheckSummary = next
    },
    { flush: 'sync' },
  )

  const activeResolvedStep = computed(() => {
    const f = flow.value
    const tl = timeline.value
    if (!f || !tl) return null
    if (f.activeStepId === 'final') return null
    return tl.byStepId[f.activeStepId] ?? null
  })

  const ngStepIds = computed(() => {
    const set = new Set<string>()
    for (const r of designChecks.value.results) {
      if (r.status === 'ng' && r.stepId) set.add(r.stepId)
    }
    return set
  })

  function syncActiveStepToCanvas(): void {
    const f = flow.value
    if (!f) return
    store.setFlowView({
      sectionId: f.activeSectionId,
      variantId: f.activeVariantId,
      stepId: f.activeStepId,
      viewPhase: f.viewPhase,
    })
  }

  function selectStep(stepId: string, phase?: 'after' | 'before' | 'delta'): void {
    if (!flow.value) return
    store.setFlowView({
      stepId,
      viewPhase: phase ?? (stepId === 'final' ? 'after' : flow.value.viewPhase),
    })
  }

  function selectSection(sectionId: string): void {
    store.setFlowView({ sectionId })
  }

  function selectVariant(variantId: string): void {
    store.setFlowView({ variantId })
  }

  function locateRuleSource(stepId?: string, nodeId?: string, phase: 'after' | 'before' = 'after'): void {
    if (stepId && flow.value) {
      selectStep(stepId, phase)
    }
    if (nodeId && store.doc.value.nodes[nodeId]) {
      store.ui.selectedIds = [nodeId]
    }
  }

  function updateStepNodeDesignValue(stepId: string, nodeId: string, paramKey: string, nextValue: number): boolean {
    const f = flow.value
    if (!f) return false
    const step = f.steps.find((s) => s.id === stepId)
    if (!step) return false
    const secId = f.activeSectionId
    lastImpact.value = analyzeUpstreamImpact(store.doc.value, stepId, secId, f.activeVariantId)

    // Switch view to target step 'after' so the normal spec.set command runs through ProfileCommandBus
    // and preserves delta_commands dependencies instead of unconditionally converting to checkpoint!
    if (f.activeStepId !== stepId || f.viewPhase !== 'after') {
      store.setFlowView({ stepId, viewPhase: 'after' })
    }
    const target = store.doc.value.nodes[nodeId]
    if (!target) return false
    const prevSpec = target.specs?.[paramKey]
    const res = store.dispatch({
      type: 'spec.set',
      nodeId,
      paramKey,
      spec: {
        nominal: prevSpec?.nominal,
        min: prevSpec?.min,
        max: prevSpec?.max,
        unit: prevSpec?.unit ?? 'nm',
        designValue: nextValue,
      },
    })
    return res.ok
  }

  function load20StepDemo(onBeforeReplace?: () => void): boolean {
    if (store.isDirty.value && !window.confirm('目前圖面有未儲存變更，確定要載入 20 站範例並取代目前工作稿？')) {
      return false
    }
    onBeforeReplace?.()
    store.loadDocument(create20StepDemoDocument(), false)
    dockExpanded.value = true
    store.showToast('已載入 20 站 SiC 雙溝槽製程範例（含跨 Layer 200→170 nm 規格檢查）')
    return true
  }

  function load356StepDemo(onBeforeReplace?: () => void): boolean {
    if (store.isDirty.value && !window.confirm('目前圖面有未儲存變更，確定要載入 356 站範例並取代目前工作稿？')) {
      return false
    }
    onBeforeReplace?.()
    const t0 = performance.now()
    store.loadDocument(create356StepSyntheticDocument(), false)
    dockExpanded.value = true
    const ms = Math.round(performance.now() - t0)
    store.showToast(`已載入 356 站合成 Fab Flow（解析耗時 ${ms} ms，含前導零、重複站名與待補缺口）`)
    return true
  }

  function initFlowFromCurrentDoc(): void {
    const res = store.dispatch({
      type: 'flow.init',
      name: `${store.doc.value.name} Flow`,
      seedFromCurrentArtboard: true,
      initialStepCode: 'S010',
      initialStepName: 'Initial Profile',
    })
    if (res.ok) {
      dockExpanded.value = true
      store.showToast('已從目前畫板建立製程時間軸（S010 初始基準站）')
    }
  }

  return {
    dockExpanded,
    hasFlow,
    flow,
    timeline,
    designChecks,
    activeResolvedStep,
    ngStepIds,
    lastChangeDelta,
    lastImpact,
    selectStep,
    selectSection,
    selectVariant,
    syncActiveStepToCanvas,
    locateRuleSource,
    updateStepNodeDesignValue,
    load20StepDemo,
    load356StepDemo,
    initFlowFromCurrentDoc,
  }
}

export type ProcessTimelineState = ReturnType<typeof createProcessTimelineState>
