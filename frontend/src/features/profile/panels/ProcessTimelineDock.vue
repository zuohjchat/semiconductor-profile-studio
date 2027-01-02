<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import * as apiW2 from '../apiWave2'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'
import ProcessStepOpsBar from './ProcessStepOpsBar.vue'
import ProcessTimelineBar from './ProcessTimelineBar.vue'
import ReimportFlowModal from './ReimportFlowModal.vue'

const props = defineProps<{ store: StudioStore; timeline: ProcessTimelineState }>()
const emit = defineEmits<{ (e: 'clear-cloud'): void }>()

const searchQ = ref('')
const filterMode = ref<'all' | 'key' | 'changed' | 'pending' | 'ng'>('all')
const pageIndex = ref(0)
const PAGE_SIZE = 24

// Inline sub-forms
const showImport = ref(false)
const importError = ref('')
const importBusy = ref(false)
const reimportOpen = ref(false)
const reimportFilename = ref('')
const reimportBase64 = ref('')
const reimportParsed = ref<Awaited<ReturnType<typeof apiW2.parseFlowTable>> | null>(null)

const showNewVariant = ref(false)
const newVariantName = ref('')
const showNewSection = ref(false)
const newSectionName = ref('')
const showAddStep = ref(false)
const newStepCode = ref('')
const newStepName = ref('')
const showBatchConfirm = ref(false)
const showDemoMenu = ref(false)

// Multi-select for scoped batch carry-forward
const selectedStepIds = ref<string[]>([])
const lastClickedStepId = ref<string | null>(null)

const flow = computed(() => props.timeline.flow.value)
const tl = computed(() => props.timeline.timeline.value)
const checks = computed(() => props.timeline.designChecks.value)

// Clear multi-select when document changes
watch(
  () => props.store.docEpoch.value,
  () => {
    selectedStepIds.value = []
    lastClickedStepId.value = null
    showBatchConfirm.value = false
    reimportOpen.value = false
  },
)

const filteredSteps = computed(() => {
  const f = flow.value
  const t = tl.value
  if (!f || !t) return []
  const q = searchQ.value.trim().toLowerCase()
  const ngSet = props.timeline.ngStepIds.value
  return t.steps.filter((s) => {
    const raw = f.steps.find((x) => x.id === s.stepId)
    if (filterMode.value === 'key' && !raw?.keyStep) return false
    if (filterMode.value === 'changed' && s.mode !== 'delta_commands' && s.mode !== 'checkpoint' && s.mode !== 'manual_override') return false
    if (filterMode.value === 'pending' && s.syncState !== 'pending' && s.syncState !== 'needs_review') return false
    if (filterMode.value === 'ng' && !ngSet.has(s.stepId)) return false
    if (q) {
      const hay = `${s.stepCode} ${s.stepName} ${raw?.category ?? ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredSteps.value.length / PAGE_SIZE)))
const pagedSteps = computed(() => {
  const safePage = Math.min(pageIndex.value, totalPages.value - 1)
  const start = safePage * PAGE_SIZE
  return filteredSteps.value.slice(start, start + PAGE_SIZE)
})

const activeStepMeta = computed(() => props.timeline.activeResolvedStep.value)
const activeStepIndex = computed(() => {
  const t = tl.value
  const f = flow.value
  if (!t || !f || f.activeStepId === 'final') return -1
  return t.steps.findIndex((s) => s.stepId === f.activeStepId)
})

// Keep current active step visible when jumping via Prev/Next or NG locate
watch(
  () => flow.value?.activeStepId,
  (sid) => {
    if (!sid || sid === 'final') return
    const idx = filteredSteps.value.findIndex((s) => s.stepId === sid)
    if (idx >= 0) {
      pageIndex.value = Math.floor(idx / PAGE_SIZE)
    }
  },
)

/** Scoped pending targets for Batch Carry-Forward (never blindly applies to hidden steps!) */
const batchCarryScope = computed(() => {
  const t = tl.value
  if (!t) return { ids: [] as string[], label: '' }
  if (selectedStepIds.value.length > 0) {
    const selSet = new Set(selectedStepIds.value)
    const ids = t.steps.filter((s) => selSet.has(s.stepId) && s.isPending).map((s) => s.stepId)
    return { ids, label: `已勾選的 ${selectedStepIds.value.length} 站中之 ${ids.length} 個待補站` }
  }
  const isFiltered = Boolean(searchQ.value.trim() || filterMode.value !== 'all')
  if (isFiltered) {
    const ids = filteredSteps.value.filter((s) => s.isPending).map((s) => s.stepId)
    return { ids, label: `目前篩選結果（${filteredSteps.value.length} 站）中之 ${ids.length} 個待補站` }
  }
  const ids = t.steps.filter((s) => s.isPending).map((s) => s.stepId)
  return { ids, label: `整份流程全部 ${ids.length} 個待補站` }
})

function stepDotClass(stepId: string, syncState: string): string {
  if (props.timeline.ngStepIds.value.has(stepId)) return 'ng'
  if (syncState === 'error') return 'ng'
  if (syncState === 'needs_review') return 'review'
  if (syncState === 'pending') return 'pending'
  return 'synced'
}

function modeShortLabel(mode: string): string {
  if (mode === 'carry_forward') return '沿用'
  if (mode === 'delta_commands') return '變更'
  if (mode === 'checkpoint') return '基準'
  if (mode === 'manual_override') return '人工'
  return '待補'
}

function onCardClick(stepId: string, e: MouseEvent) {
  if (e.shiftKey && lastClickedStepId.value) {
    const list = filteredSteps.value
    const a = list.findIndex((s) => s.stepId === lastClickedStepId.value)
    const b = list.findIndex((s) => s.stepId === stepId)
    if (a >= 0 && b >= 0) {
      const [lo, hi] = a <= b ? [a, b] : [b, a]
      const rangeIds = list.slice(lo, hi + 1).map((s) => s.stepId)
      selectedStepIds.value = [...new Set([...selectedStepIds.value, ...rangeIds])]
      return
    }
  }
  if (e.ctrlKey || e.metaKey) {
    const idx = selectedStepIds.value.indexOf(stepId)
    if (idx >= 0) selectedStepIds.value.splice(idx, 1)
    else selectedStepIds.value.push(stepId)
    lastClickedStepId.value = stepId
    return
  }
  selectedStepIds.value = []
  lastClickedStepId.value = stepId
  props.timeline.selectStep(stepId)
}

function stepPrevNext(dir: -1 | 1) {
  const t = tl.value
  const f = flow.value
  if (!t || !f || !t.steps.length) return
  if (f.activeStepId === 'final') {
    if (dir < 0) props.timeline.selectStep(t.steps[t.steps.length - 1].stepId)
    return
  }
  const idx = t.steps.findIndex((s) => s.stepId === f.activeStepId)
  const next = idx + dir
  if (next >= 0 && next < t.steps.length) {
    props.timeline.selectStep(t.steps[next].stepId)
  } else if (next >= t.steps.length) {
    props.timeline.selectStep('final')
  }
}

function jumpNextNg() {
  const ngResults = checks.value.results.filter((r) => r.status === 'ng')
  if (!ngResults.length) return
  const curId = flow.value?.activeStepId
  const curIdx = ngResults.findIndex((r) => (r.scope === 'final' ? 'final' : r.stepId) === curId)
  const target = ngResults[(curIdx + 1) % ngResults.length]
  if (target.scope === 'final') {
    props.timeline.selectStep('final')
  } else if (target.stepId) {
    props.timeline.selectStep(target.stepId, target.scope === 'step_before' ? 'before' : 'after')
  }
}

function createVariant() {
  const name = newVariantName.value.trim() || `Exp ${String.fromCharCode(65 + (flow.value?.variants.length ?? 1) - 1)}`
  const res = props.store.dispatch({
    type: 'flow.variant_create',
    name,
    baseVariantId: flow.value?.activeVariantId,
    activate: true,
  })
  if (res.ok) {
    newVariantName.value = ''
    showNewVariant.value = false
    props.store.showToast(`已建立獨立實驗方案「${name}」（修改不污染原版）`)
  }
}

function createSection() {
  const name = newSectionName.value.trim() || `B–B'`
  const res = props.store.dispatch({
    type: 'flow.section_add',
    name,
    baseArtboardId: props.store.activeArtboard.value.id,
  })
  if (res.ok && res.createdIds?.[0]) {
    newSectionName.value = ''
    showNewSection.value = false
    props.timeline.selectSection(res.createdIds[0])
    props.store.showToast(`已新增並切換至切面「${name}」`)
  }
}

function addManualStep() {
  if (!newStepName.value.trim()) return
  const f = flow.value
  const res = props.store.dispatch({
    type: 'flow.step_add',
    stepCode: newStepCode.value.trim() || `S${String(((f?.steps.length ?? 0) + 1) * 10).padStart(3, '0')}`,
    name: newStepName.value.trim(),
    insertAfterStepId: f && f.activeStepId !== 'final' ? f.activeStepId : undefined,
    mode: 'pending',
    keyStep: true,
  })
  if (res.ok) {
    newStepCode.value = ''
    newStepName.value = ''
    showAddStep.value = false
    if (res.createdIds?.[0]) props.timeline.selectStep(res.createdIds[0], 'after')
    props.store.showToast('已插入新製程站（標為待補，絕不偽裝完成）')
  }
}

function applyBatchCarryForward() {
  const scope = batchCarryScope.value
  if (!scope.ids.length) {
    props.store.showToast('所選範圍內沒有待補站點')
    showBatchConfirm.value = false
    return
  }
  const res = props.store.dispatch({
    type: 'flow.step_set_mode',
    stepIds: scope.ids,
    mode: 'carry_forward',
    reason: `批次指定明確沿用前站（${scope.label}）`,
  })
  if (res.ok) {
    showBatchConfirm.value = false
    selectedStepIds.value = []
    props.store.showToast(`已將 ${scope.ids.length} 個待補站點設為「明確沿用」（Ctrl+Z 可復原）`)
  }
}

async function onUploadFlowFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  importBusy.value = true
  importError.value = ''
  try {
    const buf = await file.arrayBuffer()
    const bytes = new Uint8Array(buf)
    let bin = ''
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    const b64 = btoa(bin)
    const data = await apiW2.parseFlowTable({ filename: file.name, contentBase64: b64 })
    reimportFilename.value = file.name
    reimportBase64.value = b64
    reimportParsed.value = data
    showImport.value = false
    reimportOpen.value = true
  } catch (err) {
    importError.value = err instanceof Error ? err.message : '解析站表失敗'
  } finally {
    importBusy.value = false
    ;(e.target as HTMLInputElement).value = ''
  }
}

function triggerLoadDemo(kind: '20' | '356') {
  showDemoMenu.value = false
  if (kind === '20') props.timeline.load20StepDemo(() => emit('clear-cloud'))
  else props.timeline.load356StepDemo(() => emit('clear-cloud'))
}
</script>

<template>
  <section v-if="flow && tl" class="pt-dock" :class="{ expanded: timeline.dockExpanded.value }" aria-label="製程站序時間軸">
    <ProcessTimelineBar
      :timeline="timeline"
      :active-step-index="activeStepIndex"
      @prev-next="stepPrevNext"
      @jump-next-ng="jumpNextNg"
    />

    <!-- Expandable compact workspace for 20..356+ steps -->
    <div v-if="timeline.dockExpanded.value" class="pt-body">
      <div class="pt-controls">
        <input
          v-model="searchQ"
          class="pt-search"
          placeholder="搜尋站號 / 站名 / 分類…"
          @input="pageIndex = 0"
        />
        <div class="pt-filters">
          <button type="button" :class="{ active: filterMode === 'all' }" @click="filterMode = 'all'; pageIndex = 0">全部 ({{ tl.steps.length }})</button>
          <button type="button" :class="{ active: filterMode === 'key' }" @click="filterMode = 'key'; pageIndex = 0">關鍵站</button>
          <button type="button" :class="{ active: filterMode === 'changed' }" @click="filterMode = 'changed'; pageIndex = 0">幾何變更</button>
          <button type="button" :class="{ active: filterMode === 'pending' }" @click="filterMode = 'pending'; pageIndex = 0">待補/核對</button>
          <button type="button" :class="{ active: filterMode === 'ng', ng: checks.ngCount > 0 }" @click="filterMode = 'ng'; pageIndex = 0">NG ({{ checks.ngCount }})</button>
        </div>
        <div class="pt-tools">
          <button type="button" class="pt-mini" @click="showAddStep = !showAddStep">＋ 插站</button>
          <button type="button" class="pt-mini" @click="showNewSection = !showNewSection">＋ 切面</button>
          <button type="button" class="pt-mini" @click="showNewVariant = !showNewVariant">＋ 實驗方案</button>
          <button
            type="button"
            class="pt-mini"
            :class="{ primary: selectedStepIds.length > 0 }"
            @click="showBatchConfirm = !showBatchConfirm"
          >
            批次沿用{{ selectedStepIds.length ? ` (${selectedStepIds.length})` : '' }}
          </button>
          <button type="button" class="pt-mini" @click="showImport = !showImport">匯入 CSV/XLSX</button>
          <div class="pt-demo-wrap">
            <button type="button" class="pt-mini" @click="showDemoMenu = !showDemoMenu">範例 ▾</button>
            <div v-if="showDemoMenu" class="pt-demo-pop">
              <button type="button" @click="triggerLoadDemo('20')">20 站 SiC 範例</button>
              <button type="button" @click="triggerLoadDemo('356')">356 站合成 Fab 範例</button>
            </div>
          </div>
        </div>
      </div>

      <ProcessStepOpsBar
        v-if="activeStepMeta"
        :store="store"
        :active-step-meta="activeStepMeta"
        :active-step-index="activeStepIndex"
        :total-steps="tl.steps.length"
        :selected-count="selectedStepIds.length"
        @clear-selection="selectedStepIds = []"
      />

      <!-- Inline sub-forms -->
      <div v-if="showNewVariant" class="pt-inline-form">
        <input v-model="newVariantName" placeholder="新實驗方案名稱（如 Exp A）" @keydown.enter="createVariant" />
        <button type="button" class="pt-mini primary" @click="createVariant">建立隔離方案</button>
      </div>
      <div v-if="showNewSection" class="pt-inline-form">
        <input v-model="newSectionName" placeholder="新切面名稱（如 B–B' Termination）" @keydown.enter="createSection" />
        <button type="button" class="pt-mini primary" @click="createSection">建立切面</button>
      </div>
      <div v-if="showAddStep" class="pt-inline-form">
        <input v-model="newStepCode" placeholder="站號 (如 S035)" style="width: 96px" />
        <input v-model="newStepName" placeholder="新站名稱" @keydown.enter="addManualStep" />
        <button type="button" class="pt-mini primary" @click="addManualStep">插入目前站後</button>
      </div>
      <div v-if="showImport" class="pt-inline-form">
        <input type="file" accept=".csv,.xlsx" :disabled="importBusy" @change="onUploadFlowFile" />
        <span class="pt-muted">匯入前將先顯示差異預覽，不會直接覆蓋既有圖面</span>
        <span v-if="importError" class="pt-err">{{ importError }}</span>
      </div>
      <div v-if="showBatchConfirm" class="pt-inline-form warn">
        <span>批次沿用範圍：<strong>{{ batchCarryScope.label }}</strong>（提示：可用 Ctrl/Shift 多選局部站點）</span>
        <button type="button" class="pt-mini primary" :disabled="!batchCarryScope.ids.length" @click="applyBatchCarryForward">
          確認套用 ({{ batchCarryScope.ids.length }})
        </button>
        <button type="button" class="pt-mini" @click="showBatchConfirm = false">取消</button>
      </div>

      <div class="pt-strip-wrap">
        <div class="pt-strip">
          <button
            v-for="s in pagedSteps"
            :key="s.stepId"
            type="button"
            class="pt-card"
            :class="{
              active: flow.activeStepId === s.stepId,
              multi: selectedStepIds.includes(s.stepId),
              ng: timeline.ngStepIds.value.has(s.stepId),
            }"
            :title="`${s.stepCode} ${s.stepName} (${s.syncReason || modeShortLabel(s.mode)}) · Ctrl/Shift 多選`"
            @click="onCardClick(s.stepId, $event)"
          >
            <span class="pt-dot" :class="stepDotClass(s.stepId, s.syncState)" />
            <span class="pt-code">{{ s.stepCode }}</span>
            <span class="pt-sname">{{ s.stepName }}</span>
            <span class="pt-mode">{{ modeShortLabel(s.mode) }}</span>
          </button>
        </div>

        <div v-if="totalPages > 1" class="pt-pager">
          <button type="button" class="pt-mini" :disabled="pageIndex <= 0" @click="pageIndex--">上頁</button>
          <span>{{ pageIndex + 1 }} / {{ totalPages }}（{{ filteredSteps.length }} 站）</span>
          <button type="button" class="pt-mini" :disabled="pageIndex >= totalPages - 1" @click="pageIndex++">下頁</button>
        </div>
      </div>

      <div v-if="flow.activeStepId === 'final' && tl.finalView.gapSummary" class="pt-gap-bar">
        <span>⚠ {{ tl.finalView.gapSummary }}（最近有效站：{{ tl.finalView.lastValidStepCode || '無' }}）</span>
        <button v-if="tl.finalView.lastValidStepId" type="button" class="pt-mini" @click="timeline.selectStep(tl.finalView.lastValidStepId, 'after')">
          前往最近有效站編輯
        </button>
      </div>
      <div v-else-if="activeStepMeta && flow.viewPhase === 'delta'" class="pt-gap-bar info">
        <span>
          本站變更檢視：
          <strong class="c-add">+ 新增 {{ activeStepMeta.delta.addedIds.length }}</strong> ·
          <strong class="c-mod">~ 修改 {{ activeStepMeta.delta.modifiedIds.length }}</strong> ·
          <strong class="c-rem">− 移除 {{ activeStepMeta.delta.removedIds.length }}</strong> ·
          保持不變 {{ Math.max(0, activeStepMeta.after.nodeIds.length - activeStepMeta.delta.addedIds.length - activeStepMeta.delta.modifiedIds.length) }}
        </span>
        <button type="button" class="pt-mini" @click="timeline.selectStep(activeStepMeta.stepId, 'after')">切換回出站編輯</button>
      </div>
      <div v-else-if="activeStepMeta && flow.viewPhase === 'before'" class="pt-gap-bar info">
        <span>目前為「{{ activeStepMeta.stepCode }} 進站」唯讀檢視（上游輸入剖面）</span>
        <button type="button" class="pt-mini" @click="timeline.selectStep(activeStepMeta.stepId, 'after')">切換至出站編輯</button>
      </div>
    </div>

    <ReimportFlowModal
      :open="reimportOpen"
      :store="store"
      :timeline="timeline"
      :filename="reimportFilename"
      :content-base64="reimportBase64"
      :parsed="reimportParsed"
      @close="reimportOpen = false"
      @update:parsed="reimportParsed = $event"
    />
  </section>
</template>

<style scoped>
.pt-dock { background: var(--surface); border-top: 1px solid var(--line); display: flex; flex-direction: column; z-index: 24; font-size: 11px; min-width: 0; width: 100%; max-width: 100%; overflow: visible; position: relative; }
.pt-sel-sm { height: 22px; padding: 0 5px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--ink); font-size: 10.5px; }
.pt-body { border-top: 1px solid var(--line); padding: 6px 10px 8px; display: flex; flex-direction: column; gap: 5px; max-height: 196px; }
.pt-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.pt-search { height: 24px; width: 168px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; }
.pt-filters { display: flex; gap: 3px; }
.pt-filters button { height: 22px; padding: 0 7px; border: 1px solid var(--line); border-radius: 99px; background: transparent; color: var(--muted); font-size: 10.5px; cursor: pointer; }
.pt-filters button.active { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.pt-filters button.ng { border-color: rgba(220, 38, 38, 0.5); color: #dc2626; }
.pt-filters button.ng.active { background: #dc2626; color: #fff; }
.pt-tools { margin-left: auto; display: flex; gap: 4px; flex-wrap: wrap; align-items: center; }
.pt-demo-wrap { position: relative; }
.pt-demo-pop { position: absolute; right: 0; bottom: 26px; display: flex; flex-direction: column; gap: 2px; min-width: 150px; padding: 4px; background: var(--surface); border: 1px solid var(--line-strong); border-radius: 6px; box-shadow: var(--shadow-lg); z-index: 40; }
.pt-demo-pop button { border: none; background: transparent; color: var(--ink); text-align: left; padding: 5px 8px; border-radius: 4px; font-size: 11px; cursor: pointer; }
.pt-demo-pop button:hover { background: var(--surface-hover); }
.pt-step-ops { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 3px 6px; border-radius: 5px; background: var(--surface-subtle); font-size: 10.5px; }
.pt-ops-lbl { color: var(--ink-secondary); margin-right: 4px; }
.pt-sel-hint { margin-left: auto; display: inline-flex; align-items: center; gap: 5px; color: var(--accent); font-weight: 600; }
.pt-mini { height: 22px; padding: 0 7px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface-subtle); color: var(--ink); font-size: 10.5px; cursor: pointer; white-space: nowrap; }
.pt-mini.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.pt-mini.danger { color: #dc2626; }
.pt-mini:disabled { opacity: 0.4; cursor: not-allowed; }
.pt-inline-form { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pt-inline-form.warn { padding: 4px 8px; border-radius: 5px; background: rgba(217, 119, 6, 0.1); color: #b45309; }
.pt-inline-form input { height: 24px; padding: 0 6px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; }
.pt-muted { color: var(--muted); font-size: 10.5px; }
.pt-err { color: #dc2626; font-size: 10.5px; }
.pt-strip-wrap { display: flex; align-items: center; gap: 8px; min-height: 54px; min-width: 0; width: 100%; overflow: hidden; }
.pt-strip { flex: 1; min-width: 0; display: flex; gap: 5px; overflow-x: auto; padding-bottom: 2px; }
.pt-card { flex: 0 0 132px; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 5px 7px; border: 1px solid var(--line); border-radius: 6px; background: var(--surface-subtle); color: var(--ink); cursor: pointer; text-align: left; position: relative; }
.pt-card.active { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); background: color-mix(in srgb, var(--accent) 10%, var(--surface)); }
.pt-card.multi { border-color: #2563eb; background: rgba(37, 99, 235, 0.12); }
.pt-card.ng { border-color: rgba(220, 38, 38, 0.7); }
.pt-dot { position: absolute; top: 6px; right: 6px; width: 7px; height: 7px; border-radius: 50%; }
.pt-dot.synced { background: #10b981; }
.pt-dot.review { background: #f59e0b; }
.pt-dot.pending { background: #94a3b8; }
.pt-dot.ng { background: #dc2626; }
.pt-code { font-family: var(--font-mono); font-size: 10px; font-weight: 700; color: var(--accent); }
.pt-sname { font-size: 10.5px; font-weight: 600; max-width: 114px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-mode { font-size: 9.5px; color: var(--muted); }
.pt-pager { display: flex; align-items: center; gap: 5px; font-size: 10.5px; color: var(--muted); white-space: nowrap; }
.pt-gap-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10.5px; padding: 3px 8px; border-radius: 4px; background: rgba(217, 119, 6, 0.12); color: #b45309; }
.pt-gap-bar.info { background: rgba(37, 99, 235, 0.1); color: var(--ink); }
.c-add { color: #059669; }
.c-mod { color: #d97706; }
.c-rem { color: #dc2626; }
</style>
