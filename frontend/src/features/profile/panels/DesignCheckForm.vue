<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ProfileNode, SpecUnit } from '../document/types'
import { validateDesignSpecRule } from '../process/specChecker'
import type { DesignSpecExprKind, DesignSpecRule, DesignSpecScope, DesignSpecTerm } from '../process/types'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'

const props = defineProps<{
  store: StudioStore
  timeline: ProcessTimelineState
  editingRule: DesignSpecRule | null
}>()
const emit = defineEmits<{ (e: 'close'): void }>()

interface TermDraft {
  kind: 'node' | 'constant'
  sign: 1 | -1
  stepId: string
  phase: '' | 'before' | 'after'
  nodeId: string
  paramKey: string
  constValue: string
  constUnit: SpecUnit
  constLabel: string
}

const flow = computed(() => props.timeline.flow.value)
const tl = computed(() => props.timeline.timeline.value)

const newName = ref('')
const newScope = ref<DesignSpecScope>('single_doc')
const newStepId = ref('')
const newExpr = ref<DesignSpecExprKind>('single_value')
const newMin = ref('')
const newNominal = ref('')
const newMax = ref('')
const newUnit = ref<SpecUnit>('nm')
const newLocation = ref('')
const newDirection = ref<'' | 'vertical' | 'horizontal' | 'normal'>('')
const newDatum = ref('')
const newSourceRef = ref('')
const newVersion = ref('')
const termDrafts = ref<TermDraft[]>([])

function parseOptNum(raw: string | number | null | undefined): number | undefined {
  const t = String(raw ?? '').trim()
  if (!t) return undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

function defaultTerm(sign: 1 | -1 = 1, kind: 'node' | 'constant' = 'node'): TermDraft {
  const selectedId = props.store.ui.selectedIds[0]
  const selNode = selectedId ? props.store.doc.value.nodes[selectedId] : undefined
  const isStructural = selNode && (selNode.type === 'layer' || selNode.type === 'trench' || selNode.type === 'implant' || selNode.type === 'branch')
  const f = flow.value
  return {
    kind,
    sign,
    stepId: f && f.activeStepId !== 'final' ? f.activeStepId : '',
    phase: '',
    nodeId: kind === 'node' && isStructural ? selNode.id : '',
    paramKey: isStructural && selNode.type === 'trench' ? 'depth' : 'thickness',
    constValue: '',
    constUnit: newUnit.value,
    constLabel: sign < 0 ? '製程移除量' : '製程追加量',
  }
}

watch(
  () => props.editingRule,
  (rule) => {
    const f = flow.value
    if (!rule) {
      newName.value = ''
      newScope.value = f ? (f.activeStepId === 'final' ? 'final' : f.viewPhase === 'before' ? 'step_before' : 'step_after') : 'single_doc'
      newStepId.value = f && f.activeStepId !== 'final' ? f.activeStepId : (f?.steps[0]?.id ?? '')
      newExpr.value = 'single_value'
      newMin.value = ''
      newNominal.value = ''
      newMax.value = ''
      newUnit.value = 'nm'
      newLocation.value = ''
      newDirection.value = ''
      newDatum.value = ''
      newSourceRef.value = ''
      newVersion.value = ''
      termDrafts.value = [defaultTerm(1, 'node')]
      return
    }
    newName.value = rule.name
    newScope.value = rule.scope
    newStepId.value = rule.stepId ?? ''
    newExpr.value = rule.exprKind
    newMin.value = rule.min !== undefined ? String(rule.min) : ''
    newNominal.value = rule.nominal !== undefined ? String(rule.nominal) : ''
    newMax.value = rule.max !== undefined ? String(rule.max) : ''
    newUnit.value = rule.unit
    const firstNodeRef = rule.terms.find((t) => !t.ref.constantOffset)?.ref
    newLocation.value = firstNodeRef?.location ?? ''
    newDirection.value = firstNodeRef?.direction ?? ''
    newDatum.value = firstNodeRef?.datum ?? ''
    newSourceRef.value = rule.sourceRef ?? ''
    newVersion.value = rule.version ?? ''
    termDrafts.value = rule.terms.map((t) => ({
      kind: t.ref.constantOffset ? 'constant' : 'node',
      sign: t.sign,
      stepId: t.ref.stepId ?? '',
      phase: t.ref.phase ?? '',
      nodeId: t.ref.nodeId ?? '',
      paramKey: t.ref.paramKey ?? 'thickness',
      constValue: t.ref.constantOffset ? String(t.ref.constantOffset.value) : '',
      constUnit: t.ref.constantOffset?.unit ?? rule.unit,
      constLabel: t.ref.constantOffset?.label ?? '',
    }))
  },
  { immediate: true },
)

function onExprChange() {
  if (newExpr.value === 'single_value') {
    termDrafts.value = [termDrafts.value[0] ?? defaultTerm(1, 'node')]
    termDrafts.value[0].sign = 1
    termDrafts.value[0].kind = 'node'
  } else if (newExpr.value === 'distance') {
    const a = termDrafts.value[0] ?? defaultTerm(1, 'node')
    const b = termDrafts.value[1] ?? defaultTerm(1, 'node')
    a.kind = 'node'; a.sign = 1; b.kind = 'node'; b.sign = 1
    termDrafts.value = [a, b]
  } else if (newExpr.value === 'difference') {
    if (termDrafts.value.length < 2) {
      const a = termDrafts.value[0] ?? defaultTerm(1, 'node')
      a.sign = 1
      termDrafts.value = [a, defaultTerm(-1, 'constant')]
    } else if (!termDrafts.value.some((t) => t.sign === -1)) {
      termDrafts.value[1].sign = -1
    }
  } else if (newExpr.value === 'sum' && termDrafts.value.length < 2) {
    termDrafts.value = [termDrafts.value[0] ?? defaultTerm(1, 'node'), defaultTerm(1, 'node')]
  }
}

function addTermRow() {
  termDrafts.value.push(defaultTerm(newExpr.value === 'difference' ? -1 : 1, 'constant'))
}

function removeTermRow(idx: number) {
  if (termDrafts.value.length > 1) termDrafts.value.splice(idx, 1)
}

function pickSelectedForTerm(idx: number) {
  const selId = props.store.ui.selectedIds[0]
  if (!selId) {
    props.store.showToast('請先在畫布或結構樹選取一個物件', 'warn')
    return
  }
  const n = props.store.doc.value.nodes[selId]
  const t = termDrafts.value[idx]
  if (!n || !t) return
  t.kind = 'node'
  t.nodeId = n.id
  if (flow.value && flow.value.activeStepId !== 'final') t.stepId = flow.value.activeStepId
  const existingKeys = Object.keys(n.specs ?? {})
  if (existingKeys.length > 0) {
    t.paramKey = existingKeys[0]
    const loc = n.specs?.[existingKeys[0]]?.location
    if (loc && !newLocation.value) newLocation.value = loc
  } else {
    t.paramKey = n.type === 'trench' ? 'depth' : 'thickness'
  }
}

function nodesForTerm(t: TermDraft): ProfileNode[] {
  const resolved = tl.value
  let pool: Record<string, ProfileNode> = props.store.doc.value.nodes
  if (resolved) {
    const sid = t.stepId || (newScope.value === 'step_before' || newScope.value === 'step_after' ? newStepId.value : '')
    if (sid && resolved.byStepId[sid]) {
      const useBefore = t.phase === 'before' || (!t.phase && newScope.value === 'step_before' && sid === newStepId.value)
      pool = useBefore ? resolved.byStepId[sid].before.nodes : resolved.byStepId[sid].after.nodes
    } else if (newScope.value === 'final') {
      pool = resolved.finalView.snapshot.nodes
    }
  }
  return Object.values(pool).filter(
    (n) => n.type === 'layer' || n.type === 'trench' || n.type === 'implant' || n.type === 'branch',
  )
}

function buildRuleCandidate(): DesignSpecRule {
  const f = flow.value
  const secId = f?.activeSectionId
  const loc = newLocation.value.trim() || undefined
  const dir = newDirection.value || undefined
  const datum = newDatum.value.trim() || undefined

  const terms: DesignSpecTerm[] = termDrafts.value.map((t) => {
    if (t.kind === 'constant') {
      const val = parseOptNum(t.constValue)
      return {
        sign: t.sign,
        ref: {
          stepId: t.stepId || undefined,
          constantOffset: {
            value: val ?? Number.NaN,
            unit: t.constUnit,
            label: t.constLabel.trim() || (t.sign < 0 ? '製程移除量' : '製程追加量'),
          },
        },
      }
    }
    const matchedNode = nodesForTerm(t).find((n) => n.id === t.nodeId) ?? props.store.doc.value.nodes[t.nodeId]
    return {
      sign: t.sign,
      ref: {
        stepId: t.stepId || (newScope.value === 'step_before' || newScope.value === 'step_after' ? newStepId.value || undefined : undefined),
        phase: t.phase || undefined,
        sectionId: secId,
        nodeId: t.nodeId || undefined,
        paramKey: t.paramKey.trim() || 'thickness',
        location: loc ?? matchedNode?.specs?.[t.paramKey]?.location,
        direction: dir,
        datum,
      },
    }
  })

  return {
    id: props.editingRule?.id ?? '',
    name: newName.value.trim(),
    scope: newScope.value,
    stepId: newScope.value === 'step_before' || newScope.value === 'step_after' ? (newStepId.value || undefined) : undefined,
    sectionId: secId,
    exprKind: newExpr.value,
    terms,
    min: parseOptNum(newMin.value),
    nominal: parseOptNum(newNominal.value),
    max: parseOptNum(newMax.value),
    unit: newUnit.value,
    sourceRef: newSourceRef.value.trim() || undefined,
    version: newVersion.value.trim() || undefined,
    enabled: true,
  }
}

const formValidationError = computed(() => validateDesignSpecRule(buildRuleCandidate()))

function saveRule() {
  const rule = buildRuleCandidate()
  const err = validateDesignSpecRule(rule)
  if (err) {
    props.store.showToast(err, 'warn')
    return
  }
  const res = props.store.dispatch({ type: 'design_check.upsert', rule })
  if (res.ok) {
    props.store.showToast(rule.id ? '已更新跨層工程規格規則' : '已新增跨層工程規格檢查規則')
    emit('close')
  }
}
</script>

<template>
  <div class="dc-form">
    <div class="dc-form-title">{{ editingRule ? '編輯規格檢查規則' : '建立工程規格檢查規則' }}</div>
    <input v-model="newName" placeholder="規則名稱（如 S030 剩餘厚度檢查）" />

    <div class="dc-grid">
      <select v-model="newScope" aria-label="檢查時機">
        <option value="single_doc">單張圖</option>
        <option v-if="flow" value="step_before">指定站進站</option>
        <option v-if="flow" value="step_after">指定站出站</option>
        <option v-if="flow" value="final">Final Profile</option>
      </select>
      <select v-model="newExpr" aria-label="運算模式" @change="onExprChange">
        <option value="single_value">單一特徵</option>
        <option value="sum">跨層加總 (+)</option>
        <option value="difference">剩餘厚度 / 差值 (−)</option>
        <option value="distance">特徵間距</option>
      </select>
    </div>

    <select v-if="flow && (newScope === 'step_before' || newScope === 'step_after')" v-model="newStepId" aria-label="選擇檢查站點">
      <option value="">選擇目標站點…</option>
      <option v-for="s in flow.steps" :key="s.id" :value="s.id">{{ s.stepCode }} · {{ s.name }}</option>
    </select>

    <div class="dc-terms-box">
      <div class="dc-terms-hdr">
        <span>運算項目 ({{ termDrafts.length }})</span>
        <button v-if="newExpr === 'sum' || newExpr === 'difference'" type="button" class="dc-mini" @click="addTermRow">＋ 加一項</button>
      </div>

      <div v-for="(t, idx) in termDrafts" :key="idx" class="dc-term-row">
        <div class="dc-term-top">
          <select v-if="newExpr === 'sum' || newExpr === 'difference'" v-model.number="t.sign" class="dc-sign-sel" aria-label="正負號">
            <option :value="1">+</option>
            <option :value="-1">−</option>
          </select>
          <select v-if="newExpr === 'sum' || newExpr === 'difference'" v-model="t.kind" class="dc-kind-sel" aria-label="項目來源類型">
            <option value="node">物件特徵</option>
            <option value="constant">製程常數</option>
          </select>
          <button v-if="t.kind === 'node'" type="button" class="dc-mini" title="從畫布目前選取物件帶入" @click="pickSelectedForTerm(idx)">帶入選取</button>
          <button v-if="(newExpr === 'sum' || newExpr === 'difference') && termDrafts.length > 2" type="button" class="dc-mini danger" @click="removeTermRow(idx)">✕</button>
        </div>

        <template v-if="t.kind === 'node'">
          <div v-if="flow" class="dc-grid">
            <select v-model="t.stepId" aria-label="來源站點">
              <option value="">跟隨規則站</option>
              <option v-for="s in flow.steps" :key="s.id" :value="s.id">{{ s.stepCode }} · {{ s.name }}</option>
            </select>
            <select v-model="t.phase" aria-label="進出站階段">
              <option value="">預設階段</option>
              <option value="before">進站 (Before)</option>
              <option value="after">出站 (After)</option>
            </select>
          </div>
          <div class="dc-grid">
            <select v-model="t.nodeId" aria-label="來源物件">
              <option value="">選擇物件…</option>
              <option v-for="n in nodesForTerm(t)" :key="n.id" :value="n.id">{{ n.name }}</option>
            </select>
            <input v-if="newExpr !== 'distance'" v-model="t.paramKey" placeholder="參數鍵 (thickness)" />
          </div>
        </template>

        <template v-else>
          <div class="dc-grid3">
            <input v-model="t.constValue" type="number" step="any" placeholder="數值 (如 120)" />
            <input v-model="t.constLabel" placeholder="說明 (如 蝕刻移除)" />
            <select v-model="t.constUnit">
              <option value="nm">nm</option>
              <option value="um">μm</option>
              <option value="A">Å</option>
              <option value="deg">°</option>
            </select>
          </div>
        </template>
      </div>
    </div>

    <div class="dc-grid4">
      <input v-model="newMin" type="number" step="any" placeholder="下限 Min" />
      <input v-model="newNominal" type="number" step="any" placeholder="標稱 Nom" />
      <input v-model="newMax" type="number" step="any" placeholder="上限 Max" />
      <select v-model="newUnit">
        <option value="nm">nm</option>
        <option value="um">μm</option>
        <option value="A">Å</option>
        <option value="deg">°</option>
      </select>
    </div>

    <details class="dc-adv">
      <summary>位置、方向、基準與規格來源（選填）</summary>
      <div class="dc-grid">
        <input v-model="newLocation" placeholder="量測位置（不自動猜測）" />
        <select v-model="newDirection">
          <option value="">方向：未指定</option>
          <option value="vertical">垂直 (Vertical)</option>
          <option value="horizontal">水平 (Horizontal)</option>
          <option value="normal">法向 (Normal)</option>
        </select>
      </div>
      <div class="dc-grid3">
        <input v-model="newDatum" placeholder="基準面 Datum" />
        <input v-model="newSourceRef" placeholder="規格編號" />
        <input v-model="newVersion" placeholder="版本" />
      </div>
    </details>

    <div v-if="formValidationError" class="dc-form-hint">⚠ {{ formValidationError }}</div>
    <div class="dc-actions">
      <button type="button" class="dc-btn" @click="emit('close')">取消</button>
      <button type="button" class="dc-btn primary" :disabled="Boolean(formValidationError)" @click="saveRule">
        {{ editingRule ? '儲存修改' : '建立規格檢查' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.dc-form { display: flex; flex-direction: column; gap: 5px; padding: 7px; border: 1px solid var(--line); border-radius: 6px; background: var(--surface-subtle); }
.dc-form-title { font-size: 10.5px; font-weight: 700; color: var(--ink); }
.dc-form input, .dc-form select { height: 24px; padding: 0 5px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--ink); font-size: 10.5px; min-width: 0; }
.dc-terms-box { display: flex; flex-direction: column; gap: 5px; padding: 5px; border-radius: 5px; background: var(--surface); border: 1px solid var(--line); }
.dc-terms-hdr { display: flex; align-items: center; justify-content: space-between; font-size: 10px; font-weight: 600; color: var(--muted); }
.dc-term-row { display: flex; flex-direction: column; gap: 4px; padding-top: 4px; border-top: 1px dashed var(--line); }
.dc-term-row:first-of-type { border-top: none; padding-top: 0; }
.dc-term-top { display: flex; align-items: center; gap: 4px; }
.dc-sign-sel { width: 42px; flex: none; font-weight: 700; }
.dc-kind-sel { flex: 1; }
.dc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.dc-grid3 { display: grid; grid-template-columns: 1fr 1fr 56px; gap: 4px; }
.dc-grid4 { display: grid; grid-template-columns: 1fr 1fr 1fr 52px; gap: 4px; }
.dc-adv { font-size: 10px; color: var(--muted); display: flex; flex-direction: column; gap: 4px; }
.dc-adv summary { cursor: pointer; font-weight: 600; }
.dc-adv > div { margin-top: 4px; }
.dc-form-hint { font-size: 10px; color: #b45309; background: rgba(217, 119, 6, 0.1); padding: 4px 6px; border-radius: 4px; }
.dc-actions { display: flex; gap: 4px; }
.dc-btn { flex: 1; min-height: 26px; padding: 3px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; cursor: pointer; }
.dc-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.dc-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.dc-mini { border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--ink); font-size: 10px; padding: 2px 6px; cursor: pointer; }
.dc-mini.danger { color: #dc2626; }
</style>
