<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import * as apiW2 from '../apiWave2'
import {
  compareDocuments,
  compareStepBeforeAfter,
  compareVariantsInDocument,
  filterStepDiffs,
} from '../comparison/engine'
import type { CompareTab, CompareViewMode, ComparisonReport } from '../comparison/types'
import { validateDocument } from '../document/validator'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'
import ComparisonCanvasStage from './ComparisonCanvasStage.vue'
import { useComparisonWorkspaceActions } from './useComparisonWorkspaceActions'

const props = defineProps<{ open: boolean; store: StudioStore; timeline: ProcessTimelineState }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const stageRef = ref<InstanceType<typeof ComparisonCanvasStage>>()
const sourceMode = ref<'variants' | 'step_phase' | 'external_doc'>('variants')
const viewMode = ref<CompareViewMode>('side_by_side')
const activeTab = ref<CompareTab>('final')
const baselineVariantId = ref('')
const compareVariantId = ref('')
const activeSectionId = ref('')
const selectedStepId = ref<string | null>(null)
const focusedNodeId = ref<string | null>(null)
const stepSearch = ref('')
const stepFilter = ref<'all' | 'changed' | 'manual' | 'pending'>('changed')
const stepJumpCode = ref('')
const stepListRef = ref<HTMLElement | null>(null)
const showUnchangedEng = ref(false)
const ngFilter = ref<'all' | 'ng' | 'resolved' | 'review'>('all')
const adoptStepIds = ref<string[]>([])
const externalCompareDoc = ref<ReturnType<typeof validateDocument>['document'] | null>(null)
const externalCompareName = ref('')
const exportingPptx = ref(false)

const flow = computed(() => props.store.doc.value.processFlow ?? null)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    focusedNodeId.value = null
    adoptStepIds.value = []
    if (flow.value) {
      activeSectionId.value = flow.value.activeSectionId
      baselineVariantId.value = flow.value.variants[0]?.id ?? ''
      compareVariantId.value = flow.value.variants[flow.value.variants.length - 1]?.id ?? baselineVariantId.value
      sourceMode.value = flow.value.variants.length >= 2 ? 'variants' : 'step_phase'
      selectedStepId.value = flow.value.activeStepId !== 'final' ? flow.value.activeStepId : (flow.value.steps[0]?.id ?? null)
    } else {
      sourceMode.value = 'external_doc'
    }
  },
)

// Switching source mode, section or variants invalidates step selections and adoption previews.
watch([sourceMode, activeSectionId, baselineVariantId, compareVariantId], () => {
  adoptStepIds.value = []
  stepJumpCode.value = ''
  const steps = flow.value?.steps ?? []
  if (selectedStepId.value && !steps.some((s) => s.id === selectedStepId.value)) {
    selectedStepId.value = steps[0]?.id ?? null
  }
})

const report = computed<ComparisonReport>(() => {
  const doc = props.store.doc.value
  if (sourceMode.value === 'external_doc' && externalCompareDoc.value) {
    return compareDocuments(doc, externalCompareDoc.value, {
      baselineLabel: `${doc.name} (目前基準)`,
      compareLabel: externalCompareName.value || externalCompareDoc.value.name,
      sectionId: activeSectionId.value || undefined,
    })
  }
  if (sourceMode.value === 'step_phase' && flow.value && selectedStepId.value) {
    return compareStepBeforeAfter(doc, selectedStepId.value, activeSectionId.value || undefined, compareVariantId.value || undefined)
  }
  if (flow.value) {
    return compareVariantsInDocument(
      doc,
      baselineVariantId.value || flow.value.variants[0]?.id || '',
      compareVariantId.value || flow.value.variants[flow.value.variants.length - 1]?.id || '',
      activeSectionId.value || undefined,
    )
  }
  return compareDocuments(doc, doc)
})

const activeStepDiff = computed(() => {
  if (activeTab.value !== 'step' || !selectedStepId.value) return null
  return report.value.stepDiffs.find((s) => s.baselineStepId === selectedStepId.value || s.compareStepId === selectedStepId.value) ?? null
})

const stageBaselineSnap = computed(() => activeStepDiff.value?.baselineSnapshot ?? report.value.finalDiff.baselineSnapshot)
const stageCompareSnap = computed(() => activeStepDiff.value?.compareSnapshot ?? report.value.finalDiff.compareSnapshot)
const stageNodeDiffs = computed(() => activeStepDiff.value?.nodeDiffs ?? report.value.finalDiff.nodeDiffs)

const filteredSteps = computed(() => filterStepDiffs(report.value.stepDiffs, stepSearch.value, stepFilter.value))

const filteredEngDiffs = computed(() =>
  showUnchangedEng.value
    ? report.value.engineeringDiffs
    : report.value.engineeringDiffs.filter((e) => e.changed || e.reliability !== 'quantitative'),
)

const filteredNgDiffs = computed(() =>
  report.value.ngDiffs.filter((n) => {
    if (ngFilter.value === 'ng') return n.category === 'new_ng' || n.category === 'persistent_ng'
    if (ngFilter.value === 'resolved') return n.category === 'resolved_ng'
    if (ngFilter.value === 'review') return n.category === 'needs_review' || n.category === 'insufficient_data'
    return true
  }),
)

const {
  adoptionPlan,
  toggleAdoptStep,
  executeStepAdoption,
  locateStepByCode,
  scrollToStepCard,
} = useComparisonWorkspaceActions({
  store: props.store,
  sourceMode,
  activeSectionId,
  baselineVariantId,
  compareVariantId,
  adoptStepIds,
  stepJumpCode,
  stepFilter,
  stepSearch,
  selectedStepId,
  report,
  stepListRef,
})

function jumpToEditorStep(stepId?: string, nodeId?: string) {
  if (stepId && flow.value) {
    props.timeline.selectStep(stepId, 'after')
  }
  if (nodeId) {
    props.store.ui.selectedIds = [nodeId]
  }
  emit('close')
}

function onLoadExternalFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = validateDocument(JSON.parse(String(reader.result || '')))
      if (!parsed.ok || !parsed.document) {
        props.store.showToast('外部比較檔案格式無效', 'error')
        return
      }
      externalCompareDoc.value = parsed.document
      externalCompareName.value = file.name.replace(/\.(sprofile|json)$/i, '')
      sourceMode.value = 'external_doc'
      props.store.showToast(`已載入外部比較檔「${file.name}」`)
    } catch {
      props.store.showToast('無法解析外部比較檔 JSON', 'error')
    }
  }
  reader.readAsText(file)
  ;(e.target as HTMLInputElement).value = ''
}

function onExportComparePng() {
  const markup = stageRef.value?.getComparisonSvgMarkup()
  if (!markup) return
  const img = new Image()
  const url = URL.createObjectURL(new Blob([markup.svg], { type: 'image/svg+xml;charset=utf-8' }))
  img.onload = () => {
    const scale = 2
    const cvs = document.createElement('canvas')
    cvs.width = Math.round(markup.width * scale)
    cvs.height = Math.round(markup.height * scale)
    const ctx = cvs.getContext('2d')
    if (ctx) {
      ctx.scale(scale, scale)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, markup.width, markup.height)
      ctx.drawImage(img, 0, 0)
      const a = document.createElement('a')
      a.href = cvs.toDataURL('image/png')
      a.download = `${props.store.doc.value.name}_comparison_2x.png`
      a.click()
      props.store.showToast('已匯出 2× 高解析對照組圖 PNG（已剝離參考底圖）')
    }
    URL.revokeObjectURL(url)
  }
  img.src = url
}

async function onExportComparePptx() {
  exportingPptx.value = true
  try {
    const ab = props.store.activeArtboard.value
    const { blob, meta } = await apiW2.exportComparisonPptxBlob({
      docName: props.store.doc.value.name,
      pubStyle: props.store.doc.value.pubStyle,
      artboardWidth: ab.width,
      artboardHeight: ab.height,
      calibrated: ab.scaleMode === 'calibrated',
      report: report.value,
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${props.store.doc.value.name}_comparison.pptx`
    a.click()
    URL.revokeObjectURL(url)
    props.store.showToast(`已匯出原生可編輯比較簡報 PPTX (${meta.slideCount} 頁 · ${meta.shapeCount} 圖形)`)
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '比較 PPTX 匯出失敗', 'error')
  } finally {
    exportingPptx.value = false
  }
}
</script>

<template>
  <div v-if="open" class="cmp-ws" role="region" aria-label="工程方案比較工作區">
    <!-- Compact Top Control Bar -->
    <div class="cmp-topbar">
      <div class="cmp-bar-grp">
        <span class="cmp-title">⇄ 工程比較</span>
        <select v-model="sourceMode" class="cmp-sel" aria-label="比較來源模式">
          <option v-if="flow" value="variants">方案比較 (Baseline / Exp)</option>
          <option v-if="flow" value="step_phase">單站進出站 (Before / After)</option>
          <option value="external_doc">跨檔 / 目標 vs 推演</option>
        </select>
        <template v-if="sourceMode === 'variants' && flow">
          <select v-model="baselineVariantId" class="cmp-sel" aria-label="基準方案">
            <option v-for="v in flow.variants" :key="v.id" :value="v.id">基準: {{ v.name }}</option>
          </select>
          <span class="cmp-vs">vs</span>
          <select v-model="compareVariantId" class="cmp-sel" aria-label="比較方案">
            <option v-for="v in flow.variants" :key="v.id" :value="v.id">比較: {{ v.name }}</option>
          </select>
        </template>
        <template v-if="sourceMode === 'step_phase' && flow">
          <select v-model="selectedStepId" class="cmp-sel" aria-label="指定站點">
            <option v-for="s in flow.steps" :key="s.id" :value="s.id">{{ s.stepCode }} {{ s.name }}</option>
          </select>
        </template>
        <label v-if="sourceMode === 'external_doc'" class="cmp-file-btn">
          載入比較檔 (.sprofile)
          <input type="file" accept=".sprofile,.json" hidden @change="onLoadExternalFile" />
        </label>
        <select v-if="flow && flow.sections.length > 1" v-model="activeSectionId" class="cmp-sel" aria-label="切面">
          <option v-for="sec in flow.sections" :key="sec.id" :value="sec.id">切面 {{ sec.name }}</option>
        </select>
      </div>

      <div class="cmp-bar-grp">
        <div class="cmp-seg" role="group" aria-label="比較檢視模式">
          <button type="button" :class="{ active: viewMode === 'side_by_side' }" @click="viewMode = 'side_by_side'">並排</button>
          <button type="button" :class="{ active: viewMode === 'curtain' }" @click="viewMode = 'curtain'">捲簾</button>
          <button type="button" :class="{ active: viewMode === 'overlay' }" @click="viewMode = 'overlay'">疊圖</button>
          <button type="button" :class="{ active: viewMode === 'original' }" @click="viewMode = 'original'">原圖</button>
        </div>
        <button type="button" class="cmp-btn" @click="onExportComparePng">匯出 PNG (2×)</button>
        <button type="button" class="cmp-btn primary" :disabled="exportingPptx" @click="onExportComparePptx">
          {{ exportingPptx ? '匯出中…' : '匯出 PPTX' }}
        </button>
        <button type="button" class="cmp-btn" @click="emit('close')">返回編輯</button>
      </div>
    </div>

    <!-- Executive Status Ribbon -->
    <div class="cmp-ribbon">
      <span class="ribbon-summary">{{ report.summaryText }}</span>
      <span v-if="report.sectionWarning" class="ribbon-warn">⚠ {{ report.sectionWarning }}</span>
      <span v-if="report.designCheckVersionDiffs?.some(d => d.kind === 'version_only' || d.kind === 'unit_expression_only')" class="ribbon-ver">規格版本：{{ report.designCheckVersionDiffs.filter(d => d.kind === 'version_only' || d.kind === 'unit_expression_only').map(d => `${d.ruleName} ${d.baselineVersion ?? '—'} → ${d.compareVersion ?? '—'}`).join('；') }}</span>
      <span class="ribbon-ms">{{ report.computedAtMs }} ms</span>
    </div>

    <!-- Main Split: Canvas + Compact Diff Drawer -->
    <div class="cmp-main">
      <ComparisonCanvasStage
        ref="stageRef"
        :baseline-snapshot="stageBaselineSnap"
        :compare-snapshot="stageCompareSnap"
        :baseline-label="activeStepDiff ? `${report.baseline.label} · ${activeStepDiff.stepCode}` : report.baseline.label"
        :compare-label="activeStepDiff ? `${report.compare.label} · ${activeStepDiff.stepCode}` : report.compare.label"
        :node-diffs="stageNodeDiffs"
        :view-mode="viewMode"
        :pub-style="store.doc.value.pubStyle"
        :artboard-width="store.activeArtboard.value.width"
        :artboard-height="store.activeArtboard.value.height"
        :focused-node-id="focusedNodeId"
        @focus-node="(id) => { focusedNodeId = id }"
      />

      <aside class="cmp-drawer">
        <div class="cmp-tabs">
          <button type="button" :class="{ active: activeTab === 'final' }" @click="activeTab = 'final'">★ Final</button>
          <button type="button" :class="{ active: activeTab === 'step' }" @click="activeTab = 'step'">
            站點 ({{ report.stepDiffs.filter(s => s.status !== 'unchanged').length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'engineering' }" @click="activeTab = 'engineering'">
            工程差額 ({{ filteredEngDiffs.length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'ng', danger: report.ngSummary.newNg > 0 }" @click="activeTab = 'ng'">
            NG ({{ report.ngSummary.newNg + report.ngSummary.persistentNg }})
          </button>
        </div>

        <!-- Tab 1: Final Product Diff -->
        <div v-if="activeTab === 'final'" class="cmp-panel-body">
          <div class="cmp-meta-line">{{ report.finalDiff.summaryText }}</div>
          <div v-if="!report.finalDiff.nodeDiffs.some(d => d.status !== 'unchanged')" class="cmp-empty">兩方案最終剖面無結構或樣式差異。</div>
          <div
            v-for="d in report.finalDiff.nodeDiffs.filter(x => x.status !== 'unchanged')"
            :key="d.nodeId"
            class="cmp-card"
            :class="[d.status, { focused: focusedNodeId === d.nodeId }]"
            @click="focusedNodeId = d.nodeId"
          >
            <div class="card-row">
              <span class="tag" :class="d.status">{{ d.status === 'added' ? '＋新增' : d.status === 'removed' ? '−移除' : d.status === 'style_only' ? '○僅顯示' : 'Δ變更' }}</span>
              <strong>{{ d.nodeName }}</strong>
            </div>
            <div class="card-sub">{{ [...d.geometryChanges, ...(d.materialChange ? [`材料 ${d.materialChange.from}→${d.materialChange.to}`] : []), ...d.engineeringChanges, ...d.styleOnlyChanges].join(' · ') }}</div>
          </div>
        </div>

        <!-- Tab 2: Step Diff + Step-by-Step Adoption -->
        <div v-if="activeTab === 'step'" class="cmp-panel-body" ref="stepListRef">
          <div class="cmp-filter-row">
            <input v-model="stepSearch" class="cmp-search" placeholder="搜尋站號/站名 (356站)…" />
            <select v-model="stepFilter" class="cmp-sel-sm">
              <option value="changed">僅異動</option>
              <option value="all">全部 ({{ report.stepDiffs.length }})</option>
              <option value="manual">人工站</option>
              <option value="pending">待補</option>
            </select>
          </div>
          <div class="cmp-filter-row"><input v-model="stepJumpCode" class="cmp-search" placeholder="定位站號（如 121 / 200 / 356）" @keydown.enter="locateStepByCode" /><button type="button" class="cmp-btn sm" @click="locateStepByCode">定位</button></div>
          <div v-if="report.stepScope" class="cmp-meta-line">{{ report.stepScope.note }} · 全流程其他既有 NG {{ report.stepScope.fullFlowExistingNgCount }} 項</div>
          <div v-if="adoptionPlan" class="adopt-box" :class="{ err: !adoptionPlan.ok }">
            <div class="adopt-txt">{{ adoptionPlan.ok ? `已選 ${adoptionPlan.selectedStepIds.length} 站 · 以「${adoptionPlan.baselineVariantId ? '原基準' : '目標'}」建立獨立工作副本 · ${adoptionPlan.downstreamImpactSummary}` : adoptionPlan.blockedReason }}</div>
            <button v-if="adoptionPlan.ok" type="button" class="cmp-btn primary sm" @click="executeStepAdoption">逐站採用</button>
          </div>
          <div
            v-for="s in filteredSteps"
            :key="s.stepKey"
            :data-step-id="s.compareStepId || s.baselineStepId || s.stepKey"
            class="cmp-card"
            :class="{ focused: selectedStepId === (s.compareStepId || s.baselineStepId) }"
            @click="selectedStepId = s.compareStepId || s.baselineStepId || null"
          >
            <div class="card-row">
              <input
                v-if="sourceMode === 'variants' && s.compareStepId && s.status !== 'unchanged'"
                type="checkbox"
                :checked="adoptStepIds.includes(s.compareStepId)"
                @click.stop="toggleAdoptStep(s.compareStepId)"
              />
              <span class="mono-code">{{ s.stepCode }}</span>
              <strong class="flex-1">{{ s.stepName }}</strong>
              <button type="button" class="link-btn" @click.stop="jumpToEditorStep(s.compareStepId || s.baselineStepId)">編輯</button>
            </div>
            <div class="card-sub">{{ s.summary }}</div>
          </div>
        </div>

        <!-- Tab 3: Engineering Diff -->
        <div v-if="activeTab === 'engineering'" class="cmp-panel-body">
          <label class="cmp-chk"><input v-model="showUnchangedEng" type="checkbox" /> 顯示未變更項目</label>
          <div v-if="filteredEngDiffs.length === 0" class="cmp-empty">無工程規格數值異動。</div>
          <div
            v-for="e in filteredEngDiffs"
            :key="e.id"
            class="cmp-card"
            :class="{ focused: focusedNodeId === e.nodeId, warn: e.reliability !== 'quantitative' }"
            @click="focusedNodeId = e.nodeId"
          >
            <div class="card-row">
              <strong>{{ e.featureLabel }}</strong>
              <span class="mono-delta" :class="{ pos: (e.delta ?? 0) > 0, neg: (e.delta ?? 0) < 0 }">{{ e.deltaDisplay }}</span>
            </div>
            <div class="card-sub">
              基準 {{ e.baselineDisplay }} → 比較 {{ e.compareDisplay }}
              <strong v-if="e.percentDisplay"> ({{ e.percentDisplay }})</strong>
            </div>
            <div v-if="e.reliabilityNote" class="card-warn">⚠ {{ e.reliabilityNote }}</div>
            <div v-if="e.specVersionChanged" class="card-tag">規格版本 / 上下限已變更</div>
          </div>
        </div>

        <!-- Tab 4: NG & Root-Cause Trace -->
        <div v-if="activeTab === 'ng'" class="cmp-panel-body">
          <div class="ng-banner" :class="{ bad: report.ngSummary.newNg > 0 }">
            <div><strong>{{ report.ngSummary.banner }}</strong></div>
            <div class="card-sub">直接修改 {{ report.ngSummary.directEditCount }} 項 · 下游連動超限 {{ report.ngSummary.downstreamNgCount }} 項</div>
          </div>
          <div class="cmp-filter-row">
            <button type="button" class="chip" :class="{ active: ngFilter === 'all' }" @click="ngFilter = 'all'">全部</button>
            <button type="button" class="chip" :class="{ active: ngFilter === 'ng' }" @click="ngFilter = 'ng'">NG</button>
            <button type="button" class="chip" :class="{ active: ngFilter === 'resolved' }" @click="ngFilter = 'resolved'">已解除</button>
            <button type="button" class="chip" :class="{ active: ngFilter === 'review' }" @click="ngFilter = 'review'">待確認</button>
          </div>
          <div v-for="n in filteredNgDiffs" :key="n.ruleId" class="cmp-card" :class="n.category">
            <div class="card-row">
              <span class="tag" :class="n.category">
                {{ n.category === 'new_ng' ? '新增 NG' : n.category === 'persistent_ng' ? '持續 NG' : n.category === 'resolved_ng' ? '已解除' : n.category === 'needs_review' ? '待確認' : n.category === 'insufficient_data' ? '資料不足' : '符合' }}
              </span>
              <span v-if="n.specMappingStatus && n.specMappingStatus !== 'matched'" class="tag review">{{ n.specMappingStatus === 'missing_spec' ? '缺少原有規格' : n.specMappingStatus === 'disabled_spec' ? '已停用' : n.specMappingStatus === 'unmatched_spec' ? '無法對應' : '新增規格' }}</span>
              <span v-if="n.specChangeKind === 'version_only' || n.specChangeKind === 'unit_expression_only'" class="tag review">{{ n.specChangeKind === 'version_only' ? `純版本 ${n.baselineSpecVersion ?? '—'} → ${n.compareSpecVersion ?? '—'}` : '純單位表達差異' }}</span>
              <strong class="flex-1">{{ n.ruleName }}</strong>
              <span class="mono-code">{{ n.stepCode || n.scope }}</span>
            </div>
            <div class="card-sub">
              {{ n.baselineValue ?? '—' }} → {{ n.compareValue ?? '—' }} {{ n.unit }}
              <template v-if="n.violationAmount !== undefined"> · {{ n.violationSide === 'below' ? '低於下限' : '超出上限' }} {{ n.violationAmount }} {{ n.unit }}</template>
            </div>
            <div class="card-sub">{{ n.causeSummary }}</div>
            <div v-if="n.rootCauseChain.length" class="cause-chain">
              <button
                v-for="(c, idx) in n.rootCauseChain"
                :key="idx"
                type="button"
                class="cause-pill"
                @click="jumpToEditorStep(c.stepId, c.nodeId)"
              >↳ {{ c.stepCode || '來源' }} · {{ c.evidence }}</button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.cmp-ws { position: absolute; inset: 0; z-index: 90; display: flex; flex-direction: column; background: var(--surface); color: var(--ink); font-size: 12px; }
.cmp-topbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; border-bottom: 1px solid var(--line-strong); background: var(--surface-subtle); flex-wrap: wrap; }
.cmp-bar-grp { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.cmp-title { font-weight: 700; font-size: 12.5px; color: var(--accent); padding-right: 4px; }
.cmp-vs { font-size: 11px; color: var(--muted); font-weight: 700; }
.cmp-sel, .cmp-sel-sm { height: 26px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface); color: var(--ink); font-size: 11.5px; }
.cmp-sel-sm { height: 24px; font-size: 11px; }
.cmp-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 5px; overflow: hidden; }
.cmp-seg button { height: 26px; padding: 0 9px; border: none; background: var(--surface); color: var(--ink-secondary); font-size: 11px; font-weight: 600; cursor: pointer; }
.cmp-seg button.active { background: var(--accent); color: var(--accent-ink); }
.cmp-btn, .cmp-file-btn { height: 26px; padding: 0 10px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface); color: var(--ink); font-size: 11.5px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; }
.cmp-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.cmp-btn.sm { height: 22px; padding: 0 8px; font-size: 11px; }
.cmp-ribbon { display: flex; align-items: center; gap: 10px; padding: 4px 12px; border-bottom: 1px solid var(--line); background: var(--surface); font-size: 11px; }
.ribbon-summary { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ribbon-warn { color: #d97706; font-weight: 600; } .ribbon-ver { color: #4338ca; font-weight: 600; }
.cmp-meta-line { font-size: 11px; color: #64748b; margin: 4px 0 6px; }
.ribbon-ms, .mono-code, .mono-delta { font-family: var(--font-mono); }
.ribbon-ms { color: var(--muted); }
.cmp-main { flex: 1; min-height: 0; display: flex; }
.cmp-drawer { width: 320px; min-width: 270px; max-width: 36vw; border-left: 1px solid var(--line-strong); display: flex; flex-direction: column; background: var(--surface); min-height: 0; }
.cmp-tabs { display: grid; grid-template-columns: repeat(4, 1fr); border-bottom: 1px solid var(--line); background: var(--surface-subtle); }
.cmp-tabs button { height: 32px; border: none; border-bottom: 2px solid transparent; background: transparent; color: var(--muted); font-size: 11px; font-weight: 600; cursor: pointer; }
.cmp-tabs button.active { color: var(--accent); border-bottom-color: var(--accent); background: var(--surface); }
.cmp-tabs button.danger { color: #dc2626; }
.cmp-panel-body { flex: 1; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.cmp-meta-line, .cmp-chk { font-size: 11px; color: var(--muted); display: flex; align-items: center; gap: 5px; }
.cmp-empty { padding: 16px 8px; text-align: center; color: var(--muted); font-size: 11.5px; }
.cmp-filter-row, .card-row { display: flex; align-items: center; gap: 5px; }
.card-row { font-size: 11.5px; }
.cmp-search { flex: 1; height: 24px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; }
.cmp-card { border: 1px solid var(--line); border-radius: 6px; padding: 6px 8px; background: var(--surface-subtle); cursor: pointer; display: flex; flex-direction: column; gap: 3px; }
.cmp-card.focused { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.cmp-card.new_ng, .cmp-card.persistent_ng { border-color: rgba(220, 38, 38, 0.5); background: rgba(220, 38, 38, 0.05); }
.cmp-card.resolved_ng { border-color: rgba(16, 185, 129, 0.5); background: rgba(16, 185, 129, 0.05); }
.flex-1 { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card-sub { font-size: 10.5px; color: var(--muted); line-height: 1.35; }
.card-warn { font-size: 10.5px; color: #d97706; font-weight: 600; }
.card-tag { font-size: 10px; color: #7c3aed; font-weight: 600; }
.tag { font-size: 10px; padding: 1px 5px; border-radius: 4px; font-weight: 700; }
.tag.added, .tag.resolved_ng { background: rgba(16, 185, 129, 0.16); color: #059669; }
.tag.removed, .tag.new_ng, .tag.persistent_ng { background: rgba(220, 38, 38, 0.15); color: #dc2626; }
.tag.geometry_changed, .tag.engineering_changed, .tag.needs_review { background: rgba(217, 119, 6, 0.16); color: #d97706; }
.tag.style_only, .tag.insufficient_data { background: rgba(100, 116, 139, 0.16); color: #475569; }
.mono-code { font-size: 10.5px; font-weight: 700; color: var(--accent); }
.mono-delta { font-size: 11px; font-weight: 700; margin-left: auto; }
.mono-delta.pos { color: #059669; }
.mono-delta.neg { color: #dc2626; }
.link-btn { border: none; background: transparent; color: var(--accent); font-size: 10.5px; font-weight: 600; cursor: pointer; padding: 0 3px; }
.adopt-box { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 8px; border-radius: 6px; border: 1px solid rgba(37, 99, 235, 0.4); background: rgba(37, 99, 235, 0.06); }
.adopt-box.err { border-color: rgba(220, 38, 38, 0.45); background: rgba(220, 38, 38, 0.06); color: #dc2626; }
.adopt-txt { font-size: 10.5px; flex: 1; }
.ng-banner { padding: 7px 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--surface-subtle); }
.ng-banner.bad { border-color: rgba(220, 38, 38, 0.5); background: rgba(220, 38, 38, 0.07); color: #b91c1c; }
.chip { height: 22px; padding: 0 8px; border-radius: 99px; border: 1px solid var(--line); background: var(--surface); color: var(--muted); font-size: 10.5px; cursor: pointer; }
.chip.active { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.cause-chain { display: flex; flex-direction: column; gap: 3px; margin-top: 2px; }
.cause-pill { text-align: left; border: 1px dashed var(--accent); background: transparent; color: var(--accent); border-radius: 4px; padding: 2px 6px; font-size: 10.5px; cursor: pointer; }
</style>
