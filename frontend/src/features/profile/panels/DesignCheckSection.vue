<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatPreciseNumber, specMeasurements } from '../document/sem'
import type { SpecUnit } from '../document/types'
import type { DesignSpecRule, DesignSpecScope } from '../process/types'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'
import DesignCheckForm from './DesignCheckForm.vue'

const props = defineProps<{ store: StudioStore; timeline: ProcessTimelineState }>()

const showCreate = ref(false)
const editingRule = ref<DesignSpecRule | null>(null)
const expandedRuleId = ref<string | null>(null)
const filterStatus = ref<'all' | 'issues'>('all')

const summary = computed(() => props.timeline.designChecks.value)
const delta = computed(() => props.timeline.lastChangeDelta.value)
const flow = computed(() => props.timeline.flow.value)
const is20StepDemo = computed(() => props.store.doc.value.id === 'doc_flow_20_demo')

const visibleResults = computed(() => {
  if (filterStatus.value === 'issues') {
    return summary.value.results.filter(
      (r) => r.status === 'ng' || r.status === 'needs_review' || r.status === 'insufficient_data',
    )
  }
  return summary.value.results
})

function openCreateForm() {
  editingRule.value = null
  showCreate.value = true
}

function openEditForm(ruleId: string) {
  const rule = props.store.doc.value.designChecks?.find((r) => r.id === ruleId) ?? null
  if (!rule) return
  editingRule.value = rule
  showCreate.value = true
}

function toggleRuleEnabled(ruleId: string) {
  const rule = props.store.doc.value.designChecks?.find((r) => r.id === ruleId)
  if (!rule) return
  props.store.dispatch({
    type: 'design_check.upsert',
    rule: { ...rule, enabled: rule.enabled === false },
  })
}

function removeRule(ruleId: string) {
  props.store.dispatch({ type: 'design_check.delete', ruleId })
}

function statusLabel(status: string): string {
  if (status === 'pass') return '符合'
  if (status === 'ng') return 'NG'
  if (status === 'needs_review') return '待核對'
  if (status === 'insufficient_data') return '資料不足'
  if (status === 'reference_only') return '僅供對照'
  return '已停用'
}

function scopeBadge(scope: DesignSpecScope, stepCode?: string): string {
  if (scope === 'final') return 'Final'
  if (scope === 'step_before') return `${stepCode || '站點'} 進站`
  if (scope === 'step_after') return `${stepCode || '站點'} 出站`
  return '單張圖'
}

function unitGlyph(u: SpecUnit): string {
  return u === 'um' ? 'μm' : u === 'A' ? 'Å' : u === 'deg' ? '°' : u === 'ratio' ? '' : u
}

function externalMeasForRule(ruleId: string) {
  const rule = props.store.doc.value.designChecks?.find((r) => r.id === ruleId)
  if (!rule) return []
  const firstRef = rule.terms.find((t) => t.ref.nodeId && t.ref.paramKey)?.ref
  if (!firstRef?.nodeId || !firstRef?.paramKey) return []
  const node = props.store.doc.value.nodes[firstRef.nodeId]
  const sp = node?.specs?.[firstRef.paramKey]
  return sp ? specMeasurements(firstRef.nodeId, firstRef.paramKey, sp) : []
}

function quickDemo200to170() {
  const f = flow.value
  if (!f) return
  const s010 = f.steps.find((s) => s.id === 'stp_010')
  if (!s010) return
  const curVal = s010.sections[f.activeSectionId]?.checkpoint?.nodes?.ly_s010_film?.specs?.thickness?.designValue
  props.timeline.updateStepNodeDesignValue('stp_010', 'ly_s010_film', 'thickness', curVal === 170 ? 200 : 170)
}
</script>

<template>
  <section class="dc-sec" aria-label="跨層工程規格檢查">
    <div class="dc-hdr">
      <span class="dc-title">工程規格檢查</span>
      <span
        class="dc-badge"
        :class="{
          ng: summary.ngCount > 0,
          ok: summary.allCheckedPassed,
          warn: summary.ngCount === 0 && (summary.needsReviewCount + summary.insufficientCount) > 0,
        }"
      >
        {{ summary.statusBanner }}
      </span>
    </div>

    <div v-if="delta && (delta.newNg.length || delta.resolvedNg.length)" class="dc-delta">
      {{ delta.summaryText }}
    </div>

    <div v-if="is20StepDemo" class="dc-quick">
      <button type="button" class="dc-btn accent" @click="quickDemo200to170">
        ⚡ 範例快捷：切換 S010 膜厚 (200 ↔ 170 nm)
      </button>
    </div>

    <div v-if="summary.results.length > 1" class="dc-filter-row">
      <button type="button" :class="{ active: filterStatus === 'all' }" @click="filterStatus = 'all'">
        全部 ({{ summary.results.length }})
      </button>
      <button
        type="button"
        :class="{ active: filterStatus === 'issues', ng: summary.ngCount > 0 }"
        @click="filterStatus = 'issues'"
      >
        異常 / 待核對 ({{ summary.ngCount + summary.needsReviewCount + summary.insufficientCount }})
      </button>
    </div>

    <div v-if="visibleResults.length" class="dc-list">
      <div v-for="r in visibleResults" :key="r.ruleId" class="dc-item" :class="r.status">
        <div class="dc-row" @click="expandedRuleId = expandedRuleId === r.ruleId ? null : r.ruleId">
          <span class="dc-tag" :class="r.status">{{ statusLabel(r.status) }}</span>
          <span class="dc-name" :title="r.ruleName">{{ r.ruleName }}</span>
          <span v-if="r.actualValue !== undefined" class="dc-val">
            {{ formatPreciseNumber(r.actualValue) }} {{ unitGlyph(r.unit) }}
          </span>
        </div>
        <div class="dc-meta-line">
          <span class="dc-scope-chip">{{ scopeBadge(r.scope, r.stepCode) }}</span>
          <span v-if="r.min !== undefined || r.max !== undefined" class="dc-bounds">
            規格 {{ r.min !== undefined ? r.min : '−∞' }}～{{ r.max !== undefined ? r.max : '+∞' }} {{ unitGlyph(r.unit) }}
          </span>
        </div>
        <div class="dc-reason">{{ r.reason }}</div>

        <div v-if="expandedRuleId === r.ruleId" class="dc-detail">
          <div class="dc-expr">{{ r.expressionText }}</div>
          <div v-if="r.sourceRefs.length" class="dc-srcs">
            <span class="dc-src-lbl">來源定位：</span>
            <button
              v-for="(src, idx) in r.sourceRefs"
              :key="idx"
              type="button"
              class="dc-link"
              @click="timeline.locateRuleSource(src.stepId, src.nodeId, r.scope === 'step_before' ? 'before' : 'after')"
            >
              {{ src.label }}{{ src.valueText ? ` (${src.valueText})` : '' }}
            </button>
          </div>
          <div v-if="externalMeasForRule(r.ruleId).length" class="dc-meas-note">
            外部實測對照：{{ externalMeasForRule(r.ruleId).map((m) => `${m.label} ${m.rawText}`).join(' · ') }}
          </div>
          <div class="dc-detail-foot">
            <button
              v-if="r.stepId"
              type="button"
              class="dc-mini"
              @click="timeline.selectStep(r.stepId, r.scope === 'step_before' ? 'before' : 'after')"
            >
              跳至 {{ r.stepCode || r.stepId }}
            </button>
            <button v-else-if="r.scope === 'final'" type="button" class="dc-mini" @click="timeline.selectStep('final')">
              檢視 Final
            </button>
            <button type="button" class="dc-mini" @click="openEditForm(r.ruleId)">編輯</button>
            <button type="button" class="dc-mini" @click="toggleRuleEnabled(r.ruleId)">
              {{ r.status === 'not_applicable' ? '啟用' : '停用' }}
            </button>
            <button type="button" class="dc-mini danger" @click="removeRule(r.ruleId)">刪除</button>
          </div>
        </div>
      </div>
    </div>

    <div class="dc-actions">
      <button type="button" class="dc-btn" @click="showCreate ? (showCreate = false) : openCreateForm()">
        {{ showCreate ? '收起表單' : '＋ 新增規格檢查規則' }}
      </button>
    </div>

    <DesignCheckForm
      v-if="showCreate"
      :store="store"
      :timeline="timeline"
      :editing-rule="editingRule"
      @close="showCreate = false; editingRule = null"
    />
  </section>
</template>

<style scoped>
.dc-sec { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--line); }
.dc-hdr { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.dc-title { font-size: 11px; font-weight: 700; color: var(--ink); }
.dc-badge { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 99px; background: var(--surface-subtle); color: var(--muted); }
.dc-badge.ng { background: rgba(220, 38, 38, 0.14); color: #dc2626; }
.dc-badge.ok { background: rgba(16, 185, 129, 0.14); color: #059669; }
.dc-badge.warn { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.dc-delta { font-size: 10.5px; font-weight: 600; color: #b45309; background: rgba(217, 119, 6, 0.1); padding: 4px 6px; border-radius: 5px; }
.dc-filter-row { display: flex; gap: 4px; }
.dc-filter-row button { flex: 1; height: 21px; border: 1px solid var(--line); border-radius: 99px; background: transparent; color: var(--muted); font-size: 10px; cursor: pointer; }
.dc-filter-row button.active { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.dc-filter-row button.ng:not(.active) { border-color: rgba(220, 38, 38, 0.45); color: #dc2626; }
.dc-list { display: flex; flex-direction: column; gap: 5px; }
.dc-item { border: 1px solid var(--line); border-radius: 6px; padding: 5px 7px; background: var(--surface-subtle); display: flex; flex-direction: column; gap: 3px; }
.dc-item.ng { border-color: rgba(220, 38, 38, 0.5); background: rgba(220, 38, 38, 0.05); }
.dc-item.needs_review, .dc-item.insufficient_data { border-color: rgba(217, 119, 6, 0.4); }
.dc-item.not_applicable { opacity: 0.62; }
.dc-row { display: flex; align-items: center; gap: 5px; cursor: pointer; }
.dc-tag { font-size: 9.5px; font-weight: 700; padding: 1px 5px; border-radius: 4px; flex-shrink: 0; }
.dc-tag.ng { background: #dc2626; color: #fff; }
.dc-tag.pass { background: rgba(16, 185, 129, 0.16); color: #059669; }
.dc-tag.needs_review, .dc-tag.insufficient_data { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.dc-tag.reference_only { background: rgba(37, 99, 235, 0.14); color: #1d4ed8; }
.dc-tag.not_applicable { background: var(--surface); color: var(--muted); }
.dc-name { font-size: 11px; font-weight: 600; color: var(--ink); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dc-val { font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; color: var(--ink); }
.dc-meta-line { display: flex; align-items: center; gap: 5px; font-size: 9.5px; color: var(--muted); }
.dc-scope-chip { padding: 0 5px; border-radius: 3px; background: var(--surface); border: 1px solid var(--line); font-weight: 600; }
.dc-bounds { font-family: var(--font-mono); }
.dc-reason { font-size: 10px; color: var(--muted); line-height: 1.3; }
.dc-detail { margin-top: 3px; padding-top: 5px; border-top: 1px dashed var(--line); display: flex; flex-direction: column; gap: 4px; }
.dc-expr { font-family: var(--font-mono); font-size: 10px; color: var(--ink-secondary); word-break: break-word; }
.dc-srcs { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.dc-src-lbl { font-size: 10px; color: var(--muted); }
.dc-link { border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--accent); font-size: 10px; padding: 1px 5px; cursor: pointer; }
.dc-meas-note { font-size: 9.5px; color: var(--ink-secondary); background: var(--surface); padding: 3px 5px; border-radius: 4px; }
.dc-detail-foot { display: flex; gap: 4px; justify-content: flex-end; flex-wrap: wrap; }
.dc-mini { border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--ink); font-size: 10px; padding: 2px 6px; cursor: pointer; }
.dc-mini.danger { color: #dc2626; }
.dc-actions, .dc-quick { display: flex; gap: 4px; }
.dc-btn { flex: 1; min-height: 26px; padding: 3px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; line-height: 1.25; cursor: pointer; }
.dc-btn.accent { border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); color: var(--accent); font-weight: 600; }
</style>
