<script setup lang="ts">
import { computed } from 'vue'
import type { DimensionNode, ProfileNode } from '../document/types'
import type { StudioStore } from '../state/studioStore'

const props = defineProps<{ store: StudioStore; node: DimensionNode }>()

const groups = computed(() => props.store.doc.value.dimensionGroups ?? [])
const structuralNodes = computed(() =>
  props.store.activeNodes.value.filter(
    (n) => n.type === 'trench' || n.type === 'layer' || n.type === 'implant' || n.type === 'branch' || n.type === 'path',
  ),
)

const boundTarget = computed(() =>
  props.node.targetNodeId ? props.store.doc.value.nodes[props.node.targetNodeId] ?? null : null,
)

function patch(p: Partial<DimensionNode>) {
  props.store.dispatch({ type: 'node.update', id: props.node.id, patch: p as Partial<ProfileNode> })
}

function onGroupChange(e: Event) {
  const val = (e.target as HTMLSelectElement).value
  props.store.dispatch({ type: 'dim.assign_group', ids: [props.node.id], dimGroupId: val || null })
}

function onPrecisionChange(e: Event) {
  const val = (e.target as HTMLSelectElement).value
  patch({ precision: val === '' ? undefined : Number(val) })
}

function resetLabelPos() {
  patch({
    labelX: Number(((props.node.x1 + props.node.x2) / 2).toFixed(2)),
    labelY: Number(((props.node.y1 + props.node.y2) / 2).toFixed(2)),
    manualLabelPos: false,
  })
  props.store.showToast('已重設標線文字回中點')
}

function restoreAutoLabel() {
  patch({ manualLabelText: false, autoSync: true })
  props.store.showToast('已恢復自動同步工程規格文字')
}
</script>

<template>
  <section class="dim-sec">
    <div class="sec-title">
      <span>規格標線屬性</span>
      <span class="st-pill" :class="node.status ?? 'ok'">
        {{ node.status === 'detached' ? '已失聯' : node.status === 'missing_spec' ? '缺規格' : node.status === 'needs_anchor' ? '待指定端點' : '已綁定' }}
      </span>
    </div>
    <p v-if="node.statusReason" class="dim-warn">⚠ {{ node.statusReason }}</p>

    <div class="field-row">
      <label>標線編號</label>
      <input
        class="txt-in"
        :value="node.dimNumber ?? ''"
        placeholder="如 D1"
        @change="patch({ dimNumber: ($event.target as HTMLInputElement).value.trim() || undefined, manualNumber: true })"
      />
    </div>

    <div class="field-row">
      <label>標線群組</label>
      <select class="txt-in" :value="node.dimGroupId ?? ''" @change="onGroupChange">
        <option value="">未分組</option>
        <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
      </select>
    </div>

    <div class="field-row">
      <label>規格名稱</label>
      <input
        class="txt-in"
        :value="node.displayName ?? ''"
        placeholder="如 GOX 側壁厚"
        @change="patch({ displayName: ($event.target as HTMLInputElement).value })"
      />
    </div>

    <div class="field-row">
      <label>顯示精度</label>
      <select class="txt-in" :value="node.precision === undefined ? '' : String(node.precision)" @change="onPrecisionChange">
        <option value="">自動</option>
        <option value="0">整數 (0)</option>
        <option value="1">1 位小數</option>
        <option value="2">2 位小數</option>
        <option value="3">3 位小數</option>
      </select>
    </div>

    <div class="field-row">
      <label>綁定結構</label>
      <select
        class="txt-in"
        :value="node.targetNodeId ?? ''"
        @change="patch({ targetNodeId: ($event.target as HTMLSelectElement).value || undefined, status: ($event.target as HTMLSelectElement).value ? 'ok' : 'detached' })"
      >
        <option value="">未綁定（手動）</option>
        <option v-for="sn in structuralNodes" :key="sn.id" :value="sn.id">{{ sn.name }}</option>
      </select>
    </div>

    <div v-if="boundTarget" class="field-row">
      <label>綁定參數</label>
      <input
        class="txt-in"
        :value="node.targetParam ?? ''"
        placeholder="如 oxideThick / depth"
        @change="patch({ targetParam: ($event.target as HTMLInputElement).value.trim() || undefined })"
      />
    </div>

    <label class="chk-row">
      <input type="checkbox" :checked="node.showName !== false" @change="patch({ showName: ($event.target as HTMLInputElement).checked })" />
      同時顯示規格名稱與數值
    </label>
    <label class="chk-row">
      <input type="checkbox" :checked="node.autoSync !== false" @change="patch({ autoSync: ($event.target as HTMLInputElement).checked })" />
      規格變更時自動同步文字
    </label>

    <div class="btn-row">
      <button type="button" class="soft-btn" @click="resetLabelPos">重設文字位置</button>
      <button v-if="node.manualLabelText" type="button" class="soft-btn" @click="restoreAutoLabel">恢復自動文字</button>
    </div>
  </section>
</template>

<style scoped>
.dim-sec { display: flex; flex-direction: column; gap: 6px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
.sec-title { font-size: 10.5px; font-weight: 700; color: var(--muted); display: flex; justify-content: space-between; align-items: center; }
.st-pill { font-size: 9.5px; padding: 1px 6px; border-radius: 99px; font-weight: 700; }
.st-pill.ok { background: rgba(16, 185, 129, 0.14); color: #059669; }
.st-pill.missing_spec, .st-pill.needs_anchor { background: rgba(217, 119, 6, 0.16); color: #b45309; }
.st-pill.detached { background: rgba(220, 38, 38, 0.14); color: #dc2626; }
.dim-warn { margin: 0; font-size: 10.5px; color: #b45309; background: rgba(217, 119, 6, 0.1); padding: 4px 6px; border-radius: 4px; }
.field-row { display: grid; grid-template-columns: 70px minmax(0, 1fr); align-items: center; gap: 6px; }
.field-row label { font-size: 11px; color: var(--ink-secondary); }
.txt-in { width: 100%; height: 26px; padding: 0 7px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11.5px; }
.chk-row { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--ink-secondary); cursor: pointer; }
.btn-row { display: flex; gap: 6px; }
.soft-btn { flex: 1; height: 26px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface-subtle); color: var(--ink); font-size: 11px; font-weight: 600; cursor: pointer; }
</style>
