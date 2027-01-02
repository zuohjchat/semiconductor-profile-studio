<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import * as apiW2 from '../apiWave2'
import { formatSpecLabel } from '../commands/wave2Handlers'
import { formatPreciseNumber, specMeasurements } from '../document/sem'
import type { EngineeringSpec, ProfileNode, SpecUnit } from '../document/types'
import type { StudioStore } from '../state/studioStore'
import type { ProcessTimelineState } from '../state/useProcessTimeline'

const props = defineProps<{ store: StudioStore; node: ProfileNode; timeline?: ProcessTimelineState }>()

const PARAM_OPTIONS: Record<string, Array<{ key: string; label: string; defUnit: SpecUnit }>> = {
  trench: [
    { key: 'oxideThick', label: '閘氧 / 側壁氧化厚 (t_ox)', defUnit: 'nm' },
    { key: 'bottomOxideThick', label: '底部氧化厚 (Bottom GOX)', defUnit: 'nm' },
    { key: 'depth', label: '溝槽深度 (Depth)', defUnit: 'um' },
    { key: 'width', label: '溝槽上寬 (Top Width)', defUnit: 'um' },
    { key: 'bottomWidth', label: '溝槽底寬 (Bottom Width)', defUnit: 'um' },
    { key: 'radius', label: '底部圓角 (Radius)', defUnit: 'nm' },
    { key: 'taperAngle', label: '側壁傾角 (Angle)', defUnit: 'deg' },
    { key: 'pitch', label: 'Cell Pitch', defUnit: 'um' },
    { key: 'spacing', label: '溝槽間距 (Spacing)', defUnit: 'um' },
  ],
  layer: [
    { key: 'thickness', label: '層厚規格 (Thickness)', defUnit: 'um' },
    { key: 'width', label: '寬度 (Width)', defUnit: 'um' },
  ],
  branch: [
    { key: 'length', label: '分支長度 (Length)', defUnit: 'um' },
    { key: 'angleDeg', label: '分支角度 (Angle)', defUnit: 'deg' },
  ],
  implant: [
    { key: 'height', label: '摻雜深度 (Depth)', defUnit: 'um' },
    { key: 'width', label: '摻雜寬度 (Width)', defUnit: 'um' },
  ],
}

const paramChoices = computed(() => PARAM_OPTIONS[props.node.type] ?? [])
const selectedParamKey = ref('')

watch(
  () => props.node.id,
  () => {
    const choices = paramChoices.value
    selectedParamKey.value = choices[0]?.key ?? ''
  },
  { immediate: true },
)

const primaryParamKey = computed(() => selectedParamKey.value)
const paramLabel = computed(
  () => paramChoices.value.find((p) => p.key === primaryParamKey.value)?.label ?? '工程規格',
)

const measLoc = ref('')
const measSource = ref('TEM')
const measVal = ref('')
const measUnit = ref<SpecUnit>('nm')
const measCalibrated = ref(true)
const showAddMeas = ref(false)

const currentSpec = computed<EngineeringSpec | null>(() => {
  if (!primaryParamKey.value) return null
  return props.node.specs?.[primaryParamKey.value] ?? null
})
const linkedMeasurements = computed(() =>
  primaryParamKey.value && currentSpec.value
    ? specMeasurements(props.node.id, primaryParamKey.value, currentSpec.value)
    : [],
)

const nomDraft = ref('')
const designDraft = ref('')
const minDraft = ref('')
const maxDraft = ref('')
const unitDraft = ref<SpecUnit>('nm')
const newSharedName = ref('')
const showShareCreate = ref(false)
const upgradeResult = ref<apiW2.UpgradePreviewResult | null>(null)
const checkingUpgrade = ref(false)

watch(
  [() => props.node.id, currentSpec],
  ([, sp]) => {
    nomDraft.value = sp?.nominal !== undefined ? String(sp.nominal) : ''
    designDraft.value = sp?.designValue !== undefined ? String(sp.designValue) : ''
    minDraft.value = sp?.min !== undefined ? String(sp.min) : ''
    maxDraft.value = sp?.max !== undefined ? String(sp.max) : ''
    unitDraft.value = sp?.unit ?? (props.node.type === 'layer' ? 'um' : 'nm')
    upgradeResult.value = null
  },
  { immediate: true },
)

const sharedVars = computed(() => Object.values(props.store.doc.value.sharedSpecs ?? {}))

const boundSharedVar = computed(() => {
  const vid = currentSpec.value?.sharedVarId
  return vid ? props.store.doc.value.sharedSpecs?.[vid] ?? null : null
})

const sharedUsageCount = computed(() => {
  const vid = boundSharedVar.value?.id
  if (!vid) return 0
  let count = 0
  for (const n of Object.values(props.store.doc.value.nodes)) {
    if (!n.specs) continue
    for (const sp of Object.values(n.specs)) {
      if (sp.sharedVarId === vid) count++
    }
  }
  return count
})

function parseOptNum(raw: string | number | null | undefined): number | undefined {
  const t = String(raw ?? '').trim()
  if (!t) return undefined
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

function applyDesignValueOnly() {
  if (!primaryParamKey.value) return
  const val = parseOptNum(designDraft.value)
  if (val === undefined) {
    props.store.showToast('請輸入有效的實際設計數值', 'warn')
    return
  }
  const f = props.timeline?.flow.value
  if (f && f.activeStepId !== 'final' && props.timeline) {
    const ok = props.timeline.updateStepNodeDesignValue(f.activeStepId, props.node.id, primaryParamKey.value, val)
    if (ok) props.store.showToast(`已更新實際設計值為 ${val} ${currentSpec.value?.unit ?? unitDraft.value}（規格上下限與實測未動）`)
    return
  }
  const prev = currentSpec.value
  const res = props.store.dispatch({
    type: 'spec.set',
    nodeId: props.node.id,
    paramKey: primaryParamKey.value,
    spec: {
      nominal: prev?.nominal,
      min: prev?.min,
      max: prev?.max,
      unit: prev?.unit ?? unitDraft.value,
      designValue: val,
    },
  })
  if (res.ok) props.store.showToast(`已更新實際設計值為 ${val} ${prev?.unit ?? unitDraft.value}（規格界限未變動）`)
}

function applySpec() {
  if (!primaryParamKey.value) return
  const nominal = parseOptNum(nomDraft.value)
  const min = parseOptNum(minDraft.value)
  const max = parseOptNum(maxDraft.value)
  if (boundSharedVar.value) {
    const res = props.store.dispatch({
      type: 'spec.update_shared',
      varId: boundSharedVar.value.id,
      nominal,
      min,
      max,
      unit: unitDraft.value,
    })
    if (res.ok) props.store.showToast(`已同步更新共用規格「${boundSharedVar.value.name}」（影響 ${sharedUsageCount.value} 處）`)
    return
  }
  const res = props.store.dispatch({
    type: 'spec.set',
    nodeId: props.node.id,
    paramKey: primaryParamKey.value,
    spec: { nominal, min, max, unit: unitDraft.value },
  })
  if (res.ok) props.store.showToast(`已更新工程規格：${formatSpecLabel({ nominal, min, max, unit: unitDraft.value })}`)
}

function unbindShared() {
  if (!primaryParamKey.value) return
  const res = props.store.dispatch({ type: 'spec.unbind_shared', nodeId: props.node.id, paramKey: primaryParamKey.value })
  if (res.ok) props.store.showToast('已解除共用關聯並保留當下數值，現在可獨立修改此處')
}

function bindExistingShared(e: Event) {
  const varId = (e.target as HTMLSelectElement).value
  if (!varId || !primaryParamKey.value) return
  const res = props.store.dispatch({ type: 'spec.bind_shared', nodeId: props.node.id, paramKey: primaryParamKey.value, varId })
  if (res.ok) props.store.showToast('已連結至文件共用規格變數')
}

function createSharedFromCurrent() {
  if (!primaryParamKey.value) return
  const name = newSharedName.value.trim() || `${props.node.name}_${primaryParamKey.value}`
  const nominal = parseOptNum(nomDraft.value) ?? 50
  const min = parseOptNum(minDraft.value)
  const max = parseOptNum(maxDraft.value)
  const res = props.store.dispatch({
    type: 'spec.create_shared',
    name,
    nominal,
    min,
    max,
    unit: unitDraft.value,
    bindTargets: [{ nodeId: props.node.id, paramKey: primaryParamKey.value }],
  })
  if (res.ok) {
    showShareCreate.value = false
    newSharedName.value = ''
    props.store.showToast(`已建立並綁定共用規格「${name}」`)
  }
}

function addExternalMeasurement() {
  if (!primaryParamKey.value || !currentSpec.value) return
  const val = parseOptNum(measVal.value)
  if (val === undefined || val <= 0) {
    props.store.showToast('請輸入大於 0 的實測數值', 'warn')
    return
  }
  const res = props.store.dispatch({
    type: 'spec.add_measurement',
    nodeId: props.node.id,
    paramKey: primaryParamKey.value,
    measurement: {
      value: val,
      unit: measUnit.value,
      source: measSource.value.trim() || 'TEM',
      location: measLoc.value.trim() || undefined,
      calibrated: measCalibrated.value,
    },
  })
  if (res.ok) {
    measVal.value = ''
    measLoc.value = ''
    props.store.showToast('已新增外部實測對照（設計規格未變動）')
  }
}

function removeExternalMeasurement(measurementId: string) {
  if (!primaryParamKey.value) return
  props.store.dispatch({
    type: 'spec.remove_measurement',
    nodeId: props.node.id,
    paramKey: primaryParamKey.value,
    measurementId,
  })
}

function clearModuleOverride(key: string) {
  const mref = props.node.moduleRef
  if (!mref) return
  const res = props.store.dispatch({ type: 'module.clear_override', instanceId: mref.instanceId, paramKey: key })
  if (res.ok) props.store.showToast(`已清除「${key}」局部覆寫`)
}

async function checkModuleUpgrade() {
  const mref = props.node.moduleRef
  if (!mref) return
  checkingUpgrade.value = true
  try {
    const mods = await apiW2.listModules()
    const mod = mods.find((m) => m.id === mref.moduleId)
    if (!mod) {
      props.store.showToast('此模組已下架或無新版（既有固定版可正常重現）', 'error')
      return
    }
    if (mod.latestVerNum <= mref.versionNum) {
      props.store.showToast(`目前已是最新版本 v${mref.versionNum}`)
      return
    }
    upgradeResult.value = await apiW2.previewModuleUpgrade(mref.moduleId, {
      targetVerNum: mod.latestVerNum,
      document: props.store.doc.value,
      instanceId: mref.instanceId,
    })
  } catch (err) {
    props.store.showToast(err instanceof Error ? err.message : '升版檢查失敗', 'error')
  } finally {
    checkingUpgrade.value = false
  }
}

function applyUpgrade() {
  const mref = props.node.moduleRef
  const up = upgradeResult.value
  if (!mref || !up || !up.canApplyAll) return
  const imp = up.impacts[0]
  const res = props.store.dispatch({
    type: 'module.upgrade_instance',
    instanceId: mref.instanceId,
    targetVersionNum: up.targetVersion,
    newDefaults: up.newDefaults,
    preservedOverrides: imp?.preservedOverrides ?? {},
  })
  if (res.ok) {
    upgradeResult.value = null
    props.store.showToast(`已將實例升級至 v${up.targetVersion}（合法覆寫已保留，Ctrl+Z 可復原）`)
  }
}
</script>

<template>
  <section v-if="primaryParamKey" class="spec-sec">
    <div class="spec-hdr">
      <span>工程規格真值</span>
      <span v-if="boundSharedVar" class="shared-pill">🔗 共用 {{ sharedUsageCount }} 處</span>
    </div>
    <select v-if="paramChoices.length > 1" v-model="selectedParamKey" class="bind-sel" aria-label="選擇工程規格參數">
      <option v-for="p in paramChoices" :key="p.key" :value="p.key">{{ p.label }}</option>
    </select>
    <p class="spec-note">調整視覺厚度不改工程真值；外部實測僅供被動對照，永不覆寫設計規格。</p>

    <div class="spec-grid">
      <label>
        <span>標稱值</span>
        <input v-model="nomDraft" type="number" step="any" placeholder="如 50" />
      </label>
      <label>
        <span>單位</span>
        <select v-model="unitDraft">
          <option value="nm">nm</option>
          <option value="um">μm</option>
          <option value="A">Å</option>
          <option value="deg">°</option>
        </select>
      </label>
      <label>
        <span>下限 Min</span>
        <input v-model="minDraft" type="number" step="any" placeholder="選填" />
      </label>
      <label>
        <span>上限 Max</span>
        <input v-model="maxDraft" type="number" step="any" placeholder="選填" />
      </label>
    </div>

    <div class="design-val-row">
      <label>
        <span>實際設計值（獨立於規格界限）</span>
        <div class="dv-in-wrap">
          <input v-model="designDraft" type="number" step="any" placeholder="如 200 / 170" @keydown.enter="applyDesignValueOnly" />
          <button type="button" class="s-btn" @click="applyDesignValueOnly">更新設計值</button>
        </div>
      </label>
    </div>

    <div class="spec-actions">
      <button type="button" class="s-btn primary" @click="applySpec">
        {{ boundSharedVar ? `同步更新 (${sharedUsageCount} 處)` : '套用工程規格' }}
      </button>
      <button v-if="boundSharedVar" type="button" class="s-btn" @click="unbindShared">只改此處</button>
      <button v-else type="button" class="s-btn" @click="showShareCreate = !showShareCreate">建立共用</button>
    </div>

    <div v-if="!boundSharedVar && sharedVars.length" class="bind-row">
      <select class="bind-sel" @change="bindExistingShared">
        <option value="">連結既有共用規格…</option>
        <option v-for="sv in sharedVars" :key="sv.id" :value="sv.id">
          {{ sv.name }} ({{ formatSpecLabel(sv) }})
        </option>
      </select>
    </div>

    <div v-if="showShareCreate && !boundSharedVar" class="share-create">
      <input v-model="newSharedName" placeholder="共用變數名稱（如 t_ox）" @keydown.enter="createSharedFromCurrent" />
      <button type="button" class="s-btn primary" @click="createSharedFromCurrent">建立</button>
    </div>

    <details v-if="currentSpec" class="meas-box" :open="linkedMeasurements.length > 0 || showAddMeas">
      <summary>
        外部實測對照（{{ linkedMeasurements.length }} 筆 · 不覆寫設計值）
      </summary>
      <div v-for="m in linkedMeasurements" :key="m.id" class="meas-row" :class="m.status">
        <div class="meas-top">
          <span>{{ m.label }} · <strong>{{ m.rawText }}</strong></span>
          <span class="meas-tag" :class="m.status">
            {{
              m.status === 'pass'
                ? '合格'
                : m.status === 'above'
                  ? '超上限'
                  : m.status === 'below'
                    ? '低於下限'
                    : m.status === 'reference_only'
                      ? '僅供對照'
                      : m.status === 'unit_mismatch'
                        ? '量綱不符'
                        : '未校正'
            }}
          </span>
          <button type="button" class="ov-clear" title="移除此筆實測" @click.stop="removeExternalMeasurement(m.id)">✕</button>
        </div>
        <span v-if="m.diff" class="meas-diff">
          <template v-if="m.diff.delta !== undefined">Δ {{ m.diff.delta > 0 ? '+' : '' }}{{ formatPreciseNumber(m.diff.delta) }} nm</template>
          <template v-else>僅上下限區間</template>
          <template v-if="m.status === 'reference_only'"> · 無允收界限</template>
          <template v-if="m.diff.above"> · 超上限 +{{ formatPreciseNumber(m.diff.above) }} nm</template>
          <template v-if="m.diff.below"> · 低於下限 -{{ formatPreciseNumber(m.diff.below) }} nm</template>
        </span>
        <span v-else-if="m.status === 'unit_mismatch'" class="meas-warn">單位量綱與設計規格不相容，無法判定</span>
        <span v-else class="meas-warn">僅定性紀錄（未校正或非可比較數值）</span>
      </div>
      <div class="meas-add">
        <div class="meas-add-row">
          <input v-model="measLoc" placeholder="位置（如 Left Wall）" />
          <input v-model="measSource" placeholder="來源（如 TEM）" />
        </div>
        <div class="meas-add-row">
          <input v-model="measVal" type="number" step="any" placeholder="實測數值" @keydown.enter="addExternalMeasurement" />
          <select v-model="measUnit">
            <option value="nm">nm</option>
            <option value="um">μm</option>
            <option value="A">Å</option>
          </select>
          <button type="button" class="s-btn primary" @click="addExternalMeasurement">＋ 紀錄</button>
        </div>
      </div>
    </details>
  </section>

  <section v-if="node.moduleRef" class="spec-sec mod-sec">
    <div class="spec-hdr">
      <span>📦 模組引用 · {{ node.moduleRef.moduleName }} v{{ node.moduleRef.versionNum }}</span>
    </div>
    <div v-if="Object.keys(node.moduleRef.overrides).length" class="ov-list">
      <div v-for="(val, key) in node.moduleRef.overrides" :key="key" class="ov-row">
        <span>覆寫 {{ key }} = {{ val }}</span>
        <button type="button" class="ov-clear" @click="clearModuleOverride(String(key))">回復預設</button>
      </div>
    </div>
    <p v-else class="spec-note">目前完全沿用 v{{ node.moduleRef.versionNum }} 預設參數。</p>
    <button type="button" class="s-btn" :disabled="checkingUpgrade" @click="checkModuleUpgrade">
      {{ checkingUpgrade ? '檢查中…' : '檢查模組新版' }}
    </button>
    <div v-if="upgradeResult" class="up-box">
      <div class="up-title">可升至 v{{ upgradeResult.targetVersion }}</div>
      <div v-for="c in upgradeResult.impacts[0]?.conflicts ?? []" :key="c.paramKey" class="up-err">
        ⚠ {{ c.reason }}
      </div>
      <div v-for="ch in upgradeResult.impacts[0]?.changes ?? []" :key="ch.paramKey" class="up-ch">
        • {{ ch.paramKey }}: {{ ch.oldValue }} → {{ ch.effectiveValue }}
        <span v-if="ch.kind === 'override_preserved'">(保留覆寫)</span>
      </div>
      <button v-if="upgradeResult.canApplyAll" type="button" class="s-btn primary" @click="applyUpgrade">套用升版</button>
    </div>
  </section>
</template>

<style scoped>
.spec-sec { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--border); }
.spec-hdr { display: flex; align-items: center; justify-content: space-between; font-size: 11px; font-weight: 700; color: var(--fg); }
.shared-pill { font-size: 10px; padding: 1px 6px; border-radius: 99px; background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); }
.spec-note { margin: 0; font-size: 10.5px; color: var(--muted); line-height: 1.35; }
.spec-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.spec-grid label { display: flex; flex-direction: column; gap: 2px; font-size: 10.5px; color: var(--muted); }
.spec-grid input, .spec-grid select, .bind-sel, .share-create input {
  height: 26px; padding: 0 6px; border: 1px solid var(--border); border-radius: 5px;
  background: var(--bg); color: var(--fg); font-size: 11.5px;
}
.spec-actions { display: flex; gap: 6px; }
.design-val-row { padding: 5px 6px; border: 1px dashed var(--border); border-radius: 5px; background: var(--bg); }
.design-val-row label { display: flex; flex-direction: column; gap: 3px; font-size: 10px; color: var(--muted); }
.dv-in-wrap { display: flex; gap: 4px; }
.dv-in-wrap input { flex: 1; min-width: 0; height: 24px; padding: 0 6px; border: 1px solid var(--border); border-radius: 4px; background: var(--surface); color: var(--fg); font-size: 11px; }
.dv-in-wrap .s-btn { flex: 0 0 auto; height: 24px; padding: 0 8px; }
.s-btn {
  flex: 1; height: 26px; border: 1px solid var(--border); border-radius: 5px;
  background: var(--bg); color: var(--fg); font-size: 11px; cursor: pointer;
}
.s-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
.bind-row, .share-create { display: flex; gap: 4px; }
.bind-sel, .share-create input { flex: 1; }
.ov-list { display: flex; flex-direction: column; gap: 4px; }
.ov-row { display: flex; align-items: center; justify-content: space-between; font-size: 11px; padding: 3px 6px; border-radius: 5px; background: var(--bg); }
.ov-clear { border: none; background: transparent; color: var(--accent); font-size: 10.5px; cursor: pointer; }
.up-box { display: flex; flex-direction: column; gap: 4px; padding: 6px; border-radius: 6px; background: var(--bg); border: 1px solid var(--border); font-size: 11px; }
.up-title { font-weight: 700; }
.up-err { color: #dc2626; }
.up-ch { color: var(--muted); }
.meas-box { font-size: 10.5px; padding: 5px 6px; border-radius: 5px; border: 1px solid var(--border); background: var(--bg); }
.meas-box summary { cursor: pointer; font-weight: 600; color: var(--fg); }
.meas-row { display: flex; flex-direction: column; gap: 1px; padding: 4px 5px; border-radius: 4px; margin-top: 4px; border: 1px solid var(--border); }
.meas-row.above, .meas-row.below { border-color: rgba(220, 38, 38, 0.45); background: rgba(220, 38, 38, 0.05); }
.meas-top { display: flex; align-items: center; gap: 4px; justify-content: space-between; }
.meas-tag { font-size: 9.5px; padding: 1px 5px; border-radius: 3px; font-weight: 700; }
.meas-tag.pass { background: rgba(16, 185, 129, 0.14); color: #059669; }
.meas-tag.above, .meas-tag.below { background: rgba(220, 38, 38, 0.14); color: #dc2626; }
.meas-tag.uncalibrated, .meas-tag.reference_only, .meas-tag.unit_mismatch { background: rgba(100, 116, 139, 0.16); color: var(--muted); }
.meas-tag.reference_only { background: rgba(37, 99, 235, 0.12); color: #1d4ed8; }
.meas-tag.unit_mismatch { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.meas-diff { font-family: var(--font-mono); color: var(--accent); font-size: 10px; }
.meas-warn { color: var(--muted); font-size: 10px; }
.meas-add { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; padding-top: 6px; border-top: 1px dashed var(--border); }
.meas-add-row { display: flex; gap: 4px; }
.meas-add-row input, .meas-add-row select { flex: 1; min-width: 0; height: 24px; padding: 0 5px; border: 1px solid var(--border); border-radius: 4px; background: var(--surface); color: var(--fg); font-size: 10.5px; }
</style>
