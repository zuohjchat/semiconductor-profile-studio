<script setup lang="ts">
import { ref } from 'vue'
import type { ResolvedStepState } from '../process/engine'
import type { ProcessStepMode } from '../process/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{
  store: StudioStore
  activeStepMeta: ResolvedStepState
  activeStepIndex: number
  totalSteps: number
  selectedCount: number
}>()
const emit = defineEmits<{ (e: 'clear-selection'): void }>()

const showEditStep = ref(false)
const editStepCode = ref('')
const editStepName = ref('')

function modeShortLabel(mode: string): string {
  if (mode === 'carry_forward') return '沿用'
  if (mode === 'delta_commands') return '變更'
  if (mode === 'checkpoint') return '基準'
  if (mode === 'manual_override') return '人工'
  return '待補'
}

function openEdit() {
  editStepCode.value = props.activeStepMeta.stepCode
  editStepName.value = props.activeStepMeta.stepName
  showEditStep.value = !showEditStep.value
}

function saveEdit() {
  if (!editStepName.value.trim()) return
  const res = props.store.dispatch({
    type: 'flow.step_update',
    stepId: props.activeStepMeta.stepId,
    stepCode: editStepCode.value.trim() || props.activeStepMeta.stepCode,
    name: editStepName.value.trim(),
  })
  if (res.ok) {
    showEditStep.value = false
    props.store.showToast('已更新站點名稱與站號')
  }
}

function moveStep(delta: -1 | 1) {
  const target = props.activeStepIndex + delta
  if (target < 0 || target >= props.totalSteps) return
  const res = props.store.dispatch({ type: 'flow.step_reorder', stepId: props.activeStepMeta.stepId, targetIndex: target })
  if (res.ok) props.store.showToast(`已移動「${props.activeStepMeta.stepCode}」至第 ${target + 1} 站`)
}

function deleteStep() {
  const st = props.activeStepMeta
  const hasWork = st.mode === 'checkpoint' || st.mode === 'manual_override' || st.mode === 'delta_commands'
  if (hasWork && !window.confirm(`確定要刪除站點「${st.stepCode} ${st.stepName}」？（Ctrl+Z 可復原）`)) return
  const res = props.store.dispatch({ type: 'flow.step_delete', stepId: st.stepId })
  if (res.ok) props.store.showToast(`已刪除站點「${st.stepCode}」（Ctrl+Z 可復原）`)
}

function setMode(mode: ProcessStepMode) {
  const st = props.activeStepMeta
  const checkpoint = mode === 'checkpoint' || mode === 'manual_override' ? st.after : undefined
  const res = props.store.dispatch({
    type: 'flow.step_set_mode',
    stepIds: [st.stepId],
    mode,
    checkpoint,
    reason: mode === 'manual_override' ? '人工站已確認' : undefined,
  })
  if (res.ok) props.store.showToast(`已將 ${st.stepCode} 設為「${modeShortLabel(mode)}」`)
}
</script>

<template>
  <div class="pt-step-ops">
    <span class="pt-ops-lbl">
      目前站：<strong>{{ activeStepMeta.stepCode }}</strong> {{ activeStepMeta.stepName }}
    </span>
    <select
      class="pt-sel-sm"
      :value="activeStepMeta.mode"
      aria-label="設定本站模式"
      @change="setMode(($event.target as HTMLSelectElement).value as ProcessStepMode)"
    >
      <option value="pending">待補 (Pending)</option>
      <option value="carry_forward">明確沿用 (Carry Forward)</option>
      <option value="delta_commands">幾何變更 (Delta)</option>
      <option value="checkpoint">獨立檢查點 (Checkpoint)</option>
      <option value="manual_override">人工覆寫 (Manual)</option>
    </select>
    <button
      v-if="activeStepMeta.syncState === 'needs_review' && activeStepMeta.mode === 'manual_override'"
      type="button"
      class="pt-mini primary"
      @click="setMode('manual_override')"
    >
      ✓ 確認核對
    </button>
    <button type="button" class="pt-mini" title="修改站號與站名" @click="openEdit">✎ 改名</button>
    <button type="button" class="pt-mini" :disabled="activeStepIndex <= 0" title="往前移一站" @click="moveStep(-1)">←</button>
    <button type="button" class="pt-mini" :disabled="activeStepIndex >= totalSteps - 1" title="往後移一站" @click="moveStep(1)">→</button>
    <button type="button" class="pt-mini danger" title="刪除本站" @click="deleteStep">刪除站點</button>
    <span v-if="selectedCount" class="pt-sel-hint">
      已多選 {{ selectedCount }} 站（Ctrl+點選 / Shift+範圍）
      <button type="button" class="pt-mini" @click="emit('clear-selection')">清除選取</button>
    </span>
  </div>
  <div v-if="showEditStep" class="pt-inline-form">
    <input v-model="editStepCode" placeholder="站號" style="width: 88px" />
    <input v-model="editStepName" placeholder="站點名稱" @keydown.enter="saveEdit" />
    <button type="button" class="pt-mini primary" @click="saveEdit">儲存站點</button>
    <button type="button" class="pt-mini" @click="showEditStep = false">取消</button>
  </div>
</template>

<style scoped>
.pt-step-ops { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 3px 6px; border-radius: 5px; background: var(--surface-subtle); font-size: 10.5px; }
.pt-ops-lbl { color: var(--ink-secondary); margin-right: 4px; }
.pt-sel-sm { height: 22px; padding: 0 5px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface); color: var(--ink); font-size: 10.5px; }
.pt-sel-hint { margin-left: auto; display: inline-flex; align-items: center; gap: 5px; color: var(--accent); font-weight: 600; }
.pt-mini { height: 22px; padding: 0 7px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface-subtle); color: var(--ink); font-size: 10.5px; cursor: pointer; white-space: nowrap; }
.pt-mini.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.pt-mini.danger { color: #dc2626; }
.pt-mini:disabled { opacity: 0.4; cursor: not-allowed; }
.pt-inline-form { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pt-inline-form input { height: 24px; padding: 0 6px; border: 1px solid var(--line); border-radius: 4px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; }
</style>
