<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatPreciseNumber } from '../document/sem'
import type { SpecUnit } from '../document/types'
import type { DesignSpecExprKind, DesignSpecScope } from '../process/types'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'

const props = defineProps<{ store: StudioStore; timeline: ProcessTimelineState }>()

const showCreate = ref(false)
const expandedRuleId = ref<string | null>(null)
const newName = ref('')
const newScope = ref<DesignSpecScope>('single_doc')
const newExpr = ref<DesignSpecExprKind>('single_value')
const newNodeA = ref('')
const newParamA = ref('thickness')
const newNodeB = ref('')
const newParamB = ref('thickness')
const newOffsetVal = ref('')
const newMin = ref('')
const newMax = ref('')
const newUnit = ref<SpecUnit>('nm')

const summary = computed(() => props.timeline.designChecks.value)
const delta = computed(() => props.timeline.lastChangeDelta.value)

const structuralNodes = computed(() =>
  props.store.activeNodes.value.filter(
    (n) => n.type === 'layer' || n.type === 'trench' || n.type === 'implant' || n.type === 'branch',
  ),
)

function statusLabel(status: string): string {
  if (status === 'pass') return '符合'
  if (status === 'ng') return 'NG'
  if (status === 'needs_review') return '待核對'
  if (status === 'insufficient_data') return '資料不足'
  if (status === 'reference_only') return '僅供對照'
  return '不適用'
}

function unitGlyph(u: SpecUnit): string {
  return u === 'um' ? 'μm' : u === 'A' ? 'Å' : u === 'deg' ? '°' : u === 'ratio' ? '' : u
}

function addRule() {
  if (!newName.value.trim() || !newNodeA.value) {
    props.store.showToast('請輸入檢查名稱並選擇主要目標物件', 'warn')
    return
  }
  const f = props.timeline.flow.value
  const secId = f?.activeSectionId
  const curStepId = f && f.activeStepId !== 'final' ? f.activeStepId : undefined
  const terms: Array<{ ref: { stepId?: string; sectionId?: string; nodeId?: string; paramKey?: string; location?: string; direction?: 'vertical'; constantOffset?: { value: number; unit: SpecUnit; label?: string } }; sign: 1 | -1 }> = [
    {
      ref: {
        stepId: newScope.value === 'step_after' || newScope.value === 'step_before' ? curStepId : undefined,
        sectionId: secId,
        nodeId: newNodeA.value,
        paramKey: newParamA.value,
        location: props.store.doc.value.nodes[newNodeA.value]?.specs?.[newParamA.value]?.location ?? 'gate_center',
        direction: 'vertical',
      },
      sign: 1,
    },
  ]
  if (newExpr.value === 'sum' || newExpr.value === 'difference') {
    const sign: 1 | -1 = newExpr.value === 'difference' ? -1 : 1
    if (newOffsetVal.value.trim() && Number.isFinite(Number(newOffsetVal.value))) {
      terms.push({
        ref: { constantOffset: { value: Number(newOffsetVal.value), unit: newUnit.value, label: sign < 0 ? '製程移除量' : '追加厚度' } },
        sign,
      })
    } else if (newNodeB.value) {
      terms.push({
        ref: {
          sectionId: secId,
          nodeId: newNodeB.value,
          paramKey: newParamB.value,
          location: props.store.doc.value.nodes[newNodeB.value]?.specs?.[newParamB.value]?.location ?? 'gate_center',
          direction: 'vertical',
        },
        sign,
      })
    }
  } else if (newExpr.value === 'distance' && newNodeB.value) {
    terms.push({ ref: { sectionId: secId, nodeId: newNodeB.value, direction: 'vertical' }, sign: 1 })
  }

  const min = newMin.value.trim() ? Number(newMin.value) : undefined
  const max = newMax.value.trim() ? Number(newMax.value) : undefined
  const res = props.store.dispatch({
    type: 'design_check.upsert',
    rule: {
      id: '',
      name: newName.value.trim(),
      scope: newScope.value,
      stepId: newScope.value === 'step_after' || newScope.value === 'step_before' ? curStepId : undefined,
      sectionId: secId,
      exprKind: newExpr.value,
      terms,
      min: min !== undefined && Number.isFinite(min) ? min : undefined,
      max: max !== undefined && Number.isFinite(max) ? max : undefined,
      unit: newUnit.value,
      enabled: true,
    },
  })
  if (res.ok) {
    newName.value = ''
    newOffsetVal.value = ''
    newMin.value = ''
    newMax.value = ''
    showCreate.value = false
    props.store.showToast('已新增跨 Layer 工程規格檢查規則')
  }
}

function removeRule(ruleId: string) {
  props.store.dispatch({ type: 'design_check.delete', ruleId })
}

function quickDemo200to170() {
  const f = props.timeline.flow.value
  if (!f) return
  const s010 = f.steps.find((s) => s.id === 'stp_010')
  if (!s010) return
  const curVal = s010.sections[f.activeSectionId]?.checkpoint?.nodes?.ly_s010_film?.specs?.thickness?.designValue
  const nextVal = curVal === 170 ? 200 : 170
  props.timeline.updateStepNodeDesignValue('stp_010', 'ly_s010_film', 'thickness', nextVal)
}
</script>

<template>
  <section class="dc-sec" aria-label="跨層工程規格檢查">
    <div class="dc-hdr">
      <span class="dc-title">跨層規格檢查</span>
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

    <div v-if="timeline.flow.value?.steps.some((s) => s.id === 'stp_010')" class="dc-quick">
      <button type="button" class="dc-btn accent" @click="quickDemo200to170">
        ⚡ 切換 S010 膜厚 (200 ↔ 170 nm) 實測跨層連動
      </button>
    </div>

    <div v-if="summary.results.length" class="dc-list">
      <div
        v-for="r in summary.results"
        :key="r.ruleId"
        class="dc-item"
        :class="r.status"
      >
        <div class="dc-row" @click="expandedRuleId = expandedRuleId === r.ruleId ? null : r.ruleId">
          <span class="dc-tag" :class="r.status">{{ statusLabel(r.status) }}</span>
          <span class="dc-name" :title="r.ruleName">{{ r.ruleName }}</span>
          <span v-if="r.actualValue !== undefined" class="dc-val">
            {{ formatPreciseNumber(r.actualValue) }} {{ unitGlyph(r.unit) }}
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
              @click="timeline.locateRuleSource(src.stepId, src.nodeId)"
            >
              {{ src.label }}{{ src.valueText ? ` (${src.valueText})` : '' }}
            </button>
          </div>
          <div class="dc-detail-foot">
            <button
              v-if="r.stepId"
              type="button"
              class="dc-mini"
              @click="timeline.selectStep(r.stepId, 'after')"
            >
              跳至 {{ r.stepCode || r.stepId }}
            </button>
            <button
              v-else-if="r.scope === 'final'"
              type="button"
              class="dc-mini"
              @click="timeline.selectStep('final')"
            >
              檢視 Final
            </button>
            <button type="button" class="dc-mini danger" @click="removeRule(r.ruleId)">刪除規則</button>
          </div>
        </div>
      </div>
    </div>

    <div class="dc-actions">
      <button type="button" class="dc-btn" @click="showCreate = !showCreate">
        {{ showCreate ? '收起表單' : '＋ 新增規格檢查規則' }}
      </button>
    </div>

    <div v-if="showCreate" class="dc-form">
      <input v-model="newName" placeholder="規則名稱（如 S030 殘厚檢查）" />
      <div class="dc-grid">
        <select v-model="newScope">
          <option value="single_doc">單張圖</option>
          <option value="step_after">目前站出站</option>
          <option value="final">Final Profile</option>
        </select>
        <select v-model="newExpr">
          <option value="single_value">單一特徵</option>
          <option value="sum">跨層加總 (+)</option>
          <option value="difference">剩餘厚度 (−)</option>
          <option value="distance">特徵間距</option>
        </select>
      </div>
      <div class="dc-grid">
        <select v-model="newNodeA">
          <option value="">選擇特徵 A…</option>
          <option v-for="n in structuralNodes" :key="n.id" :value="n.id">{{ n.name }}</option>
        </select>
        <input v-model="newParamA" placeholder="參數鍵 (thickness)" />
      </div>
      <div v-if="newExpr !== 'single_value'" class="dc-grid">
        <select v-model="newNodeB">
          <option value="">選擇特徵 B（或填右欄常數）</option>
          <option v-for="n in structuralNodes" :key="n.id" :value="n.id">{{ n.name }}</option>
        </select>
        <input v-model="newOffsetVal" type="number" step="any" placeholder="或製程量 (如 120)" />
      </div>
      <div class="dc-grid3">
        <input v-model="newMin" type="number" step="any" placeholder="下限 Min" />
        <input v-model="newMax" type="number" step="any" placeholder="上限 Max" />
        <select v-model="newUnit">
          <option value="nm">nm</option>
          <option value="um">μm</option>
          <option value="A">Å</option>
          <option value="deg">°</option>
        </select>
      </div>
      <button type="button" class="dc-btn primary" @click="addRule">建立規格檢查</button>
    </div>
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
.dc-list { display: flex; flex-direction: column; gap: 5px; }
.dc-item { border: 1px solid var(--line); border-radius: 6px; padding: 5px 7px; background: var(--surface-subtle); display: flex; flex-direction: column; gap: 3px; }
.dc-item.ng { border-color: rgba(220, 38, 38, 0.5); background: rgba(220, 38, 38, 0.05); }
.dc-item.needs_review, .dc-item.insufficient_data { border-color: rgba(217, 119, 6, 0.4); }
.dc-row { display: flex; align-items: center; gap: 5px; cursor: pointer; }
.dc-tag { font-size: 9.5px; font-weight: 700; padding: 1px 5px; border-radius: 4px; flex-shrink: 0; }
.dc-tag.ng { background: #dc2626; color: #fff; }
.dc-tag.pass { background: rgba(16, 185, 129, 0.16); color: #059669; }
.dc-tag.needs_review, .dc-tag.insufficient_data { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.dc-tag.reference_only { background: rgba(37, 99, 235, 0.14); color: #1d4ed8; }
.dc-name { font-size: 11px; font-weight: 600; color: var(--ink); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dc-val { font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; color: var(--ink); }
.dc-reason { font-size: 10px; color: var(--muted); line-height: 1.3; }
.dc-detail { margin-top: 3px; padding-top: 5px; border-top: 1px dashed var(--line); display: flex; flex-direction: column; gap: 4px; }
.dc-expr { font-family: var(--font-mono); font-size: 10px; color: var(--ink-secondary); word-break: break-word; }
.dc-srcs { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.dc-src-lbl { font-size: 10px; color: var(--muted); }
.dc-link { border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--accent); font-size: 10px; padding: 1px 5px; cursor: pointer; }
.dc-detail-foot { display: flex; gap: 4px; justify-content: flex-end; }
.dc-mini { border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--ink); font-size: 10px; padding: 2px 6px; cursor: pointer; }
.dc-mini.danger { color: #dc2626; }
.dc-actions, .dc-quick { display: flex; gap: 4px; }
.dc-btn { flex: 1; min-height: 26px; padding: 3px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; line-height: 1.25; cursor: pointer; }
.dc-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.dc-btn.accent { border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); color: var(--accent); font-weight: 600; }
.dc-form { display: flex; flex-direction: column; gap: 5px; padding: 6px; border: 1px solid var(--line); border-radius: 6px; background: var(--surface-subtle); }
.dc-form input, .dc-form select { height: 24px; padding: 0 5px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--ink); font-size: 10.5px; min-width: 0; }
.dc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.dc-grid3 { display: grid; grid-template-columns: 1fr 1fr 58px; gap: 4px; }
</style>
