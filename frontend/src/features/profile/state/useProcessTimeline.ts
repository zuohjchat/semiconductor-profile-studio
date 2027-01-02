import { computed, ref } from 'vue'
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

  const hasFlow = computed(() => Boolean(store.doc.value.processFlow))
  const flow = computed(() => store.doc.value.processFlow ?? null)

  const timeline = computed<ResolvedTimeline | null>(() => {
    if (!store.doc.value.processFlow) return null
    return resolveFlowWithBus(store.doc.value)
  })

  const designChecks = computed<DesignCheckSummary>(() => {
    return evaluateAllDesignChecks(store.doc.value, timeline.value)
  })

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
    const tl = timeline.value
    if (!f || !tl) return
    const secDef = f.sections.find((s) => s.id === f.activeSectionId)
    const abId = secDef?.baseArtboardId ?? store.doc.value.activeArtboardId
    const ab = store.doc.value.artboards.find((a) => a.id === abId) ?? store.doc.value.artboards[0]
    if (!ab) return

    let snap = tl.finalView.snapshot
    if (f.activeStepId !== 'final') {
      const st = tl.byStepId[f.activeStepId]
      if (st) {
        snap = f.viewPhase === 'before' ? st.before : st.after
      }
    }

    // Update current artboard view nodes in-memory without clearing undo history
    store.syncActiveArtboardView(ab.id, snap.nodeIds, snap.nodes)
  }

  function selectStep(stepId: string, phase?: 'after' | 'before' | 'delta'): void {
    if (!flow.value) return
    const res = store.dispatch({
      type: 'flow.set_active',
      stepId,
      viewPhase: phase ?? (stepId === 'final' ? 'after' : flow.value.viewPhase),
    })
    if (res.ok) syncActiveStepToCanvas()
  }

  function selectSection(sectionId: string): void {
    const res = store.dispatch({ type: 'flow.set_active', sectionId })
    if (res.ok) syncActiveStepToCanvas()
  }

  function selectVariant(variantId: string): void {
    const res = store.dispatch({ type: 'flow.set_active', variantId })
    if (res.ok) syncActiveStepToCanvas()
  }

  function locateRuleSource(stepId?: string, nodeId?: string): void {
    if (stepId && flow.value) {
      selectStep(stepId, 'after')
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
    const beforeChecks = designChecks.value
    const impact = analyzeUpstreamImpact(store.doc.value, stepId, secId, f.activeVariantId)
    lastImpact.value = impact

    const tl = timeline.value
    const resolved = tl?.byStepId[stepId]
    if (!resolved) return false
    const snap = JSON.parse(JSON.stringify(resolved.after))
    const target = snap.nodes[nodeId]
    if (!target) return false
    if (!target.specs) target.specs = {}
    const prevSpec = target.specs[paramKey] ?? { unit: 'nm' }
    target.specs[paramKey] = { ...prevSpec, designValue: nextValue }

    const res = store.dispatch({
      type: 'flow.step_set_mode',
      stepIds: [stepId],
      mode: step.sections[secId]?.mode === 'manual_override' ? 'manual_override' : 'checkpoint',
      sectionId: secId,
      variantId: f.activeVariantId,
      checkpoint: snap,
    })
    if (!res.ok) return false
    syncActiveStepToCanvas()
    const afterChecks = evaluateAllDesignChecks(store.doc.value, resolveFlowWithBus(store.doc.value))
    lastChangeDelta.value = diffDesignChecks(beforeChecks, afterChecks)
    if (lastChangeDelta.value.newNg.length > 0) {
      store.showToast(`⚠ 修改後產生 ${lastChangeDelta.value.newNg.length} 項新增規格 NG（點擊底部或右側面板檢視原因）`, 'warn')
    }
    return true
  }

  function load20StepDemo(): void {
    store.loadDocument(create20StepDemoDocument(), true)
    dockExpanded.value = true
    lastChangeDelta.value = null
    syncActiveStepToCanvas()
    store.showToast('已載入 20 站 SiC 雙溝槽製程範例（含跨 Layer 200→170 nm 規格檢查）')
  }

  function load356StepDemo(): void {
    const t0 = performance.now()
    store.loadDocument(create356StepSyntheticDocument(), true)
    dockExpanded.value = true
    lastChangeDelta.value = null
    syncActiveStepToCanvas()
    const ms = Math.round(performance.now() - t0)
    store.showToast(`已載入 356 站合成 Fab Flow（解析耗時 ${ms} ms，含前導零、重複站名與待補缺口）`)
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
